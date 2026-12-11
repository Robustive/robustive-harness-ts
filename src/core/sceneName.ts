import type { Subject } from "./model.js"

/**
 * 条件の切れ目。`GoogleOAuthの場合_…` も `アカウントがない場合_…` もあるので、`の` を含めず `場合_` で切る。
 * 条件の文字は、`場合` までを含める（線の文字として、そのまま読めるように）。
 */
const CONDITION_MARK = "場合_"

const SUBJECTS: readonly (readonly [string, Subject])[] = [
  ["ユーザは", "user"],
  ["システムは", "system"],
  ["サービスは", "service"]
]

export interface SceneName {
  /** 初めの `場合_` の、`_` より前（`アカウントがない場合`）。無ければ null */
  readonly condition: string | null
  /** 条件と `_` を除いた残り */
  readonly body: string
  readonly subject: Subject
}

/** シーンの名前を、条件と本体に分け、本体の頭から主語を取る（SPEC 4.1 節） */
export function splitSceneName(key: string): SceneName {
  const at = key.indexOf(CONDITION_MARK)
  const cut = at + CONDITION_MARK.length - 1
  const condition = at > 0 ? key.slice(0, cut) : null
  const body = at > 0 ? key.slice(cut + 1) : key
  const found = SUBJECTS.find(([prefix]) => body.startsWith(prefix))
  return { condition, body, subject: found ? found[1] : "unknown" }
}

/**
 * 主語の名前（本体の、初めの `は` より前。`PMOは会話に返事をする` → `PMO`）。`は` が無ければ null（SPEC 4.4.1 節）
 */
export function subjectNameOf(body: string): string | null {
  const at = body.indexOf("は")
  return at > 0 ? body.slice(0, at) : null
}

/** `SignInScenes` → `signIn`。型の名前が `Scenes` で終わらなければ null */
export function usecaseNameOf(typeName: string): string | null {
  const m = /^(.+)Scenes$/.exec(typeName)
  if (!m || m[1] === undefined) return null
  const stem = m[1]
  return stem.charAt(0).toLowerCase() + stem.slice(1)
}
