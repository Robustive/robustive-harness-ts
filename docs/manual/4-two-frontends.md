# 導入マニュアル 4: フロントが TypeScript の A と B の 2 つ、バックエンドが Java。親のリポジトリが、3 つを git のサブモジュールで持つ

最終更新: 2026-12-26（道具の直しに合わせて、通し直した）

フロントを 2 つ（`frontend-a`、`frontend-b`。どちらも Vite と Vue の TypeScript）、バックエンドを 1 つ（`backend`。Java と Spring Boot）に分け、親のフォルダが、設定と定義を持つ形です。robustive を入れて、アクターを 6 つにし、ユースケースを 1 つ足し、子のリポジトリごとに GitHub Actions の CI を置くところまでを、順に書きます。

この文書で使う、道具の言葉:

- **定義**: ユースケースを書いた TypeScript のファイル（Robustive-ts の Scenes と、`Scenario` を継ぐクラス）。正はここです。図と雛形は、ここから作ります。
- **約束の根**: 定義、中立の形、図を置くフォルダ（ここでは `usecase-contract/`）。親のリポジトリの中にあります。フロントとバックエンドの間の約束が、1 か所にそろいます。
- **中立の形**: 定義を、言語によらない JSON にしたもの（`usecase-contract/scenes.json`）。Java のコードは、ここから作ります。
- **道具が持つ層**: `robustive scaffold` が毎回作り直す Java（`backend/*/src/generated/java` の下）と、生成の表（`*.generated.ts`）。手で直しません。
- **手で書く層**: Java の振る舞い（`<Usecase>Behavior`）と試験、TypeScript の behavior と choreography と試験。`scaffold` は、無いときだけ骨組みを作ります。
- **Usecase API**: Java のバックエンドの入口。`POST /api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}` を受けて、ユースケースを流します。
- **コーディネーター**: 親のフォルダで、定義を書き、書き換える命令（`scaffold`、`visualize`、`update`、`rules sync`）を流す人かエージェント。
- **`check --project <名前>`**: その側（フロントかバックエンド）の書く所だけを言う `check`。終わりの番号は、その側の検査だけで決まります。
- **フロントの持ち物**: 定義の `static authorizations` に、そのフロントの種別（設定の `projects.frontend` に並べたもの）が鍵として書かれたユースケース。雛形と図は、持ち物のフロントにだけできます。

## 1. できあがる形

リポジトリは 4 つです。親が、3 つの子をサブモジュールとして持ちます。

```text
memo/                              ← 親のリポジトリ
├── .gitmodules                    ← 子 3 つ（frontend-a、frontend-b、backend）
├── .gitignore                     ← node_modules/
├── .claude/                       ← 親の規約の写し（定義の書き方）とスキル（道具が持つ）
├── CLAUDE.md                      ← 印の間の節は道具が持つ（コーディネーターの役目）
├── robustive.config.ts            ← 道具の設定（projects に、3 つの根と、フロントごとのアクターの種別）
├── package.json, package-lock.json   ← 道具と @robustive/robustive-ts は、ここにだけ入れる
├── usecase-contract/              ← 約束の根（親のリポジトリの中）
│   ├── scenes.json                ← 中立の形（道具が作る）
│   ├── diagrams/                  ← 図と目次（道具が作る）。持ち物のフロントごとのフォルダに分かれる
│   └── src/domain/
│       ├── actors/index.ts        ← アクター（6 つ）
│       └── usecases/
│           ├── signIn.generated.ts   ← サインインする前とあとの種別の対（道具が作る）
│           └── memo/addMemo.ts, addMemo.endpoints.ts   ← 定義と入口の型
├── frontend-a/                    ← 子のリポジトリ（サブモジュール）。Vite の vue-ts
│   ├── .github/workflows/ci.yml
│   ├── CLAUDE.md, .claude/        ← フロントの節、実装の規約の写し、スキル（道具が持つ）
│   ├── package.json               ← Vite の依存と vitest。@robustive/robustive-ts は入れない
│   ├── tsconfig.app.json          ← include に ../usecase-contract/src/**/*.ts を足す
│   ├── scripts/roundTrip.ts       ← 動いている Java へ 1 往復する確かめ（Node から）
│   └── src/
│       ├── App.vue                ← 画面。addMemo を始める
│       └── implementation/        ← behavior、choreography、届け口（httpBackendPort.ts）、試験
├── frontend-b/                    ← 子のリポジトリ（サブモジュール）。A と同じ形
└── backend/                       ← 子のリポジトリ（サブモジュール）。Gradle（rootProject.name は backend）
    ├── .github/workflows/ci.yml
    ├── CLAUDE.md, .claude/        ← バックエンドの節、Java の規約の写し、スキル（道具が持つ）
    ├── gradlew, gradle/wrapper/   ← gradle wrapper で作る
    ├── domain/                    ← AppActor.java（手で書く）と、道具が持つ層
    └── implementation/            ← 振る舞い、Usecase API、ActorResolver、依存の組み立て
```

だれが何を書くか:

| だれ | どこで | 書くもの |
| --- | --- | --- |
| コーディネーター | 親 | 設定、アクター（`usecase-contract/src/domain/actors`）、定義、入口の型。`scaffold`、`visualize`、`update`、`rules sync` を流す |
| フロント A の担当 | `frontend-a/` | behavior のフロントのシーン、choreography、画面、試験 |
| フロント B の担当 | `frontend-b/` | 同じ（B の持ち物のユースケースだけ） |
| バックエンドの担当 | `backend/` | `AppActor.java`、`ActorResolver`、振る舞い（`<Usecase>Behavior.java`）と試験、`BackendDependencies.java`、依存の実装 |
| 道具 | どこでも | 生成の表、中立の形、Java の道具が持つ層、図、規約の写し、スキル、`CLAUDE.md` の印の間 |

アクターは 6 つです。フロントごとに、始めるアクターの種別が違います。

| 種別 | 図の名前 | どこから始めるか | サインイン |
| --- | --- | --- | --- |
| `nobody` | だれでもない人 | フロント A | していない（サインインすると `authenticatedUser`） |
| `authenticatedUser` | サインインした人 | フロント A | した |
| `signedOutUser` | B のサインインしていない人 | フロント B | していない（サインインすると `signedInUser`） |
| `signedInUser` | B のサインインした人 | フロント B | した |
| `service` | サービス | どのフロントでもない（定期の仕事など、画面の外） | － |
| `agent` | エージェント | どのフロントでもない（MCP などの入口から、バックエンドのシーンを直に始める） | － |

## 2. 前提と、確かめた範囲

確かめた版:

| もの | 版 |
| --- | --- |
| robustive-harness-ts（`@robustive/robustive-harness-ts`） | 0.3.0 以上（まだ出ていません。手元では、出す前の版の束で確かめました） |
| `@robustive/robustive-ts` | 1.5.0（`init` が `^1.5.0` を書く） |
| Node | 24.20.0（20 以上が要ります。CI は 22） |
| npm | 11.19.0 |
| create-vite | 9.4.2（Vite 8.4、Vue 3.5、TypeScript 6.0、vue-tsc 3.4） |
| 親の TypeScript と vitest | 5.9.3、5.1.2（`init` が書く `^5.9.0`、`^5.1.0`） |
| JDK | 25.0.5.1 |
| Gradle | 9.9.4（`gradle wrapper` で wrapper を作る） |
| Spring Boot、robustive-java | 4.2.0、`io.github.robustive:robustive-java:0.1.0`（`init` が置く Gradle の設定のまま） |
| git | 2.54.0 |

確かめた範囲:

- **通したもの（手元）**: この文書の命令を、新しいフォルダで、上から順に全部流しました。`init --projects`、アクターの変更、`rules sync`、`scaffold`、`visualize`、`update`、`check`（全体と、`--project` の 3 つ）、型の検査（`vue-tsc -b`）、vitest、`vite build`、`gradle wrapper`、`./gradlew build`、サーバを起こして Node から 1 往復と `curl`。7.10 節の「B も始められるようにする」も、9.6 節の枝の形で、全部流しました（サーバへの `curl` と、B の届け口からの 1 往復を含む）。
- **GitHub の代わり**: 手元の bare リポジトリ（`git init --bare`）4 つを、リモートにしました。子を先に push、親で `git submodule add` を 3 回、親を push。新しい人の `git clone --recurse-submodules` から、`check --strict` が 0 になるまで。
- **CI**: 3 つの `ci.yml` の `run:` の命令を、新しく取り出したフォルダで、同じ順に全部流しました（9.5 節、9.6 節）。`actions/checkout`、`actions/setup-node`、`actions/setup-java`、`gradle/actions/setup-gradle` は、git の命令と手元の Node、JDK で代えました。YAML は、js-yaml で読めることを見ました。
- **通していないもの**: GitHub にリポジトリを作ること、GitHub への push、GitHub Actions そのもの、非公開のリポジトリを読むトークン、ブラウザでの画面の確かめ（Vite の開発サーバから Java へ。7.9 節の終わり）。

## 3. スケルトンを作る（Vite）

親のフォルダを作り、その中に、Vite の `vue-ts` のスケルトンを 2 つ作ります。親には `package.json` だけを置きます（道具を入れるため）。

```bash
mkdir memo && cd memo
npm init -y
CI=1 npm create vite@latest frontend-a -- --template vue-ts --no-interactive
CI=1 npm create vite@latest frontend-b -- --template vue-ts --no-interactive
```

```text
◇  Scaffolding project in …/memo/frontend-a...
│
└  Done. Now run:
```

できたフロントには、`package.json`、`tsconfig.json`（参照だけの形）、`tsconfig.app.json`、`tsconfig.node.json`、`vite.config.ts`、`src/` があります。ここでは、まだ `npm install` しません（`init` のあとに入れます）。

## 4. robustive を入れて、`init`

親で、道具を入れ、分けた形で `init` を流します。フロントの名前を 2 つ並べます。

```bash
# 親（memo/）で
npm install -D @robustive/robustive-harness-ts
npx robustive init --projects --frontend frontend-a,frontend-b --lang ja --base-package com.example.memo
```

出力（抜き書き）:

```text
# init

[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0)
[gen]: robustive.config.ts
[gen]: .claude/rules/robustive-definitions.md
…
[gen]: usecase-contract/src/domain/actors/index.ts
…
[gen]: usecase-contract/src/domain/usecases/signIn.generated.ts
…
[exists]: frontend-a/tsconfig.json
[gen]: frontend-a/src/implementation/frontend-shared/choreographies.generated.ts
…
[gen]: frontend-a/src/implementation/frontend-shared/httpBackendPort.ts
…
[exists]: frontend-b/tsconfig.json
…
[gen]: backend/domain/src/main/java/com/example/memo/domain/actors/AppActor.java
…
[gen]: backend/CLAUDE.md

[gen] 70, [rewrite] 1, [exists] 2
[INFO]: Run "npm install" to install the added dependencies
[INFO]: the dependencies are installed only in this folder; usecase-contract, frontend-a, frontend-b, backend read @robustive/robustive-ts from its node_modules (do not install them in a child folder: two copies make the types disagree)
[INFO]: robustive does not run git; run "git init" in this folder (the parent, which keeps the contract folder), and make frontend-a, frontend-b, backend separate repositories added to it as submodules ("git submodule add <URL> <folder>")
[INFO]: robustive.config.ts lists every actor kind for each frontend in projects.frontend; change it to the kinds each frontend serves
[INFO]: build the backend with "gradle build" in backend (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too
[INFO]: when you add a use case, add its dependencies to backend/implementation/src/main/java/com/example/memo/implementation/backend/BackendDependencies.java (the Java compiler stops until you do)
[INFO]: frontend-a/tsconfig.json exists; make sure its "include" (or that of a tsconfig it references) covers usecase-contract/src
[INFO]: frontend-b/tsconfig.json exists; make sure its "include" (or that of a tsconfig it references) covers usecase-contract/src
```

終わりの 2 行の `[INFO]` は、フロントごとに 1 行です。Vite のスケルトンが `tsconfig.json` を持っているので、`init` は触らず（`[exists]`）、`include` を確かめるように言います（4.1 節で直します）。

