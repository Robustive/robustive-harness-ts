import { readdirSync, statSync } from "node:fs"
import { basename, extname, isAbsolute, join, relative, resolve, sep } from "node:path"
import ts from "typescript"
import { ROBUSTIVE_TS_PACKAGE as ROBUSTIVE_TS_MODULE } from "../../core/init.js"
import {
  type ActorsEntry,
  type AuthorizationGrantEntry,
  COURSES,
  type Course,
  type CrossingUsecase,
  DEFS_REF_PREFIX,
  type DirectiveEntry,
  type DomainEntry,
  type EndpointEntry,
  type EndpointsEntry,
  type EvidenceEntry,
  FORMAT_VERSION,
  type Location,
  type ObjectSchema,
  type Schema,
  type SceneContract,
  type SceneEntry,
  type SceneSide,
  type UsecaseEntry
} from "../../core/contract/format.js"
import {
  classNameProblem,
  fieldNameProblem,
  javaNameProblem,
  nfcProblem,
  RESPONSE_RESERVED_NAMES
} from "../../core/contract/names.js"
import { sceneSideOf, splitSceneName, type SubjectList } from "../../core/sceneName.js"
import { packageName } from "../config.js"
import { definitionOf, scenarioAuthorizationsOf, sceneValueOf } from "../scenes.js"

/**
 * 定義（requirements、シーンの型、入口の型、指示の型、Scenario のクラスの static authorizations）から、中立の形を作る（SPEC 8.7 節。
 * docs/specifications/scaffold-java.md の 2 節と 4 節）。
 *
 * - ユースケースの一覧は、`requirements`（`Scenario<シーンの型, 指示の型>` を継ぐクラスの並び）から読む
 * - シーンが動く側は、名前の主語で決める（主語の一覧。SPEC 4.10 節）。バックエンドの主語はバックエンド、フロントエンドと
 *   `ユーザ`／`user` の主語はフロント。ほかのアクターの主語は、入口があればバックエンド、無ければフロント。システムの主語と、
 *   一覧に無い主語は、どのコースでも（goals も）誤り。バックエンドのシーンが 1 つでもあるユースケースが、言語をまたぐ
 *   ユースケース
 * - 入口の型は、behavior のファイル（`<behaviors>/<ドメイン>/<ユースケース>.behavior.ts`）から、名前の決まり
 *   （`<Usecase>Endpoints`）と、値の型（`create…Behavior` の返り値の `WithEndpoints<B, Z, E>` の E）の両方で辿る。
 *   食い違えば、止める。どちらにも無ければ、入口がまだ無い（言語をまたぐユースケースでも、誤りにしない）。設定に projects が
 *   あれば、入口の型は、定義の隣のファイル（`<usecases>/<ドメイン>/<ユースケース>.endpoints.ts`）から、名前で読む（behavior は
 *   読まなくてよい。behavior があれば、`WithEndpoints` の E が、同じ型かを確かめる。projects.md の 7 節）
 * - 引数の型は、構文で降りる（別名の名前は、検査器の型からは消えるため）。交差、型の演算、ジェネリクスの具体化だけ、
 *   検査器で評価してから読む
 * - 線の外の型と、名前の問題は、全部を集めてから返す（1 つめで止めない）
 */

export interface ReadContractOptions {
  /** 設定のファイルのあるフォルダ（定義の場所は、ここからの道で書く。projects の根の下のファイルは、その根から） */
  readonly root: string
  /**
   * 設定に projects があるとき、3 つの根（どれも絶対の道。projects.md の 4 節）。定義と behavior の場所は、そのファイルを持つ
   * 根から見た道で書く（どの根の下でもないファイルは、root から）。省けば、root だけ
   */
  readonly projectRoots?: readonly string[]
  /** 別名（`@domain/*` など）を解く tsconfig */
  readonly tsconfig: string
  /** `requirements` を持つファイル */
  readonly requirements: string
  /** 指示の型のファイル */
  readonly directive: string
  /** behavior のファイルの置き場（設定の `code.behaviors`） */
  readonly behaviors: string
  /**
   * 設定に projects があるとき、入口の型のファイル（`<ドメイン>/<ユースケース>.endpoints.ts`）を置く根（設定の usecases の
   * フォルダ。projects.md の 7 節）。省けば、入口の型は、behavior のファイルから読む
   */
  readonly endpoints?: string
  /** 主語の一覧（既定と、設定の `subjects`） */
  readonly subjects: SubjectList
  /**
   * フロントが 2 つ以上のとき（projects.md の 8 節）、フロントごとの tsconfig と behavior のフォルダと根（絶対の道。設定に
   * 書いた順）。フロントごとに読み、入口の型の確かめを、behavior のある全部のフロントで行う。中立の形は、初めのフロントで
   * 読んだもの（定義の隣の入口の型から作るので、どのフロントでも同じ）。違反の、フロントのファイルの道は、設定のファイルの
   * あるフォルダから見た道（どのフロントのファイルかが分かるように）。省けば、tsconfig と behaviors だけ
   */
  readonly frontends?: readonly {
    readonly tsconfig: string
    readonly behaviors: string
    readonly root: string
  }[]
}

/** 定義のファイルが無い、tsconfig が読めないなど、読み始められない（終わりの符号 1） */
export class ContractReadError extends Error {}

/** 違反が、どこの話か */
export type ViolationScope =
  | { readonly kind: "requirements" }
  | { readonly kind: "domain"; readonly domain: string }
  | { readonly kind: "usecase"; readonly domain: string; readonly usecase: string }
  | {
      readonly kind: "scene"
      readonly domain: string
      readonly usecase: string
      readonly course: Course
      readonly scene: string
    }
  | {
      readonly kind: "endpoint"
      readonly domain: string
      readonly usecase: string
      readonly scene: string
    }
  | { readonly kind: "directive"; readonly name: string }
  | { readonly kind: "definition"; readonly name: string }

/** 違反の場所（行は 1 から）。中立の形の場所（`Location`）と違い、行の番号を持つ */
export interface SourceLocation {
  readonly file: string
  readonly line: number
  /**
   * ファイルの絶対の道（check --project が、どの根のファイルかで分けるのに使う。projects.md の 10.1 節）。文には出さない
   */
  readonly path?: string
}

export interface Violation {
  readonly reason: string
  readonly location: SourceLocation
  readonly scope: ViolationScope
  /** シーンの引数（入口の値、名前つきの型）の中の、項目の道（`message.senderKind`、`tags[]`）。空なら、全体 */
  readonly field: string
  /** 名前つきの型の中の違反のとき: それを使う、シーン、入口、指示（`messaging.postMessage.goals.…`） */
  readonly usedBy?: readonly string[]
}

export type ReadContractResult =
  | { readonly ok: true; readonly contract: SceneContract }
  | { readonly ok: false; readonly violations: readonly Violation[] }

export function scopeLabel(scope: ViolationScope): string {
  switch (scope.kind) {
    case "requirements":
      return "requirements"
    case "domain":
      return scope.domain
    case "usecase":
      return `${scope.domain}.${scope.usecase}`
    case "scene":
      return `${scope.domain}.${scope.usecase}.${scope.course}.${scope.scene}`
    case "endpoint":
      return `${scope.domain}.${scope.usecase}.endpoints.${scope.scene}`
    case "directive":
      return `directive ${scope.name}`
    case "definition":
      return `named type ${scope.name}`
  }
}

