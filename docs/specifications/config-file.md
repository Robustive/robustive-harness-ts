# 設定のファイルの読み方の細かい所

正は [SPEC](../SPEC.md) の 8.2 節（細かい所は、案）。ここは、その手順と場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/021](../decisions/021-exception-entry-and-config-file.md)。見本は [examples/app/robustive.config.ts](../../examples/app/robustive.config.ts)。

## 1. `usecases` の読み方

- **フォルダのとき**: 直下の `.ts` のうち、定義（`<名前>Scenes` の型）のあるものを、`out` に出す。直下のフォルダ（1 段だけ）は、**ドメイン**: その直下の `.ts` のうち、定義のあるものを、`out/<ドメイン>` に出し、`out` に、全体の目次を書く（ドメインごとに `--out` と `--root` を渡して流すのと同じ）。定義の無いファイル（`index.ts` など）は、黙って飛ばす。並びは、名前の符号の順（D-5）。
- **ファイルの並びのとき**: その全部を、`out` に出す（定義の無いファイルは、誤り）。
- 道は、**設定のファイルのあるフォルダから見たもの**。

## 2. 読み込み

- 設定のファイルは、実行して読む（プロダクトのコードは、読むだけで実行しない — D-7 — が、設定は別）。依存している `typescript` で、JavaScript に直してから、読み込む（依存は、足さない）。
- `defineConfig` は、値をそのまま返すだけ（型の検査のため）。
- **設定のファイルからの import は、`robustive-harness-ts` からのものだけ**（ほかのファイルやパッケージの import は、初めの版では、誤りにする）。
- 探し方: 流したフォルダの `robustive.config.ts`。`--config <ファイル>` で、場所を渡せる。
- パッケージは、`defineConfig` と、設定の型を、外へ出す（`package.json` の `exports`。`bin` は、今のまま）。

## 3. 引数との関係

- 設定のファイルがあり、Scenes のファイルを渡さなければ、設定の全部を流す。
- 設定のファイルがあり、Scenes のファイルを渡せば、**そのユースケースだけ**を流す（出力先などは、設定から決まる。設定の `usecases` に無いファイルは、誤り）。
- 設定のファイルがあるとき、一緒に渡せる引数は、Scenes のファイルと `--config`、それに、命令ごとの引数だけ。ほかの引数（`--out`、`--source` など）を渡したら、使い方の誤り（2）にする（どちらが効くかで、迷わせない）。命令ごとの一覧は、SPEC の 8.5 節:
  - `visualize`: Scenes のファイルと `--config`。
  - `update`: それに `--relayout` と `--accept-regressed`。
  - `check`: Scenes のファイル、`--config`、`--strict`。
- 設定のファイルが無ければ、引数だけで動く。
- **同じ意味の引数で流したときと、図も、目次も、1 バイトも違わない**（D-5）。

## 4. 誤り

- 知らない欄、型の違う値、必須の欄（`usecases`、`out`）の不足は、使い方の誤り（2）。どの欄かを言う。

## 5. `code`（雛形の置き場）

`robustive scaffold`（SPEC の 8.6 節）が、雛形を置くフォルダ。欄も、`code` そのものも、省ける（省いた欄は、既定の道）。ほかの命令は、読まない（確かめるだけ）。

```ts
code: {
  behaviors: "src/implementation/shared/behaviors", // behavior（<d>/<u>.behavior.ts）
  backendChoreographies: "src/implementation/backend/choreographies", // バックエンドの choreography（<d>/<u>.choreography.ts）
  frontendChoreographies: "src/implementation/frontend-shared/choreographies", // フロントの choreography
  tests: { backend: "src/implementation/test/backend", frontend: "src/implementation/test/frontend-shared" } // か "beside"
}
```

- 道は、設定のファイルのあるフォルダから見たもの。
- `tests` は、フォルダの組（`{ backend, frontend }`。どちらも省ける）か、`"beside"`（choreography の隣の `<u>.choreography.spec.ts`）。
- 知らない欄（`code.x`、`code.tests.x`）、型の違う値（空の文字を含む。`tests` の、`"beside"` でない文字）は、ほかの欄と同じに、使い方の誤り（2）。どの欄かを言う。

## 6. 作りで決めた細かい所（案）

- `usecases` のフォルダの直下に、定義のあるファイルと、ドメインのフォルダの、両方があれば、誤り（2）（直下の図の目次と、全体の目次が、同じファイルになるため）。定義のあるファイルが 1 つも無ければ、誤り（2）。
- `index.ts` も、定義があれば、読む（名前では、飛ばさない。Inspector の `profile/index.ts` には、`ProfileScenes` の定義があり、今のスクリプトは、名前で飛ばしている）。
- `source` と、`entries` の `files` は、文字の並びだけ（文字 1 つは、型の違い）。
- 設定のファイルが読めない（`--config` のファイルが無い、構文の誤り、実行中の例外、`export default` が無い、ほかの import）のも、使い方の誤り（2）。
- 読み込みは、プロダクトのフォルダに、一時のファイルを書かない。`robustive-harness-ts` の import は、読み込む前に、`defineConfig` の差し込みに置き換える（プロダクトに、パッケージが入っていなくても、読める。パッケージの名前は、自分の `package.json` から取る）。
