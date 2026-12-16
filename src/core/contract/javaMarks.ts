/**
 * Java の手で書く層の「まだ書いていない」の印（`throw new NotImplementedYet("<ドメイン>.<ユースケース>.<コース>.<シーン>")`
 * と、入口の `throw new NotImplementedYet("<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>")`）を数える（SPEC 8.7 節、
 * 8.4 節）。構文木は作らず、文字の並びとして読む: 注釈（`//`、`/* … *\/`）と、文字のリテラル（`"…"`、
 * `'…'`、`"""…"""`）の中の見かけは、数えない（字句の分け方は javaTokens.ts。図の読み手と共有する）。文の処理だけ
 * （Node にも、コンパイラにも寄らない）
 */
import { NOT_IMPLEMENTED, type NotImplementedMark } from "../scaffold.js"
import { JAVA_NOT_IMPLEMENTED } from "./javaWrite.js"
import { isJavaName as isName, isJavaPunct as isPunct, javaTokens } from "./javaTokens.js"

/**
 * 1 つの Java のファイルの中の印。`throw new NotImplementedYet("…")`（クラスの名前は、パッケージを付けた形でもよい）の、
 * 引数が文字のリテラル 1 つのものだけ。text は、TypeScript の印と同じ形（`NotImplementedYet: <文字>`）にして返す
 * （名前が定義に合うかは、見ない。pendingMarks が見る）。並びは、行の順
 */
export function javaNotImplementedMarks(file: string, text: string): NotImplementedMark[] {
  const list = javaTokens(text)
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
