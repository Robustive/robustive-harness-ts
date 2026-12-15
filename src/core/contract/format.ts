/**
 * 中立の形（既定は `contract/scenes.json`）の型と、検証と、書き出し（SPEC 8.7 節。docs/specifications/scaffold-java.md の
 * 3 節）。定義を読む所（src/read/contract/read.ts）が作り、Java を書く所（javaWrite.ts）が読む。2 つは、この型と、ここの
 * 関数だけでつながる。文の処理だけ（Node にも、コンパイラにも寄らない）。
 *
 * - 外側（ドメイン、ユースケース、コース、シーン、入口、指示）は、自前の JSON
 * - 型の所（シーンの引数、入口の値、指示、名前つきの型）は、JSON Schema 2020-12 の部分集合。使ってよい鍵は SCHEMA_KEYS だけ
 * - 同じ中身は、いつも同じ文字の並びになる（鍵の順は、ここで決める。$defs は、名前の順）
 */

/**
 * 書式の版。形を変えたら、上げる（Java を書く所は、知らない版を読まない）。robustive-java-poc の試作の版 3 から、
 * アクターの種別の `sceneName` を外し、言語をまたぐユースケースの `endpoints` に null（入口がまだ無い）を許した
 */
export const FORMAT_VERSION = 4

export const COURSES = ["basics", "alternatives", "goals"] as const
export type Course = (typeof COURSES)[number]
/** 入口になれるコース */
export type EntryCourse = Exclude<Course, "goals">

/**
 * シーンが、どちらの側で動くか（言語をまたぐユースケースの basics と alternatives のシーンだけが持つ）。
 * 決めるのは、定義を読む所（シーンの名前の主語から。SPEC 8.7 節）。Java を書く所は、これだけを見る
 */
export const SCENE_SIDES = ["frontend", "backend"] as const
export type SceneSide = (typeof SCENE_SIDES)[number]

/** 名前つきの型を指す `$ref` の頭 */
export const DEFS_REF_PREFIX = "#/$defs/"

/**
 * 型の所で使ってよい鍵（JSON Schema 2020-12 の部分集合）と、書き出すときの鍵の順。ここに無い鍵は、検証で止まる。
 *
 * | 鍵 | 使う所 |
 * | --- | --- |
 * | `$ref` | 名前つきの型（`#/$defs/<名前>`） |
 * | `type` | `string`、`integer`、`boolean`、`array`、`object`、`null`（1 つだけ。配列にしない） |
 * | `enum` | 文字の決まった値の共用体（文字だけ） |
 * | `const` | 判別つきの共用体の、枝の判別の項目（文字だけ） |
 * | `items` | 配列の中身 |
 * | `properties`、`required`、`additionalProperties` | 物（`additionalProperties` は、いつも `false`。並びは、定義の順） |
 * | `oneOf`、`x-discriminator` | 判別つきの共用体（枝は、どれも物。判別の項目の名前を `x-discriminator` に持つ） |
 * | `anyOf` | `null` を許す（`[<型>, { "type": "null" }]` の 2 つだけ） |
 * | `description` | 定義の説明（JSDoc） |
 */
export const SCHEMA_KEYS = [
  "$ref",
  "type",
  "enum",
  "const",
  "items",
  "properties",
  "required",
  "additionalProperties",
  "oneOf",
  "x-discriminator",
  "anyOf",
  "description"
] as const

export const SCHEMA_TYPES = ["string", "integer", "boolean", "array", "object", "null"] as const

interface Described {
  readonly description?: string
}

export type RefSchema = Described & { readonly $ref: string }
export type PrimitiveSchema = Described & { readonly type: "string" | "integer" | "boolean" }
export type NullSchema = { readonly type: "null" }
export type ArraySchema = Described & { readonly type: "array"; readonly items: Schema }
export type ObjectSchema = Described & {
  readonly type: "object"
  readonly properties: Readonly<Record<string, Schema>>
  readonly required: readonly string[]
  readonly additionalProperties: false
}
export type EnumSchema = Described & { readonly enum: readonly string[] }
/** 判別の項目だけに使う */
export type ConstSchema = Described & { readonly const: string }
export type TaggedUnionSchema = Described & {
  readonly oneOf: readonly ObjectSchema[]
  readonly "x-discriminator": string
}
export type NullableSchema = Described & { readonly anyOf: readonly [Schema, NullSchema] }

