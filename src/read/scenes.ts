import { readFileSync } from "node:fs"
import ts from "typescript"
import {
  COURSES,
  type AuthorizationGrant,
  type Course,
  type EntityRef,
  type ScenarioClassDef,
  type SceneDef,
  type UsecaseDef
} from "../core/model.js"
import {
  DEFAULT_SUBJECTS,
  splitSceneName,
  usecaseNameOf,
  type SubjectList
} from "../core/sceneName.js"

export interface ReadResult {
  /** ファイルに書かれた順 */
  readonly usecases: readonly UsecaseDef[]
  readonly warnings: readonly string[]
  /** 型で書く形（`type XxxScenes = { basics: … }`。Robustive-ts 1.2.0 まで）の定義の名前。読まない（SPEC 4.1 節） */
  readonly typeForms: readonly string[]
}

/** 型で書く形しか無いファイルの、誤りの文（直し方を言う。SPEC 4.1 節） */
export function typeFormProblem(names: readonly string[]): string {
  return `${names.join(", ")}: definitions in the type form (type XxxScenes = { basics: … }) are not read. Rewrite them in the value form (export const XxxScenes = { basics: { … }, alternatives: …, goals: … } satisfies Scenes, and export type XxxScenes = typeof XxxScenes; scene values are withValues<{ … }>() or empty; from Robustive-ts 1.3.0)`
}

/** 定義が 1 つも無いファイルの、誤りの文 */
export const NO_DEFINITION_PROBLEM =
  "no Scenes definition (export const XxxScenes = { basics: … } satisfies Scenes)"

/** Scenes のファイルを読む（実行しない。構文として読む。SPEC D-7） */
export function readScenesFile(path: string, subjects: SubjectList = DEFAULT_SUBJECTS): ReadResult {
  return parseScenesSource(path, readFileSync(path, "utf8"), subjects)
}

/** シーンの値の形（SPEC 4.1 節） */
export type SceneValue =
  /** `withValues<T>()`。params が T */
  | { readonly kind: "withValues"; readonly params: ts.TypeNode }
  /** `empty`（引数の無いシーン） */
  | { readonly kind: "empty" }
  /** ほかの式（警告して、引数の無いシーンとして読む） */
  | { readonly kind: "other" }

export interface SceneNode {
  readonly key: string
  readonly member: ts.PropertyAssignment
  readonly value: SceneValue
}

export type CourseNode =
  | { readonly kind: "object"; readonly node: ts.ObjectLiteralExpression }
  | { readonly kind: "empty" }
  | { readonly kind: "other" }

/** 値で書いた、1 つの定義（`const XxxScenes = { basics: … }`） */
export interface DefinitionNode {
  readonly typeName: string
  readonly declaration: ts.VariableDeclaration
  /** 定義の物の文字（`satisfies`、`as const`、括弧を外したもの） */
  readonly literal: ts.ObjectLiteralExpression
  /** 書いてあるコースだけ */
  readonly courses: ReadonlyMap<Course, CourseNode>
}

/** うしろの `satisfies …`、`as const`、括弧を外す */
function unwrapExpression(node: ts.Expression): ts.Expression {
  let n = node
  for (;;) {
    if (ts.isParenthesizedExpression(n) || ts.isSatisfiesExpression(n)) n = n.expression
    else if (ts.isAsExpression(n) && isConstType(n.type)) n = n.expression
    else return n
  }
}

function isConstType(node: ts.TypeNode): boolean {
  return (
    ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && node.typeName.text === "const"
  )
}

/** 名前（`x` か `a.x`）が name か。読み込み元は見ない（SPEC 4.1 節） */
function isNamed(node: ts.Expression, name: string): boolean {
  if (ts.isIdentifier(node)) return node.text === name
  if (ts.isPropertyAccessExpression(node)) return node.name.text === name
  return false
}

/** シーンの値を読む: `withValues<T>()`、`empty`、ほかの式 */
export function sceneValueOf(initializer: ts.Expression): SceneValue {
  const value = unwrapExpression(initializer)
  if (isNamed(value, "empty")) return { kind: "empty" }
  if (ts.isCallExpression(value) && isNamed(value.expression, "withValues")) {
    const params = value.typeArguments?.[0]
    if (params) return { kind: "withValues", params }
  }
  return { kind: "other" }
}

function courseOf(initializer: ts.Expression): CourseNode {
  const value = unwrapExpression(initializer)
  if (ts.isObjectLiteralExpression(value)) return { kind: "object", node: value }
  if (isNamed(value, "empty")) return { kind: "empty" }
  return { kind: "other" }
}

