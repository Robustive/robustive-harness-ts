# 指示書: Robustive の Java の実行の仕組みを、別のリポジトリから配る

最終更新: 2026-12-15（初めて書いた）

- 宛先: Robustive の Java 版のリポジトリを、新しく作るエージェント
- 出どころ: robustive-harness-ts（Scenes の定義から、図と、コードの雛形を作る道具）
- 正: 決まったことは、新しいリポジトリの `docs/SPEC.md` に書く。この文書は、頼むことと、案

## 1. 頼むこと

robustive-java-poc の `java/robustive`（実行の仕組み。JDK だけに依る、約 1,000 行）を、独り立ちしたライブラリとして、新しいリポジトリに切り出し、配れるようにする。robustive-harness-ts の `scaffold` が作る Java の雛形は、このライブラリを使う。

**決まっていること（ユーザー。2026-12-15）**

- Java の実行の仕組みは、プロダクトでも、robustive-harness-ts でもなく、**別のリポジトリが配る**。
- 雛形の「まだ書いていない」の印の言葉は、`NotImplementedYet`（試作の `NotWritten` から変える）。

## 2. 今あるもの（robustive-java-poc。読むだけ。直さない）

| もの | 場所 |
| --- | --- |
| 実行の仕組み（パッケージ `robustive`） | `java/robustive/src/main/java/robustive/` |
| その試験 | `java/robustive/src/test/java/robustive/` |
| ビルド（Gradle。版は 1 か所） | `java/build.gradle.kts`、`java/settings.gradle.kts`、`java/gradle/libs.versions.toml` |
| 仕組みの決まり | `docs/SPEC.md` の 6.3 節、6.12 節 |
| 生成の道具が作る Java の形 | `docs/specifications/scene-contract.md` の 5 節 |
| Java を読むための決まり | `.claude/rules/java.md` の「振る舞いの書き方」 |

型: `Actor`、`Choreography`、`Completion`、`Context`、`Course`、`Discriminator`、`FailureReason`、`NotWritten`、`Omittable`、`RawValue`、`RawValues`、`Result`、`Scenario`、`Scene`、`SceneNotFound`、`ShouldNotRunHere`、`Start`、`Usecase`。

生成物（シーンの型、振る舞いの抽象クラス）が読み込んでいるのは、`Usecase`、`Choreography`、`ShouldNotRunHere`、`SceneNotFound`、`Scene`、`RawValues`、`Context`、`RawValue`、`Course`。手で書く骨組みは、`NotWritten` を投げる。

## 3. 仕様の案

- **中身は、試作の `java/robustive` を、そのまま移す。** 依存は JDK だけ（Spring、DB、HTTP を読まない）、という決まりを、引き継ぐ。層の守りの試験（ArchUnit）も移す。
- **`NotWritten` を、`NotImplementedYet` に改める。** 文字の形は、TypeScript の印（`NotImplementedYet: <ドメイン>.<ユースケース>/<シーン>`）と揃える案: `new NotImplementedYet("<ドメイン>.<ユースケース>/<シーン>")` で、`getMessage()` が `NotImplementedYet: <ドメイン>.<ユースケース>/<シーン>` を返す。robustive-harness-ts の `check` は、Java のソースの `throw new NotImplementedYet("…")` を、構文から数える。
- **パッケージの名前**は、今の `robustive` のままか、逆さのドメインの形（`dev.robustive` など）にするかを、決める。
- **試験の中の見本**（`sample/`）は、ライブラリの試験として残す。プロダクトの名前を、入れない。
- **Robustive-ts と、言葉を揃える**（`Scenario`、`Context`、`Course`、basics／alternatives／goals）。食い違いがあれば、一覧にして、ユーザーに確かめる。

## 4. 決める点（ユーザーに確かめる）

1. リポジトリの名前と、置き場（組織）。
2. 配り方: Maven Central、GitHub Packages、当面は、ソースを指す形（Gradle の composite build）のどれか。グループとアーティファクトの名前、版の付け方。
3. パッケージの名前（3 節）。
4. 対象の Java の版（試作の版は、`java/gradle/libs.versions.toml` と `java/build.gradle.kts`）。
5. `NotImplementedYet` の形（3 節の案でよいか）。
6. 試作（robustive-java-poc）を、このライブラリに依る形へ、いつ切り替えるか（このリポジトリからは、直さない。頼むだけ）。

## 5. robustive-harness-ts との約束

決まったら、新しいリポジトリの `docs/handoff/` に、robustive-harness-ts 向けの返事を置く。要るもの:

- 依存の書き方（グループ、アーティファクト、版。Gradle の 1 行）。
- パッケージの名前と、公開の型の一覧（名前を変えたものは、前の名前との対応）。
- 生成物が使う所の形（シグネチャ）: `Usecase`、`Scene`、`Course`、`Context`、`Choreography`、`RawValue`、`RawValues`、`ShouldNotRunHere`、`SceneNotFound`、`@Omittable`、`@Discriminator`。試作から変えたものがあれば、その違い。
- `NotImplementedYet` の、コンストラクタと、文字の形。
- 仕組みの版と、雛形の形が、合わなくなったときに、どこで分かるか（コンパイルの誤りになる、でよい）。

robustive-harness-ts は、パッケージの名前を、設定で受け取る（既定は、このライブラリの名前）。**公開の型の名前と、シグネチャを変えるときは、雛形も、同じ時期に直す要がある**ので、知らせる。

## 6. 範囲の外

- 生成の道具（`tools/scene-contract/`）: robustive-harness-ts に移す（そちらの仕事）。
- Java の読み手（図を作るために、Java のソースを読む所）: robustive-harness-ts の仕事。
- Spring、DB、HTTP の層（試作の `java/backend`、`java/dependencies`）: プロダクトのもの。
- robustive-java-poc と、`@robustive/robustive-ts` を、直すこと。
