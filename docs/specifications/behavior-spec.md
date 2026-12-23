# 振る舞いの試験の骨組み（`<ユースケース>.behavior.spec.ts`）

最終更新: 2026-12-24（アクターの置き物を、権限で断られる道筋では断られる人にし、置き物の文を設定の language の言葉で出すことを書いた）

正は [`docs/SPEC.md`](../SPEC.md) の 8.9 節。ここは、骨組みの文の形、支えの約束、道筋の数え方、言う文。根拠は [decisions/037](../decisions/037-behavior-spec.md)。見本にしたのは、Inspector の `hello.spec.ts`（ユースケースを初めのシーンから流し、通ったシーンの並びを確かめる試験）。

振る舞いの試験は、ユースケースを、初めのシーンから、フロントとバックエンドをつないで 1 本で流し、**シナリオの順に通ったか**を確かめる。道具が作るのは、枠と、道筋と、通るシーンの並びの期待。人が書くのは、アクター、初めのシーンの値、前の準備、並びのほかの期待（終わりの値など）。機能の試験（権限、上限、応答の形）は、人が、別のファイルに書く。

## 1. いつ、どこに作るか

- **バックエンドが TypeScript のプロダクトだけ**（`code.backend` が `"typescript"`）。バックエンドが Java のプロダクトには、作らない（ユーザーの決定。vitest の中で、Java の振る舞いを流せない）。Java のプロダクトの試験の骨組みは、今までどおり（フロントの `it.todo` と、Java の `<Usecase>BehaviorTest`）。
- **置き場**: `code.tests.behavior`（既定は `src/implementation/test/behavior`）`/<ドメイン>/<ユースケース>.behavior.spec.ts`。`false` なら、作らない（標準出力にも言わず、もうあるファイルも見ない）。`code.tests` が `"beside"` なら、behavior の隣（`<behaviors>/<ドメイン>/<ユースケース>.behavior.spec.ts`）。
- **無いときだけ作る**（1.2 節）。ドメインのあるユースケースの全部に（behavior がもうあるユースケースにも。画面の操作で始まらないユースケースにも。ユーザーの決定）。
- **前の骨組みは、作らない**: バックエンドが TypeScript のとき、`<ユースケース>.spec.ts`（バックエンドとフロントの、`it.todo` だけのファイル）は、もう作らない。`code.tests.backend`、`code.tests.frontend` は、バックエンドが Java のときの、フロントの骨組みにだけ使う。もうあるファイル（人が書いた同じ名前の試験を含む）には、触らず、言わない。

## 2. 支えの約束

つなぎ方は、プロダクトごとに違う（choreography どうしを偽の受け渡しでつなぐ、HTTP の入口を通す、など）ので、**支えは、プロダクトが持つ**。道具は、形だけを決める。

- 置き場: `code.tests.scenarioSupport`（既定は `src/implementation/test/support/scenario.ts`）。骨組みは、自分の場所からの相対の道で読み込む。
- 書き出すもの:

```ts
/** ファイルごとに 1 度だけ起こす（describe の頭で呼ぶ。起こすのと閉じるのは、支えが beforeAll／afterAll で行う） */
export function useScenarioRunner(): {
  run(
    usecase: /* R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…) が返すもの */,
    actor: /* プロダクトのアクター */,
    options?: /* プロダクトが決める（前の準備など） */
  ): Promise<{
    /** シナリオ全体の、通ったシーンの並び（フロントとバックエンドを、1 本につないだもの） */
    readonly path: readonly string[]
    /** フロントで通ったシーンの並び */
    readonly frontend: readonly string[]
    /** バックエンドで通ったシーンの並び（要求ごと） */
    readonly backend: readonly (readonly string[])[]
  }>
}

/** まだ書いていない値の置き物。呼ぶと、`Error("NotImplementedYet: <what>")` を投げる */
export function todo(what: string): never
```

