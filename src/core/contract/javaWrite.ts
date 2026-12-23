/**
 * 中立の形（parseContract で読んだもの）から、Java の型と、骨組みを作る（SPEC 8.7 節。docs/specifications/scaffold-java.md の
 * 5 節）。ファイルには書かない（作る中身の一覧を返すだけ。書くのは src/read/contract/files.ts）。
 *
 * - 道具が持つ層（毎回、上書き）: シーンの型と `FACTORY`（`<Usecase>Usecase`）、始めてよいかを確かめる関数
 *   （`<Usecase>Authorizer`）、`R`（名前の入れ物と `FACTORIES`）、指示、名前つきの型、アクターの種別、ユースケースの一覧、
 *   振る舞いをつなぐクラス（`<Usecase>Delegate`）、振る舞いの表（`BehaviorDelegates`）
 * - 手で書く層（無いときだけ作る）: `<Usecase>Behavior`、`<Usecase>BehaviorTest`
 *
 * 定義を読む所の値には、触らない。中立の形だけから作る（ほかの言語の書き手を足すときも、同じ入口になる）。
 * 置き場と、パッケージの名前は、設定（`code.java`）から受け取る。文の処理だけ（Node にも、コンパイラにも寄らない）
 */
import {
  COURSES,
  type Course,
  type CrossingUsecase,
  type DomainEntry,
  type EndpointEntry,
  type ObjectSchema,
  refName,
  type RefSchema,
  type Schema,
  type SceneContract,
  schemaKind,
  type TaggedUnionSchema
} from "./format.js"
import {
  capitalize,
  docText,
  docWithParams,
  Imports,
  javadoc,
  javaFile,
  javaString,
  MAX_WIDTH,
  wrapCall
} from "./javaText.js"
import { ENDPOINTS_SEGMENT, nextSceneHeading } from "../scaffold.js"
import { fieldNameProblem } from "./names.js"
import type { JavaInterfaceDecl } from "./javaTokens.js"

// ---- 置き場と、名前 ----

/** Java のフォルダの置き場（設定のファイルのあるフォルダからの道。設定の `code.java`） */
export interface JavaLayout {
  /** domain の生成物（シーンの型、始めてよいかを確かめる関数、`R`、指示、名前つきの型、アクターの種別、ユースケースの一覧） */
  readonly domainGenerated: string
  /** domain の手で書く所（証拠の型の、手書きのクラスの骨組み。SPEC 8.7.1 節） */
  readonly domainMain: string
  /** implementation の生成物（`<Usecase>Delegate`、`BehaviorDelegates`） */
  readonly implementationGenerated: string
  /** implementation の手で書く所（骨組みの `<Usecase>Behavior`） */
  readonly implementationMain: string
  /** implementation の試験（骨組みの `<Usecase>BehaviorTest`） */
  readonly implementationTest: string
}

/** Java を書くための、設定から決まるもの */
export interface JavaTarget {
  readonly layout: JavaLayout
  /** プロダクトのパッケージの根（`prototype` → `prototype.domain.models` など） */
  readonly basePackage: string
  /** 実行の仕組みのパッケージ（`io.github.robustive` → `io.github.robustive.Scene` など） */
  readonly runtimePackage: string
  /** 中立の形の道（生成物の頭の注釈に書く） */
  readonly contractFile: string
  /** プロダクトのアクターの型の、パッケージつきの名前（無ければ、実行の仕組みの `Actor` のまま渡す） */
  readonly actorType?: string
}

/** 「まだ書いていない」の印の、例外のクラスの名前（実行の仕組みのパッケージの中） */
export const JAVA_NOT_IMPLEMENTED = "NotImplementedYet"

/**
 * シーンのメソッドの印の文字（`<ドメイン>.<ユースケース>.<コース>.<シーン>`。TypeScript の印の `NotImplementedYet: ` の
 * 後ろと同じ。実行の仕組みの `Usecase.pathOf` が作る文字と同じ形）
 */
const markText = (domain: string, usecase: string, course: Course, scene: string): string =>
  `${domain}.${usecase}.${course}.${scene}`

/** 入口のメソッドの印の文字（`<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>`。`Usecase.entryPathOf` と同じ形） */
const entryMarkText = (domain: string, usecase: string, course: Course, scene: string): string =>
  `${domain}.${usecase}.${ENDPOINTS_SEGMENT}.${course}.${scene}`

/** パッケージの名前（設定から） */
interface Packages {
  readonly models: string
  readonly usecases: string
  readonly actors: string
  readonly behaviors: string
  /** 実行の仕組みの型の完全な名前 */
  readonly rt: (name: string) => string
  /** プロダクトのアクターの型の完全な名前（設定の `code.java.actorType`。無ければ undefined） */
  readonly productActor: string | undefined
}

function packagesOf(target: JavaTarget): Packages {
  const base = target.basePackage
  return {
    models: `${base}.domain.models`,
    usecases: `${base}.domain.usecases`,
    actors: `${base}.domain.actors`,
    behaviors: `${base}.implementation.behaviors`,
    rt: (name) => `${target.runtimePackage}.${name}`,
    productActor: target.actorType
  }
}

const asPath = (pkg: string): string => pkg.split(".").join("/")

// ---- 結果 ----

export interface GeneratedFile {
  /** 設定のファイルのあるフォルダからの道 */
  readonly path: string
  readonly content: string
  /** type: 道具が持つ層（毎回、上書き）。skeleton: 手で書く層（無いときだけ作る） */
  readonly kind: "type" | "skeleton"
  /**
   * どのユースケースのために作ったか（シーンの型、始めてよいかを確かめる関数、振る舞いをつなぐクラス、骨組み、試験の
   * 骨組み）。ユースケースに属さないもの（R、UsecaseCatalog、BehaviorDelegates、モデル、アクター、指示）は null（scaffold の標準出力の
   * `(shared)`。scaffold-java.md の 4.3）
   */
  readonly usecase: { readonly domain: string; readonly name: string } | null
  /**
   * 骨組みが、持っているはずのクラス（証拠の型の手書きのクラスの、`<型>Value`。SPEC 8.7.1 節）。もうある骨組みに無ければ、
   * scaffold が、足りない実装として言う。shell は、足すときの形（言う文に、そのまま出す）
   */
  readonly requiredClasses?: readonly { readonly name: string; readonly shell: readonly string[] }[]
}

/** 書き手の中の、1 つのファイル（どのユースケースのものかは、writeJava が付ける） */
type FileBody = Omit<GeneratedFile, "usecase">

export type WriteResult =
  | { readonly ok: true; readonly files: readonly GeneratedFile[] }
  | { readonly ok: false; readonly problems: readonly string[] }

// ---- Java の型の形 ----

/** 項目の型 */
type JType =
  | {
      readonly kind: "primitive"
      readonly name: "long" | "boolean"
      readonly boxed: "Long" | "Boolean"
    }
  | { readonly kind: "string" }
  /** 名前つきの型（`<base>.domain.models`） */
  | { readonly kind: "model"; readonly name: string }
  /** このファイルの中の、名前の無い入れ子の型（書くときの名前の道） */
  | { readonly kind: "local"; readonly path: readonly string[] }
  | { readonly kind: "list"; readonly item: JType }

interface Field {
  readonly name: string
  readonly type: JType
  readonly nullable: boolean
  /** 省ける項目（定義の `?`。`required` に無い）。Java の値が null なら、答えの JSON に、鍵ごと出さない */
  readonly omittable?: boolean
  readonly description?: string
}

/** 宣言する型 */
type Decl =
  | {
      readonly kind: "record"
      readonly name: string
      readonly description?: string | undefined
      readonly fields: readonly Field[]
      /** 継ぐ interface（書くときの名前） */
      readonly implements: readonly string[]
      readonly nested: readonly Decl[]
      /** 部品が文字 1 つの別名の record（id）なら、null を止める */
      readonly requireNonNullValue?: boolean
    }
  | {
      readonly kind: "enum"
      readonly name: string
      readonly description?: string | undefined
      readonly values: readonly string[]
    }
  | {
      readonly kind: "sealed"
      readonly name: string
      readonly description?: string | undefined
      readonly branches: readonly Decl[]
      /** 判別の項目の名前（JSON に出すとき、枝の名前を、この項目の値にする）。指示には、付けない */
      readonly discriminator?: string | undefined
    }

class Problems {
  readonly list: string[] = []
  add(where: string, reason: string): void {
    this.list.push(`${where}: ${reason}`)
  }
}

/** 名前つきの型の、Java の形（record、enum、sealed interface、包む record） */
type DefShape = "record" | "enum" | "sealed" | "wrapper"

function defShape(schema: Schema): DefShape | undefined {
  switch (schemaKind(schema)) {
    case "object":
      return "record"
    case "enum":
      return "enum"
    case "taggedUnion":
      return "sealed"
    case "string":
    case "integer":
    case "boolean":
      return "wrapper"
    default:
      return undefined
  }
}

const descriptionOf = (schema: Schema): string | undefined =>
  "description" in schema ? schema.description : undefined

/** 型の所を、Java の型の宣言にする（名前の無い入れ子の型は、持ち主の中に置く） */
class TypeBuilder {
  constructor(
    private readonly contract: SceneContract,
    private readonly problems: Problems
  ) {}

  /**
   * 項目の型。名前の無い物、enum、判別つきの共用体は、`nested` に宣言を足し、`owner`（書くときの名前の道）の下の名前で指す
   *
   * @param owner 持ち主の、書くときの名前の道（入れ子の型の名前は、この下に置く）
   * @param enclosing 持ち主と、それを囲む型の名前（入れ子の型は、これらと同じ名前にできない）
   */
  field(
    schema: Schema,
    fieldName: string,
    owner: readonly string[],
    enclosing: readonly string[],
    nested: Decl[],
    where: string
  ): { type: JType; nullable: boolean } {
    switch (schemaKind(schema)) {
      case "ref": {
        const name = refName(schema as RefSchema)
        const target = this.contract.$defs[name]
        if (target === undefined || defShape(target) === undefined) {
          this.problems.add(
            where,
            `the named type ${name} has a shape that cannot be written in Java`
          )
        }
        return { type: { kind: "model", name }, nullable: false }
      }
      case "string":
        return { type: { kind: "string" }, nullable: false }
      case "integer":
        return { type: { kind: "primitive", name: "long", boxed: "Long" }, nullable: false }
      case "boolean":
        return { type: { kind: "primitive", name: "boolean", boxed: "Boolean" }, nullable: false }
      case "array": {
        const item = this.field(
          (schema as { items: Schema }).items,
          `${fieldName}Item`,
          owner,
          enclosing,
          nested,
          `${where}[]`
        )
        return { type: { kind: "list", item: item.type }, nullable: false }
      }
      case "nullable": {
        const inner = this.field(
          (schema as { anyOf: readonly [Schema, Schema] }).anyOf[0],
          fieldName,
          owner,
          enclosing,
          nested,
          where
        )
        return { type: inner.type, nullable: true }
      }
      case "object":
      case "enum":
      case "taggedUnion": {
        const name = capitalize(fieldName)
        if (enclosing.includes(name)) {
          this.problems.add(
            where,
            `the name ${name} of an unnamed nested type clashes with the name of an enclosing type (Java does not allow the same name)`
          )
        }
        if (nested.some((decl) => decl.name === name)) {
          this.problems.add(
            where,
            `the name ${name} of an unnamed nested type clashes with the type of another field`
          )
        }
        const path = [...owner, name]
        nested.push(this.decl(name, schema, path, [...enclosing, name], where))
        return { type: { kind: "local", path }, nullable: false }
      }
      default:
        this.problems.add(
          where,
          `a shape that cannot be used as a field type (${schemaKind(schema)})`
        )
        return { type: { kind: "string" }, nullable: false }
    }
  }

  /** 物、enum、判別つきの共用体の宣言 */
  decl(
    name: string,
    schema: Schema,
    path: readonly string[],
    enclosing: readonly string[],
    where: string
  ): Decl {
    const description = descriptionOf(schema)
    switch (schemaKind(schema)) {
      case "object":
        return this.record(name, schema as ObjectSchema, path, enclosing, [], description, where)
      case "enum":
        return { kind: "enum", name, description, values: (schema as { enum: string[] }).enum }
      case "taggedUnion": {
        const union = schema as TaggedUnionSchema
        const key = union["x-discriminator"]
        const branches = union.oneOf.map((branch) => {
          const tagSchema = branch.properties[key] as Schema
          const tag = (tagSchema as { const: string }).const
          if (enclosing.includes(tag)) {
            this.problems.add(
              where,
              `the discriminant value ${tag} clashes with the name of an enclosing type`
            )
          }
          const rest = Object.fromEntries(
            Object.entries(branch.properties).filter(([name]) => name !== key)
          )
          const body: ObjectSchema = {
            type: "object",
            properties: rest,
            required: branch.required.filter((k) => k !== key),
            additionalProperties: false
          }
          return this.record(
            tag,
            body,
            [...path, tag],
            [...enclosing, tag],
            [path.join(".")],
            descriptionOf(tagSchema),
            `${where}.${tag}`
          )
        })
        return { kind: "sealed", name, description, branches, discriminator: key }
      }
      default:
        this.problems.add(where, `a shape that cannot be made a Java type (${schemaKind(schema)})`)
        return { kind: "enum", name, values: [] }
    }
  }