export type Schema =
  | RefSchema
  | PrimitiveSchema
  | NullSchema
  | ArraySchema
  | ObjectSchema
  | EnumSchema
  | ConstSchema
  | TaggedUnionSchema
  | NullableSchema

export type SchemaKind =
  | "ref"
  | "string"
  | "integer"
  | "boolean"
  | "null"
  | "array"
  | "object"
  | "enum"
  | "const"
  | "taggedUnion"
  | "nullable"

/** 型の所の種類（Java を書く所が、場合分けに使う） */
export function schemaKind(schema: Schema): SchemaKind {
  if ("$ref" in schema) return "ref"
  if ("enum" in schema) return "enum"
  if ("const" in schema) return "const"
  if ("oneOf" in schema) return "taggedUnion"
  if ("anyOf" in schema) return "nullable"
  return schema.type
}

/** `$ref` が指す名前（`#/$defs/AccountId` → `AccountId`） */
export function refName(schema: RefSchema): string {
  return schema.$ref.slice(DEFS_REF_PREFIX.length)
}

/** 定義の場所（設定のファイルのあるフォルダからの道。区切りは `/`。行は 1 から） */
export interface Location {
  readonly file: string
  readonly line: number
}

export interface SceneEntry {
  readonly name: string
  /** どちらの側のシーンか。basics と alternatives だけが持つ（goals は持たない） */
  readonly side?: SceneSide
  readonly definedAt: Location
  readonly description?: string
  /** シーンの引数。物か、物を指す `$ref` */
  readonly params: Schema
}

export interface EndpointEntry {
  /** 入口のシーンの名前（同じユースケースの basics か alternatives の、バックエンドのシーン） */
  readonly scene: string
  readonly course: EntryCourse
  readonly definedAt: Location
  /** 画面が送る値（要求の本文。`meta` を除く）。物か、物を指す `$ref` */
  readonly request: Schema
}

export interface EndpointsEntry {
  /** 入口の型の名前（`<Usecase>Endpoints`） */
  readonly typeName: string
  readonly definedAt: Location
  /** 入口（空なら、入口がまだ無い） */
  readonly entries: readonly EndpointEntry[]
}

/** 言語をまたぐユースケース（バックエンドのシーンが 1 つでもある） */
export interface CrossingUsecase {
  readonly name: string
  readonly frontendOnly: false
  readonly definedAt: Location
  readonly description?: string
  readonly courses: Readonly<Record<Course, readonly SceneEntry[]>>
  /** 入口の型。無ければ null（入口がまだ無い。誤りにしない） */
  readonly endpoints: EndpointsEntry | null
}

/** フロントの中だけのユースケース（バックエンドのシーンが無い。Java に出さない。引数の型は、載せない） */
export interface FrontendOnlyUsecase {
  readonly name: string
  readonly frontendOnly: true
  readonly definedAt: Location
  readonly description?: string
  readonly courses: Readonly<Record<Course, readonly { readonly name: string }[]>>
}

export type UsecaseEntry = CrossingUsecase | FrontendOnlyUsecase

export interface DomainEntry {
  readonly name: string
  readonly usecases: readonly UsecaseEntry[]
}

/** シーンの結果に添える指示（`ResponseDirective`） */
export interface DirectiveEntry {
  readonly name: string
  readonly definedAt: Location
  readonly description?: string
  readonly schema: Schema
}

/** アクターの種別（`ActorKind` の値。定義の順） */
export interface ActorKindEntry {
  readonly name: string
  readonly description?: string
}

/** 1 つのユースケースを、どのアクターの種別が始められるか（`USECASE_AUTHORIZATION` の 1 行） */
export interface AuthorizationEntry {
  readonly domain: string
  readonly usecase: string
  /** 種別の名前 → 始められるか。鍵は、種別の一覧と同じ（同じ順） */
  readonly allowed: Readonly<Record<string, boolean>>
}

/** アクターの種別と、権限の表 */
export interface ActorsEntry {
  /** 種別の定義（`ActorKind`）の場所 */
  readonly definedAt: Location
  readonly kinds: readonly ActorKindEntry[]
  readonly authorization: {
    /** 表（`USECASE_AUTHORIZATION`）の場所 */
    readonly definedAt: Location
    /** 全部のユースケース（フロントの中だけのものを含む）。`domains` の順 */
    readonly usecases: readonly AuthorizationEntry[]
  }
}

