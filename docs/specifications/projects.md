# プロジェクトを分けた形（`projects`）

最終更新: 2026-12-24（定義（src/domain）の置き場を、フロントから usecase-contract へ変えた）

正は [SPEC](../SPEC.md) の 8.11 節。ここは、欄の読み方、既定の道、言う文の細かい所（案）。決定と食い違ったら SPEC が正。

## 1. 置き方

```
parent/                 # git。robustive.config.ts、CLAUDE.md、.claude/、道具を入れる package.json
  frontend/             # 別の git。TypeScript（フロントと BFF）。behavior、choreography、画面
  backend/              # 別の git。Java（Gradle。根に domain/、implementation/）
  usecase-contract/     # 別の git。定義（src/domain。TypeScript）、中立の形（scenes.json）、図（diagrams/）
```

フォルダの名前は、設定で決める（上は、例）。道具は、git かどうかを見ない。

## 2. 設定の欄

```ts
export default defineConfig({
  projects: {
    frontend: "frontend", // TypeScript のプロジェクトの根
    backend: "backend", // Java のプロジェクトの根
    contract: "usecase-contract" // 定義、中立の形、図の根
  },
  architecture: "client-server",
  subjects: { actors: { nobody: "ゲスト", authenticatedUser: "ユーザ" } },
  code: { backend: "java", java: { basePackage: "app" } }
})
```

- `projects` は省ける。省いた設定の動きと出力は、今と 1 バイトも変わらない。
- 書くなら、3 つとも要る（どれも、空でない文字。設定のファイルのあるフォルダから見た、相対の道）。欠け、知らない鍵、文字でない値、絶対の道、`..` で設定のフォルダの外へ出る道、同じ道か、片方がもう片方の中にある道は、使い方の誤り（2）。どの欄かを言う。
- `projects` を書けるのは、`code.backend` が `"java"` のときだけ（違えば、使い方の誤り 2: `projects needs code.backend "java"`）。

## 3. 既定の道（`projects` を書いたとき）

省いた欄の既定が、それぞれの根から決まる。**書いた欄は、今までどおり、設定のフォルダから見た道として、そのまま使う**（根を、頭に足さない）。

| 欄 | 既定（`<f>`＝`projects.frontend`、`<b>`＝`projects.backend`、`<c>`＝`projects.contract`） |
| --- | --- |
| `usecases` | `<c>/src/domain/usecases`（定義は、約束の側に置く。フロントが 2 つ以上になっても、1 か所にそろう。SPEC 8.11 節） |
| `source` | `["<f>/src"]` |
| `project` | `<f>/tsconfig.json` |
| `out` | `<c>/diagrams`（`projects` があれば、`out` は省ける） |
| `code.definitions` の中 | 今の既定の頭に `<c>/` |
| `code.behaviors`、`code.frontendChoreographies`、`code.tests` の中 | 今の既定の頭に `<f>/`（たとえば `<f>/src/implementation/shared/behaviors`） |
| `code.java.contract` | `<c>/scenes.json` |
| `code.java.domainGenerated`、`domainMain` | `<b>/domain/src/generated/java`、`<b>/domain/src/main/java` |
| `code.java.implementationGenerated`、`implementationMain`、`implementationTest` | `<b>/implementation/src/generated/java`、`…/main/java`、`…/test/java` |

- Java の既定は、Gradle の、根にモジュールが並ぶ形（`projects` を書かないときの `java/…` の頭は、付かない）。
- `project`（フロントの `tsconfig.json`）から、隣の定義の型が辿れること（フロントの `tsconfig.json` の `include`／`paths` が、約束の根を指す。プロダクトが書く）。
- 雛形の読み込みの書き方（`code.imports`）: `"alias"` は、今と同じ別名（`@domain/…` など。プロダクトの `tsconfig.json` が、約束の根を指す）。`"relative"` は、フロントのファイルから定義への、本当の相対の道（フォルダの名前が入る。雛形は、手で書くファイルなので、よい）。

## 4. 生成物の中の道

生成物（中立の形、Java の生成物と骨組み、雛形、登録の表、図、目次）に書く道は、**その道の先のファイルを持つプロジェクトの根から見た道**にする。設定のフォルダから見た道（`frontend/src/…`、`usecase-contract/scenes.json`）を、書かない。フォルダの名前を変えても、生成物のバイトが変わらないようにするため。

| 書く所 | 道 |
| --- | --- |
| 中立の形の `definedAt.file` など、定義を指す道 | 約束の根から見た道（`src/domain/usecases/…`） |
| behavior など、フロントのファイルを指す道 | フロントの根から見た道 |
| Java の生成物の頭の注釈の「定義: …」 | 中立の形の根から見た道（`scenes.json`） |
| 3 つの根の、どれの下でもない道 | 今までどおり、設定のフォルダから見た道 |

- 合格の条件: `projects` を書かない形（1 つのフォルダに全部）と、書いた形で、同じ定義から作った、中立の形・Java の生成物・図・目次・TypeScript の雛形・登録の表が、頭の注釈の「定義: …」の行のほかは、1 バイトも違わない（Java の置き場のフォルダの形が違うことは、中身に出ない。`code.imports` が `"relative"` のときは、雛形の読み込みの道の行も、違ってよい）。
- 言う文（`[gen]: …`、`[pending]: … (…)` など）の道は、今までどおり、流したフォルダから見た道。

## 5. 根が無いとき

`projects` を書いた設定で、3 つの根のどれかが、フォルダとして無ければ、**何も書かずに止まる**（`visualize`、`update`、`scaffold`、`check`、`rules sync`、`rules check`）。

```
[ERROR]: the project "backend" is not found (backend); robustive runs with all three projects side by side
```

- 無い根の全部を、`frontend`、`backend`、`contract` の順に、1 つ 1 行で言う。終わりの符号は 1。
- 道具は、根のフォルダを作らない（根の下のフォルダは、今までどおり、要るときに作る）。

## 6. 子のフォルダから流す

`check` は、書き換えないので、子のフォルダ（フロント、バックエンド）からも流せる: `npx robustive check --config ../robustive.config.ts`。道は、設定のファイルのあるフォルダから見て決まる（流したフォルダに依らない）。言う文の道は、流したフォルダから見た道。
