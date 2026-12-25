# `scaffold`（TypeScript の雛形）の細かい所

最終更新: 2026-12-25（projects を書いた形の、Java で動くシーンと入口のガワの印（RunsInBackend）を、projects.md の 12 節へ案内した）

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

## 0.1 読み込みの道（設定の `code.imports`。SPEC 8.6 節）

下の例（1〜3 節）は、別名の形（`code.imports: "alias"`。prototype-boilerplate の作り）で書いてある。既定（`"relative"`）は、同じ行の並びのまま、別名を、出すファイルの置き場からの相対の道に置き換える。

- **道の作り方**: `./` か `../` で始め、区切りは `/`、拡張子を付けない。`index.ts` を指す読み込み（`@domain/actors`、`@domain/usecases`）は、別名の形と同じに、フォルダで止める（`../../../../domain/usecases`）。
- **読み込む先の実際の道**:
  - 定義のファイル（`@domain/usecases/<d>/<file>`）は、そのファイルの実際の道（設定の `usecases` の下）。
  - behavior（`@shared/behaviors/<d>/<u>.behavior`）は、設定の `code.behaviors` の置き場。
  - 一覧（`@domain/usecases`。`R`）と指示の型（`@domain/usecases/directive`）は、設定の `usecases` のフォルダ（`init` が、そこに `index.ts` と `directive.ts` を置く。SPEC 8.10 節）。`usecases` がフォルダでなければ、下の別名の根の、既定の置き場。
  - ほかは、別名の根の、既定の置き場（設定のファイルのあるフォルダから見た道）: `@domain/*` → `src/domain/*`、`@shared/*` → `src/implementation/shared/*`、`@frontend-shared/*` → `src/implementation/frontend-shared/*`、`@backend/*` → `src/implementation/backend/*`。根は、今は固定（設定の欄を作らない）。
- **並び**: 行の並びは、別名の形と同じ（読み込みの道で、並べ直さない）。
- 振る舞いの試験の骨組み（[behavior-spec.md](behavior-spec.md) の 3 節）の `R`、バックエンドが Java のときの TypeScript の側の雛形（behavior、フロントの choreography）も、同じ決まり。登録の表（[registration-tables.md](registration-tables.md)）は、もとから相対の道（設定によらない）。
- 計算は、`src/core/importPath.ts` の純粋な関数（`node:path` を使わない）。

既定の置き場で、ドメイン `shop`、ユースケース `order` のとき（behavior、バックエンドとフロントの choreography、試験の骨組みの順）:

```
import type { Actor } from "../../../../domain/actors"
import { R } from "../../../../domain/usecases"
import type { OrderScenes } from "../../../../domain/usecases/shop/order"
import type { Behavior, Scenario } from "../../scenarioDelegate"

import type { OrderScenes } from "../../../../domain/usecases/shop/order"
import type { ResponseDirective } from "../../../../domain/usecases/directive"
} from "../../../shared/behaviors/shop/order.behavior"
import { notImplemented } from "../../../shared/handOverToBackend"
import type { Choreography } from "../../../shared/scenarioDelegate"

import type { FrontendChoreographyContext } from "../context"

import { R } from "../../../../domain/usecases"
import { todo, useScenarioRunner } from "../../support/scenario"
```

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
      // 次のシーン:
      //   return scenario.just(scenario.basics.システムは公開のプロフィールを取得する({ … }))
      throw new Error("NotImplementedYet: account.viewPublicProfile.basics.ユーザは公開のプロフィールを開く")
    },
    [B.システムは公開のプロフィールを取得する]: () => {
      throw new Error("NotImplementedYet: account.viewPublicProfile.basics.システムは公開のプロフィールを取得する")
    }
  })
}
```

- 取り出す鍵は、シーンのあるコースだけ（`basics: B`、`alternatives: A`）。並びは、定義の順（basics、alternatives）。
- 入口の候補（下の箇条）が無いユースケースは、上の形のまま（入口の型も、ガワも出さない）。読むだけの入口（`<ユースケース>Reads`）は、出さない（届け方に固有）。
- **次のシーンを、注釈で書いておく**（ユーザーの決定。2026-12-17。SPEC 1.5 節、decisions/038 の段 3）: ガワの、印の行の前に、そのシーンから進む先を、コードの形の注釈で並べる。実装者は、注釈を外し、条件と値を書いて、印の行を消す（行き先を、定義から書き写さない）。

  ```ts
      [B.システムはActorを確認する]: () => {
        // 次のシーン（条件を書いて、どれかへ進む）:
        //   return scenario.just(scenario.basics.AuthenticatedUserの場合_システムはトランザクションを開始する())
        //   return scenario.just(scenario.goals.Nobodyの場合_システムは返事をする({ … }))
        throw new Error("NotImplementedYet: application.hello.basics.システムはActorを確認する")
      },
  ```

  - 進む先は、定義だけから（basics の並びの次と、`@next`。道筋を数える線と同じ。SPEC 4.7 節）。並びは、その線の順（basics の次が先、あとは、行き先の定義の順）。アクターの主語のシーンへ入る、basics の並びの線は、書かない（操作は、画面が始める）。
  - 進む先が 1 つなら、見出しは `// 次のシーン:`。2 つ以上なら `// 次のシーン（条件を書いて、どれかへ進む）:`。1 つも無ければ（ゴール、次の決まらないシーン）、注釈を書かない（今までのガワ）。
  - 注釈の式は、そのファイルの、本物の書き方と同じ（`scenario.just(scenario.<コース>.<シーン>(…))`。識別子でない名前は、`["…"]`）。行き先が値を受ければ、引数は `{ … }`。受けなければ、引数なし。
  - **印は、残す**（`check` が、まだ書いていないシーンを数え、次のシーンの食い違いの検査が、そのシーンを見逃すため。本物の return にして印を消す案は、取らない: 処理の中身が空のまま、「書いた」と数えられる）。
  - 注釈は、100 桁を超えても、折らない（Prettier は、注釈を折らない）。
  - もうあるファイルに、足りないシーンのガワを言うとき（5 節、6 節）の文にも、同じ注釈を付ける。
