/**
 * 見本 1: 小さいもの。メモを書いて保存する。
 * `@robustive/robustive-ts` には寄らないので、`empty`、`withValues`、`Scenes` は、ここで宣言する。
 */
type Empty = Record<string, never>
const empty: Empty = {}
const withValues = <T extends object>(): T => ({}) as T
type Scenes = { basics: object; alternatives: object; goals: object }

export const SaveNoteScenes = {
  basics: {
    /** @boundary メモの画面 */
    ユーザは保存ボタンを押す: withValues<{ title: string; body: string }>(),
    /** @next システムは保存したことを知らせる */
    システムはメモを保存する: withValues<{
      /** @entity メモ */
      note: { title: string; body: string }
    }>()
  },
  alternatives: empty,
  goals: {
    システムは保存したことを知らせる: empty
  }
} satisfies Scenes
export type SaveNoteScenes = typeof SaveNoteScenes
