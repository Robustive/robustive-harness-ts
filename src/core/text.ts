/**
 * 文字の幅の見積もりと、折り返し（SPEC 6.1 節）。
 * 全角は文字の大きさ、半角はその半分と見積もる。描く環境の字形に寄らないので、同じ入力から同じ結果になる。
 */

/** 半角と見なす文字か（ASCII、ラテン 1、半角カナ） */
function isHalfWidth(codePoint: number): boolean {
  return codePoint <= 0xff || (codePoint >= 0xff61 && codePoint <= 0xff9f)
}

export function charWidth(ch: string, fontSize: number): number {
  const cp = ch.codePointAt(0) ?? 0
  return isHalfWidth(cp) ? fontSize / 2 : fontSize
}

export function textWidth(text: string, fontSize: number): number {
  let w = 0
  for (const ch of Array.from(text)) w += charWidth(ch, fontSize)
  return w
}

/**
 * 幅に収まるよう、文字の単位で折り返す（日本語は語の切れ目が無いので、どこでも切る）。
 * 1 文字でも幅を超えるときは、その文字だけの行にする。
 */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const lines: string[] = []
  let line = ""
  let width = 0
  for (const ch of Array.from(text)) {
    const w = charWidth(ch, fontSize)
    if (line !== "" && width + w > maxWidth) {
      lines.push(line)
      line = ""
      width = 0
    }
    line += ch
    width += w
  }
  if (line !== "" || lines.length === 0) lines.push(line)
  return lines
}