export interface SceneContract {
  readonly formatVersion: typeof FORMAT_VERSION
  /** 定義（`requirements`）の順 */
  readonly domains: readonly DomainEntry[]
  readonly directive: DirectiveEntry | null
  /** アクターの種別と、権限の表 */
  readonly actors: ActorsEntry | null
  /** 名前つきの型（モデル、素の型への別名、文字の共用体）。言語をまたぐ所から辿れるものだけ */
  readonly $defs: Readonly<Record<string, Schema>>
}

/** 入口がまだ無い（入口の型が無いか、空の）、言語をまたぐユースケース（`<ドメイン>.<ユースケース>`。定義の順） */
export function usecasesWithoutEntries(contract: SceneContract): string[] {
  return contract.domains.flatMap((domain) =>
    domain.usecases
      .filter((u) => !u.frontendOnly && (u.endpoints === null || u.endpoints.entries.length === 0))
      .map((u) => `${domain.name}.${u.name}`)
  )
}

// ---- 書き出し ----

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

function withOptional<T extends object>(base: T, key: string, value: unknown): T {
  return value === undefined ? base : { ...base, [key]: value }
}

function canonicalSchema(schema: Schema): Schema {
  const source = schema as Readonly<Record<string, unknown>>
  const out: Record<string, unknown> = {}
  for (const key of SCHEMA_KEYS) {
    if (!(key in source)) continue
    const value = source[key]
    if (key === "items") out[key] = canonicalSchema(value as Schema)
    else if (key === "properties") {
      out[key] = Object.fromEntries(
        Object.entries(value as Record<string, Schema>).map(([name, s]) => [
          name,
          canonicalSchema(s)
        ])
      )
    } else if (key === "oneOf" || key === "anyOf") {
      out[key] = (value as Schema[]).map(canonicalSchema)
    } else if (Array.isArray(value)) out[key] = [...(value as unknown[])]
    else out[key] = value
  }
  return out as Schema
}

function canonicalLocation(location: Location): Location {
  return { file: location.file, line: location.line }
}

function canonicalUsecase(usecase: UsecaseEntry): UsecaseEntry {
  const head = withOptional(
    {
      name: usecase.name,
      frontendOnly: usecase.frontendOnly,
      definedAt: canonicalLocation(usecase.definedAt)
    },
    "description",
    usecase.description
  )
  if (usecase.frontendOnly) {
    const courses = Object.fromEntries(
      COURSES.map((course) => [course, usecase.courses[course].map(({ name }) => ({ name }))])
    ) as unknown as FrontendOnlyUsecase["courses"]
    return { ...head, frontendOnly: true, courses }
  }
  const courses = Object.fromEntries(
    COURSES.map((course) => [
      course,
      usecase.courses[course].map((scene) => ({
        ...withOptional(
          {
            ...withOptional({ name: scene.name }, "side", scene.side),
            definedAt: canonicalLocation(scene.definedAt)
          },
          "description",
          scene.description
        ),
        params: canonicalSchema(scene.params)
      }))
    ])
  ) as unknown as CrossingUsecase["courses"]
  return {
    ...head,
    frontendOnly: false,
    courses,
    endpoints:
      usecase.endpoints === null
        ? null
        : {
            typeName: usecase.endpoints.typeName,
            definedAt: canonicalLocation(usecase.endpoints.definedAt),
            entries: usecase.endpoints.entries.map((entry) => ({
              scene: entry.scene,
              course: entry.course,
              definedAt: canonicalLocation(entry.definedAt),
              request: canonicalSchema(entry.request)
            }))
          }
  }
}

function canonicalActors(actors: ActorsEntry): ActorsEntry {
  const names = actors.kinds.map((kind) => kind.name)
  return {
    definedAt: canonicalLocation(actors.definedAt),
    kinds: actors.kinds.map((kind) =>
      withOptional({ name: kind.name }, "description", kind.description)
    ),
    authorization: {
      definedAt: canonicalLocation(actors.authorization.definedAt),
      usecases: actors.authorization.usecases.map((entry) => ({
        domain: entry.domain,
        usecase: entry.usecase,
        allowed: Object.fromEntries(names.map((name) => [name, entry.allowed[name] === true]))
      }))
    }
  }
}

