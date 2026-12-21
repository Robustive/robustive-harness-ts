/**
 * Java を書く所の小さな道具: Java の文字、javadoc、import、行の折り返し（google-java-format の形に寄せる）。
 *
 * 生成物（生成のフォルダ）は、整形の検査（Spotless など）の対象の外に置く前提で、ここで決めた形のまま置く。骨組み（手で書く
 * フォルダ）は、整形の検査に通る形で出す（骨組みの形は限られているので、google-java-format の折り返しを、その形の分だけ真似る）。
 * 文の処理だけ（Node にも、コンパイラにも寄らない）
 */

/** google-java-format の行の幅（文字の数。UTF-16 の単位で数える） */
export const MAX_WIDTH = 100

/** Java の文字のリテラル（`"…"`） */
export function javaString(text: string): string {
  let out = '"'
  for (const ch of text) {
    const code = ch.codePointAt(0) as number
    if (ch === '"') out += '\\"'
    else if (ch === "\\") out += "\\\\"
    else if (ch === "\n") out += "\\n"
    else if (ch === "\r") out += "\\r"
    else if (ch === "\t") out += "\\t"
    else if (code < 0x20 || code === 0x7f) out += `\\u${code.toString(16).padStart(4, "0")}`
    else out += ch
  }
  return `${out}"`
}

/**
 * 定義の説明を、javadoc の中に置ける文字にする。javadoc を閉じる `*\/`、Java が注釈の中でも読む `\u`、HTML の `<`、`>`、`&`、
 * javadoc の札 `@` を、文字の参照にする（中身は変えない）
 */
export function docText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/@/g, "&#64;")
    .replace(/\\/g, "&#92;")
    .replace(/\*\//g, "*&#47;")
}

/**
 * javadoc（`/** … *\/`）の行。1 行に収まれば 1 行にする。`lines` は、そのまま置く行（段落の区切りは、空の行）。
 * 説明は、docText を通してから渡す
 */
export function javadoc(indent: string, lines: readonly string[]): string[] {
  const body = lines.flatMap((line) => line.split("\n")).map((line) => line.trimEnd())
  while (body.length > 0 && body[body.length - 1] === "") body.pop()
  if (body.length === 0) return []
  if (body.length === 1) {
    const one = `${indent}/** ${body[0] ?? ""} */`
    if (one.length <= MAX_WIDTH) return [one]
  }
  return [
    `${indent}/**`,
    ...body.map((line) => (line === "" ? `${indent} *` : `${indent} * ${line}`)),
    `${indent} */`
  ]
}

/** 説明と、`@param` の並びから、javadoc の行を作る（どちらも無ければ空） */
export function docWithParams(
  indent: string,
  description: string | undefined,
  params: readonly { readonly name: string; readonly description: string }[]
): string[] {
  const lines: string[] = []
  if (description !== undefined) lines.push(...docText(description).split("\n"))
  if (params.length > 0) {
    if (lines.length > 0) lines.push("")
    for (const param of params) {
      const [first, ...rest] = docText(param.description).split("\n")
      lines.push(`@param ${param.name} ${first ?? ""}`, ...rest.map((line) => `    ${line}`))
    }
  }
  return javadoc(indent, lines)
}

/** 先頭を大文字にする（`chatMaster` → `ChatMaster`） */
export function capitalize(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** 暗に読み込まれる、java.lang の名前のうち、生成物が使うもの（同じ名前の型を import しない） */
const JAVA_LANG_NAMES = new Set([
  "Boolean",
  "Exception",
  "IllegalStateException",
  "Long",
  "Object",
  "Override",
  "String"
])

/**
 * 1 つのファイルの import。同じ単純な名前が、別の型、ファイルの中で宣言する型、java.lang の名前と重なるときは、import せずに、
 * 完全な名前で書く（黙って取り違えない）
 */
export class Imports {
  private readonly bySimple = new Map<string, string>()
  /** 使った型の、単純な名前（完全な名前で書いたものも。名前のぶつかりを見るため） */
  readonly used = new Set<string>()

  constructor(
    /** このファイルのパッケージ（同じパッケージの型は、import しない） */
    private readonly pkg: string,
    /** このファイルの中で宣言する型の、単純な名前 */
    private readonly declared: ReadonlySet<string>,
    /** このファイルの、いちばん外の型の完全な名前（自分を指すときは、単純な名前） */
    private readonly self?: string
  ) {}

  /** 完全な名前の型を使う。書く名前（単純な名前か、完全な名前）を返す */
  use(fqn: string): string {
    const dot = fqn.lastIndexOf(".")
    const simple = fqn.slice(dot + 1)
    this.used.add(simple)
    if (fqn === this.self) return simple
    if (this.declared.has(simple) || JAVA_LANG_NAMES.has(simple)) return fqn
    const taken = this.bySimple.get(simple)
    if (taken !== undefined && taken !== fqn) return fqn
    this.bySimple.set(simple, fqn)
    return simple
  }

  /** import の行（google-java-format の順: 完全な名前の、文字の順） */
  lines(): string[] {
    return [...this.bySimple.values()]
      .filter((fqn) => fqn.slice(0, fqn.lastIndexOf(".")) !== this.pkg)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      .map((fqn) => `import ${fqn};`)
  }
}

/** ファイルの全体（頭の注釈、パッケージ、import、本体）。終わりに改行を 1 つ */
export function javaFile(
  head: readonly string[],
  pkg: string,
  imports: readonly string[],
  body: readonly string[]
): string {
  const lines = [...head, `package ${pkg};`, ""]
  if (imports.length > 0) lines.push(...imports, "")
  lines.push(...body)
  return `${lines.join("\n")}\n`
}

/**
 * 呼び出しか宣言の、`頭(並び)尾` を、google-java-format の形で折り返す:
 * 1. 1 行に収まれば、1 行
 * 2. `頭(` のあとで折り、並びを、字下げを 4 足した 1 行に置く（`)尾` も同じ行）
 * 3. それでも収まらなければ、並びを 1 つずつの行にする
 */
export function wrapCall(
  indent: string,
  head: string,
  items: readonly string[],
  tail: string
): string[] {
  const one = `${indent}${head}(${items.join(", ")})${tail}`
  if (one.length <= MAX_WIDTH || items.length === 0) return [one]
  const inner = `${indent}    `
  const second = `${inner}${items.join(", ")})${tail}`
  if (second.length <= MAX_WIDTH) return [`${indent}${head}(`, second]
  return [
    `${indent}${head}(`,
    ...items.map((item, i) =>
      i === items.length - 1 ? `${inner}${item})${tail}` : `${inner}${item},`
    )
  ]
}