- **権限で断られたときの行き先を、注釈で書いておく**（ユーザーの決定。2026-12-19。SPEC 4.12 節。Robustive-ts 1.5.0 の `unauthorized`）: 返す物の、終わりのガワのあとに、表 `unauthorized` の全部を、注釈で書く（`unauthorized:` の行も、注釈。行き先の候補が 2 つ以上のことがあり、値を受けるゴールの引数が `{ … }` なので、本物の項目にすると、雛形がコンパイルできない）。

  ```ts
      [B.バックエンドは貸し出しを記録する]: () => {
        // 次のシーン（条件を書いて、どれかへ進む）:
        //   return scenario.just(scenario.goals.フロントエンドは貸し出しを表示する({ … }))
        //   return scenario.just(scenario.goals.サインインしていない場合_フロントエンドはサインインを求める())
        throw new Error("NotImplementedYet: lending.borrowBook.basics.バックエンドは貸し出しを記録する")
      }
      // 権限で断られたときの行き先（書くときは、注釈を外し、ゴールを 1 つ選び、次を読み込む）:
      //   import type { UnauthorizedGoals } from "@shared/scenarioDelegate"
      // unauthorized: {
      //   basics: {
      //     [B.バックエンドは貸し出しを記録する]: () =>
      //       // 行き先のゴール（どれか）:
      //       scenario.goals.フロントエンドは貸し出しを表示する({ … })
      //       scenario.goals.サインインしていない場合_フロントエンドはサインインを求める()
      //   }
      // } satisfies UnauthorizedGoals<typeof BorrowBookScenario.authorizations, BorrowBookScenes>
  ```

  - **載せるシーン**（案）: 定義のファイルの Scenario のクラスの `static authorizations` で、どれかの種別の並びにあるシーン（だれかが始められるシーン）のうち、定義に、ゴールへの線（`@next` か、basics の並びの次がゴール。次のシーンの注釈と同じ線）があるもの。コースは basics、alternatives の順、中は、定義の順。シーンの無いコースは、書かない。
  - **項目の形**（ユーザーの決定。2026-12-24。prototype-boilerplate の形。前は `(actor: Actor) => scenario.just(…)` で、実物と食い違っていた）: `[B.<シーン>]: () => scenario.goals.<ゴール>()`。ゴールを返すだけ（アクターを受けない。`scenario.just(…)` で包まない）。ゴールが値を受ければ、引数は `{ … }`。
  - **行き先の候補**（案）: そのシーンから進む先のうち、ゴールの全部（定義の順）。道具には、どのゴールが権限の行き先かは、分からない（権限で断られたときのゴールでない、ふつうのゴールも並ぶ。人が、1 つを選ぶ）。1 つなら、`[B.X]: () => scenario.goals.<ゴール>()` を 1 行で。2 つ以上なら、`[B.X]: () =>` の次の行に `// 行き先のゴール（どれか）:`、そのあとに、式を並べる。
  - 同じコースに、載せるシーンが 2 つ以上あれば、項目の終わりの行に `,` を付ける。basics と alternatives の両方があれば、`//   },` でつなぐ（注釈を外せば、そのまま物の書き方になるように）。
  - 載せるシーンが 1 つも無い、Scenario のクラスが無い、`static authorizations` が無いか読めない、のどれかなら、この注釈を、書かない（今までのガワ）。
  - もうある behavior には、何も言わない（足りない行き先を、数えない）。Java の骨組みには、まだ書かない（Java の層を合わせるとき。T-8.18）。
  - **型の確かめ**（2026-12-24。土台の `UnauthorizedGoals`。SPEC 8.10 節）: 見出しの次の 2 行に、注釈を外すときに足す読み込み（Scenario のクラスと、`UnauthorizedGoals`）を書き（入口のガワを出すユースケースは、Scenario のクラスを、もう読み込んでいるので、`UnauthorizedGoals` の 1 行だけ。見出しも「次を読み込む」。上の例）、閉じの行を `// } satisfies UnauthorizedGoals<typeof <クラス>.authorizations, <Usecase>Scenes>` にする（鍵の過不足は、型の検査で止まる）。クラスは、`static authorizations` を読めた、初めのクラス。読み込みの道は、ほかの読み込みと同じ決まり（0.1 節）。
  - 土台の `UnauthorizedGoals` の鍵は、サインインした人（`authenticatedUser`）が始められるシーンの、ちょうど全部（prototype-boilerplate の形）。この注釈に載せるシーン（だれかの並びにあり、ゴールへの線があるもの）と食い違う定義では、注釈を外したあとに、鍵を直す（型の誤りが、場所を言う）。