/** 中立の形を、決まった形の文字にする（鍵の順を揃え、字下げは 2、終わりに改行を 1 つ） */
export function serializeContract(contract: SceneContract): string {
  const canonical = {
    formatVersion: contract.formatVersion,
    domains: contract.domains.map((domain) => ({
      name: domain.name,
      usecases: domain.usecases.map(canonicalUsecase)
    })),
    directive:
      contract.directive === null
        ? null
        : {
            ...withOptional(
              {
                name: contract.directive.name,
                definedAt: canonicalLocation(contract.directive.definedAt)
              },
              "description",
              contract.directive.description
            ),
            schema: canonicalSchema(contract.directive.schema)
          },
    actors: contract.actors === null ? null : canonicalActors(contract.actors),
    $defs: Object.fromEntries(
      Object.keys(contract.$defs)
        .sort(byCodeUnit)
        .map((name) => [name, canonicalSchema(contract.$defs[name] as Schema)])
    )
  }
  return `${JSON.stringify(canonical, null, 2)}\n`
}

// ---- 検証 ----

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === "string"

function checkKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  required: readonly string[],
  at: string,
  problems: string[]
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) problems.push(`${at}: 知らない鍵 ${JSON.stringify(key)}`)
  }
  for (const key of required) {
    if (!(key in value)) problems.push(`${at}: 鍵 ${JSON.stringify(key)} が無い`)
  }
}

function checkLocation(value: unknown, at: string, problems: string[]): void {
  if (!isRecord(value)) {
    problems.push(`${at}: 場所が物でない`)
    return
  }
  checkKeys(value, ["file", "line"], ["file", "line"], at, problems)
  if (!isString(value.file) || value.file.startsWith("/") || value.file.includes("\\")) {
    problems.push(`${at}.file: 設定のファイルのあるフォルダからの道（区切りは /）でない`)
  }
  if (!Number.isInteger(value.line) || (value.line as number) < 1) {
    problems.push(`${at}.line: 1 以上の整数でない`)
  }
}

function checkDescription(value: Record<string, unknown>, at: string, problems: string[]): void {
  if ("description" in value && !isString(value.description)) {
    problems.push(`${at}.description: 文字でない`)
  }
}

interface SchemaCheck {
  readonly defs: Record<string, unknown>
  readonly problems: string[]
}

function checkSchema(value: unknown, at: string, check: SchemaCheck): void {
  const { problems } = check
  if (!isRecord(value)) {
    problems.push(`${at}: 型の所が物でない`)
    return
  }
  for (const key of Object.keys(value)) {
    if (!(SCHEMA_KEYS as readonly string[]).includes(key)) {
      problems.push(`${at}: 部分集合の外の鍵 ${JSON.stringify(key)}`)
    }
  }
  checkDescription(value, at, problems)
  const shapes = ["$ref", "enum", "const", "oneOf", "anyOf", "type"].filter((key) => key in value)
  if (shapes.length !== 1) {
    problems.push(`${at}: 形を決める鍵（$ref、enum、const、oneOf、anyOf、type）が 1 つでない`)
    return
  }
  const allow = (keys: readonly string[]): void => {
    for (const key of Object.keys(value)) {
      if (key !== "description" && !keys.includes(key)) {
        problems.push(`${at}: この形に使えない鍵 ${JSON.stringify(key)}`)
      }
    }
  }
  switch (shapes[0]) {
    case "$ref": {
      allow(["$ref"])
      const ref = value.$ref
      if (!isString(ref) || !ref.startsWith(DEFS_REF_PREFIX)) {
        problems.push(`${at}.$ref: ${DEFS_REF_PREFIX}<名前> の形でない`)
      } else if (!(ref.slice(DEFS_REF_PREFIX.length) in check.defs)) {
        problems.push(`${at}.$ref: 指す先 ${ref} が $defs に無い`)
      }
      return
    }
    case "enum": {
      allow(["enum"])
      const values = value.enum
      if (!Array.isArray(values) || values.length === 0 || !values.every(isString)) {
        problems.push(`${at}.enum: 空でない、文字の並びでない`)
      } else if (new Set(values).size !== values.length) {
        problems.push(`${at}.enum: 同じ値が 2 つある`)
      }
      return
    }
    case "const":
      allow(["const"])
      if (!isString(value.const)) problems.push(`${at}.const: 文字でない`)
      return
    case "oneOf":
      checkTaggedUnion(value, at, check, allow)
      return
    case "anyOf": {
      allow(["anyOf"])
      const branches = value.anyOf
      if (
        !Array.isArray(branches) ||
        branches.length !== 2 ||
        !isRecord(branches[1]) ||
        branches[1].type !== "null" ||
        Object.keys(branches[1]).length !== 1
      ) {
        problems.push(`${at}.anyOf: [<型>, { "type": "null" }] の形でない`)
        return
      }
      checkSchema(branches[0], `${at}.anyOf[0]`, check)
      return
    }
    case "type":
      checkTyped(value, at, check, allow)
      return
  }
}

