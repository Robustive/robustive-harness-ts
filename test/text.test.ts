import { describe, expect, it } from "vitest"
import { textWidth, wrapText } from "../src/core/text.js"

describe("text", () => {
  it("全角は文字の大きさ、半角はその 0.75 倍と見積もる（描く字形より狭くしない）", () => {
    expect(textWidth("あい", 12)).toBe(24)
    expect(textWidth("ab", 12)).toBe(18)
    expect(textWidth("ｱ", 12)).toBe(9)
  })

  it("収まる文字は、1 行のまま", () => {
    expect(wrapText("あいうえお", 60, 12)).toEqual(["あいうえお"])
    expect(wrapText("", 36, 12)).toEqual([""])
  })

  it("行の数は、詰めたときと同じに保ち、行の長さをそろえる（SPEC 6.1 節）", () => {
    // 詰めると「あいうえおかき / くけこ」。そろえると、5 文字ずつ
    expect(wrapText("あいうえおかきくけこ", 96, 12)).toEqual(["あいうえお", "かきくけこ"])
    // 詰めると「システムはアカウントを確 / かめる」。助詞のあとで、そろえて切る
    expect(wrapText("システムはアカウントを確かめる", 144, 12)).toEqual([
      "システムは",
      "アカウントを確かめる"
    ])
  })

  it("助詞や読点のあとを優先して切る", () => {
    expect(wrapText("アクセストークンが無効の場合", 108, 12)).toEqual([
      "アクセストークンが",
      "無効の場合"
    ])
    expect(wrapText("サインインできない場合", 108, 12)).toEqual(["サインインで", "きない場合"])
  })

  it("小さい仮名、長音、句読点、閉じ括弧の前では切らない", () => {
    expect(wrapText("あいうえっお", 48, 12)).toEqual(["あいう", "えっお"])
    expect(wrapText("あいうえーお", 48, 12)).toEqual(["あいう", "えーお"])
    expect(wrapText("あいうえ、お", 48, 12)).toEqual(["あいう", "え、お"])
    expect(wrapText("あいうえ）お", 48, 12)).toEqual(["あいう", "え）お"])
  })

  it("英数字の並びの途中は、なるべく切らない", () => {
    expect(wrapText("あいうえGoogle", 96, 12)).toEqual(["あいうえ", "Google"])
  })

  it("1 文字でも幅を超えるときは、その文字だけの行にする", () => {
    expect(wrapText("あい", 6, 12)).toEqual(["あ", "い"])
  })

  it("同じ入力からは、同じ結果", () => {
    const text = "リフレッシュトークンが有効な場合_システムはアクセストークンを発行する"
    expect(wrapText(text, 96, 12)).toEqual(wrapText(text, 96, 12))
  })
})