/** 変数の宣言が、値で書いた定義（名前が `Scenes` で終わり、`basics` の項目を持つ、物の文字）なら、それを返す */
export function definitionOf(declaration: ts.VariableDeclaration): DefinitionNode | null {
  if (!ts.isIdentifier(declaration.name) || !declaration.initializer) return null
  const typeName = declaration.name.text
  if (usecaseNameOf(typeName) === null) return null
  const literal = unwrapExpression(declaration.initializer)
  if (!ts.isObjectLiteralExpression(literal)) return null
  const courses = new Map<Course, CourseNode>()
  let hasBasics = false
  for (const property of literal.properties) {
    if (!ts.isPropertyAssignment(property)) continue
    const key = propertyName(property.name)
    if (key === "basics") hasBasics = true
    const course = COURSES.find((c) => c === key)
    if (course !== undefined && !courses.has(course)) {
      courses.set(course, courseOf(property.initializer))
    }
  }
  if (!hasBasics) return null
  return { typeName, declaration, literal, courses }
}

/** ファイルの、値で書いた定義（書かれた順）と、型で書く形の定義の名前 */
export function findDefinitions(source: ts.SourceFile): {
  definitions: DefinitionNode[]
  typeForms: string[]
} {
  const definitions: DefinitionNode[] = []
  const typeForms: string[] = []
  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const definition = definitionOf(declaration)
        if (definition) definitions.push(definition)
      }
    } else if (ts.isTypeAliasDeclaration(statement) && isTypeForm(statement)) {
      typeForms.push(statement.name.text)
    }
  }
  return { definitions, typeForms }
}

/** `type XxxScenes = { basics: … }`（型で書く形）か */
function isTypeForm(statement: ts.TypeAliasDeclaration): boolean {
  if (usecaseNameOf(statement.name.text) === null) return false
  let t = statement.type
  while (ts.isParenthesizedTypeNode(t)) t = t.type
  return (
    ts.isTypeLiteralNode(t) &&
    t.members.some(
      (m) => ts.isPropertySignature(m) && m.name !== undefined && propertyName(m.name) === "basics"
    )
  )
}

/** コースの、シーンの項目（書かれた順）。読めない項目は、warn に言う */
export function sceneNodesOf(course: CourseNode, warn: (message: string) => void): SceneNode[] {
  if (course.kind !== "object") return []
  const scenes: SceneNode[] = []
  for (const property of course.node.properties) {
    const key = ts.isPropertyAssignment(property) ? propertyName(property.name) : null
    if (!ts.isPropertyAssignment(property) || key === null) {
      warn("skipped an entry that cannot be read as a scene")
      continue
    }
    scenes.push({ key, member: property, value: sceneValueOf(property.initializer) })
  }
  return scenes
}

/**
 * TypeScript の文から、値で書いた定義（`const XxxScenes = { basics: { … }, alternatives: empty, goals: { … } } satisfies Scenes`）を
 * すべて見つけて、ユースケースの定義にする（SPEC 4.1 節、4.6 節）。型で書く形は、読まない（名前を typeForms に返す）。
 * fileName は、警告の文と、コンパイラに渡す名前にだけ使う。主語は、subjects の一覧で引く（SPEC 4.10 節）。
 */
export function parseScenesSource(
  fileName: string,
  text: string,
  subjects: SubjectList = DEFAULT_SUBJECTS
): ReadResult {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const usecases: UsecaseDef[] = []
  const warnings: string[] = []
  const { definitions, typeForms } = findDefinitions(source)
  const classes = scenarioClassesOf(source)

  for (const definition of definitions) {
    const { typeName } = definition
    const name = usecaseNameOf(typeName)
    if (name === null) continue
    const scenes: SceneDef[] = []
    for (const course of COURSES) {
      const courseNode = definition.courses.get(course)
      if (!courseNode) continue
      if (courseNode.kind === "other") {
        warnings.push(
          `${typeName}.${course}: the course value is neither an object literal nor empty; read as a course with no scenes`
        )
        continue
      }
      for (const node of sceneNodesOf(courseNode, (m) =>
        warnings.push(`${typeName}.${course}: ${m}`)
      )) {
        scenes.push(readScene(course, node, typeName, warnings, subjects))
      }
    }
    const scenarioClasses = classes
      .filter((c) => c.scenes === typeName)
      .map((c): ScenarioClassDef => scenarioClassDef(c, scenes))
    // 鍵に付ける名前（SPEC 4.12.1 節）は、Scenario のクラスのある定義にだけ持たせる
    const actorNames = subjects.actorNames ?? []
    usecases.push(
      scenarioClasses.length === 0
        ? { name, typeName, scenes }
        : actorNames.length > 0
          ? { name, typeName, scenes, scenarioClasses, actorNames }
          : { name, typeName, scenes, scenarioClasses }
    )
  }
  // 値の定義と並んで、型で書く形の定義があれば、読まないことを言う（型で書く形しか無ければ、呼ぶ側が誤りにする）
  if (definitions.length > 0 && typeForms.length > 0) warnings.push(typeFormProblem(typeForms))
  return { usecases, warnings, typeForms }
}

