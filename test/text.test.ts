import { describe, expect, it } from "vitest"
import { splitWords, textWidth, wrapText, wrapTextDetail } from "../src/core/text.js"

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

  it("行の数は、言葉の単位で詰めたときと同じに保ち、行の長さをそろえる（SPEC 6.1 節）", () => {
    // 詰めると「東京都の大きな図 / 書館で本を読む」の形になる長さ。言葉の切れ目で、そろえて切る
    expect(wrapText("東京都の大きな図書館で本を読む", 96, 12)).toEqual([
      "東京都の大きな",
      "図書館で本を読む"
    ])
  })

  it("言葉の切れ目で切る。助詞や読点のあとを優先する（SPEC 6.1 節の例）", () => {
    expect(wrapText("システムはアカウントを確かめる", 120, 12)).toEqual([
      "システムは",
      "アカウントを確かめる"
    ])
    expect(wrapText("ユーザはサインインボタンを押下する", 116, 12)).toEqual([
      "ユーザはサインイン",
      "ボタンを押下する"
    ])
    expect(wrapText("サインインできない場合", 116, 12)).toEqual(["サインイン", "できない場合"])
    expect(wrapText("システムはセッションを開始する", 120, 12)).toEqual([
      "システムは",
      "セッションを開始する"
    ])
    expect(wrapText("アクセストークンが無効の場合", 116, 12)).toEqual([
      "アクセストークンが",
      "無効の場合"
    ])
  })

  it("分けすぎる所（短いカタカナの切れ端、1 文字の語尾）は、つなぐ。助詞は、前の言葉につなぐ", () => {
    expect(splitWords("サインインできない場合")).toEqual(["サインイン", "でき", "ない", "場合"])
    expect(splitWords("ユーザはサインインボタンを押下する")).toEqual([
      "ユーザは",
      "サインイン",
      "ボタンを",
      "押下",
      "する"
    ])
    expect(splitWords("Googleからリダイレクトされた場合")).toContain("リダイレクトされた")
  })

  it("句読点、括弧は、言葉につなぐ（行の頭に、閉じ括弧や読点を置かない）", () => {
    expect(splitWords("（元の画面）")).toEqual(["（元の", "画面）"])
    for (const word of splitWords("あれは、これです")) expect(word.startsWith("、")).toBe(false)
  })

  it("1 つの言葉が幅より長いときだけ、言葉の途中で切る", () => {
    expect(wrapTextDetail("システムはGoogleOAuthを行う", 120, 12)).toEqual({
      lines: ["システムは", "GoogleOAuthを", "行う"],
      brokeWord: false
    })
    expect(wrapTextDetail("subscription", 72, 12).brokeWord).toBe(true)
  })

  it("1 文字でも幅を超えるときは、その文字だけの行にする", () => {
    expect(wrapText("あい", 6, 12)).toEqual(["あ", "い"])
  })

  it("同じ入力からは、同じ結果", () => {
    const text = "リフレッシュトークンが有効な場合_システムはアクセストークンを発行する"
    expect(wrapText(text, 96, 12)).toEqual(wrapText(text, 96, 12))
  })
})

describe("まとめた画面の名前の折り返し（SPEC 5.1 節）", () => {
  it("` / ` の所で切り、` /` は行の終わりに残す。行の頭に / を置かない", () => {
    const lines = wrapText("組織 / 品物 / プロジェクト / プロジェクトの設定", 120, 12)
    expect(lines).toEqual(["組織 / 品物 /", "プロジェクト /", "プロジェクトの設定"])
    for (const line of lines) {
      expect(line.startsWith("/")).toBe(false)
      expect(line.endsWith(" ")).toBe(false)
    }
  })

  it("幅に収まれば、1 行のまま", () => {
    expect(wrapText("カート / 品物", 120, 12)).toEqual(["カート / 品物"])
  })
})
