/**
 * 中立の形（parseContract で読んだもの）から、Java の型と、骨組みを作る（SPEC 8.7 節。docs/specifications/scaffold-java.md の
 * 5 節）。ファイルには書かない（作る中身の一覧を返すだけ。書くのは src/read/contract/files.ts）。
 *
 * - 道具が持つ層（毎回、上書き）: シーンの型、指示、名前つきの型、アクターの種別と権限の表、ユースケースの一覧、
 *   `<Usecase>BehaviorBase`、`BehaviorRegistry`（入口の登録）、`BehaviorDependencies`（口の束）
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
import { fieldNameProblem } from "./names.js"

// ---- 置き場と、名前 ----

/** Java のフォルダの置き場（設定のファイルのあるフォルダからの道。設定の `code.java`） */
export interface JavaLayout {
  /** domain の生成物（シーンの型、指示、名前つきの型、アクターの種別と権限の表、ユースケースの一覧） */
  readonly domainGenerated: string
  /** application の生成物（`<Usecase>BehaviorBase`、`BehaviorRegistry`、`BehaviorDependencies`） */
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
  /** 実行の仕組みのパッケージ（`robustive` → `robustive.Scene` など） */
  readonly runtimePackage: string
  /** 中立の形の道（生成物の頭の注釈に書く） */
  readonly contractFile: string
}

/** 「まだ書いていない」の印の、例外のクラスの名前（実行の仕組みのパッケージの中） */
export const JAVA_NOT_IMPLEMENTED = "NotImplementedYet"

/** 印の文字（`<ドメイン>.<ユースケース>/<シーン>`。TypeScript の印の `NotImplementedYet: ` の後ろと同じ） */
const markText = (domain: string, usecase: string, scene: string): string =>
  `${domain}.${usecase}/${scene}`

/** パッケージの名前（設定から） */
interface Packages {
  readonly models: string
  readonly usecases: string
  readonly actors: string
  readonly behaviors: string
  /** 手で書くアクターの型（`<base>.domain.actors.Actor`） */
  readonly actor: string
  /** 実行の仕組みの型の完全な名前 */
  readonly rt: (name: string) => string
}