- **並びの要素**は、シーンの名前（`R.<ドメイン>.<ユースケース>.keys.<コース>.<シーン>` の値。Robustive-ts の `keys`）。コースの名前は、付けない。`path` は、シナリオの順: フロントで通ったシーンに、バックエンドで通ったシーンを、渡した所に差し込み、渡す前後で重なるシーン（渡した先の初めと、戻ってきた終わり）は、1 つにする。入口の印（`endpoints.<名前>`）は、`path` に入れない（`backend` の形は、プロダクトが決めてよい）。
- 道具が確かめるのは `path` だけ（ユーザーの決定。フロントとバックエンドの分け目は、定義からは分からず、受け渡しの作りで変わる）。`frontend` と `backend` は、人が、側ごとに確かめたいときに使う。
- **`init` が置く支え**（SPEC 8.10 節。バックエンドが TypeScript のとき）は、この約束の形に、次を足したもの: `options` は `{ backend?: <バックエンドの choreography の表>; backendActor?: <アクター> }`（`backendActor` は、バックエンドが見るアクター。既定は、フロントと同じ。フロントではサインインしているのに、バックエンドではセッションが切れている、などの道筋を流すため。見本のユースケースの、バックエンドの権限の行き先の道筋は、これで流す）。バックエンドが 404（入口に無いシーン）を返して失敗したら、`the backend has no endpoint <d>.<u>.endpoints.<コース>.<シーン> (write it in endpoints of the behavior, and in <Usecase>Endpoints)` と言って投げ直す（もとの誤りは `cause`）。バックエンドの記録の、入口で同じ名前のシーンが 2 度続くもの（来た値と、入口が返したもの）は、1 つにする（`path` は変わらない）。
- 支えのファイルが無ければ、骨組みは作り、`# Registry` の節のあとでなく、TypeScript の節の終わり（数の行の前）に `[required]: no behavior test support: <道> (export useScenarioRunner and todo; see the README for the form)` と言う（ラベルは、ユーザーの決定。2026-12-18。前は `[config required]`。設定の話でないので、替えた）。骨組みを作らない設定（`code.tests.behavior: false`）なら、支えは見ず、言わない。

## 3. 骨組みの文

```ts
import { describe, expect, it } from "vitest"
import { R } from "@domain/usecases"
import { todo, useScenarioRunner } from "../../support/scenario"

describe(R.lending.keys.returnBook, () => {
  const U = R.lending.returnBook
  const scenario = useScenarioRunner()

  describe("Basics", () => {
    describe(U.keys.basics.ユーザは返却する, () => {
      it("should follow the basic course", async () => {
        const result = await scenario.run(
          U.basics.ユーザは返却する(todo("初めのシーンの値")),
          todo("アクター（member）")
        )
        expect(result.path).toEqual([
          U.keys.basics.ユーザは返却する,
          U.keys.basics.システムは貸出を確かめる,
          U.keys.basics.システムは返却を記録する,
          todo("基本コースのゴール")
        ])
      })
    })
  })
})
```

