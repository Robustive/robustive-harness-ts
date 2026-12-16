# `scaffold`（TypeScript の雛形）の細かい所

最終更新: 2026-12-17（フロントが関わらないユースケースの形と、「登録が要る」を言う条件を、変えた）

正は [`docs/SPEC.md`](../SPEC.md) の 1.2 節と 8.6 節。ここは、雛形の文の形、言う文、場合分け。文の形は、案（prototype-boilerplate の作りで、型の検査と lint が通ることを、手元で確かめて、固める）。

例は、ドメイン `account`、ユースケース `viewPublicProfile`、型 `ViewPublicProfileScenes`。名前の作り方: 型の名前から `Scenes` を取ったもの（`ViewPublicProfile`）を、関数と型の名前に使う。

```ts
export const ViewPublicProfileScenes = {
  basics: {
    ユーザは公開のプロフィールを開く: withValues<{ accountId: AccountId }>(),
    システムは公開のプロフィールを取得する: withValues<{ accountId: AccountId }>()
  },
  alternatives: empty,
  goals: {
    システムは公開のプロフィールを表示する: withValues<{ profile: PublicProfile }>(),
    アカウントが無い場合_システムはアカウントが無いことを伝える: empty
  }
} satisfies Scenes
export type ViewPublicProfileScenes = typeof ViewPublicProfileScenes
```

定義は、値で書く形だけを読む（SPEC 4.1 節）。雛形（behavior、choreography、試験）の文は、定義の形が変わっても、変わらない（型の名前 `ViewPublicProfileScenes` を、今までどおり使う）。

## 0. 整形

雛形の文は、**決まった 1 つの形**で出す（下の例のとおり。字下げは空白 2 つ、セミコロン無し、ダブルクォート、末尾カンマ無し）。名前の長さで、折り方を変えない: `throw` の行は、長くても 1 行。2 つ以上の名前を読み込む `import` は、いつも、名前ごとに行を分ける。プロダクトの整形の道具（Prettier など）の決まりと幅は、プロダクトごとに違い、全角の文字の幅の数え方も絡むので、道具は、それを真似ない。**作ったあとに、プロダクトの整形の命令を流す**（標準出力の終わりに、1 行で言う）。prototype-boilerplate の写しで確かめたこと（2026-12-15）: `scaffold` が作ったファイルは、型の検査と lint を通る。整形の検査は、behavior の `throw` の行が長いときに、折り直しを求める。

## 1. behavior

`<behaviors>/account/viewPublicProfile.behavior.ts`

```ts
import type { Actor } from "@domain/actors"
import { R } from "@domain/usecases"
import type { ViewPublicProfileScenes } from "@domain/usecases/account/viewPublicProfile"
import type { Behavior, Scenario } from "@shared/scenarioDelegate"

export type ViewPublicProfileDependencies = {
  frontend: Record<never, never>
  backend: Record<never, never>
}

export function createViewPublicProfileBehavior(
  _dependencies: ViewPublicProfileDependencies
): (
  actor: Actor,
  scenario: Scenario<ViewPublicProfileScenes>
) => Behavior<ViewPublicProfileScenes> {
  const { basics: B } = R.account.viewPublicProfile.keys

  return (_actor: Actor, _scenario: Scenario<ViewPublicProfileScenes>) => ({
    [B.ユーザは公開のプロフィールを開く]: () => {
      throw new Error("NotImplementedYet: account.viewPublicProfile.basics.ユーザは公開のプロフィールを開く")
    },
    [B.システムは公開のプロフィールを取得する]: () => {
      throw new Error("NotImplementedYet: account.viewPublicProfile.basics.システムは公開のプロフィールを取得する")
    }
  })
}
```

- 取り出す鍵は、シーンのあるコースだけ（`basics: B`、`alternatives: A`）。並びは、定義の順（basics、alternatives）。
- 入口（`Endpoints`、`entryFactory`、`WithEndpoints`、`endpoints:`）と、読むだけの入口（`<ユースケース>Reads`）は、出さない。エージェントが、規約の文に沿って足す。
- 印の文字は、`NotImplementedYet: <ドメイン>.<ユースケース>.<コース>.<シーンの鍵>`（コースは `basics`／`alternatives`／`goals`。Java の実行の仕組みが作る道と同じ形。SPEC 1.2 節）。鍵は、定義のまま（条件つきの名前は、`_` を含む全部）。
- basics と alternatives に、シーンが 1 つも無ければ、behavior は、空の物を返す。