依存を入れます。親に 1 度、フロントごとに 1 度（Vite の依存）です。

```bash
# 親で
npm install
(cd frontend-a && npm install)
(cd frontend-b && npm install)
```

### 4.1 Vite のスケルトンと、`init` の置くものを合わせる

Vite の `tsconfig.json` は、参照だけの形（`files: []` と `references`）で、そのまま使えます。型の検査は `vue-tsc -b` で流します（`tsc` は `.vue` を読みません）。

**直す所 1: `tsconfig.app.json` の `include` に、約束の根を足す**（フロントごと）。`init` の `[INFO]`（`make sure its "include" … covers usecase-contract/src`）が言う所です。`init` が新しく作る `tsconfig.json` も、`include` に約束の根の `src` を入れます。

```json
  "include": ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue", "../usecase-contract/src/**/*.ts"]
```

`frontend-a/tsconfig.app.json` と `frontend-b/tsconfig.app.json` の、ほかの行は Vite のままです。Vite の厳しめの設定（`noUnusedLocals`、`erasableSyntaxOnly` など）でも、約束の根のファイルと、`init` の土台は通りました。

**直す所 2: フロントの `package.json`**。試験の道具 `vitest` を、フロントにも入れ、`scripts` に 2 つ足します（CI で使います）。

```bash
# frontend-a と frontend-b で、それぞれ
npm install -D vitest@^5.1.0
npm pkg set scripts.test="vitest run --passWithNoTests" scripts.typecheck="vue-tsc -b"
```

- `--passWithNoTests`: 試験のファイルが 1 つも無いと、`vitest run` は 1 で終わります。ユースケースを足す前でも、持ち物のユースケースが無いフロント（7.6 節の B）でも通るように付けます。
- **`@robustive/robustive-ts` は、フロントに入れません。** 定義とフロントのコードは、上へ辿って、親の `node_modules` のものを読みます。フロントにも入れると写しが 2 つになり、型の検査は通るのに、ビルドと試験でだけクラスが別物になります（README の「依存の注意」）。
- 親の `package.json` の `scripts.test`（`npm init` の置き物）は、`init --projects` が触りません。親では試験を流さないので、そのままにします。

## 5. アクターを 4 つにする（このパターンは、B の 2 つを足して 6 つ）

`init` は、どのフロントにも `nobody` と `authenticatedUser` を仮に並べます（`[INFO]: robustive.config.ts lists every actor kind for each frontend …`）。フロントごとの種別に直し、`service` と `agent` を足します。アクターを足すときは、種別、クラス、`Actor`、設定の `subjects.actors` の 4 か所を直します（親の `.claude/rules/robustive-definitions.md` の決まり 6）。バックエンドが Java なので、`AppActor.java` も直します。

### 5.1 設定（`robustive.config.ts`）

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  projects: {
    frontend: {
      "frontend-a": ["nobody", "authenticatedUser"],
      "frontend-b": ["signedOutUser", "signedInUser"]
    },
    backend: "backend",
    contract: "usecase-contract"
  },
  architecture: "client-server",
  subjects: {
    actors: {
      nobody: { name: "だれでもない人", signsInAs: "authenticatedUser" },
      authenticatedUser: "サインインした人",
      signedOutUser: { name: "B のサインインしていない人", signsInAs: "signedInUser" },
      signedInUser: "B のサインインした人",
      service: "サービス",
      agent: "エージェント"
    }
  },
  code: { backend: "java", java: { basePackage: "com.example.memo" } },
  rules: {}
})
```

- `projects.frontend` は、**フロントの根 → そのフロントのアクターの種別の並び**です。仮置きの `"frontend-b": ["nobody", "authenticatedUser"]` を、B の種別に直しました。ここに並べた種別は、`subjects.actors` の表にあれば、まだどの定義にも出ていなくても、誤りになりません。
- `subjects.actors` の値は、図の名前（文字）か、物 `{ name, signsInAs }` です。**`signsInAs` を書いた種別が、サインインしていない人**で、値は、サインインすると、なる種別です。ここでは `nobody` → `authenticatedUser`、`signedOutUser` → `signedInUser`。サインインしていない人が種別で断られると 401 になり、行き先のゴール（7.4 節、7.5 節）があれば、そこへ行きます。ほかの種別は 403 です。
- `service` と `agent` は、どのフロントにも並べません（フロントを持たないアクター）。`subjects.actors` の表には書きます（図の名前と、Java の `ActorKind` の種別になります）。
- 図の名前は、表の値です。同じ値を 2 つの種別に付けると、図で見分けられないので、B の種別には「B の」を付けました。

### 5.2 TypeScript のアクター（`usecase-contract/src/domain/actors/index.ts`）

`init` の置いたファイルに、`SignedOutUser`、`SignedInUser`、`Service`、`Agent` を足します。

```ts
import { AbstractActor } from "@robustive/robustive-ts"
import { signIn } from "../usecases/signIn.generated"

/**
 * アクターの種別（Scenario のクラスの `static authorizations` の鍵）。種別を足すときは、ここと、下のクラスと
 * `Actor` に足す
 */
export const ActorKind = {
  nobody: "nobody",
  authenticatedUser: "authenticatedUser",
  signedOutUser: "signedOutUser",
  signedInUser: "signedInUser",
  service: "service",
  agent: "agent"
} as const

export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]

/** フロント A の、サインインしていない人 */
export class Nobody extends AbstractActor<null, ActorKind> {
  readonly kind = ActorKind.nobody

  constructor() {
    super(null)
  }
}

/** サインインした人が持つもの（中身は、プロダクトが決める） */
export type Account = { readonly id: string }

/** フロント A の、サインインした人 */
export class AuthenticatedUser extends AbstractActor<Account, ActorKind> {
  readonly kind = ActorKind.authenticatedUser
  readonly account: Account

  constructor(account: Account) {
    super(account)
    this.account = account
  }
}

/** フロント B の、サインインしていない人 */
export class SignedOutUser extends AbstractActor<null, ActorKind> {
  readonly kind = ActorKind.signedOutUser

  constructor() {
    super(null)
  }
}

/** フロント B の、サインインした人 */
export class SignedInUser extends AbstractActor<Account, ActorKind> {
  readonly kind = ActorKind.signedInUser
  readonly account: Account

  constructor(account: Account) {
    super(account)
    this.account = account
  }
}

/** サービス（定期の仕事など、画面の外から始める） */
export class Service extends AbstractActor<null, ActorKind> {
  readonly kind = ActorKind.service

  constructor() {
    super(null)
  }
}

/** エージェントが持つもの（中身は、プロダクトが決める） */
export type AgentIdentity = { readonly id: string }

/** エージェント（MCP などの入口から、バックエンドのシーンを直に始める） */
export class Agent extends AbstractActor<AgentIdentity, ActorKind> {
  readonly kind = ActorKind.agent
  readonly identity: AgentIdentity

  constructor(identity: AgentIdentity) {
    super(identity)
    this.identity = identity
  }
}

/** ユースケースを始めるもの */
export type Actor = Nobody | AuthenticatedUser | SignedOutUser | SignedInUser | Service | Agent

export const isNobody = (actor: Actor): actor is Nobody => actor.kind === ActorKind.nobody

export const isAuthenticatedUser = (actor: Actor): actor is AuthenticatedUser =>
  actor.kind === ActorKind.authenticatedUser

/**
 * サインインしていない人か（種別が、サインインの対の表 `signIn` の鍵にある。表は、設定の `subjects.actors` の
 * `signsInAs` から道具が作る）。断られたら 401 で、行き先のゴールへ
 */
export const isUnauthenticated = (actor: Actor): boolean =>
  Object.prototype.hasOwnProperty.call(signIn, actor.kind)
```

`isUnauthenticated` は、消しません。フロントの土台（`shared/endpoints.ts` の `actorRefusalOf`、`shared/scenarioDelegate.ts` の `unauthorized`）が、これを読みます。`signIn`（`usecase-contract/src/domain/usecases/signIn.generated.ts`）は、設定の `signsInAs` から、`scaffold` が作ります（5.3 節）。なので、B のサインインしていない人のために、土台を手で直す所はありません。

### 5.3 規約の節と、道具が持つ表を作り直す

設定を変えたら、親で `rules sync` と `scaffold` を流します。

```bash
# 親で
npx robustive rules sync
npx robustive scaffold
```

```text
…
[rewrite]: CLAUDE.md
[exists]: frontend-a/CLAUDE.md
[rewrite]: frontend-b/CLAUDE.md
[exists]: backend/CLAUDE.md
```

```text
[INFO]: no use case definitions yet (usecase-contract/src/domain/usecases)
…
# Registry

[exists]: usecase-contract/src/domain/usecases/requirements.generated.ts
[rewrite]: usecase-contract/src/domain/usecases/signIn.generated.ts
…
# backend: Java

(shared)
…
      [gen]: backend/domain/src/generated/java/com/example/memo/domain/actors/ActorKind.java
…
[gen] 1, [exists] 4, [delete] 0, [scaffold] 0
```

- `rules sync` は、親の `CLAUDE.md` の表（フロントごとのアクターの種別）と、`frontend-b/CLAUDE.md` の節（「このフロントのアクターの種別は `signedOutUser`、`signedInUser`」）を書き換えます。
- `scaffold` は、`signIn.generated.ts` と、Java の `ActorKind` を、設定の表で作り直します（定義がまだ無いので、ほかは作りません）。

```ts
// usecase-contract/src/domain/usecases/signIn.generated.ts（道具が作る）
/** サインインしていない人の種別 → サインインしたあとの種別（設定の subjects.actors の signsInAs） */
export const signIn = {
  nobody: ["authenticatedUser"],
  signedOutUser: ["signedInUser"]
} as const
```

```java
// backend/domain/src/generated/java/com/example/memo/domain/actors/ActorKind.java（道具が作る。抜き書き）
public enum ActorKind {
  nobody,
  authenticatedUser,
  signedOutUser,
  signedInUser,
  service,
  agent;

  /** サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401） */
  public boolean unauthenticated() {
    return this == nobody || this == signedOutUser;
  }
}
```

`init` の置いた Java の `ActorRefusal.of`（種別で断ったときの 401 と 403）は、`actor.kind() instanceof ActorKind kind && kind.unauthenticated()` を読みます。手で直す所はありません。定数の並びは、定義の `static authorizations` に出る順で変わります（定義を足すと、作り直されます）。

### 5.4 Java のアクター（`backend/domain/src/main/java/com/example/memo/domain/actors/AppActor.java`）

種別ごとに record を 1 つ。サインインしていない人とサービスは、名義を持ちません。

```java
package com.example.memo.domain.actors;

import io.github.robustive.Actor;
import java.util.Objects;

/** アクター（手で書く所。プロダクトのアクター）。{@code kind()} で、道具が作る {@link ActorKind} を返す */
public sealed interface AppActor extends Actor {

  /** フロント A の、サインインしていない人 */
  record Nobody() implements AppActor {
    @Override
    public ActorKind kind() {
      return ActorKind.nobody;
    }
  }

  /** フロント A の、サインインした人（{@code id} は、名義） */
  record AuthenticatedUser(String id) implements AppActor {
    public AuthenticatedUser {
      Objects.requireNonNull(id, "id");
    }

    @Override
    public ActorKind kind() {
      return ActorKind.authenticatedUser;
    }
  }

  /** フロント B の、サインインしていない人 */
  record SignedOutUser() implements AppActor {
    @Override
    public ActorKind kind() {
      return ActorKind.signedOutUser;
    }
  }

  /** フロント B の、サインインした人（{@code id} は、名義） */
  record SignedInUser(String id) implements AppActor {
    public SignedInUser {
      Objects.requireNonNull(id, "id");
    }

    @Override
    public ActorKind kind() {
      return ActorKind.signedInUser;
    }
  }

  /** サービス（定期の仕事など、画面の外から始める） */
  record Service() implements AppActor {
    @Override
    public ActorKind kind() {
      return ActorKind.service;
    }
  }

  /** エージェント（MCP などの入口から、バックエンドのシーンを直に始める。{@code id} は、名義） */
  record Agent(String id) implements AppActor {
    public Agent {
      Objects.requireNonNull(id, "id");
    }

