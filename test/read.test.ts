import { describe, expect, it } from "vitest"
import { parseScenesSource } from "../src/read/scenes.js"

const SOURCE = `
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** 見本 */
export const SignInScenes = {
  basics: {
    /**
     * @actor 来訪者
     * @boundary サインイン
     */
    ユーザはサインインボタンを押下する: empty,
    /**
     * @next アカウントがない場合_サービスはアカウントを発行する
     * @next システムはトップページを表示する
     */
    GoogleOAuthの場合_システムはGoogleOAuthを行う: withValues<{
      /** @entity アカウント */
      account: { id: string }
      /** @entity */
      session: string
      sub: string
    }>()
  },
  alternatives: {
    /** @next システムはトップページを表示する */
    アカウントがない場合_サービスはアカウントを発行する: empty
  },
  goals: {
    /** @boundary トップ */
    システムはトップページを表示する: empty,
    名前に主語が無い: empty
  }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes

export const SignOutScenes = {
  basics: { ユーザはサインアウトする: empty },
  alternatives: empty,
  goals: empty
} satisfies Scenes
export type SignOutScenes = typeof SignOutScenes

const NotScenes = { basics: { a: empty } } satisfies Scenes
type NotScenes = typeof NotScenes
type OtherThing = { foo: string }
`

describe("parseScenesSource", () => {
  const { usecases, warnings } = parseScenesSource("signIn.ts", SOURCE)

  it("1 つのファイルの、Scenes の定義を、書かれた順にすべて取る", () => {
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
      ["アカウントがない場合", "サービスはアカウントを発行する", "actor"],
      [null, "システムはトップページを表示する", "system"],
      [null, "名前に主語が無い", "unknown"]
    ])
  })

  it("JSDoc の @actor、@boundary、@next（複数）と、引数の @entity を取る", () => {
    const [user, oauth, , top] = usecases[0]!.scenes
    expect(user!.actor).toBe("来訪者")
    expect(user!.boundary).toBe("サインイン")
    expect(oauth!.entities).toEqual([
      { name: "アカウント", param: "account" },
      { name: "session", param: "session" }
    ])
    expect(top!.boundary).toBe("トップ")
    expect(oauth!.next).toEqual([
      "アカウントがない場合_サービスはアカウントを発行する",
      "システムはトップページを表示する"
    ])
    expect(top!.next).toEqual([])
    expect(top!.from).toBeUndefined()
  })

  it("alternatives: empty や goals: empty は、空のコースとして読む", () => {
    expect(usecases[1]!.scenes.map((s) => s.course)).toEqual(["basics"])
  })

  it("Scenes の定義が無ければ、空", () => {
    const r = parseScenesSource("x.ts", "export const A = { basics: {} }")
    expect(r.usecases).toEqual([])
    expect(r.typeForms).toEqual([])
  })
})

/** 1 つの定義を読む（警告も返す） */
const readOne = (text: string) => {
  const r = parseScenesSource("x.ts", text)
  return { usecase: r.usecases[0], warnings: r.warnings, typeForms: r.typeForms }
}