## 2. バックエンドの choreography

`<backendChoreographies>/account/viewPublicProfile.choreography.ts`

```ts
import type { ViewPublicProfileScenes } from "@domain/usecases/account/viewPublicProfile"
import type { ResponseDirective } from "@domain/usecases/directive"
import {
  createViewPublicProfileBehavior,
  type ViewPublicProfileDependencies
} from "@shared/behaviors/account/viewPublicProfile.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography } from "@shared/scenarioDelegate"

export function createBackendViewPublicProfileChoreography(
  deps: ViewPublicProfileDependencies["backend"]
): () => Choreography<"account", "viewPublicProfile", ViewPublicProfileScenes, ResponseDirective> {
  return () => ({
    behavior: createViewPublicProfileBehavior({
      frontend: notImplemented<ViewPublicProfileDependencies["frontend"]>(),
      backend: deps
    })
  })
}
```

## 3. フロントの choreography

`<frontendChoreographies>/account/viewPublicProfile.choreography.ts`

```ts
import { R } from "@domain/usecases"
import type { ViewPublicProfileScenes } from "@domain/usecases/account/viewPublicProfile"
import type { ResponseDirective } from "@domain/usecases/directive"
import type { FrontendChoreographyContext } from "@frontend-shared/choreographies/context"
import {
  createViewPublicProfileBehavior,
  type ViewPublicProfileDependencies
} from "@shared/behaviors/account/viewPublicProfile.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography, Mutation } from "@shared/scenarioDelegate"

export function createFrontendViewPublicProfileChoreography(
  _context: FrontendChoreographyContext
): () => Choreography<"account", "viewPublicProfile", ViewPublicProfileScenes, ResponseDirective> {
  const { goals: G } = R.account.viewPublicProfile.keys

  const mutation = (): Mutation<ViewPublicProfileScenes> => ({
    [G.システムは公開のプロフィールを表示する]: () => {
      throw new Error("NotImplementedYet: account.viewPublicProfile.goals.システムは公開のプロフィールを表示する")
    },
    [G.アカウントが無い場合_システムはアカウントが無いことを伝える]: () => {
      throw new Error("NotImplementedYet: account.viewPublicProfile.goals.アカウントが無い場合_システムはアカウントが無いことを伝える")
    }
  })

  return () => ({
    behavior: createViewPublicProfileBehavior({
      frontend: {},
      backend: notImplemented<ViewPublicProfileDependencies["backend"]>()
    }),
    mutation
  })
}
```

- `rewind` は、出さない（省ける欄。エージェントが、要れば足す）。

## 4. 試験

バックエンド（`<tests.backend>/viewPublicProfile.spec.ts`。`"beside"` なら、バックエンドの choreography の隣の `viewPublicProfile.choreography.spec.ts`）:

```ts
import { describe, it } from "vitest"

describe("Usecase API: account.viewPublicProfile", () => {
  it.todo("基本コース")
})
```

フロント（`<tests.frontend>/viewPublicProfile.spec.ts`。`"beside"` なら、フロントの choreography の隣）:

```ts
import { describe, it } from "vitest"

describe("フロントのサービス: account.viewPublicProfile", () => {
  it.todo("基本コース")
})
```

- 代替コースのシーンがあれば、シーンごとに `it.todo("<シーンの鍵>")` を、定義の順に足す。
- `describe` の文は、シナリオの全部のシーンの名前が英語（4.10 節）なら、英語（`Usecase API: …`、`Frontend service: …`、`it.todo("basics")`）。

## 5. 標準出力

```
account.viewPublicProfile
  作った: src/implementation/shared/behaviors/account/viewPublicProfile.behavior.ts
  作った: src/implementation/backend/choreographies/account/viewPublicProfile.choreography.ts
  もうある: src/implementation/frontend-shared/choreographies/account/viewPublicProfile.choreography.ts
    足りない goals（mutation に足す）:
      [G.アカウントが無い場合_システムはアカウントが無いことを伝える]: () => {
        throw new Error("NotImplementedYet: …")
      }
  …
  登録が要る: ユースケースの表、権限の表、createBackendViewPublicProfileChoreography
```

