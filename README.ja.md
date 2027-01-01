# robustive-harness-ts

[English](README.md)

Robustive-ts の Scenes の定義（`const XxxScenes = { basics: …, alternatives: …, goals: … } satisfies Scenes`）から、ロバストネス図を作る CLI です。

> **Robustive-ts 1.3.0 以上が要ります。** 定義は、値で書く形（`export const XxxScenes = { … } satisfies Scenes` と `export type XxxScenes = typeof XxxScenes`。シーンの値は `withValues<{ … }>()` か `empty`）だけを読みます。型で書く形（`type XxxScenes = { basics: … }`。1.2.0 まで）は読まず、直し方を言って止まります。

- 図は SVG です。GitHub やエディタのプレビュー、ブラウザで、画像としてそのまま見られます。
- 同じファイルの中に、記号の位置をデータとして 1 要素 1 行で持ちます。位置を動かすと、git の差分にその行だけが出ます。
- 位置は人が直せます。直した位置は、図を作り直しても残ります。
- 図の中身（何があり、何につながるか）の正は、Scenes の定義と behavior です。図のファイルは位置だけを持ちます。`check` で、コミットした図（基準）と、今の定義とコードを比べ、何が変わったかを、種類（`resolved`、`deviated`、`regressed`）に分けて確かめられます。

見本の図（見本のアプリの `signIn`。`examples/app/` のコードから作ったもの）:

![signIn のロバストネス図](examples/app/diagrams/signIn.robustive.svg)

ほかの見本は [examples/diagrams/](examples/diagrams/)、[examples/app/diagrams/](examples/app/diagrams/)、[examples/app-en/diagrams/](examples/app-en/diagrams/)（シーンの名前が英語の見本）にあります。

仕様と決定は [docs/SPEC.md](docs/SPEC.md)、仕組みの細かい説明は [docs/specifications/](docs/specifications/README.md) にあります。

## 入れ方

プロダクトに、パッケージ `@robustive/robustive-harness-ts` を、開発の依存として入れ、`robustive init` で始めます。命令は `robustive` です。Node 20 以上が要ります。`typescript` は、パッケージと一緒に入ります（定義を読むのに使います）。

```bash
npm install --save-dev @robustive/robustive-harness-ts   # yarn なら yarn add -D …
npx robustive init      # 端末では、言語、バックエンドの言語、見本を置くかを訊きます
npm install             # init が package.json に足した依存を入れます
```

