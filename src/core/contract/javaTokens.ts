/**
 * Java の文を、文字の並びとして、小さな字句に分ける（SPEC 4.11 節、8.7 節）。構文木は作らない。注釈（`//`、`/* … *\/`）は
 * 捨てる。文字のリテラル（`"…"`）は、値を持つ 1 つの字句に、文字（`'…'`）、テキストブロック（`"""…"""`）、数は、
 * 中身を持たない 1 つの字句にする（中の見かけを、名前や記号として読まない）。文の処理だけ（Node にも、コンパイラにも寄らない）
 */

export type JavaToken =
  | { readonly kind: "name"; readonly text: string; readonly line: number }
  | { readonly kind: "string"; readonly value: string; readonly line: number }
  /** 記号。1 文字ずつ（`::` は、`:` が 2 つ） */
  | { readonly kind: "punct"; readonly text: string; readonly line: number }
  /** 文字のリテラル、数、テキストブロック、閉じていない文字のリテラル */
  | { readonly kind: "other"; readonly line: number }

const NAME_START = /[\p{L}\p{Nl}$_]/u
const NAME_PART = /[\p{L}\p{Nl}\p{Nd}\p{Mn}\p{Mc}\p{Pc}$_]/u

const ESCAPES: Readonly<Record<string, string>> = {
  b: "\b",
  t: "\t",
  n: "\n",
  f: "\f",
  r: "\r",
  s: " ",
  '"': '"',
  "'": "'",
  "\\": "\\"
}

/** Java の文を、字句に分ける。行は 1 から数える */
export function javaTokens(text: string): JavaToken[] {
  const out: JavaToken[] = []
  let line = 1
  let i = 0
  const n = text.length
  while (i < n) {
    const ch = text[i] as string
    if (ch === "\n") {
      line++
      i++
      continue
    }
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === "/" && text[i + 1] === "/") {
      while (i < n && text[i] !== "\n") i++
      continue
    }
    if (ch === "/" && text[i + 1] === "*") {
      i += 2
      while (i < n && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") line++
        i++
      }
      i += 2
      continue
    }
    if (ch === '"' && text.startsWith('"""', i)) {
      const start = line
      i += 3
      while (i < n && !text.startsWith('"""', i)) {
        if (text[i] === "\\") i++
        else if (text[i] === "\n") line++
        i++
      }
      i += 3
      out.push({ kind: "other", line: start })
      continue
    }
    if (ch === '"' || ch === "'") {
      const start = line
      let value = ""
      let closed = false
      i++
      while (i < n) {
        const c = text[i] as string
        if (c === ch) {
          closed = true
          i++
          break
        }
        if (c === "\n") break
        if (c === "\\") {
          const e = text[i + 1] ?? ""
          if (e in ESCAPES) {
            value += ESCAPES[e]
            i += 2
          } else if (/[0-7]/.test(e)) {
            const m = /^[0-3]?[0-7]{1,2}|^[0-7]/.exec(text.slice(i + 1, i + 4)) as RegExpExecArray
            value += String.fromCharCode(parseInt(m[0], 8))
            i += 1 + m[0].length
          } else if (e === "u") {
            let j = i + 1
            while (text[j] === "u") j++
            const hex = text.slice(j, j + 4)
            value += /^[0-9a-fA-F]{4}$/.test(hex) ? String.fromCharCode(parseInt(hex, 16)) : ""
            i = j + 4
          } else {
            i += 2
          }
          continue
        }
        value += c
        i++
      }
      out.push(
        ch === '"' && closed
          ? { kind: "string", value, line: start }
          : { kind: "other", line: start }
      )
      continue
    }
    if (NAME_START.test(ch)) {
      let j = i + 1
      while (j < n && NAME_PART.test(text[j] as string)) j++
      out.push({ kind: "name", text: text.slice(i, j), line })
      i = j
      continue
    }
    if (/[0-9]/.test(ch)) {
      let j = i + 1
      while (j < n && /[0-9A-Za-z_.]/.test(text[j] as string)) j++
      out.push({ kind: "other", line })
      i = j
      continue
    }
    out.push({ kind: "punct", text: ch, line })
    i++
  }
  return out
}

/** 名前の字句か（text を渡せば、その名前か） */
export const isJavaName = (t: JavaToken | undefined, text?: string): boolean =>
  t !== undefined && t.kind === "name" && (text === undefined || t.text === text)

/** 記号の字句か */
export const isJavaPunct = (t: JavaToken | undefined, text: string): boolean =>
  t !== undefined && t.kind === "punct" && t.text === text

/**
 * Java の文の中で宣言しているクラスの名前（`class X`、`record X`、`interface X`、`enum X` の X。`X.class` の `class` は
 * 数えない）。注釈と文字のリテラルの中は、読まない（証拠の型の、足りない実装を探す。SPEC 8.7.1 節）
 */
export function declaredJavaClasses(text: string): Set<string> {
  const list = javaTokens(text)
  const out = new Set<string>()
  list.forEach((token, i) => {
    if (token.kind !== "name" || !["class", "record", "interface", "enum"].includes(token.text)) {
      return
    }
    if (isJavaPunct(list[i - 1], ".")) return
    const next = list[i + 1]
    if (next !== undefined && next.kind === "name") out.add(next.text)
  })
  return out
}
