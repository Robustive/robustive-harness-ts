/**
 * Java の名前の決まり（SPEC 8.7 節。docs/specifications/scaffold-java.md の 4 節）。定義を読む所が、言語をまたぐ名前を、
 * ここで確かめる。文の処理だけ（Node にも、コンパイラにも寄らない）
 */

/**
 * Java の予約の語（キーワード、リテラル、`_`）と、型や変数の名前に使えない、限られた識別子（`var`、`yield`、`record`、
 * `sealed`、`permits`）。名前は、シーンの record、項目（record の部品）、名前つきの型に、そのまま使われる
 */
export const JAVA_RESERVED_WORDS: ReadonlySet<string> = new Set([
  "abstract",
  "assert",
  "boolean",
  "break",
  "byte",
  "case",
  "catch",
  "char",
  "class",
  "const",
  "continue",
  "default",
  "do",
  "double",
  "else",
  "enum",
  "extends",
  "final",
  "finally",
  "float",
  "for",
  "goto",
  "if",
  "implements",
  "import",
  "instanceof",
  "int",
  "interface",
  "long",
  "native",
  "new",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "short",
  "static",
  "strictfp",
  "super",
  "switch",
  "synchronized",
  "this",
  "throw",
  "throws",
  "transient",
  "try",
  "void",
  "volatile",
  "while",
  "true",
  "false",
  "null",
  "_",
  "var",
  "yield",
  "record",
  "sealed",
  "permits"
])

/**
 * 応答の本文で、入口が足す名前（応答は、最後のシーンの引数を平らに並べ、これらを足す）。ゴールの項目に使うと、ぶつかる
 */
export const RESPONSE_RESERVED_NAMES: ReadonlySet<string> = new Set([
  "scene",
  "course",
  "directive",
  "meta",
  "deviceCredentials",
  "error"
])

/**
 * Java の識別子の形（`Character.isJavaIdentifierStart` / `isJavaIdentifierPart` に当たる文字の種類）。無視される制御の
 * 文字（`isIdentifierIgnorable`）は、許さない（見えない文字で、名前が分かれるため）
 */
const JAVA_IDENTIFIER = /^[\p{L}\p{Nl}\p{Sc}\p{Pc}][\p{L}\p{Nl}\p{Sc}\p{Pc}\p{Nd}\p{Mn}\p{Mc}]*$/u

/** 名前の問題（無ければ undefined）。NFC、Java の識別子、Java の予約の語の順に見る */
export function javaNameProblem(name: string): string | undefined {
  if (name.normalize("NFC") !== name) return "a name not in NFC"
  if (!JAVA_IDENTIFIER.test(name)) return "a name that is not a Java identifier"
  if (JAVA_RESERVED_WORDS.has(name)) return "a name that is a Java reserved word"
  return undefined
}

/** NFC だけを見る（Java に出さない名前。中立の形には載る） */
export function nfcProblem(name: string): string | undefined {
  return name.normalize("NFC") === name ? undefined : "a name not in NFC"
}

/**
 * record の部品に使えない名前（JLS 8.10.1: `Object` の、引数の無いメソッドと重なる名前）と、`equals`。
 * 名前つきの物の項目、シーンの引数の項目は、record の部品になる
 */
export const RECORD_METHOD_NAMES: ReadonlySet<string> = new Set([
  "clone",
  "equals",
  "finalize",
  "getClass",
  "hashCode",
  "notify",
  "notifyAll",
  "toString",
  "wait"
])

/** 項目の名前の問題（無ければ undefined）。Java の名前の問題に、record の持つメソッドとの重なりを足す */
export function fieldNameProblem(name: string): string | undefined {
  return (
    javaNameProblem(name) ??
    (RECORD_METHOD_NAMES.has(name) ? "a field name that clashes with a record method" : undefined)
  )
}

/**
 * Java のクラス、ファイル、パッケージの名前になる名前（ドメイン、ユースケース、名前つきの型、指示）の問題。Java の名前の
 * 問題に、ASCII でないことを足す（ファイル、クラス、パッケージの名前は、ASCII）
 */
export function classNameProblem(name: string): string | undefined {
  const ascii = [...name].every((ch) => (ch.codePointAt(0) as number) < 0x80)
  return javaNameProblem(name) ?? (ascii ? undefined : "a name that is not ASCII")
}

/**
 * Java のパッケージの名前（`prototype`、`com.example.app`）の問題（設定の `code.java.basePackage` と
 * `code.java.runtimePackage`）。点で区切った、ASCII の Java の識別子で、予約の語でないもの
 */
export function packageNameProblem(name: string): string | undefined {
  for (const part of name.split(".")) {
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(part)) return "not a Java package name"
    if (JAVA_RESERVED_WORDS.has(part)) return `contains a Java reserved word (${part})`
  }
  return undefined
}

/**
 * Java の、パッケージつきの型の名前（`prototype.domain.actors.Actor`）の問題（設定の `code.java.actorType`）。点で区切った、
 * ASCII の Java の識別子が 2 つ以上で、予約の語でないもの。型が本当にあるかは、見ない
 */
export function qualifiedTypeNameProblem(name: string): string | undefined {
  const parts = name.split(".")
  for (const part of parts) {
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(part)) return "not a Java type name with its package"
    if (JAVA_RESERVED_WORDS.has(part)) return `contains a Java reserved word (${part})`
  }
  if (parts.length < 2) return "not a Java type name with its package (no package)"
  return undefined
}
