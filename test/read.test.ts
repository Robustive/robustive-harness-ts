import { describe, expect, it } from "vitest"
import { parseScenesSource } from "../src/read/scenes.js"

const SOURCE = `
type Empty = Record<string, never>

/** 見本 */
export type SignInScenes = {
  basics: {
    /**
     * @actor 来訪者
     * @boundary サインイン
     */
    ユーザはサインインボタンを押下する: Empty
    GoogleOAuthの場合_システムはGoogleOAuthを行う: {
      /** @entity アカウント */
      account: { id: string }
      /** @entity */
      session: string
      sub: string
    }
  }
  alternatives:
    | {
        /** @from GoogleOAuthの場合_システムはGoogleOAuthを行う */
        アカウントがない場合_サービスはアカウントを発行する: Empty
      }
    | Empty
  goals: {
    /**
     * @boundary トップ
     * @from GoogleOAuthの場合_システムはGoogleOAuthを行う
     * @from アカウントがない場合_サービスはアカウントを発行する
     */
    システムはトップページを表示する: Empty
    名前に主語が無い: Empty
  }
}

export type SignOutScenes = {
  basics: { ユーザはサインアウトする: Empty }
  alternatives: Empty
  goals: Empty
}

type NotScenes = { basics: { a: Empty } }
type OtherThing = { foo: string }
`

describe("parseScenesSource", () => {
  const { usecases, warnings } = parseScenesSource("signIn.ts", SOURCE)

  it("1 つのファイルの、Scenes の型を、書かれた順にすべて取る", () => {
    expect(usecases.map((u) => [u.typeName, u.name])).toEqual([
      ["SignInScenes", "signIn"],
      ["SignOutScenes", "signOut"],
      ["NotScenes", "not"]
    ])
    expect(warnings).toEqual([])
  })

  it("3 つのコースのシーンを、basics、alternatives、goals の順と、書かれた順で取る", () => {
    const signIn = usecases[0]!
    expect(signIn.scenes.map((s) => `${s.course}/${s.key}`)).toEqual([
      "basics/ユーザはサインインボタンを押下する",
      "basics/GoogleOAuthの場合_システムはGoogleOAuthを行う",
      "alternatives/アカウントがない場合_サービスはアカウントを発行する",
      "goals/システムはトップページを表示する",
      "goals/名前に主語が無い"
    ])
  })

  it("条件（初めの 場合_ の _ より前）と本体、主語を切り分ける", () => {
    const s = usecases[0]!.scenes
    expect(s.map((x) => [x.condition, x.body, x.subject])).toEqual([
      [null, "ユーザはサインインボタンを押下する", "user"],
      ["GoogleOAuthの場合", "システムはGoogleOAuthを行う", "system"],
      ["アカウントがない場合", "サービスはアカウントを発行する", "service"],
      [null, "システムはトップページを表示する", "system"],
      [null, "名前に主語が無い", "unknown"]
    ])
  })

  it("JSDoc の @actor、@boundary、@from（複数）と、引数の @entity を取る", () => {
    const [user, oauth, , top] = usecases[0]!.scenes
    expect(user!.actor).toBe("来訪者")
    expect(user!.boundary).toBe("サインイン")
    expect(oauth!.entities).toEqual([
      { name: "アカウント", param: "account" },
      { name: "session", param: "session" }
    ])
    expect(top!.boundary).toBe("トップ")
    expect(top!.from).toEqual([
      "GoogleOAuthの場合_システムはGoogleOAuthを行う",
      "アカウントがない場合_サービスはアカウントを発行する"
    ])
  })

  it("alternatives: Empty や goals: Empty は、空のコースとして読む", () => {
    expect(usecases[1]!.scenes.map((s) => s.course)).toEqual(["basics"])
  })

  it("Scenes の型が無ければ、空", () => {
    expect(parseScenesSource("x.ts", "export type A = { basics: {} }").usecases).toEqual([])
  })
})