/** クラスの、`static` の項目か */
const isStatic = (member: ts.ClassElement): boolean =>
  (ts.canHaveModifiers(member) ? (ts.getModifiers(member) ?? []) : []).some(
    (m) => m.kind === ts.SyntaxKind.StaticKeyword
  )

/** 読んだ `static authorizations` の中身（SPEC 4.12 節）。null は、読めない形 */
export type RawGrants = readonly AuthorizationGrant[] | null

/** ファイルの、Scenario のクラス（定義に結び付ける前） */
interface ScenarioClassNode {
  readonly name: string
  /** `static scenes` の値の名前 */
  readonly scenes: string
  /** `static authorizations` があるか */
  readonly authorizations: boolean
  /** その中身。無ければ undefined、読めなければ null */
  readonly grants?: RawGrants
}

/**
 * ファイルの、`static scenes = <名前>`（`readonly` は、あっても無くても）を持つクラス（ファイルの順）と、`static` の
 * `authorizations`（項目か、get）があるか、その中身（SPEC 4.12 節）。中身は、物の書き方で、じかに書いたものだけを読む
 */
function scenarioClassesOf(source: ts.SourceFile): ScenarioClassNode[] {
  const out: ScenarioClassNode[] = []
  for (const statement of source.statements) {
    if (!ts.isClassDeclaration(statement) || !statement.name) continue
    let scenes: string | null = null
    for (const member of statement.members) {
      if (!isStatic(member) || member.name === undefined) continue
      if (
        propertyName(member.name) === "scenes" &&
        ts.isPropertyDeclaration(member) &&
        member.initializer
      ) {
        const value = unwrapExpression(member.initializer)
        if (ts.isIdentifier(value)) scenes = value.text
      }
    }
    if (scenes !== null) {
      out.push({ name: statement.name.text, scenes, ...scenarioAuthorizationsOf(statement) })
    }
  }
  return out
}

/**
 * クラスの `static` の `authorizations`（項目か、get）があるか、その中身（SPEC 4.12 節）。中身は、物の書き方で、じかに
 * 書いたものだけを読む（get で書いたもの、値の無い宣言、読めない形は、null）。図の読み手と、中立の形の読み手
 * （src/read/contract/read.ts）が、同じ決まりで読む
 */
export function scenarioAuthorizationsOf(declaration: ts.ClassDeclaration): {
  readonly authorizations: boolean
  readonly grants?: RawGrants
} {
  for (const member of declaration.members) {
    if (!isStatic(member) || member.name === undefined) continue
    if (
      propertyName(member.name) === "authorizations" &&
      (ts.isPropertyDeclaration(member) || ts.isGetAccessorDeclaration(member))
    ) {
      return {
        authorizations: true,
        grants:
          ts.isPropertyDeclaration(member) && member.initializer
            ? grantsOf(member.initializer)
            : null
      }
    }
  }
  return { authorizations: false }
}

/**
 * `static authorizations` の値を読む（SPEC 4.12 節）: 物の書き方（`as const`、`satisfies …`、括弧は剥がす）で、鍵が
 * 識別子か文字の種別ごとに、`basics` と `alternatives` の並びのシーンの名前。ほかの鍵は、読み飛ばす。読めない形
 * （広げる書き方、計算した鍵、識別子で渡した値、呼び出しなど）が 1 つでもあれば、null
 */
function grantsOf(initializer: ts.Expression): RawGrants {
  const table = unwrapExpression(initializer)
  if (!ts.isObjectLiteralExpression(table)) return null
  const grants: AuthorizationGrant[] = []
  for (const property of table.properties) {
    const kind = grantKey(property)
    if (kind === null || !ts.isPropertyAssignment(property)) return null
    const value = unwrapExpression(property.initializer)
    if (!ts.isObjectLiteralExpression(value)) return null
    const courses: { basics: string[]; alternatives: string[] } = { basics: [], alternatives: [] }
    for (const entry of value.properties) {
      const course = grantKey(entry)
      if (course === null || !ts.isPropertyAssignment(entry)) return null
      if (course !== "basics" && course !== "alternatives") continue
      const list = unwrapExpression(entry.initializer)
      if (!ts.isArrayLiteralExpression(list)) return null
      for (const element of list.elements) {
        const name = grantSceneName(element)
        if (name === null) return null
        if (!courses[course].includes(name)) courses[course].push(name)
      }
    }
    grants.push({ kind, ...courses })
  }
  return grants
}