function checkTyped(
  value: Record<string, unknown>,
  at: string,
  check: SchemaCheck,
  allow: (keys: readonly string[]) => void
): void {
  const { problems } = check
  const type = value.type
  if (!isString(type) || !(SCHEMA_TYPES as readonly string[]).includes(type)) {
    problems.push(`${at}.type: ${SCHEMA_TYPES.join("、")} のどれでもない`)
    return
  }
  if (type === "array") {
    allow(["type", "items"])
    if (!("items" in value)) problems.push(`${at}: 配列に items が無い`)
    else checkSchema(value.items, `${at}.items`, check)
    return
  }
  if (type === "object") {
    allow(["type", "properties", "required", "additionalProperties"])
    checkObjectBody(value, at, check)
    return
  }
  if (type === "null") {
    if (Object.keys(value).length !== 1) problems.push(`${at}: null の型に、ほかの鍵がある`)
    return
  }
  allow(["type"])
}

function checkObjectBody(value: Record<string, unknown>, at: string, check: SchemaCheck): void {
  const { problems } = check
  const properties = value.properties
  const required = value.required
  if (value.additionalProperties !== false) {
    problems.push(`${at}.additionalProperties: false でない`)
  }
  if (!isRecord(properties)) {
    problems.push(`${at}.properties: 物でない`)
    return
  }
  for (const [name, schema] of Object.entries(properties)) {
    checkSchema(schema, `${at}.properties.${name}`, check)
  }
  if (!Array.isArray(required) || !required.every(isString)) {
    problems.push(`${at}.required: 文字の並びでない`)
    return
  }
  const names = Object.keys(properties)
  if (required.some((name) => !names.includes(name))) {
    problems.push(`${at}.required: properties に無い名前がある`)
  }
  const ordered = names.filter((name) => required.includes(name))
  if (ordered.length !== required.length || ordered.some((name, i) => name !== required[i])) {
    problems.push(`${at}.required: properties の順でないか、同じ名前が 2 つある`)
  }
}

function checkTaggedUnion(
  value: Record<string, unknown>,
  at: string,
  check: SchemaCheck,
  allow: (keys: readonly string[]) => void
): void {
  const { problems } = check
  allow(["oneOf", "x-discriminator"])
  const discriminator = value["x-discriminator"]
  const branches = value.oneOf
  if (!isString(discriminator)) {
    problems.push(`${at}: x-discriminator（判別の項目の名前）が無い`)
    return
  }
  if (!Array.isArray(branches) || branches.length === 0) {
    problems.push(`${at}.oneOf: 空でない並びでない`)
    return
  }
  const tags: string[] = []
  branches.forEach((branch: unknown, i) => {
    const where = `${at}.oneOf[${i}]`
    checkSchema(branch, where, check)
    if (!isRecord(branch) || branch.type !== "object" || !isRecord(branch.properties)) {
      problems.push(`${where}: 枝が物でない`)
      return
    }
    const tag = branch.properties[discriminator]
    const required: unknown[] = Array.isArray(branch.required) ? branch.required : []
    if (!isRecord(tag) || !isString(tag.const) || !required.includes(discriminator)) {
      problems.push(`${where}: 判別の項目 ${discriminator} が、省けない const でない`)
      return
    }
    tags.push(tag.const)
  })
  if (new Set(tags).size !== tags.length) problems.push(`${at}.oneOf: 判別の値が重なる`)
}