- **入口（`endpoints`）のガワを出す**（ユーザーの決定。2026-12-24。SPEC 1.2 節、8.6 節）: 入口の候補があれば、入口の型 `<Usecase>Endpoints` と、返す物の頭の `endpoints` の表を出し、返りの型を `WithEndpoints<Behavior<Z>, Z, <Usecase>Endpoints, typeof <クラス>.authorizations>` にする（4 つめの型引数は、入口の関数の `actor` の型を、宣言から絞る。2026-12-24）。

  ```ts
  import type { Actor } from "@domain/actors"
  import { R } from "@domain/usecases"
  import type { BorrowBookScenario, BorrowBookScenes } from "@domain/usecases/lending/borrowBook"
  import type { Endpoints, WithEndpoints } from "@shared/endpoints"
  import type { HandOverToBackend } from "@shared/handOverToBackend"
  import type { Behavior, Scenario } from "@shared/scenarioDelegate"

  const { basics: EB } = R.lending.borrowBook.keys

  /** 入口（バックエンドが外から受けるシーンと、来る値の形） */
  export type BorrowBookEndpoints = Endpoints<
    BorrowBookScenes,
    Pick<BorrowBookScenes["basics"], typeof EB.バックエンドは貸し出しを記録する>
  >

  export type BorrowBookDependencies = {
    frontend: { handOverToBackend: HandOverToBackend<BorrowBookScenes, BorrowBookEndpoints> }
    backend: Record<never, never>
  }

  export function createBorrowBookBehavior(
    _dependencies: BorrowBookDependencies
  ): (
    actor: Actor,
    scenario: Scenario<BorrowBookScenes>
  ) => WithEndpoints<
    Behavior<BorrowBookScenes>,
    BorrowBookScenes,
    BorrowBookEndpoints,
    typeof BorrowBookScenario.authorizations
  > {
    const { basics: B } = R.lending.borrowBook.keys

    // アクターから名義を取るシーンは、宣言で型を絞ってから取る（絞れなければ断る。entrypointsOf と entryRefusalOf は、入口の型と同じ所から読み込む）:
    //   if (!entrypointsOf(BorrowBookScenario).basics[B.バックエンドは貸し出しを記録する].canBeInteractedBy(actor)) return Promise.reject(entryRefusalOf(actor, B.バックエンドは貸し出しを記録する))
    return (_actor: Actor, _scenario: Scenario<BorrowBookScenes>) => ({
      endpoints: {
        basics: {
          [EB.バックエンドは貸し出しを記録する]: async () => {
            // 入口は (raw, actor) を受け、来た値の形のチェックだけ（形が悪ければ throw new InvalidEntryValues("<項目>")）
            // 次のシーン:
            //   return scenario.just(scenario.basics.バックエンドは貸し出しを記録する())
            throw new Error("NotImplementedYet: lending.borrowBook.endpoints.basics.バックエンドは貸し出しを記録する")
          }
        }
      },
      [B.ユーザは本を借りる]: () => {
        // 次のシーン:
        //   return frontend.handOverToBackend(scenario.basics.バックエンドは貸し出しを記録する(), scenario)
        throw new Error("NotImplementedYet: lending.borrowBook.basics.ユーザは本を借りる")
      },
  ```

  - **入口の候補**（SPEC 1.2 節）: basics と alternatives のシーンのうち、主語がバックエンド（`バックエンド`／`backend` と、設定の `subjects` で足したバックエンドの主語）で、Scenario のクラスの `static authorizations` の、どれかの種別の並びにあるもの。並びは、定義の順（basics、alternatives）。アクターが主語のシーン（`サービスは…`）は、主語から側が決まらないので、出さない（人が足す）。`static authorizations` が無いか読めなければ、候補は無い。
  - **頭**: 定義の読み込みに、Scenario のクラス（`static authorizations` を読めた、初めのクラス。権限の行き先の注釈と同じ）を足す（`import type { <クラス>, <Usecase>Scenes } from …`。名前は文字の順。1 行が 100 桁を超えるなら、名前を 1 つ 1 行に折る）。読み込みに `import type { Endpoints, WithEndpoints } from "@shared/endpoints"` を足す（`scenarioDelegate` の前）。読み込みのあとに、空行、入口の鍵の取り出し（モジュールの段。`const { basics: EB } = R.<d>.<u>.keys`。alternatives に候補があれば `alternatives: EA`。候補のあるコースだけ、定義の順）、空行、入口の型、空行。
  - **入口の型**: `Endpoints<<Usecase>Scenes, Pick<<Usecase>Scenes["basics"], typeof EB.<シーン>>>`（値の形は、同じ名前のシーンの値の型から導く）。同じコースに 2 つ以上なら `typeof EB.X | typeof EB.Y`。コースが 2 つなら、2 つの `Pick` を ` & ` でつなぎ、1 行に書く。型の頭に、注釈 `/** 入口（バックエンドが外から受けるシーンと、来る値の形） */`。`projects` を書いた形では、定義の隣（[projects.md](projects.md) の 7 節）。
  - **返りの型**: `) => WithEndpoints<Behavior<Z>, Z, <Usecase>Endpoints, typeof <クラス>.authorizations> {`。1 行が 100 桁を超えるなら、型引数を 1 つ 1 行に折る（Prettier と同じ折り方。上の例）。
  - **ガワ**: 返す物の頭に `endpoints: { <コース>: { [EB.<シーン>]: async () => { … } } },`（表は、コースで分ける。prototype-boilerplate の形）。引数は、書かない（使わない引数を書くと、eslint の既定の `no-unused-vars` に当たる。`_` で始めても、既定では当たる。型は、引数の少ない関数を許す。埋めるときに `async (raw, actor) =>` と書けば、型が付く）。中は、責務の注釈 1 行、次のシーンの注釈（入口は、同じ名前のシーンへ進むので、いつも 1 つ: `// 次のシーン:` と `//   return scenario.just(scenario.<コース>.<シーン>(…))`。シーンが値を受ければ `{ … }`）、印 `throw new Error("NotImplementedYet: <d>.<u>.endpoints.<コース>.<シーン>")`（Java の入口の印と同じ形。`check` が `[pending]: entry of …` と数える。7 節）。同じコースの 2 つめ以降、コースの 2 つめは、前の閉じに `,` を付ける。
  - 入口の関数は、確かめる前の値と、アクターを受ける（SPEC 8.6 節。2026-12-24。前は、アクターを受けなかった）。`actor` の型は、宣言で、そのシーンを始められる種別のアクターだけ（土台の `EntryActor`。宣言で断られたアクターは、入口まで来ない）。責務は、来た値の形のチェックだけ、のまま（権限は、確かめない）。形が悪いときは、土台の `InvalidEntryValues` を投げる（口が 400）。ゴールで返す形も、型が許す。
  - **アクターを絞る形の注釈**（SPEC 8.10 節。段 9）: 返す物の前（鍵の取り出しの次の空行のあと）に、2 行の注釈を置く。見出し（言葉ごと）と、初めの入口の候補での形 `//   if (!entrypointsOf(<クラス>).<コース>[<B|A>.<シーン>].canBeInteractedBy(actor)) return Promise.reject(entryRefusalOf(actor, <B|A>.<シーン>))`（上の例）。注釈だけで、読み込みは足さない（埋めない雛形が、型の検査と eslint の既定の「使わない読み込み」で止まらないように。埋めるときに、`entrypointsOf` と `entryRefusalOf` を、入口の型と同じ所から読み込む）。入口の候補が無ければ、書かない。バックエンドが Java のときも、同じに書く（行き先の注釈と同じく、側を見ない）。
  - 違うシーンを入口にするときは、人が書き換える（雛形は、無いときだけ作る）。もうある behavior には、足りない入口を言わない（どれを入口にするかは、人が決めるため）。
  - **フロントからバックエンドへ渡す口**（ユーザーの決定。2026-12-24。SPEC 8.6 節。通しの確かめで、いちばん迷った所）: 入口の候補があり、フロントが関わるユースケース（5 節の、フロントが関わらないユースケースでない）では、依存の型の `frontend` を `{ handOverToBackend: HandOverToBackend<<Usecase>Scenes, <Usecase>Endpoints> }` にし、読み込みに `import type { HandOverToBackend } from "@shared/handOverToBackend"` を足す（`endpoints` の次、`scenarioDelegate` の前）。型の名前と置き場は、`init` の土台（SPEC 8.10 節。`shared/handOverToBackend.ts` の型、`frontend-shared/handOverToBackend.ts` の `createHandOverToBackend`、`FrontendChoreographyContext` の `backend`）の形。`init --example` の見本の behavior は、この雛形を埋めたもの（依存の型と読み込みの並びが、同じ）。
    - 次のシーンの注釈のうち、主語がバックエンドでないシーンから、入口の候補へ進む先は、口へ渡す形で書く: `//   return frontend.handOverToBackend(scenario.<コース>.<シーン>(…), scenario)`（上の例）。ほかの進む先は、今までどおり `scenario.just(…)`。
    - 依存の引数は、今までどおり `_dependencies`（雛形のままで、型の検査の「使わない引数」に当たらないように）。注釈の式は、埋めたあとの書き方（`{ frontend }` で受ける。見本と同じ）。
    - フロントの choreography は、口を作って渡す（3 節）。フロントが関わらないユースケースは、口を出さない（渡すシーンが無い。依存の型の `frontend` は `Record<never, never>` のまま）。
  - バックエンドが Java のときの TypeScript の behavior も、同じ形（Java の読み手が、入口の型 `<Usecase>Endpoints` と、`WithEndpoints` の 3 つめの型引数を読む。4 つめは、読まない。[scaffold-java.md](scaffold-java.md)）。入口の型があるので、`scaffold` を流した直後から、Java の入口のメソッドができる（`Endpoint Not Defined` の知らせは、アクターが主語の入口だけになる）。