    @Override
    public ActorKind kind() {
      return ActorKind.agent;
    }
  }
}
```

### 5.5 `ActorResolver` を置き換える

`init` の置く `Application` は、いつも `new AppActor.Nobody()` を返す仮の `ActorResolver` を持ちます。自分の `ActorResolver` を部品（`@Component`）として足せば、置き換わります（`@ConditionalOnMissingBean`）。ここでは、見出しのトークンで決める最小の例を置きます。本当の認証（セッション、署名つきのトークン）に、あとで置き換えます。

`backend/implementation/src/main/java/com/example/memo/implementation/backend/HeaderActorResolver.java`:

```java
package com.example.memo.implementation.backend;

import com.example.memo.domain.actors.AppActor;
import io.github.robustive.Actor;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;

/**
 * 見出しのトークンで、アクターを決める（最小の例。本当の認証に置き換える）。
 *
 * <p>{@code Authorization: Bearer <種別>:<id>}。種別は {@code a}（フロント A の人）、{@code b}（フロント B の人）、
 * {@code agent}（エージェント）。見出しが無いときは、{@code X-Frontend: b} ならフロント B の、サインインしていない人。
 * ほかは、フロント A の、サインインしていない人
 */
@Component
class HeaderActorResolver implements ActorResolver {

  @Override
  public Actor resolve(HttpServletRequest request) {
    String header = request.getHeader("Authorization");
    if (header != null && header.startsWith("Bearer ")) {
      String token = header.substring("Bearer ".length());
      int colon = token.indexOf(':');
      if (colon > 0 && colon < token.length() - 1) {
        String kind = token.substring(0, colon);
        String id = token.substring(colon + 1);
        switch (kind) {
          case "a":
            return new AppActor.AuthenticatedUser(id);
          case "b":
            return new AppActor.SignedInUser(id);
          case "agent":
            return new AppActor.Agent(id);
          default:
            break;
        }
      }
    }
    return "b".equals(request.getHeader("X-Frontend"))
        ? new AppActor.SignedOutUser()
        : new AppActor.Nobody();
  }
}
```

### 5.6 `service` と `agent` が始めるユースケース

この文書では足しません。足すときは、定義の `static authorizations` に、その鍵（`service`、`agent`）で、始められるシーンを並べます。エージェントが主語のシーンを、バックエンドの入口にする書き方は、親の `.claude/rules/robustive-definitions.md` の決まり 9（「バックエンドの中で動くアクターが主語のシーンも入口にできる」）と、README の「画面の外の入口（--entry）」にあります。

どのフロントの種別も並ばないユースケース（`service` か `agent` だけが始めるもの）は、TypeScript の雛形が作られず、図は `usecase-contract/diagrams/backend/…`（バックエンドの根の終わりのフォルダの名前）に出ます（`check` の見出しは `# backend: backend`）。この節の形（`service` と `agent` が、どの定義にも出ていない）でも、`check` は誤りと言いません。

## 6. ここまでを確かめる

```bash
# 親で
npx robustive check
```

```text
[INFO]: no use case definitions yet (usecase-contract/src/domain/usecases)
[ok]: frontend-a/.claude/rules/robustive-typescript.md
…
[ok]: backend/CLAUDE.md
[ok]: usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons
```

終わりの番号は 0 です。

```bash
# フロントごとに
(cd frontend-a && npm run typecheck && npm test)
(cd frontend-b && npm run typecheck && npm test)
```

型の検査は、何も言わずに 0 で終わります。試験は、まだ 0 件です（`--passWithNoTests` で 0。`No test files found, exiting with code 0`）。

Java は、バックエンドのフォルダで、wrapper を作ってから、ビルドします。`init` は wrapper を置きません（バイナリを含むため）。手元に Gradle が要るのは、この 1 度だけです。

```bash
# backend/ で
gradle wrapper
./gradlew build
```

```text
> Task :implementation:build

BUILD SUCCESSFUL in 5s
```

## 7. ユースケースを 1 つ足す

足すのは、メモを足すユースケース `memo.addMemo` です。始められるのは、フロント A のサインインした人（`authenticatedUser`）だけです。B には、このユースケースの書く所がありません（7.6 節）。B も始められるようにする変更は、7.10 節で流します。

順は、コーディネーターのスキル（親の `.claude/skills/robustive/add-usecase.md`）のとおり、**定義を先に**です: コーディネーターが定義を書き、図と雛形を作る → それぞれの側（A、バックエンド）が、自分の書く所を `check --project` で知って、埋める → コーディネーターが図を作り直し、全体の `check`。この節では、まだリポジトリが無いので、フォルダの中で進めます。リポジトリを置いたあとの変更（枝と PR を使う形）は、9.6 節で、実際に流した例を書きます。

### 7.1 定義を書く（コーディネーター）

`usecase-contract/src/domain/usecases/memo/addMemo.ts`:

```ts
import {
  type Authorizations,
  empty,
  Scenario,
  type Scenes,
  withValues
} from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/**
 * usecase: メモを足す（`memo.addMemo`）。フロント A のサインインした人だけが書ける
 */
export const AddMemoScenes = {
  basics: {
    /** @next サインインしていない場合_フロントエンドはサインインを求める */
    ユーザはメモを書く: withValues<{ title: string; body: string }>(),
    /**
     * @next フロントエンドはメモを一覧に足す
     * @next サインインしていない場合_フロントエンドはサインインを求める
     */
    バックエンドはメモを保存する: withValues<{ title: string; body: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドはメモを一覧に足す: withValues<{ id: string; title: string }>(),
    サインインしていない場合_フロントエンドはサインインを求める: empty
  }
} satisfies Scenes
export type AddMemoScenes = typeof AddMemoScenes

export class AddMemoScenario extends Scenario<AddMemoScenes, ResponseDirective> {
  static readonly scenes = AddMemoScenes
  /** フロント A のサインインした人だけが、画面から始め、バックエンドが受ける。書いていない種別は、始められない */
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを保存する"] }
  } satisfies Authorizations<AddMemoScenes, ActorKind>
}
```

- 入口は `バックエンドはメモを保存する`（主語がバックエンドで、`static authorizations` に並ぶシーン）。
- 成功のゴール `フロントエンドはメモを一覧に足す` は、条件なしの名前です。基本コースの続きなので、図では、緑の線（基本コース）がゴールまでつながります。サインインのゴールは、条件つき（`サインインしていない場合_`）です。1 つのシーンから出る条件なしの行き先は 1 つだけ、という決まり（決まり 4）に合います。
- **`static authorizations` には、始められる種別だけを書きます。** `nobody`、`signedOutUser`、`signedInUser` は書きません（`nobody: {}` のような空の並びは、書かないのと同じで、そのフロントの持ち物にもなりません）。B の種別が 1 つも無いので、`addMemo` は A だけの持ち物です。

### 7.2 図を作る（コーディネーター）

```bash
# 親で
npx robustive visualize usecase-contract/src/domain/usecases/memo/addMemo.ts
```

```text
# frontend: frontend-a

[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
memo
  └─ addMemo
        [gen]: usecase-contract/diagrams/frontend-a/memo/addMemo.robustive.svg

[gen] 1, [exists] 0
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
[gen]: usecase-contract/diagrams/frontend-a/memo/README.md
[gen]: usecase-contract/diagrams/frontend-a/README.md
[gen]: usecase-contract/diagrams/README.md
```

- 図は、A のフォルダ（`usecase-contract/diagrams/frontend-a/`）にだけ出ます。`usecase-contract/diagrams/frontend-b/` は、できません（B の持ち物が無いため）。図のアクターは「サインインした人」です。
- `operations with no call site`: 画面（`App.vue`）から、まだ呼んでいない、という知らせです。図では、赤い「呼び出し箇所なし」のバウンダリになります。画面を作る前は、許します。
- `"Views" is not found`: 画面の一覧がまだ無い、という知らせです。画面がまだ無い間は、気にしなくてかまいません。
- 図（`.robustive.svg`）を、人が見て、流れを確かめます。中身を文で読むときは、`npx robustive show usecase-contract/diagrams/frontend-a/memo/addMemo.robustive.svg`（図のファイルだけを渡します。目次の `README.md` を渡すと 1 です）。

### 7.3 雛形を作る（コーディネーター）

```bash
# 親で
npx robustive scaffold
```

```text
# frontend: TypeScript

memo
  └─ addMemo
        [gen]: usecase-contract/src/domain/usecases/memo/addMemo.endpoints.ts
        [gen]: frontend-a/src/implementation/shared/behaviors/memo/addMemo.behavior.ts
        [gen]: frontend-a/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts
        [gen]: frontend-a/src/implementation/test/frontend-shared/addMemo.spec.ts

[gen] 4, [exists] 0, [missing] 0

# Registry

[rewrite]: usecase-contract/src/domain/usecases/requirements.generated.ts
[exists]: usecase-contract/src/domain/usecases/signIn.generated.ts
[rewrite]: frontend-a/src/implementation/frontend-shared/choreographies.generated.ts
[exists]: frontend-b/src/implementation/frontend-shared/choreographies.generated.ts

# Usecase API Contract

[rewrite]: usecase-contract/scenes.json

# backend: Java
…
memo
  └─ addMemo
        [gen]: backend/domain/src/generated/java/com/example/memo/domain/usecases/memo/AddMemoUsecase.java
        [gen]: backend/domain/src/generated/java/com/example/memo/domain/usecases/memo/AddMemoAuthorizer.java
        [gen]: backend/implementation/src/generated/java/com/example/memo/implementation/behaviors/memo/AddMemoDelegate.java
        [scaffold]: backend/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java
        [scaffold]: backend/implementation/src/test/java/com/example/memo/implementation/behaviors/memo/AddMemoBehaviorTest.java

[gen] 7, [exists] 1, [delete] 0, [scaffold] 2
```

- **B には、何も作りません。** B の登録の表（`frontend-b/src/implementation/frontend-shared/choreographies.generated.ts`）は `[exists]` で、空の形のままです:

  ```ts
  // robustive scaffold が作る。手で直さない（作り直すと、消える）

  /** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */
  export function createFrontendChoreographies() {
    return {}
  }
  ```

- 入口の型（`usecase-contract/src/domain/usecases/memo/addMemo.endpoints.ts`）は、雛形のままで合っています（入口は `バックエンドはメモを保存する`、来る値はシーンの値と同じ `title` と `body`）。

  ```ts
  import type { Endpoints } from "../endpoints"
  import { R } from ".."
  import type { AddMemoScenes } from "./addMemo"

  const { basics: EB } = R.memo.addMemo.keys

  /** 入口（バックエンドが外から受けるシーンと、来る値の形） */
  export type AddMemoEndpoints = Endpoints<
    AddMemoScenes,
    Pick<AddMemoScenes["basics"], typeof EB.バックエンドはメモを保存する>
  >
  ```

- 雛形の behavior のうち、バックエンドで動くシーンと入口のガワは、初めから `throw new Error("RunsInBackend: …")` で出ます。フロントは触りません（`check` は数えません）。

**それぞれの側の書く所**（3 つとも、相手を待たずに流せます）:

```bash
# 親で（子のフォルダからなら npx --prefix .. robustive check --config ../robustive.config.ts --project frontend-a）
npx robustive check --project frontend-a
npx robustive check --project frontend-b
npx robustive check --project backend
```

```text
# frontend: frontend-a

[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
memo
  └─ addMemo
        [unchanged]
        [pending]: basics/ユーザはメモを書く (frontend-a/src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: goals/フロントエンドはメモを一覧に足す (frontend-a/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)
        [pending]: goals/サインインしていない場合_フロントエンドはサインインを求める (frontend-a/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 3
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
[ok]: frontend-a/.claude/rules/robustive-typescript.md
[ok]: frontend-a/.claude/skills/robustive-frontend/
[ok]: frontend-a/CLAUDE.md
```

```text
[ok]: frontend-b/.claude/rules/robustive-typescript.md
[ok]: frontend-b/.claude/skills/robustive-frontend/
[ok]: frontend-b/CLAUDE.md
```