/** シーンの引数と、入口の値は、物か、物を指す `$ref` */
function checkObjectLike(value: unknown, at: string, check: SchemaCheck): void {
  if (!isRecord(value)) return
  let target: unknown = value
  if (isString(value.$ref)) target = check.defs[value.$ref.slice(DEFS_REF_PREFIX.length)]
  if (!isRecord(target) || target.type !== "object") {
    check.problems.push(`${at}: 物でも、物を指す $ref でもない`)
  }
}

interface SceneHead {
  readonly name: string
  readonly side?: SceneSide
}

function checkScenes(
  value: unknown,
  at: string,
  course: Course,
  frontendOnly: boolean,
  check: SchemaCheck
): SceneHead[] {
  const { problems } = check
  const hasSide = !frontendOnly && course !== "goals"
  if (!Array.isArray(value)) {
    problems.push(`${at}: 並びでない`)
    return []
  }
  return value.flatMap((scene: unknown, i): SceneHead[] => {
    const where = `${at}[${i}]`
    if (!isRecord(scene)) {
      problems.push(`${where}: 物でない`)
      return []
    }
    if (frontendOnly) {
      checkKeys(scene, ["name"], ["name"], where, problems)
    } else {
      checkKeys(
        scene,
        ["name", ...(hasSide ? ["side"] : []), "definedAt", "description", "params"],
        ["name", ...(hasSide ? ["side"] : []), "definedAt", "params"],
        where,
        problems
      )
      if (hasSide && "side" in scene && !(SCENE_SIDES as readonly unknown[]).includes(scene.side)) {
        problems.push(`${where}.side: ${SCENE_SIDES.join(" か ")} でない`)
      }
      checkLocation(scene.definedAt, `${where}.definedAt`, problems)
      checkDescription(scene, where, problems)
      checkSchema(scene.params, `${where}.params`, check)
      checkObjectLike(scene.params, `${where}.params`, check)
    }
    if (!isString(scene.name)) {
      problems.push(`${where}.name: 文字でない`)
      return []
    }
    return [
      hasSide && (SCENE_SIDES as readonly unknown[]).includes(scene.side)
        ? { name: scene.name, side: scene.side as SceneSide }
        : { name: scene.name }
    ]
  })
}

function checkUsecase(value: unknown, at: string, check: SchemaCheck): void {
  const { problems } = check
  if (!isRecord(value)) {
    problems.push(`${at}: 物でない`)
    return
  }
  const frontendOnly = value.frontendOnly
  if (typeof frontendOnly !== "boolean") {
    problems.push(`${at}.frontendOnly: 真偽でない`)
    return
  }
  const keys = ["name", "frontendOnly", "definedAt", "description", "courses"]
  checkKeys(
    value,
    frontendOnly ? keys : [...keys, "endpoints"],
    frontendOnly
      ? ["name", "frontendOnly", "definedAt", "courses"]
      : ["name", "frontendOnly", "definedAt", "courses", "endpoints"],
    at,
    problems
  )
  if (!isString(value.name)) problems.push(`${at}.name: 文字でない`)
  checkLocation(value.definedAt, `${at}.definedAt`, problems)
  checkDescription(value, at, problems)
  const courses = value.courses
  if (!isRecord(courses)) {
    problems.push(`${at}.courses: 物でない`)
    return
  }
  checkKeys(courses, COURSES, COURSES, `${at}.courses`, problems)
  const sceneNames = Object.fromEntries(
    COURSES.map((course) => [
      course,
      checkScenes(courses[course], `${at}.courses.${course}`, course, frontendOnly, check)
    ])
  ) as Record<Course, SceneHead[]>
  if (frontendOnly) return
  // 言語をまたぐユースケースは、バックエンドのシーンが 1 つでもあるもの（SPEC 8.7 節）
  if (![...sceneNames.basics, ...sceneNames.alternatives].some((s) => s.side === "backend")) {
    problems.push(
      `${at}: 言語をまたぐユースケースに、バックエンドのシーン（side が backend）が無い`
    )
  }
  if (value.endpoints !== null)
    checkEndpoints(value.endpoints, `${at}.endpoints`, sceneNames, check)
}

