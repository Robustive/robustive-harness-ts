/**
 * 文字の幅の見積もりと、折り返し（SPEC 6.1 節）。
 * 幅は、描く環境の字形に寄らない。言葉の切れ目は、実行環境の標準の機能（Intl.Segmenter）で見分けるので、
 * 同じ実行環境では、同じ入力から同じ結果になる（SPEC D-5）。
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

/** 言葉の切れ目を見分ける機能（実行環境の標準。SPEC 6.1 節） */
const segmenter = new Intl.Segmenter("ja", { granularity: "word" })

const isKatakanaWord = (s: string): boolean => /^[\u30a1-\u30fa\u30fc]+$/.test(s)
/** 1 文字の平仮名で、助詞でないもの（「入力さ|れ|た」の「れ」「た」のような、語尾の切れ端） */
const isKanaTail = (s: string): boolean => /^[\u3041-\u3096]$/.test(s) && !PARTICLES.has(s)
/** このあとで切ると読みやすい、助詞（SPEC 6.1 節） */
const PARTICLES = new Set(["は", "を", "が", "に", "の", "で", "と", "へ"])
/** このあとで切ると読みやすい、区切りの文字 */
const SEPARATORS = new Set(["、", "，", "_"])

/**
 * 文字を、行を切ってよい単位（言葉）に分ける。
 * - 言葉の切れ目は、Intl.Segmenter（日本語、言葉の単位）で見分ける
 * - 分けすぎる所は、つなぐ: カタカナの並びで、どちらかが 2 文字以下の所（「サイン|イン」「トーク|ン」「リ|ダイレクト」。
 *   「サインイン|ボタン」「アクセス|トークン」は、つながない）、1 文字の平仮名の語尾（「さ|れ|た」）
 * - 言葉でないもの（句読点、括弧など）は、閉じる側と区切りは前に、開く側は後ろにつなぐ。`_` は、その前の言葉につなぐ
 */
export function splitWords(text: string): string[] {
  return wordsOf(text).map((w) => w.text)
}

/** 行を切ってよい単位（言葉）と、そのあとが読みやすい切れ目（助詞、読点、`_` のあと）か */
interface Word {
  readonly text: string
  readonly goodBreakAfter: boolean
}

