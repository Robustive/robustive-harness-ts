# 指示書: prototype-boilerplate に、振る舞いの試験の支え（`scenario.ts`）を作る

最終更新: 2026-12-17（8 節に、次のシーンの食い違いの検査が入ったことと、主語の書き分けの予定を書いた）

- 宛先: prototype-boilerplate のセッション
- 出どころ: robustive-harness-ts（ユーザーの手元では、隣の `robustive-d/`。`git@github.com:Robustive/robustive-harness-ts.git` の main）
- 正: 支えの約束と、骨組みの形は、この道具の `docs/specifications/behavior-spec.md`（2 節が約束、3 節が骨組み、4 節が道筋）。決定の経緯は `docs/decisions/037-behavior-spec.md`、`038-next-in-scenes.md`。この文書と食い違ったら、そちらが正
- 取りかかる時期と、取り入れ方（道具を依存に入れる段と一緒にするか）は、prototype-boilerplate のユーザーと決める。この文書は、作るものと、できたと言える条件を書く
- **この道具は、prototype-boilerplate そのものに、支えつきで骨組みを流したことが無い**（6 節）。約束の形で作れない所、合わない所は、支えの側で回避せずに、ユーザーを通して知らせてほしい（7 節）

## 1. 何を作るか

ファイルを 1 つ: `src/implementation/test/support/scenario.ts`。書き出すものは 2 つ。

| 書き出すもの | 役目 |
| --- | --- |
| `useScenarioRunner()` | ユースケースの初めのシーンと、アクターを受けて、フロントとバックエンドの choreography をつないで流し、通ったシーンの並びを返す |
| `todo(what)` | まだ書いていない値の置き物。呼ぶと投げる |

道具（`robustive scaffold`）は、ユースケースごとに、振る舞いの試験の骨組み `src/implementation/test/behavior/<ドメイン>/<ユースケース>.behavior.spec.ts` を作る。骨組みは、この 2 つを読み込む。**支えは、道具が作らない**（つなぎ方が、プロダクトごとに違うため）。Boilerplate が持てば、それを元にしたプロダクトは、初めから持っている。

支えが無いと、`scaffold` は、骨組みは作るが、次を言う。骨組みは、型の検査も、試験も、通らない。

```
[config required]: 振る舞いの試験の支えが無い: src/implementation/test/support/scenario.ts（useScenarioRunner と todo を書き出す。形は README）
```

## 2. 約束（形）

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

/** まだ書いていない値の置き物。呼ぶと、Error("NotImplementedYet: <what>") を投げる */
export function todo(what: string): never
```

守ること:

1. **名前と、引数の順は、このまま**（`useScenarioRunner`、`run(usecase, actor, options?)`、`todo`）。骨組みが、この名前で呼ぶ。
2. **`path` の要素は、シーンの名前**（`R.<ドメイン>.<ユースケース>.keys.<コース>.<シーン>` の値。Robustive-ts 1.4.0 の `keys`）。コースの名前は、付けない。骨組みは、`expect(result.path).toEqual([U.keys.basics.X, …])` で比べる。
3. **`path` は、シナリオの順の 1 本**。フロントで通ったシーンの並びの、渡した所に、バックエンドで通ったシーンの並びを差し込む。渡す前後で重なるシーン（渡した先の初め＝入口と本体の初めの重なり、戻ってきた終わり＝ゴールの重なり）は、1 つにする。入口の印（`endpoints.<名前>`）は、入れない。
   - 例: フロントが `[ユーザは発言を送る, ゴール]`、バックエンドの記録が `[入口のシーン, システムは発言を保存する, ゴール]` なら、`path` は `[ユーザは発言を送る, システムは発言を保存する, ゴール]`（2026-12-17 に、そちらの読みを確かめて、合っていると返した形）。
4. **`useScenarioRunner()` は、`describe` の頭で 1 度呼ばれる**。重い用意（データベース、入口）は、支えの中の `beforeAll`／`afterAll` で、ファイルごとに 1 度だけ行う。`run` は、`it` の中で、何度も呼ばれる。
5. **`todo` は、値の型を問わずに置ける**（戻りの型が `never`）。投げる文は `NotImplementedYet: <what>`。
6. `frontend` と `backend` の中身は、人が、側ごとに確かめたいときのもの。道具は、見ない。形は、上の型の中で、そちらで決めてよい。
7. `options` の中身は、そちらで決める（道具は、渡さない）。分岐に落とすための前の用意（データの仕込み、偽の外のサービスの答え）を、ここで受けるか、試験の中で先に行うかも、そちらで決める。

約束で決めていない所（そちらで決めてよい。決めたら、7 節の形で知らせてほしい）:

- 入口が断った道筋（権限の表の 401／403）で、バックエンドのユースケースが流れないとき。`path` は、フロントの並びだけになる、でよい（2026-12-17 に、そう返した）。
- 画面の操作で始まらないユースケース（別のアクターが流すもの、主語がサービスのもの）と、スマホのもの。`run` が、アクターとユースケースを見て、流し方を分ける、でよい。約束の形で足りなければ、知らせてほしい。
- 例外で終わる道。道具は、ゴールに着く道筋だけを数えるので、骨組みには出ない。

## 3. 骨組みは、支えを、こう使う

道具が作るファイルの形（定義に、分岐の注記 `@next` があるとき）。

```ts
import { describe, expect, it } from "vitest"
import { R } from "@domain/usecases"
import { todo, useScenarioRunner } from "../../support/scenario"

