/** 拡張の側と、画面の側の間で、やりとりする知らせ */

/** 拡張から画面へ: 文書の今の文 */
export type ToWebview = { readonly type: "update"; readonly text: string }

/** 画面から拡張へ: 用意ができた、文書を置き換える文、知らせる誤り */
export type ToExtension =
  | { readonly type: "ready" }
  | { readonly type: "edit"; readonly text: string }
  | { readonly type: "error"; readonly text: string }

export function isToExtension(v: unknown): v is ToExtension {
  if (typeof v !== "object" || v === null) return false
  const m = v as { type?: unknown; text?: unknown }
  if (m.type === "ready") return true
  return (m.type === "edit" || m.type === "error") && typeof m.text === "string"
}

export function isToWebview(v: unknown): v is ToWebview {
  if (typeof v !== "object" || v === null) return false
  const m = v as { type?: unknown; text?: unknown }
  return m.type === "update" && typeof m.text === "string"
}
