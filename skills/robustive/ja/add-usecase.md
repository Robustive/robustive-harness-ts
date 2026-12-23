# 新しいユースケースを足す

書き方は、規約の写し（`robustive-definitions.md`、`robustive-typescript.md`）に従う。この文は、順番と、確かめることだけ。

## 手順

1. 人の言う機能を、シナリオ（基本コースと代替コース）の文にする。だれが始めるか（アクターの種別）、どこで分かれるか、どこで終わるか（ゴール）を書き出す。
2. 定義を書く: `<usecases>/<ドメイン>/<ユースケース>.ts` に、Scenes と、`Scenario` を継ぐクラス（`static scenes`、`static authorizations`）。分岐は `@next`。新しいアクターの種別が要れば、先に足す。
3. `robustive visualize <定義のファイル>` で図を作る。図（`.robustive.svg`）を、ドラフトの PR に貼るなどして、人に流れを確かめてもらう。画面がまだ無いことによる赤（呼び出し箇所なし）は、このときは許す。
4. `robustive scaffold` で、雛形（behavior、choreography、振る舞いの試験の骨組み）と、登録の表を作る。
5. プロダクトの型の検査（`tsc --noEmit` など）を流し、止まった所を埋める。behavior の依存（`<Usecase>Dependencies["backend"]`）に項目を足したら、`dependencies.ts` で、その依存を渡す。
6. 入口（`endpoints`）のガワを書く: 来た値の形だけを確かめ、同じ名前のシーンへ進む。形が悪ければ `InvalidEntryValues` を投げる。
7. シーンのガワ（`throw new Error("NotImplementedYet: …")`）を、注釈にある次のシーンへの `return` に書き換える。行き先は、定義の `@next` に合わせる。
8. 画面から、`trigger(R.<ドメイン>.<ユースケース>.basics.<シーン>(…))` で始める。
9. 振る舞いの試験の骨組み（`<ユースケース>.behavior.spec.ts`）の置き物を埋めて、流す。`robustive scaffold` をもう一度流すと、試験の無い道筋を言うので、足す。
10. `robustive update` で図を作り直し、`robustive check` を流す。言われたことは [fix-check.md](fix-check.md) の手順で直す。
11. 定義、コード、試験、図、目次を、PR に入れる。`update` の言った違いを、PR の説明に貼る。

## 確かめること

- `robustive check` が 0 で終わる。警告（読めなかった式など）も、出たら直す。
- そのユースケースに `[pending]`（まだ書いていない印）が残っていない。
- 登録の表（`*.generated.ts`）、規約の写し、このスキルを、手で直していない。
- 振る舞いの試験が通る。