- 印の文字は、`NotImplementedYet: <ドメイン>.<ユースケース>.<コース>.<シーンの鍵>`（コースは `basics`／`alternatives`／`goals`。Java の実行の仕組みが作る道と同じ形。SPEC 1.2 節）。鍵は、定義のまま（条件つきの名前は、`_` を含む全部）。
- `projects` を書いた形では、Java で動くシーンと入口のガワは、注釈 1 行と `RunsInBackend: …` の印で出す（`check` は数えない。[projects.md](projects.md) の 12 節）。
- basics と alternatives に、シーンが 1 つも無ければ、behavior は、空の物を返す。
- シーンの引数の型は、雛形に書かない（型は、`Behavior<Z>` から付く）。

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
- **入口のあるユースケースは、口を作って渡す**（ユーザーの決定。2026-12-24。1 節の「フロントからバックエンドへ渡す口」）: 読み込みに `import { createHandOverToBackend } from "@frontend-shared/handOverToBackend"` を足し（behavior の読み込みの次、`notImplemented` の前）、引数を `context` にし（使うので、`_` を付けない）、behavior に渡す `frontend` を、口にする。`init` の見本のフロントの choreography と同じ形（`mutation` の中身のほかは）。

  ```ts
  import {
    createBorrowBookBehavior,
    type BorrowBookDependencies
  } from "@shared/behaviors/lending/borrowBook.behavior"
  import { createHandOverToBackend } from "@frontend-shared/handOverToBackend"
  import { notImplemented } from "@shared/handOverToBackend"
  import type { Choreography, Mutation } from "@shared/scenarioDelegate"

  export function createFrontendBorrowBookChoreography(
    context: FrontendChoreographyContext
  ): () => Choreography<"lending", "borrowBook", BorrowBookScenes, ResponseDirective> {
  ```

  返す物は、`frontend: { handOverToBackend: createHandOverToBackend(context.backend) },`（型の引数は、behavior の依存の型から決まるので、書かない）。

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
- `describe` の文は、設定の `language` が `en` か、シナリオの全部のシーンの名前が英語（4.10 節）なら、英語（`Usecase API: …`、`Frontend service: …`、`it.todo("basics")`）。