- 道は、流したフォルダから見たもの。
- 「登録が要る」の行（SPEC 8.6 節）: behavior を作ったユースケースには、`登録が要る: ユースケースの表、権限の表、<作った choreography の関数の名前…>`。behavior がもうあって、choreography を作ったユースケースには、`登録が要る: <作った choreography の関数の名前…>`。どちらも作らなければ（試験の骨組みだけを作ったときも）、出さない。並べる関数は、作った choreography のものだけ（上の例では、フロントの choreography は、もうあったので、並べない）。
- **フロントが関わらないユースケース**（SPEC 8.6 節の見分け方。主語は、設定の `subjects` を足した一覧で引く）のフロントの choreography は、次の形（`keys` の取り出しと `mutation` が無い。ほかは、ふつうの形と同じ）。フロントの試験の骨組みは、作らず、行も出さない。もうあるフロントの choreography は、`もうある:` と言うだけ（足りないガワと「鍵が読めない」は、言わない）。

  ```ts
  export function createFrontendReplyAsChatMasterChoreography(
    _context: FrontendChoreographyContext
  ): () => Choreography<
    "messaging",
    "replyAsChatMaster",
    ReplyAsChatMasterScenes,
    ResponseDirective
  > {
    return () => ({
      behavior: createReplyAsChatMasterBehavior({
        frontend: {},
        backend: notImplemented<ReplyAsChatMasterDependencies["backend"]>()
      })
    })
  }
  ```

  読み込みと、引数の形は、ふつうのフロントの choreography の雛形（3 節）から、`mutation` と `keys` に要るもの（`R`、`Mutation` の読み込み、`keys` の取り出しの行、`mutation`）を除いたもの。上は、関数の所だけ（読み込みは、省いた）。シーンが 1 つも無いユースケースは、フロントが関わらない、とは見ない（ふつうの形）。どのファイルに足すかは、プロダクトの規約の文に任せる（道具は、登録の一覧の場所を知らない）。
- 終わりに、数のまとめを 1 行（作ったファイルの数、もうあったファイルの数、足りないガワの数）。

## 6. 足りないガワの見つけ方

- behavior: そのファイルの中の、そのユースケースの鍵（`R.<d>.<u>.keys` から取り出した別名の `[B.X]`、`[A.X]`。図の読み手と同じ読み方。4.3 節）に無い、basics と alternatives のシーン。
- フロントの choreography: 同じく、`[G.X]` に無い goals。
- 鍵が読めない書き方（文字で直に書いた鍵など）のファイルは、「読めないので、足りないガワを言えない」と 1 行で言う（落とさない）。

## 7. `check` が数える印

- `source` のファイルの中の、`throw new Error("NotImplementedYet: <d>.<u>.<コース>.<シーン>")`（引数は、文字のリテラル 1 つ。テンプレートの文字で、埋め込みの無いものも読む）。
- `<d>.<u>` が定義にあり、そのコースに、その `<シーン>` があるものだけを数える。前の形（`<d>.<u>/<シーン>`）は、読まない（まだ配っていないので）。どの関数の中にあるかは、見ない（案。ガワを写した先でも、名前が合えば数える）。
- 出し方: ユースケースの行の下に、`まだ書いていない: <コース>/<シーン>（<ファイル>）`（コースは、印の文字から取る）。まとめの行に、数を足す。`--strict` で、1 つでもあれば 1。
- Java の入口の印（`<d>.<u>.endpoints.<コース>.<シーン>`。[scaffold-java.md](scaffold-java.md) の 5 節）も、同じ読み方で数え、`まだ書いていない: <コース>/<シーン> の入口（<ファイル>）` と言う。並びは、シーンの定義の順、（同じシーンなら）入口が先、ファイル、行。

## 8. 分かっている限り

- 設定の `code.tests` の `backend` か `frontend` が `false` なら、その側の試験の骨組みは、作らない（SPEC 8.6 節）。その側の行（`作った:`、`もうある:`）は、出ない。数の行（作った、もうあった）にも、入らない。`true` や、文字と `false` のほかの値は、設定の誤り（2）。
- 試験の置き場（`tests.backend/<u>.spec.ts`）には、ドメインのフォルダが無い（prototype-boilerplate の作り）。ドメインが違って、名前が同じユースケースは、同じ道になり、後のほうが「もうある」になる。
