import ts from "typescript"
import { COURSES, type EntityRef, type UsecaseDef } from "../core/model.js"
import type { Project } from "./project.js"
import { findDefinitions, sceneNodesOf } from "./scenes.js"

/** 引数の型をたどる深さの上限（引数の項目を 1 段目と数える。SPEC 4.5 節） */
export const MAX_ENTITY_DEPTH = 4

export interface TypeEntitiesResult {
  /** ユースケースの名前から、シーンの鍵と、型から読んだエンティティ（定義の順） */
  readonly entities: ReadonlyMap<string, readonly { scene: string; entity: EntityRef }[]>
  readonly warnings: readonly string[]
}

function entityTag(node: ts.Node): string | null {
  for (const tag of ts.getJSDocTags(node)) {
    if (tag.tagName.text !== "entity") continue
    const comment = ts.getTextOfJSDocComment(tag.comment) ?? ""
    return (comment.split(/\r?\n/)[0] ?? "").trim()
  }
  return null
}

/**
 * Scenes のファイルの、シーンの引数の型を、検査器でたどり、宣言の JSDoc に `@entity [名前]` がある型を拾う（SPEC 4.5 節）。
 * 配列、`| null`、入れ子の入れ物（ライブラリでない型の項目）の中まで、MAX_ENTITY_DEPTH 段まで。
 * 引数に直に `@entity` が付いた項目は、構文で読んでいるので、ここでは飛ばす。
 */
export function readTypeEntities(
  project: Project,
  scenesFile: string,
  usecases: readonly UsecaseDef[]
): TypeEntitiesResult {
  const warnings: string[] = []
  const entities = new Map<string, { scene: string; entity: EntityRef }[]>()
  const found = project.find(scenesFile)
  if (!found) {
    if (usecases.length > 0) {
      warnings.push(
        `${scenesFile}: not included in --project, so @entity on type declarations is not read`
      )
    }
    return { entities, warnings }
  }
  const { sourceFile, checker } = found

  /** 型から、印のある型を拾う */
  const walk = (type: ts.Type, depth: number, seen: Set<ts.Type>, out: string[]): void => {
    if (depth > MAX_ENTITY_DEPTH || seen.has(type)) return
    seen.add(type)
    for (const symbol of [type.aliasSymbol, type.getSymbol()]) {
      for (const decl of symbol?.declarations ?? []) {
        const tag = entityTag(decl)
        if (tag !== null && symbol) {
          const name = tag !== "" ? tag : symbol.name
          if (!out.includes(name)) out.push(name)
          return
        }
      }
    }
    if (type.isUnion() || type.isIntersection()) {
      for (const part of type.types) walk(part, depth, seen, out)
      return
    }
    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      for (const arg of checker.getTypeArguments(type as ts.TypeReference)) {
        walk(arg, depth, seen, out)
      }
      return
    }
    if (!(type.flags & ts.TypeFlags.Object)) return
    // ライブラリの型（Date、Map など）の中へは降りない
    const decls = type.getSymbol()?.declarations ?? []
    if (decls.some((d) => project.isLibrary(d.getSourceFile()))) return
    for (const prop of type.getProperties()) {
      walk(checker.getTypeOfSymbol(prop), depth + 1, seen, out)
    }
  }

  const { definitions } = findDefinitions(sourceFile)
  for (const usecase of usecases) {
    const definition = definitions.find((d) => d.typeName === usecase.typeName)
    if (!definition) continue
    const list: { scene: string; entity: EntityRef }[] = []
    for (const course of COURSES) {
      const courseNode = definition.courses.get(course)
      if (!courseNode) continue
      for (const { key: scene, value } of sceneNodesOf(courseNode, () => {})) {
        // 引数の型は、`withValues<T>()` の T（構文から取る。withValues の宣言を引けなくても読める）
        if (value.kind !== "withValues") continue
        if (!usecase.scenes.some((s) => s.course === course && s.key === scene)) continue
        const paramType = checker.getTypeFromTypeNode(value.params)
        for (const param of paramType.getProperties()) {
          // 引数に直に付いた `@entity` は、構文で読み済み
          if ((param.declarations ?? []).some((d) => entityTag(d) !== null)) continue
          const names: string[] = []
          walk(checker.getTypeOfSymbol(param), 1, new Set(), names)
          for (const name of names) {
            if (!list.some((x) => x.scene === scene && x.entity.name === name)) {
              list.push({ scene, entity: { name, param: param.name } })
            }
          }
        }
      }
    }
    entities.set(usecase.name, list)
  }
  return { entities, warnings }
}