- **名前の文字を、じかに書かない**（ユーザーの決定。2026-12-17）: `describe` の名前は `R.<ドメイン>.keys.<ユースケース>`。ユースケースは `const U = R.<ドメイン>.<ユースケース>` に受け、シーンを作るのは `U.<コース>.<シーン>(…)`、期待の並びの要素は `U.keys.<コース>.<シーン>`。名前を変えたとき、型の検査で分かる。
- **まとまり**（ユーザーの決定。2026-12-17）: 基本コースの試験は、`describe("Basics", () => { … })` の中の、名前が初めのシーンの `keys`（`U.keys.basics.<初めのシーン>`）の `describe` の中の、`it("should follow the basic course", …)`。流すのと確かめるのは、`it` の中で行う（`describe` の中で流さない。失敗が、その試験の赤として出て、支えが、ファイルごとに 1 度だけ起こせる）。`describe` には、`async` を付けない。基本コースのほかの道筋は、`describe("Alternatives", () => { … })` の中に、外れる前のシーンと分岐のシーンの 2 段の `describe` と、道筋ごとの `it` で置く（4 節。雛形のときにも、定義の `@next` から分かる道筋は、書く）。`Basics`、`Alternatives`、`should follow the basic course`、`should reach` の文字は、シーンの名前の言葉によらず、この英語。
- **アクターの置き物**（ユーザーの決定。2026-12-22。SPEC 8.9 節）: 基本コースの初めのシーン（どの道筋も、ここから流す）を始められる人（`static authorizations` の鍵。図のアクターと同じ求め方。SPEC 4.12.1 節）のうち、定義の順で初めの 1 人を、`todo("アクター（<鍵>）")` の形で書く（上の例は、`static authorizations = { member: { basics: ["ユーザは返却する"] } }` の定義のとき）。名前は、鍵そのまま（設定の `subjects.actors` の名前でなく。試験で書くのは、鍵のほう）。始められる人がいなければ（`authorizations` が無い、読めない、初めのシーンが、どの並びにも無い）、`todo("アクター")`。4 節の、足す文の `it` の中も、同じ。道筋は、増やさない（断られる試験も、人ごとの試験も、出さない）。もうある試験の置き物（前の `todo("アクター")` も）は、見分けに使わず、何も言わない。
- **権限で断られる道筋は、断られる人を言う**（ユーザーの決定。2026-12-24。道筋ごとに、その道筋を流せる人）: 基本コースのほかの道筋のうち、権限で断られる道筋は、`todo("アクター（<断られる種別>）")`。
  - **見分け方**（案。定義だけから。骨組みを作るときは、behavior の `unauthorized` の表が、まだ注釈なので）: 道筋の終わりが、`static authorizations` の並びにあるシーン S からゴール G への線で、S を始められない種別があり、G が**断りのゴール**のとき。**知っている種別**は、設定の `subjects.actors` の鍵（書いた順）と、`authorizations` の鍵（`init` の設定は `nobody` と `authenticatedUser` を書くので、`nobody` が入る）。S を始められない種別は、知っている種別のうち、S の並びに無いもの。断りのゴールは、始められない種別のある並びのシーンの全部（**2 つ以上**）から、定義の線（basics の並びの次と `@next`）で進めるゴール（`unauthorized` の表が、並びのシーンの全部を、同じゴールへ送る形なので。`init` の見本と同じ）。並びのシーンが 1 つだけなら、断りのゴールと、ふつうのゴールの見分けが付かないので、見分けない（今までどおり、始められる人）。基本コースは、断られる道筋と見ない。
  - **断られる人**: S が初めのシーンなら、S を始められない種別の初めの 1 人（`todo("アクター（nobody）")`）。S があとのシーンなら、初めのシーンを始められて、S を始められない種別の初めの 1 人。いなければ（初めのシーンを始められる人は、みな S も始められる。フロントではサインインしているのに、バックエンドでは切れている、などの道筋）、`todo("アクター（<始められる人>。<S> では <断られる種別> として断られる）")`（`init` の支えなら、`{ backendActor: … }` で流す。2 節）。