/** 違反を 1 行にする（`<ファイル>:<行>: <理由> — <どこ>（項目 <道>）[使う所: …]`） */
export function formatViolation(violation: Violation): string {
  const field = violation.field === "" ? "" : ` (field ${violation.field})`
  const users =
    violation.usedBy && violation.usedBy.length > 0
      ? ` [used by: ${violation.usedBy.join(", ")}]`
      : ""
  return `${violation.location.file}:${violation.location.line}: ${violation.reason} — ${scopeLabel(violation.scope)}${field}${users}`
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** 素の型（文字、数、真偽と、その決まった値）。物との交差（ブランドの型）を、線の外として見分けるため */
const PRIMITIVE_FLAGS =
  ts.TypeFlags.StringLike |
  ts.TypeFlags.NumberLike |
  ts.TypeFlags.BooleanLike |
  ts.TypeFlags.BigIntLike

/** 型を中立の形にするときの、今いる所 */
interface Ctx {
  readonly scope: ViolationScope
  readonly field: string
  /** 名前つきの型の本体を読んでいるとき、その別名（自分を指す `$ref` にしない） */
  readonly self?: ts.Symbol | undefined
  /** 検査器で評価して降りている型（自分を含む型で、回り続けないため） */
  readonly stack: readonly ts.Type[]
}

type At = Pick<Ctx, "scope" | "field">

const child = (ctx: Ctx, segment: string): Ctx => ({
  ...ctx,
  self: undefined,
  field: ctx.field === "" ? segment.replace(/^\./, "") : `${ctx.field}${segment}`
})

interface DefinitionState {
  readonly declaration: ts.Declaration
  schema: Schema | "pending"
  /** これを使う所（シーンなどの名前か、`$defs.<名前>`） */
  readonly users: Set<string>
}

const EMPTY_OBJECT: ObjectSchema = {
  type: "object",
  properties: {},
  required: [],
  additionalProperties: false
}

const isEmptyObject = (schema: Schema): boolean =>
  "type" in schema &&
  schema.type === "object" &&
  Object.keys((schema as ObjectSchema).properties).length === 0 &&
  !("description" in schema)

/** 証拠の型を、書き分ける直し方（SPEC 8.7.1 節） */
const EVIDENCE_HOW = `write evidence types with Evidence<…> from @robustive/robustive-harness-ts (import type { Evidence } from "@robustive/robustive-harness-ts"; export type X = Evidence<"<mark name>", { <fields> }>; SPEC 8.7.1)`

/** 証拠の型を置ける所（SPEC 8.7.1 節） */
const EVIDENCE_PLACES =
  "put evidence in the values of backend scenes with no entry point, or in the directive (make it where permissions are checked; SPEC 8.7.1)"

/** 定義のファイルの名前から、手書きのクラスの名前（`accountEvidence.ts` → `AccountEvidence`。パスカルケース） */
export function evidenceHolderName(file: string): string {
  return basename(file, extname(file))
    .split(/[-_.]+/)
    .filter((part) => part !== "")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("")
}

/** 読んでいる証拠の型 */
interface EvidenceState {
  readonly declaration: ts.TypeAliasDeclaration
  /** 印の名前（文字の順） */
  readonly marks: readonly string[]
}

/** シーンの名前の、動く側（読めなければ、誤りの文） */
type SideOf = { readonly side: SceneSide } | { readonly problem: string }

/** 入口の型（2 つの辿り方で見つけたもの） */
interface FoundEndpoints {
  readonly type: ts.Type
  readonly declaration: ts.TypeAliasDeclaration
}

class Reader {
  private readonly checker: ts.TypeChecker
  private readonly violations: Violation[] = []
  private readonly definitions = new Map<string, DefinitionState>()
  /** 証拠の型（名前 → 印と宣言。SPEC 8.7.1 節） */
  private readonly evidences = new Map<string, EvidenceState>()
  /** 道具の `Evidence<…>` の印の鍵（`unique symbol` の宣言）。道具の型を読み込んでいなければ undefined */
  private readonly markSymbol: ts.Symbol | undefined

  constructor(
    private readonly root: string,
    private readonly program: ts.Program,
    private readonly subjects: SubjectList,
    from: string,
    /** projects の根（ReadContractOptions.projectRoots） */
    private readonly projectRoots: readonly string[] = [],
    /** 入口の型のファイルの根（ReadContractOptions.endpoints）。無ければ、入口の型は behavior から */
    private readonly endpointsDir: string | undefined = undefined,
    /** 違反の場所の道を、根から見ずに、root から見る根（フロントが 2 つ以上のときの、フロントの根） */
    private readonly unrootedForViolations: readonly string[] = []
  ) {
    this.checker = program.getTypeChecker()
    this.markSymbol = this.toolMarkSymbol(from)
  }

  /**
   * 道具の `Evidence<…>` の印の鍵のシンボル。`from`（ユースケースの一覧のファイル）から、道具のパッケージの名前を
   * 解き、書き出す `Evidence` の型の、計算された鍵（`[evidenceMark]`）が指す宣言を取る。プロダクトが自前で書いた
   * `unique symbol` の鍵とは、宣言の違いで見分ける
   */
  toolMarkSymbol(from: string): ts.Symbol | undefined {
    const resolved = ts.resolveModuleName(
      packageName(),
      from,
      this.program.getCompilerOptions(),
      ts.sys
    ).resolvedModule
    const file = resolved && this.program.getSourceFile(resolved.resolvedFileName)
    const moduleSymbol = file && this.checker.getSymbolAtLocation(file)
    if (!moduleSymbol) return undefined
    const exported = this.checker
      .getExportsOfModule(moduleSymbol)
      .find((symbol) => symbol.getName() === "Evidence")
    const declaration = this.aliased(exported)?.declarations?.find(ts.isTypeAliasDeclaration)
    if (!declaration) return undefined
    let found: ts.Symbol | undefined
    const visit = (node: ts.Node): void => {
      if (found) return
      if (ts.isComputedPropertyName(node)) {
        found = this.aliased(this.checker.getSymbolAtLocation(node.expression))
        return
      }
      ts.forEachChild(node, visit)
    }
    visit(declaration.type)
    return found
  }

  /**
   * 計算された鍵（`[x]`）の項目の、印の種類: 道具の `Evidence<…>` の印（tool）か、ほか（other。自前の `unique symbol`
   * など）か。計算された鍵でなければ undefined
   */
  markOf(property: ts.Symbol): "tool" | "other" | undefined {
    const names = (property.declarations ?? []).flatMap((d) => {
      const name = ts.getNameOfDeclaration(d)
      return name && ts.isComputedPropertyName(name) ? [name] : []
    })
    if (names.length === 0) {
      return String(property.escapedName).startsWith("__@") ? "other" : undefined
    }
    return names.every((name) => this.markOfName(name) === "tool") ? "tool" : "other"
  }

  markOfName(name: ts.ComputedPropertyName): "tool" | "other" {
    const symbol = this.aliased(this.checker.getSymbolAtLocation(name.expression))
    return symbol !== undefined && symbol === this.markSymbol ? "tool" : "other"
  }

  /** 計算された鍵の項目を、読めない理由（道具の印なら、名前つきの型で書く。ほかなら、Evidence で書く） */
  markProblem(kind: "tool" | "other", key: string): string {
    return kind === "tool"
      ? `an evidence type (Evidence<…>) is written without a name (field ${key}); write evidence types as named types (export type X = Evidence<…>) and use them by name (SPEC 8.7.1)`
      : `the field ${key} has a symbol key, which cannot be turned into Java; ${EVIDENCE_HOW}`
  }

  /** 型が持つ、道具の印の名前（文字の順）。印が無ければ undefined */
  evidenceMarksOf(type: ts.Type): string[] | undefined {
    const mark = this.checker
      .getPropertiesOfType(type)
      .find((property) => this.markOf(property) === "tool")
    if (!mark) return undefined
    return this.checker
      .getPropertiesOfType(this.checker.getTypeOfSymbol(mark))
      .map((p) => p.getName())
      .sort(byCodeUnit)
  }

  /**
   * 型の所の中の、証拠の型（項目の奥に入れ子になっているものも。名前つきの型を辿る）。field は、そこまでの道
   */
  evidencesIn(
    schema: Schema,
    field = "",
    seen = new Set<string>(),
    out: { name: string; field: string }[] = []
  ): { name: string; field: string }[] {
    const at = (segment: string): string => (field === "" ? segment : `${field}.${segment}`)
    if ("$ref" in schema) {
      const name = schema.$ref.slice(DEFS_REF_PREFIX.length)
      if (this.evidences.has(name)) {
        out.push({ name, field })
        return out
      }
      if (seen.has(name)) return out
      seen.add(name)
      const state = this.definitions.get(name)
      if (state && state.schema !== "pending") this.evidencesIn(state.schema, field, seen, out)
      return out
    }
    if ("anyOf" in schema) return this.evidencesIn(schema.anyOf[0], field, seen, out)
    if ("oneOf" in schema) {
      for (const branch of schema.oneOf) this.evidencesIn(branch, field, seen, out)
      return out
    }
    if ("type" in schema && schema.type === "array") {
      return this.evidencesIn(schema.items, `${field}[]`, seen, out)
    }
    if ("type" in schema && schema.type === "object") {
      for (const [key, value] of Object.entries((schema as ObjectSchema).properties)) {
        this.evidencesIn(value, at(key), seen, out)
      }
    }
    return out
  }

  /** 証拠の型を置けない所（where）に、証拠の型があれば、違反 */
  forbidEvidence(schema: Schema, where: string, node: ts.Node, ctx: At): void {
    for (const hit of this.evidencesIn(schema)) {
      this.violate(
        `evidence types cannot be placed where values cross the language boundary (${hit.name}; ${where}); ${EVIDENCE_PLACES}`,
        node,
        { scope: ctx.scope, field: hit.field === "" ? ctx.field : hit.field }
      )
    }
  }

  // ---- 小さな道具 ----

  /** 違反を言うための場所（行つき） */
  locate(node: ts.Node): SourceLocation {
    const sourceFile = node.getSourceFile()
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
    return {
      file: this.fileOf(node, this.unrootedForViolations),
      line: line + 1,
      path: resolve(sourceFile.fileName)
    }
  }

  /** 中立の形の場所（`definedAt`。ファイルだけ） */
  place(node: ts.Node): Location {
    return { file: this.fileOf(node) }
  }

  fileOf(node: ts.Node, unrooted: readonly string[] = []): string {
    const file = node.getSourceFile().fileName
    // そのファイルを持つプロジェクトの根から見た道（projects.md の 4 節）。どの根の下でもなければ、設定のフォルダから
    const owner = this.projectRoots.find((r) => {
      if (unrooted.includes(r)) return false
      const rel = relative(r, file)
      return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel)
    })
    return relative(owner ?? this.root, file)
      .split(sep)
      .join("/")
  }

  violate(reason: string, node: ts.Node, ctx: At): Schema {
    this.violations.push({
      reason,
      location: this.locate(node),
      scope: ctx.scope,
      field: ctx.field
    })
    return EMPTY_OBJECT
  }

  checkName(name: string, node: ts.Node, ctx: At, crossing = true): void {
    const problem = crossing ? javaNameProblem(name) : nfcProblem(name)
    if (problem) this.violate(`${problem} (${JSON.stringify(name)})`, node, ctx)
  }

  /** 項目の名前（record の部品になる） */
  checkFieldName(name: string, node: ts.Node, ctx: At): void {
    const problem = fieldNameProblem(name)
    if (problem) this.violate(`${problem} (${JSON.stringify(name)})`, node, ctx)
  }

  /** Java のクラス、ファイル、パッケージの名前になる名前（ドメイン、ユースケース、名前つきの型、指示） */
  checkClassName(name: string, node: ts.Node, ctx: At, crossing = true): void {
    const problem = crossing ? classNameProblem(name) : nfcProblem(name)
    if (problem) this.violate(`${problem} (${JSON.stringify(name)})`, node, ctx)
  }

  /** 文字の決まった値（Java の enum の定数と、判別の値の record の名前になる） */
  checkLiteral(value: string, node: ts.Node, ctx: At): void {
    const problem = javaNameProblem(value)
    if (problem) this.violate(`${problem} (string literal ${JSON.stringify(value)})`, node, ctx)
  }

  description(node: ts.Node): string | undefined {
    const text = ts
      .getJSDocCommentsAndTags(node)
      .filter(ts.isJSDoc)
      .map((doc) => ts.getTextOfJSDocComment(doc.comment) ?? "")
      .join("\n")
      .replace(/\r\n?/g, "\n")
      .trim()
    return text === "" ? undefined : text
  }

  isLibrary(declaration: ts.Node): boolean {
    const sourceFile = declaration.getSourceFile()
    return (
      sourceFile.isDeclarationFile ||
      this.program.isSourceFileFromExternalLibrary(sourceFile) ||
      sourceFile.fileName.includes("/node_modules/")
    )
  }

  /**
   * 型の参照の名前が、`@robustive/robustive-ts` から読み込んだ `SwiftEnumCases`（別名を付けてもよい）か。パッケージを
   * まだ入れていなくて、名前が解けないときに使う
   */
  isUninstalledSwiftEnumCases(node: ts.TypeReferenceNode): boolean {
    const imported = this.checker.getSymbolAtLocation(node.typeName)?.declarations?.[0]
    if (imported === undefined || !ts.isImportSpecifier(imported)) return false
    const declaration = imported.parent.parent.parent
    return (
      (imported.propertyName ?? imported.name).text === "SwiftEnumCases" &&
      ts.isImportDeclaration(declaration) &&
      ts.isStringLiteral(declaration.moduleSpecifier) &&
      declaration.moduleSpecifier.text === ROBUSTIVE_TS_MODULE
    )
  }

  aliased(symbol: ts.Symbol | undefined): ts.Symbol | undefined {
    return symbol && symbol.flags & ts.SymbolFlags.Alias
      ? this.checker.getAliasedSymbol(symbol)
      : symbol
  }

  /** 物か、物を指す `$ref` の、物の所（無ければ undefined） */
  objectOf(schema: Schema): ObjectSchema | undefined {
    if ("$ref" in schema) {
      const state = this.definitions.get(schema.$ref.slice(DEFS_REF_PREFIX.length))
      return state && state.schema !== "pending" ? this.objectOf(state.schema) : undefined
    }
    return "type" in schema && schema.type === "object" ? (schema as ObjectSchema) : undefined
  }

  // ---- 名前つきの型 ----

  /** 名前つきの型を $defs に置き、`$ref` を返す（中身が空の物なら、その場に置く） */
  refTo(symbol: ts.Symbol, declaration: ts.Declaration, ctx: Ctx, at: ts.Node): Schema {
    const name = symbol.getName()
    const user = ctx.scope.kind === "definition" ? `$defs.${ctx.scope.name}` : scopeLabel(ctx.scope)
    let state = this.definitions.get(name)
    if (state && state.declaration !== declaration) {
      const earlier = this.locate(state.declaration)
      this.violate(
        `another type has the same name (${earlier.file}:${earlier.line} and here)`,
        declaration,
        { scope: { kind: "definition", name }, field: "" }
      )
      return { $ref: `${DEFS_REF_PREFIX}${name}` }
    }
    if (!state) {
      state = { declaration, schema: "pending", users: new Set() }
      this.definitions.set(name, state)
      const dctx: Ctx = { scope: { kind: "definition", name }, field: "", self: symbol, stack: [] }
      this.checkClassName(name, declaration, dctx)
      let schema: Schema
      const marks = this.evidenceMarksOf(this.checker.getDeclaredTypeOfSymbol(symbol))
      if (marks !== undefined && ts.isTypeAliasDeclaration(declaration)) {
        // 証拠の型（SPEC 8.7.1 節）: 印を除いた項目を、物として読む。交わりに書いた、ほかの証拠の型（親）も読む
        this.evidences.set(name, { declaration, marks })
        this.readEvidenceParents(declaration, dctx)
        schema = this.fromObjectType(
          this.checker.getDeclaredTypeOfSymbol(symbol),
          dctx,
          declaration,
          true
        )
      } else if (marks !== undefined) {
        schema = this.violate(
          "an evidence type is written as an interface; write evidence types as export type X = Evidence<…> (SPEC 8.7.1)",
          declaration,
          dctx
        )
      } else if (ts.isTypeAliasDeclaration(declaration)) {
        schema = this.fromNode(declaration.type, dctx)
      } else if (ts.isInterfaceDeclaration(declaration)) {
        schema = this.fromType(this.checker.getDeclaredTypeOfSymbol(symbol), dctx, declaration)
      } else {
        schema = this.violate(
          `an unknown declaration (${ts.SyntaxKind[declaration.kind]})`,
          at,
          ctx
        )
      }
      // 型と同じ名前の値（`export const AccountKind = …`）に説明があれば、それを使う
      const description =
        this.description(declaration) ??
        (symbol.declarations ?? [])
          .filter((d) => d !== declaration)
          .map((d) => this.description(ts.isVariableDeclaration(d) ? d.parent.parent : d))
          .find((text) => text !== undefined)
      state.schema = description ? { ...schema, description } : schema
    }
    state.users.add(user)
    // 中身が空の物は、その場に置く（証拠の型は、項目が無くても、名前で指す）
    if (state.schema !== "pending" && isEmptyObject(state.schema) && !this.evidences.has(name)) {
      return EMPTY_OBJECT
    }
    return { $ref: `${DEFS_REF_PREFIX}${name}` }
  }

  /** 証拠の型の交わり（`A & Evidence<…>`）に書いた、ほかの証拠の型を、名前つきの型として読む（親を、中立の形に載せる） */
  readEvidenceParents(declaration: ts.TypeAliasDeclaration, ctx: Ctx): void {
    let node: ts.TypeNode = declaration.type
    while (ts.isParenthesizedTypeNode(node)) node = node.type
    if (!ts.isIntersectionTypeNode(node)) return
    for (const member of node.types) {
      if (!ts.isTypeReferenceNode(member) || member.typeArguments) continue
      const symbol = this.aliased(this.checker.getSymbolAtLocation(member.typeName))
      const parent = symbol?.declarations?.find(ts.isTypeAliasDeclaration)
      if (!symbol || !parent || this.isLibrary(parent)) continue
      if (this.evidenceMarksOf(this.checker.getDeclaredTypeOfSymbol(symbol)) === undefined) continue
      this.refTo(symbol, parent, { ...ctx, self: undefined }, member)
    }
  }

  // ---- 構文から ----

  fromNode(node: ts.TypeNode, ctx: Ctx): Schema {
    while (ts.isParenthesizedTypeNode(node)) node = node.type
    switch (node.kind) {
      case ts.SyntaxKind.StringKeyword:
        return { type: "string" }
      case ts.SyntaxKind.NumberKeyword:
        return { type: "integer" }
      case ts.SyntaxKind.BooleanKeyword:
        return { type: "boolean" }
      case ts.SyntaxKind.AnyKeyword:
        return this.violate("any", node, ctx)
      case ts.SyntaxKind.UnknownKeyword:
        return this.violate("unknown", node, ctx)
      case ts.SyntaxKind.ObjectKeyword:
        return this.violate("object", node, ctx)
      case ts.SyntaxKind.BigIntKeyword:
        return this.violate("bigint", node, ctx)
      case ts.SyntaxKind.SymbolKeyword:
        return this.violate("symbol", node, ctx)
      case ts.SyntaxKind.NeverKeyword:
        return this.violate("never", node, ctx)
      case ts.SyntaxKind.VoidKeyword:
        return this.violate("void", node, ctx)
      case ts.SyntaxKind.UndefinedKeyword:
        return this.violate("undefined (write optional fields with ?)", node, ctx)
    }
    if (ts.isLiteralTypeNode(node)) {
      if (ts.isStringLiteral(node.literal)) {
        this.checkLiteral(node.literal.text, node, ctx)
        return { enum: [node.literal.text] }
      }
      if (node.literal.kind === ts.SyntaxKind.NullKeyword) {
        return this.violate("a type that is only null", node, ctx)
      }
      return this.violate(`a literal that is not a string (${node.literal.getText()})`, node, ctx)
    }
    if (ts.isTypeOperatorNode(node) && node.operator === ts.SyntaxKind.ReadonlyKeyword) {
      return this.fromNode(node.type, ctx)
    }
    if (ts.isArrayTypeNode(node)) {
      return { type: "array", items: this.fromNode(node.elementType, child(ctx, "[]")) }
    }
    if (ts.isTupleTypeNode(node)) return this.violate("a tuple", node, ctx)
    if (ts.isFunctionTypeNode(node) || ts.isConstructorTypeNode(node)) {
      return this.violate("a function", node, ctx)
    }
    if (ts.isTypeLiteralNode(node)) return this.fromMembers(node.members, ctx)
    if (ts.isUnionTypeNode(node)) return this.fromUnionNode(node, ctx)
    if (ts.isTypeReferenceNode(node)) return this.fromReference(node, ctx)
    // 交差と、型の演算（typeof、索引の参照、keyof、条件、写像）は、検査器で評価してから読む
    return this.fromType(this.checker.getTypeFromTypeNode(node), ctx, node)
  }

  fromReference(node: ts.TypeReferenceNode, ctx: Ctx): Schema {
    const symbol = this.aliased(this.checker.getSymbolAtLocation(node.typeName))
    const name = symbol?.getName() ?? node.typeName.getText()
    const args = node.typeArguments ?? []
    if ((name === "Array" || name === "ReadonlyArray") && args.length === 1 && args[0]) {
      return { type: "array", items: this.fromNode(args[0], child(ctx, "[]")) }
    }
    const declarations = symbol?.declarations ?? []
    if (!symbol || declarations.length === 0) {
      // Robustive-ts をまだ入れていない（init の直後。java-usecase-api.md の 8 節）: `SwiftEnumCases` を、そのパッケージから
      // 読み込んだ名前なら、入れたあとと同じに、型引数から読む
      if (args[0] !== undefined && this.isUninstalledSwiftEnumCases(node)) {
        return this.fromSwiftEnumCases(args[0], ctx)
      }
      return this.violate(`a type whose name cannot be resolved (${name})`, node, ctx)
    }
    if (symbol.flags & ts.SymbolFlags.TypeParameter) {
      return this.violate(
        `generics that cannot be resolved (the type argument ${name} remains)`,
        node,
        ctx
      )
    }
    const declaration = (declarations.find(
      (d) => ts.isTypeAliasDeclaration(d) || ts.isInterfaceDeclaration(d)
    ) ?? declarations[0]) as ts.Declaration
    if (this.isLibrary(declaration)) {
      if (name === "SwiftEnumCases" && args[0] !== undefined) {
        return this.fromSwiftEnumCases(args[0], ctx)
      }
      return this.fromType(this.checker.getTypeFromTypeNode(node), ctx, node)
    }
    if (ts.isClassDeclaration(declaration)) return this.violate(`a class (${name})`, node, ctx)
    if (ts.isEnumDeclaration(declaration)) {
      return this.violate(`a TypeScript enum (${name})`, node, ctx)
    }
    if (
      (ts.isTypeAliasDeclaration(declaration) || ts.isInterfaceDeclaration(declaration)) &&
      !declaration.typeParameters
    ) {
      return this.refTo(symbol, declaration, ctx, node)
    }
    // ジェネリクスは、具体化した型を評価して、その場に置く（名前は付けない）
    return this.fromType(this.checker.getTypeFromTypeNode(node), ctx, node)
  }

  fromMembers(members: ts.NodeArray<ts.TypeElement>, ctx: Ctx): Schema {
    const properties: Record<string, Schema> = {}
    const required: string[] = []
    for (const member of members) {
      if (ts.isIndexSignatureDeclaration(member)) {
        return this.violate("an index signature type (a Record with content)", member, ctx)
      }
      if (!ts.isPropertySignature(member)) {
        return this.violate(
          `not a field (${ts.SyntaxKind[member.kind]}; a function, for example)`,
          member,
          ctx
        )
      }
      if (ts.isComputedPropertyName(member.name)) {
        this.violate(
          this.markProblem(this.markOfName(member.name), member.name.getText()),
          member,
          ctx
        )
        continue
      }
      const symbol = this.checker.getSymbolAtLocation(member.name)
      const name = symbol?.getName() ?? member.name.getText()
      const fctx = child(ctx, `.${name}`)
      this.checkFieldName(name, member.name, fctx)
      let schema = member.type
        ? this.fromNode(member.type, fctx)
        : this.violate("a field with no type", member, fctx)
      const description = this.description(member)
      if (description) schema = { ...schema, description }
      properties[name] = schema
      if (!member.questionToken) required.push(name)
    }
    return { type: "object", properties, required, additionalProperties: false }
  }

  fromUnionNode(node: ts.UnionTypeNode, ctx: Ctx): Schema {
    const otherLiteral = node.types.some(
      (member) =>
        ts.isLiteralTypeNode(member) &&
        !ts.isStringLiteral(member.literal) &&
        member.literal.kind !== ts.SyntaxKind.NullKeyword
    )
    if (otherLiteral) {
      return this.violate(`a union of number or boolean literals (${node.getText()})`, node, ctx)
    }
    const literals: string[] = []
    const literalNodes: ts.TypeNode[] = []
    const schemas: { schema: Schema; node: ts.Node }[] = []
    let hasNull = false
    let hasUndefined = false
    for (let member of node.types) {
      while (ts.isParenthesizedTypeNode(member)) member = member.type
      if (ts.isLiteralTypeNode(member) && member.literal.kind === ts.SyntaxKind.NullKeyword) {
        hasNull = true
      } else if (member.kind === ts.SyntaxKind.UndefinedKeyword) {
        hasUndefined = true
      } else if (ts.isLiteralTypeNode(member) && ts.isStringLiteral(member.literal)) {
        literals.push(member.literal.text)
        literalNodes.push(member)
      } else {
        schemas.push({ schema: this.fromNode(member, ctx), node: member })
      }
    }
    if (literals.length > 0 && schemas.length > 0) {
      // 決まった値と、ほかの型の混ざり（`"a" | AccountKind` など）は、評価してから読む
      return this.fromType(this.checker.getTypeFromTypeNode(node), ctx, node)
    }
    literals.forEach((value, i) => this.checkLiteral(value, literalNodes[i] ?? node, ctx))
    return this.combine({ literals, schemas, hasNull, hasUndefined }, node, ctx)
  }

  /** 共用体の部分を、まとめる（文字の決まった値 → enum、1 つ → そのまま、物の並び → 判別つきの共用体） */
  combine(
    parts: {
      literals: readonly string[]
      schemas: readonly { schema: Schema; node: ts.Node }[]
      hasNull: boolean
      hasUndefined: boolean
    },
    node: ts.Node,
    ctx: Ctx
  ): Schema {
    if (parts.hasUndefined)
      return this.violate("T | undefined (write optional fields with ?)", node, ctx)
    let inner: Schema
    const [one] = parts.schemas
    if (parts.literals.length > 0) inner = { enum: parts.literals }
    else if (parts.schemas.length === 1 && one) inner = one.schema
    else if (parts.schemas.length === 0) return this.violate("a type that is only null", node, ctx)
    else inner = this.discriminated(parts.schemas, node, ctx)
    return parts.hasNull ? { anyOf: [inner, { type: "null" }] } : inner
  }

  discriminated(
    branches: readonly { schema: Schema; node: ts.Node }[],
    node: ts.Node,
    ctx: Ctx
  ): Schema {
    const objects = branches.map((branch) => this.objectOf(branch.schema))
    if (!objects.every((o): o is ObjectSchema => o !== undefined)) {
      return this.violate(
        `a union that cannot be discriminated (it mixes in non-objects: ${node.getText()})`,
        node,
        ctx
      )
    }
    const single = (schema: Schema | undefined): string | undefined =>
      schema && "enum" in schema && schema.enum.length === 1 ? schema.enum[0] : undefined
    const first = objects[0] as ObjectSchema
    const candidates = Object.keys(first.properties).filter((key) =>
      objects.every((o) => o.required.includes(key) && single(o.properties[key]) !== undefined)
    )
    const key = candidates.find((candidate) => {
      const tags = objects.map((o) => single(o.properties[candidate]))
      return new Set(tags).size === tags.length
    })
    if (key === undefined) {
      return this.violate(
        candidates.length > 0
          ? "a union whose discriminant values overlap (two-level discrimination)"
          : "a union that cannot be discriminated (no string literal field is present in every branch)",
        node,
        ctx
      )
    }
    // 判別の値は、決まった値の項目として、もう確かめてある
    return {
      oneOf: objects.map((o) =>
        this.withTag(o, key, single(o.properties[key]) as string, node, ctx, false)
      ),
      "x-discriminator": key
    }
  }

  /** 枝の物の、判別の項目を `const` にする（判別の項目を先頭に置く） */
  withTag(
    object: ObjectSchema,
    key: string,
    tag: string,
    node: ts.Node,
    ctx: Ctx,
    checkTag = true
  ): ObjectSchema {
    if (checkTag) this.checkName(tag, node, child(ctx, `.${key}`))
    const original = object.properties[key]
    const rest = Object.fromEntries(Object.entries(object.properties).filter(([k]) => k !== key))
    const description = original && "description" in original ? original.description : undefined
    return {
      type: "object",
      properties: { [key]: description ? { const: tag, description } : { const: tag }, ...rest },
      required: [key, ...object.required.filter((name) => name !== key)],
      additionalProperties: false
    }
  }

  /** Robustive-ts の `SwiftEnumCases<T>`: T の鍵ごとの枝。判別の項目は `case` */
  fromSwiftEnumCases(argument: ts.TypeNode, ctx: Ctx): Schema {
    const type = this.checker.getTypeFromTypeNode(argument)
    const branches: ObjectSchema[] = []
    for (const property of this.checker.getPropertiesOfType(type)) {
      const tag = property.getName()
      const declaration = property.valueDeclaration
      const pctx = child(ctx, `.${tag}`)
      const values =
        declaration && ts.isPropertySignature(declaration) && declaration.type
          ? this.fromNode(declaration.type, pctx)
          : this.fromType(this.checker.getTypeOfSymbol(property), pctx, declaration ?? argument)
      const object = this.objectOf(values)
      if (!object) {
        this.violate(
          "a SwiftEnumCases branch value is not an object",
          declaration ?? argument,
          pctx
        )
        continue
      }
      if ("case" in object.properties) {
        this.violate(
          "a SwiftEnumCases branch value has a field named case",
          declaration ?? argument,
          pctx
        )
        continue
      }
      branches.push(this.withTag(object, "case", tag, declaration ?? argument, ctx))
    }
    if (branches.length === 0) return this.violate("SwiftEnumCases has no branches", argument, ctx)
    return { oneOf: branches, "x-discriminator": "case" }
  }

  // ---- 検査器の型から ----

  fromType(type: ts.Type, ctx: Ctx, node: ts.Node): Schema {
    const flags = type.flags
    if (flags & ts.TypeFlags.Any) return this.violate("any", node, ctx)
    if (flags & ts.TypeFlags.Unknown) return this.violate("unknown", node, ctx)
    if (flags & ts.TypeFlags.Never) return this.violate("never", node, ctx)
    if (flags & ts.TypeFlags.Void) return this.violate("void", node, ctx)
    if (flags & (ts.TypeFlags.BigInt | ts.TypeFlags.BigIntLiteral)) {
      return this.violate("bigint", node, ctx)
    }
    if (flags & (ts.TypeFlags.ESSymbol | ts.TypeFlags.UniqueESSymbol)) {
      return this.violate("symbol", node, ctx)
    }
    if (flags & ts.TypeFlags.NonPrimitive) return this.violate("object", node, ctx)
    if (flags & ts.TypeFlags.TypeParameter) {
      return this.violate("generics that cannot be resolved (a type argument remains)", node, ctx)
    }
    if (flags & ts.TypeFlags.Boolean) return { type: "boolean" }
    if (flags & ts.TypeFlags.String) return { type: "string" }
    if (flags & ts.TypeFlags.Number) return { type: "integer" }
    if (flags & ts.TypeFlags.StringLiteral) {
      const value = (type as ts.StringLiteralType).value
      this.checkLiteral(value, node, ctx)
      return { enum: [value] }
    }
    if (flags & (ts.TypeFlags.NumberLiteral | ts.TypeFlags.BooleanLiteral)) {
      return this.violate(
        `a literal that is not a string (${this.checker.typeToString(type)})`,
        node,
        ctx
      )
    }
    if (flags & ts.TypeFlags.Null) return this.violate("a type that is only null", node, ctx)
    if (flags & ts.TypeFlags.Undefined) return this.violate("undefined", node, ctx)
    if (flags & ts.TypeFlags.EnumLike) return this.violate("a TypeScript enum", node, ctx)

    const alias = type.aliasSymbol
    if (alias && !type.aliasTypeArguments && alias !== ctx.self) {
      const declaration = alias.declarations?.[0]
      if (declaration && !this.isLibrary(declaration) && ts.isTypeAliasDeclaration(declaration)) {
        return this.refTo(alias, declaration, ctx, node)
      }
    }
    if (flags & ts.TypeFlags.Union) return this.fromUnionType(type as ts.UnionType, ctx, node)
    if (
      flags & ts.TypeFlags.Intersection &&
      (type as ts.IntersectionType).types.some((member) => member.flags & PRIMITIVE_FLAGS)
    ) {
      return this.violate(
        "an intersection of a primitive type and an object (a branded type, which cannot be reduced to the primitive type; write ids as aliases of the primitive type)",
        node,
        ctx
      )
    }
    if (flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) {
      return this.fromObjectType(type, ctx, node)
    }
    return this.violate(`an unreadable type (${this.checker.typeToString(type)})`, node, ctx)
  }

  fromUnionType(type: ts.UnionType, ctx: Ctx, node: ts.Node, dropUndefined = false): Schema {
    const literals: string[] = []
    const schemas: { schema: Schema; node: ts.Node }[] = []
    let hasNull = false
    let hasUndefined = false
    let trues = 0
    for (const member of type.types) {
      if (member.flags & ts.TypeFlags.Null) hasNull = true
      else if (member.flags & ts.TypeFlags.Undefined) hasUndefined = !dropUndefined
      else if (member.flags & ts.TypeFlags.StringLiteral) {
        const value = (member as ts.StringLiteralType).value
        this.checkLiteral(value, node, ctx)
        literals.push(value)
      } else if (member.flags & ts.TypeFlags.BooleanLiteral) trues++
      else schemas.push({ schema: this.fromType(member, ctx, node), node })
    }
    // `boolean` は、検査器では true と false の共用体
    if (trues === 2) schemas.push({ schema: { type: "boolean" }, node })
    else if (trues === 1) return this.violate("a boolean literal", node, ctx)
    if (literals.length > 0 && schemas.length > 0) {
      return this.violate(
        "a union that cannot be discriminated (it mixes string literals and other types)",
        node,
        ctx
      )
    }
    return this.combine(
      { literals: this.literalOrder(literals, node), schemas, hasNull, hasUndefined },
      node,
      ctx
    )
  }

  /**
   * 評価した文字の共用体の並びを、定義の順に戻す。検査器の並びは、型の作られた順で、定義の外の変更で変わりうる。
   * `(typeof X)[number]`、`(typeof X)[keyof typeof X]` は、X の値（`as const` の配列か物）の順。ほかは、文字の順
   */
  literalOrder(values: readonly string[], node: ts.Node): string[] {
    const sorted = [...values].sort(byCodeUnit)
    let target: ts.Node = node
    if (ts.isTypeAliasDeclaration(target)) target = target.type
    while (ts.isParenthesizedTypeNode(target)) target = (target as ts.ParenthesizedTypeNode).type
    if (!ts.isIndexedAccessTypeNode(target)) return sorted
    let objectType = target.objectType
    while (ts.isParenthesizedTypeNode(objectType)) objectType = objectType.type
    if (!ts.isTypeQueryNode(objectType)) return sorted
    const symbol = this.aliased(this.checker.getSymbolAtLocation(objectType.exprName))
    const declaration = symbol?.valueDeclaration
    if (!declaration || !ts.isVariableDeclaration(declaration) || !declaration.initializer) {
      return sorted
    }
    let initializer: ts.Expression = declaration.initializer
    while (ts.isAsExpression(initializer) || ts.isSatisfiesExpression(initializer)) {
      initializer = initializer.expression
    }
    const ordered: readonly ts.Node[] = ts.isArrayLiteralExpression(initializer)
      ? initializer.elements
      : ts.isObjectLiteralExpression(initializer)
        ? initializer.properties.map((p) => (ts.isPropertyAssignment(p) ? p.initializer : p))
        : []
    const texts = ordered.map((e) => (ts.isStringLiteral(e) ? e.text : undefined))
    const set = new Set(values)
    if (texts.length !== values.length || !texts.every((t) => t !== undefined && set.has(t))) {
      return sorted
    }
    return texts as string[]
  }

  /**
   * @param evidence 証拠の型の本体を読んでいるとき true（道具の印の項目を、読み飛ばす）
   */
  fromObjectType(type: ts.Type, ctx: Ctx, node: ts.Node, evidence = false): Schema {
    if (ctx.stack.includes(type)) {
      return this.violate(
        "generics that cannot be resolved (a self-referencing type that cannot be named)",
        node,
        ctx
      )
    }
    const deeper: Ctx = { ...ctx, stack: [...ctx.stack, type] }
    if (this.checker.isTupleType(type)) return this.violate("a tuple", node, ctx)
    if (this.checker.isArrayType(type)) {
      const [element] = this.checker.getTypeArguments(type as ts.TypeReference)
      if (element === undefined) return this.violate("an unreadable array", node, ctx)
      return { type: "array", items: this.fromType(element, child(deeper, "[]"), node) }
    }
    if (type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) {
      return this.violate("a function", node, ctx)
    }
    const symbol = type.getSymbol()
    const objectFlags = (type as ts.ObjectType).objectFlags ?? 0
    if (symbol && symbol.flags & ts.SymbolFlags.Class) {
      return this.violate(`a class (${symbol.getName()})`, node, ctx)
    }
    if (symbol && objectFlags & ts.ObjectFlags.Interface) {
      const declaration = symbol.declarations?.find(ts.isInterfaceDeclaration)
      if (declaration && this.isLibrary(declaration)) {
        const name = symbol.getName()
        return this.violate(
          name === "Date"
            ? "Date (write dates and times as ISO 8601 strings)"
            : `a library type (${name})`,
          node,
          ctx
        )
      }
      if (declaration && !declaration.typeParameters && symbol !== ctx.self) {
        return this.refTo(symbol, declaration, ctx, node)
      }
    }
    const properties = this.checker.getPropertiesOfType(type)
    const indexes = this.checker.getIndexInfosOfType(type)
    if (indexes.some((index) => !(index.type.flags & ts.TypeFlags.Never))) {
      return this.violate("an index signature type (a Record with content)", node, ctx)
    }
    const out: Record<string, Schema> = {}
    const required: string[] = []
    for (const property of properties) {
      const name = property.getName()
      const declaration = property.valueDeclaration
      const at = declaration ?? node
      const mark = this.markOf(property)
      if (mark !== undefined) {
        // 印の項目: 証拠の型の本体なら、読み飛ばす。ほかは、読めない（直し方を言う）
        if (mark === "tool" && evidence) continue
        const key =
          declaration && ts.getNameOfDeclaration(declaration)
            ? (ts.getNameOfDeclaration(declaration) as ts.Node).getText()
            : name
        // 名前を付けずに書いた Evidence<…> は、印の宣言（道具の中）でなく、使う所で言う
        this.violate(this.markProblem(mark, key), mark === "tool" ? node : at, ctx)
        continue
      }
      const fctx = child(deeper, `.${name}`)
      this.checkFieldName(name, at, fctx)
      const optional = (property.flags & ts.SymbolFlags.Optional) !== 0
      const propertyType = this.checker.getTypeOfSymbol(property)
      let schema: Schema
      if (
        declaration &&
        ts.isPropertySignature(declaration) &&
        declaration.type &&
        this.sameType(propertyType, this.checker.getTypeFromTypeNode(declaration.type), optional)
      ) {
        // 宣言の型のまま（具体化で変わっていない）: 構文で読むと、別名の名前が残る
        schema = this.fromNode(declaration.type, fctx)
      } else if (optional && propertyType.flags & ts.TypeFlags.Union) {
        schema = this.fromUnionType(propertyType as ts.UnionType, fctx, at, true)
      } else {
        schema = this.fromType(propertyType, fctx, at)
      }
      const description = declaration ? this.description(declaration) : undefined
      if (description) schema = { ...schema, description }
      out[name] = schema
      if (!optional) required.push(name)
    }
    return { type: "object", properties: out, required, additionalProperties: false }
  }

  /** 項目の型が、宣言の型と同じか（省ける項目は、検査器が足す undefined を除いて比べる） */
  sameType(propertyType: ts.Type, declared: ts.Type, optional: boolean): boolean {
    if (propertyType === declared) return true
    if (!optional || !(propertyType.flags & ts.TypeFlags.Union)) return false
    const members = (propertyType as ts.UnionType).types.filter(
      (t) => !(t.flags & ts.TypeFlags.Undefined)
    )
    const expected =
      declared.flags & ts.TypeFlags.Union ? (declared as ts.UnionType).types : [declared]
    return members.length === expected.length && members.every((t) => expected.includes(t))
  }

  // ---- requirements と、入口 ----

  read(requirementsFile: string, behaviorsDir: string, directiveFile: string): ReadContractResult {
    const indexFile = this.program.getSourceFile(requirementsFile)
    const requirementsScope: ViolationScope = { kind: "requirements" }
    if (!indexFile)
      throw new ContractReadError(`the use case list file does not exist: ${requirementsFile}`)
    let literal: ts.Expression | undefined
    let requirementsNode: ts.Node = indexFile
    for (const statement of indexFile.statements) {
      if (!ts.isVariableStatement(statement)) continue
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.name.text === "requirements") {
          literal = declaration.initializer
          requirementsNode = declaration
        }
      }
    }
    while (literal && (ts.isAsExpression(literal) || ts.isSatisfiesExpression(literal))) {
      literal = literal.expression
    }
    if (!literal || !ts.isObjectLiteralExpression(literal)) {
      this.violate("requirements is not written as an object literal", requirementsNode, {
        scope: requirementsScope,
        field: ""
      })
      return this.result([], null, { kinds: [] })
    }

    const domains: DomainEntry[] = []
    const directives: { symbol: ts.Symbol; node: ts.Node; at: ts.Node }[] = []
    /** requirements の、ユースケースごとの behavior のファイルの道（当たらないファイルを見つけるため） */
    const expectedBehaviors = new Set<string>()
    /** requirements の、ユースケースごとの入口の型のファイルの道（projects を書いた形。当たらないファイルを見つけるため） */
    const expectedEndpoints = new Set<string>()
    for (const domainProperty of literal.properties) {
      if (
        !ts.isPropertyAssignment(domainProperty) ||
        !ts.isObjectLiteralExpression(domainProperty.initializer)
      ) {
        this.violate("a domain is not written as <name>: { … }", domainProperty, {
          scope: requirementsScope,
          field: ""
        })
        continue
      }
      const domain = domainProperty.name.getText()
      const usecases: UsecaseEntry[] = []
      for (const usecaseProperty of domainProperty.initializer.properties) {
        const name = usecaseProperty.name?.getText()
        if (name !== undefined) {
          expectedBehaviors.add(join(behaviorsDir, domain, `${name}.behavior.ts`))
          if (this.endpointsDir !== undefined) {
            expectedEndpoints.add(endpointsFileOf(this.endpointsDir, domain, name))
          }
        }
        const usecase = this.readUsecase(domain, usecaseProperty, behaviorsDir, directives)
        if (usecase) usecases.push(usecase)
      }
      this.checkClassName(
        domain,
        domainProperty.name,
        { scope: { kind: "domain", domain }, field: "" },
        usecases.some((u) => !u.frontendOnly)
      )
      domains.push({ name: domain, usecases })
    }
    this.checkStrayBehaviors(behaviorsDir, expectedBehaviors)
    if (this.endpointsDir !== undefined)
      this.checkStrayEndpoints(this.endpointsDir, expectedEndpoints)
    const actors = this.actorsOf(domains)
    // ユースケースが 1 つも無ければ、指示の型は、指示の型のファイルが書き出す型から読む（registration-tables.md の 1 節）
    if (domains.every((d) => d.usecases.length === 0)) {
      const exported = this.exportedTypes(directiveFile)
      if (exported.length === 1) directives.push(...exported)
    }
    return this.result(domains, this.readDirective(directives), actors)
  }

  /**
   * ファイルが書き出す型（型の別名か interface。同じ名前の値の書き出しがあってもよい）。名前ごとに 1 つ。並びは、書いた順
   */
  exportedTypes(path: string): { symbol: ts.Symbol; node: ts.Node; at: ts.Node }[] {
    const file = this.program.getSourceFile(path)
    if (!file) return []
    const out: { symbol: ts.Symbol; node: ts.Node; at: ts.Node }[] = []
    for (const statement of file.statements) {
      if (!ts.isTypeAliasDeclaration(statement) && !ts.isInterfaceDeclaration(statement)) continue
      const exported = (ts.getModifiers(statement) ?? []).some(
        (m) => m.kind === ts.SyntaxKind.ExportKeyword
      )
      if (!exported) continue
      const symbol = this.checker.getSymbolAtLocation(statement.name)
      if (symbol === undefined || out.some((o) => o.symbol === symbol)) continue
      out.push({ symbol, node: statement.name, at: statement })
    }
    return out
  }

  /**
   * シーンの、動く側（SPEC 8.7 節）。名前の主語を、主語の一覧で引く: バックエンドはバックエンド、フロントエンドと
   * `ユーザ`／`user` はフロント、ほかのアクターは、入口（`hasEntry`）があればバックエンド、無ければフロント。システムと、
   * 一覧に無い主語は、誤り（注記 `@frontend` は、読まない）。goals も、主語は、これで見る（側は持たない）
   */
  sideOf(name: string, hasEntry: boolean): SideOf {
    const { subject, subjectName } = splitSceneName(name, this.subjects)
    const side = sceneSideOf(subject, hasEntry)
    if (side !== null) return { side }
    if (subject === "system") {
      return {
        problem: `the subject is "${subjectName ?? ""}" (the system, which does not say which side it runs on); in a product with a Java backend, name the side in the subject (change it to "${this.subjects.frontend[0] ?? ""}は" if it runs on the frontend, or "${this.subjects.backend[0] ?? ""}は" if it runs on the backend; goals too; SPEC 8.7)`
      }
    }
    return {
      problem:
        subjectName === null
          ? `cannot read the subject from the scene name (use the form "<subject>は…"; SPEC 4.10, 8.7)`
          : `the subject "${subjectName}" is not in the subject list (if it is a typo, fix the name; if it is a new actor, add it to subjects in the config; SPEC 4.10, 8.7)`
    }
  }

  /**
   * requirements の項目の値（`Scenario<シーンの型, 指示の型>` を継ぐクラスの名前。Robustive-ts 1.3.0 の形）から、
   * `extends Scenario<…>` と、`static readonly scenes = <定義の値>` を取る（scaffold-java.md の 2 節）。読めなければ、違反
   */
  scenarioOf(
    property: ts.ObjectLiteralElementLike,
    ctx: At
  ):
    | {
        declaration: ts.ClassDeclaration
        heritage: ts.ExpressionWithTypeArguments
        scenesNode: ts.TypeReferenceNode
        scenesValue: { property: ts.PropertyDeclaration; value: ts.Expression }
      }
    | undefined {
    const initializer = ts.isPropertyAssignment(property) ? property.initializer : undefined
    const shape =
      "the name of a class that extends Scenario<scenes type, directive type> (write export class XxxScenario extends Scenario<XxxScenes, DirectiveType> { static readonly scenes = XxxScenes } in the definition file, and xxx: XxxScenario in requirements; the Robustive-ts 1.3.0 form)"
    if (initializer && ts.isExpressionWithTypeArguments(initializer)) {
      this.violate(
        `the use case is in the old form (Scenario<…> written directly; up to Robustive-ts 1.2.0) and is not read; change it to ${shape}`,
        property,
        ctx
      )
      return undefined
    }
    const symbol =
      initializer && (ts.isIdentifier(initializer) || ts.isPropertyAccessExpression(initializer))
        ? this.aliased(this.checker.getSymbolAtLocation(initializer))
        : undefined
    const declaration = symbol?.declarations?.find(ts.isClassDeclaration)
    const heritage = declaration?.heritageClauses
      ?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword)
      ?.types.find((type) => type.expression.getText() === "Scenario")
    const scenesNode = heritage?.typeArguments?.[0]
    if (
      !declaration ||
      !heritage ||
      scenesNode === undefined ||
      !ts.isTypeReferenceNode(scenesNode)
    ) {
      this.violate(`the use case is not ${shape}`, property, ctx)
      return undefined
    }
    const scenesProperty = declaration.members.find(
      (member): member is ts.PropertyDeclaration =>
        ts.isPropertyDeclaration(member) &&
        ts.isIdentifier(member.name) &&
        member.name.text === "scenes" &&
        (ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Static) !== 0
    )
    if (!scenesProperty?.initializer) {
      this.violate(
        `the class ${declaration.name?.text ?? ""} that extends Scenario has no static readonly scenes (= the value of the scene definitions)`,
        declaration.name ?? declaration,
        ctx
      )
      return undefined
    }
    let value: ts.Expression = scenesProperty.initializer
    while (
      ts.isParenthesizedExpression(value) ||
      ts.isSatisfiesExpression(value) ||
      ts.isAsExpression(value)
    ) {
      value = value.expression
    }
    return {
      declaration,
      heritage,
      scenesNode,
      scenesValue: { property: scenesProperty, value }
    }
  }

  readUsecase(
    domain: string,
    property: ts.ObjectLiteralElementLike,
    behaviorsDir: string,
    directives: { symbol: ts.Symbol; node: ts.Node; at: ts.Node }[]
  ): UsecaseEntry | undefined {
    const usecase = property.name?.getText() ?? "?"
    const scope: ViolationScope = { kind: "usecase", domain, usecase }
    const found = this.scenarioOf(property, { scope, field: "" })
    if (!found) return undefined
    const { declaration, heritage, scenesNode, scenesValue } = found
    const initializer = heritage
    const directiveNode = heritage.typeArguments?.[1]
    const scenesSymbol = this.aliased(this.checker.getSymbolAtLocation(scenesNode.typeName))
    // 定義は、値で書く形（`const XxxScenes = { … } satisfies Scenes`。SPEC 4.1 節）
    const valueDeclaration = scenesSymbol?.declarations?.find(ts.isVariableDeclaration)
    const definition = valueDeclaration ? definitionOf(valueDeclaration) : null
    if (!valueDeclaration || !definition) {
      this.violate(
        "the scenes type does not point to a definition in the value form (export const XxxScenes = { basics: … } satisfies Scenes and export type XxxScenes = typeof XxxScenes; from Robustive-ts 1.3.0)",
        scenesSymbol?.declarations?.[0] ?? scenesNode,
        { scope, field: "" }
      )
      return undefined
    }
    // `static readonly scenes` は、シーンの型と同じ定義を指す
    const scenesValueSymbol = this.aliased(this.checker.getSymbolAtLocation(scenesValue.value))
    if (scenesValueSymbol?.valueDeclaration !== valueDeclaration) {
      this.violate(
        `static readonly scenes (${scenesValue.value.getText()}) of the class that extends Scenario differs from the definition of the scenes type (${scenesNode.getText()}) (make it static readonly scenes = ${valueDeclaration.name.getText()})`,
        scenesValue.property,
        { scope, field: "" }
      )
      return undefined
    }
    const scenesDeclaration: ts.Node = valueDeclaration
    if (directiveNode) {
      const directiveSymbol = ts.isTypeReferenceNode(directiveNode)
        ? this.aliased(this.checker.getSymbolAtLocation(directiveNode.typeName))
        : undefined
      if (directiveSymbol && ts.isTypeReferenceNode(directiveNode)) {
        directives.push({ symbol: directiveSymbol, node: directiveNode, at: initializer })
      } else {
        this.violate("the directive type is not a named type", directiveNode, { scope, field: "" })
      }
    }

    // 定義の物の文字の型（`satisfies Scenes` や `Scenario` の宣言を引けなくても読める）
    const scenesType = this.checker.getTypeAtLocation(definition.literal)
    const sceneSymbols = {} as Record<Course, ts.Symbol[]>
    for (const course of COURSES) {
      const courseSymbol = scenesType.getProperty(course)
      sceneSymbols[course] = []
      if (!courseSymbol) {
        this.violate(`the scenes type has no ${course}`, scenesDeclaration, {
          scope,
          field: course
        })
        continue
      }
      // `empty` と、ほかの式のコースは、シーンが無い（ほかの式は、定義の読み手が警告する）
      if (definition.courses.get(course)?.kind !== "object") continue
      const courseType = this.checker.getTypeOfSymbol(courseSymbol)
      if (
        this.checker
          .getIndexInfosOfType(courseType)
          .some((index) => !(index.type.flags & ts.TypeFlags.Never))
      ) {
        this.violate(
          `${course} is an index signature type`,
          courseSymbol.valueDeclaration ?? scenesDeclaration,
          {
            scope,
            field: course
          }
        )
      }
      sceneSymbols[course] = this.checker.getPropertiesOfType(courseType)
    }

    // 動く側（basics と alternatives）。アクターのシーンは、入口があればバックエンドなので、入口を先に探す。
    // バックエンドのシーンが 1 つでもあれば、言語をまたぐユースケース。goals は、主語だけを見る（側は持たない）
    const endpoints = this.findEndpoints(domain, usecase, behaviorsDir, property)
    const entryNames = new Set(
      endpoints === undefined
        ? []
        : this.checker.getPropertiesOfType(endpoints.type).map((entry) => entry.getName())
    )
    const sides = new Map<string, SceneSide>()
    for (const course of COURSES) {
      for (const symbol of sceneSymbols[course]) {
        const name = symbol.getName()
        const found = this.sideOf(name, course !== "goals" && entryNames.has(name))
        if ("side" in found) {
          if (course !== "goals") sides.set(name, found.side)
        } else {
          this.violate(found.problem, symbol.valueDeclaration ?? scenesDeclaration, {
            scope: { kind: "scene", domain, usecase, course, scene: name },
            field: ""
          })
        }
      }
    }
    const crossing = [...sides.values()].includes("backend")
    this.checkClassName(usecase, property.name ?? property, { scope, field: "" }, crossing)
    const authorizations = this.authorizationsOf(declaration, sceneSymbols, { scope, field: "" })
    const description = this.description(scenesDeclaration)
    const head = {
      name: usecase,
      definedAt: this.place(scenesDeclaration),
      ...(description ? { description } : {})
    }

    if (!crossing) {
      for (const course of COURSES) {
        for (const symbol of sceneSymbols[course]) {
          const ctx = {
            scope: { kind: "scene", domain, usecase, course, scene: symbol.getName() } as const,
            field: ""
          }
          this.checkName(symbol.getName(), symbol.valueDeclaration ?? scenesDeclaration, ctx, false)
        }
      }
      // フロントの中だけのユースケースに、入口は書けない（入口のあるアクターのシーンは、バックエンドになるので、ここに
      // 来るのは、フロントエンドと `ユーザ`／`user` のシーンか、basics にも alternatives にも無い名前）
      if (endpoints !== undefined) {
        for (const entry of this.checker.getPropertiesOfType(endpoints.type)) {
          const scene = entry.getName()
          this.violate(
            this.entryProblem(scene, sides.get(scene), sceneSymbols),
            entry.valueDeclaration ?? endpoints.declaration,
            { scope: { kind: "endpoint", domain, usecase, scene }, field: "" }
          )
        }
      }
      return {
        ...head,
        frontendOnly: true,
        courses: Object.fromEntries(
          COURSES.map((course) => [
            course,
            sceneSymbols[course].map((s) => ({ name: s.getName() }))
          ])
        ) as Record<Course, { name: string }[]>,
        authorizations
      }
    }

    // シーンの名前は、シナリオ全体で 1 つ（SPEC 4.7 節、8.7 節。decisions/042）。定義の誤りとしても言う（どの命令も）が、
    // 中立の形は、作らずに止まる（手で書く振る舞いの欄が、名前だけでシーンを引くため）
    const seenScenes = new Map<string, Course>()
    for (const course of COURSES) {
      for (const symbol of sceneSymbols[course]) {
        const name = symbol.getName()
        const earlier = seenScenes.get(name)
        if (earlier !== undefined) {
          this.violate(
            `scenes with the same name are in the courses ${earlier} and ${course} (a scene name is unique in the whole scenario; if the processing differs, give them different names)`,
            symbol.valueDeclaration ?? scenesDeclaration,
            { scope: { kind: "scene", domain, usecase, course, scene: name }, field: "" }
          )
        } else seenScenes.set(name, course)
      }
    }
    const courses = {} as Record<Course, SceneEntry[]>
    for (const course of COURSES) {
      courses[course] = sceneSymbols[course].map((symbol) =>
        this.readScene(domain, usecase, course, symbol, scenesDeclaration, sides, entryNames)
      )
    }
    const crossingUsecase: CrossingUsecase = {
      ...head,
      frontendOnly: false,
      courses,
      authorizations,
      endpoints:
        endpoints === undefined
          ? null
          : this.readEndpoints(domain, usecase, endpoints, courses, sceneSymbols)
    }
    return crossingUsecase
  }

  /** 入口が、バックエンドで動くシーンでない所にあるときの、誤りの文 */
  entryProblem(
    scene: string,
    side: SceneSide | undefined,
    sceneSymbols: Record<Course, ts.Symbol[]>
  ): string {
    const known = (["basics", "alternatives"] as const).some((c) =>
      sceneSymbols[c].some((s) => s.getName() === scene)
    )
    if (!known)
      return "an entry point named after a scene that is in neither basics nor alternatives"
    if (side !== "frontend") {
      return "an entry point on a scene whose side cannot be determined (fix the subject in the scene name; SPEC 8.7)"
    }
    const { subject, subjectName } = splitSceneName(scene, this.subjects)
    const backend = `"${this.subjects.backend[0] ?? ""}は"`
    const where = `write entry points on scenes whose subject is the backend (${backend}), or on scenes of actors other than "ユーザ" / "user"`
    return subject === "user"
      ? `an entry point on a scene of an actor who operates the screens (subject "${subjectName ?? ""}"; a scene that runs on the frontend); ${where} (move the entry point to a later scene; SPEC 8.7)`
      : `an entry point on a frontend scene (subject "${subjectName ?? ""}"; a scene that runs on the frontend); ${where} (move the entry point to a later scene, or change the subject to ${backend}; SPEC 8.7)`
  }

  readScene(
    domain: string,
    usecase: string,
    course: Course,
    symbol: ts.Symbol,
    fallback: ts.Node,
    sides: ReadonlyMap<string, SceneSide>,
    entryNames: ReadonlySet<string>
  ): SceneEntry {
    const name = symbol.getName()
    const declaration = symbol.valueDeclaration ?? fallback
    const ctx: Ctx = {
      scope: { kind: "scene", domain, usecase, course, scene: name },
      field: "",
      stack: []
    }
    this.checkName(name, declaration, ctx)
    const side = course === "goals" ? undefined : sides.get(name)
    // 引数は、`withValues<T>()` の T。`empty` と、ほかの式（定義の読み手が警告する）は、引数の無いシーン（SPEC 4.1 節）
    let params: Schema
    if (ts.isPropertyAssignment(declaration)) {
      const value = sceneValueOf(declaration.initializer)
      params = value.kind === "withValues" ? this.fromNode(value.params, ctx) : EMPTY_OBJECT
    } else {
      params = this.fromType(this.checker.getTypeOfSymbol(symbol), ctx, declaration)
    }
    // 証拠の型を置けない所（SPEC 8.7.1 節）: goals、フロントエンドのシーン、入口のあるシーンの値
    const forbidden =
      course === "goals"
        ? "goals values go to the frontend"
        : side === "frontend"
          ? "values of frontend scenes"
          : entryNames.has(name)
            ? "values of scenes with an entry point (an entry point only checks the shape of the incoming values; it cannot make evidence)"
            : undefined
    if (forbidden !== undefined) this.forbidEvidence(params, forbidden, declaration, ctx)
    const object = this.objectOf(params)
    if (!object) this.violate("the scene argument is not an object", declaration, ctx)
    else if (course === "goals") {
      for (const field of Object.keys(object.properties)) {
        if (RESPONSE_RESERVED_NAMES.has(field)) {
          this.violate(
            `a goal field that clashes with a reserved name of the response body (${field})`,
            declaration,
            child(ctx, `.${field}`)
          )
        }
      }
    }
    const description = this.description(declaration)
    return {
      name,
      ...(side ? { side } : {}),
      ...(description ? { description } : {}),
      params
    }
  }

  /**
   * どのユースケースにも当たらない behavior のファイルで、入口の型（`…Endpoints` か、create…Behavior の返り値の
   * `WithEndpoints`）を持つものを止める。入口の型は、ファイルの道（`<ドメイン>/<ユースケース>.behavior.ts`）で引くので、
   * ユースケースかドメインの名前だけを変えると、そのユースケースの入口が、黙って消えるため
   */
  checkStrayBehaviors(behaviorsDir: string, expected: ReadonlySet<string>): void {
    const prefix = behaviorsDir.endsWith(sep) ? behaviorsDir : `${behaviorsDir}${sep}`
    for (const file of this.program.getSourceFiles()) {
      const path = resolve(file.fileName)
      if (!path.startsWith(prefix) || !path.endsWith(".behavior.ts") || expected.has(path)) continue
      const marker = this.endpointsMarker(file)
      if (!marker) continue
      const parts = relative(behaviorsDir, path).split(sep)
      const usecase = parts.pop()?.replace(/\.behavior\.ts$/, "") ?? "?"
      const domain = parts.join(".")
      this.violate(
        `a behavior file that matches no use case (it has the entry point type ${marker.name}); requirements has no ${domain}.${usecase} (if you renamed the use case or the domain, also align the file path and the name of the entry point type)`,
        marker.node,
        { scope: { kind: "usecase", domain, usecase }, field: "" }
      )
    }
  }

  /**
   * どのユースケースにも当たらない、入口の型のファイル（`<ドメイン>/<名前>.endpoints.ts`。projects.md の 11 節）を止める。
   * 入口の型は、ファイルの道で引くので、ファイルの名前を間違えると、そのユースケースの入口が、黙って消えるため
   * （当たらない behavior のファイルと、同じ扱い）
   */
  checkStrayEndpoints(endpointsDir: string, expected: ReadonlySet<string>): void {
    const prefix = endpointsDir.endsWith(sep) ? endpointsDir : `${endpointsDir}${sep}`
    for (const file of this.program.getSourceFiles()) {
      const path = resolve(file.fileName)
      if (!path.startsWith(prefix) || !path.endsWith(".endpoints.ts") || expected.has(path))
        continue
      const parts = relative(endpointsDir, path).split(sep)
      const usecase = parts.pop()?.replace(/\.endpoints\.ts$/, "") ?? "?"
      const domain = parts.join(".")
      const [first] = file.statements
      this.violate(
        `a file of entry point types that matches no use case; requirements has no ${domain}.${usecase} (if you renamed the use case or the domain, also align the file path)`,
        first ?? file,
        { scope: { kind: "usecase", domain, usecase }, field: "" }
      )
    }
  }

  /** `create…Behavior` の返り値（振る舞いを作る関数）が返す型 */
  behaviorTypeOf(maker: ts.FunctionDeclaration): ts.Type | undefined {
    const signature = this.checker.getSignatureFromDeclaration(maker)
    const behaviorMaker = signature && this.checker.getReturnTypeOfSignature(signature)
    const [inner] = behaviorMaker?.getCallSignatures() ?? []
    return inner && this.checker.getReturnTypeOfSignature(inner)
  }

  /** behavior のファイルが持つ、入口の型の名前（無ければ undefined） */
  endpointsMarker(file: ts.SourceFile): { name: string; node: ts.Node } | undefined {
    for (const statement of file.statements) {
      if (ts.isTypeAliasDeclaration(statement) && /Endpoints$/.test(statement.name.text)) {
        return { name: statement.name.text, node: statement }
      }
    }
    for (const statement of file.statements) {
      if (
        !ts.isFunctionDeclaration(statement) ||
        !statement.name ||
        !/^create.+Behavior$/.test(statement.name.text)
      ) {
        continue
      }
      if (this.behaviorTypeOf(statement)?.aliasSymbol?.getName() === "WithEndpoints") {
        return {
          name: `WithEndpoints in the return type of ${statement.name.text}`,
          node: statement
        }
      }
    }
    return undefined
  }

  /**
   * 入口の型を探す。projects があれば、定義の隣のファイルから（findEndpointsBeside）。無ければ、behavior から、2 つの辿り方で。
   * どちらにも無ければ undefined（入口がまだ無い）
   */
  findEndpoints(
    domain: string,
    usecase: string,
    behaviorsDir: string,
    at: ts.Node
  ): FoundEndpoints | undefined {
    if (this.endpointsDir !== undefined) {
      return this.findEndpointsBeside(domain, usecase, this.endpointsDir, [behaviorsDir])
    }
    const scope: ViolationScope = { kind: "usecase", domain, usecase }
    const pascal = usecase.charAt(0).toUpperCase() + usecase.slice(1)
    const typeName = `${pascal}Endpoints`
    const file = this.program.getSourceFile(join(behaviorsDir, domain, `${usecase}.behavior.ts`))
    if (!file) return undefined
    let byName: ts.TypeAliasDeclaration | undefined
    const makers: ts.FunctionDeclaration[] = []
    for (const statement of file.statements) {
      if (ts.isTypeAliasDeclaration(statement) && statement.name.text === typeName) {
        byName = statement
      }
      if (
        ts.isFunctionDeclaration(statement) &&
        statement.name &&
        /^create.+Behavior$/.test(statement.name.text)
      ) {
        makers.push(statement)
      }
    }
    if (makers.length > 1) {
      this.violate(
        `there are ${makers.length} create…Behavior functions (the entry point type cannot be followed through the value type)`,
        makers[1] as ts.Node,
        { scope, field: "" }
      )
      return undefined
    }
    let byValue: ts.Type | undefined
    const maker = makers[0]
    if (maker) {
      const behavior = this.behaviorTypeOf(maker)
      if (behavior?.aliasSymbol?.getName() === "WithEndpoints" && behavior.aliasTypeArguments) {
        byValue = behavior.aliasTypeArguments[2]
      }
    }
    if (!byName && !byValue) return undefined
    if (!byName) {
      this.violate(
        `the entry point types disagree: the return type of ${maker?.name?.text ?? ""} has an entry point type, but there is no type ${typeName} named by the convention`,
        maker ?? at,
        { scope, field: "" }
      )
      return undefined
    }
    const named = this.checker.getTypeAtLocation(byName.name)
    if (!byValue) {
      this.violate(
        `the entry point types disagree: ${typeName} exists, but ${maker ? `the return type of ${maker.name?.text ?? ""}` : "create…Behavior"} is not WithEndpoints<…, ${typeName}>`,
        maker ?? byName,
        { scope, field: "" }
      )
      return undefined
    }
    if (!this.sameEndpoints(named, byValue)) {
      this.violate(
        `the entry point types disagree: ${typeName} differs from the entry point type in the return type of ${maker?.name?.text ?? ""} (${this.checker.typeToString(byValue)})`,
        maker ?? byName,
        { scope, field: "" }
      )
      return undefined
    }
    return { type: named, declaration: byName }
  }

  /** 入口の型と、create…Behavior の返り値の型の入口の型が、同じものか */
  sameEndpoints(named: ts.Type, byValue: ts.Type): boolean {
    return (
      named === byValue ||
      (this.checker.isTypeAssignableTo(named, byValue) &&
        this.checker.isTypeAssignableTo(byValue, named))
    )
  }

  /**
   * projects を書いた形の、入口の型（projects.md の 7 節）。定義の隣のファイル（`<endpointsDir>/<ドメイン>/<ユースケース>.endpoints.ts`）
   * の `<Usecase>Endpoints` を、名前で読む。behavior は、読まなくても、入口の型が決まる。behavior があれば（behaviorsDirs の
   * 並びの、どれでも。フロントが 2 つ以上になれば、全部のフロント）、behavior に `<Usecase>Endpoints` を宣言していないこと、
   * `create…Behavior` の返り値の型が `WithEndpoints<B, Z, E, …>` なら、E が、このファイルの型と同じであることを確かめる
   * （違えば、止める）。ファイルか型が無ければ undefined（入口がまだ無い）
   */
  findEndpointsBeside(
    domain: string,
    usecase: string,
    endpointsDir: string,
    behaviorsDirs: readonly string[]
  ): FoundEndpoints | undefined {
    const scope: ViolationScope = { kind: "usecase", domain, usecase }
    const pascal = usecase.charAt(0).toUpperCase() + usecase.slice(1)
    const typeName = `${pascal}Endpoints`
    const path = endpointsFileOf(endpointsDir, domain, usecase)
    // 言う文の道は、流したフォルダから見た道（projects.md の 4 節）
    const shown = relative(process.cwd(), path).split(sep).join("/") || path
    const byName = this.program
      .getSourceFile(path)
      ?.statements.find(
        (s): s is ts.TypeAliasDeclaration =>
          ts.isTypeAliasDeclaration(s) && s.name.text === typeName
      )
    const named = byName && this.checker.getTypeAtLocation(byName.name)
    let agreed = true
    for (const behaviorsDir of behaviorsDirs) {
      const file = this.program.getSourceFile(join(behaviorsDir, domain, `${usecase}.behavior.ts`))
      if (!file) continue
      const makers: ts.FunctionDeclaration[] = []
      for (const statement of file.statements) {
        if (ts.isTypeAliasDeclaration(statement) && statement.name.text === typeName) {
          this.violate(
            `the entry point type ${typeName} is declared in the behavior; when the config has projects, write it in the file beside the definition (${shown}) and import it from there`,
            statement,
            { scope, field: "" }
          )
          agreed = false
        }
        if (
          ts.isFunctionDeclaration(statement) &&
          statement.name &&
          /^create.+Behavior$/.test(statement.name.text)
        ) {
          makers.push(statement)
        }
      }
      if (makers.length > 1) {
        this.violate(
          `there are ${makers.length} create…Behavior functions (the entry point type cannot be followed through the value type)`,
          makers[1] as ts.Node,
          { scope, field: "" }
        )
        agreed = false
        continue
      }
      const maker = makers[0]
      if (maker === undefined) continue
      const behavior = this.behaviorTypeOf(maker)
      if (behavior?.aliasSymbol?.getName() !== "WithEndpoints" || !behavior.aliasTypeArguments) {
        continue
      }
      const byValue = behavior.aliasTypeArguments[2]
      if (byValue === undefined) continue
      if (named === undefined) {
        this.violate(
          `the entry point types disagree: the return type of ${maker.name?.text ?? ""} has an entry point type, but there is no type ${typeName} in ${shown}`,
          maker,
          { scope, field: "" }
        )
        agreed = false
      } else if (!this.sameEndpoints(named, byValue)) {
        this.violate(
          `the entry point types disagree: ${typeName} (${shown}) differs from the entry point type in the return type of ${maker.name?.text ?? ""} (${this.checker.typeToString(byValue)})`,
          maker,
          { scope, field: "" }
        )
        agreed = false
      }
    }
    if (!agreed || byName === undefined || named === undefined) return undefined
    return { type: named, declaration: byName }
  }

  readEndpoints(
    domain: string,
    usecase: string,
    found: FoundEndpoints,
    courses: Record<Course, SceneEntry[]>,
    sceneSymbols: Record<Course, ts.Symbol[]>
  ): EndpointsEntry {
    const entries: EndpointEntry[] = []
    for (const property of this.checker.getPropertiesOfType(found.type)) {
      const scene = property.getName()
      const declaration = property.valueDeclaration ?? found.declaration
      const ctx: Ctx = { scope: { kind: "endpoint", domain, usecase, scene }, field: "", stack: [] }
      const basics = courses.basics.find((s) => s.name === scene)
      const alternatives = courses.alternatives.find((s) => s.name === scene)
      const course = basics ? "basics" : alternatives ? "alternatives" : undefined
      const side = (basics ?? alternatives)?.side
      if (!course || side !== "backend") {
        // 入口は、バックエンドのシーンにだけ書ける（SPEC 8.7 節）
        this.violate(this.entryProblem(scene, side, sceneSymbols), declaration, ctx)
        continue
      }
      const request =
        ts.isPropertySignature(declaration) && declaration.type
          ? this.fromNode(declaration.type, ctx)
          : this.fromType(this.checker.getTypeOfSymbol(property), ctx, declaration)
      if (!this.objectOf(request))
        this.violate("the entry point value is not an object", declaration, ctx)
      this.forbidEvidence(request, "entry point values (values from outside)", declaration, ctx)
      entries.push({ scene, course, definedAt: this.place(declaration), request })
    }
    return {
      typeName: found.declaration.name.text,
      definedAt: this.place(found.declaration),
      entries
    }
  }

  readDirective(
    directives: readonly { symbol: ts.Symbol; node: ts.Node; at: ts.Node }[]
  ): DirectiveEntry | null {
    const [first] = directives
    if (first === undefined) return null
    for (const other of directives.slice(1)) {
      if (other.symbol !== first.symbol) {
        this.violate(
          `the directive type differs between use cases (${first.symbol.getName()} and ${other.symbol.getName()})`,
          other.node,
          { scope: { kind: "directive", name: other.symbol.getName() }, field: "" }
        )
      }
    }
    const name = first.symbol.getName()
    const declaration = first.symbol.declarations?.find(ts.isTypeAliasDeclaration)
    const ctx: Ctx = {
      scope: { kind: "directive", name },
      field: "",
      self: first.symbol,
      stack: []
    }
    if (!declaration) {
      this.violate("the directive type is not a type alias", first.node, ctx)
      return null
    }
    this.checkClassName(name, declaration, ctx)
    const schema = this.fromNode(declaration.type, ctx)
    let description = this.description(declaration)
    // `SwiftEnumCases<Ctx>` なら、説明は Ctx の型に書いてあることが多い
    if (!description && ts.isTypeReferenceNode(declaration.type)) {
      const argument = declaration.type.typeArguments?.[0]
      const argumentSymbol =
        argument && ts.isTypeReferenceNode(argument)
          ? this.aliased(this.checker.getSymbolAtLocation(argument.typeName))
          : undefined
      const argumentDeclaration = argumentSymbol?.declarations?.[0]
      if (argumentDeclaration) description = this.description(argumentDeclaration)
    }
    return {
      name,
      definedAt: this.place(declaration),
      ...(description ? { description } : {}),
      schema
    }
  }

  // ---- だれが始められるか（static authorizations）と、アクターの種別 ----

  /**
   * Scenario のクラスの `static authorizations`（SPEC 4.12 節。読み方は、図の読み手と同じ scenarioAuthorizationsOf）。
   * 無いか、読めなければ、違反（クラスの名前で言う）。その Scenes のそのコースに無い名前は、読み飛ばす（型の検査が
   * 止める）。中身の無いコースは、鍵ごと出さない。種別の名前は、Java の enum の定数になる
   */
  authorizationsOf(
    declaration: ts.ClassDeclaration,
    sceneSymbols: Record<Course, ts.Symbol[]>,
    ctx: At
  ): Record<string, AuthorizationGrantEntry> {
    const className = declaration.name?.text ?? ""
    const node = declaration.name ?? declaration
    const found = scenarioAuthorizationsOf(declaration)
    if (!found.authorizations) {
      this.violate(
        `${className}: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)`,
        node,
        ctx
      )
      return {}
    }
    if (found.grants === null || found.grants === undefined) {
      this.violate(
        `${className}: cannot read static authorizations (write them directly as an object literal)`,
        node,
        ctx
      )
      return {}
    }
    const out: Record<string, AuthorizationGrantEntry> = {}
    for (const grant of found.grants) {
      if (grant.kind in out) continue
      this.checkName(grant.kind, node, { ...ctx, field: `authorizations.${grant.kind}` })
      const entry: { basics?: string[]; alternatives?: string[] } = {}
      for (const course of ["basics", "alternatives"] as const) {
        const names = grant[course].filter((name) =>
          sceneSymbols[course].some((symbol) => symbol.getName() === name)
        )
        if (names.length > 0) entry[course] = names
      }
      out[grant.kind] = entry
    }
    return out
  }

  /**
   * アクターの種別: 全部のユースケースの authorizations の鍵を、定義の順に、初めて出た順で集め、そのあとに、設定の
   * `subjects.actors` の表の鍵のうち、まだ無いものを、設定に書いた順で足す（表でなければ、足さない。java-usecase-api.md の 3 節）。
   * サインインしていない人の種別には、`signsInAs`（サインインしたあとの種別）を添える
   */
  actorsOf(domains: readonly DomainEntry[]): ActorsEntry {
    const names: string[] = []
    for (const domain of domains) {
      for (const usecase of domain.usecases) {
        for (const kind of Object.keys(usecase.authorizations)) {
          if (!names.includes(kind)) names.push(kind)
        }
      }
    }
    for (const [kind] of this.subjects.actorNames ?? []) {
      if (!names.includes(kind)) names.push(kind)
    }
    // サインインしていない人の種別に、サインインしたあとの種別を添える（specifications/authorizations.md の 7.3 節）
    const signIn = new Map(this.subjects.signIn ?? [])
    return {
      kinds: names.map((name) => {
        const to = signIn.get(name)
        return to === undefined ? { name } : { name, signsInAs: [...to] }
      })
    }
  }

  // ---- まとめ ----

  /** 名前つきの型を使う所を、シーン、入口、指示まで辿る */
  usersOf(name: string, seen = new Set<string>()): string[] {
    if (seen.has(name)) return []
    seen.add(name)
    const state = this.definitions.get(name)
    if (!state) return []
    const out = new Set<string>()
    for (const user of state.users) {
      if (user.startsWith("$defs.")) {
        for (const u of this.usersOf(user.slice("$defs.".length), seen)) out.add(u)
      } else out.add(user)
    }
    return [...out].sort(byCodeUnit)
  }

  /**
   * 証拠の型の、中立の形の中身（SPEC 8.7.1 節）。じかの親（印の集まりを真に含むもののうち、いちばん近いもの）、手書きの
   * クラスの名前（定義のファイルの名前から）。同じ印の集まりの証拠の型、親と型の違う項目、手書きのクラスの名前の
   * ぶつかりは、違反（違反を足すので、result の違反の確かめより先に呼ぶ）
   */
  evidenceEntries(): Record<string, EvidenceEntry> {
    const names = [...this.evidences.keys()].sort(byCodeUnit)
    const includes = (outer: readonly string[], inner: readonly string[]): boolean =>
      inner.length < outer.length && inner.every((mark) => outer.includes(mark))
    const out: Record<string, EvidenceEntry> = {}
    const holders = new Map<string, string>()
    for (const name of names) {
      const state = this.evidences.get(name) as EvidenceState
      const ctx: At = { scope: { kind: "definition", name }, field: "" }
      const twin = names.find(
        (other) =>
          other < name && this.evidences.get(other)?.marks.join("\0") === state.marks.join("\0")
      )
      if (twin !== undefined) {
        this.violate(
          `has the same set of marks as the evidence type ${twin} (${state.marks.join(", ")}); give the marks different names`,
          state.declaration,
          ctx
        )
      }
      const above = names.filter((other) =>
        includes(state.marks, this.evidences.get(other)?.marks ?? [])
      )
      const parents = above.filter(
        (p) =>
          !above.some((q) =>
            includes(this.evidences.get(q)?.marks ?? [], this.evidences.get(p)?.marks ?? [])
          )
      )
      const own = this.objectOf(this.definitionSchema(name))
      for (const parent of parents) {
        const theirs = this.objectOf(this.definitionSchema(parent))
        for (const [key, schema] of Object.entries(theirs?.properties ?? {})) {
          const mine = own?.properties[key]
          if (mine === undefined || JSON.stringify(mine) !== JSON.stringify(schema)) {
            this.violate(
              `the field ${key} has a different type from the parent evidence type ${parent} (a field keeps the type of the parent)`,
              state.declaration,
              { ...ctx, field: key }
            )
          }
        }
      }
      const file = this.fileOf(state.declaration)
      const holder = evidenceHolderName(file)
      this.checkClassName(holder, state.declaration, { ...ctx, field: "" })
      const earlier = holders.get(holder)
      if (earlier !== undefined && earlier !== file) {
        this.violate(
          `the hand-written evidence class name ${holder} (from the definition file name) clashes with the evidence types of ${earlier} (give the files different names)`,
          state.declaration,
          ctx
        )
      }
      holders.set(holder, file)
      out[name] = {
        holder,
        definedAt: this.place(state.declaration),
        marks: state.marks,
        extends: parents
      }
    }
    for (const [holder, file] of holders) {
      if (this.definitions.has(holder)) {
        const declaration = this.definitions.get(holder)?.declaration as ts.Declaration
        this.violate(
          `the named type ${holder} has the same name as the hand-written evidence class (from ${file}) (give the type or the file a different name)`,
          declaration,
          { scope: { kind: "definition", name: holder }, field: "" }
        )
      }
    }
    return out
  }

  /** 名前つきの型の、読んだ中身（読めていなければ、空の物） */
  definitionSchema(name: string): Schema {
    const state = this.definitions.get(name)
    return state === undefined || state.schema === "pending" ? EMPTY_OBJECT : state.schema
  }

  result(
    domains: DomainEntry[],
    directive: DirectiveEntry | null,
    actors: ActorsEntry
  ): ReadContractResult {
    const evidences = this.evidenceEntries()
    if (this.violations.length > 0) {
      const violations = this.violations.map((v) =>
        v.scope.kind === "definition" ? { ...v, usedBy: this.usersOf(v.scope.name) } : v
      )
      violations.sort(
        (a, b) =>
          byCodeUnit(a.location.file, b.location.file) ||
          a.location.line - b.location.line ||
          byCodeUnit(formatViolation(a), formatViolation(b))
      )
      const unique = violations.filter(
        (v, i) => i === 0 || formatViolation(v) !== formatViolation(violations[i - 1] as Violation)
      )
      return { ok: false, violations: unique }
    }
    const $defs: Record<string, Schema> = {}
    for (const [name, state] of this.definitions) {
      if (state.schema === "pending") continue
      if (isEmptyObject(state.schema) && !this.evidences.has(name)) continue
      $defs[name] = state.schema
    }
    return {
      ok: true,
      contract: {
        formatVersion: FORMAT_VERSION,
        domains,
        directive,
        actors,
        evidences,
        $defs
      }
    }
  }
}