function checkEndpoints(
  value: unknown,
  at: string,
  sceneNames: Record<Course, SceneHead[]>,
  check: SchemaCheck
): void {
  const { problems } = check
  if (!isRecord(value)) {
    problems.push(`${at}: 物か null でない`)
    return
  }
  checkKeys(
    value,
    ["typeName", "definedAt", "entries"],
    ["typeName", "definedAt", "entries"],
    at,
    problems
  )
  if (!isString(value.typeName)) problems.push(`${at}.typeName: 文字でない`)
  checkLocation(value.definedAt, `${at}.definedAt`, problems)
  if (!Array.isArray(value.entries)) {
    problems.push(`${at}.entries: 並びでない`)
    return
  }
  value.entries.forEach((entry: unknown, i) => {
    const where = `${at}.entries[${i}]`
    if (!isRecord(entry)) {
      problems.push(`${where}: 物でない`)
      return
    }
    checkKeys(
      entry,
      ["scene", "course", "definedAt", "request"],
      ["scene", "course", "definedAt", "request"],
      where,
      problems
    )
    const course = entry.course
    if (course !== "basics" && course !== "alternatives") {
      problems.push(`${where}.course: basics か alternatives でない`)
    } else {
      const scene = sceneNames[course].find((s) => s.name === entry.scene)
      if (!isString(entry.scene) || scene === undefined) {
        problems.push(`${where}.scene: ${course} に無いシーン`)
      } else if (scene.side !== "backend") {
        problems.push(`${where}.scene: 入口が、バックエンドのシーン（side が backend）でない`)
      }
    }
    checkLocation(entry.definedAt, `${where}.definedAt`, problems)
    checkSchema(entry.request, `${where}.request`, check)
    checkObjectLike(entry.request, `${where}.request`, check)
  })
}

/** 中立の形として読めるか。問題の一覧を返す（空なら、読める） */
export function validateContract(value: unknown): string[] {
  const problems: string[] = []
  if (!isRecord(value)) return ["根が物でない"]
  checkKeys(
    value,
    ["formatVersion", "domains", "directive", "actors", "$defs"],
    ["formatVersion", "domains", "directive", "actors", "$defs"],
    "根",
    problems
  )
  if (value.formatVersion !== FORMAT_VERSION) {
    problems.push(
      `formatVersion: ${FORMAT_VERSION} でない（この道具が読める版は ${FORMAT_VERSION}）`
    )
  }
  const defs = isRecord(value.$defs) ? value.$defs : {}
  if (!isRecord(value.$defs)) problems.push("$defs: 物でない")
  const check: SchemaCheck = { defs, problems }
  for (const [name, schema] of Object.entries(defs)) {
    checkSchema(schema, `$defs.${name}`, check)
  }
  if (value.directive !== null) {
    if (!isRecord(value.directive)) problems.push("directive: 物か null でない")
    else {
      checkKeys(
        value.directive,
        ["name", "definedAt", "description", "schema"],
        ["name", "definedAt", "schema"],
        "directive",
        problems
      )
      if (!isString(value.directive.name)) problems.push("directive.name: 文字でない")
      checkLocation(value.directive.definedAt, "directive.definedAt", problems)
      checkDescription(value.directive, "directive", problems)
      checkSchema(value.directive.schema, "directive.schema", check)
    }
  }
  if (!Array.isArray(value.domains)) {
    problems.push("domains: 並びでない")
    return problems
  }
  value.domains.forEach((domain: unknown, i) => {
    const at = `domains[${i}]`
    if (!isRecord(domain)) {
      problems.push(`${at}: 物でない`)
      return
    }
    checkKeys(domain, ["name", "usecases"], ["name", "usecases"], at, problems)
    if (!isString(domain.name)) problems.push(`${at}.name: 文字でない`)
    if (!Array.isArray(domain.usecases)) {
      problems.push(`${at}.usecases: 並びでない`)
      return
    }
    domain.usecases.forEach((usecase: unknown, j) =>
      checkUsecase(usecase, `${at}.usecases[${j}]`, check)
    )
  })
  if (value.actors !== null) {
    checkActors(value.actors, usecaseNames(value.domains as unknown[]), problems)
  }
  return problems
}

/** ドメインとユースケースの名前の並び（`ドメイン.ユースケース`。読めないものは飛ばす） */
function usecaseNames(domains: readonly unknown[]): string[] {
  return domains.flatMap((domain) =>
    isRecord(domain) && isString(domain.name) && Array.isArray(domain.usecases)
      ? domain.usecases.flatMap((usecase: unknown) =>
          isRecord(usecase) && isString(usecase.name) ? [`${domain.name}.${usecase.name}`] : []
        )
      : []
  )
}