  record(
    name: string,
    schema: ObjectSchema,
    path: readonly string[],
    enclosing: readonly string[],
    implementsNames: readonly string[],
    description: string | undefined,
    where: string
  ): Decl {
    const nested: Decl[] = []
    const fields: Field[] = Object.entries(schema.properties).map(([fieldName, fieldSchema]) => {
      const { type, nullable } = this.field(
        fieldSchema,
        fieldName,
        path,
        enclosing,
        nested,
        `${where}.${fieldName}`
      )
      const fieldDescription = descriptionOf(fieldSchema)
      const omittable = !schema.required.includes(fieldName)
      return {
        name: fieldName,
        type,
        nullable: nullable || omittable,
        ...(omittable ? { omittable } : {}),
        ...(fieldDescription !== undefined ? { description: fieldDescription } : {})
      }
    })
    return { kind: "record", name, description, fields, implements: implementsNames, nested }
  }
}

/** 宣言の中の、型の名前の全部（import と重ならないかを見る） */
function declaredNames(decls: readonly Decl[]): Set<string> {
  const out = new Set<string>()
  const walk = (decl: Decl): void => {
    out.add(decl.name)
    if (decl.kind === "record") decl.nested.forEach(walk)
    if (decl.kind === "sealed") decl.branches.forEach(walk)
  }
  decls.forEach(walk)
  return out
}

// ---- 宣言を書く ----

/**
 * 項目の型を書く
 *
 * @param localPrefix 名前の無い入れ子の型の前に付ける名前（シーンの型の外から指すとき。`BorrowBook.`）
 */
function renderType(
  type: JType,
  boxed: boolean,
  imports: Imports,
  pkgs: Packages,
  localPrefix = ""
): string {
  switch (type.kind) {
    case "primitive":
      return boxed ? type.boxed : type.name
    case "string":
      return "String"
    case "model":
      return imports.use(`${pkgs.models}.${type.name}`)
    case "local":
      return `${localPrefix}${type.path.join(".")}`
    case "list":
      return `${imports.use("java.util.List")}<${renderType(type.item, true, imports, pkgs, localPrefix)}>`
  }
}

/** record の頭（`record 名前(部品) implements … {`）を、google-java-format の形に寄せて折り返す */
function recordHeader(
  indent: string,
  head: string,
  params: readonly string[],
  implementsText: string,
  open: string
): string[] {
  const tail = `${implementsText === "" ? "" : ` implements ${implementsText}`} ${open}`
  const one = `${indent}${head}(${params.join(", ")})${tail}`
  if (one.length <= MAX_WIDTH) return [one]
  const continuation = `${indent}    `
  const implementsLine =
    implementsText === "" ? [] : [`${continuation}implements ${implementsText} ${open}`]
  const plainTail = implementsText === "" ? ` ${open}` : ""
  const first = `${indent}${head}(${params.join(", ")})`
  if (implementsText !== "" && first.length <= MAX_WIDTH) return [first, ...implementsLine]
  const second = `${continuation}${params.join(", ")})`
  if (`${second}${tail}`.length <= MAX_WIDTH) return [`${indent}${head}(`, `${second}${tail}`]
  if (second.length <= MAX_WIDTH) {
    return [`${indent}${head}(`, `${second}${plainTail}`, ...implementsLine]
  }
  return [
    `${indent}${head}(`,
    ...params.map((param, i) =>
      i === params.length - 1 ? `${continuation}${param})${plainTail}` : `${continuation}${param},`
    ),
    ...implementsLine
  ]
}

/**
 * 宣言を書く
 *
 * @param member interface の中の宣言なら true（`public` を付けない。interface の中は、暗に public）
 */
function renderDecl(
  decl: Decl,
  indent: string,
  member: boolean,
  imports: Imports,
  pkgs: Packages
): string[] {
  const modifier = member ? "" : "public "
  const inner = `${indent}  `
  switch (decl.kind) {
    case "enum": {
      const lines = javadoc(indent, decl.description ? docText(decl.description).split("\n") : [])
      lines.push(`${indent}${modifier}enum ${decl.name} {`)
      decl.values.forEach((value, i) =>
        lines.push(`${inner}${value}${i === decl.values.length - 1 ? "" : ","}`)
      )
      lines.push(`${indent}}`)
      return lines
    }
    case "sealed": {
      const lines = javadoc(indent, decl.description ? docText(decl.description).split("\n") : [])
      if (decl.discriminator !== undefined) {
        lines.push(
          `${indent}@${imports.use(pkgs.rt("Discriminator"))}(${JSON.stringify(decl.discriminator)})`
        )
      }
      lines.push(`${indent}${modifier}sealed interface ${decl.name} {`)
      decl.branches.forEach((branch, i) => {
        if (i > 0) lines.push("")
        lines.push(...renderDecl(branch, inner, true, imports, pkgs))
      })
      lines.push(`${indent}}`)
      return lines
    }
    case "record": {
      const lines = docWithParams(
        indent,
        decl.description,
        decl.fields.flatMap((field) =>
          field.description !== undefined
            ? [{ name: field.name, description: field.description }]
            : []
        )
      )
      const params = decl.fields.map(
        (field) =>
          `${field.omittable ? `@${imports.use(pkgs.rt("Omittable"))} ` : ""}${renderType(field.type, field.nullable, imports, pkgs)} ${field.name}`
      )
      const body: string[] = []
      if (decl.requireNonNullValue) {
        body.push(
          `${inner}public ${decl.name} {`,
          `${inner}  ${imports.use("java.util.Objects")}.requireNonNull(value, "value");`,
          `${inner}}`
        )
      }
      decl.nested.forEach((nested) => {
        if (body.length > 0) body.push("")
        body.push(...renderDecl(nested, inner, false, imports, pkgs))
      })
      const header = recordHeader(
        indent,
        `${modifier}record ${decl.name}`,
        params,
        decl.implements.join(", "),
        body.length === 0 ? "{}" : "{"
      )
      lines.push(...header)
      if (body.length > 0) lines.push("", ...body, `${indent}}`)
      return lines
    }
  }
}

// ---- 名前 ----

const usecaseClass = (usecase: { readonly name: string }): string => capitalize(usecase.name)
/** 入口の値の読み手（`<Usecase>Delegate.Endpoints` の中の、入れ子のクラス） */
const readerClass = (scene: string): string => `入口の値_${scene}`

/** 入口になれるコース（定義の順） */
const ENTRY_COURSES = ["basics", "alternatives"] as const
type SceneCourse = (typeof ENTRY_COURSES)[number]

/** ユースケースの、Java の名前と場所 */
interface UsecaseInfo {
  readonly domain: string
  readonly usecase: CrossingUsecase
  /** シーンの型の名前（`BorrowBook`） */
  readonly className: string
  /** 入れ物（`BorrowBookUsecase`。`R` のドメインの interface が継ぐ） */
  readonly holderClass: string
  /** シーンの型の完全な名前（`….lending.BorrowBookUsecase.BorrowBook`） */
  readonly scenesFqn: string
  /** 始めてよいかを確かめる関数のクラス（`BorrowBookAuthorizer`） */
  readonly authorizerClass: string
  /** 振る舞いをつなぐクラス（`BorrowBookDelegate`） */
  readonly delegateClass: string
  /** 手で書く振る舞い（`BorrowBookBehavior`） */
  readonly behaviorClass: string
  /** バックエンドのシーン（basics と alternatives の、`side` が `backend` のシーン。`<コース>/<名前>`） */
  readonly backendScenes: ReadonlySet<string>
  /** 入口（入口がまだ無ければ、空） */
  readonly entries: readonly EndpointEntry[]
  /** 説明の 1 行目（無ければ、空） */
  readonly title: string
  readonly label: string
}

const sceneKey = (course: Course, scene: string): string => `${course}.${scene}`

/** 説明の 1 行目の、名前の所（`usecase: 発言する（…）。…` → `発言する`） */
function titleOf(description: string | undefined): string {
  return ((description ?? "").split("\n")[0] ?? "")
    .replace(/^usecase:\s*/, "")
    .split(/[（。]/)[0]!
    .trim()
}

// ---- 道具が持つ層 ----

/** 生成物の頭の注釈 */
function generatedHead(...sources: readonly string[]): string[] {
  return [`// 生成物。手で直さない（robustive scaffold で作り直す）。定義: ${sources.join("、")}`]
}

const COURSE_INTERFACE: Readonly<Record<Course, string>> = {
  basics: "Basics",
  alternatives: "Alternatives",
  goals: "Goals"
}

const COURSE_MARK: Readonly<Record<Course, string>> = {
  basics: "Basic",
  alternatives: "Alternative",
  goals: "Goal"
}

/** シーンの record（コースごと、定義の順） */
interface SceneDecl {
  readonly course: Course
  readonly decl: Extract<Decl, { kind: "record" }>
}

/** ユースケースのシーンの record を作る（シーンの型と、振る舞いをつなぐクラスが使う） */
function sceneDeclsOf(
  info: UsecaseInfo,
  builder: TypeBuilder,
  contract: SceneContract
): SceneDecl[] {
  const { usecase, className, holderClass } = info
  const out: SceneDecl[] = []
  for (const course of COURSES) {
    for (const scene of usecase.courses[course]) {
      const where = `${info.label}.${course}.${scene.name}`
      // シーンの引数は、物か、物を指す $ref（定義を読む所が確かめてある）。$ref なら、その物を、部品にほどく
      const params =
        schemaKind(scene.params) === "ref"
          ? contract.$defs[refName(scene.params as RefSchema)]
          : scene.params
      const decl = builder.record(
        scene.name,
        params as ObjectSchema,
        [scene.name],
        // 入れ子の型は、囲む型（入れ物、シーンの型、コースの型、シーンの record）と同じ名前にできない
        [holderClass, className, COURSE_INTERFACE[course], scene.name],
        [COURSE_INTERFACE[course]],
        scene.description,
        where
      )
      out.push({ course, decl: decl as Extract<Decl, { kind: "record" }> })
    }
  }
  return out
}

/** シーンのあるコース（定義の順） */
const coursesWithScenes = (usecase: CrossingUsecase): Course[] =>
  COURSES.filter((course) => usecase.courses[course].length > 0)

/**
 * シーンの型と `FACTORY`（入れ物 `<Usecase>Usecase`。scaffold-java.md の 6.1）。コースの sealed interface の中に、シーンの
 * record と、シーンと同じ名前の static な口（流せる `Usecase` を作る）を置く
 */
function writeUsecase(
  info: UsecaseInfo,
  scenes: readonly SceneDecl[],
  directiveName: string,
  problems: Problems,
  pkgs: Packages
): FileBody {
  const { usecase, className, holderClass } = info
  const pkg = `${pkgs.usecases}.${info.domain}`
  const courses = coursesWithScenes(usecase)
  const courseNames = courses.map((c) => COURSE_INTERFACE[c])
  const declared = declaredNames(scenes.map((s) => s.decl))
  for (const name of [holderClass, className, ...courseNames]) declared.add(name)
  const imports = new Imports(pkg, declared, `${pkg}.${holderClass}`)
  const scenesRt = imports.use(pkgs.rt("Scenes"))
  const usecaseRt = imports.use(pkgs.rt("Usecase"))
  const factoryRt = imports.use(pkgs.rt("UsecaseFactory"))
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const authorizer = imports.use(`${pkg}.${info.authorizerClass}`)
  const returns = `${usecaseRt}<${className}, ${directive}>`
  const body: string[] = [
    ...javadoc("", [
      `${info.label} の入れ物（シーンの型と {@code FACTORY}）。{@code R} のドメインの interface が継ぐ`
    ]),
    `public interface ${holderClass} {`,
    "",
    ...javadoc("  ", docText(usecase.description ?? info.label).split("\n")),
    `  sealed interface ${className} extends ${scenesRt} {`,
    "",
    "    /** 名前と、始めてよいかを確かめる関数（定義の static authorizations） */",
    `    ${factoryRt}<${className}, ${directive}> FACTORY =`,
    ...wrapCall(
      "        ",
      `${factoryRt}.of`,
      [javaString(info.domain), javaString(usecase.name), `${authorizer}::canAuthorize`],
      ";"
    )
  ]
  for (const course of courses) {
    const inCourse = scenes.filter((s) => s.course === course)
    body.push(
      "",
      `    /** ${course} のシーン */`,
      `    sealed interface ${COURSE_INTERFACE[course]} extends ${className}, ${scenesRt}.${COURSE_MARK[course]} {`
    )
    inCourse.forEach(({ decl }, i) => {
      if (i > 0) body.push("")
      body.push(...renderDecl(decl, "      ", true, imports, pkgs))
    })
    for (const { decl } of inCourse) {
      const params = decl.fields.map(
        (field) => `${renderType(field.type, field.nullable, imports, pkgs)} ${field.name}`
      )
      // 項目の名前が FACTORY なら、引数が定数を隠すので、シーンの型の名前から書く
      const factory = decl.fields.some((field) => field.name === "FACTORY")
        ? `${className}.FACTORY`
        : "FACTORY"
      body.push(
        "",
        ...methodHeader("      ", `static ${returns} ${decl.name}`, params.join(", "), ""),
        ...wrapCall(
          "        ",
          `return ${factory}.create`,
          [`new ${decl.name}(${decl.fields.map((f) => f.name).join(", ")})`],
          ";"
        ),
        "      }"
      )
    }
    body.push("    }")
  }
  body.push("  }", "}")
  // シーンの名前が、FACTORY、コースの型、ユースケースの型、このファイルが読み込む型と同じなら、書けない（6.1）
  const taken = new Set([
    "FACTORY",
    ...Object.values(COURSE_INTERFACE),
    className,
    holderClass,
    ...imports.used
  ])
  for (const { course, decl } of scenes) {
    if (taken.has(decl.name)) {
      problems.add(
        `${info.label}.${course}.${decl.name}`,
        `the scene name clashes with a name in the scenes type file (FACTORY, a course type, the use case type, or an imported type)`
      )
    }
  }
  return {
    path: `${asPath(pkg)}/${holderClass}.java`,
    content: javaFile(generatedHead(usecase.definedAt.file), pkg, imports.lines(), body),
    kind: "type"
  }
}

