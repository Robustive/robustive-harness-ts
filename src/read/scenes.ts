import { readFileSync } from "node:fs"
import ts from "typescript"
import {
  COURSES,
  type Course,
  type EntityRef,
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
}

/** Scenes のファイルを読む（実行しない。構文として読む。SPEC D-7） */
export function readScenesFile(path: string, subjects: SubjectList = DEFAULT_SUBJECTS): ReadResult {
  return parseScenesSource(path, readFileSync(path, "utf8"), subjects)
}

/**
 * TypeScript の文から、`type XxxScenes = { basics: {...}; alternatives: {...} | Empty; goals: {...} }` を
 * すべて見つけて、ユースケースの定義にする（SPEC 4.1 節、4.6 節）。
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

  for (const statement of source.statements) {
    if (!ts.isTypeAliasDeclaration(statement)) continue
    const typeName = statement.name.text
    const name = usecaseNameOf(typeName)
    if (name === null) continue
    const literal = unwrap(statement.type)
    if (!ts.isTypeLiteralNode(literal)) continue
    const courseTypes = new Map<string, ts.TypeNode>()
    for (const member of literal.members) {
      if (ts.isPropertySignature(member) && member.type) {
        const key = propertyName(member.name)
        if (key !== null) courseTypes.set(key, member.type)
      }
    }
    if (!courseTypes.has("basics")) continue

    const scenes: SceneDef[] = []
    for (const course of COURSES) {
      const courseType = courseTypes.get(course)
      if (!courseType) continue
      for (const member of sceneMembers(courseType)) {
        const scene = readScene(course, member, typeName, warnings, subjects)
        if (scene) scenes.push(scene)
      }
    }
    usecases.push({ name, typeName, scenes })
  }
  return { usecases, warnings }
}

function unwrap(node: ts.TypeNode): ts.TypeNode {
  let n = node
  while (ts.isParenthesizedTypeNode(n)) n = n.type
  return n
}

/** コースの型から、シーンの項目を取る。`{...} | Empty` は、型の文字の部分だけ。`Empty` などは、空 */
function sceneMembers(courseType: ts.TypeNode): ts.TypeElement[] {
  const t = unwrap(courseType)
  if (ts.isTypeLiteralNode(t)) return [...t.members]
  if (ts.isUnionTypeNode(t)) return t.types.flatMap((part) => sceneMembers(part))
  return []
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
  member: ts.TypeElement,
  typeName: string,
  warnings: string[],
  subjects: SubjectList
): SceneDef | null {
  const key = ts.isPropertySignature(member) ? propertyName(member.name) : null
  if (!ts.isPropertySignature(member) || key === null) {
    warnings.push(`${typeName}.${course}: シーンとして読めない項目を飛ばした`)
    return null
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
    from: tags.filter((t) => t.name === "from" && t.text !== "").map((t) => t.text),
    entities: member.type ? entitiesOf(member.type) : []
  }
}

/** シーンの引数（型の文字の項目）のうち、`@entity` の付いたもの */
function entitiesOf(paramType: ts.TypeNode): EntityRef[] {
  const t = unwrap(paramType)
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
