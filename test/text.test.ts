import { describe, expect, it } from "vitest"
import { textWidth, wrapText } from "../src/core/text.js"

describe("text", () => {
  it("全角は文字の大きさ、半角はその半分と見積もる", () => {
    expect(textWidth("あい", 12)).toBe(24)
    expect(textWidth("ab", 12)).toBe(12)
    expect(textWidth("ｱ", 12)).toBe(6)
  })

  it("幅に収まるよう、文字の単位で折り返す", () => {
    expect(wrapText("あいうえお", 36, 12)).toEqual(["あいう", "えお"])
    expect(wrapText("abcあ", 24, 12)).toEqual(["abc", "あ"])
    expect(wrapText("", 36, 12)).toEqual([""])
  })
})