- **言葉**（ユーザーの決定。2026-12-24。SPEC 8.10 節）: 置き物の文は、設定の `language` の言葉で出す。既定（`ja`）は、この文書のまま。`en` なら、`todo("values of the first scene")`、`todo("actor (<鍵>)")`、`todo("actor")`、`todo("actor (<始められる人>, refused as <断られる種別> at <S>)")`、`todo("goal of the basic course")`。4 節の言う文の中の置き物（`replace todo("…") with …` の文も）も、同じ言葉。`Basics` などの `describe`／`it` の名前は、もとから英語（言葉で変えない）。もうある骨組みを読む所（試験があるか、置き物のままか）は、置き物の文を見ない（`todo(…)` の呼び出しかだけを見る）ので、言葉を途中で変えても、同じに動く。
- 流すのは、基本コースの初めのシーン。そのシーンが値を受けなければ、引数なしで呼ぶ（置き物を渡すと、型の誤りになる）。
- 期待の並びは、定義の basics の全部を、書いた順に。終わりは、ゴールが 1 つだけなら、そのゴール（`U.keys.goals.<名前>`）。2 つ以上か、無ければ、置き物 `todo("基本コースのゴール")`（どのゴールかは、定義からは決まらない）。
- **定義の `@next` から、全部の道筋を書く**（ユーザーの決定。2026-12-17。SPEC 1.5 節、4.7 節）: 骨組みを作るとき、定義だけ（basics の並びと `@next`。behavior は、読まない）から、4 節と同じ数え方で道筋を数え、基本コースのほかの道筋があれば、`describe("Basics")` のあとに、`describe("Alternatives", () => { … })` を書く。中の形（2 段の `describe`、`it` の名前、並び、流し方、期待の並び）は、4 節の「置く所と名前」と同じ。`@next` が 1 つも無い定義では、ほかの道筋が出ないので、`Alternatives` を書かない（今までと同じ骨組み）。
- **基本コースのゴール**: 定義から数えた道筋に、基本コース（basics の全部を順に通り、ゴールに着く、初めの道筋）があれば、期待の並びの終わりは、そのゴール。無ければ（basics の終わりのシーンに、ゴールへの `@next` が無い）、上の決まり（ゴールが 1 つならそれ、ほかは置き物）。
- `R` の読み込みの道と、識別子でないシーンの名前の書き方は、behavior の雛形と同じ決まり。上の例は、別名の形（`code.imports: "alias"`）。既定（`"relative"`）は、骨組みの置き場からの相対の道（`R` は、設定の `usecases` のフォルダの `index.ts`。既定の置き場なら `import { R } from "../../../../domain/usecases"`。[scaffold-typescript.md](scaffold-typescript.md) の 0.1 節）。
- 作った直後は、**赤**（ユーザーの決定）: 置き物が投げ、behavior のガワも投げる。値を埋め、実装すると、通る。
- 決まった 1 つの形で出す（D-5）。使わない読み込みを、書かない。`any` を、書かない。

## 4. 試験の無い道筋を言う

骨組みのファイルがもうあるとき、`scaffold` は、**図と同じ読み**（basics の並び、定義の `@next`、behavior の、次のシーンへの return の、足し合わせ。SPEC 4.2 節、4.3 節）で道筋を数え、試験の無い道筋を、標準出力に言う（足りないガワと、同じ扱い。ファイルは、書き換えない）。

- **道筋**: 基本コースの初めのシーンから、線をたどって、**ゴール（goals のシーン）に着くまで**の、シーンの並び（要素は、コースとシーンの名前の組）。ゴールでないシーンで止まる枝（まだガワだけのシーン、読めなかった式の先）は、道筋にしない（書きかけの behavior で、途中までの試験を言わないため）。同じシーンを 2 度通らないものだけ（輪は、1 周めで止める）。数える線は、読めた線だけ（読めなかった式の先は、数えない）。並びは、深さ優先で、線の並び（図と同じ順）。
- **試験があるか**: 骨組みのファイルのどこかに、要素の数と並びが、その道筋と同じ配列の書き方（`[…]`）があれば、ある。要素は、`keys` からの取り出し（終わりが `.keys.<コース>.<シーン>` か `.keys.<コース>["<シーン>"]` の式）か、シーンの名前の文字。ほかの式（置き物 `todo(…)` など）の入った配列は、数えない。
- **置く所と名前**（ユーザーの決定。2026-12-17）: 基本コース（basics の全部を順に通り、ゴールに着く、初めの道筋）は、`describe("Basics")` の中の、`describe(U.keys.basics.<初めのシーン>)` の中の、`it("should follow the basic course")`。ほかの道筋は、`describe("Alternatives")` の中の、**2 段の `describe`** の中の `it`: 外の段は、**外れる前のシーン**（基本コースの上で、その道筋が外れる、すぐ前のシーン）の `keys`。中の段は、**分岐のシーン**（その道筋が、基本コースから初めて外れたシーン）の `keys`（分岐のシーンの名前を、決まりどおり `〜の場合_` で書いていれば、説明に、条件が出る）。`it` の名前は、着くゴールを言う `` `should reach ${U.keys.goals.<ゴール>}` ``。同じ外れる前のシーンの道筋は、1 つの外の `describe` に、その中で、同じ分岐のシーンの道筋は、1 つの中の `describe` にまとめる。
  - 流すのは、どの道筋も、基本コースの初めのシーンから（途中のシーンからは、流さない。前の処理（トランザクションなど）があるため）。その分岐に落ちるように、前もって仕込むのは、実装者。確かめるのは、道筋の全体（`result.path`）。
  - **並び**（ユーザーの決定。2026-12-17）: 外の `describe` は、シナリオの順（外れる前のシーンが、基本コースの上で早いものから）。中の `describe` と `it` は、道筋を数えた順（線の並び）で、初めに出た順。
  - シーンの全部を入れ子にする形は、取らない（ユーザーと比べた。道筋を、`describe` の連なりと、期待の並びの 2 か所に書くことになり、基本コースにシーンを足すと、下の全部の字下げが動くため）。
  - 同じ中の `describe` の中で、`it` の名前が重なれば（分岐のあとの道が違って、同じゴールに着く）、2 つめから、終わりに ` (2)`、` (3)`。`from` の書き添えは、やめた（外の段が、元を言う）。