describe(R.catalog.keys.searchBooks, () => {
  const U = R.catalog.searchBooks
  const scenario = useScenarioRunner()

  describe("Basics", () => {
    describe(U.keys.basics.ユーザは本を探す, () => {
      it("should follow the basic course", async () => {
        const result = await scenario.run(
          U.basics.ユーザは本を探す(todo("初めのシーンの値")),
          todo("アクター")
        )
        expect(result.path).toEqual([
          U.keys.basics.ユーザは本を探す,
          U.keys.basics.フロントエンドは手元の目録を絞り込む,
          U.keys.goals.フロントエンドは見つかった本を並べる
        ])
      })
    })
  })

  describe("Alternatives", () => {
    describe(U.keys.basics.フロントエンドは手元の目録を絞り込む, () => {
      describe(U.keys.goals.見つからない場合_フロントエンドは何も無いことを伝える, () => {
        it(`should reach ${U.keys.goals.見つからない場合_フロントエンドは何も無いことを伝える}`, async () => {
          const result = await scenario.run(
            U.basics.ユーザは本を探す(todo("初めのシーンの値")),
            todo("アクター")
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザは本を探す,
            U.keys.basics.フロントエンドは手元の目録を絞り込む,
            U.keys.goals.見つからない場合_フロントエンドは何も無いことを伝える
          ])
        })
      })
    })
  })
})
```

- 流すのは、どの道筋も、基本コースの初めのシーンから。分岐に落とす仕込みは、実装者が、`it` の中（か `options`）で書く。
- 作った直後は、赤（`todo` が投げる。behavior のガワも投げる）。実装者が、`todo(…)` を本物の値に書き換え、behavior を実装すると、通る。
- 初めのシーンが値を受けないとき（定義が `empty`）は、`U.basics.X()` と書く（`todo` を渡さない）。
- `@next` の無い定義では、`describe("Basics")` だけ。ゴールが定義から決まらなければ、期待の並びの終わりは `todo("基本コースのゴール")`。
- 人が書いた、今ある `<ユースケース>.spec.ts` には、道具は触らない。骨組みは、名前が `*.behavior.spec.ts` の、別のファイル。

## 4. 作り方の手がかり

そちらから 2026-12-17 に聞いた、今の試験の作りを元にした手がかり。中身は、そちらで決めてよい。

- 今は、1 本で流す支えは無いが、部品はある（`browserLikePlatform(backend)`、`buildMigrated`、通ったシーンの記録 `CompletionSummary.scenes`）。`useScenarioRunner` は、これらを、ファイルごとに 1 度起こして、`run` のたびに、フロントの choreography を流し、渡した先のバックエンドの記録を集めて、3 節の形の `path` にまとめる。
- 型: `usecase` は、`R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…)` が返すもの（全部のドメインの、どのユースケースでも受ける）。`actor` は、プロダクトのアクターの型。`any` を使わない（骨組みは、`any` を書かない）。
- 置き場 `src/implementation/test/support/`、相対の読み込み `../../support/scenario`、lint と型の設定は、今のまま通る、と聞いている。

## 5. できたと言える条件

1. `src/implementation/test/support/scenario.ts` があり、2 節の 2 つを書き出している。`yarn typecheck` と `yarn lint` が通る。
2. ユースケースを 1 つ選び、3 節の形の試験を手で書いて（道具を依存に入れる前でも、書ける）、`todo(…)` を本物の値にし、**基本コースの `path` が、定義の順と合って、通る**。フロントだけで終わるユースケースと、バックエンドへ渡すユースケースの、両方で確かめる。
3. 分岐のある道筋を 1 つ、前の用意で分岐に落として、`path` が合って、通る。
4. `todo("x")` を残した試験は、`NotImplementedYet: x` で落ちる。
5. 同じファイルの中で `run` を 2 度呼んでも、前の回の記録が混ざらない（`path` は、その回の分だけ）。
6. 道具を入れたあと: `robustive scaffold` を流して、`[config required]: 振る舞いの試験の支えが無い` が出ない。作られた骨組みが、型の検査を通る（試験は、赤でよい）。

## 6. この道具の側で、確かめてあること・いないこと

確かめてある:

- 骨組みの文は、この約束の最小の支え（試験の中の見本）と合わせて、型の検査を通る（道具の試験）。
- 骨組みは、Prettier の形（セミコロン無し、ダブルクォート、末尾カンマ無し、100 桁）で出る。
- Robustive-ts 1.4.0 の型で、`R.<d>.keys.<u>` と `R.<d>.<u>.keys.<コース>.<シーン>` が文字であること（そちらの node_modules を読んで確かめた）。

確かめていない:

- 本物のプロダクトで、支えつきで、骨組みを流して通すこと。
- 画面の操作で始まらないユースケース、スマホのもの、入口が断る道筋で、約束の形が足りること。

## 7. 知らせてほしいこと

ユーザーを通して、robustive-harness-ts に。

- 約束の形（名前、引数、`path` のつなぎ方）で、作れなかった所、変えたい所。
- 約束で決めていない所（2 節の終わり）を、どう決めたか。
- `options` に入れたもの（どのプロダクトでも要りそうなら、約束に足すことを考える）。
- 5 節の条件の結果。

## 8. 合わせて知っておくこと（この道具の、最近の変更）

- 分岐は、Scenes の定義の注記 `@next` で書く（`@from` は、やめた）。定義だけで、分岐まで入った図ができ、骨組みに `Alternatives` まで出る。すすめる流れ（11 の手順）は、`README.ja.md` の「すすめる流れ」と、`rules/typescript.md` の頭。
- `check` は、定義の `@next` の誤り（見つからないシーンなど）で、1 になる。
- `check` は、定義（basics の並びと `@next`）と、behavior の return の、次のシーンの食い違いでも、1 になる（定義にあってコードに無い、コードにあって定義に無い、の両方。まだガワのシーンは、言わない）。**`@next` を書いていない分岐のあるプロダクトは、道具を新しくすると、`check` が落ちる。** 道具を新しくするときに、定義に `@next` を書く作業が要る（この道具の見本 3 つでは、26 行を足した。図は、変わらなかった）。
- **主語の書き分け（これから。ユーザーの意向。2026-12-17）**: フロントとバックエンドに分かれたプロダクトでは、`システムは…` を、`フロントエンドは…`／`バックエンドは…` に書き分ける形にする。設定に `architecture: "client-server"` と書いたプロダクトで、`システムは…` を誤りにする案（サーバーの出てこないプロダクトは `architecture: "standalone"` で、`システムは…` を書ける）。細かい所（書かないときの読み方、誤りの重さ）は、未確定で、まだ作っていない。今の道具では、`システムは…` のままで通る。そちらの D-50（主語の書き換えを入れない）は、これが入るときに、見直すことになる。入口の道と、答えのシーンの文字が変わる代償は、聞いている。決まったら、知らせる。
- 登録の表（`requirements.generated.ts`、`choreographies.generated.ts`）は、道具が作る（前に知らせたとおり）。