```text
# backend: backend

memo
  └─ addMemo
        [pending]: entry of basics/バックエンドはメモを保存する (backend/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java)
        [pending]: basics/バックエンドはメモを保存する (backend/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java)

[pending] 2
[ok]: usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons
…
```

3 つとも、終わりの番号は 0 です。`--strict` を付けると、A は 1（自分の `[pending]` 3 つ）、B は 0（持ち物のユースケースが 0。見出しも出ません）、バックエンドは 1（自分の `[pending]` 2 つ）です。数は、側ごとに重なりません（A の見方にバックエンドの `[pending]` は出ず、その逆も同じ）。

### 7.4 フロント A を埋める

behavior の、フロントのシーン（`frontend-a/src/implementation/shared/behaviors/memo/addMemo.behavior.ts`）。`ユーザはメモを書く` は、バックエンドへ渡します。サインインしていない人が断られたときの行き先（`unauthorized`）も書きます（雛形の注釈を外し、ゴールを選びます）。定義の `@next`（`ユーザはメモを書く` → `サインインしていない場合_…`）に合わせるためです。

```ts
import type { Actor } from "../../../../../../usecase-contract/src/domain/actors"
import { R } from "../../../../../../usecase-contract/src/domain/usecases"
import type {
  AddMemoScenario,
  AddMemoScenes
} from "../../../../../../usecase-contract/src/domain/usecases/memo/addMemo"
import type { AddMemoEndpoints } from "../../../../../../usecase-contract/src/domain/usecases/memo/addMemo.endpoints"
import type { WithEndpoints } from "../../endpoints"
import type { HandOverToBackend } from "../../handOverToBackend"
import type { Behavior, Scenario, UnauthorizedGoals } from "../../scenarioDelegate"

const { basics: EB } = R.memo.addMemo.keys

export type AddMemoDependencies = {
  frontend: { handOverToBackend: HandOverToBackend<AddMemoScenes, AddMemoEndpoints> }
  backend: Record<never, never>
}

export function createAddMemoBehavior({
  frontend
}: AddMemoDependencies): (
  actor: Actor,
  scenario: Scenario<AddMemoScenes>
) => WithEndpoints<
  Behavior<AddMemoScenes>,
  AddMemoScenes,
  AddMemoEndpoints,
  typeof AddMemoScenario.authorizations
> {
  const { basics: B } = R.memo.addMemo.keys

  // アクターから名義を取るシーンは、宣言で型を絞ってから取る（絞れなければ断る。entrypointsOf と entryRefusalOf は、入口の型と同じ所から読み込む）:
  //   if (!entrypointsOf(AddMemoScenario).basics[B.バックエンドはメモを保存する].canBeInteractedBy(actor)) return Promise.reject(entryRefusalOf(actor, B.バックエンドはメモを保存する))
  return (_actor: Actor, scenario: Scenario<AddMemoScenes>) => ({
    endpoints: {
      basics: {
        [EB.バックエンドはメモを保存する]: async () => {
          // バックエンド（Java）で動くシーン。ここには書かない
          throw new Error("RunsInBackend: memo.addMemo.endpoints.basics.バックエンドはメモを保存する")
        }
      }
    },
    [B.ユーザはメモを書く]: ({ title, body }) =>
      frontend.handOverToBackend(scenario.basics.バックエンドはメモを保存する({ title, body }), scenario),
    [B.バックエンドはメモを保存する]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: memo.addMemo.basics.バックエンドはメモを保存する")
    },
    unauthorized: {
      basics: {
        [B.ユーザはメモを書く]: () =>
          scenario.goals.サインインしていない場合_フロントエンドはサインインを求める(),
        [B.バックエンドはメモを保存する]: () =>
          scenario.goals.サインインしていない場合_フロントエンドはサインインを求める()
      }
    } satisfies UnauthorizedGoals<typeof AddMemoScenario.authorizations, AddMemoScenes>
  })
}
```

- `UnauthorizedGoals` の鍵は、サインインしたあとの種別（`signIn` の先。`authenticatedUser` と `signedInUser`）のどれかが始められるシーンの、ちょうど全部です。ここでは 2 つとも。
- 土台の `scenarioDelegate.ts` は、断られたアクターが `isUnauthenticated`（`signIn` の鍵の種別）のときだけ、この表のゴールで終えます。

画面の状態の置き場を、choreography が受けるもの（`frontend-a/src/implementation/frontend-shared/choreographies/context.ts`）に足します:

```ts
import type { BackendPort } from "../../shared/handOverToBackend"

/** メモの一覧の画面の状態（Vue の reactive で包んで渡す） */
export type MemoListState = {
  items: { id: string; title: string }[]
  signInRequired: boolean
}

/**
 * フロントの choreography が受けるもの（画面の側の道具）。状態の置き場（Vue の reactive、React の store など）を足すときは、
 * ここに足す
 */
export type FrontendChoreographyContext = {
  readonly backend: BackendPort
  readonly memos: MemoListState
}
```

choreography の goals（`frontend-a/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts`）。変えるのは `mutation` の中だけです:

```ts
  const mutation = (): Mutation<AddMemoScenes> => ({
    [G.フロントエンドはメモを一覧に足す]: ({ id, title }) => {
      context.memos.items.push({ id, title })
      context.memos.signInRequired = false
    },
    [G.サインインしていない場合_フロントエンドはサインインを求める]: () => {
      context.memos.signInRequired = true
    }
  })
```

試験（`frontend-a/src/implementation/test/frontend-shared/addMemo.spec.ts`）。バックエンドの代わりの口を渡して、フロントのサービスから流します:

```ts
import { describe, expect, it } from "vitest"
import { AuthenticatedUser, Nobody } from "../../../../../usecase-contract/src/domain/actors"
import { R } from "../../../../../usecase-contract/src/domain/usecases"
import type { MemoListState } from "../../frontend-shared/choreographies/context"
import { createFrontendService } from "../../frontend-shared/service"
import type { BackendPort, UsecaseRequest } from "../../shared/handOverToBackend"

/** バックエンドの代わり: 受けた要求を控え、メモを保存したゴールを返す */
function fakeBackend(sent: UsecaseRequest[]): BackendPort {
  return async (request) => {
    sent.push(request)
    return {
      status: 200,
      body: {
        id: "m1",
        title: request.values["title"],
        scene: "フロントエンドはメモを一覧に足す",
        course: "goals"
      }
    }
  }
}

describe("フロントのサービス: memo.addMemo", () => {
  it("基本コース", async () => {
    const sent: UsecaseRequest[] = []
    const memos: MemoListState = { items: [], signInRequired: false }
    const service = createFrontendService({ backend: fakeBackend(sent), memos })

    const result = await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new AuthenticatedUser({ id: "u1" })
    )

    expect(result.type).toBe("success")
    expect(sent.map((r) => r.scene)).toEqual(["バックエンドはメモを保存する"])
    expect(sent[0]?.values).toEqual({ title: "買い物", body: "牛乳" })
    expect(memos.items).toEqual([{ id: "m1", title: "買い物" }])
  })

  it("サインインしていない場合_フロントエンドはサインインを求める", async () => {
    const sent: UsecaseRequest[] = []
    const memos: MemoListState = { items: [], signInRequired: false }
    const service = createFrontendService({ backend: fakeBackend(sent), memos })

    const result = await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new Nobody()
    )

    expect(result.type).toBe("success")
    if (result.type === "success") {
      expect(result.lastSceneContext.scene).toBe("サインインしていない場合_フロントエンドはサインインを求める")
    }
    expect(sent).toEqual([])
    expect(memos.signInRequired).toBe(true)
  })
})
```

画面（`frontend-a/src/App.vue`。Vite の見本の中身を置き換えます）。`trigger(R.memo.addMemo.basics.ユーザはメモを書く(…), actor)` で始め、`init` が置いた届け口 `httpBackendPort` で Java へ届けます:

```vue
<script setup lang="ts">
import { reactive, ref } from "vue"
import { AuthenticatedUser, Nobody } from "../../usecase-contract/src/domain/actors"
import { R } from "../../usecase-contract/src/domain/usecases"
import type { MemoListState } from "./implementation/frontend-shared/choreographies/context"
import { httpBackendPort } from "./implementation/frontend-shared/httpBackendPort"
import { createFrontendService } from "./implementation/frontend-shared/service"

const backendUrl = import.meta.env.VITE_BACKEND_URL ?? "http://localhost:8080"
const memos = reactive<MemoListState>({ items: [], signInRequired: false })
const userId = ref("")
const title = ref("")
const body = ref("")

async function addMemo() {
  // 認証は、まだ無い。名義の欄が空なら、サインインしていない人として送る（バックエンドの ActorResolver が見出しで決める）
  const signedIn = userId.value !== ""
  const actor = signedIn ? new AuthenticatedUser({ id: userId.value }) : new Nobody()
  const headers: Record<string, string> = signedIn ? { Authorization: `Bearer a:${userId.value}` } : {}
  const service = createFrontendService({ backend: httpBackendPort(backendUrl, { headers }), memos })
  await service.trigger(
    R.memo.addMemo.basics.ユーザはメモを書く({ title: title.value, body: body.value }),
    actor
  )
}
</script>

<template>
  <main>
    <h1>メモ</h1>
    <label>名義 <input v-model="userId" placeholder="空ならサインインしていない" /></label>
    <label>題 <input v-model="title" /></label>
    <label>本文 <textarea v-model="body" /></label>
    <button type="button" @click="addMemo">足す</button>
    <p v-if="memos.signInRequired">サインインしてください</p>
    <ul>
      <li v-for="memo in memos.items" :key="memo.id">{{ memo.title }}</li>
    </ul>
  </main>
</template>
```

確かめます。バックエンドは、まだ書いていません。

```bash
# frontend-a/ で
npm run typecheck && npm test && npx vite build
# 親で
npx robustive check --project frontend-a --strict
```

```text
 Test Files  1 passed (1)
      Tests  2 passed (2)
…
✓ built in 252ms
```

```text
# frontend: frontend-a

[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
memo
  └─ addMemo
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[ok]: frontend-a/.claude/rules/robustive-typescript.md
[ok]: frontend-a/.claude/skills/robustive-frontend/
[ok]: frontend-a/CLAUDE.md
[INFO]: problems outside this project do not fail it (the diagrams); run `robustive check` in the folder of robustive.config.ts
```

終わりの番号は 0 です。バックエンドの `[pending]` は、A の見方では出ず、番号にも入りません。`[resolved]` は、画面から呼んだので「呼び出し箇所なし」が消えた、という知らせです（図を作り直すのは、コーディネーター。7.7 節）。

### 7.5 バックエンドを埋める

保存先は、メモリの中の置き物にします。振る舞いが使う口（`MemoStore`）を 1 つ決め、実装を `dependencies` に置き、`BackendDependencies.java` で組み立てます。

`backend/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/MemoStore.java`:

```java
package com.example.memo.implementation.behaviors.memo;

/** メモの置き場（振る舞いが使う口）。実装は {@code dependencies} に置く */
public interface MemoStore {
  /** メモを保存して、その id を返す */
  String save(String authorId, String title, String body);
}
```

`backend/implementation/src/main/java/com/example/memo/implementation/dependencies/InMemoryMemoStore.java`:

```java
package com.example.memo.implementation.dependencies;

import com.example.memo.implementation.behaviors.memo.MemoStore;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;

/** メモリの中のメモの置き場（起動のたびに空。本番では、DB を読む・書く実装に替える） */
public final class InMemoryMemoStore implements MemoStore {

  /** 保存したメモ */
  public record Memo(String id, String authorId, String title, String body) {}

  private final AtomicLong next = new AtomicLong(1);
  private final List<Memo> memos = new CopyOnWriteArrayList<>();

  @Override
  public String save(String authorId, String title, String body) {
    String id = "memo-" + next.getAndIncrement();
    memos.add(new Memo(id, authorId, title, body));
    return id;
  }

  /** 保存したメモの写し（試験と、確かめのため） */
  public List<Memo> all() {
    return List.copyOf(memos);
  }
}
```

