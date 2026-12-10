/**
 * 見本 1: 小さいもの。メモを書いて保存する。
 * `@robustive/robustive-ts` には寄らないので、`Empty` は、ここで宣言する。
 */
type Empty = Record<string, never>

export type SaveNoteScenes = {
  basics: {
    /** @boundary メモの画面 */
    ユーザは保存ボタンを押す: { title: string; body: string }
    システムはメモを保存する: {
      /** @entity メモ */
      note: { title: string; body: string }
    }
  }
  alternatives: Empty
  goals: {
    /** @from システムはメモを保存する */
    システムは保存したことを知らせる: Empty
  }
}