## 4.1 注釈の言葉（設定の `language`。SPEC 8.10 節）

- 雛形（behavior、choreography、試験の骨組み）の注釈と置き物の文、登録の表の頭の行と注釈は、設定の `language` の言葉で出す（ユーザーの決定。2026-12-24）。既定（`ja`）は、この文書の例のまま（1 バイトも変えない）。`en` なら、英語（例: `// Next scene:`、`// Next scenes (write the conditions, and go on to one of them):`、`/** Endpoints: the scenes the backend accepts from outside, and the shape of the values */`、`// An endpoint only checks the shape of the values (if it is wrong, throw new InvalidEntryValues("<field>"))`。`init` の英語の土台と、言い方をそろえる）。
- **言葉で変えないもの**: 印の文字（`NotImplementedYet: …`。`check` が数える）、シーンの名前、型と関数の名前、`describe`／`it` の名前（`Basics`、`should reach` など。もとから英語）、標準出力の文（もとから英語。足りないガワの注釈の行は、雛形と同じ言葉）。
- 文は、`src/core/scaffoldWords.ts` に、言葉ごとの表で持つ（2 つの言葉の鍵の組が同じことを、型で保つ）。
- もうあるファイルを読んで見る所（足りないガワ、試験の無い道筋、置き物のままの基本コースのゴール）は、注釈と置き物の文を見ない（鍵の書き方と、配列の形と、`todo(…)` の呼び出しだけを見る）ので、言葉を途中で変えたプロダクトでも、同じに動く。