振る舞い（`backend/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java`）。入口は、来た値の形だけを確かめます。名義は、シーンの本体で、アクターから取ります。サインインしていない人が断られたときの行き先（`unauthorized`）は、サインインを求めるゴールです（Usecase API は 401 で、本文がゴール）。`unauthorized` の欄は、骨組みの注釈（`if (actor.kind() instanceof ActorKind kind && kind.unauthenticated())`）を外し、ゴールを 1 つ選んで書きます。`actor.kind()` の型は、実行の仕組みの `Enum<?>` なので、`instanceof` で `ActorKind` に受けます。

```java
package com.example.memo.implementation.behaviors.memo;

import static com.example.memo.implementation.behaviors.memo.AddMemoDelegate.just;

import com.example.memo.domain.actors.ActorKind;
import com.example.memo.domain.actors.AppActor;
import com.example.memo.domain.usecases.ResponseDirective;
import com.example.memo.domain.usecases.memo.AddMemoUsecase.AddMemo;
import com.example.memo.implementation.behaviors.memo.AddMemoDelegate.Endpoints;
import com.example.memo.implementation.behaviors.memo.AddMemoDelegate.Endpoints.入口の値_バックエンドはメモを保存する;
import com.example.memo.implementation.behaviors.memo.AddMemoDelegate.Scenes;
import com.example.memo.implementation.behaviors.memo.AddMemoDelegate.Unauthorized;
import com.example.memo.implementation.shared.EntryRefused;
import com.example.memo.implementation.shared.InvalidEntryValues;
import io.github.robustive.Actor;
import io.github.robustive.Context;

/**
 * メモを足す（memo.addMemo）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * 口の束とアクターを受けて作る。欄（{@code endpoints}、{@code unauthorized}、{@code scenes}）の中に、シーンの処理を書く。
 *
 * <p>注意: 欄の初期化は、コンストラクタの本体より先に走る。{@code deps} と {@code actor} は、メソッドの中で使う
 * （欄の初期化の式の中で、じかに読むと null）。
 */
public final class AddMemoBehavior {

  /** この振る舞いが使う口 */
  public record Deps(MemoStore memos) {}

  private final Deps deps;
  private final Actor actor;

  public AddMemoBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する(入口の値_バックエンドはメモを保存する raw) {
          // 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）
          String title = raw.title().orElseThrow(() -> new InvalidEntryValues("title"));
          String body = raw.body().orElseThrow(() -> new InvalidEntryValues("body"));
          return just(new AddMemo.Basics.バックエンドはメモを保存する(title, body));
        }
      };

  /** 権限で断られたときの行き先: サインインしていない人は、サインインを求めるゴール（応答は 401。本文は、ゴール） */
  public final Unauthorized unauthorized =
      new Unauthorized() {
        @Override
        public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する() {
          if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
            return just(new AddMemo.Goals.サインインしていない場合_フロントエンドはサインインを求める());
          }
          return null;
        }
      };

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する(String title, String body) {
          // 名義は、アクターから取る（宣言で通ったのは authenticatedUser だけ。型で絞れなければ断る）
          if (!(actor instanceof AppActor.AuthenticatedUser user)) {
            throw EntryRefused.of(actor, "バックエンドはメモを保存する");
          }
          String id = deps.memos().save(user.id(), title, body);
          return just(new AddMemo.Goals.フロントエンドはメモを一覧に足す(id, title));
        }
      };
}
```

依存の組み立て（`backend/implementation/src/main/java/com/example/memo/implementation/backend/BackendDependencies.java`）。ユースケースを足したら、ここに書き足します（足りなければ、コンパイルが止めます）:

```java
package com.example.memo.implementation.backend;

import com.example.memo.implementation.behaviors.BehaviorDelegates;
import com.example.memo.implementation.behaviors.memo.AddMemoBehavior;
import com.example.memo.implementation.dependencies.InMemoryMemoStore;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 振る舞いに渡す依存（ドメインごと、ユースケースごと）。ユースケースを足したら、ここに足す（足りなければ、コンパイルで止まる。依存の
 * 無いユースケースも書く）。口の実装（DB を読む・書くコード）は {@code dependencies} に置き、ここで組み立てて渡す
 */
@Configuration
public class BackendDependencies {

  @Bean
  BehaviorDelegates.Deps behaviorDeps() {
    return new BehaviorDelegates.Deps(
        new BehaviorDelegates.Deps.Memo(new AddMemoBehavior.Deps(new InMemoryMemoStore())));
  }
}
```

試験（`backend/implementation/src/test/java/com/example/memo/implementation/behaviors/memo/AddMemoBehaviorTest.java`。雛形の「まだ書いていない」を確かめる試験を、置き換えます）。Spring を起こさずに、Usecase API の口から流し、状態の番号まで見ます:

```java
package com.example.memo.implementation.behaviors.memo;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.memo.domain.actors.AppActor;
import com.example.memo.implementation.backend.UsecaseApi;
import com.example.memo.implementation.behaviors.BehaviorDelegates;
import com.example.memo.implementation.dependencies.InMemoryMemoStore;
import io.github.robustive.Actor;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * メモを足す（memo.addMemo）の振る舞いの試験（手で書く所）。Spring なしで、メモリの置き場を渡して、Usecase API の口から流す。
 */
class AddMemoBehaviorTest {

  private final InMemoryMemoStore store = new InMemoryMemoStore();
  private final List<UsecaseApi.CompletionRecord> records = new ArrayList<>();
  private final UsecaseApi api =
      new UsecaseApi(
          BehaviorDelegates.of(
              new BehaviorDelegates.Deps(
                  new BehaviorDelegates.Deps.Memo(new AddMemoBehavior.Deps(store)))),
          records::add);

  private UsecaseApi.Response save(Map<String, Object> values, Actor actor) {
    return api.handle(
        new UsecaseApi.Request("memo", "addMemo", "basics", "バックエンドはメモを保存する", values, null),
        actor);
  }

  @Test
  void 基本コース_サインインした人のメモを保存する() {
    var response = save(Map.of("title", "買い物", "body", "牛乳"), new AppActor.AuthenticatedUser("u1"));

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.body())
        .containsEntry("id", "memo-1")
        .containsEntry("title", "買い物")
        .containsEntry("scene", "フロントエンドはメモを一覧に足す")
        .containsEntry("course", "goals");
    assertThat(store.all())
        .containsExactly(new InMemoryMemoStore.Memo("memo-1", "u1", "買い物", "牛乳"));
  }

  @Test
  void サインインしていない場合_401で本文はサインインを求めるゴール() {
    var response = save(Map.of("title", "買い物", "body", "牛乳"), new AppActor.Nobody());

    assertThat(response.status()).isEqualTo(401);
    assertThat(response.body())
        .containsEntry("scene", "サインインしていない場合_フロントエンドはサインインを求める");
    assertThat(store.all()).isEmpty();
  }

  @Test
  void フロントBのサインインしていない人も401で本文はサインインを求めるゴール() {
    var response = save(Map.of("title", "買い物", "body", "牛乳"), new AppActor.SignedOutUser());

    assertThat(response.status()).isEqualTo(401);
    assertThat(response.body())
        .containsEntry("scene", "サインインしていない場合_フロントエンドはサインインを求める");
    assertThat(store.all()).isEmpty();
  }

  @Test
  void フロントBのサインインした人は403() {
    var response = save(Map.of("title", "買い物", "body", "牛乳"), new AppActor.SignedInUser("b1"));

    assertThat(response.status()).isEqualTo(403);
    assertThat(response.body()).isEqualTo(Map.of("error", "forbidden"));
    assertThat(store.all()).isEmpty();
  }

  @Test
  void 題が無ければ400() {
    var response = save(Map.of("body", "牛乳"), new AppActor.AuthenticatedUser("u1"));

    assertThat(response.status()).isEqualTo(400);
    assertThat(store.all()).isEmpty();
  }
}
```

確かめます。

```bash
# backend/ で
./gradlew build
# 親で
npx robustive check --project backend --strict
```

```text
BUILD SUCCESSFUL in 4s
```

```text
# backend: backend

[pending] 0
[ok]: usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons
[ok]: backend/.claude/rules/robustive-java.md
[ok]: backend/CLAUDE.md
[ok]: backend/.claude/skills/robustive-backend/
[INFO]: problems outside this project do not fail it (the diagrams); run `robustive check` in the folder of robustive.config.ts
```

終わりの番号は 0 です。試験は 5 件とも通りました（`UsecaseApiTest` の 1 件と合わせて 6 件）。

### 7.6 フロント B: このユースケースの書く所は無い

`addMemo` の `static authorizations` に B の種別が無いので、B の持ち物ではありません。B では、何もしません。流して見たこと:

| 見た所 | 結果 |
| --- | --- |
| `scaffold`（7.3 節） | B に behavior、choreography、試験の骨組みを作らない。B の `choreographies.generated.ts` は `[exists]`（空の形のまま） |
| 図（7.2 節） | `usecase-contract/diagrams/frontend-b/` は、できない |
| `npx robustive check --project frontend-b --strict` | 0。`[ok]` の 3 行だけ（見出しの `# frontend: frontend-b` も出ない） |
| `npm run typecheck`（`vue-tsc -b`） | 0 |
| `npm test` | 0（`No test files found, exiting with code 0`。`--passWithNoTests` のため） |
| `npx vite build` | 0 |

B の型の検査が通るのは、`init` が置いた `frontend-b/src/implementation/frontend-shared/service.ts` の型が、**B が始められるユースケースだけ**（B の登録の表に載るもの）を求めるからです。表が空なので、B の `trigger` は、どのユースケースも受けず、何も求めません。試しに、B で `trigger(R.memo.addMemo.basics.ユーザはメモを書く(…), new SignedInUser(…))` と書くと、`vue-tsc -b` が `Argument of type 'Usecase<…, "memo", "addMemo">' is not assignable to parameter of type 'Usecase<never, never>'` で止めました。A の `trigger` は `memo.addMemo` を受けます。

### 7.7 図を作り直して、全体の `check`（コーディネーター）

A とバックエンドが終わったら、親で、図を作り直し、全体を確かめます。

```bash
# 親で
npx robustive check --strict     # 作り直す前
```

```text
# frontend: frontend-a
…
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams
[ERROR]: --strict: some results are not unchanged (resolved, deviated, regressed)
[HINT]: run robustive update with the same arguments (without --strict), and commit the regenerated diagrams and table of contents
```

終わりの番号は 1 です。

```bash
npx robustive update
npx robustive check --strict
```

```text
# frontend: frontend-a

[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
[INFO]: treated as a rename: usecase-contract/diagrams/frontend-a/memo/addMemo.robustive.svg: boundary:呼び出し箇所なし@basics/ユーザはメモを書く → boundary:App
memo
  └─ addMemo
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[gen]: usecase-contract/diagrams/frontend-a/memo/addMemo.robustive.svg
[gen]: usecase-contract/diagrams/frontend-a/memo/README.md
[gen]: usecase-contract/diagrams/frontend-a/README.md
```

A の図の「呼び出し箇所なし」が、画面のファイルの名前（`App`）のバウンダリになります。そのあとの `check --strict` は 0 です（A は `[unchanged]`）。

呼び出しが無い間の言われ方（まとめ）:

| いつ | 言われること | 番号 |
| --- | --- | --- |
| `visualize` の直後（画面から呼ぶ前） | `operations with no call site (1): addMemo: basics/ユーザはメモを書く`（図では赤い「呼び出し箇所なし」） | 0（図に入っている赤なので `unchanged`） |
| 画面から呼んだあと、図を作り直す前 | `[resolved]: operation with no call site: basics/ユーザはメモを書く` | `check --strict` は 1。`check --project frontend-a --strict` は 0（図は `the diagrams` として外） |
| `update` のあと | 何も言わない | 0 |

### 7.8 サインインしていない人が断られたときの番号

Java の Usecase API は、種別で断ったとき（宣言で断られたか、シーンの本体が `EntryRefused` を投げた）、次のように答えます。