describe("値で書く形の読み方（SPEC 4.1 節）", () => {
  it("うしろの satisfies、as const、括弧を外して読む", () => {
    const body = `{
  basics: { ユーザは押す: empty },
  alternatives: empty,
  goals: { システムは出す: empty }
}`
    for (const value of [
      `${body} satisfies Scenes`,
      `${body} as const`,
      `${body} as const satisfies Scenes`,
      `(${body}) satisfies Scenes`,
      `(${body} as const)`
    ]) {
      const { usecase, warnings } = readOne(
        `export const OrderScenes = ${value}\nexport type OrderScenes = typeof OrderScenes\n`
      )
      expect(usecase?.typeName, value).toBe("OrderScenes")
      expect(
        usecase?.scenes.map((s) => `${s.course}/${s.key}`),
        value
      ).toEqual(["basics/ユーザは押す", "goals/システムは出す"])
      expect(warnings, value).toEqual([])
    }
  })

  it("括弧を外す: 値のまわりの括弧と、コースのまわりの括弧", () => {
    const { usecase, warnings } = readOne(`export const OrderScenes = ({
  basics: ({ ユーザは押す: (empty) }),
  alternatives: (empty),
  goals: { システムは出す: (withValues<{ id: string }>()) }
}) satisfies Scenes
`)
    expect(usecase?.scenes.map((s) => s.key)).toEqual(["ユーザは押す", "システムは出す"])
    expect(warnings).toEqual([])
  })

  it("コースが empty なら、シーンは無い", () => {
    const { usecase, warnings } = readOne(`export const OrderScenes = {
  basics: { ユーザは押す: empty },
  alternatives: empty,
  goals: empty
} satisfies Scenes
`)
    expect(usecase?.scenes.map((s) => s.course)).toEqual(["basics"])
    expect(warnings).toEqual([])
  })

  it("コースが、物の文字でも empty でもない式なら、警告して、シーンの無いコースとして読む", () => {
    const { usecase, warnings } = readOne(`const more = { システムは断る: empty }
export const OrderScenes = {
  basics: { ユーザは押す: empty },
  alternatives: more,
  goals: { システムは出す: empty }
} satisfies Scenes
`)
    expect(usecase?.scenes.map((s) => `${s.course}/${s.key}`)).toEqual([
      "basics/ユーザは押す",
      "goals/システムは出す"
    ])
    expect(warnings).toEqual([
      "OrderScenes.alternatives: the course value is neither an object literal nor empty; read as a course with no scenes"
    ])
  })

  it("シーンの値が withValues<T>() なら、T が引数の型（@entity は、T の中の項目の上）", () => {
    const { usecase } = readOne(`export const OrderScenes = {
  basics: {
    システムは確かめる: withValues<{
      /** @entity 在庫 */
      stock: { itemId: string }[]
      /** @entity */
      order: Order
      count: number
    }>()
  },
  alternatives: empty,
  goals: empty
} satisfies Scenes
`)
    expect(usecase?.scenes[0]?.entities).toEqual([
      { name: "在庫", param: "stock" },
      { name: "order", param: "order" }
    ])
  })

  it("シーンの値が empty なら、引数は無い（エンティティも無い）", () => {
    const { usecase, warnings } = readOne(`export const OrderScenes = {
  basics: { システムは確かめる: empty },
  alternatives: empty,
  goals: empty
} satisfies Scenes
`)
    expect(usecase?.scenes.map((s) => [s.key, s.entities])).toEqual([["システムは確かめる", []]])
    expect(warnings).toEqual([])
  })

  it("シーンの値が、ほかの式なら、警告して、引数の無いシーンとして読む（シーンは落とさない）", () => {
    const { usecase, warnings } = readOne(`export const OrderScenes = {
  basics: {
    ユーザは押す: {},
    システムは確かめる: withValues(),
    システムは数える: make<{ /** @entity 在庫 */ stock: Stock }>()
  },
  alternatives: empty,
  goals: { システムは出す: empty }
} satisfies Scenes
`)
    expect(usecase?.scenes.map((s) => [s.key, s.entities])).toEqual([
      ["ユーザは押す", []],
      ["システムは確かめる", []],
      ["システムは数える", []],
      ["システムは出す", []]
    ])
    expect(warnings).toEqual([
      "OrderScenes.basics.ユーザは押す: the scene value is neither withValues<T>() nor empty; read as a scene with no arguments",
      "OrderScenes.basics.システムは確かめる: the scene value is neither withValues<T>() nor empty; read as a scene with no arguments",
      "OrderScenes.basics.システムは数える: the scene value is neither withValues<T>() nor empty; read as a scene with no arguments"
    ])
  })

  it("withValues と empty は、名前で見分ける（x.withValues<T>()、x.empty も同じ）", () => {
    const { usecase, warnings } = readOne(`import * as R from "@robustive/robustive-ts"
export const OrderScenes = {
  basics: {
    ユーザは押す: R.empty,
    システムは確かめる: R.withValues<{
      /** @entity 在庫 */
      stock: Stock
    }>()
  },
  alternatives: R.empty,
  goals: { システムは出す: empty }
} satisfies R.Scenes
`)
    expect(usecase?.scenes.map((s) => [s.key, s.entities])).toEqual([
      ["ユーザは押す", []],
      ["システムは確かめる", [{ name: "在庫", param: "stock" }]],
      ["システムは出す", []]
    ])
    expect(warnings).toEqual([])
  })

  it("注記は、シーンの項目の上の JSDoc（@actor、@boundary、@next）。やめた @from も、警告のために取る", () => {
    const { usecase } = readOne(`export const OrderScenes = {
  basics: {
    /**
     * @actor 店員
     * @boundary 注文の画面
     */
    ユーザは押す: withValues<{ id: string }>(),
    /** @next 無い場合_システムは断る */
    システムは確かめる: empty
  },
  alternatives: {
    無い場合_システムは断る: empty
  },
  goals: {
    /** @from システムは確かめる */
    システムは出す: empty
  }
} satisfies Scenes
`)
    const [push, check, refuse, done] = usecase!.scenes
    expect([push?.actor, push?.boundary]).toEqual(["店員", "注文の画面"])
    expect(check?.next).toEqual(["無い場合_システムは断る"])
    expect(refuse?.from).toBeUndefined()
    expect(done?.from).toEqual(["システムは確かめる"])
  })

  it("型で書く形は、読まない。名前を typeForms に返す（型で書く形しか無ければ、呼ぶ側が誤りにする）", () => {
    const r = parseScenesSource(
      "x.ts",
      `type Empty = Record<string, never>
export type OrderScenes = {
  basics: { ユーザは押す: Empty }
  alternatives: Empty
  goals: { システムは出す: Empty }
}
`
    )
    expect(r.usecases).toEqual([])
    expect(r.typeForms).toEqual(["OrderScenes"])
    expect(r.warnings).toEqual([])
  })

  it("値の定義と並んで、型で書く形の定義があれば、値だけを読み、型のほうは読まないと警告する", () => {
    const r = parseScenesSource(
      "x.ts",
      `export const OrderScenes = { basics: { ユーザは押す: empty }, alternatives: empty, goals: empty } satisfies Scenes
export type OrderScenes = typeof OrderScenes
export type CartScenes = { basics: { ユーザは入れる: {} }; alternatives: {}; goals: {} }
`
    )
    expect(r.usecases.map((u) => u.typeName)).toEqual(["OrderScenes"])
    expect(r.typeForms).toEqual(["CartScenes"])
    expect(r.warnings).toHaveLength(1)
    expect(r.warnings[0]).toContain("CartScenes: definitions in the type form")
    expect(r.warnings[0]).toContain("from Robustive-ts 1.3.0")
  })
})