function wordsOf(text: string): Word[] {
  const raw: { text: string; word: boolean }[] = []
  for (const seg of segmenter.segment(text)) {
    // `_` は、区切りとして前につなぐ（「場合|_システム」を「場合_|システム」に）
    const parts = seg.segment.split(/(?<=_)/)
    for (const part of parts) raw.push({ text: part, word: seg.isWordLike === true })
  }
  const words: { text: string; goodBreakAfter: boolean }[] = []
  let pendingOpen = ""
  for (const { text: t, word } of raw) {
    const prev = words[words.length - 1]
    if (!word && /^[（(「『【［[{〈《]+$/.test(t)) {
      pendingOpen += t
      continue
    }
    const piece = pendingOpen + t
    pendingOpen = ""
    const particle = PARTICLES.has(t)
    const separator = SEPARATORS.has(Array.from(t).pop() ?? "")
    const joinPrev =
      prev !== undefined &&
      (!word ||
        t === "_" ||
        // 助詞は、前の言葉につなぐ（行の頭に、助詞を置かない）
        particle ||
        // カタカナの並びは、どちらかが 2 文字以下ならつなぐ（「サイン|イン」「トーク|ン」「リ|ダイレクト」）
        (isKatakanaWord(prev.text) &&
          isKatakanaWord(t) &&
          (Array.from(prev.text).length <= 2 || Array.from(t).length <= 2)) ||
        // 1 文字の平仮名の語尾は、前につなぐ（「入力さ|れ|た」）
        (isKanaTail(t) && !prev.goodBreakAfter))
    if (joinPrev && prev !== undefined) {
      words[words.length - 1] = {
        text: prev.text + piece,
        goodBreakAfter: particle || separator || (!word && prev.goodBreakAfter)
      }
    } else {
      words.push({ text: piece, goodBreakAfter: particle || separator })
    }
  }
  if (pendingOpen !== "") words.push({ text: pendingOpen, goodBreakAfter: false })
  return words
}

/**
 * 幅いっぱいまで詰めて、残りを次の行へ送ったときの行の数（行の数を決めるのに使う）。
 * trails は、単位の終わりの空白の幅（行の終わりに来たら、幅に数えない）
 */
function greedyLineCount(
  widths: readonly number[],
  trails: readonly number[],
  maxWidth: number
): number {
  let lines = 1
  let width = 0
  widths.forEach((w, i) => {
    if (width > 0 && width + w - (trails[i] ?? 0) > maxWidth) {
      lines++
      width = 0
    }
    width += w
  })
  return lines
}

/** 単位の終わりの空白（英語の文の、語の間。SPEC 4.10 節）。行の終わりでは、描かず、幅に数えない */
const trailingSpaces = (unit: string): string => /[ ]*$/.exec(unit)?.[0] ?? ""

/** 読みやすい切れ目（助詞、読点のあと）の、重みの値引き（文字の大きさに対する割合） */
const GOOD_BREAK_BONUS = 1.5

/**
 * 幅に収まるよう折り返す（SPEC 6.1 節）。
 * - 切る所は、言葉の切れ目だけ（splitWords）。1 つの言葉が幅より長いときだけ、その言葉を文字で切る
 * - 行の数は、言葉の単位で幅いっぱいまで詰めたときと同じに保ち、行の長さをそろえる
 * - いちばん長い行の幅から、読みやすい切れ目の値引きを引いた値が、最も小さい切り方を選ぶ。
 *   同じなら、行の長さの差が小さい方。それも同じなら、先に見つかる（前の行が短い）方
 */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  return wrapTextDetail(text, maxWidth, fontSize).lines
}

export interface Wrapped {
  readonly lines: string[]
  /** 幅より長い言葉を、途中で切ったか */
  readonly brokeWord: boolean
}

/** まとめた画面の名前の区切り（SPEC 5.1 節） */
const SLASH = " / "

/**
 * ` / ` でつないだ名前（まとめた画面。SPEC 5.1 節）の折り返し。
 * 画面の名前を、前から、幅に収まるだけ 1 行に詰める。` /` は行の終わりに残し、行の頭に `/` を置かない。
 * 1 つの画面の名前が幅に収まらないときだけ、その名前を、ふだんの決まりで折り返す
 */
function wrapSlashed(text: string, maxWidth: number, fontSize: number): Wrapped {
  const names = text.split(SLASH)
  const fits = (s: string): boolean => textWidth(s, fontSize) <= maxWidth
  const lines: string[] = []
  let brokeWord = false
  let current = ""
  names.forEach((name, i) => {
    const piece = i < names.length - 1 ? `${name} /` : name
    const joined = current === "" ? piece : `${current} ${piece}`
    if (fits(joined)) {
      current = joined
      return
    }
    if (current !== "") lines.push(current)
    if (fits(piece)) {
      current = piece
      return
    }
    const inner = wrapTextDetail(piece, maxWidth, fontSize)
    brokeWord ||= inner.brokeWord
    lines.push(...inner.lines.slice(0, -1))
    current = inner.lines[inner.lines.length - 1] ?? ""
  })
  if (current !== "") lines.push(current)
  return { lines, brokeWord }
}

/** wrapText の行と、言葉を途中で切ったか */
export function wrapTextDetail(text: string, maxWidth: number, fontSize: number): Wrapped {
  if (textWidth(text, fontSize) <= maxWidth) return { lines: [text], brokeWord: false }
  if (text.includes(SLASH)) return wrapSlashed(text, maxWidth, fontSize)
  // 切ってよい単位。幅より長い言葉は、文字に分ける（1 文字でも幅を超えれば、その文字だけの行）
  const units: string[] = []
  const goodAfter: boolean[] = []
  let brokeWord = false
  for (const { text: word, goodBreakAfter } of wordsOf(text)) {
    if (textWidth(word, fontSize) <= maxWidth) {
      units.push(word)
      goodAfter.push(goodBreakAfter)
      continue
    }
    brokeWord = true
    for (const ch of Array.from(word)) {
      units.push(ch)
      goodAfter.push(SEPARATORS.has(ch))
    }
  }
  const widths = units.map((u) => textWidth(u, fontSize))
  const trails = units.map((u) => textWidth(trailingSpaces(u), fontSize))
  const count = greedyLineCount(widths, trails, maxWidth)
  if (count <= 1) return { lines: [text], brokeWord }
  const limit = Math.max(maxWidth, ...widths.map((w, i) => w - (trails[i] ?? 0)))
  const prefix = [0]
  for (const w of widths) prefix.push((prefix[prefix.length - 1] ?? 0) + w)
  /** from から to の手前までを 1 行にしたときの幅（終わりの空白を除く） */
  const widthOf = (from: number, to: number): number =>
    (prefix[to] ?? 0) - (prefix[from] ?? 0) - (to > from ? (trails[to - 1] ?? 0) : 0)
  const n = units.length

  interface Candidate {
    readonly score: number
    readonly spread: number
    readonly breaks: number[]
  }
  const found: { best: Candidate | null } = { best: null }
  const breaks: number[] = []
  const search = (
    start: number,
    linesLeft: number,
    maxLine: number,
    minLine: number,
    bonus: number
  ): void => {
    if (linesLeft === 1) {
      const last = widthOf(start, n)
      if (last > limit) return
      const top = Math.max(maxLine, last)
      const score = top - bonus
      const spread = top - Math.min(minLine, last)
      const best = found.best
      if (best === null || score < best.score || (score === best.score && spread < best.spread)) {
        found.best = { score, spread, breaks: [...breaks] }
      }
      return
    }
    for (let end = start + 1; end <= n - (linesLeft - 1); end++) {
      const w = widthOf(start, end)
      if (w > limit) break
      // 残りが、残りの行に収まらないなら、まだ切れない
      if (widthOf(end, n) > limit * (linesLeft - 1)) continue
      breaks.push(end)
      const b = goodAfter[end - 1] === true ? fontSize * GOOD_BREAK_BONUS : 0
      search(end, linesLeft - 1, Math.max(maxLine, w), Math.min(minLine, w), bonus + b)
      breaks.pop()
    }
  }
  search(0, count, 0, Infinity, 0)
  const best = found.best
  if (best === null) return { lines: [text], brokeWord }
  const lines: string[] = []
  let from = 0
  for (const b of [...best.breaks, n]) {
    const line = units.slice(from, b).join("")
    lines.push(line.slice(0, line.length - trailingSpaces(line).length))
    from = b
  }
  return { lines, brokeWord }
}