| 断られた種別 | 振る舞いの `unauthorized` の欄 | 応答 |
| --- | --- | --- |
| サインインしていない人（設定で `signsInAs` を持つ `nobody`、`signedOutUser`） | ゴールを返す（7.5 節） | 401。本文はゴール |
| 同じ | `null` を返す | 401 `{"error":"unauthorized"}` |
| ほかの種別（`signedInUser`、`service`、`agent` など） | 7.5 節の形では `null` | 403 `{"error":"forbidden"}` |

B のサインインしていない人（`signedOutUser`）も、設定の `signsInAs` だけで 401 になります。`init` の置いた `ActorRefusal.java` も、7.5 節の振る舞いの `unauthorized` も、種別の名前でなく `ActorKind` の `unauthenticated()` を読むので、手で直す所はありません（7.5 節の試験 `フロントBのサインインしていない人も401で本文はサインインを求めるゴール` で確かめました）。

TypeScript の側も同じです。土台の `isUnauthenticated`（`signIn` の鍵）を、`scenarioDelegate.ts` の `unauthorized` と、`endpoints.ts` の `actorRefusalOf` が読みます。B のサインインしていない人が、サインインのゴールで終わることは、7.10 節で、B の試験で見ます。

### 7.9 サーバを起こして、1 往復する

```bash
# backend/ で
./gradlew :implementation:bootRun
```

```text
… Tomcat started on port 8080 (http) with context path '/'
… Started Application in 0.505 seconds (process running for 0.631)
```

A の届け口（`httpBackendPort`）から、Node で 1 往復します。`frontend-a/scripts/roundTrip.ts`:

```ts
// 動いているバックエンド（Java）へ、フロント A の届け口で 1 往復する（npx tsx scripts/roundTrip.ts）
import { AuthenticatedUser, Nobody } from "../../usecase-contract/src/domain/actors"
import { R } from "../../usecase-contract/src/domain/usecases"
import type { MemoListState } from "../src/implementation/frontend-shared/choreographies/context"
import { httpBackendPort } from "../src/implementation/frontend-shared/httpBackendPort"
import { createFrontendService } from "../src/implementation/frontend-shared/service"

const baseUrl = process.env.BACKEND_URL ?? "http://localhost:8080"

async function run(label: string, signedIn: boolean) {
  const memos: MemoListState = { items: [], signInRequired: false }
  const headers: Record<string, string> = signedIn ? { Authorization: "Bearer a:u1" } : {}
  const service = createFrontendService({ backend: httpBackendPort(baseUrl, { headers }), memos })
  const actor = signedIn ? new AuthenticatedUser({ id: "u1" }) : new Nobody()
  const result = await service.trigger(
    R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
    actor
  )
  const scene = result.type === "success" ? result.lastSceneContext.scene : result.error.message
  console.log(label, result.type, scene, JSON.stringify(memos))
}

await run("signed in:", true)
await run("signed out:", false)
```

```bash
# frontend-a/ で（サーバを起こしたまま、別の端末で）
npx --yes tsx@4 scripts/roundTrip.ts
```

```text
signed in: success フロントエンドはメモを一覧に足す {"items":[{"id":"memo-1","title":"買い物"}],"signInRequired":false}
signed out: success サインインしていない場合_フロントエンドはサインインを求める {"items":[],"signInRequired":true}
```

サインインしていない人は、フロントで断られ（Robustive-ts が `nobody` を断り、behavior の `unauthorized` のゴールへ）、バックエンドへは届きません。バックエンドの断り方は、`curl` で、種別ごとに確かめました:

```bash
curl -s -w ' %{http_code}\n' -X POST -H 'content-type: application/json' -H '<見出し>' \
  -d '{"title":"t","body":"b"}' \
  'http://localhost:8080/api/domain/memo/usecase/addMemo/course/basics/scene/%E3%83%90%E3%83%83%E3%82%AF%E3%82%A8%E3%83%B3%E3%83%89%E3%81%AF%E3%83%A1%E3%83%A2%E3%82%92%E4%BF%9D%E5%AD%98%E3%81%99%E3%82%8B'
```

| 見出し | 種別（`HeaderActorResolver`） | 応答 |
| --- | --- | --- |
| `Authorization: Bearer a:u1` | `authenticatedUser` | 200 `{"id":"memo-2","title":"t","scene":"フロントエンドはメモを一覧に足す","course":"goals"}` |
| （無し） | `nobody` | 401 `{"scene":"サインインしていない場合_フロントエンドはサインインを求める","course":"goals"}` |
| `X-Frontend: b` | `signedOutUser` | 401 `{"scene":"サインインしていない場合_フロントエンドはサインインを求める","course":"goals"}` |
| `Authorization: Bearer b:b1` | `signedInUser` | 403 `{"error":"forbidden"}` |

サーバは、起こした端末で止めます（Ctrl+C）。

ブラウザ（`npm run dev` の Vite の開発サーバ）から、別の番号の Java へ届けるには、CORS か、Vite の開発サーバの代理（`server.proxy`）が要ります。`init` の置く入口は、CORS を設定しません。この文書では、ブラウザでは確かめていません。

### 7.10 B も始められるようにする

B のサインインした人（`signedInUser`）にも、メモを書かせます。順は、ここでも**定義を先に**です。リポジトリを置いたあとなので、手元では、枝 `allow-b` で流しました（枝、push、CI の並びは 9.6 節）。ここには、それぞれの側が書くものと、確かめた結果を書きます。

**1. コーディネーター: 定義に `signedInUser` を足す**（`usecase-contract/src/domain/usecases/memo/addMemo.ts` の `AddMemoScenario`）:

```ts
  /** フロント A と B のサインインした人が、画面から始め、バックエンドが受ける。書いていない種別は、始められない */
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを保存する"] },
    signedInUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを保存する"] }
  } satisfies Authorizations<AddMemoScenes, ActorKind>
```

```bash
# 親で
npx robustive scaffold
npx robustive update
```

```text
# frontend: TypeScript

memo
  └─ addMemo
        [gen]: frontend-b/src/implementation/shared/behaviors/memo/addMemo.behavior.ts
        [gen]: frontend-b/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts
        [gen]: frontend-b/src/implementation/test/frontend-shared/addMemo.spec.ts
…
# Registry
…
[rewrite]: frontend-b/src/implementation/frontend-shared/choreographies.generated.ts

# Usecase API Contract

[rewrite]: usecase-contract/scenes.json

# backend: Java

(shared)
…
      [gen]: backend/domain/src/generated/java/com/example/memo/domain/actors/ActorKind.java

memo
  └─ addMemo
        [gen]: backend/domain/src/generated/java/com/example/memo/domain/usecases/memo/AddMemoAuthorizer.java
```

```text
# frontend: frontend-b

[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
memo
  └─ addMemo
        [deviated]: no diagram yet

[resolved] 0, [deviated] 1, [regressed] 0, [unchanged] 0
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
[gen]: usecase-contract/diagrams/frontend-b/memo/addMemo.robustive.svg
…
[gen]: usecase-contract/diagrams/README.md
```

- `scaffold` が、B に雛形 3 つを作り、B の登録の表に `addMemo` を足します。バックエンドの `AddMemoAuthorizer.java`（道具が持つ層。`signedInUser` を通す）と `ActorKind.java`（定数の並び）も作り直します。
- `update` が、B の図を初めて作ります（図のアクターは「B のサインインした人」）。A の図は `[unchanged]` です。

**2. バックエンド: `SignedInUser` からも名義を取る**。`AddMemoBehavior.java` の `scenes` の欄だけを直します。`unauthorized` の欄（7.5 節）は、そのままです（`kind.unauthenticated()` で、`nobody` と `signedOutUser` の両方を扱っているため）。

```java
  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する(String title, String body) {
          // 名義は、アクターから取る（宣言で通るのは authenticatedUser と signedInUser。型で絞れなければ断る）
          String authorId =
              switch (actor) {
                case AppActor.AuthenticatedUser user -> user.id();
                case AppActor.SignedInUser user -> user.id();
                default -> throw EntryRefused.of(actor, "バックエンドはメモを保存する");
              };
          String id = deps.memos().save(authorId, title, body);
          return just(new AddMemo.Goals.フロントエンドはメモを一覧に足す(id, title));
        }
      };
```

試験は、`フロントBのサインインした人は403` を、次の 2 つに置き換えました（`signedInUser` は 200、始められない種別は 403）:

```java
  @Test
  void フロントBのサインインした人のメモも保存する() {
    var response = save(Map.of("title", "買い物", "body", "牛乳"), new AppActor.SignedInUser("b1"));

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.body())
        .containsEntry("id", "memo-1")
        .containsEntry("scene", "フロントエンドはメモを一覧に足す");
    assertThat(store.all())
        .containsExactly(new InMemoryMemoStore.Memo("memo-1", "b1", "買い物", "牛乳"));
  }

  @Test
  void エージェントは403() {
    var response = save(Map.of("title", "買い物", "body", "牛乳"), new AppActor.Agent("x1"));

    assertThat(response.status()).isEqualTo(403);
    assertThat(response.body()).isEqualTo(Map.of("error", "forbidden"));
    assertThat(store.all()).isEmpty();
  }
```

`./gradlew build` が通り（`AddMemoBehaviorTest` は 6 件）、`check --project backend --strict` は `[pending] 0` で 0 でした。

**3. B: A と同じ形で埋める**。B の `check --project frontend-b` は、雛形ができた時点で、A と同じ 3 つの `[pending]` を言います（`--strict` で 1）。

```text
# frontend: frontend-b
…
        [pending]: basics/ユーザはメモを書く (frontend-b/src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: goals/フロントエンドはメモを一覧に足す (frontend-b/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)
        [pending]: goals/サインインしていない場合_フロントエンドはサインインを求める (frontend-b/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 3
```

- `addMemo.behavior.ts`、`choreographies/context.ts`、`addMemo.choreography.ts` は、A のもの（7.4 節）と同じ中身にします。
- 試験 `addMemo.spec.ts` と画面 `App.vue` は、A のものを写し、アクターを替えます:

  ```ts
  // addMemo.spec.ts（A から変わる所）
  import { SignedInUser, SignedOutUser } from "../../../../../usecase-contract/src/domain/actors"
  …
      new SignedInUser({ id: "b1" })      // 「基本コース」の試験
  …
      new SignedOutUser()                  // 「サインインしていない場合_…」の試験
  ```

  ```ts
  // App.vue の <script setup>（A から変わる所）
  import { SignedInUser, SignedOutUser } from "../../usecase-contract/src/domain/actors"
  …
    const actor = signedIn ? new SignedInUser({ id: userId.value }) : new SignedOutUser()
    const headers: Record<string, string> = signedIn
      ? { Authorization: `Bearer b:${userId.value}` }
      : { "X-Frontend": "b" }
  ```

- 土台（`scenarioDelegate.ts`、`endpoints.ts`）は、直しません。B の試験の「サインインしていない場合_…」（`SignedOutUser` で始める）は、設定の `signsInAs` から作られた `signIn` を土台が読むので、そのまま、サインインのゴールで終わりました。

```bash
# frontend-b/ で
npm run typecheck && npm test && npx vite build
# 親で
npx robustive check --project frontend-b --strict
```