## 5. 標準出力

形は、ユーザーの決定（2026-12-17）。見出しで分け、ドメインごとの木に、色の付いたラベルを置く。

```
# TypeScript

account
  └─ viewPublicProfile
        [gen]: src/implementation/shared/behaviors/account/viewPublicProfile.behavior.ts
        [gen]: src/implementation/backend/choreographies/account/viewPublicProfile.choreography.ts
        [exists]: src/implementation/frontend-shared/choreographies/account/viewPublicProfile.choreography.ts
              [missing]: missing goals (add to mutation):
                [G.アカウントが無い場合_システムはアカウントが無いことを伝える]: () => {
                  throw new Error("NotImplementedYet: …")
                }

authentication
  ├─ refreshMobileTokens
  │     [exists]: src/implementation/shared/behaviors/authentication/refreshMobileTokens.behavior.ts
  │     [exists]: src/implementation/frontend-shared/choreographies/authentication/refreshMobileTokens.choreography.ts
  │           [INFO]: cannot read the keys, so missing shells cannot be listed (write keys with the aliases taken from keys)
  └─ signOut
        [gen]: src/implementation/shared/behaviors/authentication/signOut.behavior.ts
        [gen]: src/implementation/frontend-shared/choreographies/authentication/signOut.choreography.ts

[gen] 4, [exists] 3, [missing] 1

[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.
```