/** フォルダの下の（奥も）、名前が suffix で終わるファイル。フォルダが無ければ空 */
function filesEndingWith(directory: string, suffix: string): string[] {
  let names: string[]
  try {
    names = readdirSync(directory)
  } catch {
    return []
  }
  return names.flatMap((name) => {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) return filesEndingWith(path, suffix)
    return name.endsWith(suffix) ? [path] : []
  })
}

/** 入口の型を書く、定義の隣のファイル（projects.md の 7 節。`<根>/<ドメイン>/<ユースケース>.endpoints.ts`） */
export const endpointsFileOf = (root: string, domain: string, usecase: string): string =>
  join(root, domain, `${usecase}.endpoints.ts`)

/** 定義を読んで、中立の形を作る。線の外の型と、名前の問題があれば、全部を返す */
export function readContract(options: ReadContractOptions): ReadContractResult {
  const fronts = options.frontends ?? []
  if (fronts.length < 2) return readContractOnce(options)
  // フロントごとに読む（projects.md の 8 節）。違反は、全部のフロントのものを、同じ順と重なりの除き方で並べる
  const unrooted = fronts.map((f) => resolve(f.root))
  const results = fronts.map((f) =>
    readContractOnce({ ...options, tsconfig: f.tsconfig, behaviors: f.behaviors }, unrooted)
  )
  const violations = results.flatMap((r) => (r.ok ? [] : r.violations))
  const [first] = results
  if (violations.length === 0 && first !== undefined) return first
  violations.sort(
    (a, b) =>
      byCodeUnit(a.location.file, b.location.file) ||
      a.location.line - b.location.line ||
      byCodeUnit(formatViolation(a), formatViolation(b))
  )
  return {
    ok: false,
    violations: violations.filter(
      (v, i) => i === 0 || formatViolation(v) !== formatViolation(violations[i - 1] as Violation)
    )
  }
}