```text
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

```text
# frontend: frontend-b
…
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
…
[INFO]: problems outside this project do not fail it (the diagrams); run `robustive check` in the folder of robustive.config.ts
```

**4. 動いているサーバで確かめる**（バックエンドの 2 のあとで起こしたもの。7.9 節と同じ `curl`）:

| 見出し | 種別 | 応答 |
| --- | --- | --- |
| `Authorization: Bearer a:u1` | `authenticatedUser` | 200（ゴール `フロントエンドはメモを一覧に足す`） |
| （無し） | `nobody` | 401 `{"scene":"サインインしていない場合_フロントエンドはサインインを求める","course":"goals"}` |
| `X-Frontend: b` | `signedOutUser` | 401 `{"scene":"サインインしていない場合_フロントエンドはサインインを求める","course":"goals"}` |
| `Authorization: Bearer b:b1` | `signedInUser` | 200 `{"id":"memo-2","title":"t","scene":"フロントエンドはメモを一覧に足す","course":"goals"}` |
| `Authorization: Bearer agent:x1` | `agent` | 403 `{"error":"forbidden"}` |

B の届け口からも、7.9 節の `roundTrip.ts` のアクターと見出しを B のもの（`SignedInUser`／`Bearer b:b1`、`SignedOutUser`／`X-Frontend: b`）に替えて、1 往復しました:

```text
signed in: success フロントエンドはメモを一覧に足す {"items":[{"id":"memo-3","title":"買い物"}],"signInRequired":false}
signed out: success サインインしていない場合_フロントエンドはサインインを求める {"items":[],"signInRequired":true}
```

**5. コーディネーター**: 子が終わったら、`npx robustive update`（B の図の「呼び出し箇所なし」が `App` になる）と、`npx robustive check --strict`（0）。

## 8. GitHub に置く

### 8.1 `.gitignore`

| リポジトリ | `.gitignore` |
| --- | --- |
| 親 | 新しく作る。中身は `node_modules/` の 1 行 |
| `frontend-a`、`frontend-b` | Vite のスケルトンのまま（`node_modules`、`dist` などが入っている） |
| `backend` | `init` が置いたまま（`.gradle/` と `build/`）。`gradlew`、`gradlew.bat`、`gradle/wrapper/` は、git に入れます |

```bash
# 親で
printf 'node_modules/\n' > .gitignore
```

親の `.gitignore` に、子のフォルダを書きません。サブモジュールにすると、親で開いたエージェントの検索で、子のファイルが見えます。

### 8.2 リポジトリを作って、push

GitHub に、空のリポジトリを 4 つ作ります（`memo`、`frontend-a`、`frontend-b`、`backend`。README などを作らない、空のもの）。画面からでも、`gh` でも作れます。

```bash
# gh で作るとき（この文書では流していません）
gh repo create <持ち主>/memo --private
gh repo create <持ち主>/frontend-a --private
gh repo create <持ち主>/frontend-b --private
gh repo create <持ち主>/backend --private
```

各子に、`ci.yml`（9.2 節、9.3 節）を置いてから、**子を先に** push します（3 つとも同じ）。

```bash
# 親で
cd frontend-a
git init -b main
git add .
git commit -m "Start frontend-a"
git remote add origin https://github.com/<持ち主>/frontend-a.git
git push -u origin main
cd ..
# frontend-b と backend も、同じ
```

そのあと、親で、今あるフォルダのまま、サブモジュールとして足します。URL は `https://` の形にします（CI の `actions/checkout` が、トークンで子を取り出すため）。

```bash
# 親で
git init -b main
git submodule add https://github.com/<持ち主>/frontend-a.git frontend-a
git submodule add https://github.com/<持ち主>/frontend-b.git frontend-b
git submodule add https://github.com/<持ち主>/backend.git backend
git submodule absorbgitdirs   # 好みで: 子の .git を、clone したときと同じく、親の .git/modules へ移す
git add .
git commit -m "Start"
git remote add origin https://github.com/<持ち主>/memo.git
git push -u origin main
```

手元の bare リポジトリで流したときの出力:

```text
Adding existing repo at 'frontend-a' to the index
Adding existing repo at 'frontend-b' to the index
Adding existing repo at 'backend' to the index
```

```text
$ git submodule status
 b12ac85… backend (heads/main)
 abaaed0… frontend-a (heads/main)
 493fa49… frontend-b (heads/main)
```

- 手元の道（`/…/frontend-a.git`）を URL にして試すときは、git 2.38.1 からの既定で、サブモジュールの取り出しが `fatal: transport 'file' not allowed` で止まります。`git -c protocol.file.allow=always submodule add …`、`git -c protocol.file.allow=always clone --recurse-submodules …` のように付けます。GitHub の URL では要りません。
- 親の `package.json` の道具の依存は、`npm install -D @robustive/robustive-harness-ts` で入れたものです（`package-lock.json` も、親のリポジトリに入れます）。

### 8.3 新しい人

```bash
git clone --recurse-submodules https://github.com/<持ち主>/memo.git
cd memo
npm install                          # 依存は、親にだけ
(cd frontend-a && npm install)       # フロントだけの道具（vite、vitest など）
(cd frontend-b && npm install)
npx robustive check --strict         # 0
```

子は、枝から外れた HEAD（`HEAD detached at …`）で取り出されます。子でコミットする前に、枝へ移ります（`git -C frontend-a switch main`）。

## 9. GitHub Actions の CI

### 9.1 どこで、何を流すか

`ci.yml` は、**子のリポジトリごとに 1 つ**置きます（3 つ）。親には置きません。実装、PR、マージは、子のリポジトリで行うからです。

どの子の CI も、親を、**PR と同じ名前の枝**で、サブモジュールごと取り出します（親に同じ名前の枝が無ければ `main`）。自分のフォルダだけ、確かめるコミットへ移し、親で `npm ci` と `robustive check --project <自分の名前> --strict` を流します。そのあと、自分のビルドと試験を流します。

`check` は、全部のプロジェクトが並んでいないと流れません（無い根を `[ERROR]: the project "…" is not found …` と言って止まります）。なので、子の CI は、親と、ほかの子のリポジトリを読めることが要ります。

### 9.2 フロントの `ci.yml`（`frontend-a/.github/workflows/ci.yml`）

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  check-and-build:
    runs-on: ubuntu-latest
    env:
      # 親のリポジトリ（<持ち主>/<名前>）と、親の中の、このリポジトリのフォルダの名前
      PARENT_REPO: example-org/memo
      SELF: frontend-a
      # PR なら PR の枝の名前、push なら枝の名前
      BRANCH: ${{ github.head_ref || github.ref_name }}
      # 確かめるコミット（PR なら PR の先頭。push なら、そのコミット）
      SELF_SHA: ${{ github.event.pull_request.head.sha || github.sha }}
      # 親と、ほかの子を読むトークン（非公開なら secrets に置く。公開なら github.token で足りる）
      READ_TOKEN: ${{ secrets.ROBUSTIVE_READ_TOKEN || github.token }}
    steps:
      - name: 親に、同じ名前の枝があるかを見る（無ければ main）
        id: parent
        run: |
          if git ls-remote --exit-code --heads "https://x-access-token:${READ_TOKEN}@github.com/${PARENT_REPO}.git" "$BRANCH" > /dev/null; then
            echo "ref=$BRANCH" >> "$GITHUB_OUTPUT"
          else
            echo "ref=main" >> "$GITHUB_OUTPUT"
          fi

      - name: 親を、サブモジュールごと取り出す
        uses: actions/checkout@v5
        with:
          repository: ${{ env.PARENT_REPO }}
          ref: ${{ steps.parent.outputs.ref }}
          submodules: recursive
          token: ${{ env.READ_TOKEN }}
          path: parent

      - name: 自分のフォルダを、確かめるコミットへ移す
        run: |
          git -C "parent/$SELF" fetch --depth=1 origin "$SELF_SHA"
          git -C "parent/$SELF" checkout --detach "$SELF_SHA"

      - uses: actions/setup-node@v5
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: |
            parent/package-lock.json
            parent/${{ env.SELF }}/package-lock.json

      - name: 親で、依存を入れる（robustive と、定義が読む @robustive/robustive-ts）
        working-directory: parent
        run: npm ci

      - name: robustive check（この側の検査だけで、番号が決まる）
        working-directory: parent
        run: npx robustive check --project "$SELF" --strict

      - name: フロントの依存を入れる
        working-directory: parent/${{ env.SELF }}
        run: npm ci

      - name: 型の検査
        working-directory: parent/${{ env.SELF }}
        run: npm run typecheck

      - name: 試験
        working-directory: parent/${{ env.SELF }}
        run: npm test

      - name: ビルド
        working-directory: parent/${{ env.SELF }}
        run: npx vite build
```

1 行ずつ:

| 所 | 意味 |
| --- | --- |
| `on: pull_request`、`push: branches: [main]` | PR ごとと、`main` に入ったときに流す |
| `permissions: contents: read` | このリポジトリへの `github.token` を、読むだけにする |
| `PARENT_REPO` | 親のリポジトリ。`example-org/memo` を、自分の `<持ち主>/<名前>` に替える |
| `SELF` | 親の中の、このリポジトリのフォルダの名前（`robustive check --project` の名前と同じ） |
| `BRANCH` | PR なら `github.head_ref`（PR の枝の名前）、push なら `github.ref_name` |
| `SELF_SHA` | PR なら PR の枝の先頭のコミット。push なら、そのコミット |
| `READ_TOKEN` | 親とほかの子を読むトークン。`secrets.ROBUSTIVE_READ_TOKEN` が無ければ `github.token`（公開のリポジトリなら、これで読める） |
| 1 つめの段 | `git ls-remote --exit-code --heads` で、親に同じ名前の枝があるかを見る。あれば、その枝。無ければ `main`。結果を `steps.parent.outputs.ref` に置く |
| `actions/checkout@v5` | 親を `parent/` に取り出す。`repository` と `ref` で、別のリポジトリと枝を選ぶ。`submodules: recursive` で、子 3 つもそろえる（親が指すコミットで）。`token` で、非公開の親と子を読む |
| 自分のフォルダを移す段 | 親が指す自分のコミットから、確かめるコミットへ移す（ほかの子は、親が指すまま） |
| `actions/setup-node@v5` | Node 22。`cache: npm` の鍵は、親とフロントの `package-lock.json` |
| 親で `npm ci` | 道具と `@robustive/robustive-ts` は、親にだけある |
| `robustive check --project frontend-a --strict` | このフロントの検査だけで、番号が決まる。`--strict` で、このフロントの「まだ書いていない」も 1 にする |
| フロントで `npm ci`、`typecheck`、`test`、`vite build` | Vite の依存を入れ、`vue-tsc -b`、`vitest run`、`vite build` |

**フロント B**（`frontend-b/.github/workflows/ci.yml`）は、`SELF: frontend-a` を `SELF: frontend-b` に替えたほかは、同じです。

### 9.3 バックエンドの `ci.yml`（`backend/.github/workflows/ci.yml`）

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  check-and-build:
    runs-on: ubuntu-latest
    env:
      # 親のリポジトリ（<持ち主>/<名前>）と、親の中の、このリポジトリのフォルダの名前
      PARENT_REPO: example-org/memo
      SELF: backend
      # PR なら PR の枝の名前、push なら枝の名前
      BRANCH: ${{ github.head_ref || github.ref_name }}
      # 確かめるコミット（PR なら PR の先頭。push なら、そのコミット）
      SELF_SHA: ${{ github.event.pull_request.head.sha || github.sha }}
      # 親と、ほかの子を読むトークン（非公開なら secrets に置く。公開なら github.token で足りる）
      READ_TOKEN: ${{ secrets.ROBUSTIVE_READ_TOKEN || github.token }}
    steps:
      - name: 親に、同じ名前の枝があるかを見る（無ければ main）
        id: parent
        run: |
          if git ls-remote --exit-code --heads "https://x-access-token:${READ_TOKEN}@github.com/${PARENT_REPO}.git" "$BRANCH" > /dev/null; then
            echo "ref=$BRANCH" >> "$GITHUB_OUTPUT"
          else
            echo "ref=main" >> "$GITHUB_OUTPUT"
          fi

      - name: 親を、サブモジュールごと取り出す
        uses: actions/checkout@v5
        with:
          repository: ${{ env.PARENT_REPO }}
          ref: ${{ steps.parent.outputs.ref }}
          submodules: recursive
          token: ${{ env.READ_TOKEN }}
          path: parent

      - name: 自分のフォルダを、確かめるコミットへ移す
        run: |
          git -C "parent/$SELF" fetch --depth=1 origin "$SELF_SHA"
          git -C "parent/$SELF" checkout --detach "$SELF_SHA"

      - uses: actions/setup-node@v5
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: parent/package-lock.json

      - name: 親で、依存を入れる（robustive と、定義が読む @robustive/robustive-ts）
        working-directory: parent
        run: npm ci

      - name: robustive check（この側の検査だけで、番号が決まる）
        working-directory: parent
        run: npx robustive check --project "$SELF" --strict

      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 25

      - uses: gradle/actions/setup-gradle@v5

      - name: ビルドと試験
        working-directory: parent/${{ env.SELF }}
        run: ./gradlew build
```

