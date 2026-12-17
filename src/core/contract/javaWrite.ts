/**
 * 中立の形（parseContract で読んだもの）から、Java の型と、骨組みを作る（SPEC 8.7 節。docs/specifications/scaffold-java.md の
 * 5 節）。ファイルには書かない（作る中身の一覧を返すだけ。書くのは src/read/contract/files.ts）。
 *
 * - 道具が持つ層（毎回、上書き）: シーンの型、コースの型（`<Usecase>Courses`）、`R`（`Requirements` と `Delegates` を
 *   持つ）、指示、名前つきの型、アクターの種別と権限の表、ユースケースの一覧、`<Usecase>BehaviorBase`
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

// ---- 置き場と、名前 ----

/** Java のフォルダの置き場（設定のファイルのあるフォルダからの道。設定の `code.java`） */
export interface JavaLayout {
  /** domain の生成物（シーンの型、コースの型、`R`、指示、名前つきの型、アクターの種別と権限の表、ユースケースの一覧） */
  readonly domainGenerated: string
  /** application の生成物（`<Usecase>BehaviorBase`） */
  readonly applicationGenerated: string
  /** application の手で書く所（骨組みの `<Usecase>Behavior`） */
  readonly applicationMain: string
  /** application の試験（骨組みの `<Usecase>BehaviorTest`） */
  readonly applicationTest: string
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
    behaviors: `${base}.application.behaviors`,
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
   * どのユースケースのために作ったか（シーンの型、コースの型、振る舞いの枠、骨組み、試験の骨組み）。ユースケースに
   * 属さないもの（R、UsecaseCatalog、FrontendOnlyDelegate、モデル、アクター、指示）は null（scaffold の標準出力の
   * `(shared)`。scaffold-java.md の 4.3）
   */
  readonly usecase: { readonly domain: string; readonly name: string } | null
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
          this.problems.add(where, `名前つきの型 ${name} が、Java に出せない形`)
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
            `名前の無い入れ子の型の名前 ${name} が、囲む型の名前と重なる（Java では、同じ名前にできない）`
          )
        }
        if (nested.some((decl) => decl.name === name)) {
          this.problems.add(where, `名前の無い入れ子の型の名前 ${name} が、ほかの項目の型と重なる`)
        }
        const path = [...owner, name]
        nested.push(this.decl(name, schema, path, [...enclosing, name], where))
        return { type: { kind: "local", path }, nullable: false }
      }
      default:
        this.problems.add(where, `項目の型に使えない形（${schemaKind(schema)}）`)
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
            this.problems.add(where, `判別の値 ${tag} が、囲む型の名前と重なる`)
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
        this.problems.add(where, `Java の型にできない形（${schemaKind(schema)}）`)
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
const entryMethod = (scene: string): string => `入口_${scene}`
/** 入口の値の読み手（`<Usecase>BehaviorBase` の中の、入れ子のクラス） */
const readerClass = (scene: string): string => `入口の値_${scene}`

/** ユースケースの、Java の名前と場所 */
interface UsecaseInfo {
  readonly domain: string
  readonly usecase: CrossingUsecase
  readonly className: string
  /** シーンの型の完全な名前 */
  readonly scenesFqn: string
  /** コースの型の名前（`<Usecase>Courses`） */
  readonly coursesClass: string
  /** バックエンドのシーン（basics と alternatives の、`side` が `backend` のシーン）の名前 */
  readonly backendScenes: ReadonlySet<string>
  /** 入口（入口がまだ無ければ、空） */
  readonly entries: readonly EndpointEntry[]
  /** 説明の 1 行目（無ければ、空） */
  readonly title: string
  readonly label: string
}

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

