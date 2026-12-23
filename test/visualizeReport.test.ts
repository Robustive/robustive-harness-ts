import { describe, expect, it } from "vitest"
import { environmentHeading, formatVisualize } from "../src/core/index.js"

// visualize の言う文と、environment の見出し（visualize-update-check.md の 1.1、config-file.md の environment の節）

const NOTICE =
  '[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)'

describe("formatVisualize", () => {
  it("ドメインごとの木。ドメインもユースケースも名前の順。分かれた図は、図の数だけ並び、数はファイルの数", () => {
    const text = formatVisualize([
      {
        domain: "messaging",
        usecase: "send",
        label: "gen",
        paths: ["d/messaging/send.robustive.svg"]
      },
      {
        domain: "account",
        usecase: "viewPublicProfile",
        label: "exists",
        paths: [
          "d/account/viewPublicProfile.ユーザは開く.robustive.svg",
          "d/account/viewPublicProfile.ユーザは閉じる.robustive.svg"
        ]
      },
      {
        domain: "account",
        usecase: "signIn",
        label: "exists",
        paths: ["d/account/signIn.robustive.svg"]
      }
    ])
    expect(text).toBe(
      [
        "account",
        "  ├─ signIn",
        "  │     [exists]: d/account/signIn.robustive.svg",
        "  └─ viewPublicProfile",
        "        [exists]: d/account/viewPublicProfile.ユーザは開く.robustive.svg",
        "        [exists]: d/account/viewPublicProfile.ユーザは閉じる.robustive.svg",
        "",
        "messaging",
        "  └─ send",
        "        [gen]: d/messaging/send.robustive.svg",
        "",
        "[gen] 1, [exists] 3",
        NOTICE,
        ""
      ].join("\n")
    )
  })

  it("ドメインが無ければ、木の 1 段めを省く。[exists] が無ければ、INFO は出さない", () => {
    expect(
      formatVisualize([
        { domain: null, usecase: "order", label: "gen", paths: ["d/order.robustive.svg"] },
        { domain: null, usecase: "cart", label: "gen", paths: ["d/cart.robustive.svg"] }
      ])
    ).toBe(
      [
        "  ├─ cart",
        "  │     [gen]: d/cart.robustive.svg",
        "  └─ order",
        "        [gen]: d/order.robustive.svg",
        "",
        "[gen] 2, [exists] 0",
        ""
      ].join("\n")
    )
  })

  it("シナリオが無ければ、数の行だけ", () => {
    expect(formatVisualize([])).toBe("[gen] 0, [exists] 0\n")
  })

  it("色: scaffold と同じ色のラベルと、道のリンク", () => {
    const text = formatVisualize(
      [{ domain: "a", usecase: "u", label: "exists", paths: ["d/u.robustive.svg"] }],
      { color: true, url: (p) => `file:///x/${p}` }
    )
    expect(text).toContain(
      "\u001b[90m[exists]\u001b[0m: \u001b]8;;file:///x/d/u.robustive.svg\u001b\\d/u.robustive.svg\u001b]8;;\u001b\\"
    )
    expect(text).toContain("\u001b[32m[gen]\u001b[0m 0, \u001b[90m[exists]\u001b[0m 1\n")
    expect(text).toContain("\u001b[90m[INFO]\u001b[0m: Scenarios that already have diagrams")
  })
})

describe("environmentHeading", () => {
  it("見出しのあとに空行。2 つめからは、前にも空行", () => {
    expect(environmentHeading("web", true)).toBe("# environment: web\n\n")
    expect(environmentHeading("mobile", false)).toBe("\n# environment: mobile\n\n")
  })
})