/** 1 つの tsconfig と behavior のフォルダで、定義を読む（unrooted は、違反の道を根から見ない根） */
function readContractOnce(
  options: ReadContractOptions,
  unrooted: readonly string[] = []
): ReadContractResult {
  const root = resolve(options.root)
  const tsconfig = resolve(options.tsconfig)
  const requirements = resolve(options.requirements)
  const directive = resolve(options.directive)
  const behaviorsDir = resolve(options.behaviors)
  for (const [label, path] of [
    ["the use case list (code.definitions.requirements)", requirements],
    ["the directive type (code.definitions.directive)", directive]
  ] as const) {
    if (!ts.sys.fileExists(path)) {
      throw new ContractReadError(
        `the file of ${label} does not exist: ${relative(root, path) || path}`
      )
    }
  }
  const configProblems: string[] = []
  const parsed = ts.getParsedCommandLineOfConfigFile(tsconfig, undefined, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) =>
      configProblems.push(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"))
  })
  if (!parsed || configProblems.length > 0) {
    throw new ContractReadError(`cannot read tsconfig: ${configProblems.join(" / ")}`)
  }
  const endpointsDir = options.endpoints === undefined ? undefined : resolve(options.endpoints)
  const program = ts.createProgram({
    rootNames: [
      requirements,
      directive,
      ...filesEndingWith(behaviorsDir, ".behavior.ts").sort(byCodeUnit),
      ...(endpointsDir === undefined
        ? []
        : filesEndingWith(endpointsDir, ".endpoints.ts").sort(byCodeUnit))
    ],
    options: { ...parsed.options, noEmit: true, composite: false, incremental: false }
  })
  const projectRoots = (options.projectRoots ?? []).map((r) => resolve(r))
  return new Reader(
    root,
    program,
    options.subjects,
    requirements,
    projectRoots,
    endpointsDir,
    unrooted
  ).read(requirements, behaviorsDir, directive)
}
