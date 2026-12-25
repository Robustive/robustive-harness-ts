# 新しいユースケースを足す

バックエンドが TypeScript のときの手順（Java なら、`robustive-java.md` の「すすめる流れ」）。書き方は、規約の写し（ドメインの `robustive-definitions.md`、実装の `robustive-typescript.md`）に従う。この文は、順番と、確かめることだけ。

## 手順

1. 人の言う機能を、シナリオ（基本コースと代替コース）の文にする。だれが始めるか（アクターの種別）、どこで分かれるか、どこで終わるか（ゴール）を書き出す。
2. 定義を書く: `<usecases>/<ドメイン>/<ユースケース>.ts` に、Scenes と、`Scenario` を継ぐクラス（`static scenes`、`static authorizations`）。分岐は `@next`。新しいアクターの種別が要れば、先に足す。
3. `robustive visualize <定義のファイル>` で図を作る。図（`.robustive.svg`）を、ドラフトの PR に貼るなどして、人に流れを確かめてもらう。画面がまだ無いことによる赤（呼び出し箇所なし）は、このときは許す。
4. `robustive scaffold` で、雛形（behavior、choreography、振る舞いの試験の骨組み）と、登録の表を作る。
5. プロダクトの型の検査（`tsc --noEmit` など）を流し、止まった所を埋める。型の検査は、6 と 7 で書き足したあとにも、もう一度流す（依存を足すと、渡す所で止まる）。behavior の依存（`<Usecase>Dependencies["backend"]`）に項目を足したら、`dependencies.ts` で、その依存を渡す。
6. 入口（`endpoints`）のガワ（`async () =>`）を書く: 引数は `(raw, actor)`（使うものだけ書く。`actor` は、宣言で、そのシーンを始められる種別に絞ってある）。来た値の形だけを確かめ、同じ名前のシーンへ進む。形が悪ければ `InvalidEntryValues` を投げる。権限とデータに依る確かめは、シーンの処理に書く。
7. シーンのガワ（`throw new Error("NotImplementedYet: …")`）を、注釈にある次のシーンへの `return` に書き換える。行き先は、定義の `@next` に合わせる。画面のシーンから入口のシーンをバックエンドへ渡すときは、雛形の注釈の形（`frontend.handOverToBackend(…)`）で、入口へ渡す。渡す口（依存の `handOverToBackend` と、フロントの choreography の `createHandOverToBackend(context.backend)`）は、雛形が済ませている（ドメインの規約の決まり 9 の例）。土台の context の形が違うプロダクト（たとえば `context.platform.backend`）では、この 1 行を、土台に合わせて直す（型の検査が、行を指す）。引数の `_dependencies`、`_actor`、`_scenario` は、使う形（`{ frontend }`、`actor`、`scenario`）に直す。権限で断られたときの行き先（behavior の終わりの、注釈の `unauthorized`）は、注釈を外し、シーンごとにゴールを 1 つ選ぶ。フロントの choreography の goals のガワ（`mutation`）は、画面の状態を変える処理に書き換える（変えるものが無ければ、空の関数）。シーンの本体でアクターから名義を取るときは、雛形の注釈の形（`entrypointsOf(…).<コース>[B.<シーン>].canBeInteractedBy(actor)` で絞り、絞れなければ `entryRefusalOf` で reject）で取る。
8. 画面から、`trigger(R.<ドメイン>.<ユースケース>.basics.<シーン>(…))` で始める。土台の `trigger(usecase, actor)` は、フロントのサービス（`frontend-shared/service.ts` の `createFrontendService`）が持つ。バックエンドへの届け方（`BackendPort`。HTTP など）と、アクターの作り方は、プロダクトが書く。
9. 振る舞いの試験の骨組み（`<ユースケース>.behavior.spec.ts`）の置き物を埋めて、流す。アクターの置き物 `todo("アクター（<種別>）")` は、道筋ごとに、流せる種別を言う。その種別のアクターに置き換える（`nobody` は `new Nobody()`）。「<シーン> では nobody として断られる」と言う道筋（バックエンドでだけ断られる）は、初めの種別のアクターで始め、3 つめの引数に `{ backendActor: new Nobody() }` を渡す。バックエンドの依存を変える道筋（もう登録がある、など）は `{ backend: createBackendChoreographies({ … }) }`（試験の支え `scenario.ts` の `ScenarioOptions`）。`robustive scaffold` をもう一度流すと、試験の無い道筋を言うので、足す。
10. `robustive update` で図を作り直し、`robustive check` を流す。言われたことは [fix-check.md](fix-check.md) の手順で直す。
11. 定義、コード、試験、図、目次を、PR に入れる。`update` の言った違いを、PR の説明に貼る。図を PR の説明に貼るときは、図をコミットしてプッシュしたあとの、コミットの番号の URL で指す（ブランチの名前でなく。ブランチを消しても出るように）。ファイルの名前の日本語は、パーセントの形に直す。図が多いときは、主なものだけを貼り、残りは目次へのリンクにする。

## 確かめること

- `robustive check` が 0 で終わる。警告（読めなかった式など）も、出たら直す。
- そのユースケースに `[pending]`（まだ書いていない印）が残っていない。
- 登録の表（`*.generated.ts`）、規約の写し、このスキルを、手で直していない。
- 振る舞いの試験が通る。