/** ユースケースのシーンの record を作る（シーンの型と、コースの型が使う） */
function sceneDeclsOf(
  info: UsecaseInfo,
  builder: TypeBuilder,
  contract: SceneContract
): SceneDecl[] {
  const { usecase, className } = info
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
        [className, scene.name],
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

function writeUsecase(info: UsecaseInfo, scenes: readonly SceneDecl[], pkgs: Packages): FileBody {
  const { usecase, className } = info
  const pkg = `${pkgs.usecases}.${info.domain}`
  const courses = coursesWithScenes(usecase)
  const declared = declaredNames(scenes.map((s) => s.decl))
  for (const name of [className, ...courses.map((c) => COURSE_INTERFACE[c])]) {
    declared.add(name)
  }
  const imports = new Imports(pkg, declared)
  const scene = imports.use(pkgs.rt("Scene"))
  const body: string[] = []
  body.push(...javadoc("", docText(usecase.description ?? info.label).split("\n")))
  body.push(`public sealed interface ${className} extends ${scene} {`)
  for (const course of courses) {
    body.push(
      "",
      `  /** ${course} のシーン */`,
      `  sealed interface ${COURSE_INTERFACE[course]} extends ${className}, ${scene}.${COURSE_MARK[course]} {}`
    )
  }
  for (const { decl } of scenes) {
    body.push("", ...renderDecl(decl, "  ", true, imports, pkgs))
  }
  body.push("}")
  return {
    path: `${asPath(pkg)}/${className}.java`,
    content: javaFile(generatedHead(usecase.definedAt.file), pkg, imports.lines(), body),
    kind: "type"
  }
}

/**
 * コースの型（`<Usecase>Courses`。道具が持つ層）。`R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)` の、コースから先。
 * シーンのあるコースだけを置き、全部のシーン（フロントのシーンも、goals も）に、流せる `Usecase` を作るメソッドを置く
 */
function writeCourses(
  info: UsecaseInfo,
  scenes: readonly SceneDecl[],
  directiveName: string,
  pkgs: Packages
): FileBody {
  const { usecase, className } = info
  const pkg = `${pkgs.usecases}.${info.domain}`
  const name = info.coursesClass
  const courses = coursesWithScenes(usecase)
  const imports = new Imports(
    pkg,
    new Set([name, ...courses.map((c) => COURSE_INTERFACE[c])]),
    `${pkg}.${name}`
  )
  const scenesType = imports.use(info.scenesFqn)
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const robustive = imports.use(pkgs.rt("Robustive"))
  const usecaseType = imports.use(pkgs.rt("Usecase"))
  const objects = imports.use("java.util.Objects")
  const factoryType = `${robustive}.UsecaseFactory<${scenesType}, ${directive}>`
  const returns = `${usecaseType}<${scenesType}, ${directive}>`
  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || className)}（${info.label}）のコース。`,
      `{@code R.${info.domain}.${usecase.name}.<コース>.<シーン>(値)} で、流せる {@code Usecase} を作る。`
    ]),
    `public final class ${name} {`,
    "",
    `  private final ${factoryType} usecaseFactory;`
  ]
  for (const course of courses) {
    lines.push("", `  /** ${course} のシーン */`)
    lines.push(
      `  public final ${COURSE_INTERFACE[course]} ${course} = new ${COURSE_INTERFACE[course]}();`
    )
  }
  lines.push(
    "",
    ...wrapCall("  ", `public ${name}`, [`${factoryType} usecaseFactory`], " {"),
    `    this.usecaseFactory = ${objects}.requireNonNull(usecaseFactory, "usecaseFactory");`,
    "  }"
  )
  for (const course of courses) {
    lines.push(
      "",
      `  /** ${course} のシーン */`,
      `  public final class ${COURSE_INTERFACE[course]} {`,
      "",
      `    private ${COURSE_INTERFACE[course]}() {}`
    )
    for (const { decl } of scenes.filter((s) => s.course === course)) {
      const params = decl.fields.map(
        (field) =>
          `${renderType(field.type, field.nullable, imports, pkgs, `${scenesType}.`)} ${field.name}`
      )
      // 項目の名前が、フィールドの名前と重なれば、外のクラスのフィールドと書く
      const factory = decl.fields.some((field) => field.name === "usecaseFactory")
        ? `${name}.this.usecaseFactory`
        : "usecaseFactory"
      lines.push(
        "",
        ...methodHeader("    ", `public ${returns} ${decl.name}`, params.join(", "), ""),
        ...wrapCall(
          "      ",
          `return ${factory}.startingWith`,
          [`new ${scenesType}.${decl.name}(${decl.fields.map((f) => f.name).join(", ")})`],
          ";"
        ),
        "    }"
      )
    }
    lines.push("  }")
  }
  lines.push("}")
  return {
    path: `${asPath(pkg)}/${name}.java`,
    content: javaFile(generatedHead(usecase.definedAt.file), pkg, imports.lines(), lines),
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
    problems.add(`指示 ${directive.name}`, "判別つきの共用体か、物でない（Java の型にできない）")
    return undefined
  }
  const built = builder.decl(
    directive.name,
    directive.description !== undefined
      ? { ...directive.schema, description: directive.description }
      : directive.schema,
    [directive.name],
    [directive.name],
    `指示 ${directive.name}`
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
    const where = `$defs.${name}`
    const shape = defShape(schema)
    let decl: Decl
    if (shape === undefined) {
      problems.add(
        where,
        `名前つきの型の形（${schemaKind(schema)}）を、Java に出せない（出せるのは、物、文字の共用体、判別つきの共用体、文字・数・真偽への別名）`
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

function writeActors(contract: SceneContract, pkgs: Packages): FileBody[] {
  const actors = contract.actors
  if (actors === null) return []
  const source = generatedHead(actors.definedAt.file)
  const kindLines = javadoc("", [
    "アクターの種別（TypeScript の {@code ActorKind}）。定数の名前は、定義の文字のまま。手書きのアクター（{@code Actor}）が、",
    "どれか 1 つを持つ"
  ])
  const kindBody = [...kindLines, "public enum ActorKind {"]
  actors.kinds.forEach((kind, i) => {
    if (kind.description !== undefined) {
      kindBody.push(...javadoc("  ", docText(kind.description).split("\n")))
    }
    kindBody.push(`  ${kind.name}${i === actors.kinds.length - 1 ? "" : ","}`)
  })
  kindBody.push("}")

  const imports = new Imports(pkgs.actors, new Set(["UsecaseAuthorization", "ActorKind", "Key"]))
  const map = imports.use("java.util.Map")
  const set = imports.use("java.util.Set")
  const objects = imports.use("java.util.Objects")
  const rows = actors.authorization.usecases.map((row, i) => {
    const allowed = actors.kinds
      .filter((kind) => row.allowed[kind.name])
      .map((kind) => `ActorKind.${kind.name}`)
    const tail = i === actors.authorization.usecases.length - 1 ? ");" : ","
    return wrapCall(
      "          ",
      `${map}.entry`,
      [
        `new Key(${javaString(row.domain)}, ${javaString(row.usecase)})`,
        `${set}.of(${allowed.join(", ")})`
      ],
      tail
    )
  })
  const tableBody = [
    ...javadoc("", [
      "ユースケースごとに、どのアクターの種別が始められるか（TypeScript の {@code USECASE_AUTHORIZATION}）。ここで決めるのは、",
      "ユースケース × 種別の粒度まで。引数に対する権限は、入口と、振る舞いが確かめる"
    ]),
    "public final class UsecaseAuthorization {",
    "",
    "  /** ドメインと、ユースケースの名前の組（表の鍵） */",
    "  private record Key(String domain, String usecase) {}",
    "",
    "  /** ユースケース → 始められる種別 */",
    // 行が 0 なら、閉じた形（`Map.ofEntries();`）にする（`Map.ofEntries(` のまま閉じずに終わらない）
    ...(rows.length === 0
      ? assignment(
          "  ",
          `private static final ${map}<Key, ${set}<ActorKind>> TABLE`,
          `${map}.ofEntries()`
        )
      : [
          `  private static final ${map}<Key, ${set}<ActorKind>> TABLE =`,
          `      ${map}.ofEntries(`,
          ...rows.flat()
        ]),
    "",
    "  private UsecaseAuthorization() {}",
    "",
    "  /**",
    "   * 種別 {@code kind} が、ドメイン {@code domain} のユースケース {@code usecase} を始められるか（外から来た名前でよい）。表に",
    "   * 無いユースケースは、始められない",
    "   */",
    "  public static boolean isAllowed(ActorKind kind, String domain, String usecase) {",
    `    ${objects}.requireNonNull(kind, "kind");`,
    `    ${objects}.requireNonNull(domain, "domain");`,
    `    ${objects}.requireNonNull(usecase, "usecase");`,
    `    return TABLE.getOrDefault(new Key(domain, usecase), ${set}.of()).contains(kind);`,
    "  }",
    "}"
  ]
  return [
    {
      path: `${asPath(pkgs.actors)}/ActorKind.java`,
      content: javaFile(source, pkgs.actors, [], kindBody),
      kind: "type"
    },
    {
      path: `${asPath(pkgs.actors)}/UsecaseAuthorization.java`,
      content: javaFile(
        generatedHead(actors.authorization.definedAt.file),
        pkgs.actors,
        imports.lines(),
        tableBody
      ),
      kind: "type"
    }
  ]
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
    problems.add(where, "入口の値が、物でない（読み手を作れない）")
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
      problems.add(`${where}.${field.name}`, `${problem}（入口の値の読み手のメソッドにできない）`)
      continue
    }
    for (const method of readerMethods(field.name)) {
      const earlier = seen.get(method)
      if (earlier !== undefined) {
        problems.add(
          `${where}.${field.name}`,
          `入口の値の読み手のメソッド ${method} が、項目 ${earlier} のメソッドと重なる`
        )
      }
      seen.set(method, field.name)
    }
  }
  return fields
}

/** 入口の値の読み手（入れ子のクラス）の行 */
function renderReader(
  entry: EndpointEntry,
  typeName: string,
  fields: readonly ReaderField[],
  imports: Imports,
  pkgs: Packages
): string[] {
  const cls = readerClass(entry.scene)
  const rawValues = imports.use(pkgs.rt("RawValues"))
  const objects = imports.use("java.util.Objects")
  const lines: string[] = [
    "",
    ...javadoc("  ", [
      `入口 ${entry.course}.${entry.scene} の値の読み手（入口の型 {@code ${typeName}} の項目ごとのメソッド）。`,
      "どれも、まだ確かめていない値を返す: 文字、数、真偽の項目は、型が合わなければ空。そのほかの型の項目は、生の値のまま。",
      "形の確かめは、手書きの入口が行う。"
    ]),
    `  public static final class ${cls} {`,
    "",
    `    private final ${rawValues} raw;`,
    "",
    // プロダクトのアクターの型があれば、試験の骨組みが、入口のメソッドを直に呼ぶので、同じパッケージから作れるようにする
    ...(pkgs.productActor === undefined
      ? [`    private ${cls}(${rawValues} raw) {`]
      : [
          "    /** 同じパッケージ（試験）から、入口のメソッドを直に呼ぶときに作る */",
          `    ${cls}(${rawValues} raw) {`
        ]),
    `      this.raw = ${objects}.requireNonNull(raw, "raw");`,
    "    }"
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
      `    /** ${field.name}: ${doc} */`,
      `    public ${returns} ${value}() {`,
      `      return ${call};`,
      "    }",
      "",
      `    /** ${field.name} があるか（値が null でも、ある） */`,
      `    public boolean ${has}() {`,
      `      return raw.has(${key});`,
      "    }",
      "",
      `    /** ${field.name} があって、値が null か */`,
      `    public boolean ${isNull}() {`,
      `      return raw.isNull(${key});`,
      "    }"
    )
  }
  lines.push("  }")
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
  (["basics", "alternatives"] as const).flatMap((course) =>
    usecase.courses[course].map((scene) => ({ course, scene }))
  )

/** `<Usecase>BehaviorBase`（振る舞いの抽象クラス。実行の仕組みの `ScenarioDelegate` を実装する） */
function writeBehaviorBase(
  info: UsecaseInfo,
  directiveName: string,
  hasResponseWith: boolean,
  contract: SceneContract,
  problems: Problems,
  pkgs: Packages
): FileBody {
  const { usecase, className } = info
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const baseName = `${className}BehaviorBase`
  const imports = new Imports(
    pkg,
    new Set([baseName, ...info.entries.map((entry) => readerClass(entry.scene))])
  )
  // プロダクトのアクターの型（設定の actorType）を先に読み込む（終わりの名前が Actor なら、実行の仕組みのほうを、完全な名前で書く）
  const product = pkgs.productActor === undefined ? undefined : imports.use(pkgs.productActor)
  const actor = imports.use(pkgs.rt("Actor"))
  /** 手書きのメソッドが受けるアクターの型 */
  const handActor = product ?? actor
  /** 手書きのメソッドへ渡すアクター（プロダクトの型があれば、狭める） */
  const passActor = product === undefined ? "actor" : "productActor(actor)"
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const scenes = imports.use(info.scenesFqn)
  const context = imports.use(pkgs.rt("Context"))
  const rawValues = imports.use(pkgs.rt("RawValues"))
  const scenario = imports.use(pkgs.rt("Scenario"))
  const delegate = imports.use(pkgs.rt("ScenarioDelegate"))
  const sceneNotFound = imports.use(pkgs.rt("SceneNotFound"))
  const shouldNotRunHere = imports.use(pkgs.rt("ShouldNotRunHere"))
  const usecaseType = imports.use(pkgs.rt("Usecase"))
  const ctx = `${context}<${scenes}, ${directive}>`
  const scenarioType = `${scenario}<${scenes}, ${directive}>`
  const endpoints = usecase.endpoints
  const pathOf = (variable: string): string =>
    `${usecaseType}.pathOf(scenario.domain(), scenario.usecase(), ${variable})`

  const lines: string[] = []
  lines.push(
    ...javadoc("", [
      `${docText(info.title || className)}（${info.label}）の、バックエンドの振る舞いの枠。`,
      `手書きの {@code ${className}Behavior} が継いで、abstract のメソッドを書く。`,
      product === undefined
        ? "アクターは、{@link #next} と {@link #entry} の引数で受けて、シーンごとのメソッドに渡す。"
        : `アクターは、{@link #next} と {@link #entry} の引数で受け、{@code ${product}} に狭めて、シーンごとのメソッドに渡す。`,
      info.entries.length > 0 && endpoints !== null
        ? `入口は、入口の型（{@code ${endpoints.typeName}}）にあるシーン。`
        : "入口は、まだ無い（behavior に入口の型を書いてから、robustive scaffold を流し直す）。"
    ]),
    ...classHeader(
      `public abstract class ${baseName}`,
      `implements ${delegate}<${scenes}, ${directive}>`
    )
  )
  for (const entry of info.entries) {
    const fields = readerFields(
      entry.request,
      contract,
      problems,
      `${info.label}.endpoints.${entry.scene}`
    )
    lines.push(...renderReader(entry, endpoints?.typeName ?? "", fields, imports, pkgs))
  }
  for (const entry of info.entries) {
    lines.push(
      "",
      `  /** 入口: ${entry.course}.${entry.scene}。本文は、まだ確かめていない値（読み手で、項目ごとに読む） */`,
      ...methodHeader(
        "  ",
        `protected abstract ${ctx} ${entryMethod(entry.scene)}`,
        `${readerClass(entry.scene)} raw, ${handActor} actor`,
        "throws Exception",
        ";"
      )
    )
  }
  const sceneCourses = sceneCoursesOf(usecase)
  for (const { course, scene } of sceneCourses) {
    if (!info.backendScenes.has(scene.name)) continue
    lines.push(
      "",
      `  /** ${course}: ${scene.name} */`,
      ...methodHeader(
        "  ",
        `protected abstract ${ctx} ${scene.name}`,
        `${scenes}.${scene.name} scene, ${handActor} actor`,
        "throws Exception",
        ";"
      )
    )
  }
  lines.push(
    "",
    "  /** アクターが、このユースケースを始めてよいか（アクターの {@code isAuthorizedTo} に問う） */",
    "  @Override",
    ...methodHeader(
      "  ",
      "public final boolean authorize",
      `${actor} actor, String domain, String usecase`,
      ""
    ),
    "    return actor.isAuthorizedTo(domain, usecase);",
    "  }",
    "",
    "  /** バックエンドのシーンは、手書きのメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */",
    "  @Override",
    ...methodHeader(
      "  ",
      `public final ${ctx} next`,
      `${ctx} to, ${actor} actor, ${scenarioType} scenario`,
      "throws Exception"
    ),
    "    return switch (to.scene()) {"
  )
  for (const { scene } of sceneCourses) {
    if (info.backendScenes.has(scene.name)) {
      const label = `      case ${scenes}.${scene.name} s ->`
      const call = `${scene.name}(s, ${passActor});`
      if (`${label} ${call}`.length <= MAX_WIDTH) lines.push(`${label} ${call}`)
      else lines.push(label, `          ${call}`)
    } else {
      lines.push(
        `      case ${scenes}.${scene.name} s ->`,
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
  const notFound = `throw new ${sceneNotFound}(${usecaseType}.entryPathOf(scenario.domain(), scenario.usecase(), course, sceneName));`
  const notFoundLines = (indent: string): string[] => {
    const one = `${indent}${notFound}`
    if (one.length <= MAX_WIDTH) return [one]
    return [
      `${indent}throw new ${sceneNotFound}(`,
      `${indent}    ${usecaseType}.entryPathOf(scenario.domain(), scenario.usecase(), course, sceneName));`
    ]
  }
  lines.push(
    "    };",
    "  }",
    "",
    "  /**",
    "   * 入口: 道のコースと、シーンの名前の、両方で引く。定義のコースと合わない組（goals、知らないコース、入口の無い",
    "   * 名前）は、無いシーン。TypeScript の {@code backendScenarioDelegate} は、名前だけで引く（わざと違える）",
    "   */",
    "  @Override",
    ...methodHeader(
      "  ",
      `public final ${ctx} entry`,
      `String course, String sceneName, ${rawValues} raw, ${actor} actor, ${scenarioType} scenario`,
      "throws Exception",
      " {"
    )
  )
  if (info.entries.length === 0) {
    // 入口がまだ無い: どの組も、無いシーン（switch 式は、値を返す枝が 1 つも無いと、コンパイルできない）
    lines.push(...notFoundLines("    "))
  } else {
    lines.push(`    return switch (course + "/" + sceneName) {`)
    for (const entry of info.entries) {
      const label = `      case ${javaString(`${entry.course}/${entry.scene}`)} ->`
      const call = `${entryMethod(entry.scene)}(new ${readerClass(entry.scene)}(raw), ${passActor});`
      const one = `${label} ${call}`
      if (one.length <= MAX_WIDTH) lines.push(one)
      else lines.push(label, `          ${call}`)
    }
    lines.push("      default ->", ...notFoundLines("          "), "    };")
  }
  lines.push(
    "  }",
    "",
    "  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */",
    `  protected static ${ctx} just(${scenes} scene) {`,
    `    return ${context}.just(scene);`,
    "  }",
    "",
    "  /** 指示を添える（シナリオは、ここで止まる） */",
    ...wrapCall(
      "  ",
      `protected static ${ctx} withDirective`,
      [`${scenes} scene`, `${directive} directive`],
      " {"
    ),
    `    return ${context}.withDirective(scene, directive);`,
    "  }"
  )
  if (product !== undefined) {
    lines.push(
      "",
      "  /** 実行の仕組みのアクターを、このプロダクトのアクターに狭める（違う型なら、IllegalStateException） */",
      `  private static ${product} productActor(${actor} actor) {`,
      `    if (actor instanceof ${product} self) {`,
      "      return self;",
      "    }",
      ...wrapCall(
        "    ",
        "throw new IllegalStateException",
        [`"このプロダクトのアクターでない: " + actor.getClass().getName()`],
        ";"
      ),
      "  }"
    )
  }
  if (hasResponseWith && usecase.courses.goals.length > 0) {
    lines.push(
      "",
      `  /** ゴールに、応答の状態の番号を添える（{@code ${directiveName}.responseWith}） */`,
      ...wrapCall(
        "  ",
        `protected static ${ctx} withStatus`,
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
    path: `${asPath(pkg)}/${baseName}.java`,
    content: javaFile(generatedHead(...sources), pkg, imports.lines(), lines),
    kind: "type"
  }
}

/** R に載せる、1 つのユースケース（言語をまたぐものと、フロントの中だけのもの） */
type RUsecase =
  | { readonly kind: "crossing"; readonly name: string; readonly info: UsecaseInfo }
  | { readonly kind: "frontendOnly"; readonly name: string; readonly label: string }

/** R の中の、1 つのドメイン（ユースケースが 1 つでもあるものだけ。定義の順） */
interface RDomain {
  readonly name: string
  /** ドメインのクラスの名前（`R.Lending`、`R.Requirements.Lending`、`R.Delegates.Lending`） */
  readonly className: string
  /** 言語をまたぐユースケース（コースの型、`R.Requirements`、`R.Delegates` に載る） */
  readonly usecases: readonly UsecaseInfo[]
  /** 全部のユースケース（フロントの中だけのものも。定義の順） */
  readonly all: readonly RUsecase[]
}

/** R のドメインの並び */
function rDomainsOf(infos: readonly UsecaseInfo[], domains: readonly DomainEntry[]): RDomain[] {
  return domains.flatMap((domain) => {
    const usecases = infos.filter((info) => info.domain === domain.name)
    const all = domain.usecases.flatMap((usecase): RUsecase[] => {
      if (usecase.frontendOnly) {
        return [
          { kind: "frontendOnly", name: usecase.name, label: `${domain.name}.${usecase.name}` }
        ]
      }
      const info = usecases.find((candidate) => candidate.usecase.name === usecase.name)
      return info === undefined ? [] : [{ kind: "crossing", name: usecase.name, info }]
    })
    return all.length === 0
      ? []
      : [{ name: domain.name, className: capitalize(domain.name), usecases, all }]
  })
}

/** フロントの中だけのユースケースがあるか（`FrontendOnlyDelegate` を作るか） */
const hasFrontendOnly = (rDomains: readonly RDomain[]): boolean =>
  rDomains.some((d) => d.all.some((u) => u.kind === "frontendOnly"))

/** フロントの中だけのユースケースに渡す委譲（道具が持つ層。`R` と同じパッケージ） */
const FRONTEND_ONLY_DELEGATE = "FrontendOnlyDelegate"

/** R の中の、宣言する型の名前（ドメインのクラスの名前と、重なってはいけない） */
const R_NAMES: readonly string[] = ["R", "Requirements", "Delegates"]

/** R が読み込む、実行の仕組みの型（`UsecaseFactory` は、`Robustive` から継ぐ入れ子の型）と、Java の型の名前 */
const R_RUNTIME = [
  "Robustive",
  "Scenario",
  "ScenarioFactory",
  "ScenarioDelegate",
  "Scene",
  "RawValues",
  "Usecase",
  "UsecaseFactory"
]
const R_JAVA = [
  "java.util.Objects",
  "java.util.Optional",
  "java.util.function.Supplier",
  "java.util.function.UnaryOperator"
]

/**
 * R の中で、ドメインのクラスの名前が、ほかの名前と重ならないか（重なると、Java に書けない。書けない所として、問題に足す）。
 * ドメインの名前とユースケースの名前が、record の作り方 `plain` と重ならないか（部品の読み手 `plain()` が重なる）
 */
function checkRNames(
  rDomains: readonly RDomain[],
  directiveName: string,
  problems: Problems
): void {
  const taken = new Map<string, string>()
  for (const name of R_NAMES) taken.set(name, `R の中の型 ${name}`)
  for (const name of [...R_RUNTIME, ...R_JAVA.map((fqn) => fqn.slice(fqn.lastIndexOf(".") + 1))]) {
    taken.set(name, `R が読み込む型 ${name}`)
  }
  taken.set(FRONTEND_ONLY_DELEGATE, `R が読み込む型 ${FRONTEND_ONLY_DELEGATE}`)
  for (const name of ["String", "Object"]) {
    taken.set(name, `java.lang の ${name}`)
  }
  taken.set(directiveName, `指示の型 ${directiveName}`)
  for (const domain of rDomains) {
    for (const info of domain.usecases) {
      taken.set(info.className, `シーンの型 ${info.label}`)
      taken.set(info.coursesClass, `コースの型 ${info.coursesClass}`)
    }
  }
  const seen = new Map<string, string>()
  for (const domain of rDomains) {
    const earlier = taken.get(domain.className) ?? seen.get(domain.className)
    if (earlier !== undefined) {
      problems.add(
        domain.name,
        `R の中のドメインのクラスの名前 ${domain.className} が、${earlier} と重なる`
      )
    }
    seen.set(domain.className, `ドメイン ${domain.name} のクラス`)
    if (domain.name === "plain") {
      problems.add(domain.name, "ドメインの名前が、R.Requirements の作り方 plain と重なる")
    }
    for (const info of domain.usecases) {
      if (info.usecase.name === "plain") {
        problems.add(
          info.label,
          `ユースケースの名前が、R.Requirements.${domain.className} の作り方 plain と重なる`
        )
      }
    }
  }
}

/**
 * `R`（道具が持つ層。実行の仕組みの `Robustive` を継ぐ）。ドメインごとのフィールドと、ユースケースごとのコースの型。
 * `R.Requirements`（ユースケースごとの、`Scenario` の作り方）と `R.Delegates`（ユースケースごとの、振る舞いの作り方。
 * `usecaseFrom` に渡す）は、ドメインごとに入れ子にする（SPEC 8.7 節）
 */
function writeR(
  rDomains: readonly RDomain[],
  directiveName: string,
  pkgs: Packages,
  contractFile: string
): FileBody {
  const pkg = pkgs.usecases
  // UsecaseFactory は、Robustive から継ぐ入れ子の型（読み込まずに書く。同じ名前の型は、完全な名前で書く）
  const imports = new Imports(
    pkg,
    new Set([...R_NAMES, "UsecaseFactory", ...rDomains.map((d) => d.className)]),
    `${pkg}.R`
  )
  const robustive = imports.use(pkgs.rt("Robustive"))
  const objects = imports.use("java.util.Objects")
  const directive = imports.use(`${pkg}.${directiveName}`)
  const frontendOnly = hasFrontendOnly(rDomains)
  const frontendDelegate = frontendOnly ? imports.use(`${pkg}.${FRONTEND_ONLY_DELEGATE}`) : ""
  // Requirements と Delegates に載るのは、言語をまたぐユースケースのあるドメインだけ
  const crossing = rDomains.filter((d) => d.usecases.length > 0)
  const all = crossing.flatMap((d) => d.usecases)
  // 読み込む型（使わなければ、読み込まない）
  const rt = (name: string): string => (all.length === 0 ? name : imports.use(pkgs.rt(name)))
  const scenario = all.length === 0 && !frontendOnly ? "Scenario" : imports.use(pkgs.rt("Scenario"))
  const factory = rt("ScenarioFactory")
  const delegate = imports.use(pkgs.rt("ScenarioDelegate"))
  const optional = imports.use("java.util.Optional")
  const usecaseType = imports.use(pkgs.rt("Usecase"))
  const rawValues = imports.use(pkgs.rt("RawValues"))
  const supplier = all.length === 0 ? "" : imports.use("java.util.function.Supplier")
  const unary = crossing.length === 0 ? "" : imports.use("java.util.function.UnaryOperator")
  const sceneType = frontendOnly ? imports.use(pkgs.rt("Scene")) : ""
  const scenesOf = (info: UsecaseInfo): string => imports.use(info.scenesFqn)
  const coursesOf = (info: UsecaseInfo): string =>
    imports.use(`${pkg}.${info.domain}.${info.coursesClass}`)
  const factoryType = (info: UsecaseInfo): string => `${factory}<${scenesOf(info)}, ${directive}>`
  const supplierType = (info: UsecaseInfo): string =>
    `${supplier}<${delegate}<${scenesOf(info)}, ${directive}>>`
  const requireAll = (indent: string, names: readonly string[]): string[] =>
    names.map((name) => `${indent}${objects}.requireNonNull(${name}, ${javaString(name)});`)
  /** 部品を 1 つ差し替えた、新しい record（`new 名前(this.a, 差し替え, this.c)`） */
  const replaced = (
    indent: string,
    type: string,
    names: readonly string[],
    index: number,
    value: string
  ): string[] =>
    wrapCall(
      indent,
      `return new ${type}`,
      names.map((name, i) => (i === index ? value : `this.${name}`)),
      ";"
    )

  const domainNames = crossing.map((d) => d.name)
  const lines: string[] = [
    ...javadoc("", [
      "ユースケースを流す入口（実行の仕組みの {@code Robustive} を継ぐ）。",
      "{@code R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)} で、流せる {@code Usecase} を作る。",
      "名前と生の値からは {@code usecaseFrom}（振る舞いは {@link Delegates} で渡す。返る {@code Usecase} は、指示の型が付いたまま）。",
      ...(frontendOnly
        ? [
            "載せるのは、全部のユースケース（定義の順）。フロントの中だけのユースケースは、{@code usecaseFrom} だけ",
            "（{@code FrontendOnlyDelegate} を渡す。{@link Requirements} と {@link Delegates} に、欄は無い）。"
          ]
        : ["載せるのは、全部のユースケース（定義の順）。"])
    ]),
    `public final class R extends ${robustive} {`
  ]
  for (const domain of rDomains) {
    lines.push(
      "",
      `  /** ドメイン ${domain.name} */`,
      `  public final ${domain.className} ${domain.name};`
    )
  }
  lines.push(
    "",
    "  /** 振る舞いは、流す前に {@code set} で渡す形（どのユースケースも、素の {@code Scenario}） */",
    "  public R() {",
    "    this(Requirements.plain());",
    "  }",
    "",
    "  /** ユースケースごとに、{@code Scenario} の作り方を渡す形 */",
    "  public R(Requirements requirements) {",
    "    super();",
    `    ${objects}.requireNonNull(requirements, "requirements");`,
    ...rDomains.map(
      (d) =>
        `    this.${d.name} = new ${d.className}(${d.usecases.length > 0 ? `requirements.${d.name}()` : ""});`
    ),
    "  }"
  )

  // Requirements
  lines.push(
    "",
    ...javadoc("  ", [
      "ユースケースごとの、{@code Scenario} の作り方（ドメインごとに入れ子）。書かなければ、素の {@code Scenario}",
      "（振る舞いは {@code set} で渡す）"
    ]),
    ...recordHeader(
      "  ",
      "public record Requirements",
      crossing.map((d) => `${d.className} ${d.name}`),
      "",
      "{"
    )
  )
  const body: string[][] = []
  if (crossing.length > 0) {
    body.push(["    public Requirements {", ...requireAll("      ", domainNames), "    }"])
  }
  body.push([
    "    /** どのユースケースも、素の {@code Scenario} */",
    "    public static Requirements plain() {",
    ...wrapCall(
      "      ",
      "return new Requirements",
      crossing.map((d) => `${d.className}.plain()`),
      ";"
    ),
    "    }"
  ])
  crossing.forEach((d, index) => {
    body.push([
      `    /** ドメイン ${d.name} の作り方を変える */`,
      ...wrapCall(
        "    ",
        `public Requirements with${d.className}`,
        [`${unary}<${d.className}> change`],
        " {"
      ),
      ...replaced("      ", "Requirements", domainNames, index, `change.apply(this.${d.name})`),
      "    }"
    ])
  })
  for (const d of crossing) {
    const names = d.usecases.map((info) => info.usecase.name)
    const nested: string[] = [
      ...javadoc("    ", [`ドメイン ${d.name} の、ユースケースごとの {@code Scenario} の作り方`]),
      ...recordHeader(
        "    ",
        `public record ${d.className}`,
        d.usecases.map((info) => `${factoryType(info)} ${info.usecase.name}`),
        "",
        "{"
      ),
      `      public ${d.className} {`,
      ...requireAll("        ", names),
      "      }",
      "",
      "      /** どのユースケースも、素の {@code Scenario} */",
      `      public static ${d.className} plain() {`,
      ...wrapCall(
        "        ",
        `return new ${d.className}`,
        d.usecases.map(() => `${scenario}::new`),
        ";"
      ),
      "      }"
    ]
    d.usecases.forEach((info, index) => {
      nested.push(
        "",
        ...wrapCall(
          "      ",
          `public ${d.className} with${info.className}`,
          [`${factoryType(info)} scenarioFactory`],
          " {"
        ),
        ...replaced("        ", d.className, names, index, "scenarioFactory"),
        "      }"
      )
    })
    nested.push("    }")
    body.push(nested)
  }
  body.forEach((block, i) => {
    lines.push("", ...block)
    if (i === body.length - 1) lines.push("  }")
  })

  // Delegates
  lines.push(
    "",
    ...javadoc("  ", [
      "ユースケースごとの、振る舞いの作り方（ドメインごとに入れ子）。{@code R} の {@code usecaseFrom} に渡す。フィールドごとに",
      "型が決まっているので、取り違えると、コンパイルの誤り。名前が見つかったユースケースの {@code Supplier} だけが、1 回呼ばれる"
    ]),
    ...recordHeader(
      "  ",
      "public record Delegates",
      crossing.map((d) => `${d.className} ${d.name}`),
      "",
      "{"
    )
  )
  if (crossing.length > 0) {
    lines.push("", "    public Delegates {", ...requireAll("      ", domainNames), "    }")
  }
  for (const d of crossing) {
    lines.push(
      "",
      ...javadoc("    ", [`ドメイン ${d.name} の、ユースケースごとの振る舞いの作り方`]),
      ...recordHeader(
        "    ",
        `public record ${d.className}`,
        d.usecases.map((info) => `${supplierType(info)} ${info.usecase.name}`),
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
    )
  }
  lines.push("  }")

  // 型の付いた usecaseFrom（名前で振り分け、そのユースケースの振る舞いを R.Delegates から渡す）
  lines.push(
    "",
    ...javadoc("  ", [
      "名前と生の値から、入口から始める {@code Usecase} を作り、そのユースケースの振る舞いを {@code delegates} から渡す",
      "（指示の型が付いたまま返る）。ドメインかユースケースの名前が null か、登録に無ければ、空",
      "（{@code Supplier} は呼ばない）。見つかれば、そのユースケースの {@code Supplier} だけを、1 回呼ぶ"
    ]),
    ...wrapCall(
      "  ",
      `public ${optional}<${usecaseType}<?, ${directive}>> usecaseFrom`,
      [
        "String domain",
        "String usecase",
        "String course",
        "String sceneName",
        `${rawValues} raw`,
        "Delegates delegates"
      ],
      " {"
    ),
    `    ${objects}.requireNonNull(delegates, "delegates");`,
    "    return switch (domain) {"
  )
  const empty = `case null, default -> ${optional}.empty();`
  for (const d of rDomains) {
    lines.push(`      case ${javaString(d.name)} ->`, "          switch (usecase) {")
    for (const u of d.all) {
      const name = u.name
      const label = `            case ${javaString(name)} ->`
      const factoryField = `this.${d.name}.${name}Factory`
      const made = ".usecaseFrom(course, sceneName, raw)"
      const set =
        u.kind === "crossing"
          ? `.set(delegates.${d.name}().${name}().get())`
          : `.set(new ${frontendDelegate}())`
      const chain = `${factoryField}${made}${set}`
      const one = `${label} ${optional}.of(${chain});`
      const two = `                ${optional}.of(${chain});`
      const three = `                    ${chain});`
      if (one.length <= MAX_WIDTH) lines.push(one)
      else if (two.length <= MAX_WIDTH) lines.push(label, two)
      else if (three.length <= MAX_WIDTH)
        lines.push(label, `                ${optional}.of(`, three)
      else {
        lines.push(
          label,
          `                ${optional}.of(`,
          `                    ${factoryField}`,
          `                        ${made}`,
          `                        ${set});`
        )
      }
    }
    lines.push(`            ${empty}`, "          };")
  }
  lines.push(`      ${empty}`, "    };", "  }")

  // ドメインのクラス
  for (const d of rDomains) {
    lines.push("", `  /** ドメイン ${d.name} */`, `  public final class ${d.className} {`)
    for (const info of d.usecases) {
      lines.push(
        "",
        `    /** ${docText(info.title || info.className)}（${info.label}） */`,
        `    public final ${coursesOf(info)} ${info.usecase.name};`
      )
    }
    for (const u of d.all) {
      lines.push(
        "",
        u.kind === "crossing"
          ? `    /** ${u.info.label} の {@code register} の結果（コースの型と、{@code usecaseFrom} が使う） */`
          : `    /** ${u.label} の {@code register} の結果（フロントの中だけ。{@code usecaseFrom} が使う） */`,
        `    private final UsecaseFactory<${u.kind === "crossing" ? scenesOf(u.info) : sceneType}, ${directive}> ${u.name}Factory;`
      )
    }
    lines.push(
      "",
      d.usecases.length > 0
        ? `    private ${d.className}(Requirements.${d.className} requirements) {`
        : `    private ${d.className}() {`
    )
    for (const u of d.all) {
      const name = u.name
      const factoryLeft = `this.${name}Factory`
      const args = [
        javaString(d.name),
        javaString(name),
        u.kind === "crossing" ? `requirements.${name}()` : `${scenario}::new`
      ]
      const registered = `register(${args.join(", ")})`
      const wrapped = assignment("      ", factoryLeft, registered)
      if (wrapped.every((line) => line.length <= MAX_WIDTH)) lines.push(...wrapped)
      else lines.push(`      ${factoryLeft} =`, ...wrapCall("          ", "register", args, ";"))
      if (u.kind !== "crossing") continue
      const info = u.info
      const made = `new ${coursesOf(info)}(${factoryLeft})`
      const courses = assignment("      ", `this.${name}`, made)
      if (courses.every((line) => line.length <= MAX_WIDTH)) lines.push(...courses)
      else {
        lines.push(
          `      this.${name} =`,
          ...wrapCall("          ", `new ${coursesOf(info)}`, [factoryLeft], ";")
        )
      }
    }
    lines.push("    }", "  }")
  }
  lines.push("}")
  return {
    path: `${asPath(pkg)}/R.java`,
    content: javaFile(generatedHead(contractFile), pkg, imports.lines(), lines),
    kind: "type"
  }
}

/**
 * `FrontendOnlyDelegate`（道具が持つ層。`R` と同じパッケージ）。フロントの中だけのユースケースに、`R` の `usecaseFrom` が
 * 渡す委譲。権限の表だけを確かめる。入口を持たない（実行の仕組みの既定が、無いシーンにする。SPEC 8.7 節）
 */
function writeFrontendOnlyDelegate(
  directiveName: string,
  pkgs: Packages,
  contractFile: string
): FileBody {
  const pkg = pkgs.usecases
  const self = `${pkg}.${FRONTEND_ONLY_DELEGATE}`
  const imports = new Imports(pkg, new Set([FRONTEND_ONLY_DELEGATE]), self)
  const directive = imports.use(`${pkg}.${directiveName}`)
  const actor = imports.use(pkgs.rt("Actor"))
  const context = imports.use(pkgs.rt("Context"))
  const scenario = imports.use(pkgs.rt("Scenario"))
  const delegate = imports.use(pkgs.rt("ScenarioDelegate"))
  const scene = imports.use(pkgs.rt("Scene"))
  const usecase = imports.use(pkgs.rt("Usecase"))
  const ctx = `${context}<${scene}, ${directive}>`
  const lines: string[] = [
    ...javadoc("", [
      "フロントの中だけのユースケース（Java に、シーンの型と振る舞いが無い）の委譲。{@code R} の {@code usecaseFrom} が渡す。",
      "入口を持たないので、どのシーンから始めても、無いシーン（実行の仕組みの {@code ScenarioDelegate#entry} の既定）。",
      "流す前に、アクターの権限の表を確かめる。"
    ]),
    ...classHeader(
      `public final class ${FRONTEND_ONLY_DELEGATE}`,
      `implements ${delegate}<${scene}, ${directive}>`
    ),
    "",
    "  /** 始めてよいか: アクターの権限の表（{@code Actor#isAuthorizedTo}） */",
    "  @Override",
    `  public boolean authorize(${actor} actor, String domain, String usecase) {`,
    "    return actor.isAuthorizedTo(domain, usecase);",
    "  }",
    "",
    "  /** 入口が無いので、ここへは来ない */",
    "  @Override",
    ...wrapCall(
      "  ",
      `public ${ctx} next`,
      [`${ctx} to`, `${actor} actor`, `${scenario}<${scene}, ${directive}> scenario`],
      " {"
    ),
    "    throw new IllegalStateException(",
    `        ${javaString("フロントの中だけのユースケースは、流さない: ")}`,
    `            + ${usecase}.pathOf(scenario.domain(), scenario.usecase(), to.scene()));`,
    "  }",
    "}"
  ]
  return {
    path: `${asPath(pkg)}/${FRONTEND_ONLY_DELEGATE}.java`,
    content: javaFile(generatedHead(contractFile), pkg, imports.lines(), lines),
    kind: "type"
  }
}

/** 入れ子の呼び出し（`new 型(子, …)`）。子は、文字か、入れ子の呼び出し */
interface Call {
  readonly head: string
  readonly items: readonly (string | Call | Lambda)[]
}

/** 引数の無いラムダ（`() -> 呼び出し`） */
interface Lambda {
  readonly lambda: Call
}

const flatCall = (c: string | Call | Lambda): string =>
  typeof c === "string"
    ? c
    : "lambda" in c
      ? `() -> ${flatCall(c.lambda)}`
      : `${c.head}(${c.items.map(flatCall).join(", ")})`

/** 並びの 1 つ（収まらなければ、ラムダは `() ->` のあとで折る。呼び出しは、nestedCall で折る） */
function itemLines(indent: string, item: string | Call | Lambda, tail: string): string[] {
  const one = `${indent}${flatCall(item)}${tail}`
  if (typeof item === "string" || one.length <= MAX_WIDTH) return [one]
  if ("lambda" in item)
    return [`${indent}() ->`, ...nestedCall(`${indent}    `, "", item.lambda, tail)]
  return nestedCall(indent, "", item, tail)
}

/**
 * 入れ子の呼び出しを、google-java-format の形に寄せて折る: 1 行に収まれば 1 行。収まらなければ、`頭(` のあとで折り、
 * 子が全部 1 行に収まれば、字下げを 4 足した 1 行。それでも収まらなければ、子を 1 つずつの行にする（子も、同じ決まりで折る）
 */
function nestedCall(indent: string, lead: string, call: Call, tail: string): string[] {
  const one = `${indent}${lead}${flatCall(call)}${tail}`
  if (one.length <= MAX_WIDTH || call.items.length === 0) return [one]
  const inner = `${indent}    `
  const flat = `${inner}${call.items.map(flatCall).join(", ")})${tail}`
  if (flat.length <= MAX_WIDTH) return [`${indent}${lead}${call.head}(`, flat]
  return [
    `${indent}${lead}${call.head}(`,
    ...call.items.flatMap((item, i) =>
      itemLines(inner, item, i === call.items.length - 1 ? `)${tail}` : ",")
    )
  ]
}

/**
 * `BehaviorDelegates`（道具が持つ層。registration-tables.md の 6 節）。ユースケースごとの依存（`<Usecase>Behavior.Deps`）を
 * 並べた record から、`R.Delegates` を組み立てる。載せるのは、`R.Delegates` に欄のあるユースケース（並びも同じ）。
 * 手で書く振る舞いは、入れ子の型 `Deps` と、`Deps` を 1 つ受ける public のコンストラクタを持つ（決まり）
 */
function writeBehaviorDelegates(
  rDomains: readonly RDomain[],
  pkgs: Packages,
  contractFile: string
): FileBody {
  const pkg = pkgs.behaviors
  const self = "BehaviorDelegates"
  const crossing = rDomains.filter((d) => d.usecases.length > 0)
  const imports = new Imports(
    pkg,
    new Set([self, "Deps", ...crossing.map((d) => d.className)]),
    `${pkg}.${self}`
  )
  const r = imports.use(`${pkgs.usecases}.R`)
  const objects = crossing.length === 0 ? "" : imports.use("java.util.Objects")
  const behaviorOf = (info: UsecaseInfo): string =>
    imports.use(`${pkg}.${info.domain}.${info.className}Behavior`)
  const requireAll = (indent: string, names: readonly string[]): string[] =>
    names.map((name) => `${indent}${objects}.requireNonNull(${name}, ${javaString(name)});`)

  const lines: string[] = [
    ...javadoc("", [
      "ユースケースごとの依存から、振る舞いの表（{@code R.Delegates}）を組み立てる。robustive scaffold が作る（手で直さない）"
    ]),
    `public final class ${self} {`,
    `  private ${self}() {}`,
    "",
    "  /** ユースケースごとの、振る舞いに渡す依存（ドメインごとに入れ子） */"
  ]
  const domainNames = crossing.map((d) => d.name)
  const body: string[][] = []
  if (crossing.length > 0) {
    body.push(["    public Deps {", ...requireAll("      ", domainNames), "    }"])
  }
  for (const d of crossing) {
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
      crossing.map((d) => `${d.className} ${d.name}`),
      "",
      body.length === 0 ? "{}" : "{"
    )
  )
  body.forEach((block, i) => {
    lines.push(...(i === 0 ? block : ["", ...block]))
  })
  if (body.length > 0) lines.push("  }")
  const call: Call = {
    head: `new ${r}.Delegates`,
    items: crossing.map((d) => ({
      head: `new ${r}.Delegates.${d.className}`,
      items: d.usecases.map((info) => ({
        lambda: {
          head: `new ${behaviorOf(info)}`,
          items: [`deps.${d.name}().${info.usecase.name}()`]
        }
      }))
    }))
  }
  lines.push(
    "",
    `  public static ${r}.Delegates of(Deps deps) {`,
    ...nestedCall("    ", "return ", call, ";"),
    "  }",
    "}"
  )
  return {
    path: `${asPath(pkg)}/${self}.java`,
    content: javaFile(generatedHead(contractFile), pkg, imports.lines(), lines),
    kind: "type"
  }
}

// ---- 手で書く層（骨組み） ----

/**
 * 骨組みの、印の行の前に置く、進む先の注釈（scaffold-java.md の 6 節。TypeScript の雛形と同じ決まり）。字下げは、
 * メソッドの本文の分。行き先は、シーンの名前。値を受けるか（record に部品があるか）は、hasFields で引く。進む先が
 * 無ければ、空。注釈は、100 桁を超えても折らない
 */
function nextSceneCommentLines(
  scenes: string,
  nexts: readonly string[],
  hasFields: (scene: string) => boolean
): string[] {
  if (nexts.length === 0) return []
  return [
    `    ${nextSceneHeading(nexts.length)}`,
    ...nexts.map((to) => `    //   return just(new ${scenes}.${to}(${hasFields(to) ? "…" : ""}));`)
  ]
}

function writeBehaviorSkeleton(
  info: UsecaseInfo,
  directiveName: string,
  pkgs: Packages,
  sceneDecls: readonly SceneDecl[],
  nexts: SkeletonNexts | undefined
): string {
  const { usecase, className } = info
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const name = `${className}Behavior`
  const imports = new Imports(pkg, new Set([name, `${className}BehaviorBase`, "Deps"]))
  // 手書きのメソッドが受けるアクター（設定の actorType があれば、プロダクトの型）
  const actor = imports.use(pkgs.productActor ?? pkgs.rt("Actor"))
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const scenes = imports.use(info.scenesFqn)
  const context = imports.use(pkgs.rt("Context"))
  const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
  const ctx = `${context}<${scenes}, ${directive}>`
  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || className)}（${info.label}）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。`,
      "口の束を受けて作る。アクターは、シーンごとのメソッドの引数で受ける。"
    ]),
    ...classHeader(`public final class ${name}`, `extends ${className}BehaviorBase`),
    "",
    "  /** 口の束（振る舞いが使う口を、ここに足す） */",
    "  public record Deps() {}",
    "",
    "  private final Deps deps;",
    "",
    `  public ${name}(Deps deps) {`,
    "    this.deps = deps;",
    "  }"
  ]
  const notImplementedLines = (text: string): string[] =>
    wrapCall("    ", `throw new ${notImplemented}`, [javaString(text)], ";")
  // 行き先のシーンが値を受けるか（record に部品があるか。中立の形に無いシーンは、受けるとして書く）
  const hasFields = (scene: string): boolean => {
    const found = sceneDecls.find((d) => d.decl.name === scene)
    return found === undefined || found.decl.fields.length > 0
  }
  for (const entry of info.entries) {
    lines.push(
      "",
      "  @Override",
      ...methodHeader(
        "  ",
        `protected ${ctx} ${entryMethod(entry.scene)}`,
        `${readerClass(entry.scene)} raw, ${actor} actor`,
        "throws Exception"
      ),
      // 入口は、入口のシーンそのものへ進む
      ...nextSceneCommentLines(scenes, [entry.scene], hasFields),
      ...notImplementedLines(entryMarkText(info.domain, usecase.name, entry.course, entry.scene)),
      "  }"
    )
  }
  for (const course of ["basics", "alternatives"] as const) {
    for (const scene of usecase.courses[course]) {
      if (!info.backendScenes.has(scene.name)) continue
      lines.push(
        "",
        "  @Override",
        ...methodHeader(
          "  ",
          `protected ${ctx} ${scene.name}`,
          `${scenes}.${scene.name} scene, ${actor} actor`,
          "throws Exception"
        ),
        ...nextSceneCommentLines(
          scenes,
          nexts?.(info.domain, usecase.name, scene.name) ?? [],
          hasFields
        ),
        ...notImplementedLines(markText(info.domain, usecase.name, course, scene.name)),
        "  }"
      )
    }
  }
  lines.push("}")
  return javaFile([], pkg, imports.lines(), lines)
}

/**
 * 試験の骨組み。振る舞いが、まだ書いていないこと（入口から流すと NotImplementedYet）を確かめる試験を 1 つ置く。振る舞いを
 * 書くと落ちるので、そのときに、本物の試験に書き換える（書いたのに、試験が骨組みのまま、を残さない）。入口がまだ無ければ、
 * 流せる所が無いことを、注釈で言う。骨組みの入口（`entry`）を、直に呼ぶ（実行の仕組みで流すと、投げずに失敗の結果で返る）
 */
function writeTestSkeleton(info: UsecaseInfo, directiveName: string, pkgs: Packages): string {
  const { className } = info
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const name = `${className}BehaviorTest`
  const imports = new Imports(pkg, new Set([name, `${className}Behavior`]))
  const test = imports.use("org.junit.jupiter.api.Test")
  const behavior = `${className}Behavior`
  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || className)}（${info.label}）の振る舞いの試験（手で書く所。骨組みから書き始める）。`,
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
  } else if (pkgs.productActor !== undefined) {
    // プロダクトのアクターの作り方を、道具は知らない。初めの入口のメソッドを、アクターを null にして直に呼ぶ（骨組みは、
    // アクターに触る前に投げる）
    const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
    const rawValues = imports.use(pkgs.rt("RawValues"))
    lines.push(
      ...assignment("    ", "var behavior", `new ${behavior}(new ${behavior}.Deps())`),
      ...assignment(
        "    ",
        "var raw",
        `new ${behavior}.${readerClass(first.scene)}(${rawValues}.empty())`
      ),
      ...wrapCall(
        "    ",
        "assertThatThrownBy",
        [`() -> behavior.${entryMethod(first.scene)}(raw, null)`],
        ""
      ),
      `        .isInstanceOf(${notImplemented}.class);`
    )
  } else {
    const actor = imports.use(pkgs.rt("Actor"))
    const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
    const rawValues = imports.use(pkgs.rt("RawValues"))
    const scenario = imports.use(pkgs.rt("Scenario"))
    const scenes = imports.use(info.scenesFqn)
    const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
    lines.push(
      ...assignment("    ", "var behavior", `new ${behavior}(new ${behavior}.Deps())`),
      `    var actor = new ${actor}() {};`,
      ...assignment(
        "    ",
        "var scenario",
        `new ${scenario}<${scenes}, ${directive}>(${javaString(info.domain)}, ${javaString(info.usecase.name)}, "test")`
      ),
      ...assignment("    ", "String course", javaString(first.course)),
      ...assignment("    ", "String scene", javaString(first.scene)),
      `    assertThatThrownBy(() -> behavior.entry(course, scene, ${rawValues}.empty(), actor, scenario))`,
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

/** 振る舞いの枠のメソッドと重なる名前（シーンの名前に使えない） */
const BASE_METHODS: readonly string[] = [
  "next",
  "entry",
  "authorize",
  "complete",
  "just",
  "withDirective",
  "withStatus"
]

/**
 * 骨組みのシーンのメソッドに注釈で書く、進む先（scaffold-java.md の 6 節）。ドメイン、ユースケース、シーンの名前から、
 * 行き先のシーンの名前（線の順）。中立の形は、進む先を持たないので、定義を読んだ所が渡す（nextScenes.ts の
 * scaffoldNextScenes）
 */
export type SkeletonNexts = (domain: string, usecase: string, scene: string) => readonly string[]

/**
 * 中立の形から、Java の型と骨組みの中身を作る。書けない所があれば、全部を集めて返す。nexts を渡さなければ、骨組みの
 * シーンのメソッドに、進む先の注釈を書かない（道具が持つ層は、nexts で変わらない）
 */
export function writeJava(
  contract: SceneContract,
  target: JavaTarget,
  nexts?: SkeletonNexts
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

  if (contract.actors === null) problems.add("actors", "アクターの種別と、権限の表が無い")
  const infos: UsecaseInfo[] = []
  for (const domain of contract.domains) {
    for (const usecase of domain.usecases) {
      if (usecase.frontendOnly) continue
      const label = `${domain.name}.${usecase.name}`
      const className = usecaseClass(usecase)
      // どちらの側のシーンかは、定義を読む所が決めて、中立の形に載せてある（ここでは、名前を読まない）
      const backendScenes = new Set(
        sceneCoursesOf(usecase)
          .filter(({ scene }) => scene.side === "backend")
          .map(({ scene }) => scene.name)
      )
      const entries = usecase.endpoints?.entries ?? []
      for (const entry of entries) {
        if (!backendScenes.has(entry.scene)) {
          problems.add(
            `${label}.endpoints.${entry.scene}`,
            "入口が、バックエンドのシーン（side が backend）でない"
          )
        }
      }
      for (const course of COURSES) {
        for (const scene of usecase.courses[course]) {
          if (BASE_METHODS.includes(scene.name)) {
            problems.add(
              `${label}.${course}.${scene.name}`,
              "振る舞いの枠のメソッドと重なるシーンの名前"
            )
          }
        }
      }
      infos.push({
        domain: domain.name,
        usecase,
        className,
        scenesFqn: `${pkgs.usecases}.${domain.name}.${className}`,
        coursesClass: `${className}Courses`,
        backendScenes,
        entries,
        title: titleOf(usecase.description),
        label
      })
    }
  }
  // R は、どのユースケースのシーンの型も読み込む。ドメインをまたいで同じ名前は、重なる
  const byName = new Map<string, string>()
  for (const info of infos) {
    const earlier = byName.get(info.usecase.name)
    if (earlier !== undefined) {
      problems.add(
        info.label,
        `同じ名前のユースケースが ${earlier} にある（R が読み込むシーンの型 ${info.className} が重なる）`
      )
    }
    byName.set(info.usecase.name, info.label)
  }
  const directiveName = contract.directive?.name
  if (infos.length > 0 && directiveName === undefined) {
    problems.add("directive", "言語をまたぐユースケースがあるのに、指示の型が無い")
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

  const scenesByInfo = new Map(infos.map((info) => [info, sceneDeclsOf(info, builder, contract)]))
  for (const info of infos) {
    add(layout.domainGenerated, writeUsecase(info, scenesByInfo.get(info) ?? [], pkgs), info)
    if (directiveName !== undefined) {
      add(
        layout.domainGenerated,
        writeCourses(info, scenesByInfo.get(info) ?? [], directiveName, pkgs),
        info
      )
    }
  }
  let behaviorDelegates: FileBody | null = null
  if (directiveName !== undefined) {
    const rDomains = rDomainsOf(infos, contract.domains)
    checkRNames(rDomains, directiveName, problems)
    add(layout.domainGenerated, writeR(rDomains, directiveName, pkgs, contractFile))
    if (hasFrontendOnly(rDomains)) {
      add(layout.domainGenerated, writeFrontendOnlyDelegate(directiveName, pkgs, contractFile))
    }
    behaviorDelegates = writeBehaviorDelegates(rDomains, pkgs, contractFile)
  }
  const directive = writeDirective(contract, builder, problems, pkgs)
  if (directive) add(layout.domainGenerated, directive)
  for (const file of writeModels(contract, builder, problems, pkgs, contractFile)) {
    add(layout.domainGenerated, file)
  }
  for (const file of writeActors(contract, pkgs)) add(layout.domainGenerated, file)
  add(layout.domainGenerated, writeCatalog(contract, pkgs, contractFile))
  if (directiveName !== undefined) {
    for (const info of infos) {
      add(
        layout.applicationGenerated,
        writeBehaviorBase(info, directiveName, hasResponseWith, contract, problems, pkgs),
        info
      )
      const dir = `${asPath(pkgs.behaviors)}/${info.domain}`
      add(
        layout.applicationMain,
        {
          path: `${dir}/${info.className}Behavior.java`,
          content: writeBehaviorSkeleton(
            info,
            directiveName,
            pkgs,
            scenesByInfo.get(info) ?? [],
            nexts
          ),
          kind: "skeleton"
        },
        info
      )
      add(
        layout.applicationTest,
        {
          path: `${dir}/${info.className}BehaviorTest.java`,
          content: writeTestSkeleton(info, directiveName, pkgs),
          kind: "skeleton"
        },
        info
      )
    }
  }
  // 振る舞いの表（registration-tables.md の 6 節。道具が持つ層）
  if (behaviorDelegates !== null) add(layout.applicationGenerated, behaviorDelegates)

  // 大文字と小文字だけが違うファイルは、macOS では重なる
  const seen = new Map<string, string>()
  for (const { base, file } of files) {
    const path = `${base}/${file.path}`
    const key = path.toLowerCase()
    const earlier = seen.get(key)
    if (earlier !== undefined) {
      problems.add(path, `ファイルの名前が ${earlier} と重なる（大文字と小文字だけの違い）`)
    }
    seen.set(key, path)
  }
  if (problems.list.length > 0) return { ok: false, problems: problems.list }
  return {
    ok: true,
    files: files.map(({ base, file }) => ({ ...file, path: `${base}/${file.path}` }))
  }
}