- **言う文**（ファイルの `[exists]` の行の下。足りないガワと同じ字下げ）:

```
        [exists]: src/implementation/test/behavior/application/hello.behavior.spec.ts
              [missing]: untested paths (add to describe("Alternatives")):
                describe(U.keys.basics.システムはユーザ情報を取得する, () => {
                  describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {
                    it(`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`, async () => {
                      const result = await scenario.run(
                        U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
                        todo("アクター（member）")
                      )
                      expect(result.path).toEqual([
                        U.keys.basics.ユーザはHelloを送る,
                        U.keys.basics.システムはActorを確認する,
                        U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
                        U.keys.basics.システムはユーザ情報を取得する,
                        U.keys.goals.Nobodyの場合_システムは返事をする
                      ])
                    })
                  })
                })
```

- 見出しの行は、足す所ごとに 1 つ: 基本コースの道筋なら `untested paths (add to describe("Basics")):`、ほかは `untested paths (add to describe("Alternatives")):`（その下に、基本コースは `describe(初めのシーン)` と `it`、ほかは、外れる前のシーンの `describe`、その中の分岐のシーンの `describe`、その中の、試験の無い道筋の `it` を並べる。同じ `describe` が、もうファイルにあっても、同じ形で言う。人が、中の `it` だけを足す。名前の重なりは、ファイルに今ある試験でなく、読んだ道筋の全部で決める）。`describe("Alternatives")` が、まだファイルに無くても、同じ文で言う（人が、まとまりごと足す）。
- **骨組みの置き物が残っているとき**: 基本コースの道筋に試験が無く、ファイルに、終わりの要素だけが置き物（`todo(…)`）で、その前の要素が、道筋のゴールの前までと同じ配列があれば、`it` を足すとは言わず、置き物を書き換えると言う（足すと、同じ名前の `it` が 2 つになる）:

```
              [missing]: the basics goal is still a placeholder (replace todo("基本コースのゴール") with the line below):
                U.keys.goals.フロントエンドは見つかった本を並べる
```

- 道筋が 1 つも読めない（`@next` が無く、behavior が、まだガワだけ）なら、何も言わない。
- 数の行の `[missing]` に、道筋 1 つを 1 と数える。
- `check` は、試験の無い道筋を、見ない（案。`scaffold` が言う）。

## 5. 設定

```ts
code: {
  tests: {
    behavior: "src/implementation/test/behavior",              // false で、作らない
    scenarioSupport: "src/implementation/test/support/scenario.ts"
  }
}
```

`"beside"` のときの支えの置き場は、既定（`src/implementation/test/support/scenario.ts`）。変えるなら、フォルダの組で書く。
