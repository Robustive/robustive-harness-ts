/**
 * Java の手で書く層の「まだ書いていない」の印（`throw new NotImplementedYet("<ドメイン>.<ユースケース>/<シーン>")`）を数える
 * （SPEC 8.7 節、8.4 節）。構文木は作らず、文字の並びとして読む: 注釈（`//`、`/* … *\/`）と、文字のリテラル（`"…"`、
 * `'…'`、`"""…"""`）の中の見かけは、数えない。文の処理だけ（Node にも、コンパイラにも寄らない）
 */
import { NOT_IMPLEMENTED, type NotImplementedMark } from "../scaffold.js"
import { JAVA_NOT_IMPLEMENTED } from "./javaWrite.js"

type Token =
  | { readonly kind: "name"; readonly text: string; readonly line: number }
  | { readonly kind: "string"; readonly value: string; readonly line: number }
  | { readonly kind: "punct"; readonly text: string; readonly line: number }
  /** 文字のリテラル、数、テキストブロック（印の引数にならないもの） */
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

/** Java の文を、印を探すのに要るだけの字句に分ける */
function tokens(text: string): Token[] {
  const out: Token[] = []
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

const isName = (t: Token | undefined, text?: string): boolean =>
  t !== undefined && t.kind === "name" && (text === undefined || t.text === text)
const isPunct = (t: Token | undefined, text: string): boolean =>
  t !== undefined && t.kind === "punct" && t.text === text

/**
 * 1 つの Java のファイルの中の印。`throw new NotImplementedYet("…")`（クラスの名前は、パッケージを付けた形でもよい）の、
 * 引数が文字のリテラル 1 つのものだけ。text は、TypeScript の印と同じ形（`NotImplementedYet: <文字>`）にして返す
 * （名前が定義に合うかは、見ない。pendingMarks が見る）。並びは、行の順
 */
export function javaNotImplementedMarks(file: string, text: string): NotImplementedMark[] {
  const list = tokens(text)
  const marks: NotImplementedMark[] = []
  for (let i = 0; i < list.length; i++) {
    const head = list[i]
    if (head === undefined || !isName(head, "throw") || !isName(list[i + 1], "new")) continue
    // クラスの名前（a.b.NotImplementedYet か NotImplementedYet）
    let j = i + 2
    if (!isName(list[j])) continue
    while (isPunct(list[j + 1], ".") && isName(list[j + 2])) j += 2
    const last = list[j]
    if (last === undefined || last.kind !== "name" || last.text !== JAVA_NOT_IMPLEMENTED) continue
    const arg = list[j + 2]
    if (!isPunct(list[j + 1], "(") || arg === undefined || arg.kind !== "string") continue
    if (!isPunct(list[j + 3], ")")) continue
    marks.push({ file, line: head.line, text: `${NOT_IMPLEMENTED}: ${arg.value}` })
  }
  return marks
}