function checkActors(value: unknown, usecases: readonly string[], problems: string[]): void {
  const at = "actors"
  if (!isRecord(value)) {
    problems.push(`${at}: 物か null でない`)
    return
  }
  checkKeys(
    value,
    ["definedAt", "kinds", "authorization"],
    ["definedAt", "kinds", "authorization"],
    at,
    problems
  )
  checkLocation(value.definedAt, `${at}.definedAt`, problems)
  const kinds: string[] = []
  if (!Array.isArray(value.kinds) || value.kinds.length === 0) {
    problems.push(`${at}.kinds: 空でない並びでない`)
  } else {
    value.kinds.forEach((kind: unknown, i) => {
      const where = `${at}.kinds[${i}]`
      if (!isRecord(kind)) {
        problems.push(`${where}: 物でない`)
        return
      }
      checkKeys(kind, ["name", "description"], ["name"], where, problems)
      checkDescription(kind, where, problems)
      if (!isString(kind.name)) problems.push(`${where}.name: 文字でない`)
      else if (kinds.includes(kind.name)) problems.push(`${where}.name: 同じ種別が 2 つある`)
      else kinds.push(kind.name)
    })
  }
  const table = value.authorization
  if (!isRecord(table)) {
    problems.push(`${at}.authorization: 物でない`)
    return
  }
  checkKeys(
    table,
    ["definedAt", "usecases"],
    ["definedAt", "usecases"],
    `${at}.authorization`,
    problems
  )
  checkLocation(table.definedAt, `${at}.authorization.definedAt`, problems)
  if (!Array.isArray(table.usecases)) {
    problems.push(`${at}.authorization.usecases: 並びでない`)
    return
  }
  const seen: string[] = []
  table.usecases.forEach((entry: unknown, i) => {
    const where = `${at}.authorization.usecases[${i}]`
    if (!isRecord(entry)) {
      problems.push(`${where}: 物でない`)
      return
    }
    checkKeys(
      entry,
      ["domain", "usecase", "allowed"],
      ["domain", "usecase", "allowed"],
      where,
      problems
    )
    const name = `${String(entry.domain)}.${String(entry.usecase)}`
    if (!isString(entry.domain) || !isString(entry.usecase)) {
      problems.push(`${where}: domain か usecase が文字でない`)
    } else if (!usecases.includes(name)) {
      problems.push(`${where}: domains に無いユースケース ${name}`)
    } else if (seen.includes(name)) {
      problems.push(`${where}: 同じユースケース ${name} が 2 つある`)
    }
    seen.push(name)
    const allowed = entry.allowed
    if (!isRecord(allowed)) {
      problems.push(`${where}.allowed: 物でない`)
      return
    }
    const keys = Object.keys(allowed)
    if (keys.length !== kinds.length || keys.some((key, k) => key !== kinds[k])) {
      problems.push(
        `${where}.allowed: 鍵が、種別の一覧（${kinds.join("、")}）と同じ順で揃っていない`
      )
    }
    for (const key of keys) {
      if (typeof allowed[key] !== "boolean") problems.push(`${where}.allowed.${key}: 真偽でない`)
    }
  })
  const order = usecases.filter((name) => seen.includes(name))
  for (const name of usecases) {
    if (!seen.includes(name)) problems.push(`${at}.authorization.usecases: ${name} が無い`)
  }
  const listed = seen.filter((s) => usecases.includes(s))
  if (order.some((name, i) => name !== listed[i])) {
    problems.push(`${at}.authorization.usecases: domains の順でない`)
  }
}

/** 中立の形として読めない（問題の一覧を持つ） */
export class ContractFormatError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`中立の形として読めない:\n${problems.map((p) => `  - ${p}`).join("\n")}`)
  }
}

/** 中立の形の文字を読む（Java を書く所の入口）。読めなければ、問題の一覧を持った ContractFormatError */
export function parseContract(text: string): SceneContract {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    throw new ContractFormatError([`JSON として読めない（${(error as Error).message}）`])
  }
  const problems = validateContract(value)
  if (problems.length > 0) throw new ContractFormatError(problems)
  return value as SceneContract
}