- **見出し**: 初めの行は、設定の `code.backend` が `"java"` なら `# frontend: TypeScript`、そうでなければ `# TypeScript`（案）。見出しのあとに、空行を 1 つ。
- **木**: ドメインの名前（字下げなし）の下に、そのドメインのユースケースを、名前の順に並べる（ドメインも、名前の順）。ユースケースの下のファイルは、9 節の表の順（D-5）。終わりでないユースケースは `  ├─ <名前>`、終わりは `  └─ <名前>`。ユースケースの下の行は、`  │     `（終わりのユースケースは、空白 8 つ）のあとに書く。その下に付く行（足りないガワ、鍵の知らせ）は、さらに空白 6 つ。足りないガワのコードは、`[missing]:` の行から、空白 2 つ下げる。ドメインとドメインの間、木と数の行の間に、空行を 1 つ。
- **ラベルと色**（色は、標準出力が端末で、`NO_COLOR` が無いときだけ。`check` と同じ決まり。色が付くのは、角括弧を含むラベルの文字だけ）:

  | ラベル | 意味 | 色 |
  | --- | --- | --- |
  | `[gen]` | 作った | 緑 |
  | `[exists]` | もうある | グレー |
  | `[missing]` | 足りないガワ | 赤 |
  | `[required]` | 人が用意するもの（振る舞いの試験の支えが無い。[behavior-spec.md](behavior-spec.md) の 2 節）。前の `[config required]` は、やめた（付く先が無くなった。2026-12-18） | 赤 |
  | `[INFO]` | 知らせ | グレー |

- **もうあるファイルも、全部出す**（ユーザーの決定）。
- **ファイルの道は、端末のハイパーリンクにする**（ユーザーの決定。OSC 8）: 見える文字は、流したフォルダから見た道。押した先は、`file://` の絶対の道（道の文字は、URL の形に直す）。付けるのは、色と同じく、標準出力が端末で、`NO_COLOR` が無いときだけ。そうでないとき（ファイルに流す、パイプ、試験）は、ただの文字。対応しない端末では、文字がそのまま読める。リンクにするのは、ラベルのあとのファイルの道（Java の側も）。
- 数の行は `[gen] <作った数>, [exists] <もうあった数>, [missing] <足りないガワの数>`（ユーザーの決定。3 つのラベルに、上の表の色を付ける）。
- **整形の案内**（ユーザーの決定。2026-12-17。英語で、任意だと言う）: 雛形（TypeScript のファイルか、Java の骨組み）を 1 つでも作ったときだけ、**出力のいちばん終わり**に、空行を 1 つ置いて、`[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.`。バックエンドが Java のときは、Java の側の数の行のあとに出し、次の行を続ける（`[INFO]: ` のあとの位置に揃える。案）: `Do not reformat files under the generated folders or contract/scenes.json: \`robustive check\` compares them byte for byte.`（生成物と中立の形は、`check` が 1 バイトずつ比べるので）。`STEP1:`、`STEP2:` は、やめた。
- 標準エラーの行（誤り、警告）は、変えない。

- 道は、流したフォルダから見たもの。
- 「登録が要る」の行は、やめた（2026-12-17。登録は、道具が作る。SPEC 8.8 節）。TypeScript の節のあとに、登録の表の節（`# Registry`）が続く（[registration-tables.md](registration-tables.md) の 7 節）。権限の表には、もう行を足さない（SPEC 8.8 節）ので、`# Registry` の節に `[config required]` は出ない。
- **フロントが関わらないユースケース**（どのコースにも、主語が `ユーザ`／`user`、`フロントエンド`／`frontend`、`システム`／`system`、一覧に無い主語、読めない主語のシーンが、1 つも無いもの。残るのは、`バックエンド` と、`ユーザ` のほかのアクター。主語は、設定の `subjects` を足した一覧で引く。`システムは` で書いた定義では、見分けられないので、ふつうの形（goals のガワつき）で作る）のフロントの choreography は、次の形（`keys` の取り出しと `mutation` が無い。ほかは、ふつうの形と同じ）。フロントの試験の骨組みは、作らず、行も出さない。もうあるフロントの choreography は、`[exists]:` と言うだけ（足りないガワと「鍵が読めない」は、言わない）。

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
- 鍵が読めない書き方（文字で直に書いた鍵など）のファイルは、「読めないので、足りないガワを言えない」と 1 行で言う（落とさない）。フロントの choreography は、`keys` の別名（`[G.X]`）だけを読み、素の名前の鍵（`X: () => …`）があるファイルは、見ずに、`[INFO]: cannot read the keys, so missing shells cannot be listed (write keys with the aliases taken from keys)` と言う（5 節の例）。

## 7. `check` が数える印