function packagesOf(target: JavaTarget): Packages {
  const base = target.basePackage
  return {
    models: `${base}.domain.models`,
    usecases: `${base}.domain.usecases`,
    actors: `${base}.domain.actors`,
    behaviors: `${base}.application.behaviors`,
    actor: `${base}.domain.actors.Actor`,
    rt: (name) => `${target.runtimePackage}.${name}`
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
}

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

function renderType(type: JType, boxed: boolean, imports: Imports, pkgs: Packages): string {
  switch (type.kind) {
    case "primitive":
      return boxed ? type.boxed : type.name
    case "string":
      return "String"
    case "model":
      return imports.use(`${pkgs.models}.${type.name}`)
    case "local":
      return type.path.join(".")
    case "list":
      return `${imports.use("java.util.List")}<${renderType(type.item, true, imports, pkgs)}>`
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

function writeUsecase(
  info: UsecaseInfo,
  builder: TypeBuilder,
  contract: SceneContract,
  pkgs: Packages
): GeneratedFile {
  const { usecase, className } = info
  const pkg = `${pkgs.usecases}.${info.domain}`
  const courses = COURSES.filter((course) => usecase.courses[course].length > 0)
  const scenes: Decl[] = []
  for (const course of courses) {
    for (const scene of usecase.courses[course]) {
      const where = `${info.label}.${course}.${scene.name}`
      // シーンの引数は、物か、物を指す $ref（定義を読む所が確かめてある）。$ref なら、その物を、部品にほどく
      const params =
        schemaKind(scene.params) === "ref"
          ? contract.$defs[refName(scene.params as RefSchema)]
          : scene.params
      scenes.push(
        builder.record(
          scene.name,
          params as ObjectSchema,
          [scene.name],
          [className, scene.name],
          [COURSE_INTERFACE[course]],
          scene.description,
          where
        )
      )
    }
  }
  const declared = declaredNames(scenes)
  for (const name of [className, "USECASE", ...courses.map((c) => COURSE_INTERFACE[c])]) {
    declared.add(name)
  }
  const imports = new Imports(pkg, declared)
  const scene = imports.use(pkgs.rt("Scene"))
  const usecaseType = imports.use(pkgs.rt("Usecase"))
  const body: string[] = []
  body.push(...javadoc("", docText(usecase.description ?? info.label).split("\n")))
  body.push(`public sealed interface ${className} extends ${scene} {`, "")
  body.push(
    `  /** ユースケースの名前（${info.label}） */`,
    `  ${usecaseType} USECASE = new ${usecaseType}(${javaString(info.domain)}, ${javaString(usecase.name)});`
  )
  for (const course of courses) {
    body.push(
      "",
      `  /** ${course} のシーン */`,
      `  sealed interface ${COURSE_INTERFACE[course]} extends ${className}, ${scene}.${COURSE_MARK[course]} {}`
    )
  }
  for (const decl of scenes) {
    body.push("", ...renderDecl(decl, "  ", true, imports, pkgs))
  }
  body.push("}")
  return {
    path: `${asPath(pkg)}/${className}.java`,
    content: javaFile(generatedHead(usecase.definedAt.file), pkg, imports.lines(), body),
    kind: "type"
  }
}

function writeDirective(
  contract: SceneContract,
  builder: TypeBuilder,
  problems: Problems,
  pkgs: Packages
): GeneratedFile | undefined {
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
): GeneratedFile[] {
  const files: GeneratedFile[] = []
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

function writeActors(contract: SceneContract, pkgs: Packages): GeneratedFile[] {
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

  const imports = new Imports(pkgs.actors, new Set(["UsecaseAuthorization", "ActorKind"]))
  const map = imports.use("java.util.Map")
  const set = imports.use("java.util.Set")
  const objects = imports.use("java.util.Objects")
  const usecaseType = imports.use(pkgs.rt("Usecase"))
  const rows = actors.authorization.usecases.map((row, i) => {
    const allowed = actors.kinds
      .filter((kind) => row.allowed[kind.name])
      .map((kind) => `ActorKind.${kind.name}`)
    const tail = i === actors.authorization.usecases.length - 1 ? ");" : ","
    return wrapCall(
      "          ",
      `${map}.entry`,
      [
        `new ${usecaseType}(${javaString(row.domain)}, ${javaString(row.usecase)})`,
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
    "  /** ユースケース → 始められる種別 */",
    `  private static final ${map}<${usecaseType}, ${set}<ActorKind>> TABLE =`,
    `      ${map}.ofEntries(`,
    ...rows.flat(),
    "",
    "  private UsecaseAuthorization() {}",
    "",
    "  /** 種別 {@code kind} が、ユースケース {@code usecase} を始められるか。表に無いユースケースは、始められない */",
    `  public static boolean isAllowed(ActorKind kind, ${usecaseType} usecase) {`,
    `    ${objects}.requireNonNull(kind, "kind");`,
    `    ${objects}.requireNonNull(usecase, "usecase");`,
    `    return TABLE.getOrDefault(usecase, ${set}.of()).contains(kind);`,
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

function writeCatalog(
  contract: SceneContract,
  pkgs: Packages,
  contractFile: string
): GeneratedFile {
  const imports = new Imports(pkgs.usecases, new Set(["UsecaseCatalog", "Entry", "Item"]))
  const list = imports.use("java.util.List")
  const objects = imports.use("java.util.Objects")
  const optional = imports.use("java.util.Optional")
  const course = imports.use(pkgs.rt("Course"))
  const usecaseType = imports.use(pkgs.rt("Usecase"))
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
          `new ${usecaseType}(${javaString(domain.name)}, ${javaString(usecase.name)})`,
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
    "   * @param usecase ドメインと、名前",
    "   * @param frontendOnly フロントの中だけのユースケースか（Java に、シーンの型と振る舞いが無い）",
    "   * @param entries 入口（定義の順。フロントの中だけなら、空）",
    "   */",
    `  public record Item(${usecaseType} usecase, boolean frontendOnly, ${list}<Entry> entries) {}`,
    "",
    "  /** 全部のユースケース（定義の順） */",
    `  public static final ${list}<Item> ALL =`,
    `      ${list}.of(`,
    ...items,
    "",
    "  private UsecaseCatalog() {}",
    "",
    "  /** ドメインと、ユースケースの名前から引く（外から来た名前でよい）。無ければ空 */",
    `  public static ${optional}<Item> find(String domain, String usecase) {`,
    `    ${objects}.requireNonNull(domain, "domain");`,
    `    ${objects}.requireNonNull(usecase, "usecase");`,
    "    return ALL.stream()",
    "        .filter(item -> item.usecase().domain().equals(domain))",
    "        .filter(item -> item.usecase().name().equals(usecase))",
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
    `    private ${cls}(${rawValues} raw) {`,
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
  if (second.length <= MAX_WIDTH || throwsText === "") return [`${indent}${head}(`, second]
  return [`${indent}${head}(`, `${indent}    ${params})`, `${indent}    ${throwsText}${end}`]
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

/** `<Usecase>BehaviorBase`（振る舞いの抽象クラス） */
function writeBehaviorBase(
  info: UsecaseInfo,
  directiveName: string,
  hasResponseWith: boolean,
  contract: SceneContract,
  problems: Problems,
  pkgs: Packages
): GeneratedFile {
  const { usecase, className } = info
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const baseName = `${className}BehaviorBase`
  const imports = new Imports(
    pkg,
    new Set([baseName, ...info.entries.map((entry) => readerClass(entry.scene))])
  )
  const actor = imports.use(pkgs.actor)
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const scenes = imports.use(info.scenesFqn)
  const choreography = imports.use(pkgs.rt("Choreography"))
  const context = imports.use(pkgs.rt("Context"))
  const rawValues = imports.use(pkgs.rt("RawValues"))
  const sceneNotFound = imports.use(pkgs.rt("SceneNotFound"))
  const shouldNotRunHere = imports.use(pkgs.rt("ShouldNotRunHere"))
  const usecaseType = imports.use(pkgs.rt("Usecase"))
  const objects = imports.use("java.util.Objects")
  const ctx = `${context}<${scenes}, ${directive}>`
  const endpoints = usecase.endpoints

  const lines: string[] = []
  lines.push(
    ...javadoc("", [
      `${docText(info.title || className)}（${info.label}）の、バックエンドの振る舞いの枠。`,
      `手書きの {@code ${className}Behavior} が継いで、abstract のメソッドを書く。` +
        (info.entries.length > 0 && endpoints !== null
          ? `入口は、入口の型（{@code ${endpoints.typeName}}）にあるシーン。`
          : "入口は、まだ無い（behavior に入口の型を書いてから、robustive scaffold を流し直す）。")
    ]),
    ...classHeader(
      `public abstract class ${baseName}`,
      `implements ${choreography}<${scenes}, ${directive}>`
    ),
    "",
    "  /** 流すアクター */",
    `  protected final ${actor} actor;`,
    "",
    `  protected ${baseName}(${actor} actor) {`,
    `    this.actor = ${objects}.requireNonNull(actor, "actor");`,
    "  }"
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
        `${readerClass(entry.scene)} raw`,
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
        `${scenes}.${scene.name} scene`,
        "throws Exception",
        ";"
      )
    )
  }
  lines.push(
    "",
    "  @Override",
    `  public final ${usecaseType} usecase() {`,
    `    return ${scenes}.USECASE;`,
    "  }",
    "",
    "  /** バックエンドのシーンは、手書きのメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */",
    "  @Override",
    `  public final ${ctx} next(${scenes} scene) throws Exception {`,
    "    return switch (scene) {"
  )
  for (const { scene } of sceneCourses) {
    lines.push(
      info.backendScenes.has(scene.name)
        ? `      case ${scenes}.${scene.name} s -> ${scene.name}(s);`
        : `      case ${scenes}.${scene.name} s -> throw new ${shouldNotRunHere}(usecase().pathOf(s));`
    )
  }
  if (usecase.courses.goals.length > 0) {
    lines.push(
      `      case ${scenes}.Goals g ->`,
      `          throw new IllegalStateException("goals は流さない: " + usecase().pathOf(g));`
    )
  }
  const notFound = `throw new ${sceneNotFound}(usecase().entryPathOf(course, sceneName));`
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
      `String course, String sceneName, ${rawValues} raw`,
      "throws Exception",
      " {"
    )
  )
  if (info.entries.length === 0) {
    // 入口がまだ無い: どの組も、無いシーン（switch 式は、値を返す枝が 1 つも無いと、コンパイルできない）
    lines.push(`    ${notFound}`)
  } else {
    lines.push("    return switch (course) {")
    for (const course of ["basics", "alternatives"] as const) {
      const entries = info.entries.filter((entry) => entry.course === course)
      if (entries.length === 0) continue
      lines.push(`      case ${javaString(course)} ->`, "          switch (sceneName) {")
      for (const entry of entries) {
        lines.push(
          `            case ${javaString(entry.scene)} -> ${entryMethod(entry.scene)}(new ${readerClass(entry.scene)}(raw));`
        )
      }
      lines.push(`            default -> ${notFound}`, "          };")
    }
    lines.push(`      default -> ${notFound}`, "    };")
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

/**
 * 入口の登録（`BehaviorRegistry`。道具が持つ層）。口の束（`BehaviorDependencies`）を受けて、ドメインとユースケースの名前から、
 * 振る舞いを作る。中身は、どのユースケースも `new <Usecase>Behavior(actor, deps.<usecase>())`。入口がまだ無いユースケースは、
 * 載せない（SPEC 8.7 節）
 */
function writeRegistry(
  infos: readonly UsecaseInfo[],
  domains: readonly DomainEntry[],
  directiveName: string,
  pkgs: Packages,
  contractFile: string
): GeneratedFile {
  const imports = new Imports(pkgs.behaviors, new Set(["BehaviorRegistry", "BehaviorDependencies"]))
  const actor = imports.use(pkgs.actor)
  const optional = imports.use("java.util.Optional")
  const objects = imports.use("java.util.Objects")
  const choreography = imports.use(pkgs.rt("Choreography"))
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const behaviorName = (info: UsecaseInfo): string =>
    imports.use(`${pkgs.behaviors}.${info.domain}.${info.className}Behavior`)
  const registered = infos.filter((info) => info.entries.length > 0)
  const lines: string[] = [
    ...javadoc("", [
      "入口の登録。ユースケースごとに、口の束（{@code BehaviorDependencies}）の部品を渡して、振る舞いを作る。口は、各",
      "{@code <Usecase>Behavior.Deps} に足し、組み立ての所が {@code BehaviorDependencies} に入れて渡す。"
    ]),
    "public final class BehaviorRegistry {",
    "",
    "  private final BehaviorDependencies deps;",
    "",
    "  /** ユースケースごとの口の束を受ける（組み立ての所が作る） */",
    "  public BehaviorRegistry(BehaviorDependencies deps) {",
    `    this.deps = ${objects}.requireNonNull(deps, "deps");`,
    "  }",
    "",
    "  /**",
    ...(registered.length === infos.length
      ? [
          "   * ドメインと、ユースケースの名前（外から来た名前でよい）から引いて、振る舞いを作る。無い名前と、フロントの中だけのユースケース",
          "   * は、空"
        ]
      : [
          "   * ドメインと、ユースケースの名前（外から来た名前でよい）から引いて、振る舞いを作る。無い名前、フロントの中だけのユースケース、",
          "   * 入口がまだ無いユースケースは、空"
        ]),
    "   */",
    `  public ${optional}<${choreography}<?, ${directive}>> create(`,
    `      String domain, String usecase, ${actor} actor) {`,
    `    ${objects}.requireNonNull(domain, "domain");`,
    `    ${objects}.requireNonNull(usecase, "usecase");`,
    `    ${objects}.requireNonNull(actor, "actor");`,
    "    return switch (domain) {"
  ]
  for (const domain of domains) {
    const inDomain = registered.filter((info) => info.domain === domain.name)
    if (inDomain.length === 0) continue
    lines.push(`      case ${javaString(domain.name)} ->`, "          switch (usecase) {")
    for (const info of inDomain) {
      const label = `case ${javaString(info.usecase.name)} ->`
      const made = `new ${behaviorName(info)}(actor, deps.${info.usecase.name}())`
      const one = `            ${label} ${optional}.of(${made});`
      if (one.length <= MAX_WIDTH) lines.push(one)
      else {
        lines.push(
          `            ${label}`,
          ...wrapCall("                ", `${optional}.of`, [made], ";")
        )
      }
    }
    lines.push(`            default -> ${optional}.empty();`, "          };")
  }
  lines.push(`      default -> ${optional}.empty();`, "    };", "  }", "}")
  return {
    path: `${asPath(pkgs.behaviors)}/BehaviorRegistry.java`,
    content: javaFile(generatedHead(contractFile), pkgs.behaviors, imports.lines(), lines),
    kind: "type"
  }
}

/**
 * 口の束の束（`BehaviorDependencies`。道具が持つ層）。ユースケースごとの、手書きの `<Usecase>Behavior.Deps` を、部品に並べた
 * record（TypeScript の `ChoreographyDependencies` に当たる）。組み立ての所が作り、`BehaviorRegistry` が受ける。ユースケースを
 * 足すと、組み立ての所が、部品を渡していない、というコンパイルの誤りで落ちる
 */
function writeDependencies(
  infos: readonly UsecaseInfo[],
  pkgs: Packages,
  contractFile: string
): GeneratedFile {
  const imports = new Imports(pkgs.behaviors, new Set(["BehaviorDependencies"]))
  const objects = infos.length > 0 ? imports.use("java.util.Objects") : ""
  const params = infos.map(
    (info) =>
      `${imports.use(`${pkgs.behaviors}.${info.domain}.${info.className}Behavior`)}.Deps ${info.usecase.name}`
  )
  const lines: string[] = [
    ...javadoc("", [
      "ユースケースごとの口の束（手書きの {@code <Usecase>Behavior.Deps}）を、1 つにまとめたもの（TypeScript の",
      "{@code ChoreographyDependencies} に当たる）。組み立ての所が作り、生成の {@code BehaviorRegistry} が受ける。",
      "ユースケースを足すと、組み立ての所が、部品を渡していない、というコンパイルの誤りで落ちる。"
    ])
  ]
  if (infos.length === 0) {
    lines.push("public record BehaviorDependencies() {}")
  } else {
    lines.push(...wrapCall("", "public record BehaviorDependencies", params, " {"))
    lines.push("  public BehaviorDependencies {")
    for (const info of infos) {
      lines.push(
        `    ${objects}.requireNonNull(${info.usecase.name}, ${javaString(info.usecase.name)});`
      )
    }
    lines.push("  }", "}")
  }
  return {
    path: `${asPath(pkgs.behaviors)}/BehaviorDependencies.java`,
    content: javaFile(generatedHead(contractFile), pkgs.behaviors, imports.lines(), lines),
    kind: "type"
  }
}

// ---- 手で書く層（骨組み） ----

function writeBehaviorSkeleton(info: UsecaseInfo, directiveName: string, pkgs: Packages): string {
  const { usecase, className } = info
  const pkg = `${pkgs.behaviors}.${info.domain}`
  const name = `${className}Behavior`
  const imports = new Imports(pkg, new Set([name, `${className}BehaviorBase`, "Deps"]))
  const actor = imports.use(pkgs.actor)
  const directive = imports.use(`${pkgs.usecases}.${directiveName}`)
  const scenes = imports.use(info.scenesFqn)
  const context = imports.use(pkgs.rt("Context"))
  const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
  const ctx = `${context}<${scenes}, ${directive}>`
  const lines: string[] = [
    ...javadoc("", [
      `${docText(info.title || className)}（${info.label}）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。`,
      "アクターと、口の束を受けて、1 回の実行ごとに作る。"
    ]),
    ...classHeader(`public final class ${name}`, `extends ${className}BehaviorBase`),
    "",
    "  /** 口の束（振る舞いが使う口を、ここに足す） */",
    "  public record Deps() {}",
    "",
    "  private final Deps deps;",
    "",
    `  public ${name}(${actor} actor, Deps deps) {`,
    "    super(actor);",
    "    this.deps = deps;",
    "  }"
  ]
  const notImplementedLines = (scene: string): string[] =>
    wrapCall(
      "    ",
      `throw new ${notImplemented}`,
      [javaString(markText(info.domain, usecase.name, scene))],
      ";"
    )
  for (const entry of info.entries) {
    lines.push(
      "",
      "  @Override",
      ...methodHeader(
        "  ",
        `protected ${ctx} ${entryMethod(entry.scene)}`,
        `${readerClass(entry.scene)} raw`,
        "throws Exception"
      ),
      ...notImplementedLines(entry.scene),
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
          `${scenes}.${scene.name} scene`,
          "throws Exception"
        ),
        ...notImplementedLines(scene.name),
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
 * 流せる所が無いことを、注釈で言う
 */
function writeTestSkeleton(info: UsecaseInfo, pkgs: Packages): string {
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
  } else {
    const actor = imports.use(pkgs.actor)
    const notImplemented = imports.use(pkgs.rt(JAVA_NOT_IMPLEMENTED))
    const rawValues = imports.use(pkgs.rt("RawValues"))
    lines.push(
      `    var deps = new ${behavior}.Deps();`,
      ...assignment("    ", "var behavior", `new ${behavior}(new ${actor}.Nobody(), deps)`),
      ...assignment("    ", "String course", javaString(first.course)),
      ...assignment("    ", "String scene", javaString(first.scene)),
      `    assertThatThrownBy(() -> behavior.entry(course, scene, ${rawValues}.empty()))`,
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
  "usecase",
  "next",
  "entry",
  "just",
  "withDirective",
  "withStatus"
]

/** 中立の形から、Java の型と骨組みの中身を作る。書けない所があれば、全部を集めて返す */
export function writeJava(contract: SceneContract, target: JavaTarget): WriteResult {
  const pkgs = packagesOf(target)
  const { layout, contractFile } = target
  const problems = new Problems()
  const builder = new TypeBuilder(contract, problems)
  const files: { base: string; file: GeneratedFile }[] = []
  const add = (base: string, file: GeneratedFile): void => {
    files.push({ base, file })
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
        backendScenes,
        entries,
        title: titleOf(usecase.description),
        label
      })
    }
  }
  // 入口の登録の作り手は、ユースケースの名前で引く。ドメインをまたいで同じ名前は、重なる
  const byName = new Map<string, string>()
  for (const info of infos) {
    const earlier = byName.get(info.usecase.name)
    if (earlier !== undefined) {
      problems.add(
        info.label,
        `同じ名前のユースケースが ${earlier} にある（入口の登録の作り手 ${info.usecase.name} が重なる）`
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

  for (const info of infos) {
    add(layout.domainGenerated, writeUsecase(info, builder, contract, pkgs))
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
        writeBehaviorBase(info, directiveName, hasResponseWith, contract, problems, pkgs)
      )
      const dir = `${asPath(pkgs.behaviors)}/${info.domain}`
      add(layout.applicationMain, {
        path: `${dir}/${info.className}Behavior.java`,
        content: writeBehaviorSkeleton(info, directiveName, pkgs),
        kind: "skeleton"
      })
      add(layout.applicationTest, {
        path: `${dir}/${info.className}BehaviorTest.java`,
        content: writeTestSkeleton(info, pkgs),
        kind: "skeleton"
      })
    }
    add(
      layout.applicationGenerated,
      writeRegistry(infos, contract.domains, directiveName, pkgs, contractFile)
    )
    add(layout.applicationGenerated, writeDependencies(infos, pkgs, contractFile))
  }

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