/** `case` の、いくつかのラベル（収まらなければ、1 つずつの行にする） */
function caseLines(indent: string, labels: readonly string[], result: string): string[] {
  const one = `${indent}case ${labels.join(", ")} -> ${result}`
  if (one.length <= MAX_WIDTH) return [one]
  return [
    `${indent}case ${labels[0] ?? ""}${labels.length > 1 ? "," : " ->"}`,
    ...labels
      .slice(1)
      .map((label, i) => `${indent}    ${label}${i === labels.length - 2 ? " ->" : ","}`),
    `${indent}    ${result}`
  ]
}

/**
 * 始めてよいかを確かめる関数（`<Usecase>Authorizer`。scaffold-java.md の 6.2）。元は、中立の形のユースケースの
 * `authorizations`（定義の `static authorizations`）。種別は、全部を並べる（`default` を書かない）
 */
function writeAuthorizer(info: UsecaseInfo, kinds: readonly string[], pkgs: Packages): FileBody {
  const pkg = `${pkgs.usecases}.${info.domain}`
  const name = info.authorizerClass
  const imports = new Imports(pkg, new Set([name]), `${pkg}.${name}`)
  const actor = imports.use(pkgs.rt("Actor"))
  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || info.className)}（${info.label}）を、始めてよいかを確かめる関数（定義の {@code static authorizations}）。`,
      `{@code ${info.className}.FACTORY} が持つ`
    ]),
    `public final class ${name} {`,
    `  private ${name}() {}`,
    "",
    ...javadoc("  ", [
      "アクターの種別が、コース {@code course} のシーン {@code sceneName} から始めてよいか。種別が {@code ActorKind} でなければ",
      "（知らない enum、null）、断る。並びに無い種別は、断る"
    ]),
    ...methodHeader(
      "  ",
      "public static boolean canAuthorize",
      `${actor} actor, String course, String sceneName`,
      ""
    )
  ]
  if (kinds.length === 0) {
    // 種別が 1 つも無い（どの Scenario の authorizations も空）: だれも始められない
    lines.push("    return false;", "  }", "}")
  } else {
    const actorKind = imports.use(`${pkgs.actors}.ActorKind`)
    lines.push(
      `    if (!(actor.kind() instanceof ${actorKind} kind)) {`,
      "      return false;",
      "    }",
      "    return switch (kind) {"
    )
    const grants = info.usecase.authorizations
    const granted = Object.keys(grants).filter((kind) =>
      ENTRY_COURSES.some((course) => (grants[kind]?.[course] ?? []).length > 0)
    )
    for (const kind of granted) {
      const labels = ENTRY_COURSES.flatMap((course) =>
        (grants[kind]?.[course] ?? []).map((scene) => javaString(sceneKey(course, scene)))
      )
      lines.push(
        `      case ${kind} ->`,
        `          switch (course + "." + sceneName) {`,
        ...caseLines("            ", labels, "true;"),
        "            default -> false;",
        "          };"
      )
    }
    const rest = kinds.filter((kind) => !granted.includes(kind))
    if (rest.length > 0) lines.push(...caseLines("      ", rest, "false;"))
    lines.push("    };", "  }", "}")
  }
  return {
    path: `${asPath(pkg)}/${name}.java`,
    content: javaFile(generatedHead(info.usecase.definedAt.file), pkg, imports.lines(), lines),
    kind: "type"
  }
}

function writeDirective(
  contract: SceneContract,
  builder: TypeBuilder,
  problems: Problems,
  pkgs: Packages
): FileBody | undefined {
  const directive = contract.directive
  if (directive === null) return undefined
  const shape = schemaKind(directive.schema)
  if (shape !== "taggedUnion" && shape !== "object") {
    problems.add(
      `directive ${directive.name}`,
      "neither a discriminated union nor an object (cannot be made a Java type)"
    )
    return undefined
  }
  const built = builder.decl(
    directive.name,
    directive.description !== undefined
      ? { ...directive.schema, description: directive.description }
      : directive.schema,
    [directive.name],
    [directive.name],
    `directive ${directive.name}`
  )
  // 指示は、答えの本文に、判別の項目として出さない（入口の側が、型で見分ける）ので、判別の項目の名前を付けない
  const decl: Decl = built.kind === "sealed" ? { ...built, discriminator: undefined } : built
  const imports = new Imports(pkgs.usecases, declaredNames([decl]))
  const body = renderDecl(decl, "", false, imports, pkgs)
  return {
    path: `${asPath(pkgs.usecases)}/${directive.name}.java`,
    content: javaFile(
      generatedHead(directive.definedAt.file),
      pkgs.usecases,
      imports.lines(),
      body
    ),
    kind: "type"
  }
}

function writeModels(
  contract: SceneContract,
  builder: TypeBuilder,
  problems: Problems,
  pkgs: Packages,
  contractFile: string
): FileBody[] {
  const files: FileBody[] = []
  for (const [name, schema] of Object.entries(contract.$defs)) {
    // 証拠の型は、sealed な interface にする（writeEvidences）
    if (name in contract.evidences) continue
    const where = `$defs.${name}`
    const shape = defShape(schema)
    let decl: Decl
    if (shape === undefined) {
      problems.add(
        where,
        `the shape of the named type (${schemaKind(schema)}) cannot be written in Java (allowed: objects, unions of strings, discriminated unions, and aliases of strings, numbers and booleans)`
      )
      continue
    } else if (shape === "wrapper") {
      // 素の型への別名（id）は、包む record
      const { type } = builder.field(schema, "value", [name], [name], [], where)
      decl = {
        kind: "record",
        name,
        description: descriptionOf(schema),
        fields: [{ name: "value", type, nullable: false }],
        implements: [],
        nested: [],
        requireNonNullValue: type.kind === "string"
      }
    } else {
      decl = builder.decl(name, schema, [name], [name], where)
    }
    const imports = new Imports(pkgs.models, declaredNames([decl]), `${pkgs.models}.${name}`)
    const body = renderDecl(decl, "", false, imports, pkgs)
    files.push({
      path: `${asPath(pkgs.models)}/${name}.java`,
      content: javaFile(
        generatedHead(`${contractFile}（$defs.${name}）`),
        pkgs.models,
        imports.lines(),
        body
      ),
      kind: "type"
    })
  }
  return files
}

// ---- 証拠の型（SPEC 8.7.1 節。scaffold-java.md の 6.7） ----

/** 証拠の型の実装のクラスの名前（手書きのクラスの中の、入れ子のクラス） */
const evidenceValueClass = (name: string): string => `${name}Value`
/** 証拠の型を作る関数の名前（型の名前の頭を小文字に） */
const evidenceFactory = (name: string): string =>
  `${name.charAt(0).toLowerCase()}${name.slice(1)}Of`

/**
 * 証拠の実装（`<型>Value`）の `equals`、`hashCode`、`toString`（SPEC 8.7.1 節。record と同じ比べ方）。字下げは、実装の
 * クラスの中（手書きのクラスの中では、さらに 2 つ足す。折り返しは、その字下げで測る）。項目の無い証拠は、同じクラスなら
 * 等しく、`hashCode` は 0（record と同じ）。objects は、`java.util.Objects` を書く名前（項目が無ければ使わない）
 */
function evidenceValueObjectMethods(
  name: string,
  value: string,
  fields: readonly string[],
  objects: string
): string[] {
  /** 手書きのクラスの中の字下げ（2 つ）で折り返して、実装のクラスの字下げに戻す */
  const shift = (lines: readonly string[]): string[] => lines.map((line) => line.slice(2))
  /** `return a op b op c;` を、収まらなければ、演算子の前で折る（google-java-format の形） */
  const operands = (indent: string, items: readonly string[], op: string): string[] => {
    const one = `${indent}return ${items.join(` ${op} `)};`
    if (one.length <= MAX_WIDTH) return [one]
    return items.map((item, i) => {
      const text = i === 0 ? `${indent}return ${item}` : `${indent}    ${op} ${item}`
      return i === items.length - 1 ? `${text};` : text
    })
  }
  const equalsBody =
    fields.length === 0
      ? [`      return other instanceof ${value};`]
      : operands(
          "      ",
          [
            `other instanceof ${value} that`,
            ...fields.map((f) => `${objects}.equals(this.${f}, that.${f})`)
          ],
          "&&"
        )
  const hashBody =
    fields.length === 0
      ? ["      return 0;"]
      : wrapCall("      ", `return ${objects}.hash`, fields, ";")
  const stringParts =
    fields.length === 0
      ? [javaString(`${name}[]`)]
      : [
          ...fields.flatMap((f, i) => [javaString(`${i === 0 ? `${name}[` : ", "}${f}=`), f]),
          javaString("]")
        ]
  return [
    "",
    "  @Override",
    "  public boolean equals(Object other) {",
    ...shift(equalsBody),
    "  }",
    "",
    "  @Override",
    "  public int hashCode() {",
    ...shift(hashBody),
    "  }",
    "",
    "  @Override",
    "  public String toString() {",
    ...shift(operands("      ", stringParts, "+")),
    "  }"
  ]
}

/** sealed な interface の頭（`public sealed interface 名前 extends … permits … {`）。収まらなければ、extends と permits の前で折る */
function sealedInterfaceHeader(
  name: string,
  parents: readonly string[],
  permits: readonly string[],
  open: string
): string[] {
  const head = `public sealed interface ${name}`
  const extendsText = parents.length === 0 ? "" : `extends ${parents.join(", ")}`
  const permitsText = `permits ${permits.join(", ")} ${open}`
  const one = [head, extendsText, permitsText].filter((t) => t !== "").join(" ")
  if (one.length <= MAX_WIDTH) return [one]
  const first = extendsText === "" ? head : `${head} ${extendsText}`
  if (first.length <= MAX_WIDTH) return [first, `    ${permitsText}`]
  return [head, `    ${extendsText}`, `    ${permitsText}`]
}

/**
 * 証拠の型（中立の形の `evidences`）から、道具が持つ層の sealed な interface（毎回）と、手書きのクラスの骨組み（無いときだけ）
 * を作る。interface は、親に無い項目ごとのメソッドを持ち、親を extends し、じかの子（生成物の子と、手書きの
 * `<base>.domain.models` の interface のうち、extends にその証拠を書いたもの）と、手書きのクラスの `<型>Value` を
 * permits する。手書きのクラスは、private のコンストラクタと、証拠の型ごとの、作る関数のガワと、実装（final のクラス。
 * コンストラクタは private。項目は、親の項目も含めて全部）
 */
function writeEvidences(
  contract: SceneContract,
  builder: TypeBuilder,
  problems: Problems,
  pkgs: Packages,
  contractFile: string,
  handwritten: readonly JavaInterfaceDecl[]
): { readonly interfaces: FileBody[]; readonly holders: FileBody[] } {
  const evidences = contract.evidences
  const names = Object.keys(evidences).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const objectOf = (name: string): ObjectSchema =>
    (contract.$defs[name] as ObjectSchema | undefined) ?? {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false
    }
  /** 親を、近い順に（自分は含めない。同じものは 1 度だけ） */
  const ancestorsOf = (name: string): string[] => {
    const out: string[] = []
    const queue = [...(evidences[name]?.extends ?? [])]
    while (queue.length > 0) {
      const next = queue.shift() as string
      if (out.includes(next)) continue
      out.push(next)
      queue.push(...(evidences[next]?.extends ?? []))
    }
    return out
  }
  /** 証拠の型ごとの、自分で持つ項目（親の項目を除く）の宣言 */
  const own = new Map<string, Extract<Decl, { kind: "record" }>>()
  for (const name of names) {
    const where = `evidence type ${name}`
    const schema = objectOf(name)
    const inherited = new Set(
      (evidences[name]?.extends ?? []).flatMap((parent) => Object.keys(objectOf(parent).properties))
    )
    const ownSchema: ObjectSchema = {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(schema.properties).filter(([key]) => !inherited.has(key))
      ),
      required: schema.required.filter((key) => !inherited.has(key)),
      additionalProperties: false
    }
    own.set(
      name,
      builder.record(name, ownSchema, [name], [name], [], descriptionOf(schema), where) as Extract<
        Decl,
        { kind: "record" }
      >
    )
  }
  /** 項目の宣言（自分か、親の、持っているもの） */
  const fieldOf = (name: string, key: string): Field | undefined => {
    for (const owner of [name, ...ancestorsOf(name)]) {
      const found = own.get(owner)?.fields.find((field) => field.name === key)
      if (found) return found
    }
    return undefined
  }

  const interfaces: FileBody[] = []
  for (const name of names) {
    const entry = evidences[name]
    if (entry === undefined) continue
    const decl = own.get(name) as Extract<Decl, { kind: "record" }>
    // じかの子の interface: 生成物の子と、手書きの子（extends に、この証拠の名前を書いたもの）を合わせて、名前の順
    const extendsThis = (written: string): boolean =>
      written === name || written === `${pkgs.models}.${name}`
    const children = [
      ...new Set([
        ...names.filter((other) => evidences[other]?.extends.includes(name)),
        ...handwritten.filter((decl) => decl.extends.some(extendsThis)).map((decl) => decl.name)
      ])
    ].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    const permits = [...children, `${entry.holder}.${evidenceValueClass(name)}`]
    const fqn = `${pkgs.models}.${name}`
    const imports = new Imports(pkgs.models, declaredNames([decl]), fqn)
    const body: string[] = []
    decl.nested.forEach((nested) => {
      if (body.length > 0) body.push("")
      body.push(...renderDecl(nested, "  ", true, imports, pkgs))
    })
    decl.fields.forEach((field, i) => {
      const doc =
        field.description === undefined ? [] : javadoc("  ", docText(field.description).split("\n"))
      if (body.length > 0 && (doc.length > 0 || i === 0)) body.push("")
      body.push(
        ...doc,
        `  ${renderType(field.type, field.nullable, imports, pkgs)} ${field.name}();`
      )
    })
    const lines = [
      ...javadoc("", decl.description ? docText(decl.description).split("\n") : []),
      ...sealedInterfaceHeader(name, entry.extends, permits, body.length === 0 ? "{}" : "{")
    ]
    if (body.length > 0) lines.push(...body, "}")
    interfaces.push({
      path: `${asPath(pkgs.models)}/${name}.java`,
      content: javaFile(
        generatedHead(`${contractFile}（evidences.${name}）`),
        pkgs.models,
        imports.lines(),
        lines
      ),
      kind: "type"
    })
  }

  // 手書きのクラス（ファイルごとに 1 つ。中の並びは、証拠の型の名前の順）
  const holders: FileBody[] = []
  const holderNames = [...new Set(names.map((name) => evidences[name]?.holder ?? ""))].sort()
  for (const holder of holderNames) {
    const members = names.filter((name) => evidences[name]?.holder === holder)
    const file = evidences[members[0] as string]?.definedAt.file ?? ""
    if (holder in contract.$defs) {
      problems.add(
        `hand-written evidence class ${holder}`,
        "has the same name as a named type (two classes in the same package)"
      )
    }
    for (const name of members) {
      const value = evidenceValueClass(name)
      if (value in contract.$defs || value === holder) {
        problems.add(
          `evidence type ${name}`,
          `the implementation class name ${value} clashes with the name of another type`
        )
      }
    }
    const fqn = `${pkgs.models}.${holder}`
    const imports = new Imports(
      pkgs.models,
      new Set([holder, ...members.map(evidenceValueClass)]),
      fqn
    )
    const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
    const required: { name: string; shell: string[] }[] = []
    const lines: string[] = [
      ...javadoc("", [
        `証拠の型（${docText(file)}）の、実装と、作る関数（手で書く所。骨組みから書き始める）。`,
        "",
        "<p>作る関数の引数と中身は、プロダクトが書く。証拠を作れるのは、このファイルの中だけ（証拠の interface は",
        "{@code permits} で、実装は private のコンストラクタで、絞る）。証拠は、権限を確かめた所で作り、入口では作らない。"
      ]),
      `public final class ${holder} {`,
      "",
      `  private ${holder}() {}`
    ]
    for (const name of members) {
      const value = evidenceValueClass(name)
      const keys = Object.keys(objectOf(name).properties)
      const fields = keys.flatMap((key) => {
        const field = fieldOf(name, key)
        return field === undefined
          ? []
          : [{ name: key, type: renderType(field.type, field.nullable, imports, pkgs) }]
      })
      lines.push(
        "",
        `  /** {@link ${name}} を作る（引数と中身は、プロダクトが書く。権限を確かめた所から呼ぶ） */`,
        `  public static ${name} ${evidenceFactory(name)}() {`,
        ...wrapCall(
          "    ",
          `throw new ${notImplemented}`,
          [javaString(`${holder}.${evidenceFactory(name)}`)],
          ";"
        ),
        "  }"
      )
      const shell: string[] = [
        `/** {@link ${name}} の実装（作れるのは、このファイルの中だけ。コンストラクタは private のまま） */`,
        `static final class ${value} implements ${name} {`
      ]
      if (fields.length > 0) {
        shell.push(...fields.map((f) => `  private final ${f.type} ${f.name};`), "")
      }
      const params = fields.map((f) => `${f.type} ${f.name}`).join(", ")
      if (fields.length === 0) shell.push(`  private ${value}() {}`)
      else {
        shell.push(
          ...methodHeader("  ", `private ${value}`, params, ""),
          ...fields.map((f) => `    this.${f.name} = ${f.name};`),
          "  }"
        )
      }
      for (const f of fields) {
        shell.push(
          "",
          "  @Override",
          `  public ${f.type} ${f.name}() {`,
          `    return ${f.name};`,
          "  }"
        )
      }
      const objects = fields.length === 0 ? "" : imports.use("java.util.Objects")
      shell.push(
        ...evidenceValueObjectMethods(
          name,
          value,
          fields.map((f) => f.name),
          objects
        ),
        "}"
      )
      lines.push("", ...shell.map((line) => (line === "" ? "" : `  ${line}`)))
      // 足りない実装を言うときは、もうあるファイルに import が無いかもしれないので、要る import を 1 行で添える
      const importNote = objects === "Objects" ? ["// import java.util.Objects; が要る"] : []
      required.push({ name: value, shell: [...importNote, ...shell] })
    }
    lines.push("}")
    holders.push({
      path: `${asPath(pkgs.models)}/${holder}.java`,
      content: javaFile([], pkgs.models, imports.lines(), lines),
      kind: "skeleton",
      requiredClasses: required
    })
  }
  return { interfaces, holders }
}

/** アクターの種別（`ActorKind`。scaffold-java.md の 6.2）。定数は、中立の形の `actors.kinds`（定義の鍵のまま） */
function writeActors(contract: SceneContract, pkgs: Packages, contractFile: string): FileBody {
  const kinds = contract.actors.kinds
  const body = [
    ...javadoc("", [
      "アクターの種別（定義の {@code static authorizations} の鍵を、定義の順に集めたもの）。定数の名前は、定義の文字のまま。",
      "プロダクトのアクター（実行の仕組みの {@code Actor}）が、{@code kind()} で、どれか 1 つを返す"
    ]),
    "public enum ActorKind {"
  ]
  kinds.forEach((kind, i) => body.push(`  ${kind.name}${i === kinds.length - 1 ? "" : ","}`))
  body.push("}")
  return {
    path: `${asPath(pkgs.actors)}/ActorKind.java`,
    content: javaFile(generatedHead(contractFile), pkgs.actors, [], body),
    kind: "type"
  }
}

function writeCatalog(contract: SceneContract, pkgs: Packages, contractFile: string): FileBody {
  const imports = new Imports(pkgs.usecases, new Set(["UsecaseCatalog", "Entry", "Item"]))
  const list = imports.use("java.util.List")
  const objects = imports.use("java.util.Objects")
  const optional = imports.use("java.util.Optional")
  const course = imports.use(pkgs.rt("Course"))
  const items: string[] = []
  const all = contract.domains.flatMap((domain) => domain.usecases.map((u) => [domain, u] as const))
  all.forEach(([domain, usecase], i) => {
    const entries = usecase.frontendOnly
      ? []
      : (usecase.endpoints?.entries ?? []).map(
          (entry) => `new Entry(${course}.${entry.course}, ${javaString(entry.scene)})`
        )
    const tail = i === all.length - 1 ? ");" : ","
    items.push(
      `          // ${domain.name}.${usecase.name}${usecase.frontendOnly ? "（フロントの中だけ）" : ""}`,
      ...wrapCall(
        "          ",
        "new Item",
        [
          javaString(domain.name),
          javaString(usecase.name),
          String(usecase.frontendOnly),
          `${list}.of(${entries.join(", ")})`
        ],
        tail
      )
    )
  })
  const body = [
    ...javadoc("", [
      "ユースケースの一覧（ドメイン、名前、入口、フロントの中だけか）。定義（{@code requirements}）の順"
    ]),
    "public final class UsecaseCatalog {",
    "",
    "  /**",
    "   * 入口",
    "   *",
    "   * @param course コース（basics か alternatives）",
    "   * @param scene シーンの名前（定義の日本語のまま）",
    "   */",
    `  public record Entry(${course} course, String scene) {}`,
    "",
    "  /**",
    "   * 1 つのユースケース",
    "   *",
    "   * @param domain ドメインの名前",
    "   * @param usecase ユースケースの名前",
    "   * @param frontendOnly フロントの中だけのユースケースか（Java に、シーンの型と振る舞いが無い）",
    "   * @param entries 入口（定義の順。フロントの中だけなら、空）",
    "   */",
    ...recordHeader(
      "  ",
      "public record Item",
      ["String domain", "String usecase", "boolean frontendOnly", `${list}<Entry> entries`],
      "",
      "{}"
    ),
    "",
    "  /** 全部のユースケース（定義の順） */",
    // ユースケースが 0 なら、閉じた形（`List.of();`）にする（`List.of(` のまま閉じずに終わらない）
    ...(all.length === 0
      ? assignment("  ", `public static final ${list}<Item> ALL`, `${list}.of()`)
      : [`  public static final ${list}<Item> ALL =`, `      ${list}.of(`, ...items]),
    "",
    "  private UsecaseCatalog() {}",
    "",
    "  /** ドメインと、ユースケースの名前から引く（外から来た名前でよい）。無ければ空 */",
    `  public static ${optional}<Item> find(String domain, String usecase) {`,
    `    ${objects}.requireNonNull(domain, "domain");`,
    `    ${objects}.requireNonNull(usecase, "usecase");`,
    "    return ALL.stream()",
    "        .filter(item -> item.domain().equals(domain))",
    "        .filter(item -> item.usecase().equals(usecase))",
    "        .findFirst();",
    "  }",
    "}"
  ]
  return {
    path: `${asPath(pkgs.usecases)}/UsecaseCatalog.java`,
    content: javaFile(generatedHead(contractFile), pkgs.usecases, imports.lines(), body),
    kind: "type"
  }
}

// ---- 入口の値の読み手 ----

/** 読み手の項目の、読み方。文字、数、真偽は、型が合えば値（合わなければ空）。そのほかは、生の値のまま */
type ReaderKind = "string" | "integer" | "boolean" | "raw"

interface ReaderField {
  readonly name: string
  readonly kind: ReaderKind
}

/** 項目の型の、読み方（`null` を取る型は、中の型で見る。素の型への別名は、ほどく） */
function readerKind(schema: Schema, contract: SceneContract): ReaderKind {
  let target: Schema | undefined = schema
  if (schemaKind(target) === "nullable") {
    target = (target as { anyOf: readonly [Schema, Schema] }).anyOf[0]
  }
  if (schemaKind(target) === "ref") target = contract.$defs[refName(target as RefSchema)]
  if (target === undefined) return "raw"
  const kind = schemaKind(target)
  return kind === "string" || kind === "integer" || kind === "boolean" ? kind : "raw"
}

/** 読み手の、項目ごとのメソッドの名前（値、あるか、null か） */
const readerMethods = (field: string): [string, string, string] => [
  field,
  `has_${field}`,
  `isNull_${field}`
]

/**
 * 入口の値の項目（定義の順）。項目の名前は、そのままメソッドの名前になるので、Java の名前の決まり（record の部品と同じ）と、
 * 読み手の中での重なりを見る。書けなければ、問題に足す
 */
function readerFields(
  request: Schema,
  contract: SceneContract,
  problems: Problems,
  where: string
): ReaderField[] {
  const object =
    schemaKind(request) === "ref" ? contract.$defs[refName(request as RefSchema)] : request
  if (object === undefined || schemaKind(object) !== "object") {
    problems.add(where, "the entry point value is not an object (no reader can be made)")
    return []
  }
  const fields = Object.entries((object as ObjectSchema).properties).map(([name, schema]) => ({
    name,
    kind: readerKind(schema, contract)
  }))
  const seen = new Map<string, string>()
  for (const field of fields) {
    const problem = fieldNameProblem(field.name)
    if (problem !== undefined) {
      problems.add(
        `${where}.${field.name}`,
        `${problem} (cannot be a reader method of the entry point value)`
      )
      continue
    }
    for (const method of readerMethods(field.name)) {
      const earlier = seen.get(method)
      if (earlier !== undefined) {
        problems.add(
          `${where}.${field.name}`,
          `the reader method ${method} of the entry point value clashes with the method of the field ${earlier}`
        )
      }
      seen.set(method, field.name)
    }
  }
  return fields
}

/**
 * 入口の値の読み手（`<Usecase>Delegate.Endpoints` の中の、入れ子のクラス）の行。コンストラクタは、パッケージの中に
 * 見える（振る舞いをつなぐクラスと、試験が作る）
 */
function renderReader(
  indent: string,
  entry: EndpointEntry,
  typeName: string,
  fields: readonly ReaderField[],
  imports: Imports,
  pkgs: Packages
): string[] {
  const cls = readerClass(entry.scene)
  const rawValues = imports.use(pkgs.rt("RawValues"))
  const objects = imports.use("java.util.Objects")
  const inner = `${indent}  `
  const lines: string[] = [
    "",
    ...javadoc(indent, [
      `入口 ${entry.course}.${entry.scene} の値の読み手（入口の型 {@code ${typeName}} の項目ごとのメソッド）。`,
      "どれも、まだ確かめていない値を返す: 文字、数、真偽の項目は、型が合わなければ空。そのほかの型の項目は、生の値のまま。",
      "形の確かめは、手書きの入口が行う。"
    ]),
    `${indent}final class ${cls} {`,
    "",
    `${inner}private final ${rawValues} raw;`,
    "",
    `${inner}/** 同じパッケージ（振る舞いをつなぐクラスと、試験）から作る */`,
    `${inner}${cls}(${rawValues} raw) {`,
    `${inner}  this.raw = ${objects}.requireNonNull(raw, "raw");`,
    `${inner}}`
  ]
  for (const field of fields) {
    const key = javaString(field.name)
    const [value, has, isNull] = readerMethods(field.name)
    const optional = (): string => imports.use("java.util.Optional")
    const [returns, call, doc] =
      field.kind === "string"
        ? [`${optional()}<String>`, `raw.string(${key})`, "文字なら、その値"]
        : field.kind === "integer"
          ? [`${optional()}<Long>`, `raw.integer(${key})`, "整数の数で、long に収まるなら、その値"]
          : field.kind === "boolean"
            ? [`${optional()}<Boolean>`, `raw.bool(${key})`, "真偽なら、その値"]
            : [imports.use(pkgs.rt("RawValue")), `raw.get(${key})`, "生の値（無ければ Absent）"]
    lines.push(
      "",
      `${inner}/** ${field.name}: ${doc} */`,
      `${inner}public ${returns} ${value}() {`,
      `${inner}  return ${call};`,
      `${inner}}`,
      "",
      `${inner}/** ${field.name} があるか（値が null でも、ある） */`,
      `${inner}public boolean ${has}() {`,
      `${inner}  return raw.has(${key});`,
      `${inner}}`,
      "",
      `${inner}/** ${field.name} があって、値が null か */`,
      `${inner}public boolean ${isNull}() {`,
      `${inner}  return raw.isNull(${key});`,
      `${inner}}`
    )
  }
  lines.push(`${indent}}`)
  return lines
}

// ---- 折り返し ----

/**
 * メソッドの宣言の頭（`頭(引数)` と `throws …` と `{`）を、google-java-format の形で折り返す: 1 行に収まれば 1 行。`頭(引数)` が
 * 収まれば、`throws` の前で折る。収まらなければ、引数を次の行（字下げを 4 足す）に置き、`) throws … {` を同じ行に続ける
 */
function methodHeader(
  indent: string,
  head: string,
  params: string,
  throwsText: string,
  end = " {"
): string[] {
  // `頭(` も収まらなければ、返りの型のあとで折り、名前から先を、字下げを 4 足して置く
  if (`${indent}${head}(`.length > MAX_WIDTH) {
    const space = head.lastIndexOf(" ")
    return [
      `${indent}${head.slice(0, space)}`,
      ...declarator(`${indent}    `, head.slice(space + 1), params, throwsText, end)
    ]
  }
  return declarator(indent, head, params, throwsText, end)
}

/** `名前(引数) throws … {` の折り返し（methodHeader の中身） */
function declarator(
  indent: string,
  head: string,
  params: string,
  throwsText: string,
  end: string
): string[] {
  const throwsPart = throwsText === "" ? "" : ` ${throwsText}`
  const one = `${indent}${head}(${params})${throwsPart}${end}`
  if (one.length <= MAX_WIDTH) return [one]
  const first = `${indent}${head}(${params})`
  if (throwsText !== "" && first.length <= MAX_WIDTH) {
    return [first, `${indent}    ${throwsText}${end}`]
  }
  const second = `${indent}    ${params})${throwsPart}${end}`
  if (second.length <= MAX_WIDTH) return [`${indent}${head}(`, second]
  const list = splitParams(params)
  // 引数を 1 行に並べて収まらなければ、1 つずつの行にする（google-java-format の形）
  const paramLines =
    `${indent}    ${params})`.length <= MAX_WIDTH || list.length < 2
      ? [`${indent}    ${params})`]
      : list.map((param, i) =>
          i === list.length - 1 ? `${indent}    ${param})` : `${indent}    ${param},`
        )
  const last = paramLines[paramLines.length - 1] ?? ""
  if (throwsText === "" || `${last}${throwsPart}${end}`.length <= MAX_WIDTH) {
    return [`${indent}${head}(`, ...paramLines.slice(0, -1), `${last}${throwsPart}${end}`]
  }
  return [`${indent}${head}(`, ...paramLines, `${indent}    ${throwsText}${end}`]
}

/** 引数の並びを、いちばん外の `,` で分ける（型の引数 `<…>` の中の `,` では分けない） */
function splitParams(params: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < params.length; i++) {
    const ch = params[i]
    if (ch === "<") depth++
    else if (ch === ">") depth--
    else if (ch === "," && depth === 0) {
      out.push(params.slice(start, i).trim())
      start = i + 1
    }
  }
  out.push(params.slice(start).trim())
  return out.filter((param) => param !== "")
}

/** クラスの頭（`… class 名前 extends 型 {`）。収まらなければ、`extends` の前で折る */
function classHeader(head: string, relation: string): string[] {
  const one = `${head} ${relation} {`
  if (one.length <= MAX_WIDTH) return [one]
  return [head, `    ${relation} {`]
}

/** `型 名前 = 式;` を、google-java-format の形で折り返す（収まらなければ、`=` のあとで折る） */
function assignment(indent: string, left: string, right: string): string[] {
  const one = `${indent}${left} = ${right};`
  if (one.length <= MAX_WIDTH) return [one]
  return [`${indent}${left} =`, `${indent}    ${right};`]
}

/** basics と alternatives のシーン（定義の順） */
const sceneCoursesOf = (usecase: CrossingUsecase) =>
  ENTRY_COURSES.flatMap((course) => usecase.courses[course].map((scene) => ({ course, scene })))

/**
 * バックエンドのシーン（手書きの欄 `scenes`。basics → alternatives、定義の順）。コースで分けない（シーンの名前は、シナリオ
 * 全体で 1 つ。SPEC 4.7 節、8.7 節。decisions/042）
 */
const backendScenesOf = (info: UsecaseInfo) =>
  sceneCoursesOf(info.usecase).filter(({ course, scene }) =>
    info.backendScenes.has(sceneKey(course, scene.name))
  )

/** 入口（手書きの欄 `endpoints`、`unauthorized`。basics → alternatives、それぞれ入口の順） */
const orderedEntriesOf = (info: UsecaseInfo): EndpointEntry[] =>
  ENTRY_COURSES.flatMap((course) => info.entries.filter((entry) => entry.course === course))

/** Object のメソッドの名前（振る舞いの欄のメソッドに使えない。その場で書くクラスの中で、ぶつかる） */
const OBJECT_METHODS: readonly string[] = [
  "toString",
  "equals",
  "hashCode",
  "getClass",
  "notify",
  "notifyAll",
  "wait",
  "clone",
  "finalize"
]

/** シーンの record の、引数の並び（型と名前。record と同じ順）。入れ子の型は、シーンの型の外から指す */
function sceneParams(
  decl: SceneDecl | undefined,
  scenes: string,
  imports: Imports,
  pkgs: Packages
): string[] {
  if (decl === undefined) return []
  const prefix = `${scenes}.${COURSE_INTERFACE[decl.course]}.`
  return decl.decl.fields.map(
    (field) => `${renderType(field.type, field.nullable, imports, pkgs, prefix)} ${field.name}`
  )
}

const findDecl = (decls: readonly SceneDecl[], course: Course, scene: string) =>
  decls.find((d) => d.course === course && d.decl.name === scene)

/** `case <ラベル> -> <式>;`（収まらなければ、`->` のあとで折る。それでも収まらなければ、式を wrapCall で折る） */
function arrowLines(
  indent: string,
  label: string,
  head: string,
  args: readonly string[]
): string[] {
  const call = `${head}(${args.join(", ")});`
  const one = `${indent}${label} -> ${call}`
  if (one.length <= MAX_WIDTH) return [one]
  return [`${indent}${label} ->`, ...wrapCall(`${indent}    `, head, args, ";")]
}

/**
 * 振る舞いをつなぐクラス（`<Usecase>Delegate`。道具が持つ層。scaffold-java.md の 6.4）。実行の仕組みの
 * `ScenarioDelegate` を実装し、手で書く `<Usecase>Behavior` の欄（`endpoints`、`unauthorized`、`scenes`）へ、名前で
 * じかに振り分ける（欄は、コースで分けない。decisions/042）
 */
function writeDelegate(
  info: UsecaseInfo,
  sceneDecls: readonly SceneDecl[],
  directiveName: string,
  hasResponseWith: boolean,
  contract: SceneContract,
  problems: Problems,
  pkgs: Packages
): FileBody {
  const { usecase } = info
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const name = info.delegateClass
  const behavior = info.behaviorClass
  const backendScenes = backendScenesOf(info)
  const entries = orderedEntriesOf(info)
  // 生成の interface `Scenes` は、実行の仕組みの `Scenes` と、単純な名前が同じ。宣言する名前に入れて、実行の仕組みのほうを
  // 使うときは、完全な名前で書く（今は使わない）
  const imports = new Imports(
    pkg,
    new Set([
      name,
      "Scenes",
      "Endpoints",
      "Unauthorized",
      "Held",
      ...info.entries.map((entry) => readerClass(entry.scene))
    ]),
    `${pkg}.${name}`
  )
  // プロダクトのアクターの型（設定の actorType）を先に読み込む（終わりの名前が Actor なら、実行の仕組みのほうを、完全な名前で書く）
  const product = pkgs.productActor === undefined ? undefined : imports.use(pkgs.productActor)
  const actor = imports.use(pkgs.rt("Actor"))
  /** 手書きのクラスの作り方が受けるアクターの型 */
  const handActor = product ?? actor
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const scenes = imports.use(info.scenesFqn)
  const context = imports.use(pkgs.rt("Context"))
  const delegateRt = imports.use(pkgs.rt("ScenarioDelegate"))
  const usecaseRt = imports.use(pkgs.rt("Usecase"))
  const objects = imports.use("java.util.Objects")
  const fn = imports.use("java.util.function.Function")
  const ctx = `${context}<${scenes}, ${directive}>`
  const endpoints = usecase.endpoints
  const pathOf = (variable: string): string => `${usecaseRt}.pathOf(DOMAIN, USECASE, ${variable})`

  // シーンの名前は、シナリオ全体で 1 つ（SPEC 4.7 節。decisions/042）。定義の読み手が止めるが、手で組んだ中立の形でも、
  // 欄のメソッドがぶつかる Java は書かない
  const seen = new Map<string, Course>()
  for (const course of COURSES) {
    for (const scene of usecase.courses[course]) {
      const earlier = seen.get(scene.name)
      if (earlier === undefined) seen.set(scene.name, course)
      else {
        problems.add(
          `${info.label}.${course}.${scene.name}`,
          `scenes with the same name are in the courses ${earlier} and ${course} (a scene name is unique in the whole scenario; if the processing differs, give them different names)`
        )
      }
    }
  }
  for (const { course, scene } of sceneCoursesOf(usecase)) {
    if (!info.backendScenes.has(sceneKey(course, scene.name))) continue
    if (OBJECT_METHODS.includes(scene.name)) {
      problems.add(
        `${info.label}.${course}.${scene.name}`,
        "the scene name clashes with a method name of Object (it cannot be a method in a field of the behavior)"
      )
    }
  }

  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || info.className)}（${info.label}）の、バックエンドの振る舞いをつなぐ（実行の仕組みの {@code ScenarioDelegate}）。`,
      `手で書く {@code ${behavior}} の欄を、名前でじかに読んで、シーンと入口と権限の行き先を振り分ける。`,
      "手で書くクラスは、アクターが同じ（同じインスタンス）あいだ、1 つを使い回す。",
      info.entries.length > 0 && endpoints !== null
        ? `入口は、入口の型（{@code ${endpoints.typeName}}）にあるシーン。`
        : "入口は、まだ無い（behavior に入口の型を書いてから、robustive scaffold を流し直す）。"
    ]),
    ...classHeader(
      `public final class ${name}`,
      `implements ${delegateRt}<${scenes}, ${directive}>`
    ),
    `  private static final String DOMAIN = ${scenes}.FACTORY.domain();`,
    `  private static final String USECASE = ${scenes}.FACTORY.usecase();`
  ]

  // バックエンドのシーンの、手で書くメソッド（コースで分けない）
  if (backendScenes.length > 0) {
    lines.push(
      "",
      "  /** バックエンドのシーン（basics と alternatives。引数は、シーンの項目） */",
      "  public interface Scenes {"
    )
    backendScenes.forEach(({ course, scene }, i) => {
      if (i > 0) lines.push("")
      const params = sceneParams(findDecl(sceneDecls, course, scene.name), scenes, imports, pkgs)
      lines.push(
        `    /** ${course}: ${scene.name} */`,
        ...methodHeader("    ", `${ctx} ${scene.name}`, params.join(", "), "throws Exception", ";")
      )
    })
    lines.push("  }")
  }

  if (entries.length > 0) {
    // 入口
    lines.push(
      "",
      "  /**",
      "   * 入口（外から来た、まだ確かめていない値から、始めのシーンを作る）。",
      "   * 入口は、来た値の形のチェックだけ（アクターも口の束も使わない。規約の決まり 9）。",
      "   */",
      "  public interface Endpoints {"
    )
    entries.forEach((entry, i) => {
      if (i > 0) lines.push("")
      lines.push(
        `    /** 入口: ${entry.course}.${entry.scene}。本文は、まだ確かめていない値（読み手で、項目ごとに読む） */`,
        ...methodHeader(
          "    ",
          `${ctx} ${entry.scene}`,
          `${readerClass(entry.scene)} raw`,
          "throws Exception",
          ";"
        )
      )
    })
    for (const entry of entries) {
      const fields = readerFields(
        entry.request,
        contract,
        problems,
        `${info.label}.endpoints.${entry.scene}`
      )
      lines.push(...renderReader("    ", entry, endpoints?.typeName ?? "", fields, imports, pkgs))
    }
    lines.push("  }")

    // 権限で断られたときの行き先
    lines.push(
      "",
      "  /** 権限で断られたときの行き先（入口のあるシーンだけ）。書かなければ {@code null}（行き先なし） */",
      "  public interface Unauthorized {"
    )
    entries.forEach((entry, i) => {
      if (i > 0) lines.push("")
      lines.push(
        `    /** 行き先: ${entry.course}.${entry.scene}。既定は {@code null}（行き先なし） */`,
        ...methodHeader("    ", `default ${ctx} ${entry.scene}`, "", "throws Exception"),
        "      return null;",
        "    }"
      )
    })
    lines.push("  }")
  }

  // 手書きの持ち方
  lines.push(
    "",
    "  /** 手で書くクラスと、それを作ったアクター（1 つの欄で持ち、組を取り違えない） */",
    `  private record Held(${handActor} actor, ${behavior} behavior) {}`,
    "",
    `  private final ${fn}<${handActor}, ${behavior}> create;`,
    "",
    "  private volatile Held held;",
    "",
    ...javadoc("  ", [
      `@param create アクターから、手で書くクラスを作る（{@code actor -> new ${behavior}(deps, actor)}）`
    ]),
    `  public ${name}(${fn}<${handActor}, ${behavior}> create) {`,
    `    this.create = ${objects}.requireNonNull(create, "create");`,
    "  }",
    "",
    product === undefined
      ? "  /** 来たアクターの、手で書くクラス。持っているものを作ったアクターと、同じインスタンスでなければ、作り直す */"
      : `  /** 来たアクターを {@code ${product}} に狭めて、手で書くクラスを返す。持っているものを作ったアクターと、同じインスタンスでなければ、作り直す */`,
    `  private ${behavior} of(${actor} actor) {`
  )
  const self = product === undefined ? "actor" : "self"
  if (product !== undefined) {
    lines.push(
      `    if (!(actor instanceof ${product} self)) {`,
      ...wrapCall(
        "      ",
        "throw new IllegalStateException",
        [`"このプロダクトのアクターでない: " + actor.getClass().getName()`],
        ";"
      ),
      "    }"
    )
  }
  lines.push(
    "    Held current = held;",
    `    if (current == null || current.actor() != ${self}) {`,
    ...assignment(
      "      ",
      "current",
      `new Held(${self}, ${objects}.requireNonNull(create.apply(${self}), "behavior"))`
    ),
    "      held = current;",
    "    }",
    "    return current.behavior();",
    "  }"
  )

  // next
  const shouldNotRunHere = imports.use(pkgs.rt("ShouldNotRunHere"))
  lines.push(
    "",
    "  /** バックエンドのシーンは、手書きの欄のメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */",
    "  @Override",
    ...methodHeader("  ", `public ${ctx} next`, `${ctx} to, ${actor} actor`, "throws Exception"),
    "    return switch (to.scene()) {"
  )
  for (const { course, scene } of sceneCoursesOf(usecase)) {
    const label = `case ${scenes}.${COURSE_INTERFACE[course]}.${scene.name} s`
    if (info.backendScenes.has(sceneKey(course, scene.name))) {
      const decl = findDecl(sceneDecls, course, scene.name)
      lines.push(
        ...arrowLines(
          "      ",
          label,
          `of(actor).scenes.${scene.name}`,
          (decl?.decl.fields ?? []).map((field) => `s.${field.name}()`)
        )
      )
    } else {
      lines.push(
        `      ${label} ->`,
        ...wrapCall("          ", `throw new ${shouldNotRunHere}`, [pathOf("s")], ";")
      )
    }
  }
  if (usecase.courses.goals.length > 0) {
    lines.push(
      `      case ${scenes}.Goals g ->`,
      ...wrapCall(
        "          ",
        "throw new IllegalStateException",
        [`"goals は流さない: " + ${pathOf("g")}`],
        ";"
      )
    )
  }
  lines.push("    };", "  }")

  if (info.entries.length > 0) {
    const rawValues = imports.use(pkgs.rt("RawValues"))
    const sceneNotFound = imports.use(pkgs.rt("SceneNotFound"))
    lines.push(
      "",
      "  /** 入口: 道のコースと、シーンの名前の、両方で引く。無い組（goals、知らないコース、入口の無い名前）は、無いシーン */",
      "  @Override",
      ...methodHeader(
        "  ",
        `public ${ctx} validateEntry`,
        `${actor} actor, String course, String sceneName, ${rawValues} raw`,
        "throws Exception"
      ),
      `    return switch (course + "." + sceneName) {`
    )
    for (const entry of info.entries) {
      lines.push(
        ...arrowLines(
          "      ",
          `case ${javaString(sceneKey(entry.course, entry.scene))}`,
          `of(actor).endpoints.${entry.scene}`,
          [`new Endpoints.${readerClass(entry.scene)}(raw)`]
        )
      )
    }
    lines.push(
      ...arrowLines("      ", "default", `throw new ${sceneNotFound}`, [
        `${usecaseRt}.entryPathOf(DOMAIN, USECASE, course, sceneName)`
      ]),
      "    };",
      "  }",
      "",
      "  /** 権限で断られたとき: 入口のあるシーンは、{@code unauthorized} の欄へ。ほかは、行き先なし（{@code null}） */",
      "  @Override",
      ...methodHeader(
        "  ",
        `public ${ctx} unauthorized`,
        `${actor} actor, String course, String sceneName`,
        "throws Exception"
      ),
      `    return switch (course + "." + sceneName) {`
    )
    for (const entry of info.entries) {
      lines.push(
        ...arrowLines(
          "      ",
          `case ${javaString(sceneKey(entry.course, entry.scene))}`,
          `of(actor).unauthorized.${entry.scene}`,
          []
        )
      )
    }
    lines.push("      default -> null;", "    };", "  }")
  }

  lines.push(
    "",
    "  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */",
    `  public static ${ctx} just(${scenes} scene) {`,
    `    return ${context}.just(scene);`,
    "  }",
    "",
    "  /** 指示を添える（シナリオは、ここで止まる） */",
    ...wrapCall(
      "  ",
      `public static ${ctx} withDirective`,
      [`${scenes} scene`, `${directive} directive`],
      " {"
    ),
    `    return ${context}.withDirective(scene, directive);`,
    "  }"
  )
  if (hasResponseWith && usecase.courses.goals.length > 0) {
    lines.push(
      "",
      `  /** ゴールに、応答の状態の番号を添える（{@code ${directiveName}.responseWith}） */`,
      ...wrapCall(
        "  ",
        `public static ${ctx} withStatus`,
        [`${scenes}.Goals goal`, "long statusCode"],
        " {"
      ),
      `    return ${context}.withDirective(goal, new ${directive}.responseWith(statusCode));`,
      "  }"
    )
  }
  lines.push("}")
  const sources =
    endpoints === null
      ? [usecase.definedAt.file]
      : [usecase.definedAt.file, endpoints.definedAt.file]
  return {
    path: `${asPath(pkg)}/${name}.java`,
    content: javaFile(generatedHead(...sources), pkg, imports.lines(), lines),
    kind: "type"
  }
}

/** R の中の、1 つのドメイン（言語をまたぐユースケースが 1 つでもあるものだけ。定義の順） */
interface RDomain {
  readonly name: string
  /** ドメインの interface の名前（`R.Lending`） */
  readonly className: string
  readonly usecases: readonly UsecaseInfo[]
}

function rDomainsOf(infos: readonly UsecaseInfo[], domains: readonly DomainEntry[]): RDomain[] {
  return domains.flatMap((domain) => {
    const usecases = infos.filter((info) => info.domain === domain.name)
    return usecases.length === 0
      ? []
      : [{ name: domain.name, className: capitalize(domain.name), usecases }]
  })
}

/**
 * R の中で、ドメインの interface の名前が、ほかの名前と重ならないか（重なると、Java に書けない。scaffold-java.md の 6.3）:
 * ドメインの interface どうし、`R`、`FACTORIES`、R が読み込む型（`UsecaseFactoryMap`、指示の型、入れ物 `<Usecase>Usecase`）、
 * `String`、`Object`、そのドメインのユースケースの型
 */
function checkRNames(
  rDomains: readonly RDomain[],
  directiveName: string,
  problems: Problems
): void {
  const taken = new Map<string, string>()
  taken.set("R", "R itself")
  taken.set("FACTORIES", "FACTORIES of R")
  taken.set("UsecaseFactoryMap", "the type UsecaseFactoryMap imported by R")
  for (const name of ["String", "Object"]) taken.set(name, `${name} of java.lang`)
  taken.set(directiveName, `the directive type ${directiveName}`)
  for (const domain of rDomains) {
    for (const info of domain.usecases) {
      taken.set(info.holderClass, `the type ${info.holderClass} imported by R`)
    }
  }
  const seen = new Map<string, string>()
  for (const domain of rDomains) {
    const own = domain.usecases.find((info) => info.className === domain.className)
    const earlier =
      taken.get(domain.className) ??
      seen.get(domain.className) ??
      (own === undefined ? undefined : `the use case type ${own.label}`)
    if (earlier !== undefined) {
      problems.add(
        domain.name,
        `the name ${domain.className} of the domain interface in R clashes with ${earlier}`
      )
    }
    seen.set(domain.className, `the interface of the domain ${domain.name}`)
  }
}

/** interface の頭（`public interface 名前 extends A, B {}`）。収まらなければ、extends の前で折り、さらに 1 つずつの行にする */
function interfaceHeader(indent: string, head: string, parents: readonly string[]): string[] {
  const one = `${indent}${head} extends ${parents.join(", ")} {}`
  if (one.length <= MAX_WIDTH) return [one]
  const two = `${indent}    extends ${parents.join(", ")} {}`
  if (two.length <= MAX_WIDTH) return [`${indent}${head}`, two]
  return [
    `${indent}${head}`,
    ...parents.map((parent, i) =>
      i === 0
        ? `${indent}    extends ${parent}${parents.length === 1 ? " {}" : ","}`
        : `${indent}        ${parent}${i === parents.length - 1 ? " {}" : ","}`
    )
  ]
}

/**
 * `R`（道具が持つ層。scaffold-java.md の 6.3）。名前の入れ物と、`FACTORIES`。インスタンスを作らない。言語をまたぐ
 * ユースケースのあるドメインごとに、入れ物（`<Usecase>Usecase`）を継ぐ interface
 */
function writeR(
  rDomains: readonly RDomain[],
  directiveName: string,
  pkgs: Packages,
  contractFile: string
): FileBody {
  const pkg = pkgs.usecases
  const imports = new Imports(pkg, new Set(["R", ...rDomains.map((d) => d.className)]), `${pkg}.R`)
  const directive = imports.use(`${pkg}.${directiveName}`)
  const factoryMap = imports.use(pkgs.rt("UsecaseFactoryMap"))
  const lines: string[] = [
    ...javadoc("", [
      "ユースケースの名前の入れ物（インスタンスを作らない）。{@code R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)} で、",
      "流せる {@code Usecase} を作る（{@code new} を付けると、シーンの値）。外から来た名前で引くときは {@link #FACTORIES}。",
      "載せるのは、言語をまたぐユースケース（定義の順）。"
    ]),
    "public final class R {",
    "  private R() {}"
  ]
  for (const domain of rDomains) {
    lines.push(
      "",
      `  /** ドメイン ${domain.name} */`,
      ...interfaceHeader(
        "  ",
        `public interface ${domain.className}`,
        domain.usecases.map((info) => imports.use(`${pkg}.${info.domain}.${info.holderClass}`))
      )
    )
  }
  const factories = rDomains.flatMap((d) =>
    d.usecases.map((info) => `${d.className}.${info.className}.FACTORY`)
  )
  lines.push(
    "",
    "  /** {@code FACTORY} の一覧（外から来た名前で引く） */",
    ...assignment(
      "  ",
      `public static final ${factoryMap}<${directive}> FACTORIES`,
      `${factoryMap}.of(${factories.join(", ")})`
    ).flatMap((line, i, all) =>
      // `=` のあとの式が収まらなければ、`of(` のあとで折る
      i === all.length - 1 && line.length > MAX_WIDTH
        ? wrapCall("      ", `${factoryMap}.of`, factories, ";")
        : [line]
    ),
    "}"
  )
  return {
    path: `${asPath(pkg)}/R.java`,
    content: javaFile(generatedHead(contractFile), pkg, imports.lines(), lines),
    kind: "type"
  }
}

/**
 * `BehaviorDelegates`（道具が持つ層。registration-tables.md の 6 節）。ユースケースごとの依存（`<Usecase>Behavior.Deps`）を
 * 並べた record から、実行の仕組みの `DelegateMap` を組み立てる。`Supplier` は、呼ばれるたびに、新しい `<Usecase>Delegate` を
 * 作る。手で書く振る舞いは、入れ子の型 `Deps` と、`(Deps, アクター)` を受ける public のコンストラクタを持つ（決まり）
 */
function writeBehaviorDelegates(
  rDomains: readonly RDomain[],
  pkgs: Packages,
  contractFile: string
): FileBody {
  const pkg = pkgs.behaviors
  const self = "BehaviorDelegates"
  const imports = new Imports(
    pkg,
    new Set([self, "Deps", ...rDomains.map((d) => d.className)]),
    `${pkg}.${self}`
  )
  const delegateMap = imports.use(pkgs.rt("DelegateMap"))
  const r = rDomains.length === 0 ? "R" : imports.use(`${pkgs.usecases}.R`)
  const objects = rDomains.length === 0 ? "" : imports.use("java.util.Objects")
  const behaviorOf = (info: UsecaseInfo): string =>
    imports.use(`${pkg}.${info.domain}.${info.behaviorClass}`)
  const delegateOf = (info: UsecaseInfo): string =>
    imports.use(`${pkg}.${info.domain}.${info.delegateClass}`)
  const requireAll = (indent: string, names: readonly string[]): string[] =>
    names.map((name) => `${indent}${objects}.requireNonNull(${name}, ${javaString(name)});`)

  const lines: string[] = [
    ...javadoc("", [
      "ユースケースごとの依存から、振る舞いの表（実行の仕組みの {@code DelegateMap}）を組み立てる。robustive scaffold が作る",
      `（手で直さない）。{@code ${self}.of(deps).requireAll(R.FACTORIES)} で、入れ忘れを確かめられる`
    ]),
    `public final class ${self} {`,
    `  private ${self}() {}`,
    "",
    "  /** ユースケースごとの、振る舞いに渡す依存（ドメインごとに入れ子） */"
  ]
  const domainNames = rDomains.map((d) => d.name)
  const body: string[][] = []
  if (rDomains.length > 0) {
    body.push(["    public Deps {", ...requireAll("      ", domainNames), "    }"])
  }
  for (const d of rDomains) {
    body.push([
      ...javadoc("    ", [`ドメイン ${d.name} の、ユースケースごとの依存`]),
      ...recordHeader(
        "    ",
        `public record ${d.className}`,
        d.usecases.map((info) => `${behaviorOf(info)}.Deps ${info.usecase.name}`),
        "",
        "{"
      ),
      `      public ${d.className} {`,
      ...requireAll(
        "        ",
        d.usecases.map((info) => info.usecase.name)
      ),
      "      }",
      "    }"
    ])
  }
  lines.push(
    ...recordHeader(
      "  ",
      "public record Deps",
      rDomains.map((d) => `${d.className} ${d.name}`),
      "",
      body.length === 0 ? "{}" : "{"
    )
  )
  body.forEach((block, i) => {
    lines.push(...(i === 0 ? block : ["", ...block]))
  })
  if (body.length > 0) lines.push("  }")
  lines.push(
    "",
    "  /** 振る舞いの表（ユースケースごとに、呼ばれるたびに、新しい振る舞いをつなぐクラスを作る） */",
    `  public static ${delegateMap} of(Deps deps) {`
  )
  const all = rDomains.flatMap((d) => d.usecases.map((info) => ({ d, info })))
  if (all.length === 0) {
    lines.push(`    return ${delegateMap}.builder().build();`)
  } else {
    lines.push(`    return ${delegateMap}.builder()`)
    for (const { d, info } of all) {
      const factory = `${r}.${d.className}.${info.className}.FACTORY`
      const made = `new ${behaviorOf(info)}(deps.${d.name}().${info.usecase.name}(), actor)`
      const created = `new ${delegateOf(info)}(actor -> ${made})`
      const one = `        .put(${factory}, () -> ${created})`
      if (one.length <= MAX_WIDTH) {
        lines.push(one)
        continue
      }
      lines.push("        .put(", `            ${factory},`)
      const lambda = `            () -> ${created})`
      if (lambda.length <= MAX_WIDTH) {
        lines.push(lambda)
        continue
      }
      lines.push("            () ->", `                new ${delegateOf(info)}(`)
      const inner = `                    actor -> ${made}))`
      if (inner.length <= MAX_WIDTH) lines.push(inner)
      else lines.push("                    actor ->", `                        ${made}))`)
    }
    lines.push("        .build();")
  }
  lines.push("  }", "}")
  return {
    path: `${asPath(pkg)}/${self}.java`,
    content: javaFile(generatedHead(contractFile), pkg, imports.lines(), lines),
    kind: "type"
  }
}

// ---- 手で書く層（骨組み） ----

/** 権限で断られたときの行き先の、注釈の見出し（scaffold-java.md の 6.5） */
const UNAUTHORIZED_HEADING =
  "// 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:"

/** 骨組みの注釈の、行き先のシーンの書き方（`<Usecase>.<コース>.<シーン>(…)`） */
interface SceneRef {
  readonly course: Course
  readonly name: string
  /** 値を受けるか（record に部品があるか） */
  readonly hasFields: boolean
}

const sceneRefText = (scenes: string, ref: SceneRef): string =>
  `new ${scenes}.${COURSE_INTERFACE[ref.course]}.${ref.name}(${ref.hasFields ? "…" : ""})`

/**
 * 骨組みの、印の行の前に置く、進む先の注釈（scaffold-java.md の 6.5。TypeScript の雛形と同じ決まり）。進む先が無ければ、
 * 空。注釈は、100 桁を超えても折らない
 */
function nextSceneCommentLines(
  indent: string,
  scenes: string,
  nexts: readonly SceneRef[]
): string[] {
  if (nexts.length === 0) return []
  return [
    `${indent}${nextSceneHeading(nexts.length)}`,
    ...nexts.map((to) => `${indent}//   return just(${sceneRefText(scenes, to)});`)
  ]
}

/** 骨組みの `<Usecase>Behavior`（手で書く層。scaffold-java.md の 6.5） */
function writeBehaviorSkeleton(
  info: UsecaseInfo,
  directiveName: string,
  pkgs: Packages,
  sceneDecls: readonly SceneDecl[],
  nexts: SkeletonNexts | undefined,
  kinds: readonly string[]
): string {
  const { usecase } = info
  /** アクターの種別に、だれでもない人（`nobody`）があるか（権限の行き先の注釈の形。規約の決まり 11） */
  const hasNobody = kinds.includes("nobody")
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const name = info.behaviorClass
  const delegate = `${pkg}.${info.delegateClass}`
  const backendScenes = backendScenesOf(info)
  const entries = orderedEntriesOf(info)
  const imports = new Imports(pkg, new Set([name, "Deps"]), `${pkg}.${name}`)
  // 手書きのクラスが受けるアクター（設定の actorType があれば、プロダクトの型）
  const actor = imports.use(pkgs.productActor ?? pkgs.rt("Actor"))
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const scenes = imports.use(info.scenesFqn)
  const context = imports.use(pkgs.rt("Context"))
  const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
  const ctx = `${context}<${scenes}, ${directive}>`
  /** 名前から、行き先のシーン（コースは、定義の中で探す。言語をまたぐユースケースでは、名前は 1 つのコースにだけある） */
  const refOf = (
    scene: string,
    course: Course = COURSES.find((c) => usecase.courses[c].some((s) => s.name === scene)) ??
      "goals"
  ): SceneRef => {
    const found = findDecl(sceneDecls, course, scene)
    return { course, name: scene, hasFields: found === undefined || found.decl.fields.length > 0 }
  }
  const notImplementedLines = (indent: string, text: string): string[] =>
    wrapCall(indent, `throw new ${notImplemented}`, [javaString(text)], ";")
  let usesJust = false
  const comment = (indent: string, refs: readonly SceneRef[]): string[] => {
    if (refs.length > 0) usesJust = true
    return nextSceneCommentLines(indent, scenes, refs)
  }

  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || info.className)}（${info.label}）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。`,
      "口の束とアクターを受けて作る。欄（{@code endpoints}、{@code unauthorized}、{@code scenes}）の中に、シーンの処理を書く。",
      "",
      "<p>注意: 欄の初期化は、コンストラクタの本体より先に走る。{@code deps} と {@code actor} は、メソッドの中で使う",
      "（欄の初期化の式の中で、じかに読むと null）。"
    ]),
    `public final class ${name} {`,
    "",
    "  /** この振る舞いが使う口 */",
    "  public record Deps() {}",
    "",
    "  private final Deps deps;",
    `  private final ${actor} actor;`,
    "",
    `  public ${name}(Deps deps, ${actor} actor) {`,
    "    this.deps = deps;",
    "    this.actor = actor;",
    "  }"
  ]

  if (entries.length > 0) {
    const endpoints = imports.use(`${delegate}.Endpoints`)
    const body: string[] = []
    entries.forEach((entry, i) => {
      if (i > 0) body.push("")
      const reader = imports.use(`${delegate}.Endpoints.${readerClass(entry.scene)}`)
      body.push(
        "        @Override",
        ...methodHeader("        ", `public ${ctx} ${entry.scene}`, `${reader} raw`, ""),
        // 入口は、入口のシーンそのものへ進む。その前に、入口の責務を 1 行（規約の決まり 9）
        "          // 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）",
        ...comment("          ", [refOf(entry.scene, entry.course)]),
        ...notImplementedLines(
          "          ",
          entryMarkText(info.domain, usecase.name, entry.course, entry.scene)
        ),
        "        }"
      )
    })
    lines.push(
      "",
      `  public final ${endpoints} endpoints =`,
      `      new ${endpoints}() {`,
      ...body,
      "      };"
    )

    // 権限で断られたときの行き先の注釈: 入口のあるシーンのうち、authorizations の並びにあり、定義にゴールへの線があるもの
    const unauthorized = imports.use(`${delegate}.Unauthorized`)
    const granted = (course: SceneCourse, scene: string): boolean =>
      Object.values(usecase.authorizations).some((grant) => (grant[course] ?? []).includes(scene))
    const goalOrder = (scene: string): number =>
      usecase.courses.goals.findIndex((goal) => goal.name === scene)
    const listed = info.entries.flatMap((entry) => {
      if (!granted(entry.course, entry.scene)) return []
      const goals = (nexts?.(info.domain, usecase.name, entry.scene) ?? [])
        .filter((to) => goalOrder(to) >= 0)
        .sort((a, b) => goalOrder(a) - goalOrder(b))
      return goals.length === 0 ? [] : [{ entry, goals }]
    })
    // 種別に nobody があれば、注釈を出すのは、入口のあるシーンのうち、nobody が始められないものが 1 つでもあるときだけ
    // （nobody が、どの入口も始められるなら、nobody が断られることが無い。SPEC 8.7 節）
    const nobodyRefused =
      !hasNobody ||
      info.entries.some(
        (entry) => !(usecase.authorizations["nobody"]?.[entry.course] ?? []).includes(entry.scene)
      )
    if (listed.length > 0 && nobodyRefused) {
      usesJust = true
      lines.push("", `  ${UNAUTHORIZED_HEADING}`)
      if (hasNobody) lines.push(`  //   // import ${pkgs.actors}.ActorKind; を足す`)
      listed.forEach(({ entry, goals }, i) => {
        if (i > 0) lines.push("  //")
        // 規約の決まり 11: ゴールを返すのは、だれでもない人（種別 nobody）が断られたときだけ。種別に nobody が
        // 無ければ、その形を決め打ちにせず、決まりを 1 行で添える
        const inner = hasNobody ? "  //       " : "  //     "
        lines.push(
          "  //   @Override",
          `  //   public ${ctx} ${entry.scene}() {`,
          ...(hasNobody
            ? ["  //     if (actor.kind() == ActorKind.nobody) {"]
            : [
                "  //     // ゴールを返すのは、だれでもない人が断られたときだけ。ほかは null（規約の決まり 11）"
              ]),
          ...(goals.length > 1 ? [`${inner}// 行き先のゴール（どれか）:`] : []),
          ...goals.map((goal) => `${inner}return just(${sceneRefText(scenes, refOf(goal))});`),
          ...(hasNobody ? ["  //     }", "  //     return null;"] : []),
          "  //   }"
        )
      })
    } else {
      lines.push("")
    }
    lines.push(
      ...assignment("  ", `public final ${unauthorized} unauthorized`, `new ${unauthorized}() {}`)
    )
  }

  if (backendScenes.length > 0) {
    const type = imports.use(`${delegate}.Scenes`)
    const body: string[] = []
    backendScenes.forEach(({ course, scene }, i) => {
      if (i > 0) body.push("")
      const params = sceneParams(findDecl(sceneDecls, course, scene.name), scenes, imports, pkgs)
      body.push(
        "        @Override",
        ...methodHeader("        ", `public ${ctx} ${scene.name}`, params.join(", "), ""),
        ...comment(
          "          ",
          (nexts?.(info.domain, usecase.name, scene.name) ?? []).map((to) => refOf(to))
        ),
        ...notImplementedLines(
          "          ",
          markText(info.domain, usecase.name, course, scene.name)
        ),
        "        }"
      )
    })
    lines.push("", `  public final ${type} scenes =`, `      new ${type}() {`, ...body, "      };")
  }
  lines.push("}")
  const importLines = imports.lines()
  const head = usesJust ? [`import static ${delegate}.just;`, "", ...importLines] : importLines
  return javaFile([], pkg, head, lines)
}

/**
 * 試験の骨組み。振る舞いが、まだ書いていないこと（初めの入口のメソッドを直に呼ぶと NotImplementedYet）を確かめる試験を
 * 1 つ置く。振る舞いを書くと落ちるので、そのときに、本物の試験に書き換える（書いたのに、試験が骨組みのまま、を残さない）。
 * 入口がまだ無ければ、流せる所が無いことを、注釈で言う。アクターは null（骨組みは、アクターに触る前に投げる）
 */
function writeTestSkeleton(info: UsecaseInfo, pkgs: Packages): string {
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const name = `${info.behaviorClass}Test`
  const behavior = info.behaviorClass
  const imports = new Imports(pkg, new Set([name, behavior]))
  const test = imports.use("org.junit.jupiter.api.Test")
  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || info.className)}（${info.label}）の振る舞いの試験（手で書く所。骨組みから書き始める）。`,
      "Spring なしで、偽物の口を渡して、入口から流す。",
      "",
      `<p>今は、振る舞いが、まだ書いていない（{@code ${JAVA_NOT_IMPLEMENTED}}）ことだけを確かめる。振る舞いを書くと、この試験は落ちる。`,
      "そのときに、本物の試験に書き換える。"
    ]),
    `class ${name} {`,
    "",
    `  @${test}`,
    "  void まだ書いていない() {"
  ]
  const first = info.entries[0]
  if (first === undefined) {
    lines.push("    // 入口が無い（流せる所が無い）")
  } else {
    const endpoints = imports.use(`${pkg}.${info.delegateClass}.Endpoints`)
    const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
    const rawValues = imports.use(pkgs.rt("RawValues"))
    lines.push(
      ...assignment("    ", "var behavior", `new ${behavior}(new ${behavior}.Deps(), null)`),
      ...assignment(
        "    ",
        "var raw",
        `new ${endpoints}.${readerClass(first.scene)}(${rawValues}.empty())`
      ),
      ...wrapCall(
        "    ",
        "assertThatThrownBy",
        [`() -> behavior.endpoints.${first.scene}(raw)`],
        ""
      ),
      `        .isInstanceOf(${notImplemented}.class);`
    )
  }
  lines.push("  }", "}")
  const importLines = imports.lines()
  const head =
    first === undefined
      ? importLines
      : ["import static org.assertj.core.api.Assertions.assertThatThrownBy;", "", ...importLines]
  return javaFile([], pkg, head, lines)
}

// ---- 入口 ----

/**
 * 骨組みのシーンのメソッドに注釈で書く、進む先（scaffold-java.md の 6.5）。ドメイン、ユースケース、シーンの名前から、
 * 行き先のシーンの名前（線の順）。中立の形は、進む先を持たないので、定義を読んだ所が渡す（nextScenes.ts の
 * scaffoldNextScenes）。権限で断られたときの行き先の注釈も、これのゴールを使う
 */
export type SkeletonNexts = (domain: string, usecase: string, scene: string) => readonly string[]

/**
 * 中立の形から、Java の型と骨組みの中身を作る。書けない所があれば、全部を集めて返す。nexts を渡さなければ、骨組みに、
 * 進む先と、権限で断られたときの行き先の注釈を書かない（道具が持つ層は、nexts で変わらない）。handwritten は、手書きの
 * `<base>.domain.models` のフォルダ（domainMain の下）の interface（読む所が渡す）。道具の作る証拠を extends するものを、
 * その証拠の permits に足す（SPEC 8.7.1 節）
 */
export function writeJava(
  contract: SceneContract,
  target: JavaTarget,
  nexts?: SkeletonNexts,
  handwritten: readonly JavaInterfaceDecl[] = []
): WriteResult {
  const pkgs = packagesOf(target)
  const { layout, contractFile } = target
  const problems = new Problems()
  const builder = new TypeBuilder(contract, problems)
  const files: { base: string; file: GeneratedFile }[] = []
  const add = (base: string, file: FileBody, info: UsecaseInfo | null = null): void => {
    const usecase = info === null ? null : { domain: info.domain, name: info.usecase.name }
    files.push({ base, file: { ...file, usecase } })
  }

  const infos: UsecaseInfo[] = []
  for (const domain of contract.domains) {
    for (const usecase of domain.usecases) {
      if (usecase.frontendOnly) continue
      const label = `${domain.name}.${usecase.name}`
      const className = usecaseClass(usecase)
      const holderClass = `${className}Usecase`
      // どちらの側のシーンかは、定義を読む所が決めて、中立の形に載せてある（ここでは、名前を読まない）
      const backendScenes = new Set(
        sceneCoursesOf(usecase)
          .filter(({ scene }) => scene.side === "backend")
          .map(({ course, scene }) => sceneKey(course, scene.name))
      )
      const entries = usecase.endpoints?.entries ?? []
      for (const entry of entries) {
        if (!backendScenes.has(sceneKey(entry.course, entry.scene))) {
          problems.add(
            `${label}.endpoints.${entry.scene}`,
            "the entry point is not on a backend scene (side is backend)"
          )
        }
      }
      infos.push({
        domain: domain.name,
        usecase,
        className,
        holderClass,
        scenesFqn: `${pkgs.usecases}.${domain.name}.${holderClass}.${className}`,
        authorizerClass: `${className}Authorizer`,
        delegateClass: `${className}Delegate`,
        behaviorClass: `${className}Behavior`,
        backendScenes,
        entries,
        title: titleOf(usecase.description),
        label
      })
    }
  }
  const directiveName = contract.directive?.name
  if (infos.length > 0 && directiveName === undefined) {
    problems.add("directive", "there are use cases that cross languages, but no directive type")
  }
  const directiveSchema = contract.directive?.schema
  const hasResponseWith =
    directiveSchema !== undefined &&
    schemaKind(directiveSchema) === "taggedUnion" &&
    (directiveSchema as TaggedUnionSchema).oneOf.some((branch) => {
      const tag = branch.properties[(directiveSchema as TaggedUnionSchema)["x-discriminator"]]
      const status = branch.properties.statusCode
      return (
        tag !== undefined &&
        "const" in tag &&
        tag.const === "responseWith" &&
        status !== undefined &&
        "type" in status &&
        status.type === "integer" &&
        Object.keys(branch.properties).length === 2
      )
    })

  const kinds = contract.actors.kinds.map((kind) => kind.name)
  const scenesByInfo = new Map(infos.map((info) => [info, sceneDeclsOf(info, builder, contract)]))
  if (directiveName !== undefined) {
    for (const info of infos) {
      const decls = scenesByInfo.get(info) ?? []
      add(layout.domainGenerated, writeUsecase(info, decls, directiveName, problems, pkgs), info)
      add(layout.domainGenerated, writeAuthorizer(info, kinds, pkgs), info)
    }
  }
  let behaviorDelegates: FileBody | null = null
  if (directiveName !== undefined) {
    const rDomains = rDomainsOf(infos, contract.domains)
    checkRNames(rDomains, directiveName, problems)
    add(layout.domainGenerated, writeR(rDomains, directiveName, pkgs, contractFile))
    behaviorDelegates = writeBehaviorDelegates(rDomains, pkgs, contractFile)
  }
  const directive = writeDirective(contract, builder, problems, pkgs)
  if (directive) add(layout.domainGenerated, directive)
  for (const file of writeModels(contract, builder, problems, pkgs, contractFile)) {
    add(layout.domainGenerated, file)
  }
  const evidenceFiles = writeEvidences(contract, builder, problems, pkgs, contractFile, handwritten)
  for (const file of evidenceFiles.interfaces) add(layout.domainGenerated, file)
  for (const file of evidenceFiles.holders) add(layout.domainMain, file)
  add(layout.domainGenerated, writeActors(contract, pkgs, contractFile))
  add(layout.domainGenerated, writeCatalog(contract, pkgs, contractFile))
  if (directiveName !== undefined) {
    for (const info of infos) {
      const decls = scenesByInfo.get(info) ?? []
      add(
        layout.implementationGenerated,
        writeDelegate(info, decls, directiveName, hasResponseWith, contract, problems, pkgs),
        info
      )
      const dir = `${asPath(pkgs.behaviors)}/${info.domain}`
      add(
        layout.implementationMain,
        {
          path: `${dir}/${info.behaviorClass}.java`,
          content: writeBehaviorSkeleton(info, directiveName, pkgs, decls, nexts, kinds),
          kind: "skeleton"
        },
        info
      )
      add(
        layout.implementationTest,
        {
          path: `${dir}/${info.behaviorClass}Test.java`,
          content: writeTestSkeleton(info, pkgs),
          kind: "skeleton"
        },
        info
      )
    }
  }
  // 振る舞いの表（registration-tables.md の 6 節。道具が持つ層）
  if (behaviorDelegates !== null) add(layout.implementationGenerated, behaviorDelegates)

  // 大文字と小文字だけが違うファイルは、macOS では重なる
  const seen = new Map<string, string>()
  for (const { base, file } of files) {
    const path = `${base}/${file.path}`
    const key = path.toLowerCase()
    const earlier = seen.get(key)
    if (earlier !== undefined) {
      problems.add(path, `the file name clashes with ${earlier} (they differ only in case)`)
    }
    seen.set(key, path)
  }
  if (problems.list.length > 0) return { ok: false, problems: problems.list }
  return {
    ok: true,
    files: files.map(({ base, file }) => ({ ...file, path: `${base}/${file.path}` }))
  }
}