`init` は、`package.json` に依存を書き、土台と設定と、エージェント向けの文を置きます（細かい所は [init](#init-robustive-駆動開発を始める)）。

フロント、バックエンド（Java）、約束（contract）を、別々のフォルダに分けて始めるときは、親のフォルダで `npx robustive init --projects --base-package <Java のパッケージ>` を流します（[分けた形を始める](#init---projects-で分けた形を始める)）。

| 置くもの | 持ち主 |
| --- | --- |
| `package.json` の依存（`@robustive/robustive-ts`、無ければ `typescript` と `vitest`）と `scripts.test` | プロダクト（無いときだけ足す） |
| `tsconfig.json`（無いときだけ）、`robustive.config.ts` | プロダクト |
| 土台のファイル（`src/domain/`、`src/implementation/`）と、空の登録の表 | プロダクト（登録の表は、`scaffold` が作り直す） |
| 見本のユースケース `notes.addNote`（`--example` のとき） | プロダクト |
| 規約の写し（`.claude/rules/robustive-*.md`）、スキル（`.claude/skills/robustive/`）、`CLAUDE.md` の印の節 | 道具（`rules sync` が作り直し、`check` が古さを見る） |

初めのユースケース:

- **見本で確かめる**: `npx robustive init --example` → `npm install` → `npm test`（見本の振る舞いの試験が通る）→ `npx robustive visualize`（図ができる）→ `npx robustive check`（0）。
- **自分で足す**: エージェントに機能を頼むと、スキルの手順（`.claude/skills/robustive/add-usecase.md`）で進みます。定義を書く → `visualize` → `scaffold` → ガワを埋める → 試験を埋める → `update` → `check`（[すすめる流れ](#すすめる流れ)）。

設定のファイル（[下](#設定のファイル-robustiveconfigts)）があれば、`package.json` の `scripts` に、命令を置けます。

```json
{
  "scripts": {
    "gen:code": "robustive scaffold",
    "gen:diagram": "robustive update",
    "check": "robustive check"
  }
}
```

ソースから作るときは、リポジトリを取ってきて、`yarn install && yarn build`（yarn 4）を流します。`dist/cli.js` ができます。このリポジトリの直下では、`robustive` の代わりに `node dist/cli.js` として流します。以下の例は、`robustive <命令>` の形で書きます。

## 使い方

図を作る・比べる命令は、役目で分かれています。エージェントが、比べずに図を作り直すことの無いようにするためです。

| 命令 | 役目 | 書き換えるか |
| --- | --- | --- |
| `visualize` | 図の無いシナリオ（Scenes のファイル 1 つ）の図を、初めて作ります | 無い図を作るだけです |
| `update` | 今ある図と比べてから、作り直します | 比べたあとで書き換えます |
| `check` | 比べるだけです | 書き換えません |

プロダクトの根に設定のファイル（`robustive.config.ts`。[下](#設定のファイル-robustiveconfigts)）を置けば、どの命令も、引数なしで流せます。

### すすめる流れ

使い方の想定は、Boilerplate を元に、機能（≒ ユースケース）を 1 つずつ足しながら作っていくことです。機能を 1 つ足すときは、次の順で進めます。

1. 人が、こんな機能が欲しい、と言います。
2. エージェントが、シナリオ（基本コース、代替コース）を書きます。
3. エージェントが、シナリオを Scenes に落とします。分岐（あるシーンの次が、どのシーンか）は、定義の注記 `@next` で補います（[注記](#注記)）。分岐の正は、この注記です。
4. エージェントが `visualize` します。図（SVG）ができます。画面がまだ無いことによる赤（呼び出し箇所なし）は、許します（未実装なので）。
5. エージェントが、ドラフトで PR を書きます（ロバストネス図を貼って、人が確かめられるようにします）。人が、ロバストネス図を確かめます（コードは、まだ 1 行もありません）。
6. エージェントが `scaffold` します。behavior、choreography、試験（spec）ができます。
7. エージェントが、behavior を実装します。次のシーンへの return の行き先は、定義の `@next` に合わせます。
8. エージェントが、試験を書きます。
9. エージェントが、PR をひらきます（ドラフトを外します）。`check` で、定義と、図と、実装を、比べておきます。警告が無いことを目指します。ふつうでない入口は、人を交えて、設定のファイルで解きます。
10. 人が、PR で、ロバストネス図とコードを見ます。
11. 人が、マージします。

### init: robustive 駆動開発を始める

**robustive 駆動開発**は、Robustive-ts と robustive-harness-ts の機能に沿った開発の呼び名です。定義（Scenes）が正で、定義から雛形と図を作り、`check` で、定義とコードが合っているかを確かめます。`robustive init` は、道具を依存に入れただけのプロダクト（`npm init`／`yarn init` だけの所、Vite のスケルトンを作った所）を、この開発を始められる形にします。

```bash
robustive init [--lang ja|en] [--backend typescript|java] [--base-package <Java のパッケージ>] [--example|--no-example]
```

- 流したフォルダを、プロダクトの根とします。`package.json` が要ります（無ければ、何も書かずに 2）。
- 外の命令（npm、yarn、pnpm）を呼ばず、ネットワークも使いません。依存は `package.json` に書くだけで、入れる命令を言います。
- 標準入力と標準出力が、どちらも端末のときだけ、引数で渡さなかったものを訊きます。端末でなければ（エージェント、CI）、既定です。

| 訊くこと | 訊く文 | 既定 | 訊かない場合 |
| --- | --- | --- | --- |
| 言語 | `Language? [ja/en] (ja)` | `ja` | `--lang` がある。設定のファイルがもうある（設定の `language` を使う） |
| バックエンドの言語 | `Backend language? [typescript/java] (typescript)` | `typescript` | `--backend` がある。設定のファイルがもうある（設定の `code.backend` を使う） |
| Java のパッケージの根 | `Java base package? (e.g. com.example.app)` | 無い（端末でなく、引数も無ければ 2） | TypeScript のとき。`--base-package` がある。設定のファイルがもうある |
| 見本のユースケース | `Add an example use case? [y/N]` | 置かない | `--example`／`--no-example` がある |

選んだ言語（設定の `language`）は、アクターの図の名前、見本のユースケースのシーンの名前、土台の注釈、`CLAUDE.md` の節、スキル、ドメインの規約、`scaffold` の作るものの注釈と置き物に及びます。実装の規約（`robustive-typescript.md`、`robustive-java.md`）は、英語を選んでも、今は日本語のまま写します（そう言います）。

置くもの（既定の置き場。無いものだけ作ります）:

| 道 | 役目 |
| --- | --- |
| `package.json` | 依存（`dependencies` に `@robustive/robustive-ts`、`devDependencies` に、無ければ `typescript` と `vitest`）。`scripts.test` が無いか、`npm init` の置き物なら `vitest run --passWithNoTests` |
| `tsconfig.json` | 無いときだけ、小さいもの（`strict`、`moduleResolution: "Bundler"`。別名は書かない） |
| `robustive.config.ts` | 設定（`usecases`、`source: ["src"]`、`out: "diagrams"`、`architecture: "client-server"`、アクターの名前、`rules.paths`） |
| `src/domain/actors/index.ts` | アクターの種別（`nobody`、`authenticatedUser`）とクラス。サインインしていない人かを見る `isUnauthenticated`（[サインインする前とあと](#サインインする前とあとsignsinas)） |
| `src/domain/usecases/index.ts`、`directive.ts` | ユースケースの一覧 `R` と型、指示の型（`responseWith`） |
| `*.generated.ts`（4 つ。バックエンドが Java なら 3 つ） | 空の登録の表と、サインインの対の表 `signIn.generated.ts`（あとは `scaffold` が作り直す） |
| `src/implementation/shared/` | behavior を Robustive-ts につなぐ橋、バックエンドへの口の型（`BackendPort`）、入口の型（`endpoints`） |
| `src/implementation/frontend-shared/` | フロントの choreography が受けるもの、口の実装、フロントのサービス（`trigger`）。バックエンドが Java なら、HTTP の届け口（`httpBackendPort.ts`）も |
| `src/implementation/backend/` | 要求を流す口（`usecaseApi.ts`）と、依存の組み立て（`dependencies.ts`）。バックエンドが TypeScript のときだけ |
| `src/implementation/test/support/scenario.ts` | 振る舞いの試験の支え。バックエンドが TypeScript のときだけ |
| `.claude/rules/` | 規約の写し（`robustive-typescript.md`、`robustive-definitions.md`。Java なら `robustive-java.md` も） |
| `.claude/skills/robustive/` | スキル（`SKILL.md` と、手順 4 つ） |
| `CLAUDE.md` | 印（`<!-- robustive:begin -->`〜`<!-- robustive:end -->`）で囲んだ節 |

- **持ち主を 2 つに分けます**: 道具が持つもの（規約の写し、スキル、`CLAUDE.md` の印の節）は、`rules sync` が作り直し、`rules check` と `check` が古さを見ます。プロダクトが持つもの（設定、`tsconfig.json`、土台、見本）は、無いときだけ作り、あとは触りません。登録の表は、`scaffold` が毎回作り直します。
- **エージェントに渡る文は 3 つ**（読まれる時が違います）: `CLAUDE.md` の節（いつも読まれる。robustive 駆動開発であること、流す命令、触らないファイル、フォルダの形、書く言語）、規約の写し（合うファイルを触る時に読まれる。どう書くか。ドメイン（`src/domain`）の規約は `rules.paths.definitions`、実装の規約は `rules.paths.typescript` に合うファイル）、スキル（作業を始める時に呼ばれる。何を、どの順で行い、何を確かめるか）。
- **何度流しても、同じ結果**です。2 度めは、全部 `[exists]` です。
- **もうあるプロダクトで流したとき**: `package.json` にもうある依存は、版を含めて触りません。`scripts.test` がほかの中身なら触りません（`scripts` に足したときは、`scripts` の鍵を名前の順に並べ直します。Vite のスケルトンの `dev`、`build`、`preview` の順も変わります）。`tsconfig.json`（Vite の、参照だけの形も）、`vite.config.ts`、画面のファイルには触りません。設定のファイルがあれば、言語とバックエンドは設定から読み、`--lang`、`--backend`、`--base-package` は使いません。`CLAUDE.md` は、印の間だけを置き換え（印が無ければ、終わりに足す）、印の外は 1 バイトも変えません。印が壊れていれば、何も書かずに 1 です。
- 置いた直後に、型の検査と試験が通ります（見本を置かなければ、試験は 0 件で 0）。見本を置いたときは、`check` も 0 です。

言う文の例（`npm init -y` だけの所で、`robustive init --lang en --no-example`）:

```text
# init

[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0; set scripts.test to "vitest run --passWithNoTests")
[gen]: tsconfig.json
[gen]: robustive.config.ts
[gen]: src/domain/usecases/
[gen]: src/domain/actors/index.ts
…
[gen]: src/implementation/test/support/scenario.ts
[gen]: .claude/rules/robustive-typescript.md
[gen]: .claude/rules/robustive-definitions.md
[gen]: .claude/skills/robustive/SKILL.md
…
[gen]: CLAUDE.md

[gen] 26, [rewrite] 1, [exists] 0
[INFO]: Run "npm install" to install the added dependencies
[INFO]: the implementation rules (robustive-typescript.md) are available in Japanese only for now
```

ラベルは `[gen]`（作った）、`[rewrite]`（今あるファイルに足した・節を置き換えた）、`[exists]`（あって、触らなかった）。入れる命令の形（`npm install`／`yarn install`／`pnpm install`）は、`package.json` の `packageManager` か、ロックのファイルで決めます。

| 終わりの符号 | 意味 |
| --- | --- |
| 0 | 置いた（か、もうあった） |
| 1 | 書けない。`CLAUDE.md` の印が壊れている |
| 2 | 使い方の誤り（`package.json` が無い・読めない、知らない引数、`--backend java` で `--base-package` が無い、など） |

**バックエンドが Java のとき**（`robustive init --backend java --base-package com.example.app`）: 設定に `code: { backend: "java", java: { basePackage: "com.example.app" } }` と `rules.paths.java` を書き、`robustive-java.md` も写します。TypeScript のバックエンドの土台（`backend/`、試験の支え）は置きません。代わりに、Java の根（`java/`。[分けた形](#プロジェクトを分けた形-フロントバックエンドcontract-を並べる)では、バックエンドの根）に、Java 版の Usecase API（`usecaseApi.ts` に当たる口と、それを Spring Boot で外へ出す入口）、アクターのクラス、Gradle の設定を置きます。TypeScript の土台と同じに、無いときだけ置き、置いたあとは、プロダクトのものです。見本は、定義、behavior（入口の型つき）、フロントの choreography までです。そのあと `robustive scaffold` で、見本の中立の形と Java ができます。

| 道（Java の根から。`<base>` は、`code.java.basePackage` を道にしたもの） | 役目 | TypeScript で当たるもの |
| --- | --- | --- |
| `settings.gradle.kts`、`build.gradle.kts`、`domain/build.gradle.kts`、`implementation/build.gradle.kts` | Gradle（Kotlin DSL）。版は、根の `build.gradle.kts` の 1 か所だけ: Java 25、Spring Boot 4.2.0、`io.github.robustive:robustive-java:0.1.0`。`src/generated/java` を本体の源に足す | `package.json`、`tsconfig.json` |
| `.gitignore` | `.gradle/` と `build/` | — |
| `domain/src/main/java/<base>/domain/actors/AppActor.java` | プロダクトのアクター。設定の `subjects.actors` の表の鍵ごとに record（`Nobody()`、ほかは `(String id)`）。`kind()` が `ActorKind` を返す | `src/domain/actors/index.ts` |
| `implementation/src/main/java/<base>/implementation/shared/` | `InvalidEntryValues`（400）、`EntryRefused` と `ActorRefusal`（401／403） | `shared/endpoints.ts` の同じ名前のもの |
| `implementation/src/main/java/<base>/implementation/backend/UsecaseApi.java`、`GoalBody.java` | 要求を、決まったアクターで流して、状態の番号と本文にする。Spring を読まない | `backend/usecaseApi.ts` |
| 同じフォルダの `BackendDependencies.java` | `BehaviorDelegates.Deps` の `@Bean`。**ユースケースを足したら、書き足す**（足りなければ、コンパイルが止める。`dependencies.ts` と違い、依存の無いユースケースも書く）。`init` が置く `UsecaseApiTest` は、`new BackendDependencies().behaviorDeps()` を引数なしで呼ぶので、`behaviorDeps` に引数（ほかの `@Bean`）を足したら、試験も直す | `backend/dependencies.ts` |
| 同じフォルダの `UsecaseApiController.java`、`ActorResolver.java`、`Application.java`。`implementation/src/main/resources/application.properties` | Spring Boot の入口 | （プロダクトが書く） |
| `src/implementation/frontend-shared/httpBackendPort.ts`（プロダクトの根から。分けた形では、フロントの根ごと。Java の根の下ではない） | フロントの届け口。Spring Boot の入口へ `fetch` で届ける `BackendPort` | （プロダクトが書く） |
| `implementation/src/test/java/<base>/implementation/backend/UsecaseApiTest.java` | 口を直に呼ぶ試験 1 つ（定義に無い名前は 404） | — |

- 定義がまだ無ければ、`init` は、ユースケースが 0 個の中立の形（`contract/scenes.json`）と、道具が持つ Java の層（`R`、`ResponseDirective`、`UsecaseCatalog`、`ActorKind`、`BehaviorDelegates`）も作ります（`scaffold` が書くものと 1 バイトも同じ）。なので、`init`（と、依存を入れる）の直後から、`check` は 0、`gradle build` は通ります。定義がもうあれば、作らずに、`scaffold` を流すよう言います。
- `ActorKind`（と、中立の形の `actors.kinds`）は、全部の `static authorizations` の鍵のあとに、設定の `subjects.actors` の表の鍵のうち、まだ無いものを、設定の順で足したものです（`subjects.actors` が表でなければ、足しません）。表の鍵が全部、定義に出ている、今あるプロダクトでは、何も変わりません。
- Spring を読むのは、`UsecaseApiController`、`ActorResolver`、`Application`、`BackendDependencies` だけです。振る舞い（`<Usecase>Behavior`）、`UsecaseApi`、`GoalBody`、`shared` は、Spring を読みません（Spring を起こさずに試験できます）。
- Gradle の wrapper は置きません（バイナリを含むため）。Java の根で `gradle wrapper` を流せば、できます。Java の根に `gradlew` がもうあれば、`[INFO]` の行は、`./gradlew build` と `./gradlew :implementation:bootRun` を案内します。

**もうある Gradle のプロジェクトに入れる（Java Usecase API）**（Spring Initializr などで先に作ったプロジェクト）: Java の根に、Gradle の 4 つのファイル（`settings.gradle.kts`、`build.gradle.kts`、`domain/build.gradle.kts`、`implementation/build.gradle.kts`）のどれかがもうあって、`init` の置く文と違えば、`init` は触らずに、違うファイルを、ビルドの案内のすぐあとの `[INFO]` の行で言います（`init` が置いたままのファイルは、言いません）。`build.gradle.kts` がもうあって違うモジュール（`domain`、`implementation`）には、その隣に、道具が持つ Gradle の台本 `robustive.gradle.kts` を置きます。中身は、置いたコードが道具から要るもの: 源のフォルダ `src/generated/java`、`io.github.robustive:robustive-java:0.1.0`（`implementation` で。`java` のプラグインだけのモジュールでも読めます）、UTF-8 のソース。`robustive scaffold` は、ある台本を作り直し（robustive-java の版が上がれば、届きます）、無い台本は作りません。`check` は、台本を見ません。それぞれの `build.gradle.kts` の終わりに 1 行を足し、残りは自分で足します: `implementation` に Spring Boot 4.2.0 と `spring-boot-starter-webmvc`（`implementation` は `domain` に依る）、Java 25。たとえば（Kotlin DSL）:

```kotlin
// domain/build.gradle.kts と implementation/build.gradle.kts: 終わりに
apply(from = "robustive.gradle.kts")

// implementation/build.gradle.kts（Spring Boot 4.2.0 のプラグインと BOM で）
dependencies {
  implementation(project(":domain"))
  implementation("org.springframework.boot:spring-boot-starter-webmvc")
  testImplementation("org.springframework.boot:spring-boot-starter-test")
}

// どのモジュールにも
java { toolchain { languageVersion = JavaLanguageVersion.of(25) } }
```

根のファイル（`settings.gradle.kts`、`build.gradle.kts`）だけが違うときは、台本を置かず（モジュールの `build.gradle.kts` は、`init` が置いたもの）、`[INFO]` の行は、手で足すもの全部を言います: 源のフォルダ、robustive-java（`domain` に `api` で）、Spring Boot、Java 25、UTF-8 のソース。

**URL と本文**: `POST /api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}`。本文は、値の物です。任意で `meta: { "id": "<シナリオの id>" }`（文字のときだけ使います）。応答の状態と本文は、`UsecaseApi.Response` のものです。JSON として読めない本文（と、本文なし）は 400 `{"error":"invalid"}`、ほかのメソッドは Spring の既定の 405 です。

| 順 | 場合 | 応答 |
| --- | --- | --- |
| 1 | 名前のどれかが無い。コースが `basics`／`alternatives` でない。ドメインとユースケースが `R.FACTORIES` に無い | 404 `{"error":"notFound"}` |
| 2 | 値が物でない。`meta`、`scene`、`course`、`directive`、`__proto__`、`constructor`、`prototype` を捨てたあと、JSON の値でないものがある | 400 `{"error":"invalid"}` |
| 3 | 入口でないシーン（`NoSuchScene`） | 404 |
| 4 | 入口が `InvalidEntryValues` を投げた | 400 |
| 5 | 種別の断り: 宣言で断られた（`NotAuthorized`）か、シーンの本体が `EntryRefused` を投げた | サインインしていない人（設定の `signsInAs` を持つ種別。`ActorKind` の `unauthenticated()`）は 401 `{"error":"unauthorized"}`、ほかの種別は 403 `{"error":"forbidden"}` |
| 6 | ほかの失敗と、流す所が投げた `RuntimeException` | 500 `{"error":"internal"}`（ログは WARNING で 1 行。誤りのクラスの名前だけ） |
| 7 | 成功で、権限の行き先のゴールで終えた | 401。本文は、ゴール |
| 8 | 成功で、指示が `responseWith` | その番号（200〜599 の外は 500） |
| 9 | ほかの成功 | 200。本文は、ゴール（シーンの値のあとに `scene` と `course`） |

TypeScript と違う所（道具では、そろえられません）: サインインしていない人が、形の悪い値を送ると、TypeScript は 401、Java は 400（robustive-java は、入口の確かめを、権限より先に、だれに対しても呼びます）。記録の誤りの名前（TypeScript の `EndpointNotFound` は、Java では `SceneNotFound`。Java は、権限の断りでも記録を渡します）。本文の鍵の順（Java は、値、`scene`、`course`。JSON としては同じ）。`responseWith` の番号の範囲（TypeScript は、確かめません）。

**アクターを決める口の置き換え方**: `Application` は、いつも `new AppActor.Nobody()` を返す、仮の `ActorResolver` を持ちます。ほかに `ActorResolver` の部品が無いときだけ使います（`@ConditionalOnMissingBean`）。自分の `ActorResolver` を部品として足せば、置き換わります:

```java
@Component
class SessionActorResolver implements ActorResolver {
  @Override
  public Actor resolve(HttpServletRequest request) {
    String accountId = (String) request.getSession().getAttribute("accountId");
    return accountId == null ? new AppActor.Nobody() : new AppActor.AuthenticatedUser(accountId);
  }
}
```

設定の `subjects.actors` の表に `nobody` が無い（か、表でない）ときは、`AppActor.java` と、仮の中身を置きません。`init` が `[INFO]` で言うので、アクターのクラスと、`ActorResolver` の部品を書きます。

**ビルドと起動**（Java の根で）: `gradle build`（コンパイルと試験）、`gradle :implementation:bootRun`（サーバーを起こす。既定は 8080 番）。

**フロントの届け口も置きます**: `src/implementation/frontend-shared/httpBackendPort.ts`（分けた形では、フロントの根ごと。無いときだけ置き、置いたあとは、プロダクトのもの）は、上の URL と本文の形で、`fetch` で届ける `BackendPort` です。認証の載せ方（`credentials`、`Authorization` の見出しなど）は、2 つめの引数で渡します（その中の `method` と `body` は使いません）。応答の本文が JSON でなければ `body` は `undefined`（渡す口が、`UsecaseApiError` で失敗にします）、`fetch` が投げた誤り（つながらない）は、そのまま投げます。画面が、フロントのサービスを作る所で使います:

```ts
import { httpBackendPort } from "./implementation/frontend-shared/httpBackendPort"
import { createFrontendService } from "./implementation/frontend-shared/service"

const service = createFrontendService({
  backend: httpBackendPort("http://localhost:8080", { credentials: "include" })
})
```

バックエンドが TypeScript のときは、置きません（道具が、URL を決めていないため）。

`init` の出力の終わりの `[INFO]` に、Java のこと（ビルドの始め方 `gradle build`、`gradle wrapper`。wrapper がもうあれば `./gradlew`。もうあって書かなかった Gradle のファイル（上）。ユースケースを足したら書き足すファイル `BackendDependencies.java`）が出ます。

**今は無いもの**: 認証（アクターを決める口と、フロントがセッションやトークンを載せる所は、プロダクトのもの）。画面（`trigger` の呼び出し、`Boundaries` と `Views`）。英語の実装の規約。

### visualize: 図の無いシナリオの図を作る

```bash
# Scenes の定義だけから作る
robustive visualize examples/scenes/placeOrder.ts --out diagrams

# コードからも読む（つながり、操作を受ける画面、goals の行き先、型の宣言の @entity）
robustive visualize \
  examples/app/src/domain/usecases/account/signIn.ts \
  examples/app/src/domain/usecases/shop/placeOrder.ts \
  examples/app/src/domain/usecases/shop/restock.ts \
  --source examples/app/src \
  --project examples/app/tsconfig.json \
  --entry "MCP=エージェント:examples/app/src/agent/tools.ts" \
  --entry "Timer=サービス:examples/app/src/jobs" \
  --out diagrams/app
```

図は、ユースケースごとに `<ユースケース>.robustive.svg` として出します（`SignInScenes` なら `signIn.robustive.svg`）。1 つの画面から 2 つ以上の操作が始まるユースケースは、操作ごとの図に分けます（[図が分かれる決まり](#図が分かれる決まり)）。

- 図がもうあるシナリオは作りません。Scenes のファイルを名指しして、その図がもうあれば、何も書かずに断ります（終わりの符号は 1）。作り直すのは `update` です。
- 名指ししない（設定のファイルの全部を流す）ときは、図の無いシナリオだけを作り、もうあるものは飛ばします（0）。
- 標準出力は、`scaffold` と同じ形です。ドメインごとの木に、シナリオを並べ、その下に、図のファイルごとの 1 行を出します。`[gen]`（緑）は作った図、`[exists]`（グレー）は、飛ばしたシナリオの、今ある図です（操作ごとに分かれた図は、図の数だけ並びます）。そのあと、空行を 1 つ置いて、数の行 `[gen] <数>, [exists] <数>`（ファイルの数）。飛ばしたものがあれば、その下に 1 度だけ、`robustive update` を案内する `[INFO]` の行を出します。ドメインの無い流し方（引数でファイルを渡す。設定の `usecases` にドメインのフォルダが無い）では、木のドメインの段を省きます。色とリンクの決まりは `scaffold` と同じです。作った図について、`check` と同じ形の比べのログは出しません。赤くしたものの一覧と、読めなかった式の警告は、今までどおり、数の行のあとに出します。

```
account
  ├─ signIn
  │     [exists]: diagrams/account/signIn.robustive.svg
  └─ viewPublicProfile
        [gen]: diagrams/account/viewPublicProfile.robustive.svg

[gen] 1, [exists] 1
[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)
```
- `--relayout` は渡せません（引数の誤りで、2 です）。

| 引数 | 意味 |
| --- | --- |
| `<Scenes のファイル…>` | Scenes の定義を書いた TypeScript のファイル（1 つ以上） |
| `--source <フォルダかファイル…>` | behavior、フロントの choreography、画面のコード（`.ts`、`.tsx`、`.vue`）。フォルダを渡すと、その下の全部を読みます。次の `-` で始まる引数までを読みます。試験のファイル（`*.spec.*`、`*.test.*`）と `.d.ts` は読みません |
| `--project <tsconfig>` | 使う側の `tsconfig.json`。値と型を、ファイルをまたいでたどるのに使います |
| `--trigger <名前>` | ユースケースを始める関数の名前（既定は `trigger`）。`--source` と一緒に使います |
| `--navigate <名前>` | 画面を移る関数の名前（既定は `navigateTo`）。`--source` と一緒に使います |
| `--views <名前>` | 画面の一覧の値の名前（既定は `Views`）。`--source` と一緒に使います |
| `--out <フォルダ>` | 図を書くフォルダ。既定は、今のフォルダ |
| `--max-width <数>` | 図の横幅の上限（既定は 1200。`0` で上限なし）。基本コースの並びが上限に届くと、下の段へ折り返します |
| `--relayout` | `update` だけ。今の図の位置を引き継がず、全部を置き直します |
| `--root <フォルダ>` | 全体の目次（`<フォルダ>/README.md`）も作ります。`--out` は、このフォルダのすぐ下であること |
| `--entry "<バウンダリ>=<アクター>:<ファイルかフォルダ>"` | 画面の外の入口（MCP の道具、定期のジョブなど）。いくつでも渡せます（[画面の外の入口](#画面の外の入口--entry)） |
| `--config <ファイル>` | 設定のファイルの場所（既定は、流したフォルダの `robustive.config.ts`） |

渡すものによって、図に出るものが変わります。

| 渡すもの | 図に出るもの |
| --- | --- |
| Scenes のファイルだけ | 基本コースの並びと、注記（`@next`、`@boundary`、`@actor`、`@entity`）で書いたもの。操作を受けるバウンダリは、`@boundary` が無ければ、ユースケースの名前になります。goals の先は「（元の画面）」です |
| `--source` も | 上に加えて、behavior から読んだつながり、画面のコードから読んだ「操作を受けるバウンダリ」、goals の処理から読んだ移る先 |
| `--project` も | 上に加えて、型の宣言に付けた `@entity`、`Boundaries` の値の `name`（移る先と、操作を受けるバウンダリの名前） |
| `--entry` も | 上に加えて、画面の外の入口（入口のアクターとバウンダリ） |

### update: 比べてから、作り直す

```bash
robustive update examples/scenes/placeOrder.ts --out examples/diagrams
```

引数は `visualize` と同じで、ほかに `--relayout` と `--accept-regressed` を渡せます。`check` と同じに比べ、同じ形のログを標準出力に出してから、図と目次を書き換えます。

- 位置は引き継ぎます（[位置を手で直す](#位置を手で直す)）。`--relayout` を付けると、全部を置き直します。
- 作り直した結果に、重なり（`check` が誤りにするもの）が残る図は、書きません。誤りと直し方を言い、終わりの符号は 1 です（ほかの図は書きます）。
- 図の無いシナリオも作ります（`[deviated]: no diagram yet` と言います）。
- **`regressed` のシナリオは、書き換えません。** そのシナリオだけを止め、ほかは書き換えます。1 つでも止めたら、終わりの符号は 1 です。分かっていて通すとき（シナリオを変えて、未実装の赤が出た図を、人のレビューに出すときなど）は、`--accept-regressed` を付けます。
- **端末では、書き換える前に訊きます**（`Regenerate the diagrams? [Y/n]`）。`n` なら、書き換えずに 0 で終わります。端末でないとき（エージェント、CI、パイプ）は、訊かずに書き換えます。
- 書いたファイルは `[gen]: <ファイル>`、消したファイルは `[delete]: <ファイル>` と言います。作り直したシナリオの、もう作らない図（分け方が変わって残った、分けた図）は消します。定義の無くなったユースケースの図は消しません（`check` が `deviated` と言うので、人か、エージェントが消します）。

細かい動きは [docs/specifications/visualize-update-check.md](docs/specifications/visualize-update-check.md) にあります。

### check: 基準と比べて、何が変わったかを言う

```bash
robustive check examples/scenes/placeOrder.ts --out examples/diagrams
```

引数は `visualize` と同じです。基準は、出力先にある図のファイルと目次（コミットして、人がレビューで認めたもの）です。`check` は、今の定義とコードから作った図の中身を、基準と、ユースケースごとに比べ、違いを種類に分けて、標準出力に言います。位置や、折り返しなど絵の文だけの違いは、違いにしません。

| ラベル | 色 | 当たるもの |
| --- | --- | --- |
| `regressed` | 赤 | 悪くなった。基準に無い赤（呼び出し箇所の無い操作、入る線の無いシーン）が出た。基準の目次に無い、読めなかった式が出た |
| `resolved` | 緑 | 埋まった。基準にあった赤や、読めなかった式が消えた。仮のバウンダリ（「呼び出し箇所なし」、「（元の画面）」）が、名前のある画面に置き換わった |
| `deviated` | 黄 | 流れが、基準から外れた。記号や線が増えた・減った・名前が変わった。図の無いユースケース。定義の無くなったユースケースの図が残っている |
| `unchanged` | 水色 | 違いが無い |

```text
  ├─ placeOrder
  │     [unchanged]
  ├─ restock
  │     [deviated]: edge added: システムは数え直した在庫を保存する → システムは入荷を記録する
  └─ signIn
        [unchanged]

[resolved] 0, [deviated] 1, [regressed] 0, [unchanged] 2
[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams
```

- 形は `scaffold` と同じです。ドメインごとの木（ドメインの無い流し方では、上の例のように省きます）に、ユースケースを並べます。ユースケースの下に、違いを 1 つ 1 行（`[<ラベル>]: <文>`）。違いが無ければ、`[unchanged]` の 1 行だけです。そのあと、空行を 1 つ置いて、数の行を 1 度だけ出します（ラベルごとの、ユースケースの数。ユースケースは、その違いのうち、いちばん重いラベルで数えます）。`environments` があれば、environment ごとに、木と数の行を出します。`resolved` か `deviated` があれば、`robustive update` を案内する `[INFO]` の行を出します。
- 定義とコードから来る名前（ユースケース、シーン、記号の名前）は、書いたとおりに出します。

| 違いの行 | ラベル | 意味 |
| --- | --- | --- |
| `no diagram yet` | `deviated` | 基準の図が無い |
| `diagram remains for a use case with no definition: <ファイル>, …` | `deviated` | 定義の無くなったユースケースの図が残っている |
| `operation with no call site: <コース>/<シーン>` | `regressed`／`resolved` | その赤（呼び出し箇所の無い操作）が出た／消えた |
| `scene with no incoming edge: <コース>/<シーン>` | `regressed`／`resolved` | その赤（入る線の無いシーン）が出た／消えた |
| `unread scene expression: <コース>/<シーン> — <ファイル> (<理由>)` | `regressed`／`resolved` | 読めなかった式が出た／消えた。目次は、理由を日本語の文のまま持ち、`check` は、その文と照らす。英語の理由は、コンソールの行だけ |
| `placeholder boundary replaced by a screen: <仮のバウンダリ> → <画面>` | `resolved` | 「（元の画面）」が、名前のある画面に置き換わった（逆は `screen replaced by a placeholder boundary` で、`deviated`） |
| `symbol added`／`symbol removed: <種類> <名前>` | `deviated` | 記号（`actor`、`boundary`、`control`、`entity`）が増えた／減った |
| `renamed: <種類> <前> → <今>` | `deviated` | 記号の名前が変わった |
| `edge added`／`edge removed: <元> → <先>` | `deviated` | 線が増えた／減った |
| `edge changed: <元> → <先> (…)` | `deviated` | 線の文字が変わった。基本コースの線になった・でなくなった |
| `entity edge added`／`entity edge removed: <コントロール> → <エンティティ>` | `deviated` | エンティティの組が増えた／減った |

- 色は、標準出力が端末のときだけ付けます（環境変数 `NO_COLOR` があれば、付けません）。意味は、いつもラベルの文字で言います。
- 赤の一覧と、読めなかった式の一覧（行の番号つき）、図の見た目の警告は、標準エラーに出します。

| 終わりの符号 | 意味 |
| --- | --- |
| 0 | `regressed` が無い（`resolved` と `deviated` だけなら、0。コミットした図が古いままでも通します） |
| 1 | `regressed` がある。記号、名前、線の文字が重なっている。図のデータが読めない、図の形の版が違う。規約の写しが無い、または、古い（[rules sync、rules check](#rules-syncrules-check-規約の文をプロダクトに写す)）。登録の表が古い（[登録の表](#登録の表)）。プロジェクトを分けた形で、種別を並べたフロントに、始められるユースケースのフロントの choreography のファイルが無い（[分けた形](#プロジェクトを分けた形-フロントバックエンドcontract-を並べる)）。定義の `@next` の誤り（[注記](#注記)。図に違いが無くても）。`static authorizations` の無い Scenario のクラス（[だれが始められるか](#だれが始められるかstatic-authorizations)）。だれも始められないシーン（[だれが始められるか](#だれが始められるかstatic-authorizations)）。定義とコードの、次のシーンの食い違い（[注記](#注記)）。主語が、設定の `architecture` と合わないシーン（[シーンの名前の書き方](#シーンの名前の書き方)。設定のファイルを使うときだけ） |
| 2 | 引数の誤り |

余る図、目次が無い・違うこと、線の交わりなどの見た目の警告は、落としません。`check` は、ファイルを書き換えませんし、訊きもしません。

**`--strict`** を付けると、`unchanged` でないもの（`resolved`、`deviated`、`regressed`）が 1 つでもあれば、1 で終わります。目次だけが違う・無いときも、1 です。CI で、図を作り直さずに出された PR を止めるためのものです。

**まだ書いていない印**: `check` は、`--source` のコードの中の `throw new Error("NotImplementedYet: <ドメイン>.<ユースケース>.<コース>.<シーン>")`（[scaffold](#scaffold-コードの雛形を作る) が、シーンごとのガワに書く印。コースは `basics`／`alternatives`／`goals`）のうち、ドメイン、ユースケース、コース、シーンが定義に合うもの（そのコースに、そのシーンがある）を数え、ユースケースの下に `[pending]: <コース>/<シーン> (<ファイル>)` と言い、数の行に `, [pending] <数>` を足します。ラベルは変えません。落とすのは `--strict` のときだけです（1 つでも残っていれば、1）。形の違うもの（`Not implemented` など）と、前の形（`<ドメイン>.<ユースケース>/<シーン>`）は数えません。ドメインは、定義のファイルのあるフォルダの名前です。印が 1 つも無ければ、出力は今までと同じです。

```text
account
  └─ viewPublicProfile
        [unchanged]
        [pending]: basics/ユーザは公開のプロフィールを開く (src/implementation/shared/behaviors/account/viewPublicProfile.behavior.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 1
```

比べ方と出し方の細かい所は [docs/specifications/check.md](docs/specifications/check.md) にあります。

### 目次: 図の一覧

`visualize` と `update` は、図のほかに、出力先のフォルダに、目次（`README.md`）を書きます。GitHub などでフォルダを開くと、そのまま見えます。見本: [examples/diagrams/README.md](examples/diagrams/README.md)、[examples/app/diagrams/README.md](examples/app/diagrams/README.md)

- 1 行めは、印（`<!-- robustive: この目次は、visualize と update が作る。手で直さない -->`）です。印の無い `README.md` がもうあれば、人の文書として、書き換えずに警告します。
- 頭に、誤り（赤）のまとめ、次に、読めなかった式の節「警告（数）」、そのあと、ユースケースごとの表（`| 図 | 誤り | 作成 | ブランチ | コミット |`）です。作成、ブランチ、コミットは、その図を作った日時と、元になったブランチとハッシュです（中身が変わった図の行だけを書き換えます）。
- `check` は、目次の「警告」の節を、読めなかった式の基準にします。
- 目次の警告のファイルの道は、目次のフォルダから見た道（`../../src/…`。機械によらず、同じ文）で、そのファイルへの Markdown のリンク（`[../../src/…](../../src/…)`。道に空白か丸括弧があれば、先を `<…>` で囲む）です。リンクの無い、前の形の目次も、同じ基準として読みます（`check` は目次が違うと言うだけで、落としません。`update` で新しい形になります）。`check`、`visualize`、`update` が端末に出す違いの行では、流したフォルダから見た道（`src/…`）で言います。
- 図が多いときは、ドメインなどのフォルダに分けて流し（`--out <根>/<フォルダ>`）、`--root <根>` を付けると、根に、全体の目次も作ります（`robustive visualize <Scenes のファイル…> --source src --out docs/robustness-diagrams/arrangement --root docs/robustness-diagrams`）。

細かい決まりは [docs/specifications/toc.md](docs/specifications/toc.md) にあります。

### 設定のファイル: robustive.config.ts

プロダクトの根に `robustive.config.ts` を置くと、引数の全部と、画面の外の入口を、ファイルに書けます。`robustive visualize`、`robustive update`、`robustive check` を、引数なしで流せます（プロダクトの `package.json` は、`"gen:diagram": "robustive visualize"`、`"check": "robustive check"` と書くだけです）。見本: [examples/app/robustive.config.ts](examples/app/robustive.config.ts)

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src/implementation", "src/presentation"],
  project: "tsconfig.json",
  out: "docs/robustness-diagrams",
  entries: [
    { boundary: "MCP", actor: "エージェント", files: ["src/implementation/agent-frontend/mcp/tools.ts"] },
    // Google の OAuth の戻りだけは、robustiveHandler を通らず、ここからシーンを始める
    {
      boundary: "OAuthコールバック",
      actor: "Google",
      files: ["src/implementation/backend/middlewares/signInHandler.ts"]
    }
  ]
})
```

| 欄 | 中身 | 当たる引数 |
| --- | --- | --- |
| `language` | `"ja"`（既定）か `"en"`。`init` が書く。`init` が書くアクターの名前、見本、土台の注釈、`CLAUDE.md` の robustive の節、ドメインの規約の写し、スキル、`scaffold` の作るもの（雛形、振る舞いの試験、登録の表、Java の層）の注釈と置き物の言語。印 `NotImplementedYet: …`、シーンの名前、型の名前は、変わらない | （引数は無い） |
| `usecases` | 定義のある所（`projects` を書かなければ、必須）。フォルダか、ファイルの並び | Scenes のファイル |
| `out` | 図を出すフォルダ（`projects` を書かなければ、必須） | `--out`（ドメインがあれば `--root`） |
| `source` | behavior、choreography、画面のコードのフォルダかファイル（文字の並び） | `--source` |
| `project` | 使う側の `tsconfig.json` | `--project` |
| `entries` | 画面の外の入口。`{ boundary, actor, files }` の並び | `--entry` |
| `maxWidth`、`trigger`、`navigate`、`views` | 同じ名前の引数と同じ | `--max-width` など |
| `rules` | 規約の写し先と、`paths:` の指定（`paths` の鍵は `typescript`、`java`、`definitions`。[rules sync、rules check](#rules-syncrules-check-規約の文をプロダクトに写す)） | （引数は無い） |
| `architecture` | プロダクトの作り（[シーンの名前の書き方](#シーンの名前の書き方)）。`"client-server"` か `"standalone"`。省ける（`"standalone"`）。システムのシーンの主語の書き方を決める。`code.backend` が `"java"` なら、`"client-server"` と書く | （引数は無い） |
| `subjects` | 主語の一覧に足すもの（[シーンの名前の書き方](#シーンの名前の書き方)）。`{ actors, frontend, backend, system }`（どれも、文字の並び。省ける）。`actors` は、`static authorizations` の鍵 → 名前の表（`{ member: "会員" }`。[だれが始められるか](#だれが始められるかstatic-authorizations)）でも書ける。表の値は、物（`{ name, signsInAs }`。[サインインする前とあと](#サインインする前とあとsignsinas)）でも書ける | （引数は無い） |
| `code` | 雛形の置き場と、バックエンドの言語（[scaffold](#scaffold-コードの雛形を作る)、[バックエンドが Java](#scaffoldバックエンドが-java)）。`{ backend, behaviors, backendChoreographies, frontendChoreographies, tests, definitions, java, imports, backendApi, actorResolver }`（どれも省ける。省けば既定の道。バックエンドは TypeScript）。`imports` は、雛形がほかのファイルを読み込む書き方: `"relative"`（既定）か `"alias"`（下）。`backendApi` と `actorResolver` は、`CLAUDE.md` の節の、フォルダの形の表のためだけ（下） | （引数は無い） |
| `environments` | 画面のまとまり（Web、スマホなど）ごとの、図の読み方。省ける（[下](#environment-画面のまとまりごとに図を作る)） | `--env`（1 つだけを流す） |
| `projects` | フロント、バックエンド、約束（contract）を、別々のプロジェクトとして並べるときの、3 つの根: `{ frontend, backend, contract }`（フロントが 2 つ以上なら、`frontend` は、根 → アクターの種別の並びの物）。省ける。`code.backend` が `"java"` のときだけ（[下](#プロジェクトを分けた形-フロントバックエンドcontract-を並べる)） | （引数は無い） |

- 道は、設定のファイルのあるフォルダから見たものです。
- `usecases` がフォルダのときは、直下の `.ts` のうち、定義（`<名前>Scenes` の型）のあるものを `out` に出します。直下のフォルダ（1 段だけ）はドメインとして、`out/<ドメイン>` に出し、`out` に全体の目次を書きます。
- 入口の例外: `entries` に渡したファイルの中では、処理の外でシーンを作ってよい（`R.<domain>.<usecase>.<コース>.<シーン>(…)` を、その入口から入るシーンとして読みます）。理由を、コメントで書いておけます。
- 設定のファイルがあるとき、Scenes のファイルを渡すと、そのユースケースだけを流します。一緒に渡せる引数は、`visualize` が Scenes のファイルと `--config`、`update` がそれに `--relayout` と `--accept-regressed`、`check` が Scenes のファイル、`--config`、`--strict` です。`environments` があれば、`--env <名前>` も渡せます。ほかの引数を渡すと、引数の誤り（2）です。
- 知らない欄、型の違う値、必須の欄の不足、読めない設定のファイルも、引数の誤り（2）です。どの欄かを言います。`subjects` で、同じ主語を 2 つの種類に書いたとき（既定の一覧を含めて）と、`subjects.actors` の表の、識別子の形でない鍵、空の名前、2 つの鍵に書いた同じ名前、`signsInAs` の誤り（先が表の鍵でない、自分を指す、先も `signsInAs` を持つ、空の並び）も、同じです。`architecture` に、ほかの値を書いたときと、`code.backend` が `"java"` なのに `architecture: "client-server"` が無いときも、同じです。
- `code.imports`: `"relative"`（既定）なら、雛形は、ほかのファイルを、置いた場所からの相対の道（`../../../../domain/usecases`）で読み込みます。別名が要らないので、`tsconfig.json`、vitest、Vite の設定に、何も足さなくてよい。定義のファイルは `usecases` から、behavior は `code.behaviors` から道を数えます。ほかの読み込む先は、決まった既定の置き場です（`@domain/*` → `src/domain/*`、`@shared/*` → `src/implementation/shared/*`、`@frontend-shared/*` → `src/implementation/frontend-shared/*`）。`"alias"` なら、前と同じに、prototype-boilerplate の作りの別名（`@domain/usecases`、`@shared/scenarioDelegate` など）で書きます。ほかの値は、引数の誤り（2）です。`language` の、`"ja"` と `"en"` のほかの値も、同じです。
- `code.backendApi`（バックエンドの口。ファイルかフォルダ）と `code.actorResolver`（要求から、アクターを決める所のファイル）は、`CLAUDE.md` の節の、フォルダの形の表に出します（[init](#init-robustive-駆動開発を始める)）。雛形は、使いません。`code.backendApi` が無ければ、表は、既定の口のファイルを、あるときだけ出します（アクター、入口の型、フロントの届け口、振る舞いの試験の支えの行も、同じ）。`code.actorResolver` が無ければ、その行はありません。どちらも、バックエンドが TypeScript のときだけです。空の文字や、文字でない値は、引数の誤り（2）です。道があるかは、確かめません。
- 設定のファイルからの import は、`@robustive/robustive-harness-ts` からのものだけにしてください。
- 同じ意味の引数で流したときと、図も目次も、1 バイトも違いません。

細かい所は [docs/specifications/config-file.md](docs/specifications/config-file.md) にあります。

#### environment: 画面のまとまりごとに、図を作る

画面のコードが 2 つ以上のまとまり（Web とスマホなど）に分かれ、それぞれが画面の一覧（`Views`）を持つときは、設定のファイルに、まとまりごとの environment を書きます。定義、雛形、規約は 1 つのままで、図だけを、environment ごとに作ります。

```ts
export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src/implementation"], // どの environment でも読む、共通の層
  project: "tsconfig.json",
  out: "diagrams",
  environments: {
    web: {
      source: ["src/presentation/web-frontend"], // 頭の source に、足して読む
      exclude: ["authentication/signInWithGoogleOnMobile"] // この environment が使わないユースケース
    },
    mobile: { source: ["src/presentation/mobile-frontend"], exclude: ["account"] }
  }
})
```

- 鍵が、environment の名前です。小文字の英字で始まり、小文字の英字、数字、`-` だけ（フォルダの名前になります）。1 つ以上。空の `environments: {}` は、引数の誤り（2）です。
- environment に書けるのは、図を読むための欄だけです: `source`、`entries`（どちらも、頭の欄のあとに足す）、`views`、`trigger`、`navigate`（書けば、頭の欄の代わりに使う）、`exclude`。ほかの欄は、引数の誤り（2）です。`usecases`、`project`、`out`、`maxWidth`、`rules`、`architecture`、`subjects`、`code` は、頭だけに書きます。
- `exclude`: この environment の図に出さないもの。`"<ドメイン>"` はドメインごと、`"<ドメイン>/<ユースケース>"` はその 1 つ（ドメインの無いユースケースは `"<ユースケース>"`。ユースケースの名前は、定義のファイルの名前から拡張子を除いたもの）。書かなければ、全部が出ます（ユースケースを足せば、何もしなくても、全部の environment に出ます）。定義に無い名前、同じものを 2 度書くこと、全部を外すことは、引数の誤り（2）です。
- 出し先: environment ごとに `<out>/<名前>` の下に、environment の無いときと同じ形で出します（`diagrams/web/messaging/…`、全体の目次は `diagrams/web/README.md`）。`<out>/README.md` は、environment の目次へのリンクを、設定に書いた順に並べるだけの、まとめの目次になります。`visualize` と `update` が書きます（`--env` で 1 つだけを流したときも、全部の environment を並べます）。`check` は、無い・違うときに知らせます（落としません。`--strict` は 1）。
- `visualize`、`update`、`check` は、全部の environment を、設定に書いた順に流します。environment ごとに、見出しの 1 行（`# environment: <名前>`）を出してから、今までの出力を出します（`scaffold` の見出しと同じ形で、見出しのあとに空行を 1 つ。2 つめからの見出しは、前にも空行を 1 つ）。終わりの符号は、いちばん大きいものです。1 つが誤りで止まっても、残りを流します。端末での `update` の「書く前に訊く」は、environment ごとです。`--env <名前>` で、1 つだけを流します（設定に無い名前、`environments` の無い設定での `--env` は、引数の誤り 2）。Scenes のファイルを渡したときは、そのユースケースを、外していない environment の全部で流します。
- `check` が見る、規約の写しと、中立の形と Java の生成物（バックエンドが Java のとき）は、environment ごとに繰り返さず、1 回だけ見ます。
- `scaffold`、`rules sync`、`rules check` は、environment を見ません（`--env` は、引数の誤り 2）。
- `environments` の無い設定は、今までと、1 バイトも違わない動きです。
- `environments` を足す前に `<out>` の直下にあった図と目次は、道具は消しません。人が消してください（`<out>/README.md` は、まとめの目次に置き換わります）。

#### プロジェクトを分けた形: フロント、バックエンド、contract を並べる

フロント（TypeScript。BFF も、ここ）と、バックエンド（Java）を、別々のプロジェクト（それぞれ自分のビルド）に分けるときは、親のフォルダに設定のファイルを置き、`projects` に 3 つの根を書きます。定義（`src/domain`）、中立の形、図は、contract のプロジェクトに置きます（2 つの側の間の約束が、1 か所にそろいます）。フロントとバックエンドは、それぞれ自分の git のリポジトリで、親がサブモジュールとして持ちます。contract のフォルダは、親のリポジトリの中です（下の「リポジトリ: 親と、サブモジュール」）。

```
parent/                 # git。robustive.config.ts、package.json と、そのロック
  frontend/             # 自分の git（親のサブモジュール）。TypeScript（フロントと BFF）
  backend/              # 自分の git（親のサブモジュール）。Java（Gradle。根に domain/、implementation/）
  usecase-contract/     # 親の git の中。定義（src/domain）、中立の形（scenes.json）、図（diagrams/）
```

```ts
export default defineConfig({
  projects: { frontend: "frontend", backend: "backend", contract: "usecase-contract" },
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" } },
  code: { backend: "java", java: { basePackage: "app" } }
})
```

- 根は、どれも、設定のファイルのあるフォルダから見た、相対の道です。3 つとも要ります。知らない鍵、空でない文字でない値、絶対の道、`..` で設定のフォルダの外へ出る道、同じ道か、片方がもう片方の中にある道は、引数の誤り（2）です。`projects` は、`code.backend: "java"` のときだけ書けます。
- 省いた欄の既定は、根から決まります（`<f>`、`<b>`、`<c>` は、`projects.frontend`、`projects.backend`、`projects.contract`）。書いた欄は、今までどおり、設定のフォルダから見た道として、そのまま使います（根を、頭に足しません）。

| 欄 | `projects` を書いたときの既定 |
| --- | --- |
| `usecases` | `<c>/src/domain/usecases` |
| `code.definitions`（`directive`。`requirements` は `usecases` から） | 今の既定の頭に `<c>/` |
| `source` | `["<f>/src"]` |
| `project` | `<f>/tsconfig.json`（contract の定義に届くこと。`paths` と `include` などで） |
| `out` | `<c>/diagrams` |
| `code.behaviors`、`code.frontendChoreographies`、`code.tests` | 今の既定の頭に `<f>/` |
| `code.java.contract` | `<c>/scenes.json` |
| `code.java.domainGenerated`、`domainMain` | `<b>/domain/src/generated/java`、`<b>/domain/src/main/java` |
| `code.java.implementationGenerated`、`implementationMain`、`implementationTest` | `<b>/implementation/src/generated/java`、`…/main/java`、`…/test/java` |

- `environments` があっても、頭の `source` の既定（`<f>/src`）は、environment の `source` の前に足されます。environment のフォルダだけを読むなら、`source: []` と書きます。
- 生成物の中に書く道は、その道の先のファイルを持つプロジェクトの根から見た道です: 定義は contract の根から（`src/domain/usecases/…`）、behavior はフロントの根から、Java の生成物の頭の注釈の「定義: …」は contract の根から（`scenes.json`）。フォルダの名前を変えても、生成物のバイトは変わりません。`code.imports` が `"alias"` なら、雛形は、1 つのフォルダのときと同じです（`@domain/…` は contract の根から。プロダクトの tsconfig の別名が、そこを指す）。`"relative"` なら、定義を、本当の相対の道で読み込みます（フォルダの名前が入ります）。
- 言う文の道は、今までどおり、流したフォルダから見た道です。
- 3 つの根のどれかが、フォルダとして無ければ、`visualize`、`update`、`scaffold`、`check`、`rules sync`、`rules check` は、何も書かずに 1 で止まります。無い根の全部を、frontend、backend、contract の順に、1 つ 1 行で言います: `[ERROR]: the project "backend" is not found (backend); robustive runs with all three projects side by side`。道具は、根のフォルダを作りません。
- 入口の型（`<Usecase>Endpoints`）は、behavior ではなく、定義の隣のファイル `<usecases>/<ドメイン>/<ユースケース>.endpoints.ts` に書きます（約束が contract の 1 か所にそろい、中立の形を作るのに、フロントのコードが要りません）。behavior は、型を、そこから読み込みます。behavior に `<Usecase>Endpoints` を宣言すると、誤りです（移す先のファイルを言います）。behavior の返り値の型が `WithEndpoints<B, Z, E, …>` なら、E が、このファイルの型と同じかを確かめます。`scaffold` は、入口の候補があれば、このファイルを、無いときだけ作ります。

  ```ts
  // usecase-contract/src/domain/usecases/lending/borrowBook.endpoints.ts
  import type { Endpoints } from "../endpoints"
  import { R } from ".."
  import type { BorrowBookScenes } from "./borrowBook"

  const { basics: EB } = R.lending.borrowBook.keys

  export type BorrowBookEndpoints = Endpoints<
    BorrowBookScenes,
    Pick<BorrowBookScenes["basics"], typeof EB.バックエンドは貸し出しを記録する>
  >
  ```

- 入口の表の形を確かめる型 `Endpoints` は、contract の土台 `<usecases>/endpoints.ts` に置きます（プロダクトのファイル。`init --projects` が、無ければ作ります。[下](#init---projects-で分けた形を始める)。今あるプロダクトを分けるときは、フロントの `shared/endpoints.ts` から、この型だけを移します）。フロントの `shared/endpoints.ts` は、それを読み込んで、`WithEndpoints` などに使います。contract のファイルは、フロントのファイルを読み込みません。
- `scaffold` の作る behavior の雛形は、Java で動くシーン（Java の骨組みにガワの出るシーン）と入口のガワを、「まだ書いていない」の印でなく、注釈 1 行と `throw new Error("RunsInBackend: <ドメイン>.<ユースケース>.<コース>.<シーン>")`（入口は `….endpoints.<コース>.<シーン>`）で出します。`check` は、この印を数えないので、フロントの `check --project` の `[pending]` は、フロントの書く所だけになります（`Behavior` の型が全部のシーンの鍵を求めるので、鍵は残ります）。もうある behavior は、書き換えません。

  ```ts
  [B.バックエンドは延長を記録する]: () => {
    // バックエンド（Java）で動くシーン。ここには書かない
    throw new Error("RunsInBackend: lending.renewLoan.basics.バックエンドは延長を記録する")
  }
  ```

- `check` は書き換えないので、子のプロジェクトからも流せます: `npx robustive check --config ../robustive.config.ts`。道は、流したフォルダに依らず、設定のファイルのあるフォルダから見て決まります。
- `projects` の無い設定は、今までと、1 バイトも違わない動きです。

##### フロントが 2 つ以上（例: 利用者の画面と、管理の画面）

`projects.frontend` に、文字 1 つの代わりに、**フロントの根 → そのフロントのアクターの種別の並び**の物を書きます。種別は、定義の `static authorizations` の鍵（`ActorKind`）です。

```ts
projects: {
  frontend: { "user-frontend": ["userGuest", "user"], "admin-frontend": ["adminGuest", "admin"] },
  backend: "backend",
  contract: "usecase-contract"
}
```

- どのフロントが、どのユースケースを始めるかは、定義で決まります: Scenario のクラスの `static authorizations` で、そのフロントの種別のどれかが、シーンを 1 つ以上始められれば、そのフロントのユースケースです（設定に、ユースケースの一覧は書きません）。空の並び（`nobody: {}`、`nobody: { basics: [] }`）は、書かないのと同じです。同じ種別を 2 つのフロントに並べてもよく（`nobody` を両方に並べれば、`nobody` が始めるユースケースは、両方のものです）、どのフロントにも並ばない種別（タイマー、エージェントなど）は、フロントを持たないアクターです。
- **フロントごと**: 読むコード（`<f>/src`）と `tsconfig.json`、雛形（behavior、フロントの choreography、その登録の表、試験の骨組み。そのフロントのユースケースだけ）、図（`<out>/<根の終わりのフォルダの名前>/…`。図のアクターは、そのフロントの種別と、どのフロントにも並ばない種別）。`check`、`visualize`、`update` は、フロントごとに `# frontend: <名前>` の見出しを出してから、今までの出力を出し、`--env <名前>` で 1 つだけを流せます。まとめの目次（`<out>/README.md`）も作ります。
- **どのフロントも始めないユースケース**（タイマーだけが始めるものなど）: TypeScript の雛形は作りません。図は `<out>/<バックエンドの根の終わりのフォルダの名前>/…` に出します（見出しは `# backend: <名前>`）。
- **1 つだけのもの**: 定義、入口の型、ユースケースの登録の表、中立の形、Java。入口の型の確かめは、behavior のある全部のフロントで行います。
- フロントが 2 つ以上のとき、`source`、`project`、`code.behaviors`、`code.frontendChoreographies`、`code.tests`、`environments` は書けません（どれも、そのフロントの根の下の既定の道）。根の終わりのフォルダの名前は、フロントどうしと、バックエンドと重ならず、小文字の英字で始まり、小文字の英字、数字、`-` だけです。空の物、空の並び、文字でない種別も、引数の誤り（2）です。並べる種別は、設定の `subjects.actors` の表の鍵にあるか、どれかの定義の `authorizations` の鍵にあれば、よい（自分のユースケースをまだ持たないフロントも、書けます）。どちらにも無い種別を書くと、`check` と `scaffold` が、名指しで言って 1 にします。
- フロントの根が無ければ、名指しで言って 1 で止まります: `[ERROR]: the project "frontend: admin-frontend" is not found (admin-frontend); robustive runs with all the projects side by side`。
- フロントが 1 つの物（`{ "frontend": ["member"] }`）は、種別で絞ること（どのフロントも始めないユースケースの雛形を作らない）のほかは、文字 1 つと同じです（図のフォルダを分けません）。

##### エージェントが読むもの（規約の写し、`CLAUDE.md` の節、スキル）と、`check --project`

`projects` を書くと、`rules sync` は、エージェントが読むものを、親に固めず、**その役目のプロジェクトの根**に配ります（同じものを 2 か所に置きません）。

| 置き場 | `CLAUDE.md` の節（印のあるときだけ） | 規約の写し（`.claude/rules/`） | スキル（`.claude/skills/`） |
| --- | --- | --- | --- |
| 親（設定のフォルダ） | 全体の案内と、コーディネーターの役目 | `robustive-definitions.md`（定義を書くコーディネーターは、親で開くため） | `robustive/`（全体の流れ） |
| contract の根 | 置かない | 置かない | 置かない |
| フロントの根（フロントごと） | フロントの役目 | `robustive-typescript.md` | `robustive-frontend/` |
| バックエンドの根 | バックエンドの役目 | `robustive-java.md` | `robustive-backend/` |

- 写しの `paths:` は、写しのある根から見た道です（既定は、実装の規約が `src/implementation/**/*.ts` など、Java の規約が `**/*.java`、親に置くドメインの規約が、親から見た contract の根の `src/domain`（たとえば `usecase-contract/src/domain/**/*.ts`）。`rules.paths` を書けば、その根から見た道として、そのまま写します）。`rules.out` は書けません（引数の誤り 2）。親の `.claude/rules/` に前の形の実装の規約の写し（`robustive-typescript.md`、`robustive-java.md`）が残っていれば、消すように 1 行で知らせます（道具は、消しません）。
- `CLAUDE.md` の節は、印（`<!-- robustive:begin -->` と `<!-- robustive:end -->`）を置いた `CLAUDE.md` だけを作り直します（親、フロントの根、バックエンドの根）。`rules check` と `check` は、全部の根の写し、スキル、節の古さを見て、古いものを名指しします。
- **それぞれの側は、`check --project <名前>` で、自分の書く所を知ります**（名前は、フロントかバックエンドの根の終わりのフォルダの名前。`check` だけの引数）。道具は、渡すためのファイルを作りません。今の状態から知るので、一覧が古くなりません。
  - フロントの名前: そのフロントの流れだけを流し、`[pending]` の行（と数）は、そのフロントの根の下のファイルのものだけ。比べの文と警告は、いつもの `check` と同じです。
  - バックエンドの名前: 出すのは、見出し `# backend: <名前>`、バックエンドの根の下の `[pending]` だけの木、数の行、Java の層と骨組み（約束の根の `scenes.json` から作ったものと合うか）、Java の規約の写し、節、スキルの検査です。
  - **終わりの番号は、その側の検査だけで決まります**（子の PR が、相手の側の遅れで落ちないように）。番号に入れるのは、読めない（定義、設定、`tsconfig`、源）、定義の誤り、元のシーンがその側で動く次のシーンの食い違い、その側の根の下の登録の表・規約の写し・スキル・節、その側の根の下のファイルの新しい読めなかった式、`--strict` ではその側の根の下の `[pending]`。バックエンドの見方は、Java の層と骨組みが `scenes.json` から作ったものと合うか。フロントの見方は、中立の形を作る読みが、そのフロントのファイルを誤りと言ったとき。番号に入れる理由の行は、いつもの `check` と同じ文で出します。
  - ほかの側のこと（約束の根の `scenes.json` と表、図の違いと重なり、ほかのフロント、バックエンド、親の写しと節）は、番号に入れず、行も出しません。あれば、終わりに 1 行だけ: `[INFO]: problems outside this project do not fail it (the contract, the diagrams, the backend, the frontend <名前>, the parent のうち、当たるもの); run \`robustive check\` in the folder of robustive.config.ts`。
  - **この見方が緑でも、全体が合っているとは限りません**（相手の側の遅れは、ここでは落ちません）。全体は、親で、引数なしの `check` で確かめます（引数なしの `check` は、今までどおり、全部を見て番号を決めます）。
  - `check` は、フロントに behavior や choreography が丸ごと無いこと、choreography の鍵が足りない・余ることを見ません（フロントの型の検査 `tsc` が止めます）。子の CI は、`check --project` と `tsc` の両方を流します。
  - ただし、種別を並べたフロントで、始められるユースケースにフロントの choreography のファイルが無ければ、`[ERROR]: <道>: the frontend choreography of <ドメイン>.<ユースケース> is missing (robustive scaffold generates it)` で 1 です（番号に入れるのは、そのフロントの見方だけ。ほかのフロントの見方は `[INFO]` の `the frontend <名前>`、バックエンドの見方は入れません）。フロントの土台の型は、ファイルのあるものだけを載せる登録の表から決まるので、`tsc` は止めません。親で、コーディネーターが `scaffold` を流します。
  - 子のフォルダから、1 つの命令で流せます（道具は、親に入れます）: npm は `npx --prefix .. robustive check --config ../robustive.config.ts --project <名前>`（道は、流したフォルダから）。yarn は `yarn --cwd .. robustive check --project <名前>`、pnpm は `pnpm --dir .. robustive check --project <名前>`（親へ移って流れるので、道は、親から）。子の `CLAUDE.md` の節に、この形が出ます。
- **エージェントが 1 人でも 3 人でも、同じ置き方です。** 親で開いた 1 人のエージェントは、親のスキルの手順で進め、フロントとバックエンドの所は、ほかのエージェントに渡すか、自分でそれぞれの根へ移って続けます（そこの節、規約、スキルに従います）。定義と入口の型を書き、書き換える命令（`scaffold`、`visualize`、`update`、`rules sync`）を流すのは、親（コーディネーター）だけです。
- `environments` を書けば、頭の `source` の既定（`<f>/src`）を足しません。定義の隣の `<名前>.endpoints.ts` が、どのユースケースにも当たらなければ、中立の形の読みの誤りとして止まります。

##### `init --projects` で、分けた形を始める

`package.json` だけがある親のフォルダで、`init --projects` を流すと、分けた形が 1 度でそろいます。

```bash
npm init -y
npx robustive init --projects --base-package com.example.app   # フロントが 2 つなら --frontend user-frontend,admin-frontend
npm install             # 依存は、親にだけ、1 度入れます
```

```
robustive init --projects [--frontend <名前>[,<名前>…]] [--backend-dir <名前>] [--contract <名前>] [--lang ja|en] --base-package <Java のパッケージ>
```

- フォルダの名前の既定は、`frontend`、`backend`、`usecase-contract`。どれも、親の直下のフォルダ 1 つです（`/`、`..`、空、同じ名前の重なりは、引数の誤り 2。フロントが 2 つ以上なら、フロントの名前は、小文字の英字で始まり、小文字の英字、数字、`-` だけ）。端末では、言語のあとに、分けるかを訊き、そのあと、引数に無い名前と Java のパッケージを訊きます。バックエンドは Java に決まります（`--backend typescript` とは書けません）。`--example` は、`--projects` と一緒には、まだ書けません。
- **親**: `package.json` の依存（`scripts.test` は足しません）、`projects` つきで道を書かない `robustive.config.ts`（上の既定に任せます）、ドメインの規約の写し、コーディネーターの `CLAUDE.md` の節、スキル `robustive/`。**contract**: `src/domain/actors/index.ts` と、`src/domain/usecases/` の `index.ts`、`directive.ts`、`requirements.generated.ts`、`endpoints.ts`（`Endpoints` の型）。**フロントごと**: `tsconfig.json`（`include` に、自分の `src` と、contract の `src`）、`init` の `src/implementation` の土台（`shared/endpoints.ts` は、`Endpoints` を contract から読み込み、`WithEndpoints` などを持ちます）、実装の規約の写し、節、スキル `robustive-frontend/`。**contract** には、ユースケースが 0 個の中立の形 `scenes.json` も。**バックエンド**: フォルダ、Java 版の Usecase API、アクターのクラス、Gradle の設定（[バックエンドが Java のとき](#init-robustive-駆動開発を始める)。`rootProject.name` は、バックエンドのフォルダの名前）、ユースケースが 0 個の、道具が持つ Java の層、Java の規約の写し、節、スキル `robustive-backend/`。振る舞いの骨組みは、定義を置いたあと、`scaffold` が作ります。
- contract のファイルは、フロントのファイルを読み込みません。フロントのファイルは、contract を、フォルダの名前の入った本当の相対の道で読み込みます。
- **依存は、親にだけ入れます。** contract もフロントも、上へ辿って、親の `node_modules` の `@robustive/robustive-ts` を読みます。子のフォルダにもう 1 つ入れると、型が合わなくなります。`init` は、子のフォルダに `package.json` を作りません。
- `init` は git を流しません（サブモジュールも作りません）。親で `git init` し、フロントとバックエンドは、別のリポジトリにして、親のサブモジュールにします（下の「リポジトリ: 親と、サブモジュール」）。終わりの `[INFO]` も、そう言います。
- フロントが 2 つ以上なら、設定は、どのフロントにも土台のアクターの種別（`nobody`、`authenticatedUser`）の全部を並べます。フロントごとの種別に直してください（終わりの `[INFO]` が言います）。並べた種別が、設定の `subjects.actors` の表にも、どの定義の `static authorizations` にも無ければ、`check` と `scaffold` が 1 になります。フロントの根に `tsconfig.json` がもうあれば（Vite のスケルトンなど）、触らずに、終わりの `[INFO]` で、その `include`（か、参照の先の `include`）が contract の `src` を含むかを確かめるよう言います。
- `projects` のある設定のファイルがもうあれば、名前、言語、パッケージは、そこから読みます（`--projects` は無くてもよい）。`projects` の無い設定に `--projects` を付けると、引数の誤り（2）です。今あるプロダクトを分けるのは、手で行います。
- `init`（と、依存を入れる）の直後から、`check` は 0、バックエンドのフォルダの `gradle build` は通ります。`init` が、ユースケースが 0 個の中立の形と Java の生成物も作るためです（1 つのフォルダの `init --backend java` と同じ）。`init` を 2 度流すと、全部 `[exists]`、`rules check` は 0 です。

##### リポジトリ: 親と、サブモジュール

道具は、git を流しません。リポジトリは、次のように持ちます。

- **親**が、1 つのリポジトリ: `robustive.config.ts`、contract のフォルダ（定義、中立の形、図）、親でエージェントが読むもの、`package.json` と、依存のロックのファイル。
- **フロント（1 つずつ）とバックエンド**は、それぞれ自分のリポジトリ。親が、そのフォルダに、**git のサブモジュール**として持ちます。

サブモジュールにする理由: どの定義の版に、どのフロントとバックエンドの版が合うかが、親のコミットに残ります。親で開いたエージェントの検索で、子のファイルが見えます（親の `.gitignore` で子のフォルダを外すと、Claude Code の検索は、子のファイルを見つけません）。`git clone --recurse-submodules` の 1 度で、フォルダの並びがそろいます。弱い所: 子を進めるたびに、親でも、番号を進めるコミットが要ります。

**フォルダを git に入れる**（`init --projects`、`npm install`、初めの `scaffold` のあと）。`init` が `.gitignore` を作るのは、バックエンド（`build/` と `.gradle/`）だけです。ほかは、先に書きます（たとえば、親に `node_modules/`、フロントごとに `node_modules/` と `dist/`）。子を先にリポジトリにして push し、そのあと、今あるフォルダのまま、サブモジュールとして足します。

```bash
# 子を先に（admin-frontend と backend も同じ）
cd user-frontend
git init
git add .
git commit -m "Start user-frontend"
git remote add origin <user-frontend の URL>
git push -u origin main
cd ..

# そのあと、親
git init
git submodule add <user-frontend の URL> user-frontend   # "Adding existing repo at 'user-frontend' to the index"
git submodule add <admin-frontend の URL> admin-frontend
git submodule add <backend の URL> backend
git submodule absorbgitdirs   # 好みで: 子の .git を、clone したときと同じく、親の .git/modules へ移す
git add .
git commit -m "Start"
git remote add origin <親の URL>
git push -u origin main
```

- まだリポジトリでないフォルダに `git submodule add` を流すと、`fatal: 'user-frontend' already exists and is not a valid git repo` で止まります。親が、もうフォルダのファイルを持っていると（親で先に `git add .` した）、`fatal: 'user-frontend' already exists in the index` で止まります。`git rm -r --cached user-frontend` のあと、フォルダをリポジトリにして、足し直します。

**新しい人**:

```bash
git clone --recurse-submodules <親の URL>
cd parent
npm install                          # 依存は、親にだけ
(cd user-frontend && npm install)    # フロントだけの道具（vite など）
```

子は、ブランチから外れた HEAD で取り出されます。子でコミットする前に、ブランチへ移ります（`git -C user-frontend switch main`）。

**依存の注意**: フロントの `package.json` に、`@robustive/robustive-ts` を足さないでください。写しが 2 つになり、型の検査は通るのに、ビルドと試験でだけ、クラスが別物になります。どうしても足すなら、Vite の設定に `resolve: { dedupe: ["@robustive/robustive-ts"] }` を書きます。

**リポジトリをまたぐ変更**（定義にシーンを 1 つ足す、など）は、**定義を先に**出します。

1. コーディネーターが、親で定義を変え、`scaffold` と `update` を流します。書き換わるのは、親（定義、`scenes.json`、約束の根の表と入口の型、図）と、子（バックエンドの Java の生成物と骨組み、フロントの足りない雛形）です。フロントの、もうあるファイルは書き換えません（`scaffold` が足りない所を言います）。
2. 親に書かれたものを、親の枝にコミットして push します（マージは、まだ）。`scaffold` が子に書いたものは、それぞれの子の、**同じ名前の枝**に入れます。
3. フロントとバックエンドは、それぞれの枝で埋めて、PR を出します。順は、どちらが先でもかまいません（`check --project` の番号は、その側の検査だけで決まるので、相手を待ちません）。
4. 子の CI は、親の、PR と同じ名前の枝を取り出し（無ければ `main`）、自分のフォルダだけ PR のコミットに移して、`check --project <名前>` と、自分のビルドと試験を流します（下の「リポジトリごとの CI」）。
5. 子が両方マージされたら、親の枝で、サブモジュールの番号を進め、引数なしの `check --strict` を流して、親をマージします。

```bash
git switch -c add-renewal && git add -A && git commit -m "…" && git push -u origin add-renewal   # 2. 親（定義、scenes.json、表、入口の型、図）
git -C backend switch -c add-renewal && git -C backend commit -am "…" && git -C backend push -u origin add-renewal   # 2. 子ごとに、同じ名前の枝
# 5. 子が両方マージされたら、親の枝で
git -C backend fetch && git -C backend checkout origin/main   # 子ごとに
npx robustive check --strict
git add -A && git commit -m "…"   # サブモジュールの番号
git push --recurse-submodules=check   # 子のコミットが、まだ push されていなければ断る（=on-demand なら、先に子を push する）
```

ほかの人は、`git pull --recurse-submodules` で追いつきます。

**リポジトリごとの CI**（手元のリモートで、命令を並べて確かめました。CI のサービスでは流していません）: 実装、PR、マージは、子のリポジトリ（フロント、バックエンド）で行うので、`robustive check` も、子の CI で流します。

- **`check`（どの子の CI でも）**: 親の、PR と同じ名前の枝を、サブモジュールごと取り出します（無ければ `main`）。自分のフォルダの中で、PR のコミットに移ります。親で `npm ci`、そのあと `robustive check --project user-frontend`（バックエンドなら `--project backend`）。終わりの番号は、その側の検査だけで決まります（上の `check --project`）。フロントの CI は、続けて、フロントの型の検査（`tsc`）も流します（`check` は、鍵の過不足と、behavior が無いことを見ません。choreography のファイルが丸ごと無いことは、種別を並べたフロントでは `check` が言います）。

  ```bash
  git clone --recurse-submodules --branch "$BRANCH" <親の URL> parent \
    || git clone --recurse-submodules <親の URL> parent   # 親に同じ名前の枝が無ければ、main
  cd parent
  git -C user-frontend fetch origin "$BRANCH" && git -C user-frontend checkout "$COMMIT"   # 自分のフォルダだけ、PR のコミットへ
  npm ci && npx robustive check --project user-frontend
  (cd user-frontend && npm ci && npx tsc --noEmit)   # フロントの CI
  ```
  - `check` は、全部のプロジェクトが並んでいないと流れません。子の CI に、親と、ほかの子のリポジトリを読む権限が要ります（非公開なら、そのためのトークン）。ほかのサブモジュールが無いと止まります（`[ERROR]: the project "backend" is not found (backend); robustive runs with all the projects side by side`。サブモジュールなしの clone は、空のフォルダを残し、そのときは、規約の写しが無いと言い、もう 1 つのフロントの `tsconfig.json` が読めずに止まります）。
  - 比べる相手は、親（の枝）が指している、ほかの子のコミットです。相手の側が古くても、自分の PR は落ちません（`[INFO]` の 1 行で言うだけ）。全部が合っているかは、親をマージする前に、親で、引数なしの `check` で確かめます。
  - バックエンド（Java）の CI にも、Node が要ります（`check` のため。Java は要りません）。フロントの並びは、手元のリモートで通しました。バックエンドは、並んだフォルダで `check --project backend` を流しただけです。
- **バックエンドのビルドと試験**: バックエンドのリポジトリだけで、できます（親も contract も要りません。Java の生成物は、リポジトリの中にあります）。Gradle の設定は、`init` が置きます（`settings.gradle.kts` が `domain` と `implementation` を含み、どちらのモジュールも、源のフォルダを `src/generated/java` と `src/main/java` にし、`io.github.robustive:robustive-java` に依ります。`implementation` は、さらに `project(":domain")`、Spring Boot、JUnit に依ります）。そのあと `gradle build`。
- **フロントのビルドと試験**: 親を取り出し、そのフォルダ（`user-frontend/`）に、確かめるフロントのコミットを置きます。親で `npm ci`、フロントで `npm ci`、そのあとフロントで、型の検査（`tsc`）、`vite build`、`vitest`。親とフロントだけで足ります（上の `check` の取り出し方なら、そのまま続けて流せます）。
- **親**: CI は、要りません（親に入るのは、定義と、進んだサブモジュールの番号です。`check` は、手元で、親のフォルダから流します）。番号を進めたコミットでも確かめたいときは、`git clone --recurse-submodules`、親で `npm ci`、`robustive check --strict`（「まだ書いていない」の印が残る間は 1）。

**別々にデプロイするとき**: フロントとバックエンドを別々に出すと、しばらくの間、違う版の定義で動きます。robustive は、動いているものの版を見ません。出す順で防ぎます。

- バックエンドを先に出し、そのあとフロントを出します。
- 定義は、足すだけにします（シーン、コース、ユースケース）。古いフロントは、足された所を呼びません。
- 消す・名前を変えるときは、2 度に分けます。先に、それを使わないフロントを出し、そのあと、バックエンドで消します。

### rules sync、rules check: 規約の文をプロダクトに写す

robustive-harness-ts が何を手がかりにコードを読むかを書いた規約の文（[rules/typescript.md](rules/typescript.md)）を、プロダクトに写します。写しは生成物なので、手で直さないでください。

```bash
robustive rules sync    # 写す（既定は .claude/rules/robustive-typescript.md）。中身が同じなら書きません
robustive rules check   # 写しが、rules sync の作るものと同じかを確かめます（書き換えません）
```

道具の名前を `robustive-d` から改めたので、写しのファイルの名前も変わりました。古い写し（`robustive-d-typescript.md`）は読みませんし、消しません。プロダクトの側で消して、`rules sync` し直してください。

渡せる引数は `--config <設定のファイル>` だけです。写し先と、写しの頭の `paths:` は、設定のファイルの欄 `rules` に書きます（どちらも省けます）。

```ts
rules: {
  out: ".claude/rules", // 写し先のフォルダ（設定のファイルのあるフォルダから見た道）
  paths: { typescript: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue"] } // 書いたとおりに写します
}
```

設定のファイルが無いか、欄 `rules` が無ければ、流したフォルダ（設定があれば、そのフォルダ）の `.claude/rules` に、`paths:` 無しで写します。

設定の `code.backend` が `"java"` のときは、Java の規約の文（[rules/java.md](rules/java.md)）も、同じフォルダの `robustive-java.md` に写し、同じように見ます。その `paths:` は、`rules.paths.java` です。`rules.paths` の鍵は、`typescript`、`java`、`definitions` です（ほかの鍵は、使い方の誤り 2）。バックエンドが TypeScript（既定）なら、Java の規約は、写しませんし、見ません。

```ts
rules: {
  paths: {
    typescript: [
      "src/implementation/**/*.ts",
      "src/presentation/**/*.ts",
      "src/**/*.tsx",
      "src/**/*.vue"
    ],
    java: ["java/**/*.java"] // code.backend が "java" のときだけ使います
  }
}
```

ドメイン（`src/domain`）の規約（[rules/definitions.md](rules/definitions.md)。英語の版は [rules/definitions.en.md](rules/definitions.en.md)）も、いつも、同じフォルダの `robustive-definitions.md` に写します。`src/domain` に書くもの（ユースケースの定義の Scenes、`@next`、`static authorizations`、アクター、入口、証拠の型、エンティティの型の `@entity`、画面の一覧 `Boundaries`）の書き方です。設定の `language` が `"en"` なら、英語の版を写します（実装の書き方の 2 つの規約は、英語を選んでも、日本語のまま写します）。その `paths:` は、`rules.paths.definitions` です。書かなければ、設定の `usecases` がフォルダなら、その下の全部の `.ts`（`src/domain/usecases/**/*.ts`）、ファイルの並びなら、その並びです。

`init` は、上の形（実装の規約は、`src/implementation` と、画面の `src/presentation` の `.ts`、どこにあっても `.tsx` と `.vue`。ドメインの規約は、リポジトリの実装の `src/dependencies` にも当てます。証拠、Policy、リポジトリの決まりが、そこにあるため。`init` は、このフォルダを作りません）で書きます。触る層ごとに、1 つの規約だけが読まれます。画面の側の `.ts`（`src/main.ts`、ルーターなど）は、どちらにも当たらないので、`CLAUDE.md` の節が、実装の規約の写しを読むように案内します。もうある設定は、書き換えません。

```ts
rules: {
  paths: {
    typescript: [
      "src/implementation/**/*.ts",
      "src/presentation/**/*.ts",
      "src/**/*.tsx",
      "src/**/*.vue"
    ],
    definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"] // ドメインの規約
  }
}
```

スキル（作業の手順。Claude Code が、作業を始めるときに呼ぶ）も、設定のファイルのあるフォルダの `.claude/skills/robustive/` に写します（`SKILL.md` と、手順ごとのファイル。置き場は決まりで、`rules.out` には寄りません）。設定の `language` の版を写します。写し先にある、道具の知らないファイルは、消しません。

`rules check` は、写し（規約とスキル）が無いか、違えば 1 で終わり、`[HINT]: run robustive rules sync` と出します。robustive-harness-ts を上げて規約やスキルの文が変わったときも、1 になります。

`check` も、写しを見ます。設定に欄 `rules` があるか、既定の写し先に写し（スキルは、そのフォルダ）があるときに、`rules check` と同じことを見て、違えば 1 で終わります。どちらも無ければ、見ません。`visualize` と `update` は、写しを見ませんし、書きません。

### scaffold: コードの雛形を作る

シナリオ（Scenes の定義）から、TypeScript のコードの雛形を作ります（フロントも、バックエンドも TypeScript のプロダクト向け）。プロダクトの `package.json` は、`"gen:code": "robustive scaffold"` と書きます。

```bash
robustive scaffold [<Scenes のファイル…>] [--config <設定のファイル>]
```

- 設定のファイルが要ります（無ければ、引数の誤り 2）。Scenes のファイルを渡せば、そのユースケースだけ。渡さなければ、設定の `usecases` の全部です。
- 対象は、ドメインのあるユースケース（`usecases` がフォルダで、その直下のフォルダの中にある定義）だけです。ドメインの無い定義は、1 行で言って飛ばします。名指しすれば、引数の誤り（2）です。
- ユースケース 1 つに、4 つのファイルを作ります（`<d>` はドメイン、`<u>` はユースケース）。置き場は、設定の欄 `code` で変えられます。

| ファイル | 置き場（設定の `code` の欄と、既定） | 中身 |
| --- | --- | --- |
| behavior | `behaviors`（`src/implementation/shared/behaviors`）`/<d>/<u>.behavior.ts` | basics と alternatives のシーンごとの、ガワ。依存の型（空か、入口があれば、バックエンドへ渡す口） |
| バックエンドの choreography | `backendChoreographies`（`src/implementation/backend/choreographies`）`/<d>/<u>.choreography.ts` | behavior を作るだけの、決まった形 |
| フロントの choreography | `frontendChoreographies`（`src/implementation/frontend-shared/choreographies`）`/<d>/<u>.choreography.ts` | behavior と、goals ごとの `mutation` のガワ |
| 振る舞いの試験 | `tests.behavior`（`src/implementation/test/behavior`）`/<d>/<u>.behavior.spec.ts` | 基本コースの、シナリオの試験（下の[振る舞いの試験](#振る舞いの試験)） |

```ts
code: {
  behaviors: "src/implementation/shared/behaviors",
  backendChoreographies: "src/implementation/backend/choreographies",
  frontendChoreographies: "src/implementation/frontend-shared/choreographies",
  tests: {
    behavior: "src/implementation/test/behavior", // false で、振る舞いの試験を作らない
    scenarioSupport: "src/implementation/test/support/scenario.ts"
  } // か "beside"
}
```

- 振る舞いの試験は、前の試験の骨組み（`it.todo` だけの `<u>.spec.ts`。バックエンドとフロント）に替わりました。バックエンドが TypeScript なら、前の骨組みは、作らず、言いもしません。`tests.backend` と `tests.frontend` は、バックエンドが Java のときの、フロントの試験の骨組みにだけ使います。
- `tests: "beside"` にすると、振る舞いの試験は、behavior の隣（`<behaviors>/<d>/<u>.behavior.spec.ts`）です。支えの置き場は、既定のままです（バックエンドが Java のときの、フロントの試験は、フロントの choreography の隣の `<u>.choreography.spec.ts`）。
- `behavior`（バックエンドが Java なら `frontend`）に `false` を書くと、その試験の骨組みを作りません。作らないものは、行にも数にも出ず、もうあるファイルも見ません。`true` や、文字と `false` のほかの値は、設定の誤り（2）です。
- 道は、設定のファイルのあるフォルダから見たものです。雛形の型の名前は、`init` の置く土台（prototype-boilerplate と同じ作り）を前提にしています。読み込みは、既定では相対の道です（設定の `code.imports`。`"alias"` で、prototype-boilerplate の別名）。
- シーンごとのガワは、`throw new Error("NotImplementedYet: <d>.<u>.<コース>.<シーン>")` を投げます（場所の文字は、Java の実行の仕組みが作る道と同じ形）。素の `Error` なので、プロダクトは、実行時に、この道具へ依存しません。残っている印は、`check` が数えます。
- **ガワには、そのシーンから進む先を、コードの形の注釈で書いておきます**（印の行の前）。進む先は、定義だけから取ります（基本コースの並びの次と、`@next`。並びは、その線の順: 基本コースの次が先、あとは、行き先の定義の順）。見出しは、1 つなら `// 次のシーン:`、2 つ以上なら `// 次のシーン（条件を書いて、どれかへ進む）:` です。行き先が値を受ければ、引数は `{ … }`、受けなければ、引数なしです。アクターの主語のシーン（`ユーザは…`。操作は、画面が始める）へ入る、基本コースの並びの次は、書きません（次のシーンの検査と同じ見分け）。進む先が無いガワ（ゴール、次の決まらないシーン）は、今までどおりです。注釈は、100 桁を超えても折りません。書くときは、注釈を外し、条件と値を書いて、印の行を消します。それまで印は残るので、`check` は、まだ書いていないシーンとして数えます。もうある behavior に足りないガワを言う文にも、同じ注釈が付きます。

  ```ts
      [B.システムはActorを確認する]: () => {
        // 次のシーン（条件を書いて、どれかへ進む）:
        //   return scenario.just(scenario.basics.AuthenticatedUserの場合_システムはトランザクションを開始する())
        //   return scenario.just(scenario.goals.Nobodyの場合_システムは返事をする({ … }))
        throw new Error("NotImplementedYet: application.hello.basics.システムはActorを確認する")
      },
  ```
- **behavior の返す物の、終わりのガワのあとに、権限で断られたときの行き先を、注釈で書いておきます**（Robustive-ts 1.5.0 の `unauthorized`。`unauthorized:` の行も注釈です。行き先の候補が 2 つ以上のことがあり、値を受けるゴールの引数が `{ … }` なので、本物の項目にすると、雛形がコンパイルできません）。載せるのは、Scenario のクラスの `static authorizations` のどれかの種別の並びにあるシーン（だれかが始められるシーン）のうち、次のシーンの注釈と同じ線で、ゴールへ進むものです（コースは basics、alternatives の順、中は定義の順）。行き先の候補は、そのシーンから進むゴールの全部（定義の順）です。道具には、どのゴールが権限の行き先かは分からないので、2 つ以上なら `// 行き先のゴール（どれか）:` のあとに並べます。載せるシーンが無い、Scenario のクラスが無い、`static authorizations` が無いか読めない、のどれかなら、書きません。もうある behavior には、何も言いません。書くときは、注釈を外し、行き先を 1 つ選び、注釈にある読み込みを足します（Scenario のクラスと `UnauthorizedGoals` の 2 つ。入口のガワを出すユースケースは、クラスをもう読み込んでいるので、`UnauthorizedGoals` だけ。閉じの `satisfies UnauthorizedGoals<…>` が、鍵の過不足を型の検査で止めます。`UnauthorizedGoals` は、`init` が置く土台の型です）。

  ```ts
      [B.バックエンドは貸し出しを記録する]: () => {
        // 次のシーン（条件を書いて、どれかへ進む）:
        //   return scenario.just(scenario.goals.フロントエンドは貸し出しを表示する({ … }))
        //   return scenario.just(scenario.goals.サインインしていない場合_フロントエンドはサインインを求める())
        throw new Error("NotImplementedYet: lending.borrowBook.basics.バックエンドは貸し出しを記録する")
      }
      // 権限で断られたときの行き先（書くときは、注釈を外し、ゴールを 1 つ選び、次を読み込む）:
      //   import type { UnauthorizedGoals } from "../../scenarioDelegate"
      // unauthorized: {
      //   basics: {
      //     [B.バックエンドは貸し出しを記録する]: () =>
      //       // 行き先のゴール（どれか）:
      //       scenario.goals.フロントエンドは貸し出しを表示する({ … })
      //       scenario.goals.サインインしていない場合_フロントエンドはサインインを求める()
      //   }
      // } satisfies UnauthorizedGoals<typeof BorrowBookScenario.authorizations, BorrowBookScenes>
  ```
- **バックエンドの入口（`endpoints`）のガワを出します**。入口の候補は、basics と alternatives のシーンのうち、主語がバックエンド（`バックエンド`／`backend` と、設定で足したバックエンドの主語）で、Scenario のクラスの `static authorizations` のどれかの種別の並びにあるものです。候補があれば、入口の型 `<Usecase>Endpoints`（値の形は、同じ名前のシーンの値の型から `Pick` で導きます）と、返す物の頭の `endpoints` の表（コースで分けます）を出し、返りの型を `WithEndpoints<Behavior<Z>, Z, <Usecase>Endpoints, typeof <クラス>.authorizations>` にします（定義の読み込みに、Scenario のクラスも足します）。入口の関数は、確かめる前の値と、アクターを受けます（`(raw, actor) => …`。`actor` の型は、4 つめの型引数の宣言から、そのシーンを始められる種別のアクターだけに絞られます）。責務は、来た値の形のチェックだけです（権限は確かめません。形が悪ければ `InvalidEntryValues` を投げます）。ガワは、引数を書かない `async () =>` です（使わない引数は、eslint の既定に当たるため。埋めるときに `async (raw, actor) =>` と書けば、型が付きます）。印は `NotImplementedYet: <d>.<u>.endpoints.<コース>.<シーン>` で、`check` が `[pending]: entry of …` と数えます。アクターが主語のシーン（`サービスは…`）は、主語から側が決まらないので、出しません。バックエンドの中で動くアクター（エージェントなど）が主語のシーンを入口にするときは、入口の型と関数を、手で足します（ドメインの規約の決まり 9）。候補が無ければ、入口の型もガワも出しません。

  ```ts
  const { basics: EB } = R.lending.borrowBook.keys

  /** 入口（バックエンドが外から受けるシーンと、来る値の形） */
  export type BorrowBookEndpoints = Endpoints<
    BorrowBookScenes,
    Pick<BorrowBookScenes["basics"], typeof EB.バックエンドは貸し出しを記録する>
  >
  …
  ) => WithEndpoints<
    Behavior<BorrowBookScenes>,
    BorrowBookScenes,
    BorrowBookEndpoints,
    typeof BorrowBookScenario.authorizations
  > {
  …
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
  ```
- **入口があれば、フロントからバックエンドへ渡す口も、雛形に出します**（`init` の土台と、見本の `notes.addNote` の形）。behavior の依存の型を `frontend: { handOverToBackend: HandOverToBackend<<Usecase>Scenes, <Usecase>Endpoints> }` にし、フロントの choreography で、口を作って渡し（`frontend: { handOverToBackend: createHandOverToBackend(context.backend) }`）、バックエンドでないシーンから入口のシーンへ進む、次のシーンの注釈を、口へ渡す形で書きます。見本の behavior とフロントの choreography は、この雛形を埋めたものです。フロントが関わらないユースケースには、口を出しません。

  ```ts
  export type BorrowBookDependencies = {
    frontend: { handOverToBackend: HandOverToBackend<BorrowBookScenes, BorrowBookEndpoints> }
    backend: Record<never, never>
  }
  …
      [B.ユーザは本を借りる]: () => {
        // 次のシーン:
        //   return frontend.handOverToBackend(scenario.basics.バックエンドは貸し出しを記録する(), scenario)
        throw new Error("NotImplementedYet: lending.borrowBook.basics.ユーザは本を借りる")
      },
  ```
- 読むだけの入口（GET）と、画面の呼び出し（`trigger(…)`）は、作りません。
- **登録の表は、道具が作ります**（下の[登録の表](#登録の表)）。ユースケースの表と、choreography の表は、毎回作り直します。権限の表（`USECASE_AUTHORIZATION`）には、触りません（Robustive-ts 1.5.0 から、だれが始められるかは、Scenario のクラスに書きます。[だれが始められるか](#だれが始められるかstatic-authorizations)）。
- **フロントが関わらないユースケース**（主語が `バックエンド` と、`ユーザ` のほかのアクター（`サービス` など。設定の `subjects` で足したものも）のシーンだけのもの）は、フロントの choreography を、behavior を返すだけの形で作り（`mutation` と `keys` の取り出しが無い）、フロントの試験の骨組みは作りません。もうあるフロントの choreography は、「もうある」と言うだけです。`システムは…` のシーンがあれば、見分けられないので、ふつうの形です。
- **もうあるファイルは、書き換えません。** behavior がもうあれば、鍵（`[B.X]`、`[A.X]`）の無いシーンのガワを、フロントの choreography がもうあれば、鍵（`[G.X]`）の無い goals の `mutation` のガワを、標準出力に言います。鍵が読めない書き方のファイルは、言えないことを 1 行で言います。
- **注釈と置き物は、設定の `language` の言葉です。** `"en"` なら、雛形、振る舞いの試験、登録の表、Java の層の注釈を、英語で書きます（`// Next scene:`、`// Next scenes (write the conditions, and go on to one of them):`、`todo("values of the first scene")` など）。既定の `"ja"` は、ここに載せた日本語です。印 `NotImplementedYet: …`、シーンの名前、型の名前は、変わりません。途中で言葉を変えると、`check` は、登録の表（バックエンドが Java なら、Java の生成物も）が古いと言い、`scaffold` が作り直します。もうある雛形は、書き換えません。
- バックエンドが Java のときの、フロントの試験の骨組みの `describe` と `it.todo` の文は、`language` が `"en"` か、シナリオの全部のシーンの名前が英語なら、英語です。
- 雛形は、決まった 1 つの形で出します（同じ定義からは、1 バイトも違いません）。プロダクトの整形の決まりは真似ないので、作ったあとに、プロダクトの整形の命令（Prettier など）を流してもかまいません（任意です。生成のフォルダの中の Java と、中立の形は、整形しません）。

```text
# TypeScript

account
  └─ viewPublicProfile
        [gen]: src/implementation/shared/behaviors/account/viewPublicProfile.behavior.ts
        [gen]: src/implementation/backend/choreographies/account/viewPublicProfile.choreography.ts
        [exists]: src/implementation/frontend-shared/choreographies/account/viewPublicProfile.choreography.ts
              [missing]: missing goals (add to mutation):
                [G.アカウントが無い場合_システムはアカウントが無いことを伝える]: () => {
                  throw new Error("NotImplementedYet: account.viewPublicProfile.goals.アカウントが無い場合_システムはアカウントが無いことを伝える")
                }
        [gen]: src/implementation/test/behavior/account/viewPublicProfile.behavior.spec.ts

[required]: no behavior test support: src/implementation/test/support/scenario.ts (export useScenarioRunner and todo; see the README for the form)
[gen] 3, [exists] 1, [missing] 1

# Registry

[rewrite]: src/domain/usecases/requirements.generated.ts
[exists]: src/implementation/frontend-shared/choreographies.generated.ts
[rewrite]: src/implementation/backend/choreographies.generated.ts

[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.
```

標準出力は、見出し（`# TypeScript`。バックエンドが Java なら `# frontend: TypeScript`）のあとの、ドメインごとの木です（ドメインとユースケースは、名前の順。ファイルは、上の表の順）。もうあるファイルも、全部出します。行の頭のラベルは、`[gen]`（作った。緑）、`[exists]`（もうある。グレー）、`[missing]`（足りないガワ。赤）、`[required]`（人が用意するもの。振る舞いの試験の支えが無いとき。赤）、`[INFO]`（知らせ。鍵が読めないときなど。グレー）です。色は、標準出力が端末で、`NO_COLOR` が無いときだけ付けます（`check` と同じ）。そのときは、ラベルのあとのファイルの道を、端末のハイパーリンク（OSC 8。押すと `file://` の絶対の道を開く）にします。ファイルやパイプに流すときは、色もリンクも無い、ただの文字です。終わりに、数のまとめ（`[gen]` 作った、`[exists]` もうあった、`[missing]` 足りないガワと、試験の無い道筋。ラベルの色は同じ）を 1 行で言います。雛形（TypeScript のファイルか、Java の骨組み）を 1 つでも作ったときは、出力のいちばん終わりに、空行を 1 つ置いて、整形の案内（`[INFO]: You may reformat the generated code …`。整形は任意）を出します。バックエンドが Java なら、生成のフォルダの中のファイルと `contract/scenes.json` は整形しないように（`check` が 1 バイトずつ比べるので）、という 2 行めが続きます。

| 終わりの符号 | 意味 |
| --- | --- |
| 0 | 作った（か、もうあった） |
| 1 | 読めない定義がある。ファイルが書けない。登録の表が作れない（下） |
| 2 | 引数の誤り（設定のファイルが無い、ドメインの無い定義を名指しした、設定の誤りなど） |

雛形の文の形と、場合分けは [docs/specifications/scaffold-typescript.md](docs/specifications/scaffold-typescript.md) にあります。

#### 振る舞いの試験

バックエンドが TypeScript なら、`scaffold` は、ドメインのある全部のユースケースに、`<u>.behavior.spec.ts` を作ります（無いときだけ）。ユースケースを、基本コースの初めのシーンから、フロントとバックエンドをつないで 1 本で流し、通ったシーンの並び（`result.path`）を確かめる試験です。ユースケースとシーンの名前は、文字でじかに書かず、Robustive-ts の `keys` で書きます（名前を変えれば、型の検査で分かります）。作った直後は、赤です: 置き物 `todo(…)`（アクター、初めのシーンの値、定義から基本コースのゴールが決まらないときのゴール）が投げ、behavior のガワも投げます。アクターの置き物は、基本コースの初めのシーンを始められる人（`static authorizations` の鍵のうち、そのシーンが並びにあるもの。定義の順で初めの 1 人）の名前つきです（`todo("アクター（member）")`。下の例は、`member` が初めのシーンを始められる定義のとき）。名前は、鍵そのまま（`subjects.actors` の名前でなく）。始められる人がいなければ（読める `authorizations` が無い、どの並びにも無い）、`todo("アクター")` のままです。権限で断られる道筋は、断られる人を言います: 初めのシーンで断られるなら `todo("アクター（nobody）")`、あとのシーンで、初めのシーンを始められる人が断られるなら `todo("アクター（authenticatedUser。<シーン> では nobody として断られる）")`。断られる道筋は、定義だけから見分けます: 道筋の終わりのゴールが、`static authorizations` の並びにあるシーン（だれかを断るものが 2 つ以上）の全部から進めるゴールのとき（知っている種別は、設定の `subjects.actors` と、`static authorizations` の鍵）。道筋の数は、変わりません。値を埋め、実装すると、通ります。機能の試験（権限、上限、応答の形）は、別のファイルに書きます。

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

**定義の `@next` から、全部の道筋を書きます。** 作るとき、定義だけ（basics の並びと `@next`。behavior は読まない）から、下の「試験の無い道筋」と同じ数え方で道筋を数えます。基本コース（basics の全部を順に通り、ゴールに着く道筋）があれば、期待の並びの終わりは、そのゴールです（置き物にしません）。無ければ、ゴールが 1 つならそれ、ほかは置き物 `todo("基本コースのゴール")` です。ほかの道筋があれば、`describe("Basics")` のあとに、`describe("Alternatives")` を、下の「試験の無い道筋」と同じ形で書きます。`@next` が 1 つも無い定義では、上の形のまま（`Alternatives` は書きません）。たとえば、次の定義（basics 6 つ、ゴール 2 つ、`@next` 3 つ）では:

```ts
export const HelloScenes = {
  basics: {
    ユーザはHelloを送る: withValues<{ text: string }>(),
    /** @next Nobodyの場合_システムは返事をする */
    システムはActorを確認する: empty,
    AuthenticatedUserの場合_システムはトランザクションを開始する: empty,
    /** @next Nobodyの場合_システムは返事をする */
    システムはユーザ情報を取得する: empty,
    システムは挨拶を作る: empty,
    /** @next システムは返事をする */
    システムはトランザクションを終える: empty
  },
  alternatives: empty,
  goals: {
    システムは返事をする: empty,
    Nobodyの場合_システムは返事をする: empty
  }
} satisfies Scenes
```

期待の並びの終わりが `U.keys.goals.システムは返事をする` の `describe("Basics")` のあとに、こう書きます:

```ts
  // describe("Basics", …) は上と同じ形（期待の並びの終わりは U.keys.goals.システムは返事をする）

  describe("Alternatives", () => {
    describe(U.keys.basics.システムはActorを確認する, () => {
      describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {
        it(`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`, async () => {
          const result = await scenario.run(
            U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
            todo("アクター（member）")
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザはHelloを送る,
            U.keys.basics.システムはActorを確認する,
            U.keys.goals.Nobodyの場合_システムは返事をする
          ])
        })
      })
    })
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
  })
```

作った骨組みは、すぐあとに `scaffold` を流し直しても、試験の無い道筋として言いません（書いた並びを、自分で「ある」と見分けます）。

**支えは、プロダクトが持ちます。** フロントとバックエンドのつなぎ方は、プロダクトごとに違うので、支えのファイル（`code.tests.scenarioSupport`。既定は `src/implementation/test/support/scenario.ts`）は、プロダクトが書きます。道具が決めるのは、形だけです。支えのファイルが無ければ、試験は作り、数の行の前に `[required]` の行で言います。

```ts
/** ファイルごとに 1 度だけ起こす（describe の頭で呼ぶ。起こすのと閉じるのは、支えが beforeAll／afterAll で行う） */
export function useScenarioRunner(): {
  run(
    usecase: /* R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…) が返すもの */,
    actor: /* プロダクトのアクター */,
    options?: /* プロダクトが決める（前の準備など） */
  ): Promise<{
    /** シナリオ全体の、通ったシーンの並び（フロントとバックエンドを、1 本につないだもの）。要素は、シーンの名前（keys の値） */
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

支えの小さな見本（型だけ。`run` は、プロダクトのつなぎ方に書き換える）:

```ts
import type { Actor } from "@domain/actors"

type Path = { readonly path: readonly string[]; readonly frontend: readonly string[]; readonly backend: readonly (readonly string[])[] }

export function useScenarioRunner(): {
  run(usecase: unknown, actor: Actor, options?: { readonly before?: () => Promise<void> }): Promise<Path>
} {
  return {
    run: async () => {
      throw new Error("NotImplementedYet: ここで choreography をつなぐ")
    }
  }
}

export function todo(what: string): never {
  throw new Error(`NotImplementedYet: ${what}`)
}
```

**試験の無い道筋。** 試験のファイルがもうあれば、書き換えません。図と同じ読み（basics の並び、定義の `@next`、behavior の、次のシーンへの `return` の、足し合わせ。重なれば 1 つ）で、基本コースの初めのシーンから、ゴール（goals のシーン）に着くまでの道筋を数えます（同じシーンを 2 度通らない）。ゴールでないシーンで止まる枝（まだガワだけのシーン、読めなかった式の先）は、道筋にしません（書きかけの behavior で、途中までの試験を言わないため）。同じ要素が同じ並びの配列（終わりが `.keys.<コース>.<シーン>` の `keys` の取り出しか、シーンの名前の文字。`todo(…)` などほかの式の入った配列は数えない）がファイルにあれば、試験があると見ます。試験の無い道筋は、ファイルの `[exists]` の行の下に、足す `it` の文で言い、`[missing]` に数えます。基本コースは `describe("Basics")` の中の、`describe(<初めのシーン>)` の中の `it("should follow the basic course")` に足します。ほかの道筋は `describe("Alternatives")` の中の、2 段の `describe` の中に、`` it(`should reach ${<ゴール>}`) `` で足します。外の段は、外れる前のシーン（基本コースの上で、その道筋が外れる、すぐ前のシーン）の名前、中の段は、分岐のシーン（基本コースから初めて外れたシーン）の名前です（同じ外れる前のシーンの道筋は、1 つの外の `describe` に、その中で、同じ分岐のシーンの道筋は、1 つの中の `describe` にまとめる。外の `describe` は、シナリオの順（基本コースの上で、早く外れるものから）。中の `describe` と `it` は、道筋を数えた順）。同じ中の `describe` の中で `it` の名前が重なれば、2 つめから ` (2)`、` (3)` を付けます。名前の重なりは、試験の無い道筋だけでなく、読んだ道筋の全部で決めます。どの道筋も、基本コースの初めのシーンから流し、道筋の全体を確かめます（その分岐に落ちるように仕込むのは、実装者）。`describe` の中に並べるのは、試験の無い道筋の `it` だけです。その `describe` がもうファイルにあれば、中の `it` だけを足します。基本コースが骨組みのまま（終わりのゴールだけが置き物 `todo(…)` で、その前が道筋と同じ）なら、同じ名前の `it` を足すとは言わず、`the basics goal is still a placeholder (replace todo("基本コースのゴール") with the line below):` と、書き換える先の `U.keys.goals.<名前>` を言います。`@next` が無く、behavior がまだガワだけなら、何も言いません。

```text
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

バックエンドが Java なら、振る舞いの試験は作りません。細かい所は [docs/specifications/behavior-spec.md](docs/specifications/behavior-spec.md) にあります。

#### 登録の表

雛形のあとに、`scaffold` は、登録の表を作ります（人が、行を写しません）。載せるのは、ドメインのある**全部の**ユースケースです（Scenes のファイルを渡しても）。並びは、ドメインも、ユースケースも、名前の順です。置き場と名前は、決まりです（設定の欄はありません）。定義が 1 つも無いときも、`scaffold` は、`[INFO]: no use case definitions yet (<usecases>)` と言い、空の表を作って 0 で終わります（見本のユースケースを全部消したプロダクトが、コンパイルできるように。`visualize` と `update` も、同じ 1 行を言い、図を作らずに 0。`check` は、止めずに同じ 1 行を言い、空の表と比べる）。バックエンドが Java で、ユースケースが 0 のときは、指示の型を、指示の型のファイル（`code.definitions.directive`）が書き出す型から読みます。書き出す型が 1 つなら、空の `R` と、空の `BehaviorDelegates` も作り、1 つでなければ作らずに `[INFO]` で言います。`code.frontendChoreographies` と `code.backendChoreographies` の親が同じだと（バックエンドが TypeScript のとき）、2 つの表が同じファイルになるので、`scaffold` と `check` は、何も書かずに 2 です。

| 表 | ファイル | 扱い |
| --- | --- | --- |
| ユースケースの表（`requirements`） | 設定の `usecases` のフォルダの直下の `requirements.generated.ts` | 毎回、作り直す |
| サインインの対の表（`signIn`。[サインインする前とあと](#サインインする前とあとsignsinas)） | 設定の `usecases` のフォルダの直下の `signIn.generated.ts` | 毎回、作り直す（中身は、設定の `subjects.actors` から） |
| フロントの choreography の表（`createFrontendChoreographies`） | `code.frontendChoreographies` の親のフォルダの `choreographies.generated.ts` | 毎回、作り直す |
| バックエンドの choreography の表（`createBackendChoreographies`。バックエンドが TypeScript のときだけ） | `code.backendChoreographies` の親のフォルダの `choreographies.generated.ts` | 毎回、作り直す |
| 振る舞いの表（`BehaviorDelegates`。バックエンドが Java のときだけ） | 生成のフォルダ（[バックエンドが Java](#scaffoldバックエンドが-java)） | 毎回、作り直す |

- ユースケースの表は、定義のファイルごとに、書き出した、`Scenario` を継ぐクラス（1 つ）を読み込みます（無いか、2 つ以上なら、誤り。そのユースケースを載せず、終わりの符号は 1）。プロダクトの `index.ts` は、`import { requirements } from "./requirements.generated"` と読み込みます。
- choreography の表に載せるのは、choreography のファイルがあるユースケースです。書き出した作り手の関数（`export function` か、`export const` に入れた矢印の関数・関数の式）の、引数の数を読みます。0 なら、引数なしで呼び、1 なら、フロントは `context`、バックエンドは `deps.<ドメイン>.<ユースケース>` を渡します。関数が無いか、引数が 2 つ以上なら、そのユースケースを載せません（1）。あとから引数を消したり足したりしたら、`scaffold` を流し直します。
- 権限の表（`USECASE_AUTHORIZATION`）は、もう、書き換えないし、見ません。Robustive-ts 1.5.0 から、だれが始められるかの正は、Scenario のクラスの `static authorizations` です（[だれが始められるか](#だれが始められるかstatic-authorizations)）。バックエンドが Java のときも、この表は読みません（中立の形の読み手は、`static authorizations` を読みます）。設定に `code.definitions.authorization` が残っていれば、読まないことを 1 行で言います。
- 生成のファイルは、決まった 1 つの形です（字下げは空白 2 つ、ダブルクォート、セミコロン無し、末尾カンマ無し。長い行も折らない）。プロダクトは、`*.generated.ts` を、整形の検査から外します（`.prettierignore` など）。
- 標準出力は、TypeScript の節のあとに、`# Registry` の節です。`[gen]` 作った、`[rewrite]` 変わった、`[exists]` 変わらない。
- **`check`** は、生成の表を、**ファイルがあるときだけ**、作り直したものと比べます（`scaffold` を使わないプロダクトを、落としません）。違えば、`[ERROR]: <道>: the registry table is out of date (robustive scaffold regenerates it)` で 1 です。

細かい所は [docs/specifications/registration-tables.md](docs/specifications/registration-tables.md) にあります。

### scaffold（バックエンドが Java）

フロントが TypeScript、バックエンドが Java のプロダクトでは、設定の `code.backend` を `"java"` にします（そのときは `project` が要ります。引数の型を、型の検査器で辿るためです。`architecture: "client-server"` も要ります）。`robustive scaffold` は、次のように動きます。

1. TypeScript の側は、上のとおりに作ります。ただし、behavior、フロントの choreography、フロントの試験だけです（バックエンドの choreography と試験は作りません）。behavior の雛形の、Java で動くシーン（Java の骨組みにガワの出るシーン）と入口のガワは、「まだ書いていない」の印でなく、注釈 1 行と `throw new Error("RunsInBackend: …")` で出します（`check` は数えません。[分けた形](#プロジェクトを分けた形-フロントバックエンドcontract-を並べる)と同じ）。足りないガワの知らせも、同じ形です。もうある behavior は、書き換えません。
2. 定義を読み、**中立の形**（JSON。既定は `contract/scenes.json`）を書きます。プロダクトのリポジトリに持ってください（定義の変化が、PR の差分で読めます）。
3. 中立の形を、**ファイルから読み直して**、それだけから Java を作ります。**道具が持つ層**（シーンの型と `FACTORY` を持つ `<Usecase>Usecase`、始めてよいかを確かめる関数 `<Usecase>Authorizer`、`R`、指示、名前つきの型、アクターの種別 `ActorKind`、ユースケースの一覧、振る舞いをつなぐクラス `<Usecase>Delegate`、振る舞いの表 `BehaviorDelegates`）は、毎回、上書きし、生成のフォルダの要らないファイルは消します（生成のフォルダの外は、消しません）。**手で書く層**（`<Usecase>Behavior` と `<Usecase>BehaviorTest`）は、無いときだけ作ります。

- **シーンが動く側は、名前で決めます。** 主語を、主語の一覧（[シーンの名前の書き方](#シーンの名前の書き方)）で引きます。バックエンドの主語（`バックエンドは…`、`backend…`）はバックエンド（Java）、フロントエンドの主語と、画面から操作するアクター（`ユーザは…`、`user…`）はフロントです。ほかのアクター（`サービスは…` など）のシーンは、入口があればバックエンド（タイマーなどから始まり、そのシーン自身が入口になる形）、無ければフロントです。`システムは…`（`system…`）のシーンと、一覧に無い主語は、goals を含めて、どのコースでも誤りです。注記 `@frontend` は読みません。
- バックエンドのシーンが 1 つでもあるユースケースが、言語をまたぐユースケースです。無ければ、フロントの中だけです（Java には何も作らず、`R` にも載せません。載るのは、ユースケースの一覧と、中立の形だけです）。入口は、バックエンドのシーンか、`ユーザ`／`user` のほかのアクターのシーンにだけ書けます（フロントエンドのシーンと、`ユーザは…` のシーンの入口は、誤りです）。
- **入口がまだ無い**、言語をまたぐユースケースは、誤りにしません。`# Usecase API Contract` の木の、`[INFO]: Endpoint Not Defined: …` の 2 行で言い、バックエンドのシーンのメソッドと骨組みは作ります（入口の値の読み手、入口のメソッド、権限で断られたときの行き先は、まだ作りません）。雛形を流した直後の、ふつうの状態です。入口を書いてから、もう一度 `scaffold` を流します。
- 骨組みのシーンのメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.<コース>.<シーン>")` を、入口のメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>")` を投げます（実行の仕組みの `Usecase.pathOf`／`entryPathOf` が作る文字と同じ）。Java の実行の仕組み（robustive-java。エンジン、`NotImplementedYet`、JSON の印）は、別のリポジトリが配ります。そのパッケージの名前は `code.java.runtimePackage` です（既定は `io.github.robustive`）。
- 骨組みは、印の行の前に、そのメソッドから進む先を、TypeScript のガワと同じ決まりで、注釈で書いておきます: `//   return just(new <Usecase>.<コース>.<シーン>(…));`（シーンの record に部品が無ければ、引数なし）。フロントのシーン（Java では動かないシーン。ゴールなど）へ進むときも、同じ形です（`examples/app-java` の手書きの振る舞いと同じ書き方）。入口のメソッドは、入口のシーンそのものへ進むので、1 行です。その前に、入口の責務の注釈を 1 行書きます: `// 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）`。注釈は、定義だけから作ります。中立の形（`scenes.json`）は変わりません。

  ```java
    public final Scenes scenes =
        new Scenes() {
          @Override
          public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
            // 次のシーン（条件を書いて、どれかへ進む）:
            //   return just(new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(…));
            //   return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));
            throw new NotImplementedYet("lending.borrowBook.basics.バックエンドは貸し出しを記録する");
          }
        };
  ```

  骨組みは、`unauthorized` の欄の前に、権限で断られたときの行き先の書き方も、注釈で書いておきます（入口のあるシーンのうち、`static authorizations` の並びにあり、定義にゴールへの線があるものごと。候補は、そのゴール）。注釈は、`rules/java.md` の決まり 11 の形です（断られたのが、サインインしていない人（設定の `subjects.actors` で `signsInAs` を持つ種別。`ActorKind` の `unauthenticated()` が true）のときだけゴールを返し、ほかは `null`）。`ActorKind` は注釈の中でだけ使うので、外すときに、注釈にある `import` を足します。サインインしていない人の種別があれば、注釈を書くのは、入口のあるシーンのうち、その種別のどれかが始められない（`static authorizations` の、その種別の並びに無い）ものが 1 つでもあるユースケースだけです。その種別の全部が、どの入口も始められるユースケース（サインインなど）は、`new Unauthorized() {}` だけです（断られることが無いので）。サインインしていない人の種別が無いときは、候補を返すだけの形に、決まり 11 の 1 行を添えます。前の版の道具が書いた骨組みの注釈（`actor.kind() == ActorKind.nobody`）は、書き換えません。

  ```java
    // 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:
    //   // import example.library.domain.actors.ActorKind; を足す
    //   @Override
    //   public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() {
    //     if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
    //       return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));
    //     }
    //     return null;
    //   }
    public final Unauthorized unauthorized = new Unauthorized() {};
  ```
- 作る Java は、実行の仕組み（robustive-java の組み直しの版）の形に合わせます。言語をまたぐユースケースごとに、入れ物の interface `<Usecase>Usecase` を作り、その中に、シーンの sealed interface `<Usecase>`、コースの interface（`<Usecase>.Basics`／`Alternatives`／`Goals`。シーンごとの record）、シーンごとの、流せる `Usecase` を作る static な口、定数 `FACTORY`（名前と、始めてよいかを確かめる関数）を置きます。`R` は名前の入れ物です（インスタンスを作りません）。ドメインごとの interface が入れ物を継ぐので、`R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)` で、流せるユースケースを作れます（`new` を付けると、シーンの値）。外から来た名前で引くのは `R.FACTORIES`（実行の仕組みの `UsecaseFactoryMap`）です: `R.FACTORIES.usecaseFrom(domain, usecase, course, sceneName, raw)`。
- **だれが始められるか**は、Scenario のクラスの `static authorizations` から作ります。`ActorKind`（enum）は、全部の鍵を、定義の順に、初めて出た順で並べたものです。`<Usecase>Authorizer.canAuthorize(actor, course, sceneName)` は、`actor.kind()`（`ActorKind` でなければ断る）の並びに、そのコースとシーンがあるかを答えます。`FACTORY` が、これを持ちます。`static authorizations` の無い Scenario のクラスと、読めない形のクラスは、クラスの名前で全部言って、1 で終わります（何も書きません）。設定の `code.definitions.authorization`（前の権限の表）は、もう読みません（書いてあれば、1 行で言います）。
- 振る舞いをつなぐクラス `<Usecase>Delegate`（道具が作る）は、実行の仕組みの `ScenarioDelegate` を実装します。手で書くクラスが埋める 3 つの欄の型（どれも、コースで分けない interface。basics と alternatives のバックエンドのシーンの `Scenes`。メソッドの引数は、シーンの項目で、項目の無いシーンは引数なし。入口のシーンの `Endpoints`／`Unauthorized`）と、入口の値の読み手（`Endpoints` の中）、`just`／`withDirective`／`withStatus` を持ちます。`next`、`validateEntry`、`unauthorized` を、手書きの欄へ、名前で振り分けます。`authorize` と `complete` は、実行の仕組みの既定のままです。手書きのクラスの作り方（`Function<Actor, <Usecase>Behavior>`）を受け、アクターが同じあいだ、1 つを使い回します（違うアクターのインスタンスが来たら、作り直す）。
- 手で書く `<Usecase>Behavior` は、何も継ぎません。コンストラクタは `(Deps deps, Actor actor)` で、`public final` の欄 `endpoints`、`unauthorized`（入口のあるユースケースだけ）、`scenes`（バックエンドのシーンのあるユースケースだけ）は、その場で書くクラス（`new Scenes() {…}` など。シーンの名前はシナリオ全体で 1 つなので、basics と alternatives のシーンのメソッドを、`scenes` に並べます）なので、`deps`、`actor`、助けのメソッドを、じかに使えます。欄の初期化は、コンストラクタの本体より先に走るので、`deps` と `actor` は、メソッドの中で読みます。入口のメソッド（`endpoints` の欄）は、来た値の形を確かめて、同じ名前のシーンを作るだけです（`deps` も `actor` も使いません。名義を取る、データを引く、権限を確かめるのは、そのシーンの本体です。`rules/java.md` の決まり 9）。権限で断られたときの行き先のメソッドは、ゴールを返します（書かなければ null。行き先なし）。ゴールを返すのは、断られたのが、サインインしていない人（`ActorKind` の `unauthenticated()` が true の種別）のときだけで（たとえば、サインインを求めるゴール）、ほかの種別のアクターには null を返します（実行は、権限なしの失敗で終わります。HTTP なら 403。図には載せません。`rules/java.md` の決まり 11）。
- 道具は、`BehaviorDelegates`（`<basePackage>.implementation.behaviors`）も作ります。`BehaviorDelegates.of(new BehaviorDelegates.Deps(…))` が、ユースケースごとの `<Usecase>Behavior.Deps` から、実行の仕組みの `DelegateMap` を組み立てます。そのため、手で書く振る舞いは、入れ子の型 `Deps` と、`(Deps, アクター)` を受ける public のコンストラクタを持ちます（骨組みの形のまま）。使い方は `delegateMap.requireAll(R.FACTORIES)`、`usecase.set(delegateMap.get(usecase)).interactedBy(actor)` です。`DelegateMap.builder()` で、手で組み立ててもかまいません。
- 設定の `code.java.actorType`（プロダクトのアクターの型の、パッケージつきの名前。既定は、無し）を書くと、手書きのクラスが受けるアクターが、その型になります。振る舞いをつなぐクラスが、実行の仕組みの `Actor` を、その型に狭めてから、手書きのクラスを作ります（違う型のアクターなら `IllegalStateException`）。試験の骨組みは、初めの入口のメソッドを、アクターを null にして直に呼びます。名前がパッケージつきの型の名前の形でなければ、設定の誤り（2）です。書き足しても、もうある骨組みは書き換えないので、型は手で直します（コンパイルの誤りで分かります）。
- **証拠の型**（`Evidence<…>`。権限を確かめた証拠の値）は、道具が持つ層の sealed な interface と、手書きのクラスの実装になります（手書きのクラスの骨組みは、無いときだけ作ります。[証拠の型](#証拠の型evidence)）。
- Java に直せない型（`Date`、タプル、`unknown`、`T | undefined` など）と、Java の名前にならない名前は、全部を集めて、ファイルと行を言い、1 で終わります（Java は書きません）。
- 定義に無いユースケースの骨組み（余り）と、生成物と同じ道の手書きのファイルは、言って 1 で終わります（消しません）。
- Scenes のファイルを名指ししても、Java の側は、全部のユースケースで作ります（中立の形は 1 つなので）。その旨を 1 行で言います。
- 標準出力は、見出しで分けます。`# frontend: TypeScript`（TypeScript の側。上と同じ形）、`# Usecase API Contract`（名指ししたときは `[INFO]: Java is generated for every use case …` の行。中立の形の行は `[gen]` 初めて作った、`[rewrite]` 書き直した、`[exists]` 変わっていない。そのあとに、入口がまだ無いユースケースだけの木と、2 行の知らせ）、`# backend: Java`（ユースケースに属さないファイルの `(shared)`、ドメインとユースケースの木、消したファイルの `(deleted)`、数の行）です。Java の側も、変わらなかったファイル（生成物と、もうあった骨組み）を、`[exists]` で全部出します。ラベルは `[gen]` 書いた、`[exists]` 変わらなかった、`[delete]` 消した、`[scaffold]` 骨組みを作った、で、数の行 `[gen] <数>, [exists] <数>, [delete] <数>, [scaffold] <数>` は、出した行の数と合います（中立の形は数えません）。もうある、証拠の型の手書きのクラスに、足りない実装があれば、そのファイルの行の下に `[missing]` で、足す形を出し、数の行の終わりに `, [missing] <数>` を足します。色（`[rewrite]` と `[delete]` は黄色、`[scaffold]` はシアン。数の行のラベルにも）とリンクの決まりは、TypeScript の側と同じです。

```text
# frontend: TypeScript

…（TypeScript の側。上と同じ形）

# Usecase API Contract

[gen]: contract/scenes.json

lending
  └─ returnBook
        [INFO]: Endpoint Not Defined: write the endpoint definitions (ReturnBookEndpoints) in the behavior, and WithEndpoints in the return type of create…Behavior, then run `robustive scaffold` again.
                Until then, the classes that check the argument types at the entry points and the entry point methods are not generated.

# backend: Java

(shared)
      [gen]: java/domain/src/generated/java/…/R.java
      [exists]: java/domain/src/generated/java/…/UsecaseCatalog.java

lending
  ├─ borrowBook
  │     [exists]: java/domain/src/generated/java/…/BorrowBookUsecase.java
  │     [exists]: java/domain/src/generated/java/…/BorrowBookAuthorizer.java
  │     [exists]: java/implementation/src/generated/java/…/BorrowBookDelegate.java
  │     [exists]: java/implementation/src/main/java/…/BorrowBookBehavior.java
  └─ returnBook
        [gen]: java/implementation/src/generated/java/…/ReturnBookDelegate.java
        [scaffold]: java/implementation/src/main/java/…/ReturnBookBehavior.java

(deleted)
      [delete]: java/domain/src/generated/java/…/Old.java

[gen] 2, [exists] 5, [delete] 1, [scaffold] 1

[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.
        Do not reformat files under the generated folders or contract/scenes.json: `robustive check` compares them byte for byte.
```

```ts
architecture: "client-server", // バックエンドが Java なら、書く
code: {
  backend: "java",
  definitions: {
    requirements: "src/domain/usecases/requirements.generated.ts", // ユースケースの一覧（requirements）。既定は、道具が作る表（usecases のフォルダの直下）
    directive: "src/domain/usecases/directive.ts" // 指示の型
  },
  java: {
    contract: "contract/scenes.json",
    basePackage: "prototype", // プロダクトのパッケージの根
    runtimePackage: "io.github.robustive", // 実行の仕組みのパッケージ
    domainGenerated: "java/domain/src/generated/java",
    domainMain: "java/domain/src/main/java", // 証拠の型（Evidence<…>）の、手書きのクラス
    implementationGenerated: "java/implementation/src/generated/java",
    implementationMain: "java/implementation/src/main/java",
    implementationTest: "java/implementation/src/test/java",
    actorType: "prototype.domain.actors.Actor" // プロダクトのアクターの型（既定は、無し。書けば、振る舞いをつなぐクラスが、この型に狭めて渡す）
  }
}
```

どの欄も省けます（上の値が既定です。`actorType` だけは、既定が無く、省けば、実行の仕組みの `Actor` のまま渡します）。知らない欄、型の違う値は、引数の誤り（2）です。

バックエンドが Java のとき、中立の形は、`scaffold` が書いたばかりのユースケースの表から読みます（`code.definitions.requirements` を書けば、そのファイル）。書かずに、表が無ければ、`check` は `[ERROR]: <道>: no use case table (robustive scaffold creates it)` で 1 です。**`check`** は、中立の形と、道具が持つ層も、今の定義から作り直して、ファイルと比べます。違えば（何が違うかを言います）、また、無い骨組み、余りの骨組み、同じ道の手書きのファイルがあれば、`--strict` でなくても 1 です。手で書く Java のフォルダの `throw new NotImplementedYet("…")` も数え、TypeScript の印と同じ一覧に入れます。入口のメソッドの印は、`[pending]: entry of <コース>/<シーン> (<ファイル>)` と言います。落とすのは `--strict` だけです。

バックエンドが Java のとき、**`visualize`、`update`、`check` は、Java の振る舞いも読みます**（`code.java.implementationMain` の下）。読んだ線を、TypeScript から読んだ線に足し合わせます（[Java の振る舞い](#java-の振る舞い-バックエンドのシーンのつながり)）。

小さな見本は [examples/app-java](examples/app-java/) にあります（中立の形、Java、図は、試験が、作り直した結果と 1 バイトずつ比べます。手で書く振る舞いのうち 2 つと、その試験を書き入れ（robustive-java と合わせて、Java のコンパイルが通り、試験は、実行の仕組み（`R.FACTORIES.usecaseFrom` と `DelegateMap`）を通して流します）、`ReturnBookBehavior` は骨組みのまま残しています）。細かい所は [docs/specifications/scaffold-java.md](docs/specifications/scaffold-java.md) にあります。

### 証拠の型（`Evidence<…>`）

権限を確かめた証拠の値（「この会員を確かめた」「このアカウントに書ける」）を、確かめた所だけが作れる型にできます。道具が出す型 `Evidence<名前, 項目>` で、名前つきの型に書きます。

```ts
import type { Evidence } from "@robustive/robustive-harness-ts"

export type AccountReadAccess = Evidence<"AccountRead", { readonly accountId: AccountId }>
export type AccountWriteAccess = AccountReadAccess & Evidence<"AccountWrite"> // 書ける証拠は、読める証拠でもある
```

- 型だけです（実行時には、何も残りません）。ふつうの物の文字からは作れません（作る関数が `as` で作ります）。印は `&` で重なり、`AccountWriteAccess` は `AccountReadAccess` を求める所に渡せます（逆は、渡せません）。
- **バックエンドが Java なら**、`scaffold` が、証拠の型ごとに、道具が持つ層の `sealed interface`（`<basePackage>.domain.models`。毎回、作り直す。項目ごとのメソッド、`extends` はじかの親、`permits` はじかの子と `<手書きのクラス>.<型>Value`）と、TypeScript のファイルの名前の、手書きのクラスの骨組み（`accountEvidence.ts` → `AccountEvidence`。`code.java.domainMain` の下。無いときだけ作る）を作ります。骨組みは、private のコンストラクタ、`static final class <型>Value implements <型>`（コンストラクタは private）、作る関数のガワ `public static <型> <型の頭を小文字に>Of()`（`NotImplementedYet` を投げる）です。`<型>Value` は、`equals`、`hashCode`、`toString` も持ちます（record と同じ: 同じクラスで、項目がすべて `Objects.equals` なら等しい。`toString` は `<型>[<項目>=<値>, …]`。項目の無い証拠は、同じクラスなら等しい）。項目を足したときは、この 3 つも、手で直します。作る関数の引数と中身は、プロダクトが書きます。証拠を作れるのは、このファイルの中だけです。決まりは [rules/java.md](rules/java.md) の決まり 12 と、[rules/typescript.md](rules/typescript.md) の決まり 14 にあります。
- 項目を足すと、interface が変わり、古い手書きのクラスは、Java のコンパイルが止めます。証拠の型を足すと、`scaffold` が、足りない `<型>Value` を、足す形（`equals`、`hashCode`、`toString` を含む。要れば `import java.util.Objects;` の 1 行を添える）と一緒に言います（`[missing]`）。手書きのクラスのファイルが無ければ、`check` が落とします。
- **TypeScript に書く証拠は、Scenes が運ぶもの（バックエンドのシーンの値と指示）だけ**です。シーンに出ない証拠（リポジトリの関数が受けるだけのもの）は、バックエンドが Java なら、Java に interface ごと手で書きます（`code.java.domainMain` の下の `<basePackage>/domain/models` のファイル。ファイルの頭か、クラスのじかの中）。道具の作る証拠を含むなら、`extends` に書けば（`public sealed interface MemberWriteAccess extends MemberReadAccess permits MemberWriteAccessValue {}`）、`scaffold` が、生成物の `permits` に足します（クラスの中のものは `<外のクラス>.<名前>`。名前の順で、`<型>Value` の前）。足したあと `scaffold` を流していなければ、`check` が落とします。バックエンドも TypeScript なら、全部 `Evidence<…>` で書きます。
- **置けない所**: 入口の値（`<Usecase>Endpoints`）、入口のあるシーンの値（入口は、来た値の形のチェックだけなので、証拠を作れない）、フロントエンドのシーンと goals の値（フロントエンドへ渡る）。置くと、`evidence types cannot be placed where values cross the language boundary` と、シーンと項目を言って止まります。置けるのは、入口の無いバックエンドのシーンの値と、指示です。
- 道具が証拠と見るのは、`Evidence<…>` で書いた型だけです。自前の `unique symbol` の印は、`scaffold` が止まります（[困ったとき](#自前の-unique-symbol-の印でscaffold-が止まる)）。

### show、move、label、name、split、merge: 図を見る・直す

図のファイルだけを読みます（定義とコードは要りません）。エージェントが、シェルから、図の悪い所を知り、直すためのものです。直すコマンドは、[エディタ](editor/README.md)と同じ関数を通すので、エディタで同じ操作をした結果と 1 バイトも違いません。直した図に `update` を流しても、位置は引き継がれます。

```bash
robustive show <図のファイル…> [--json] [--max-width <数>]   # 大きさ、記号、線、警告と直し方の手がかり
robustive move <図> <記号の id> <列>,<行>                   # 記号を升（左上。0 から）へ
robustive label <図> <線の id> <t>                         # 線の文字を線に沿って（0.2 から 0.8、0.05 刻み）
robustive name <図> <記号の id> below|above|left|right     # 名前の側
robustive split <図> <記号の id>                           # アクター、終わりのシーンを分ける
robustive merge <図> <記号の id>                           # 分けたものを、同じ名前の全部、1 つめへまとめる
```

- 直すコマンドは、図のファイルを書き換え、`[rewrite]: <図>` と、警告の数の前と後（`[INFO]: warnings: 4 → 0 (4 fewer)`）を出します。
- 置けないとき（ほかのものと重なる、図の左か上の外、id が無い、分けられない記号）は、書き換えずに、`[ERROR]:` で理由（終わりに `(file not changed)`）を出して、終わりの符号 1。使い方の誤りは 2。
- `merge` の残る 1 つめは、今の升のままです。ほかの所に置くなら、そのあと `move` します。
- `label` の線の id は、`show` の線の id（`label:` を付けても同じ）です。
- `--max-width` は、`show` の横幅の警告と、直したあとの置き直しに使います（既定は 1200）。

`show` の文は、そのままシェルに貼れるように、id を単引用符で囲んで出します。id には `->`（`>` はシェルでは書き出し）、日本語、`#`、空白が入ることがあるので、コマンドに渡すときも単引用符で囲みます（id に `'` があれば `'\''` にします）。

```console
$ robustive show diagrams/schedule.robustive.svg
diagram: diagrams/schedule.robustive.svg
  use case: schedule (start: alternatives/ユーザは定期の回を元に戻す)
  size: 13 columns × 18 rows (a cell is 64×60 px; cells count from 0, and a symbol takes 2×2 cells from its top-left cell)
  symbols (13): id, kind, cell (column,row), name side, name
    'actor:ユーザ'  actor  0,0  below  "ユーザ"
    'boundary:TaskSchedules'  boundary  1,16  below  "定期タスク"
    …
  edges (12): id, label position t, label
    'actor:ユーザ->boundary:TaskSchedules'  t=0.25  "ユーザは定期の回を元に戻す"
    …
  warnings (4):
    - symbols far from what they connect to (2): … — hint: robustive move 'diagrams/schedule.robustive.svg' 'boundary:TaskSchedules' 3,0 (free cells near what they connect to); to lay everything out again, update --relayout
    …
$ robustive move diagrams/schedule.robustive.svg 'boundary:TaskSchedules' 3,0
[rewrite]: diagrams/schedule.robustive.svg
[INFO]: warnings: 4 → 0 (4 fewer)
$ robustive label diagrams/schedule.robustive.svg 'actor:ユーザ->boundary:TaskSchedules' 0.4
```

`--json` は、図ごとの配列です。

```json
[
  {
    "file": "diagrams/schedule.robustive.svg",
    "usecase": "schedule",
    "start": "alternatives/ユーザは定期の回を元に戻す",
    "size": [13, 18],
    "cell": [64, 60],
    "nodes": [{ "id": "actor:ユーザ", "kind": "actor", "label": "ユーザ", "at": [0, 0], "name": "below" }],
    "edges": [
      {
        "id": "actor:ユーザ->boundary:TaskSchedules",
        "from": "actor:ユーザ",
        "to": "boundary:TaskSchedules",
        "labels": ["ユーザは定期の回を元に戻す"],
        "basics": false,
        "label": { "id": "label:actor:ユーザ->boundary:TaskSchedules", "t": 0.25 }
      }
    ],
    "warnings": [
      {
        "kind": "far",
        "count": 2,
        "items": ["actor:ユーザ", "boundary:TaskSchedules"],
        "text": "symbols far from what they connect to (2): …",
        "hint": "hint: robustive move 'diagrams/schedule.robustive.svg' 'boundary:TaskSchedules' 3,0 (…)",
        "moves": [{ "id": "boundary:TaskSchedules", "at": [3, 0] }]
      }
    ]
  }
]
```

記号の `error`（赤）は、赤の記号だけが持ちます。エンティティへの線は `"entity": true` を持ち、動かせません。警告の `kind` は、`covered-end`（線の文字が矢印を隠す）、`crossing`（線の交わり）、`name-crossing`（線が名前を通る）、`over-width`（横幅）、`far`（遠い記号。`moves` は、この順に動かす先の案）、`empty-rows`（記号の無い行）です。

### CI で使う

図と目次をリポジトリに持ち（基準）、CI で `check` を流すと、悪くなったもの（`regressed`）だけで落ち、埋まったもの（`resolved`）と、流れの外れ（`deviated`）は、通してログに残ります。ログは、そのまま PR に貼れる文です。

```bash
robustive check                 # 設定のファイルがあるとき
robustive check <Scenes のファイル…> --source <フォルダ> --project <tsconfig> --out <図のフォルダ>
```

- CI は端末でないので、色を付けません（`check` は、端末でも訊きません）。
- 図を作り直さずに出された PR を止めるには、`check --strict` を流します（`unchanged` でないものか、目次の違いがあれば落ちます）。手元では、`--strict` なしで流します（落とすのは `regressed` だけです）。
- `deviated` が出たら、`update` で作り直した図をコミットして PR に入れ、`update` が標準出力に言う違いのログを、PR の説明に貼れます（作り直したあとの `check` は `unchanged` になるので、ログは `update` の出力から取ります）。
- 図を作り直して、違いを基準に入れるときは、`update` を流して、図と目次をコミットします（PR の差分で、人がレビューします）。分かっていて残す赤や、読めなかった式も、基準に入っていれば落ちません（増えた分だけで落ちます）。`regressed` のシナリオは、`update` が書き換えないので、実装を直すか、分かっていて通すなら `update --accept-regressed` を流します。

## 0.1.0 から上げるとき

もうある behavior、choreography、試験を、`scaffold` は書き換えません。今あるユースケースは、そのまま動きます。変わるのは、これから道具が作るものと、見るものです。

- **`robustive rules sync` を 1 度流す。** ドメインの規約（`robustive-definitions.md`）とスキル（`.claude/skills/robustive/`）も写すようになり、`CLAUDE.md` に印があれば、robustive の節も書きます。流すまでは、設定に `rules` があると、`check` が 1 で終わります（写しが無いため）。ドメインの規約の範囲は、設定の `rules.paths.definitions` に書きます（たとえば `["src/domain/**/*.ts", "src/dependencies/**/*.ts"]`）。
- **雛形の読み込みは、相対の道が既定。** 別名（`@domain/*` など）で読み込むプロダクトは、設定に `code: { imports: "alias" }` を足すと、前の形のままです。
- **雛形は、`init` の置く土台の形を前提にする。** 新しい雛形には、入口のガワと、バックエンドへ渡す口が出ます。形は、次のとおりです。
  - 入口の関数は `(raw, actor)` を受け、`WithEndpoints` は 4 つめの型引数 `typeof XxxScenario.authorizations` を取る。
  - `handOverToBackend` は `(entry, scenario)` を受け、フロントの choreography が `createHandOverToBackend(context.backend)` で作る。
  - 形の悪い値は、`InvalidEntryValues` を投げて断る（ゴールで返す形も書ける）。

  土台の形が違うプロダクト（たとえば、`handOverToBackend` がアクターも受ける）は、新しい雛形で、型の検査が、直す行を教えます。または、土台を、`init` の置く形に寄せます。
- **`visualize`、`update`、`scaffold` は、定義がまだ無くても止まらない。** `[INFO]: no use case definitions yet` を言って、0 で終わります。
- **プロダクトの規約。** 道具の規約が、どのプロダクトにも当てはまること（名義と権限、外から来た値、証拠、PR での図の運び）を持つようになりました。プロダクトの規約には、そのプロダクトだけの事情を残します。

## 図の読み方

| 記号 | 何か |
| --- | --- |
| アクター（人の形） | 操作する人。`ユーザは` のシーンの主語。名前は、注記 `@actor` が無ければ「ユーザ」。画面の外の入口のアクター（`--entry` の `<アクター>`）と、`サービスは` のシーンの主語と、設定のファイルでアクターとして足した主語（[シーンの名前の書き方](#シーンの名前の書き方)）と、一覧に無い主語（「PMOは…」の PMO）も、アクターです。中身を読めた `static authorizations` のある定義では、アクターは、そのシーンを始められる種別の組です（`nobody / 会員 / 司書`。[だれが始められるか](#だれが始められるかstatic-authorizations)） |
| バウンダリ（縦の線の付いた円） | 画面。アクターの操作を受ける画面と、goals の結果を見せる画面。画面の外の入口（`MCP`、`Timer` など）も、バウンダリです |
| コントロール（矢印の付いた円） | 主語が、フロントエンド、バックエンド、システムのシーン（`システムは`、`フロントエンドは`、`バックエンドは`、`backendStartsSession`。[シーンの名前の書き方](#シーンの名前の書き方)）と、goals のシーン |
| エンティティ（下に線の付いた円） | `@entity` の印が付いた型。それを使うコントロールと、線でつなぎます |

- **図は、ふつう、左から右へ流れます**（基本コースを横に並べます）。基本コースが短く、代替コースが何段も続く図は、上から下へ流れることがあります。
- **緑の線は基本コース**（`basics` の並び）です。ほかの線は黒です。基本コースの最後から、条件の無い goals へ入る線も緑です。
- `ユーザは` のシーンへは、basics の並びの順では線を引きません。ユーザの操作は、いつもアクターから始まります。
- **赤は、シナリオの誤り**（どこからもつながらないシーン）です。
  - **「呼び出し箇所なし」の赤いバウンダリ**は、画面から呼ばれていない操作です。`--source` でコードを読んだのに、その `ユーザは` のシーンを始める呼び出しが無く、`@boundary` もありません。誤りなのは、呼び出す画面が無いことです。`--source` が無いときは、誤りにしません。
  - **赤い記号と名前**は、入る線の無い代替コースか goals のシーンです（コードにも `@next` にも、来る元がありません）。
- **線の文字**: アクターからバウンダリへの線には、操作の文（`ユーザは…` のシーンの名前）が付きます。シーンの名前が `◯◯の場合_…` なら、そのシーンへ入る線に、条件の文字（`◯◯の場合`）が付きます。条件の文字のある線は、分岐です。
- goals のコントロールの先には、結果を見せる画面を置きます。画面を移らない goals の先は「（元の画面）」です。
- 線が交わる所では、片方の線（基本コースでない方）が小さな半円で飛び越えます。同じ 2 つの記号を行きと帰りで結ぶ 2 本の線は、少しずらして平行に引きます。
- 名前は、ふつうは記号の下に置きます。線が名前の上を通るときは、記号の上か、横（右か左）に置くことがあります。

### 置き方

- 基本コースに、アクターの操作（`ユーザは…`）が 2 つ以上あるときは、**操作ごとに行を分けます**（見本: [examples/diagrams/registerMember.robustive.svg](examples/diagrams/registerMember.robustive.svg)）。同じアクターが 2 つ以上の行の操作をするときは、原則、アクターは 1 つのままです（見本: [examples/diagrams/reserveSeat.robustive.svg](examples/diagrams/reserveSeat.robustive.svg)）。込むときだけ、行ごとにアクターを出し（id は `actor:<名前>#<n>`）、同じ名前のアクターが 2 つ出ます。同じ人です。
- 2 つ以上のシーンから入る**終わりのシーン**（goals と、次のシーンへ進まない代替コースのシーン）は、**入る元ごとに、記号を 1 つずつ**置きます（長い線が図を横切らないように）。同じ名前のコントロールが 2 つ以上出ますが、同じシーンです。見本: [examples/diagrams/placeOrder.robustive.svg](examples/diagrams/placeOrder.robustive.svg) の「システムはエラーを通知する」
- どちらの形（まとめた形、分けた形）かは、図のファイルが持ち、作り直しでも保ちます。エディタや `split`／`merge` で切り替えられます。`check` は、どの形でも、合っているとします。
- 線の交わりや、線が名前の上を通る所があるときは、層に分ける置き方も試します。

置き方の細かい所は [docs/specifications/layout.md](docs/specifications/layout.md) にあります。

### 図が分かれる決まり

条件の文字の無い線が、1 つのバウンダリから 2 本以上出るとき（1 つの画面から 2 つ以上の操作が始まるとき）、その先がどの線へ進むのかが読めなくなります。そのユースケースは、**始まりの操作ごとに 1 枚**に分けます。

- ファイルの名前は `<ユースケース>.<始まりのシーンの名前>.robustive.svg` です。見本: [examples/app/diagrams/](examples/app/diagrams/) の `placeOrder.*.robustive.svg`
- 同じ操作を 2 つ以上の画面が始めるときは、1 つのバウンダリにまとめます（名前は `カート / 品物` のように ` / ` で並べます）。
- どの始まりからも着けないシーンは、`<ユースケース>.つながりの無いシーン.robustive.svg` にまとめて出し、警告します。
- コントロールから条件の無い線が 2 本以上出るときは、分けずに警告します。

細かい決まりは [docs/specifications/split-diagrams.md](docs/specifications/split-diagrams.md) にあります。

## シーンの名前の書き方

シーンの名前の主語（だれがするか）を、**主語の一覧**で引いて、図の記号を決めます。

| 種類 | 既定の主語 | 設定の欄 | 図 |
| --- | --- | --- | --- |
| アクター | `ユーザ`、`user`、`サービス`、`service` | `subjects.actors` | アクターの操作。`ユーザ`、`user` は、画面から操作します。ほかの主語（`サービス` と、足した主語）は、入口のデータにあれば、アクター → 入口 → シーン。無ければ、アクターから、そのシーンのコントロールへ、直に線を引きます |
| フロントエンド | `フロントエンド`、`frontend` | `subjects.frontend` | コントロール |
| バックエンド | `バックエンド`、`backend` | `subjects.backend` | コントロール |
| システム | `システム`、`system` | `subjects.system` | コントロール |

- **シーンの名前は、シナリオ（1 つの Scenes の定義）全体で、1 つだけです**（basics、alternatives、goals を通して）。同じ名前のシーンは、同じ処理です。処理が違えば、名前を書き分けます（「バックエンドはデータを保存する」を共通にせず、「バックエンドは売上データを保存する」「バックエンドは仕入れデータを保存する」）。代替コースのシーンが、基本コースへ合流するのは、`@next` で書きます（同じ名前のシーンを、もう 1 つ置きません）。同じ名前を 2 つのコースに置くと、定義の誤りです: `visualize`、`update`、`check`、`scaffold` のどれも、標準エラーに `[WARN]: <ファイル>: <定義>: <あとのコース>/<シーン>: a scene with the same name is also in <先のコース> (…)` と言い、`check` は、`--strict` でなくても 1 で終わります。図は、今までどおり、先のコースのシーンで描きます。バックエンドが Java なら、`scaffold` も止まります（Java は書きません）。
- 日本語の名前は、`<主語>は` で始めます。条件は、`〜場合_` の前です。
- 英語の名前は、ASCII の英数字と `_` だけで、キャメルケースで書きます。頭の語が主語（大文字と小文字は区別しない）、初めの `_` の前が条件です（`userClicksSignInButton`、`credentialsAreValid_backendStartsSession`）。図には、語に分けて出します（`User clicks sign in button`、`Credentials are valid`）。全部が大文字の語（`ID`、`MCP`）は、そのままです。アクターの名前は、主語の頭を大文字にしたもの（`User`）か、`@actor` です。
- シナリオのシーンの名前が全部英語なら、道具が図に書く文字も英語です（「呼び出し箇所なし」は `No call site`、「（元の画面）」は `(same screen)`）。記号の id は変わりません。目次は、日本語のままです。
- 一覧に無い主語は、警告します。図は、今までどおりです（入口のデータにあればアクター、無ければ主語をアクターとして、コントロールへ直に線）。プロダクトのアクター（エージェントなど）は、設定のファイルの `subjects` に足してください。定期のジョブなどの `サービス` は、既定の一覧にあります。
- `subjects.actors` は、`static authorizations` の鍵 → 名前の表（`actors: { member: "会員", librarian: "司書" }`）でも書けます。名前は、図のアクターの名前になり（[だれが始められるか](#だれが始められるかstatic-authorizations)）、並びで書いたときと同じに、アクターの主語にも足されます（`会員は…` と書けます）。既定の主語（`ユーザ`、`サービス`）は、どの鍵とも結び付けません。名前に、既定の主語と同じ文字を書いてもかまいません（`authenticatedUser: "ユーザ"`）。
- goals のシーンの主語は、システムの側です（`フロントエンドは`／`バックエンドは`／`システムは`。英語は `frontend…`／`backend…`／`system…`）。主語がアクターの goals のシーン（`サービスは…`、`ユーザは…`、足したアクター、`serviceCancelsOrder`）は、シーンごとに警告します。図は、今までどおり（コントロール）で、`check` は落としません。`サービス` は、Timer などから始めるアクターです。システムの中の処理は、`バックエンドは…` と書きます。
- **設定の `architecture` で、システムの主語の書き方を決めます。** `"client-server"` のプロダクトは、システムのシーンを `フロントエンドは…`／`バックエンドは…`（英語は `frontend…`／`backend…`）と書き分けます（`システムは…` と、`subjects.system` で足した主語は、誤り）。`"standalone"`（書かなければ、これ）のプロダクトは、`システムは…`（`system…`。`subjects.system` で `アプリ` などを足せる）と書きます（`フロントエンドは…`／`バックエンドは…` と、`subjects.frontend`／`backend` で足した主語は、誤り）。アクターの主語は、どちらでも書けます。合わないシーンは、`visualize`、`update`、`check`、`scaffold` のどれも、定義を読んだら、標準エラーに警告します（同じ警告は 1 度だけ）。`check` は、1 つでもあれば、`--strict` でなくても、1 で終わります（違いの数には入れず、終わりに `[ERROR]: some scenes have a subject that does not match the architecture in the config (<数>; see the warnings above)` と、直し方を言います）。図と雛形は、今までどおり作ります。設定のファイルを使わない流し方（引数だけ）では、見ません。バックエンドが Java なら、`architecture: "client-server"` と書きます（無いか、`"standalone"` なら、設定の誤り（2））。
- 英語の見本: [examples/app-en/](examples/app-en/)（図は [examples/app-en/diagrams/](examples/app-en/diagrams/)）。

## コードから読むもの

コードは読むだけで、実行しません。どう書けば読めるか（書き方の決まり）は、[rules/typescript.md](rules/typescript.md) にあります。読み方の細かい所は [docs/specifications/reading-code.md](docs/specifications/reading-code.md) にあります。

- **behavior: シーンのつながり**: シーンの名前を鍵にした処理の表（`[B.X]: () => …`）の、処理の中の `scenario.(basics|alternatives|goals).Y(…)` を拾い、「X から Y へ」の線にします。同じファイルの中の関数も、たどります。拾えないつながり（別のファイルの関数の中など）は、コードを、読める形（その振る舞いの処理の中でシーンを作る形）に直します。注記 `@next` の線と、足し合わせます。`@next` は、読めなかった式の警告を、消しません。

  ```ts
  const { basics: B } = R.account.signIn.keys
  export const behavior = {
    [B.ユーザはサインインボタンを押す]: () => scenario.just(scenario.basics.システムは資格を確かめる())
  }
  ```

- **画面のコード: 操作を受けるバウンダリ**: `trigger(R.<domain>.<usecase>.<コース>.<シーン>(…))` の呼び出しがあるファイルが、その操作を受けるバウンダリです（`.ts`、`.tsx` と、`.vue` の `<script>` の中）。`--project` があるときは、画面の一覧（既定は `Views`）を読み、名前を `Boundaries` の名前にそろえます。

  ```ts
  export const Boundaries = {
    signIn: { name: "サインイン", path: "/sign-in" },
    cart: { name: "カート", path: "/cart" }
  } as const

  export const Views = defineViews(Boundaries, {
    signIn: { component: SignIn },
    cart: { component: () => import("./CartPage") }
  })
  ```

- **goals の処理: 移る先の画面**: goals の鍵（`[G.X]`）ごとの処理の中の `navigateTo(…)` を読みます。

  | goals の処理 | 先に置くバウンダリ |
  | --- | --- |
  | `navigateTo(…)` の引数が `name` を持つ値（`Boundaries` の項目） | その `name`（`--project` で値をたどります） |
  | `navigateTo(…)` の引数がそれ以外（道の文字、定数） | 引数の文字をそのまま名前にしたもの |
  | `navigateTo` を呼んでいない | 「（元の画面）」 |
  | goals に注記 `@boundary <名前>` がある | 上のどれよりも優先して、その名前 |

`R.<domain>.<usecase>` の `<usecase>` が、Scenes の定義の名前（`SignInScenes` なら `signIn`）と合うものだけを使います。

### Java の振る舞い: バックエンドのシーンのつながり

設定の `code.backend` が `"java"` のとき、`code.java.implementationMain`（手で書く層）の下の `.java` も読み、見つけた線を、TypeScript から読んだ線に**足し合わせます**（同じ線は 1 本）。フロントのシーン、画面、goals の行き先は、今までどおり TypeScript から読みます。バックエンドが TypeScript（既定）なら、Java は読まず、出力も変わりません。読み手は、この道具のために書いた、小さな字句の読み手です（依存は足していません）。Java を、コンパイルも、実行もせず、注釈と文字のリテラルの中は読みません。どう書けば読めるかは [rules/java.md](rules/java.md)、細かい読み方は [docs/specifications/reading-java.md](docs/specifications/reading-java.md) にあります。

| 読むもの | Java |
| --- | --- |
| ユースケース | `class <Usecase>Behavior`（何も継ぎません。親があっても、手がかりにしません） |
| 処理の鍵（`[B.X]`） | 3 つの欄の、その場で書くクラス（`scenes` の `new Scenes() {…}`、`endpoints` の `new Endpoints() {…}`、`unauthorized` の `new Unauthorized() {…}`）の中の、basics か alternatives のシーンの名前のままのメソッド。欄は、コースで分けません。コースは、定義から、シーンの名前で引きます。`endpoints` の中（入口）と、`unauthorized` の中（権限で断られたときの行き先）のメソッドも、TypeScript と同じに、そのシーンの処理として読みます。前の形（欄 `basics`／`alternatives`、`new Endpoints(new Endpoints.Basics() {…})`）は読まず、欄ごとに、`scenes` に書き直すように警告します |
| 次のシーン | その中の `new <Usecase>.<コース>.<シーン>(`（コースは `Basics`／`Alternatives`／`Goals`。前に `R.Lending.` やパッケージが付いてもよい） |
| 同じファイルの関数 | 振る舞いのクラスのメソッドと、同じ、その場で書くクラスの中のメソッド。名前が出ていれば、たどります（呼び出し、`this::名前`、`<Usecase>Behavior::名前`） |

```java
public final Scenes scenes =
    new Scenes() {
      @Override
      public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
        MemberReadAccess member = MemberEvidence.memberReadAccessOf(actor).orElseThrow();
        Availability availability = deps.shelf().availabilityOf(bookId);
        if (availability instanceof Availability.onShelf) {
          Loan loan = deps.loans().lend(bookId, member.memberId());
          return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(loan));
        }
        return just(
            new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(
                bookId, member, availability));
      }
    };
```

（2 つの return が、どちらも線になります。流れは見ません。）

読めない Java の書き方は、TypeScript と同じ「読めなかった、シーンを作る式」の一覧に出し、`check` が比べる目次の警告の基準にも入ります: ユースケースとコースの名前を付けずに作るシーン（`new <シーン>(`、`new Goals.<シーン>(`、前の形の `new <Usecase>.<シーン>(`。入れ子の record や、コースの型を import している）、振る舞いのクラスの外で作るシーン（手伝いのクラス、手書きの親）、シーンの処理でないフィールドの中で作るシーン（ほかのフィールド、3 つの欄の中でも、その場で書くクラスの外のラムダ、前の形のコースごとの欄の中）、振る舞いのクラスの、どのシーンの処理からもたどれない所（コンストラクタ、使わないメソッドなど）で作るシーン。

### 画面の外の入口（--entry）

ユースケースは、画面のほかからも始まります（エージェントが MCP の道具から呼ぶ、定期のジョブが呼ぶ）。そのコードには `trigger(…)` が無いので、`--entry "<バウンダリ>=<アクター>:<ファイルかフォルダ>"`（か、設定のファイルの `entries`）で、どのコードが、どの入口かを渡します。

```bash
--entry "MCP=エージェント:src/agent/tools.ts" --entry "Timer=サービス:src/jobs"
```

入口のコードは、入るシーンを、データで持ちます。`usecase` と `scene` のプロパティを持つオブジェクトを読みます（`course` と `domain` は、あっても無くてもよい）。

```ts
const FIX_STOCK = { domain: "shop", usecase: "restock", course: "alternatives", scene: "エージェントは在庫の数を直す" }
```

- 図では、**アクター → 入口のバウンダリ → 入るシーン**です。入口のあるシーンは、「呼び出し箇所なし」にも、入る線の無いシーン（赤）にもしません。
- 主語が、`ユーザ` でないアクター（`サービス`、設定で足した主語）か、一覧に無い主語（「PMOは会話に返事をする」）のシーンは、入口のデータに無ければ、主語をアクターとし、アクターから、そのコントロールへ、直に線を引きます。
- HTTP の道から入るもの（画面が `fetch` で呼ぶ）は、読みません。定義に `@boundary` を書いてください。
- 見本: [examples/app/diagrams/](examples/app/diagrams/) の `restock.*.robustive.svg`（コードは [examples/app/src/agent/tools.ts](examples/app/src/agent/tools.ts) と [examples/app/src/jobs/restockJob.ts](examples/app/src/jobs/restockJob.ts)）

## 注記

Scenes の定義の JSDoc（シーンの項目の上。`@entity` は、型の宣言か、`withValues` の型引数の中の項目の上）に書きます。`@next` のほかは、自動で読めない所を補うためのものです。`@next` は、分岐（あるシーンの次が、どのシーンか）の正です。コードを書く前に、定義だけで、図が全部描けます。

| タグ | 付ける所 | 意味 |
| --- | --- | --- |
| `@actor <名前>` | `ユーザは` のシーンと、`subjects` で足したアクターの主語のシーン | この操作を行うアクター。`static authorizations` のある定義では、使いません（アクターは、その鍵から作ります。書けば、警告） |
| `@boundary <名前>` | `ユーザは` のシーン、goals のシーン | この操作を受けるバウンダリ。goals では、移る先の画面。コードから読んだ名前より優先します |
| `@next <シーン>` | basics と代替コースのシーン | このシーンの次の、シーン（いくつでも書けます。書いた順）。basics の中は、書かなくても、書いた順に次へ進みます。`@next` には、それに足す行き先（分岐）と、決まった次の無いシーン（basics の終わり、代替コース）の行き先を書きます |
| `@entity [名前]` | 型の宣言、シーンの引数 | エンティティである印。名前が無ければ、型の名前（引数に付けたときは、引数の名前） |

```ts
export const PlaceOrderScenes = {
  basics: {
    /** @boundary カートの画面 */
    ユーザは注文ボタンを押す: withValues<{ cartId: string }>(),
    /** @next 在庫がない場合_システムは入荷待ちを案内する */
    システムは在庫を確かめる: withValues<{
      /** @entity 在庫 */
      stock: { itemId: string; count: number }[]
    }>()
  },
  alternatives: {
    在庫がない場合_システムは入荷待ちを案内する: empty
  },
  goals: { … }
} satisfies Scenes
export type PlaceOrderScenes = typeof PlaceOrderScenes
```

- `@next` のシーンの名前は、コースをまたいで、名前で引きます。同じ行き先を 2 度書けば、1 つです。線の条件の文字は、行き先のシーンの名前（`〜の場合_`）から付きます。
- 図の線は、基本コースの並び、`@next`、behavior から読んだ線の、足し合わせです（重なれば 1 本）。
- goals のシーンには、`@next` を書けません（警告して、読みません）。
- `@from`（行き先の側に、元を書く注記）は、やめました。書くと、警告して、線を引きません。元のシーンに `@next` を書いてください。
- 見つからないシーンを指す `@next`、goals のシーンの `@next`、`@from` の 3 つは、定義の誤りです（2 つのコースに置いた、同じ名前のシーンも。[シーンの名前の書き方](#シーンの名前の書き方)）。`visualize`、`update`、`check`、`scaffold` のどれも、定義を読んだら、標準エラーに警告します（図が変わらなくても、図を作り直さなくても。同じ警告は 1 度だけ）。`check` は、1 つでもあれば、`--strict` でなくても、1 で終わります（`regressed` には数えず、`[ERROR]: the definitions have @next errors (<数>; see the warnings above)` と、別の行で言います。同じ名前のシーンは、`[ERROR]: the definitions have scenes with the same name (<数>; see the warnings above)` と、直し方（名前を書き分ける）を、別に言います）。ほかの命令の終わりの符号は、変えません。
- 分岐の正は、定義です。`check` は、シーンごとに、定義の次のシーン（基本コースの並びの次と、`@next`。誤りの `@next` は除く）と、コードの次のシーン（そのシーンの処理の return から読んだもの。バックエンドが Java なら、Java の振る舞いの線も足し合わせる。environment が 2 つ以上なら、全部の environment のコードを足し合わせる）を比べ、食い違いを、標準エラーに、ユースケース、シーンの順で言います: `[ERROR]: <ユースケース>: <コース>/<シーン>: the code does not go to the next scene "<名前>" in the definition`（定義にあるのに、コードに無い）と、`[ERROR]: <ユースケース>: <コース>/<シーン>: the code goes to the next scene "<名前>", which is not in the definition (write @next in the definition, or fix the code)`（コードにあるのに、定義に無い）。1 つでもあれば、`--strict` でなくても、1 で終わります（`regressed` には数えず、終わりに `[ERROR]: the definitions and the code disagree on next scenes (<数>)` と、直し方を言います）。言わないのは、behavior の無いユースケース、処理の無いシーン（return から読めた線の無いシーン）、まだガワのシーン（`NotImplementedYet` の印が 1 つでもあるシーン）、読めなかった式のあるユースケースの「コードが進まない」のほう、`ユーザは` のシーン（アクターの主語のシーン）へ入る、基本コースの並びの次です。`visualize`、`update`、`scaffold` は言いません。図の線は、今までどおり、足し合わせで描きます。

型の宣言に付けた `@entity`（`/** @entity アカウント */ export type AccountRecord = { … }`）を読むには、`--project` が要ります。引数の型が配列、`| null`、入れ子の入れ物でも、中の型に印があれば拾います。


### だれが始められるか（static authorizations）

Robustive-ts 1.5.0 から、だれが、どのシーンから始められるかは、`Scenario` を継ぐクラスの `static authorizations` に書きます（アクターの種別が鍵。値は、コースごとの、その種別が始められるシーンの名前の並び。画面が始めるシーンも、バックエンドが外から受けるシーンも、全部書きます。並びに無いシーンからは、始められません）。全部の Scenario に要ります（無ければ、ライブラリが、型と実行の両方で断ります）。物の書き方で、クラスに、じかに書きます。

```ts
export class BorrowBookScenario extends Scenario<BorrowBookScenes, ResponseDirective> {
  static readonly scenes = BorrowBookScenes
  static readonly authorizations = {
    member: { basics: ["ユーザは本を借りる", "バックエンドは貸し出しを記録する"] }
  } satisfies Authorizations<BorrowBookScenes, ActorKind>
}
```

- 道具が見るのは、定義のファイルの中の、`static scenes = <その Scenes の名前>`（`readonly` は、あっても無くても）を持つクラスです。そのクラスに、`static` の `authorizations` が無ければ、定義の誤りです。クラスの無い定義（Scenes の表だけのファイル）は、見ません。
- 中身も読みます。値が物の書き方（`as const`、`satisfies …`、括弧は、剥がします）なら、種別の鍵（識別子か文字）ごとに、`basics` と `alternatives` の並びのシーンの名前（文字、`<識別子>.<名前>`、`<識別子>["<名前>"]`）を読みます。その Scenes に無い名前は、型の検査が止めるので、言わずに読み飛ばします。読めない形（広げる書き方 `...`、計算した鍵、識別子で渡した値、関数の呼び出し、get で書いたものなど）なら、`[WARN]: <定義のファイル>: <クラスの名前>: cannot read static authorizations (write them directly as an object literal)` と言い（同じ警告は 1 度だけ）、中身は無いものとして扱います。`check` は、この警告では落としません。読んだ中身は、図のアクター（下）と、`scaffold` の behavior の雛形の、権限で断られたときの行き先の注釈（[scaffold](#scaffold-コードの雛形を作る)）に使います。
- **図のアクターは、鍵から作ります。** 図でアクターを出す所（画面から操作するシーン、入口のあるシーン、アクターの主語のシーン）では、アクターは、そのシーンが並びにある鍵の組（書いた順）です。1 つの記号にまとめ、名前は、鍵ごとの名前を ` / ` でつなぎ（`nobody / 会員 / 司書`）、id は `actor:<鍵>+<鍵>…`（`actor:nobody+member+librarian`。鍵から作るので、名前を変えても、位置は引き継がれます）。同じ組は、1 つの記号です。行ごとに分けた形（`#<n>`）も、今までどおりです。鍵ごとの名前は、設定の `subjects.actors` の表から。表に無い鍵は、鍵のまま出ます（`nobody`）。主語（`ユーザは`）、`@actor`、入口のアクターの名前は、アクターに使いません。主語は、画面からの操作か、システムの処理かを見分ける印のままで、鍵と合わなくても、何も言いません。並びにあるが、アクターを出さないシーン（バックエンドが外から受けるシーン）には、何も足しません。`static authorizations` の無い定義と、中身を読めない定義は、今までどおりです。
- **だれも始められないシーンは、定義の誤りです**: アクターを出すシーンなのに、どの鍵の並びにも無いもの。どの命令も `[WARN]: <ファイル>: <定義>: <コース>/<シーン>: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)` と言い、`check` は、`--strict` でなくても 1 で終わり、`[ERROR]: the definitions have scenes nobody can start (<数>; see the warnings above)` と言います。図では、そのシーンは、今までどおりのアクター（主語、入口の名前）で出します。
  - **ただし、呼び出す所も無いシーンは、警告にとどめます**（定義を先に書き、画面をあとで作る途中のシーン）。画面から操作するシーンで、始める呼び出しが 1 つも読めず（図で、バウンダリが赤い「呼び出し箇所なし」になるもの）、入口にも無いものです。`[WARN]: <ファイル>: <定義>: <コース>/<シーン>: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)` と言い、`check` は落としません（`--strict` でも。終わりの `[ERROR]:` の行の数にも入れません）。図は、今までどおり、赤い「呼び出し箇所なし」です。コード（`--source`）を読まない流し方（`scaffold` を含む）では、図に「呼び出し箇所なし」が出ないので、誤りのままです。呼び出す所があるのに並びに無いシーン、入口のあるシーン、アクターの主語のシーン（`サービスは…`）は、誤りです。
- `static authorizations` のある定義に `@actor` を書くと、`[WARN]: …: <コース>/<シーン>: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)` と言います。`check` は、落としません。
- 今ある図を作り直すとき、新しいアクターは、前の決め方（主語、`@actor`、入口の名前。分けた形の `#<n>` も）で付くはずだった記号の位置と、その線の文字の位置を、引き継ぎます。同じ前の記号を 2 つ以上の新しい記号が指すなら、初めの 1 つだけです。`check` は、アクターの記号と線の違いとして言います（1 度 `update` を流してください）。
- 扱いは、`@next` の誤りと同じです。`visualize`、`update`、`check`、`scaffold` のどれも、定義を読んだら、標準エラーに、無いクラスを 1 つずつ言います（同じ警告は 1 度だけ）: `[WARN]: <定義のファイル>: <クラスの名前>: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)`。`check` は、1 つでもあれば、`--strict` でなくても、1 で終わり、`@next` の誤りとは別の行で、`[ERROR]: some Scenario classes have no static authorizations (<数>; see the warnings above)` と言います。ほかの命令（`scaffold` を含む）の終わりの符号は、変えません。
- 道具は、定義を書き換えて、足すことはしません。

#### サインインする前とあと（`signsInAs`）

だれが「サインインしていない人」で、サインインすると、どの種別になるかは、設定の `subjects.actors` の表に書きます。表の値は、名前（文字）のほかに、物（`{ name, signsInAs }`）でも書けます。

```ts
subjects: {
  actors: {
    nobody: { name: "ゲスト", signsInAs: "authenticatedUser" },
    authenticatedUser: "ユーザ",
    signedOutUser: { name: "B のゲスト", signsInAs: ["signedInUser"] },
    signedInUser: "B のユーザ"
  }
}
```

- `name` は、文字で書いたときの値と同じ（図の名前、主語）。`signsInAs` は、表の鍵 1 つか、鍵の並び（任意）。ほかの欄は、誤りです。
- **`signsInAs` を書いた種別が、サインインしていない人**です。値は、その人がサインインすると、なる種別です。
- **表のどの値にも `signsInAs` が無ければ**、表に `nobody` と `authenticatedUser` の両方があるとき、`nobody` が `authenticatedUser` になる、と読みます（今までと同じ動き。今ある設定は、直さなくてかまいません）。どちらかが無いか、`subjects.actors` が表でなければ、サインインしていない人は、いません。
- 誤り（設定の誤り。2）: `signsInAs` の先が、表の鍵でない。自分を指す。先の種別も `signsInAs` を持つ。空の並び。
- `init` が置く設定は、`nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }` の形です。

**401 と 403**: サインインしていない人が、種別で断られたら 401 です。断られたシーンに、行き先のゴール（behavior の `unauthorized`）があれば、そのゴールで終えます（Java の Usecase API は、401 で、本文がゴール）。ほかの種別が断られたら 403 です。行き先の表（`unauthorized`）の鍵は、サインインしたあとの種別（`signsInAs` の先の全部）のどれかが始められるシーンの、ちょうど全部です。

**道具が配るもの**:

- TypeScript: 生成のファイル `signIn.generated.ts`（ユースケースの表 `requirements.generated.ts` と同じフォルダ。分けた形では contract）。`scaffold` が毎回作り直し、`init` も置き、`check` は、ファイルがあるときだけ古さを見ます（[登録の表](#登録の表)と同じ）。

  ```ts
  /** サインインしていない人の種別 → サインインしたあとの種別（設定の subjects.actors の signsInAs） */
  export const signIn = {
    nobody: ["authenticatedUser"],
    signedOutUser: ["signedInUser"]
  } as const
  ```

  サインインしていない人がいなければ、`export const signIn = {} as const` です。
- Java: 生成の `ActorKind` に `public boolean unauthenticated()`（`signsInAs` を持つ種別なら `true`）。

`init` が新しく置く土台（アクターのファイルの `isUnauthenticated`、`scenarioDelegate.ts` の `unauthorized`、`endpoints.ts` の `actorRefusalOf`、型 `UnauthorizedGoals`、Java の `ActorRefusal`）は、これを読みます。

**もう置かれた土台を、新しい形にする**: 土台はプロダクトのファイルなので、道具は書き換えません。前の土台は、`nobody` と `authenticatedUser` の決め打ちのまま、今までどおり動きます（`scaffold` を流すと、`signIn.generated.ts` ができ、`ActorKind` に `unauthenticated()` が足されますが、だれも読まなければ、動きは変わりません）。サインインしていない人の種別を `nobody` のほかにも持つなら、次の 4 か所（Java なら 5 か所）を、手で直します。

1. アクターのファイル（`src/domain/actors/index.ts`）に、`isUnauthenticated` を足す（`isNobody` は、残してかまいません）。

   ```ts
   // 後（足す）
   import { signIn } from "../usecases/signIn.generated"

   export const isUnauthenticated = (actor: Actor): boolean =>
     Object.prototype.hasOwnProperty.call(signIn, actor.kind)
   ```

2. `src/implementation/shared/scenarioDelegate.ts` の `unauthorized`:

   ```ts
   // 前
   if (!isNobody(actor as unknown as Actor)) return undefined
   // 後（読み込みも isNobody → isUnauthenticated）
   if (!isUnauthenticated(actor as unknown as Actor)) return undefined
   ```

3. `src/implementation/shared/endpoints.ts` の `actorRefusalOf`:

   ```ts
   // 前
   return isNobody(actor)
   // 後
   return isUnauthenticated(actor)
   ```

4. 型 `UnauthorizedGoals`（`scenarioDelegate.ts`）の鍵を、`signIn` の先の種別が始められるシーンにする:

   ```ts
   // 前
   type AuthenticatedEntries<T, C extends "basics" | "alternatives"> = T extends {
     readonly authenticatedUser: { readonly [P in C]: readonly (infer N)[] }
   }
     ? N
     : never
   // 後
   import type { signIn } from "../../domain/usecases/signIn.generated"

   type SignedInKind = (typeof signIn)[keyof typeof signIn][number]

   type AuthenticatedEntries<T, C extends "basics" | "alternatives"> = {
     [K in keyof T]: K extends SignedInKind
       ? T[K] extends { readonly [P in C]: readonly (infer N)[] }
         ? N
         : never
       : never
   }[keyof T]
   ```

5. Java（バックエンドが Java のとき）: `implementation/src/main/java/<base>/implementation/shared/ActorRefusal.java` の `of`:

   ```java
   // 前
   return actor.kind().name().equals("nobody") ? unauthorized : forbidden;
   // 後（import <base>.domain.actors.ActorKind; を足す）
   return actor.kind() instanceof ActorKind kind && kind.unauthenticated()
       ? unauthorized
       : forbidden;
   ```

   手で書く振る舞いの `unauthorized` の欄（と、前の版の道具が書いた骨組みの注釈）が `actor.kind() == ActorKind.nobody` で分けていれば、`actor.kind() instanceof ActorKind kind && kind.unauthenticated()` に直します（`ActorKind` は、`scaffold` を流すと `unauthenticated()` を持ちます。`actor.kind()` の型は、実行の仕組みの `Enum<?>` なので、`instanceof` で受けます）。

細かい所は [docs/specifications/authorizations.md](docs/specifications/authorizations.md) の 7 節にあります。

## 位置を手で直す

図のファイルの頭の `<metadata id="robustive-d">` に、データが 1 要素 1 行、id の順で並んでいます。

```text
{"format":1,"usecase":"saveNote","cell":[64,60],"size":[11,4]}
{"id":"actor:ユーザ","kind":"actor","at":[0,2],"label":"ユーザ"}
{"id":"actor:ユーザ-&gt;boundary:メモの画面","kind":"edge","from":"actor:ユーザ","to":"boundary:メモの画面","basics":true,"labels":["ユーザは保存ボタンを押す"]}
{"id":"boundary:メモの画面","kind":"boundary","at":[3,2],"label":"メモの画面"}
{"id":"entity:メモ@basics/システムはメモを保存する","kind":"entity","at":[5,0],"label":"メモ","for":["control:basics/システムはメモを保存する"],"name":"above"}
{"id":"label:actor:ユーザ-&gt;boundary:メモの画面","kind":"label","t":0.5}
```

記号の行は、升（`at`）と名前（`label`）を持ちます。赤で描く誤りの記号は、`"error":true` を持ちます。画面から呼ばれていない操作のバウンダリの id は、`boundary:呼び出し箇所なし@<コース>/<シーンの鍵>` です。線の行（`"kind":"edge"`）は、元と先、基本コースか（`basics`）、線の文字（`labels`）を持ちます。エンティティへの線は、エンティティの `for` から分かるので、行を持ちません。1 行めの `size` は、図の大きさ（升の列の数、行の数）です。名前と線は定義から作るもので、エディタが図のファイルだけから描き直すために持っています（直しても、`update` が定義から書き直します）。

位置は、[エディタ](editor/README.md)（VS Code の拡張）で、記号、線の文字、名前を掴んで動かせます（記号は升から升へ、線の文字は線に沿って、名前は記号の上下左右へ）。[図を見る・直す](#showmovelabelnamesplitmerge-図を見る直す)コマンドでも直せます。文として直すこともできます。人が直せるのは、次の値です。直したら、同じ引数で `update` を流します。データに合わせて、絵が描き直されます。

| 値 | 意味 |
| --- | --- |
| `at` | 記号の升（列、行）。記号は升の 2 × 2 を占めます |
| `name` | 名前を記号の上に出すとき `"above"`、右か左に出すとき `"right"`、`"left"`。下のときは書きません |
| `t` | 線の文字の位置。元の記号から先の記号への割合（0 から 1。エディタでは、CLI が選ぶ範囲の 0.2 から 0.8 を、0.05 刻みで）。文字は線に沿って動きます |

- 作り直しでは、同じ id のものの位置（`at`、`name`、`t`、エンティティの組み分け `for`）を引き継ぎます。点数が悪くても動かしません。
- 定義に足したシーンや線だけを、今ある記号を動かさずに、つながる相手の近くの空いた所へ置きます。名前を変えた記号（赤い「呼び出し箇所なし」が画面のバウンダリに変わったときなど）は、前の記号の位置を継ぎます。
- いくつものシーンの名前を、まとめて変えたとき（隣どうしが、どちらも名前を変えたときなど）も、継ぎます。組の決まった記号から、つながりをたどり、当てはまる組が、ちょうど 1 つに決まるときだけ（同じ種類、同じコース、組の決まった相手と、その線の向きと、基本コースの線か、が同じ）、同じ記号と見ます。名前の側、線の文字の位置、エンティティのまとめ方も継ぎます。分けた図の始まりのシーンの名前を変えると、図のファイルの名前が変わります。そのユースケースで、無くなる図が 1 つ、初めて作る図が 1 つなら、新しい図が、前の図の位置を継ぎます。`update` は、当てたものを、標準エラーに 1 行ずつ言います: `[INFO]: treated as a rename: <図のファイル>: <前の id> → <新しい id>`。図のファイルの名前を継いだときは `[INFO]: treated as a rename: <前の図のファイル> → <新しい図のファイル>`。`check` は、言いません。新しい図を書かなかったとき（重なりが残る、端末で書かないと答えた、など）は、前の図のファイルも消しません（人が直した位置を、消さないため）。
- ただし、新しい記号を置いた結果、文字のある線が短すぎて、どこに文字を置いても重なるときだけは、その線の両端の記号の間を、1 列か 1 行ずつあけます。あける所から右（か下）の記号は、今あるものも、まとめてずれます（互いの並び、名前の側、線の文字の位置は保ちます。左と上へは、ずらしません）。あけたことは `線の文字の置き場が無いので、間をあけた: label:<線の id>` と知らせます。
- それでも重なり（`check` が誤りにするもの）が残る図は、`update` が書かずに、誤りを言って 1 で終わります。`--relayout` を付けて置き直すか、`robustive move` で記号を動かします。
- 何も変わっていなければ、出力は 1 バイトも変わりません。
- 直した位置がほかのものと重なるときは、そのものだけを置き直し、警告を出します。
- 全部を置き直したいときは、`update` に `--relayout` を付けます。
- データの形の版（`format`）が違うファイルは、位置を引き継がずに置き直し、1 行で知らせます。

引き継ぎの細かい所（入れ替わった記号の見分け方、新しい記号の置き場、まとめた形と分けた形を文として直す方法）は [docs/specifications/layout.md](docs/specifications/layout.md) にあります。

## 警告の読み方

標準エラーに、行の頭の言葉で分けて出します。

| 頭 | 意味 |
| --- | --- |
| `[ERROR]:` | 作れない、または `check` が落とす理由（重なり、読めない図、定義の `@next` の誤り、`static authorizations` の無い Scenario のクラス、だれも始められないシーン、定義とコードの、次のシーンの食い違い、主語が `architecture` と合わないシーン）。終わりの符号は 1（引数の誤りは 2） |
| `[WARN]:` | 図は作れたが、見てほしい所 |
| `[INFO]:` | 置き直したこと。目次が無い、今の図と違うこと（`check`） |
| `[HINT]:` | `check` が落ちたときの直し方（`check` の標準出力の終わりにも、図を作り直す直し方を出します） |

ファイルの行は、`scaffold` と同じラベルで言います: `[gen]` 書いた、`[delete]` 消した、`[rewrite]` 直すコマンド（`move` など）が書き換えた、`[exists]` 変わっていない（`rules sync`）、`[ok]` 合っている（`rules check` と、`check` の Java の確かめ）、`[skip]` 飛ばした（`scaffold` の、ドメインの無い Scenes のファイル）。

よく出る警告:

| 警告 | 何が起きているか | どうするか |
| --- | --- | --- |
| `no incoming edge (neither in the code nor by @next), so it is placed without edges` | 代替コースか goals の `ユーザは` のシーンへ来る元が読めない（赤くしないもの） | 元のシーンに `@next` を書くか、behavior に処理を書く |
| `the @next scene "…" is not found` | `@next` に書いた名前のシーンが、定義に無い。どの命令でも出し、`check` は落とす | 名前を直す |
| `@next cannot be written on a goals scene` | goals のシーンに `@next` を書いた（読まない）。どの命令でも出し、`check` は落とす | 消す |
| `@from is no longer supported (write @next … on the source scene "…")` | やめた注記 `@from` を書いた（線を引かない）。どの命令でも出し、`check` は落とす | 元のシーンに `@next` を書き、`@from` を消す |
| `…: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)` | Scenario のクラスに、だれが始められるか（`static authorizations`）が無い。どの命令でも出し、`check` は落とす | クラスに `static readonly authorizations = { … }` を書く（[だれが始められるか](#だれが始められるかstatic-authorizations)） |
| `…: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)` | 図でアクターを出すシーンが、`static authorizations` の、どの並びにも無い。どの命令でも出し、`check` は落とす | そのシーンを始められる種別の並びに、シーンの名前を足す（[だれが始められるか](#だれが始められるかstatic-authorizations)） |
| `…: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)` | 画面から操作するシーンが、どの並びにも無いが、始める呼び出しも入口も無い（図では、赤い「呼び出し箇所なし」）。`check` は落とさない | 画面を作るときに、そのシーンを始められる種別の並びに、シーンの名前を足す |
| `…: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)` | `static authorizations` のある定義なので、アクターは、その鍵から作る。`check` は落とさない | `@actor` を消す。鍵の名前は、設定の `subjects.actors` の表で付ける |
| `[ERROR]: …: the code does not go to the next scene "…" in the definition` | 定義（基本コースの並びの次か `@next`）にある次のシーンへ、そのシーンの処理が return しない。`check` が言い、落とす | コードを、定義に合わせる。シナリオを変えるなら、定義の `@next` を直して、図を確かめ直す |
| `[ERROR]: …: the code goes to the next scene "…", which is not in the definition (write @next in the definition, or fix the code)` | そのシーンの処理が、定義に無い次のシーンへ return する。`check` が言い、落とす | コードを直すか、定義に `@next` を書いて、図を確かめ直す |
| `no scene "…" in … of …` | コードの呼び出しや処理の鍵に、定義に無いシーンがある | 定義かコードを直す |
| `cannot read the use case scene from the trigger argument` | 始める呼び出しの引数が、`R.<domain>.<usecase>.<コース>.<シーン>(…)` の形でなく、シーンを返す同じファイルの関数でも、関数の引数の中継でもない | 形を合わせるか、`@boundary` で補う |
| `cannot tell the use case from the trigger argument` | 引数はシーンを作る形（`….<コース>.<シーン>(…)`）だが、ユースケースが読めない（`G[kind].…`、オブジェクトの別名に無いプロパティなど） | `R.<domain>.<usecase>` か、その別名を使う |
| `cannot tell the use case (X.y) of the trigger argument` | `X.y.<コース>.<シーン>(…)` の `X` が、このファイルの変数（領域の別名 `const X = R.<domain>` でも、オブジェクトの別名でもない）で、`y` が定義に無い | `R.<domain>.<usecase>` か、その別名を使う |
| `… of … has two or more destinations; using the first, "…"` | 1 つの goals の処理に `navigateTo` が 2 つ以上ある | 違うなら `@boundary` で補う |
| `the screen list "Views" is not found in --source; …` | `--project` はあるが、画面の一覧が読めない。バウンダリはファイルの名前になる | `--source` に一覧のファイルを含めるか、`--views` で名前を渡す |
| `N edges with no condition leave …` | 1 つのコントロールから、分岐でない線が 2 本以上出る | 定義（基本コースに、別々の操作を並べていないか）か、コードの読み方を見る |
| `scenes not reachable from any start (…) were put together in …` | 分けた図のどれにも入らないシーンがある | 入る線を、`@next` かコードで補う |
| `symbols far from what they connect to` | 記号の、いちばん近い相手との距離（記号の幅 2 升を 1 とする、縦と横の和）が 5 以上。位置を引き継いだとき、新しい記号が遠くに置かれた図など。`check`、`show` と、位置を引き継いだ `update` が出す | 手がかりの `move` を流す（相手の近くの、動かせると確かめた升）。全部を置き直すなら `update --relayout` |
| `runs of rows with no symbols inside the diagram` | 記号のある行の間で、記号の無い行が 3 行以上続く | 下の記号を `move` で上へ詰める（遠い記号を動かすと、消えることが多い） |
| `diagram width (…) exceeds the limit (…)` | 記号と線の文字が、上限の中に収まらなかった | `--max-width` を広げるか、そのままにする |
| `@entity on the argument "…" is not shown, because the scene is not a control` | `ユーザは` のシーン（か、入口から入る主語つきのシーン）の引数に `@entity` がある | エンティティは、コントロールにだけつなぐ |
| `no scene "…" in … (entry …)` | `--entry` のコードのデータが、定義に無いシーンか、違うコースを指している | データか定義を直す |
| `cannot read the scene of the entry (…) of …` | `--entry` のコードのデータの `scene` が、文字でも、鍵の表の値でもない | 文字か `R.<domain>.<usecase>.keys.<コース>.<鍵>` にする |
| `no subject (a leading "◯◯は" such as "ユーザは" or "システムは"), so it is shown as a control` | シーンの名前に、主語（`は`）が無い | 名前に主語を入れる |
| `the subject "…" is not in the list; add it to subjects in the config` | シーンの名前の主語が、主語の一覧（[シーンの名前の書き方](#シーンの名前の書き方)）に無い。主語ごとに 1 度、初めて出たシーンを添えて出す | 設定のファイルの `subjects` に足すか、名前の書き間違いを直す |
| `the subject of a goals scene is an actor (…); change it to "バックエンドは" or "フロントエンドは"`（設定の `architecture` が `"standalone"` なら、`…; change it to "システムは"`） | goals のシーンの主語が、アクター（`サービスは…`、`ユーザは…`、`subjects` で足したアクター、`serviceCancelsOrder`）。シーンごとに出す。直す先は、設定の `architecture` に合わせる（`"standalone"`（書かないときも）なら `システムは`。`"client-server"` と、設定のファイルを使わない流し方は、`バックエンドは`／`フロントエンドは`）。図は、今までどおりコントロールで、`check` は落とさない | シーンの名前を、システムの側の主語（`バックエンドは…`（`backend…`）か `フロントエンドは…`（`frontend…`）。standalone のプロダクトは `システムは…`（`system…`））に直す |
| `the subject "…" cannot be used in a product whose architecture is client-server (change it to "フロントエンドは…" or "バックエンドは…")` | 設定の `architecture` が `"client-server"` なのに、シーンの主語が、システム（`システムは…`、`subjects.system` で足した主語）。どの命令でも出し、`check` は落とす（設定のファイルを使うときだけ） | 動く側で書き分ける（`フロントエンドは…`／`バックエンドは…`） |
| `the subject "…" cannot be used in a product whose architecture is standalone (write architecture: "client-server" in the config, or change it to "システムは…")` | 設定の `architecture` が `"standalone"`（書かないときも）なのに、シーンの主語が、フロントエンドかバックエンド。どの命令でも出し、`check` は落とす（設定のファイルを使うときだけ） | 分かれたプロダクトなら、設定に `architecture: "client-server"` と書く。そうでなければ、`システムは…` に直す |
| `a README.md without the table of contents mark exists, so the table of contents is not written` | 出力先に、人が書いた `README.md` がある | 目次が要るなら、そのファイルを別の名前にするか、別の出力先を使う |

赤くしたもの（図の誤り。[図の読み方](#図の読み方)）は、1 つずつの警告にせず、`visualize`、`update`、`check` は、全部の図を作った（見た）あとに、まとめて一覧にします。種類ごとに、数と、1 つ 1 行（ユースケース、`<コース>/<シーンの鍵>`、出る図のファイルの名前）です。順は、入力のユースケースの順、シーンの並びの順です。1 つも無ければ、何も出しません。この一覧は、終わりの符号を変えません（`check` が、基準に無い赤を `regressed` として落とすのは、標準出力の、基準との違いのほうです）。

```text
operations with no call site (1):
  placeOrder: alternatives/ユーザは注文を取り消す — placeOrder.ユーザは注文を取り消す.robustive.svg
scenes with no incoming edge (1):
  placeOrder: alternatives/システムは注文の控えを送り直す — placeOrder.robustive.svg
```

| 一覧 | 何が起きているか | どうするか |
| --- | --- | --- |
| `operations with no call site` | `ユーザは` のシーンを始める画面が、コードに無い（`--source` のときだけ）。図では、「呼び出し箇所なし」の赤いバウンダリ | 画面から `trigger` で始めるか、`@boundary` で補う |
| `scenes with no incoming edge` | 代替コースか goals の `ユーザは` でないシーンへ来る元が読めない。図では、記号と名前が赤 | 元のシーンに `@next` を書くか、behavior に処理を書く |

## 困ったとき

### `init --no-example` の直後、`visualize` が何も作らない

定義が 1 つも無い間、`visualize`、`update`、`check`、`scaffold` は、`[INFO]: no use case definitions yet (src/domain/usecases)` と言って 0 で終わります（`visualize` と `update` は、図を作りません）。`usecases` に無い Scenes のファイルを渡せば、今までどおり、引数の誤り（2）です。

- **すること**: 定義を 1 つ書いてから、`scaffold` と `visualize` を流します。

### `the screen list "Views" is not found in --source` と、毎回言われる

画面の一覧（`Views`）が無い間は、操作を受けるバウンダリの名前が、`trigger` を書いたファイルの名前（`App` など）になる、という知らせです。画面がまだ無い間は、気にしなくてかまいません。

- **直し方**: 画面ができたら、画面の一覧を `Boundaries` と `Views` の形で書きます（規約の写し `robustive-typescript.md` の決まり 8）。

### Vue のスケルトンで、`tsc -p tsconfig.app.json` が `.vue` を読めない

`tsc` は `.vue` を読まないので、`Cannot find module './App.vue'` で止まります（道具の土台のせいではありません）。

- **直し方**: スケルトンの `npm run build`（`vue-tsc -b`）か、`npx vue-tsc --noEmit -p tsconfig.app.json` で確かめます。道具は、参照だけの `tsconfig.json`（`files: []` と `references`）の参照の先を、それぞれ読みます。
- **気をつけること**: Vite の `tsconfig.json` は参照だけの形（`files: []`）なので、`npx tsc --noEmit`（`-p` なし）は、何も読まず、型の誤りがあっても 0 で終わります。型の検査は `vue-tsc -b` です。

### 定義を足したあと、`check` が「登録の表が古い」で 1 になる

`init` が登録の表を置くので、定義を足して `scaffold` を流さないと、表が古くなります。

- **直し方**: 定義を足したら `scaffold` を流します（[すすめる流れ](#すすめる流れ)）。

### フロントが 2 つ以上で、片方の型の検査が `Property '<ドメイン>' is missing` で止まる

前の版の `init` が置いた `service.ts`（`src/implementation/frontend-shared/service.ts`）は、choreography の表の型（`FrontendChoreographies`）に、約束の根の全部のユースケースを求めます。ほかのフロントだけが始めるユースケースがあると、そのフロントの生成の表（`choreographies.generated.ts`）に無いので、型の検査が止まります。今の版の `init` が置く `service.ts` は、生成の表に載るユースケースだけを求め、`trigger` に渡せるのも、それだけです。もう置かれた `service.ts` は、書き換えません。

- **直し方**: `service.ts` の `FrontendChoreographies` と `trigger` を、次のように直します。

  ```ts
  // 前
  export type FrontendChoreographies = {
    [D in DomainKeys]: {
      [U in UsecaseKeys<D>]: () => Choreography<D, U, Scenes<D, U>, Directive<D, U>>
    }
  }
  //   trigger<D extends DomainKeys, U extends UsecaseKeys<D>>(

  // 後
  type Table = ReturnType<typeof createFrontendChoreographies>
  type InTable<D> = D extends keyof Table ? keyof Table[D] : never
  type Whole = [{ [D in DomainKeys]: Exclude<UsecaseKeys<D>, InTable<D>> }[DomainKeys]] extends [never]
    ? true
    : false
  export type FrontendDomainKeys = Whole extends true ? DomainKeys : DomainKeys & keyof Table
  export type FrontendUsecaseKeys<D extends FrontendDomainKeys> = Whole extends true
    ? UsecaseKeys<D>
    : UsecaseKeys<D> & InTable<D>
  export type FrontendChoreographies = {
    [D in FrontendDomainKeys]: {
      [U in FrontendUsecaseKeys<D>]: () => Choreography<D, U, Scenes<D, U>, Directive<D, U>>
    }
  }
  //   trigger<D extends FrontendDomainKeys, U extends FrontendUsecaseKeys<D>>(
  ```

  表に全部のユースケースが載るとき（1 つのフォルダの形）は、型が前と同じになります（`Whole`。振る舞いの試験の支え `scenario.ts` の、型の引数のままの `trigger` の呼び出しも、そのまま通ります）。

### behavior の依存を足すと、フロントの choreography と `dependencies.ts` で型の検査が止まる

雛形のフロントの choreography は `frontend: {}`（入口のあるユースケースなら、バックエンドへ渡す口 `frontend: { handOverToBackend: createHandOverToBackend(context.backend) }`）を渡し、バックエンドの依存は `dependencies.ts` の `backendDependencies` から渡ります。behavior の `<Usecase>Dependencies` に項目を足すと、渡す所で止まります（書き忘れを止めるため）。

- **直し方**: フロントの項目は、フロントの choreography で渡します（`handOverToBackend` があれば、その隣に）。バックエンドの依存は、`backendDependencies` に `<ドメイン>: { <ユースケース>: { … } }` を足します。

### 振る舞いの試験で、道筋ごとに、アクターやバックエンドの状態を変えたい

試験の骨組みのアクターの置き物は、その道筋を流せる人です: 初めのシーンを始められる人（`todo("アクター（authenticatedUser）")`）か、権限で断られる道筋では、断られる人（`todo("アクター（nobody）")`。あとのシーンでだけ断られる道筋は `todo("アクター（authenticatedUser。<シーン> では nobody として断られる）")`）。`dependencies.ts` の依存は、同じファイルの試験の間で共有されます。

- **直し方**: 試験の支えの 3 つめの引数（`ScenarioOptions`）を使います。サインインしていない人が断られる道筋は、アクターを `new Nobody()` に、バックエンドでだけ断られる道筋は `{ backendActor: new Nobody() }`、違う状態が要る道筋は `{ backend: createBackendChoreographies({ <ドメイン>: { <ユースケース>: { … } } }) }`（`backend/choreographies.generated.ts`）にします。

### 言語（`language`）を途中で変えると、前の雛形の注釈が日本語のまま

`scaffold` は、設定の `language` の言葉で注釈を書きますが、もうある雛形は書き換えないので、変える前に作った雛形の注釈は、そのままです（登録の表と、Java の生成物は、作り直します。`scaffold` を流すまで、`check` は古いと言います）。注釈は、書き埋めるときに消える所なので、そのまま進めてかまいません。

### Java の入口で、来た値の形が悪いとき、実行が例外で止まる

骨組みや見本の入口は、来た値を `raw.bookId().orElseThrow()` のように取り出します。値が無ければ、ここで例外（`NoSuchElementException`）が出ます。

- **起きること**: 実行の仕組み（robustive-java）は、振る舞いの投げた例外を、投げ直さずに、失敗の結果にします。入口（`validateEntry`）の中の例外も同じで、`interactedBy` は `InteractResult.Failure`（理由は `FailureReason.BehaviorThrew`。もとの例外を持つ）を返します。権限は確かめず、通った並びは空です。この理由は、ふつう、500 として扱います（応答の番号を決めるのは、プロダクトの入口の側）。利用者には、何が悪かったかが伝わりません。
- **直し方**: 入力の誤りを、利用者に見せる応答にしたいなら、次のようにします。
  1. 定義に、入力エラーのゴール（例: `入力が正しくない場合_フロントエンドは入力の誤りを伝える`）と、入口のシーンからそのゴールへの `@next` を足します。

  ```ts
  basics: {
    /**
     * @next 入力が正しくない場合_フロントエンドは入力の誤りを伝える
     * @next 貸し出し中の場合_バックエンドは予約を受け付ける
     * @next フロントエンドは貸し出しを表示する
     */
    バックエンドは貸し出しを記録する: withValues<{ bookId: BookId }>()
  },
  // …
  goals: {
    入力が正しくない場合_フロントエンドは入力の誤りを伝える: empty,
    // …
  }
  ```

  2. `scaffold` で、生成物を作り直します（もうある振る舞いは、書き換えません）。
  3. 入口で、形が悪いときに、そのゴールを返します。入口がゴールを返してよいのは、来た値の形が悪いときだけです（`rules/java.md` の決まり 9）。入口がゴールを返すと、実行は、権限を確かめずに、そのゴールで終わります（成功の結果）。

  ```java
  import static example.library.implementation.behaviors.lending.BorrowBookDelegate.just;
  import static example.library.implementation.behaviors.lending.BorrowBookDelegate.withStatus;

  import java.util.Optional;

  // …

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
            入口の値_バックエンドは貸し出しを記録する raw) {
          Optional<String> bookId = raw.bookId();
          if (bookId.isEmpty()) {
            // 形が悪い: 入力エラーのゴールを、応答の状態の番号を添えて返す（規約の決まり 9）
            return withStatus(
                new BorrowBook.Goals.入力が正しくない場合_フロントエンドは入力の誤りを伝える(), 400);
          }
          return just(new BorrowBook.Basics.バックエンドは貸し出しを記録する(new BookId(bookId.get())));
        }
      };
  ```

### 自前の unique symbol の印で、scaffold が止まる

バックエンドが Java のとき、`{ readonly accountId: AccountId } & { readonly [accountReadMark]: true }`（`declare const accountReadMark: unique symbol`）のような型があると、`scaffold` が `the field [accountReadMark] has a symbol key, which cannot be turned into Java; write evidence types with Evidence<…> from @robustive/robustive-harness-ts (…)` と言って止まります。

- **直し方**: 型を `Evidence<…>` で書き直します（`import type { Evidence } from "@robustive/robustive-harness-ts"`。道具を依存に入れる）。`declare const …: unique symbol` の行は、消します。ほかの証拠に印を足す型（`AccountReadAccess & { readonly [accountWriteMark]: true }`）は、`AccountReadAccess & Evidence<"AccountWrite">` にします。そのあと、`scaffold` を流し直します（[証拠の型](#証拠の型evidence)）。

## まだ決まっていないこと

まだ決まっていないこと（エディタの配り方、`gen:code` の細かい所、ユースケースをまたぐつながりを図に出すか、など）は、[docs/SPEC.md](docs/SPEC.md) の 10 節にあります。

## ライセンス

Apache License 2.0 です。[LICENSE.txt](LICENSE.txt) を見てください。