- `source` のファイルの中の、`throw new Error("NotImplementedYet: <d>.<u>.<コース>.<シーン>")`（引数は、文字のリテラル 1 つ。テンプレートの文字で、埋め込みの無いものも読む）。
- `<d>.<u>` が定義にあり、そのコースに、その `<シーン>` があるものだけを数える。前の形（`<d>.<u>/<シーン>`）は、読まない（まだ配っていないので）。どの関数の中にあるかは、見ない（案。ガワを写した先でも、名前が合えば数える）。
- 出し方: ユースケースの下に、`[pending]: <コース>/<シーン> (<ファイル>)`（コースは、印の文字から取る。[check.md](check.md) の 6 節）。数の行に、`, [pending] <数>` を足す。`--strict` で、1 つでもあれば 1。
- 入口の印（`<d>.<u>.endpoints.<コース>.<シーン>`。TypeScript の入口のガワ（1 節）と、Java の入口（[scaffold-java.md](scaffold-java.md) の 5 節））も、同じ読み方で数え、`[pending]: entry of <コース>/<シーン> (<ファイル>)` と言う。並びは、シーンの定義の順、（同じシーンなら）入口が先、ファイル、行。

## 8. 分かっている限り

- 設定の `code.tests` の `backend` か `frontend` が `false` なら、その側の試験の骨組みは、作らない（SPEC 8.6 節。`tests: { frontend: false }`。両方 `false` なら、どちらも作らない）。書かない側は、既定のフォルダ。`"beside"` と一緒には、書けない（側ごとに選ぶなら、フォルダの組で書く）。作らない側は、もうあるファイルも見ない。その側の行（`[gen]:`、`[exists]:`）は、出ない。数の行（作った、もうあった）にも、入らない。`true` や、文字と `false` のほかの値は、設定の誤り（2）。
- 試験の置き場（`tests.backend/<u>.spec.ts`）には、ドメインのフォルダが無い（prototype-boilerplate の作り）。ドメインが違って、名前が同じユースケースは、同じ道になり、後のほうが「もうある」になる。

## 9. 出すファイルと、対象の選び方

- **設定のファイルが要る**（無ければ、使い方の誤り 2）。Scenes のファイルを渡せば、そのユースケースだけ。渡さなければ、設定の `usecases` の全部。
- **ドメインの無い定義**（`usecases` の直下のフォルダの中に無い定義）は、`[skip]: <道>: no domain (not in a folder directly under the usecases folder)` と 1 行で言って飛ばす。名指ししたら、使い方の誤り（2）。
- **出すファイル**（ユースケース 1 つに。`<d>` はドメイン、`<u>` はユースケース）。道は、設定のファイルのあるフォルダから見たもの。既定は、prototype-boilerplate の作り。

| ファイル | 置き場（設定の `code` の欄と、既定） | 中身 |
| --- | --- | --- |
| behavior | `behaviors`（`src/implementation/shared/behaviors`）`/<d>/<u>.behavior.ts` | basics と alternatives のシーンごとの、ガワ。入口の候補があれば、入口の型とガワ。依存の型（空）（1 節） |
| バックエンドの choreography | `backendChoreographies`（`src/implementation/backend/choreographies`）`/<d>/<u>.choreography.ts` | behavior を作るだけの、決まった形（2 節） |
| フロントの choreography | `frontendChoreographies`（`src/implementation/frontend-shared/choreographies`）`/<d>/<u>.choreography.ts` | behavior と、goals ごとの `mutation` のガワ（3 節） |
| バックエンドの試験 | `tests.backend`（`src/implementation/test/backend`）`/<u>.spec.ts` | `it.todo` だけ（4 節） |
| フロントの試験 | `tests.frontend`（`src/implementation/test/frontend-shared`）`/<u>.spec.ts` | `it.todo` だけ（4 節） |

- バックエンドが TypeScript のときは、表の、バックエンドの試験とフロントの試験を作らず、振る舞いの試験（[behavior-spec.md](behavior-spec.md)）を作る。フロントの試験を作るのは、バックエンドが Java のときだけ（SPEC 8.7 節）。試験の置き場の欄（`tests.backend`、`tests.frontend`、`"beside"`）は、その骨組みと、振る舞いの試験の置き場に効く。
- **試験の置き場**: `tests` に、フォルダの組（上の表）か、`"beside"`（choreography の隣。`<u>.choreography.spec.ts`）を書く。
- **もうあるファイル**: behavior は、鍵（`[B.X]`、`[A.X]`）の無いシーンのガワを言う。フロントの choreography は、鍵（`[G.X]`）の無い goals の `mutation` のガワを言う（6 節）。ほかのファイルは、「もうある」（`[exists]`）と言うだけ。
- **終わりの符号**: 0。使い方の誤り（設定の誤りを含む）は 2。読めない定義、書けないファイルは 1。
