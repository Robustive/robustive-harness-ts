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
 * 書式の版（Java を書く所は、知らない版を読まない）。リリースまで 1（形を変えても上げない。リリースのあとは、変えるたびに
 * 1 つ上げる。SPEC 8.7 節）
 */
export const FORMAT_VERSION = 1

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

/**
 * 定義の場所（設定のファイルのあるフォルダからの道。区切りは `/`）。行の番号は、持たない（定義のファイルの、
 * 関わりの無い所を直すだけで、中身の変わらない差分が出るので）
 */
export interface Location {
  readonly file: string
}

export interface SceneEntry {
  readonly name: string
  /** どちらの側のシーンか。basics と alternatives だけが持つ（goals は持たない） */
  readonly side?: SceneSide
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

/**
 * 1 つの種別が、始められるシーン（定義の `static authorizations` の 1 行。SPEC 4.12 節）。コースごとの、シーンの名前の
 * 並び（定義に書いた順）。書いていないコースは、鍵ごと無い
 */
export interface AuthorizationGrantEntry {
  readonly basics?: readonly string[]
  readonly alternatives?: readonly string[]
}

/** 種別の名前 → 始められるシーン（鍵は、定義に書いた順。`actors.kinds` にある種別だけ） */
export type UsecaseAuthorizations = Readonly<Record<string, AuthorizationGrantEntry>>

/** 言語をまたぐユースケース（バックエンドのシーンが 1 つでもある） */
export interface CrossingUsecase {
  readonly name: string
  readonly frontendOnly: false
  readonly definedAt: Location
  readonly description?: string
  readonly courses: Readonly<Record<Course, readonly SceneEntry[]>>
  /** だれが、どのシーンから始められるか（定義の `static authorizations`） */
  readonly authorizations: UsecaseAuthorizations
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
  /** だれが、どのシーンから始められるか（定義の `static authorizations`） */
  readonly authorizations: UsecaseAuthorizations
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

/** アクターの種別（`ActorKind` の値） */
export interface ActorKindEntry {
  readonly name: string
  /**
   * サインインしていない人の種別なら、サインインしたあとの種別（設定の `subjects.actors` の `signsInAs`。既定の対を含む。
   * specifications/authorizations.md の 7 節）。サインインしていない人でなければ、鍵ごと無い
   */
  readonly signsInAs?: readonly string[]
}

/**
 * アクターの種別。全部のユースケースの `static authorizations` の鍵を、定義の順（ドメイン → ユースケース → 鍵の書かれた
 * 順）に、初めて出た順で集めたもの
 */
export interface ActorsEntry {
  readonly kinds: readonly ActorKindEntry[]
}

/**
 * 証拠の型（道具の `Evidence<…>` で書いた、名前つきの型。SPEC 8.7.1 節）。項目は、同じ名前の `$defs` の物（親の項目も
 * 含めた、全部の項目）
 */
export interface EvidenceEntry {
  /** 手書きのクラスの名前（定義のファイルの名前から。`accountEvidence.ts` → `AccountEvidence`） */
  readonly holder: string
  /** 定義のファイル */
  readonly definedAt: Location
  /** 印の名前（`Evidence<"AccountRead">` の `AccountRead`）。文字の順 */
  readonly marks: readonly string[]
  /** じかの親（印の集まりを真に含む証拠の型のうち、いちばん近いもの）。名前の順 */
  readonly extends: readonly string[]
}

export interface SceneContract {
  readonly formatVersion: typeof FORMAT_VERSION
  /** 定義（`requirements`）の順 */
  readonly domains: readonly DomainEntry[]
  readonly directive: DirectiveEntry | null
  /** アクターの種別 */
  readonly actors: ActorsEntry
  /** 証拠の型（名前 → 中身。書き出しは、名前の順） */
  readonly evidences: Readonly<Record<string, EvidenceEntry>>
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
  return { file: location.file }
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
    return {
      ...head,
      frontendOnly: true,
      courses,
      authorizations: canonicalAuthorizations(usecase.authorizations)
    }
  }
  const courses = Object.fromEntries(
    COURSES.map((course) => [
      course,
      usecase.courses[course].map((scene) => ({
        ...withOptional(
          withOptional({ name: scene.name }, "side", scene.side),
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
    authorizations: canonicalAuthorizations(usecase.authorizations),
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

function canonicalAuthorizations(authorizations: UsecaseAuthorizations): UsecaseAuthorizations {
  return Object.fromEntries(
    Object.entries(authorizations).map(([kind, grant]) => {
      const out: { basics?: string[]; alternatives?: string[] } = {}
      if (grant.basics !== undefined) out.basics = [...grant.basics]
      if (grant.alternatives !== undefined) out.alternatives = [...grant.alternatives]
      return [kind, out]
    })
  )
}

function canonicalActors(actors: ActorsEntry): ActorsEntry {
  return {
    kinds: actors.kinds.map((kind) =>
      kind.signsInAs === undefined
        ? { name: kind.name }
        : { name: kind.name, signsInAs: [...kind.signsInAs] }
    )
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
    actors: canonicalActors(contract.actors),
    evidences: Object.fromEntries(
      Object.keys(contract.evidences)
        .sort(byCodeUnit)
        .map((name) => {
          const entry = contract.evidences[name] as EvidenceEntry
          return [
            name,
            {
              holder: entry.holder,
              definedAt: canonicalLocation(entry.definedAt),
              marks: [...entry.marks],
              extends: [...entry.extends]
            }
          ]
        })
    ),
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
    if (!allowed.includes(key)) problems.push(`${at}: unknown key ${JSON.stringify(key)}`)
  }
  for (const key of required) {
    if (!(key in value)) problems.push(`${at}: no key ${JSON.stringify(key)}`)
  }
}

function checkLocation(value: unknown, at: string, problems: string[]): void {
  if (!isRecord(value)) {
    problems.push(`${at}: the location is not an object`)
    return
  }
  checkKeys(value, ["file"], ["file"], at, problems)
  if (!isString(value.file) || value.file.startsWith("/") || value.file.includes("\\")) {
    problems.push(`${at}.file: not a path from the folder of the config file (separated by /)`)
  }
}

function checkDescription(value: Record<string, unknown>, at: string, problems: string[]): void {
  if ("description" in value && !isString(value.description)) {
    problems.push(`${at}.description: not a string`)
  }
}

interface SchemaCheck {
  readonly defs: Record<string, unknown>
  readonly problems: string[]
}

function checkSchema(value: unknown, at: string, check: SchemaCheck): void {
  const { problems } = check
  if (!isRecord(value)) {
    problems.push(`${at}: the schema is not an object`)
    return
  }
  for (const key of Object.keys(value)) {
    if (!(SCHEMA_KEYS as readonly string[]).includes(key)) {
      problems.push(`${at}: a key outside the subset ${JSON.stringify(key)}`)
    }
  }
  checkDescription(value, at, problems)
  const shapes = ["$ref", "enum", "const", "oneOf", "anyOf", "type"].filter((key) => key in value)
  if (shapes.length !== 1) {
    problems.push(
      `${at}: not exactly one key that decides the shape ($ref, enum, const, oneOf, anyOf, type)`
    )
    return
  }
  const allow = (keys: readonly string[]): void => {
    for (const key of Object.keys(value)) {
      if (key !== "description" && !keys.includes(key)) {
        problems.push(`${at}: a key that cannot be used with this shape ${JSON.stringify(key)}`)
      }
    }
  }
  switch (shapes[0]) {
    case "$ref": {
      allow(["$ref"])
      const ref = value.$ref
      if (!isString(ref) || !ref.startsWith(DEFS_REF_PREFIX)) {
        problems.push(`${at}.$ref: not of the form ${DEFS_REF_PREFIX}<name>`)
      } else if (!(ref.slice(DEFS_REF_PREFIX.length) in check.defs)) {
        problems.push(`${at}.$ref: the target ${ref} is not in $defs`)
      }
      return
    }
    case "enum": {
      allow(["enum"])
      const values = value.enum
      if (!Array.isArray(values) || values.length === 0 || !values.every(isString)) {
        problems.push(`${at}.enum: not a non-empty array of strings`)
      } else if (new Set(values).size !== values.length) {
        problems.push(`${at}.enum: the same value appears twice`)
      }
      return
    }
    case "const":
      allow(["const"])
      if (!isString(value.const)) problems.push(`${at}.const: not a string`)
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
        problems.push(`${at}.anyOf: not of the form [<type>, { "type": "null" }]`)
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
    problems.push(`${at}.type: none of ${SCHEMA_TYPES.join(", ")}`)
    return
  }
  if (type === "array") {
    allow(["type", "items"])
    if (!("items" in value)) problems.push(`${at}: the array has no items`)
    else checkSchema(value.items, `${at}.items`, check)
    return
  }
  if (type === "object") {
    allow(["type", "properties", "required", "additionalProperties"])
    checkObjectBody(value, at, check)
    return
  }
  if (type === "null") {
    if (Object.keys(value).length !== 1) problems.push(`${at}: the null type has other keys`)
    return
  }
  allow(["type"])
}

function checkObjectBody(value: Record<string, unknown>, at: string, check: SchemaCheck): void {
  const { problems } = check
  const properties = value.properties
  const required = value.required
  if (value.additionalProperties !== false) {
    problems.push(`${at}.additionalProperties: not false`)
  }
  if (!isRecord(properties)) {
    problems.push(`${at}.properties: not an object`)
    return
  }
  for (const [name, schema] of Object.entries(properties)) {
    checkSchema(schema, `${at}.properties.${name}`, check)
  }
  if (!Array.isArray(required) || !required.every(isString)) {
    problems.push(`${at}.required: not an array of strings`)
    return
  }
  const names = Object.keys(properties)
  if (required.some((name) => !names.includes(name))) {
    problems.push(`${at}.required: has a name not in properties`)
  }
  const ordered = names.filter((name) => required.includes(name))
  if (ordered.length !== required.length || ordered.some((name, i) => name !== required[i])) {
    problems.push(`${at}.required: not in the order of properties, or the same name appears twice`)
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
    problems.push(`${at}: no x-discriminator (the name of the discriminant field)`)
    return
  }
  if (!Array.isArray(branches) || branches.length === 0) {
    problems.push(`${at}.oneOf: not a non-empty array`)
    return
  }
  const tags: string[] = []
  branches.forEach((branch: unknown, i) => {
    const where = `${at}.oneOf[${i}]`
    checkSchema(branch, where, check)
    if (!isRecord(branch) || branch.type !== "object" || !isRecord(branch.properties)) {
      problems.push(`${where}: the branch is not an object`)
      return
    }
    const tag = branch.properties[discriminator]
    const required: unknown[] = Array.isArray(branch.required) ? branch.required : []
    if (!isRecord(tag) || !isString(tag.const) || !required.includes(discriminator)) {
      problems.push(`${where}: the discriminant field ${discriminator} is not a required const`)
      return
    }
    tags.push(tag.const)
  })
  if (new Set(tags).size !== tags.length)
    problems.push(`${at}.oneOf: the discriminant values overlap`)
}

/** シーンの引数と、入口の値は、物か、物を指す `$ref` */
function checkObjectLike(value: unknown, at: string, check: SchemaCheck): void {
  if (!isRecord(value)) return
  let target: unknown = value
  if (isString(value.$ref)) target = check.defs[value.$ref.slice(DEFS_REF_PREFIX.length)]
  if (!isRecord(target) || target.type !== "object") {
    check.problems.push(`${at}: neither an object nor a $ref to an object`)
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
    problems.push(`${at}: not an array`)
    return []
  }
  return value.flatMap((scene: unknown, i): SceneHead[] => {
    const where = `${at}[${i}]`
    if (!isRecord(scene)) {
      problems.push(`${where}: not an object`)
      return []
    }
    if (frontendOnly) {
      checkKeys(scene, ["name"], ["name"], where, problems)
    } else {
      checkKeys(
        scene,
        ["name", ...(hasSide ? ["side"] : []), "description", "params"],
        ["name", ...(hasSide ? ["side"] : []), "params"],
        where,
        problems
      )
      if (hasSide && "side" in scene && !(SCENE_SIDES as readonly unknown[]).includes(scene.side)) {
        problems.push(`${where}.side: not ${SCENE_SIDES.join(" or ")}`)
      }
      checkDescription(scene, where, problems)
      checkSchema(scene.params, `${where}.params`, check)
      checkObjectLike(scene.params, `${where}.params`, check)
    }
    if (!isString(scene.name)) {
      problems.push(`${where}.name: not a string`)
      return []
    }
    return [
      hasSide && (SCENE_SIDES as readonly unknown[]).includes(scene.side)
        ? { name: scene.name, side: scene.side as SceneSide }
        : { name: scene.name }
    ]
  })
}

function checkUsecase(
  value: unknown,
  at: string,
  check: SchemaCheck,
  kinds: readonly string[]
): void {
  const { problems } = check
  if (!isRecord(value)) {
    problems.push(`${at}: not an object`)
    return
  }
  const frontendOnly = value.frontendOnly
  if (typeof frontendOnly !== "boolean") {
    problems.push(`${at}.frontendOnly: not a boolean`)
    return
  }
  const keys = ["name", "frontendOnly", "definedAt", "description", "courses", "authorizations"]
  checkKeys(
    value,
    frontendOnly ? keys : [...keys, "endpoints"],
    frontendOnly
      ? ["name", "frontendOnly", "definedAt", "courses", "authorizations"]
      : ["name", "frontendOnly", "definedAt", "courses", "authorizations", "endpoints"],
    at,
    problems
  )
  if (!isString(value.name)) problems.push(`${at}.name: not a string`)
  checkLocation(value.definedAt, `${at}.definedAt`, problems)
  checkDescription(value, at, problems)
  const courses = value.courses
  if (!isRecord(courses)) {
    problems.push(`${at}.courses: not an object`)
    return
  }
  checkKeys(courses, COURSES, COURSES, `${at}.courses`, problems)
  const sceneNames = Object.fromEntries(
    COURSES.map((course) => [
      course,
      checkScenes(courses[course], `${at}.courses.${course}`, course, frontendOnly, check)
    ])
  ) as Record<Course, SceneHead[]>
  checkAuthorizations(value.authorizations, `${at}.authorizations`, sceneNames, kinds, problems)
  if (frontendOnly) return
  // 言語をまたぐユースケースは、バックエンドのシーンが 1 つでもあるもの（SPEC 8.7 節）
  if (![...sceneNames.basics, ...sceneNames.alternatives].some((s) => s.side === "backend")) {
    problems.push(`${at}: a use case that crosses languages has no backend scene (side is backend)`)
  }
  if (value.endpoints !== null)
    checkEndpoints(value.endpoints, `${at}.endpoints`, sceneNames, check)
}

/**
 * ユースケースの `authorizations`: 種別（`actors.kinds` にあるもの）→ `{ basics?, alternatives? }`。並びは、そのコースに
 * あるシーンの名前（同じ名前を 2 度書かない）
 */
function checkAuthorizations(
  value: unknown,
  at: string,
  sceneNames: Record<Course, SceneHead[]>,
  kinds: readonly string[],
  problems: string[]
): void {
  if (!isRecord(value)) {
    problems.push(`${at}: not an object`)
    return
  }
  for (const [kind, grant] of Object.entries(value)) {
    const where = `${at}.${kind}`
    if (!kinds.includes(kind)) problems.push(`${where}: a kind not in actors.kinds`)
    if (!isRecord(grant)) {
      problems.push(`${where}: not an object`)
      continue
    }
    checkKeys(grant, ["basics", "alternatives"], [], where, problems)
    for (const course of ["basics", "alternatives"] as const) {
      if (!(course in grant)) continue
      const list = grant[course]
      if (!Array.isArray(list)) {
        problems.push(`${where}.${course}: not an array`)
        continue
      }
      list.forEach((name: unknown, i) => {
        if (!isString(name)) problems.push(`${where}.${course}[${i}]: not a string`)
        else if (!sceneNames[course].some((s) => s.name === name)) {
          problems.push(`${where}.${course}[${i}]: a scene not in ${course} (${name})`)
        } else if (list.indexOf(name) !== i) {
          problems.push(`${where}.${course}[${i}]: the same scene (${name}) appears twice`)
        }
      })
    }
  }
}

function checkEndpoints(
  value: unknown,
  at: string,
  sceneNames: Record<Course, SceneHead[]>,
  check: SchemaCheck
): void {
  const { problems } = check
  if (!isRecord(value)) {
    problems.push(`${at}: neither an object nor null`)
    return
  }
  checkKeys(
    value,
    ["typeName", "definedAt", "entries"],
    ["typeName", "definedAt", "entries"],
    at,
    problems
  )
  if (!isString(value.typeName)) problems.push(`${at}.typeName: not a string`)
  checkLocation(value.definedAt, `${at}.definedAt`, problems)
  if (!Array.isArray(value.entries)) {
    problems.push(`${at}.entries: not an array`)
    return
  }
  value.entries.forEach((entry: unknown, i) => {
    const where = `${at}.entries[${i}]`
    if (!isRecord(entry)) {
      problems.push(`${where}: not an object`)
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
      problems.push(`${where}.course: neither basics nor alternatives`)
    } else {
      const scene = sceneNames[course].find((s) => s.name === entry.scene)
      if (!isString(entry.scene) || scene === undefined) {
        problems.push(`${where}.scene: a scene not in ${course}`)
      } else if (scene.side !== "backend") {
        problems.push(`${where}.scene: the entry point is not on a backend scene (side is backend)`)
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
  if (!isRecord(value)) return ["the root is not an object"]
  checkKeys(
    value,
    ["formatVersion", "domains", "directive", "actors", "evidences", "$defs"],
    ["formatVersion", "domains", "directive", "actors", "evidences", "$defs"],
    "the root",
    problems
  )
  if (value.formatVersion !== FORMAT_VERSION) {
    problems.push(
      `formatVersion: not ${FORMAT_VERSION} (this tool reads version ${FORMAT_VERSION})`
    )
  }
  const defs = isRecord(value.$defs) ? value.$defs : {}
  if (!isRecord(value.$defs)) problems.push("$defs: not an object")
  const check: SchemaCheck = { defs, problems }
  for (const [name, schema] of Object.entries(defs)) {
    checkSchema(schema, `$defs.${name}`, check)
  }
  if (value.directive !== null) {
    if (!isRecord(value.directive)) problems.push("directive: neither an object nor null")
    else {
      checkKeys(
        value.directive,
        ["name", "definedAt", "description", "schema"],
        ["name", "definedAt", "schema"],
        "directive",
        problems
      )
      if (!isString(value.directive.name)) problems.push("directive.name: not a string")
      checkLocation(value.directive.definedAt, "directive.definedAt", problems)
      checkDescription(value.directive, "directive", problems)
      checkSchema(value.directive.schema, "directive.schema", check)
    }
  }
  const kinds = checkActors(value.actors, problems)
  checkEvidences(value.evidences, defs, problems)
  if (!Array.isArray(value.domains)) {
    problems.push("domains: not an array")
    return problems
  }
  value.domains.forEach((domain: unknown, i) => {
    const at = `domains[${i}]`
    if (!isRecord(domain)) {
      problems.push(`${at}: not an object`)
      return
    }
    checkKeys(domain, ["name", "usecases"], ["name", "usecases"], at, problems)
    if (!isString(domain.name)) problems.push(`${at}.name: not a string`)
    if (!Array.isArray(domain.usecases)) {
      problems.push(`${at}.usecases: not an array`)
      return
    }
    domain.usecases.forEach((usecase: unknown, j) =>
      checkUsecase(usecase, `${at}.usecases[${j}]`, check, kinds)
    )
  })
  return problems
}

/** アクターの種別（`{ kinds: [{ name }] }`）。読めた種別の名前を返す */
function checkActors(value: unknown, problems: string[]): string[] {
  const at = "actors"
  const kinds: string[] = []
  if (!isRecord(value)) {
    problems.push(`${at}: not an object`)
    return kinds
  }
  checkKeys(value, ["kinds"], ["kinds"], at, problems)
  if (!Array.isArray(value.kinds)) {
    problems.push(`${at}.kinds: not an array`)
    return kinds
  }
  value.kinds.forEach((kind: unknown, i) => {
    const where = `${at}.kinds[${i}]`
    if (!isRecord(kind)) {
      problems.push(`${where}: not an object`)
      return
    }
    checkKeys(kind, ["name", "signsInAs"], ["name"], where, problems)
    if (!isString(kind.name)) problems.push(`${where}.name: not a string`)
    else if (kinds.includes(kind.name)) problems.push(`${where}.name: the same kind appears twice`)
    else kinds.push(kind.name)
  })
  // サインインしたあとの種別は、空でない、種別の名前の並び（specifications/authorizations.md の 7 節）
  value.kinds.forEach((kind: unknown, i) => {
    if (!isRecord(kind) || kind.signsInAs === undefined) return
    const where = `${at}.kinds[${i}].signsInAs`
    if (!Array.isArray(kind.signsInAs) || kind.signsInAs.length === 0) {
      problems.push(`${where}: not a non-empty array`)
      return
    }
    for (const to of kind.signsInAs) {
      if (!isString(to) || !kinds.includes(to))
        problems.push(`${where}: a kind not in actors.kinds`)
    }
  })
  return kinds
}

/**
 * 証拠の型（`evidences`）: 名前 → `{ holder, definedAt, marks, extends }`。名前は、`$defs` の物を指す。印は、空でない、
 * 文字の順の並び。親は、ほかの証拠の型で、その印の集まりを、真に含む
 */
function checkEvidences(value: unknown, defs: Record<string, unknown>, problems: string[]): void {
  const at = "evidences"
  if (!isRecord(value)) {
    problems.push(`${at}: not an object`)
    return
  }
  const marksOf = new Map<string, readonly string[]>()
  for (const [name, entry] of Object.entries(value)) {
    const where = `${at}.${name}`
    const target = defs[name]
    if (!isRecord(target) || target.type !== "object") {
      problems.push(`${where}: no object with the same name in $defs`)
    }
    if (!isRecord(entry)) {
      problems.push(`${where}: not an object`)
      continue
    }
    checkKeys(
      entry,
      ["holder", "definedAt", "marks", "extends"],
      ["holder", "definedAt", "marks", "extends"],
      where,
      problems
    )
    if (!isString(entry.holder) || entry.holder === "")
      problems.push(`${where}.holder: not a string`)
    checkLocation(entry.definedAt, `${where}.definedAt`, problems)
    const marks = entry.marks
    if (!Array.isArray(marks) || marks.length === 0 || !marks.every(isString)) {
      problems.push(`${where}.marks: not a non-empty array of strings`)
    } else {
      const sorted = [...marks].sort(byCodeUnit)
      if (new Set(marks).size !== marks.length || sorted.some((m, i) => m !== marks[i])) {
        problems.push(`${where}.marks: not in string order, or the same mark appears twice`)
      }
      marksOf.set(name, marks)
    }
    if (!Array.isArray(entry.extends) || !entry.extends.every(isString)) {
      problems.push(`${where}.extends: not an array of strings`)
    }
  }
  for (const [name, entry] of Object.entries(value)) {
    if (!isRecord(entry) || !Array.isArray(entry.extends)) continue
    const mine = marksOf.get(name)
    const parents = entry.extends.filter(isString)
    const sorted = [...parents].sort(byCodeUnit)
    if (new Set(parents).size !== parents.length || sorted.some((p, i) => p !== parents[i])) {
      problems.push(`${at}.${name}.extends: not in name order, or the same name appears twice`)
    }
    for (const parent of parents) {
      const theirs = marksOf.get(parent)
      if (!(parent in value)) {
        problems.push(`${at}.${name}.extends: not an evidence type ${parent}`)
      } else if (
        mine !== undefined &&
        theirs !== undefined &&
        !(theirs.length < mine.length && theirs.every((m) => mine.includes(m)))
      ) {
        problems.push(`${at}.${name}.extends: does not properly contain the marks of ${parent}`)
      }
    }
  }
}

/** 中立の形として読めない（問題の一覧を持つ） */
export class ContractFormatError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`cannot read as a neutral contract:\n${problems.map((p) => `  - ${p}`).join("\n")}`)
  }
}

/** 中立の形の文字を読む（Java を書く所の入口）。読めなければ、問題の一覧を持った ContractFormatError */
export function parseContract(text: string): SceneContract {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (error) {
    throw new ContractFormatError([`cannot read as JSON (${(error as Error).message})`])
  }
  const problems = validateContract(value)
  if (problems.length > 0) throw new ContractFormatError(problems)
  return value as SceneContract
}