フロントと違う所:

| 所 | 意味 |
| --- | --- |
| `actions/setup-node@v5` の `cache-dependency-path` | 親の `package-lock.json` だけ（バックエンドに `package.json` は無い）。`check` のために、バックエンドの CI にも Node が要る |
| `actions/setup-java@v5` | Temurin の JDK 25（`init` の Gradle の設定が、Java 25 のツールチェインを求める） |
| `gradle/actions/setup-gradle@v5` | Gradle のキャッシュ。wrapper（`./gradlew`）は、リポジトリに入っているものを使う |
| `./gradlew build` | コンパイルと、JUnit の試験。Java の生成物はリポジトリの中にあるので、親が無くてもビルドはできる（`check` のために、親を取り出している） |

### 9.4 非公開のリポジトリのとき（流していません）

`github.token` は、そのワークフローのリポジトリしか読めません。親とほかの子が非公開なら、読める権限のトークンを、子の 3 つのリポジトリの `secrets` に置きます。

1. GitHub の Settings → Developer settings → Personal access tokens → Fine-grained tokens で、トークンを作る。Repository access で `memo`、`frontend-a`、`frontend-b`、`backend` の 4 つを選び、Permissions の Contents を Read-only にする（組織のリポジトリなら、組織の側で、fine-grained のトークンを許しているかを確かめる）。
2. 子の 3 つのリポジトリで、Settings → Secrets and variables → Actions → New repository secret。名前は `ROBUSTIVE_READ_TOKEN`、値は 1 のトークン。
3. `ci.yml` は、そのままです（`READ_TOKEN` が、`secrets.ROBUSTIVE_READ_TOKEN` を先に使う）。

トークンを人に結びつけたくなければ、GitHub App を作り、`actions/create-github-app-token` でトークンを作って、`READ_TOKEN` に渡す形もあります（流していません）。

### 9.5 手元で、CI の並びを確かめた

`actions/checkout` そのものは、手元では流せません。代わりに、手元の bare リポジトリから、同じ並びの git の命令で取り出し、`run:` の命令を全部、同じ順に流しました（GitHub Actions では流していません）。

```bash
# 新しいフォルダで（SELF、BRANCH、SELF_SHA は、ci.yml の env と同じ意味）
if git ls-remote --exit-code --heads "$PARENT_URL" "$BRANCH" > /dev/null; then ref=$BRANCH; else ref=main; fi
git clone --recurse-submodules --branch "$ref" "$PARENT_URL" parent     # actions/checkout の代わり
git -C "parent/$SELF" fetch --depth=1 origin "$SELF_SHA"
git -C "parent/$SELF" checkout --detach "$SELF_SHA"
(cd parent && npm ci && npx robustive check --project "$SELF" --strict)
# フロント
(cd "parent/$SELF" && npm ci && npm run typecheck && npm test && npx vite build)
# バックエンド
(cd "parent/$SELF" && ./gradlew build)
```

結果（7 節の終わりの形。`main` で、3 つとも）:

| SELF | 親の枝 | `check --project … --strict` | そのあと |
| --- | --- | --- | --- |
| `frontend-a` | `main` | 0（`[unchanged] 1`） | 型の検査 0、`Tests 2 passed (2)`、`✓ built` |
| `frontend-b` | `main` | 0（`[ok]` の 3 行だけ） | 型の検査 0、`No test files found, exiting with code 0`、`✓ built` |
| `backend` | `main` | 0（`[pending] 0`） | `BUILD SUCCESSFUL` |
| `frontend-a`（`BRANCH=tweak-a`。親に無い枝） | `main` に落ちる（`ref=main`） | 0 | 全部 0 |

### 9.6 2 つめからの変更: 定義を先に（実際に流した例）

リポジトリを置いたあとの変更は、**定義を先に**出します（README の「リポジトリをまたぐ変更」、親のスキル `add-usecase.md` の手順 6 から 8）。7.10 節の「B も始められるようにする」を、枝の名前 `allow-b` で、手元の bare リポジトリで流しました。

**1. コーディネーター（親）**: 枝を作り、定義を変え、`scaffold` と `update` を流し、**親に書かれたものだけ**をコミットして push します（マージは、まだ）。

```bash
# 親で
git switch -c allow-b
# addMemo.ts の static authorizations に signedInUser を足す（7.10 節の 1）
npx robustive scaffold
npx robustive update
git add usecase-contract
git commit -m "addMemo: B のサインインした人も始められる"
git push -u origin allow-b
```

```text
$ git status --short     # コミットのあと
 m backend
 m frontend-b
```

親のコミットに入るのは、定義、`scenes.json`、図と目次です。`scaffold` が子に書いたもの（B の雛形 3 つと登録の表、バックエンドの `AddMemoAuthorizer.java` と `ActorKind.java`）は、子の作業のフォルダに残ります（` m backend`、` m frontend-b`）。それぞれの側が、自分の枝で、自分のリポジトリにコミットします。

**2. 途中の状態の、3 つの CI**（親は `allow-b`、子は、まだ `main` のコミット。`BRANCH=allow-b` で流した）。どれも、相手を待たずに決まりました:

| SELF | `check --project … --strict` | 出た `[INFO]`／`[ERROR]` |
| --- | --- | --- |
| `frontend-a` | 0（`[unchanged] 1`） | `[INFO]: problems outside this project do not fail it (the backend); …` |
| `frontend-b` | 0（`[unchanged] 1`、`operations with no call site (1)`） | `[INFO]: problems outside this project do not fail it (the backend); …` |
| `backend` | 1 | 下 |

```text
# backend: backend

[pending] 0
[ERROR]: the Java layer owned by the tool differs from the current definitions:
  differs: backend/domain/src/generated/java/com/example/memo/domain/usecases/memo/AddMemoAuthorizer.java
    differs from line 28 (committed 1 line → regenerated 6 lines)
      - 28:       case nobody, signedOutUser, signedInUser, service, agent -> false;
      + 28:       case signedInUser ->
…
  differs: backend/domain/src/generated/java/com/example/memo/domain/actors/ActorKind.java
…
[HINT]: run robustive scaffold
```

- バックエンドは、自分の道具が持つ層が古いので 1 です（自分の書く所）。A と B には、バックエンドの遅れが `[INFO]` の 1 行だけで出ます。
- **B は、まだ何も書いていないのに 0 です。** B の雛形も登録の表も B のリポジトリに無いので、`check` から見ると、B は `addMemo` の書く所を持ちません（`[pending]` が出ません）。型の検査も、B の `service.ts` の型が登録の表に載るユースケースだけを求めるので、通ります（9.7 節）。

**3. バックエンド**: 同じ名前の枝で、`scaffold` の書いたものと、`SignedInUser` から名義を取る変更（7.10 節の 2）を入れます。

```bash
# backend/ で
git switch -c allow-b
# AddMemoBehavior.java と AddMemoBehaviorTest.java を直す（7.10 節の 2）
./gradlew build
git add -A && git commit -m "addMemo: B のサインインした人も保存する"
git push -u origin allow-b
```

枝のコミットで CI の並びを流すと、`[pending] 0`、`BUILD SUCCESSFUL` で 0 でした（`[INFO]` は出ませんでした）。

**4. B**: 同じ名前の枝で、`scaffold` の書いたものと、7.10 節の 3 を入れます。

```bash
# frontend-b/ で
git switch -c allow-b
# 7.10 節の 3 のファイルを書く
npm run typecheck && npm test && npx vite build
git add -A && git commit -m "addMemo: B のサインインした人が画面から始める"
git push -u origin allow-b
```

枝のコミットで CI の並びを流すと、0 でした:

```text
ref=allow-b
…
[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[INFO]: problems outside this project do not fail it (the diagrams, the backend); run `robustive check` in the folder of robustive.config.ts
…
      Tests  2 passed (2)
✓ built in 268ms
```

`the backend` は、親の `allow-b` が、まだバックエンドの `main` のコミットを指しているためです。`the diagrams` は、B の図の「呼び出し箇所なし」が、画面から呼んで消えたためです（作り直すのはコーディネーター）。

**5. 子が両方マージされたら、親**: サブモジュールの番号を進め、図を作り直し、全体を `--strict` で確かめてから、親をマージします。

```bash
# 親（allow-b の枝）で
git -C backend fetch && git -C backend checkout origin/main
git -C frontend-b fetch && git -C frontend-b checkout origin/main
npx robustive update                  # B の図: 呼び出し箇所なし → App
npx robustive check --strict          # 0
git add -A && git commit -m "addMemo: B のサインインした人も（サブモジュールを進める）"
git push --recurse-submodules=check origin allow-b
# 親の PR をマージ（手元では git merge --ff-only allow-b のあと push）
```

マージのあと、3 つの子の CI の並びを `main` で流し、3 つとも 0 でした（A と B は `Tests 2 passed (2)`、バックエンドは `BUILD SUCCESSFUL`）。

### 9.7 CI の見方の注意

- **この見方が緑でも、全体が合っているとは限りません。** `check --project` の番号は、その側の検査だけで決まります。相手の側の遅れ（9.6 節の 2 の、バックエンドの古い Java の層など）は、`[INFO]: problems outside this project do not fail it (…)` の 1 行だけです。全体は、親をマージする前に、親で、引数なしの `npx robustive check --strict` で確かめます。
- **フロントが、持ち物のユースケースを丸ごと書いていないことは、`check` が言います。** 手元で、親は B も始められる定義のまま、B だけを、雛形を入れる前のコミットに戻して流すと、引数なしの `npx robustive check` は 1 で、`[ERROR]: frontend-b/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts: the frontend choreography of memo.addMemo is missing (robustive scaffold generates it)` と言いました。`check --project frontend-b` も、同じ行で 1 でした。`check --project frontend-a` と `check --project backend` は 0 で、`[INFO]: problems outside this project do not fail it (… the frontend frontend-b); …` と言うだけでした。B の型の検査は、この形を止めません（土台の型は、B の表に載るユースケースだけを求めるため）。
- **choreography の鍵が足りない・余るは、`check` が見ません。** 手元で、A の choreography の goals の鍵を 1 つ消すと、`check --project frontend-a --strict` は 0 のまま、`vue-tsc -b` が `error TS2741: Property 'サインインしていない場合_フロントエンドはサインインを求める' is missing …` で 2 になりました。なので、フロントの CI は、型の検査も流します。
- **ほかのフロントの表が古くても、自分は緑です。** 手元で、B の `choreographies.generated.ts` に 1 行足して古くすると、`check --project frontend-a --strict` は 0 で、`[INFO]: problems outside this project do not fail it (the frontend frontend-b); …` と言いました。`check --project frontend-b --strict` は `[ERROR]: frontend-b/src/implementation/frontend-shared/choreographies.generated.ts: the registry table is out of date (robustive scaffold regenerates it)` で 1 でした。

## 10. つまずいた所と、直し方

### `the frontend choreography of memo.addMemo is missing` と言われる

9.7 節。定義で、B も始められるようにしたのに、B のリポジトリに、雛形（choreography のファイル）が入っていない形です。`check --project frontend-b` と、親の `check` が 1 になります。

- **直し方**: 雛形は、手で作りません。コーディネーターが、親で `npx robustive scaffold` を流し、B に書かれたものを、B の同じ名前の枝に入れます（7.10 節の順）。

### `vitest run` が、試験が無いと 1 で終わる

ユースケースを足す前のフロントと、持ち物のユースケースが無いフロント（7.6 節の B）で、`vitest run` は 1 でした。

- **直し方**: `scripts.test` を `vitest run --passWithNoTests` にします（4.1 節）。

### 手元の bare リポジトリで、サブモジュールが取り出せない

git 2.38.1 からの既定で、手元の道の URL のサブモジュールは `fatal: transport 'file' not allowed` で止まります。

- **直し方**: 手元で試すときだけ、`git -c protocol.file.allow=always …` を付けます。GitHub の `https://` の URL では要りません。

### `npm install` が `npm warn install-scripts` と言う

npm 11 で、`npm install -D vitest` などのときに出ました。依存は入り、型の検査、試験、ビルドは通りました。この文書では、そのままにしています。