/** 物の項目の鍵（識別子か文字の、`<鍵>: <値>` の形だけ）。ほかの形（広げる、計算した鍵、省いた書き方、メソッド）は null */
function grantKey(property: ts.ObjectLiteralElementLike): string | null {
  if (!ts.isPropertyAssignment(property)) return null
  const name = property.name
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null
}

/** 並びの 1 つのシーンの名前（文字のリテラル、`<識別子>.<名前>`、`<識別子>["<名前>"]`）。ほかは null */
function grantSceneName(element: ts.Expression): string | null {
  const e = unwrapExpression(element)
  if (ts.isStringLiteralLike(e)) return e.text
  if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression)) {
    return ts.isIdentifier(e.name) ? e.name.text : null
  }
  if (
    ts.isElementAccessExpression(e) &&
    ts.isIdentifier(e.expression) &&
    ts.isStringLiteralLike(e.argumentExpression)
  ) {
    return e.argumentExpression.text
  }
  return null
}

/**
 * 定義に結び付けた、Scenario のクラス。中身の、その Scenes のそのコースに無い名前は、読み飛ばす（型の検査が止める。
 * SPEC 4.12 節）
 */
function scenarioClassDef(c: ScenarioClassNode, scenes: readonly SceneDef[]): ScenarioClassDef {
  const base = { name: c.name, authorizations: c.authorizations }
  if (c.grants === undefined) return base
  if (c.grants === null) return { ...base, unreadable: true }
  const has = (course: Course, key: string): boolean =>
    scenes.some((s) => s.course === course && s.key === key)
  return {
    ...base,
    grants: c.grants.map((g) => ({
      kind: g.kind,
      basics: g.basics.filter((k) => has("basics", k)),
      alternatives: g.alternatives.filter((k) => has("alternatives", k))
    }))
  }
}

function propertyName(name: ts.PropertyName): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text
  }
  return null
}

interface Tag {
  readonly name: string
  /** タグのあとの文字（1 行目を、前後の空白を除いて）。無ければ "" */
  readonly text: string
}

function tagsOf(node: ts.Node): Tag[] {
  return ts.getJSDocTags(node).map((tag) => {
    const comment = ts.getTextOfJSDocComment(tag.comment) ?? ""
    return { name: tag.tagName.text, text: (comment.split(/\r?\n/)[0] ?? "").trim() }
  })
}

function firstTag(tags: readonly Tag[], name: string): string | null {
  const t = tags.find((tag) => tag.name === name && tag.text !== "")
  return t ? t.text : null
}

function readScene(
  course: Course,
  node: SceneNode,
  typeName: string,
  warnings: string[],
  subjects: SubjectList
): SceneDef {
  const { key, member, value } = node
  if (value.kind === "other") {
    warnings.push(
      `${typeName}.${course}.${key}: the scene value is neither withValues<T>() nor empty; read as a scene with no arguments`
    )
  }
  const tags = tagsOf(member)
  const { condition, body, subject, subjectName } = splitSceneName(key, subjects)
  return {
    course,
    key,
    condition,
    body,
    subject,
    subjectName,
    actor: firstTag(tags, "actor"),
    boundary: firstTag(tags, "boundary"),
    next: tags.filter((t) => t.name === "next" && t.text !== "").map((t) => t.text),
    ...(tags.some((t) => t.name === "from" && t.text !== "")
      ? { from: tags.filter((t) => t.name === "from" && t.text !== "").map((t) => t.text) }
      : {}),
    entities: value.kind === "withValues" ? entitiesOf(value.params) : [],
    ...(value.kind === "withValues" ? { takesValues: true } : {})
  }
}

/** シーンの引数（型の文字の項目）のうち、`@entity` の付いたもの */
function entitiesOf(paramType: ts.TypeNode): EntityRef[] {
  let t = paramType
  while (ts.isParenthesizedTypeNode(t)) t = t.type
  if (!ts.isTypeLiteralNode(t)) return []
  const refs: EntityRef[] = []
  for (const member of t.members) {
    if (!ts.isPropertySignature(member)) continue
    const param = propertyName(member.name)
    if (param === null) continue
    const tag = tagsOf(member).find((x) => x.name === "entity")
    if (!tag) continue
    refs.push({ name: tag.text !== "" ? tag.text : param, param })
  }
  return refs
}
