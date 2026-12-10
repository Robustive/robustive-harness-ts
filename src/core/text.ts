/**
 * 文字の幅の見積もりと、折り返し（SPEC 6.1 節）。
 * 描く環境の字形に寄らないので、同じ入力から同じ結果になる。
 */

/**
 * 半角の文字の幅の、文字の大きさに対する割合。
 * 描く字形（ヒラギノ角ゴの英数字は、文字の大きさの 0.6 から 0.7 ほど）より狭く見積もると、
 * 文字が升からはみ出すので、安全な側に取る
 */
export const HALF_WIDTH_RATIO = 0.75

/** 半角と見なす文字か（ASCII、ラテン 1、半角カナ） */
function isHalfWidth(codePoint: number): boolean {
  return codePoint <= 0xff || (codePoint >= 0xff61 && codePoint <= 0xff9f)
}

export function charWidth(ch: string, fontSize: number): number {
  const cp = ch.codePointAt(0) ?? 0
  return isHalfWidth(cp) ? fontSize * HALF_WIDTH_RATIO : fontSize
}

export function textWidth(text: string, fontSize: number): number {
  let w = 0
  for (const ch of Array.from(text)) w += charWidth(ch, fontSize)
  return w
}

/** 幅いっぱいまで詰めて、残りを次の行へ送る折り返し（行の数を決めるのに使う） */
function greedyLineCount(widths: readonly number[], maxWidth: number): number {
  let lines = 1
  let width = 0
  for (const w of widths) {
    if (width > 0 && width + w > maxWidth) {
      lines++
      width = 0
    }
    width += w
  }
  return lines
}

/** この文字の前では、行を切らない（小さい仮名、長音、句読点、閉じ括弧など） */
const NO_BREAK_BEFORE = new Set(
  Array.from(
    "ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶー〜、。，．,.・：；:;！？!?）」』】〕］｝〉》)]}"
  )
)
/** この文字のあとで切ると読みやすい（助詞、読点、`_`） */
const GOOD_BREAK_AFTER = new Set(Array.from("はをがにのでとへ、，_"))
const isAlnum = (ch: string): boolean => /^[A-Za-z0-9]$/.test(ch)
const isKatakana = (ch: string): boolean => /^[\u30a1-\u30fa\u30fc]$/.test(ch)

/**
 * chars[i - 1] と chars[i] の間で切るときの、足す重み（小さいほど良い）。
 * 切らない所は、とても重い（ほかに切る所が無いときだけ切る）。
 * 英数字の並びの途中は重く、カタカナの並びの途中は少し重い（語の途中なので）
 */
function breakCost(chars: readonly string[], i: number, fontSize: number): number {
  const prev = chars[i - 1] ?? ""
  const next = chars[i] ?? ""
  if (NO_BREAK_BEFORE.has(next)) return fontSize * 100
  if (isAlnum(prev) && isAlnum(next)) return fontSize * 3
  if (isKatakana(prev) && isKatakana(next)) return fontSize * 2
  if (GOOD_BREAK_AFTER.has(prev)) return -fontSize * 1.5
  return 0
}

export interface Wrapped {
  readonly lines: string[]
  /** 切った所の重みのうち、良くない所（語の途中、切らない文字の前）の和。0 なら、良くない所で切っていない */
  readonly badness: number
}

/**
 * 幅に収まるよう折り返す。行の数は、幅いっぱいまで詰めたときと同じに保ち、
 * いちばん長い行が短くなる所で切る（行の長さをそろえる。SPEC 6.1 節）。
 * 切る所は、いちばん長い行の幅と、切る所の重み（助詞や読点のあとは軽く、
 * 小さい仮名や長音などの前、英数字やカタカナの並びの途中は重い）の和が、最も小さいもの。
 * 和が同じなら、行の長さの差が小さいもの。それも同じなら、先に見つかる（前の行が短い）もの。
 * 1 文字でも幅を超えるときは、その文字だけの行にする。
 */
export function wrapTextScored(text: string, maxWidth: number, fontSize: number): Wrapped {
  const chars = Array.from(text)
  const widths = chars.map((ch) => charWidth(ch, fontSize))
  const count = greedyLineCount(widths, maxWidth)
  if (count <= 1) return { lines: [text], badness: 0 }
  // 1 文字で幅を超える文字があれば、幅の上限をその文字まで広げる（その文字だけの行を許す）
  const limit = Math.max(maxWidth, ...widths)
  const prefix = [0]
  for (const w of widths) prefix.push((prefix[prefix.length - 1] ?? 0) + w)
  const widthOf = (from: number, to: number): number => (prefix[to] ?? 0) - (prefix[from] ?? 0)
  const n = chars.length

  interface Candidate {
    readonly score: number
    readonly spread: number
    readonly badness: number
    readonly breaks: number[]
  }
  const found: { best: Candidate | null } = { best: null }
  const breaks: number[] = []
  const search = (
    start: number,
    linesLeft: number,
    maxLine: number,
    minLine: number,
    cost: number,
    badness: number
  ): void => {
    if (linesLeft === 1) {
      const last = widthOf(start, n)
      if (last > limit) return
      const score = Math.max(maxLine, last) + cost
      const spread = Math.max(maxLine, last) - Math.min(minLine, last)
      const best = found.best
      if (best === null || score < best.score || (score === best.score && spread < best.spread)) {
        found.best = { score, spread, badness, breaks: [...breaks] }
      }
      return
    }
    for (let end = start + 1; end <= n - (linesLeft - 1); end++) {
      const w = widthOf(start, end)
      if (w > limit) break
      // 残りが、残りの行に収まらないなら、まだ切れない
      if (widthOf(end, n) > limit * (linesLeft - 1)) continue
      const c = breakCost(chars, end, fontSize)
      breaks.push(end)
      search(
        end,
        linesLeft - 1,
        Math.max(maxLine, w),
        Math.min(minLine, w),
        cost + c,
        badness + Math.max(0, c)
      )
      breaks.pop()
    }
  }
  search(0, count, 0, Infinity, 0, 0)
  const best = found.best
  if (best === null) return { lines: [text], badness: 0 }
  const lines: string[] = []
  let from = 0
  for (const b of [...best.breaks, n]) {
    lines.push(chars.slice(from, b).join(""))
    from = b
  }
  return { lines, badness: best.badness }
}

/** 幅に収まるよう、行の長さをそろえて折り返す（wrapTextScored の行） */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  return wrapTextScored(text, maxWidth, fontSize).lines
}
