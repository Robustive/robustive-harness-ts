# 渡されたユースケースを埋める（バックエンド）

バックエンドの手順。書き方の決まりは、ここに書かない（このフォルダの `robustive-java.md` に従う）。

## 手順

1. `robustive check --project <バックエンドの名前>` を流す。見出し（`# backend: <名前>`）の下の、ユースケースごとの `[pending]` の行が、書く所（`<Usecase>Behavior` のメソッド）。`entry of …` は入口のメソッド、ほかはシーンのメソッド。
2. 骨組み（`<Usecase>Behavior`、`<Usecase>BehaviorTest`）が無いか、中立の形と Java の層の行が `[ok]` でなければ、コーディネーターに `robustive scaffold` を頼む（このフォルダでは流さない）。
3. 入口のメソッド（`endpoints` の欄）を書く: 来た値の形だけを確かめ、注釈にある、同じ名前のシーンへ進む `return` に書き換える。アクターも `deps` も使わない。形が悪ければ `InvalidEntryValues` を投げる（Usecase API は 400）。
4. シーンのメソッド（`scenes` の欄）を書く: 印の行（`throw new NotImplementedYet("…")`）を、注釈にある次のシーンへの `return` に書き換える。`return` の先は、定義の `@next` のとおりにする。名義を取る、データを引く、権限を確かめるのは、ここ。
5. 使う口（リポジトリなど）は、`<Usecase>Behavior.Deps` の record に足し、メソッドの中で `deps` から使う。道具の作る `BehaviorDelegates` に渡す `Deps` の組み立ては、Usecase API の置き場（`implementation` の `backend` のパッケージ）の `BackendDependencies.java` に足す（ユースケースを足したら、依存の無いユースケースも。入れ忘れは、コンパイルが止める）。
6. 権限で断られたときの行き先が要るなら、`unauthorized` の欄に、雛形の注釈の形で書く（サインインしていない人（設定の `subjects.actors` で `signsInAs` を持つ種別。`ActorKind` の `unauthenticated()` が true）が断られたときだけゴールを返し、ほかは `null`。注釈の形は `if (actor.kind() instanceof ActorKind kind && kind.unauthenticated())`。前の版の道具が書いた骨組みの注釈が `actor.kind() == ActorKind.nobody` なら、この形に直す）。
7. 試験の骨組み（`<Usecase>BehaviorTest`）を、本物の試験に書き換える（骨組みは、振る舞いを書くと落ちる）。
8. このプロジェクトのコンパイルと試験を流す（このフォルダで `gradle build`）。HTTP で 1 往復を確かめるなら、`gradle :implementation:bootRun` で起こし、`POST /api/domain/<ドメイン>/usecase/<ユースケース>/course/<コース>/scene/<シーン>` に値を送る（アクターを決める口は `ActorResolver`）。
9. `robustive check --project <バックエンドの名前>` を、もう一度流す。`[pending]` のほかに何か出たら、[fix-check.md](fix-check.md) に沿って直す。
10. Java の分が済んだら、頼んだ相手（コーディネーターか、ほかのエージェント）へ、そう伝える。図の作り直しは、こちらでは流さない。

## 確かめること

- `robustive check --project <バックエンドの名前>` が 0 で終わり、`[pending]` の行が無い。
- 道具が持つ層、中立の形、定義と入口の型、規約の写し、このスキル、`CLAUDE.md` の節を、書き換えていない。
- Java のコンパイルと試験が通る。
