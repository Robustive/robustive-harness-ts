# 導入マニュアル 1: フルスタック TypeScript（フロントもバックも TypeScript のモノレポ）

最終更新: 2026-12-26（道具の直しに合わせて、通し直した）

このマニュアルは、Vite（Vue と TypeScript）のスケルトンに、道具 `robustive-harness-ts`（命令 `robustive`）を入れ、ユースケースを 1 つ足し、GitHub Actions で CI を流すまでの手順です。フロントもバックエンドも TypeScript で、リポジトリは 1 つです。

## 1. できあがる形

リポジトリは 1 つです。フロントの画面、ユースケースの定義、フロントとバックエンドの処理、振る舞いの試験、図が、同じリポジトリに入ります。

```text
memo-app/
├── .github/workflows/ci.yml        # CI（9 節）
├── .claude/                        # エージェントが読む規約の写しとスキル（道具が持つ）
├── CLAUDE.md                       # 印の間は、道具が持つ
├── robustive.config.ts             # 道具の設定
├── diagrams/                       # ロバストネス図と目次（道具が作る。コミットする）
├── package.json, package-lock.json
├── tsconfig.json                   # Vite のもの（参照だけ）
├── tsconfig.app.json, tsconfig.node.json, vite.config.ts, index.html
└── src/
    ├── App.vue, main.ts            # 画面（Vite のもの。App.vue は書き換える）
    ├── presentation/               # 画面の側の部品（このマニュアルで足す）
    ├── domain/                     # 定義、アクター、証拠の型、リポジトリの型
    │   ├── actors/index.ts
    │   ├── usecases/               # ユースケースの定義（ドメインごとのフォルダ）
    │   ├── models/
    │   └── repositories/
    ├── dependencies/               # リポジトリの実装（このマニュアルでは、メモリの中）
    └── implementation/
        ├── shared/                 # behavior（フロントとバックエンドで共有する処理）
        ├── frontend-shared/        # フロントの choreography とサービス
        ├── backend/                # バックエンドの口（usecaseApi.ts）と依存（dependencies.ts）
        └── test/                   # 振る舞いの試験と、その支え
```

言葉を 3 つ、先に説明します。

- **定義**: ユースケースのシナリオを、Robustive-ts の Scenes の形で書いたもの。これが正です。図と雛形は、定義から作ります。
- **behavior**: シーンごとの処理。フロントとバックエンドで、同じファイルを使います。
- **choreography**: behavior に、依存（フロントなら、バックエンドへ渡す口。バックエンドなら、リポジトリ）を渡し、画面の状態を変える処理（`mutation`）を添えるもの。フロント用とバックエンド用があります。

だれが何を書くか:

| 書くもの | だれが |
| --- | --- |
| 定義（`src/domain/usecases/<ドメイン>/<ユースケース>.ts`）、アクター、設定 | 人（かエージェント） |
| 雛形（behavior、choreography、振る舞いの試験の骨組み） | 道具（`scaffold`）が作り、人が埋める |
| 登録の表（`*.generated.ts`）、図、目次、規約の写し、スキル、`CLAUDE.md` の印の間 | 道具。手で直さない |
| 画面（`App.vue`）、リポジトリの実装、画面の状態 | 人 |
| HTTP のサーバ（バックエンドの口 `usecaseApi.ts` を、HTTP につなぐ所） | 人。**道具も、このマニュアルも、作りません** |

HTTP のサーバが無くても、振る舞いの試験は流れます。試験の支え（`src/implementation/test/support/scenario.ts`）が、フロントのサービスとバックエンドの口を、プロセスの中で直につなぐからです（HTTP を通しません）。

## 2. 前提と、確かめた範囲

確かめた版:

| もの | 版 |
| --- | --- |
| robustive-harness-ts | 0.3.0 以上（まだ npm に出ていません。確かめたのは、出す前の版です） |
| Robustive-ts（`init` が足す） | 1.5.0 |
| Node | 手元は 24.20.0（npm 11.19.0）。CI と同じ Node 22（22.14.0、npm 10.9.2）でも、9 節の命令を全部流しました |
| create-vite | 9.4.2（テンプレート `vue-ts`。Vue 3.5.48、Vite 8.4.6、TypeScript 6.0.3、vue-tsc 3.4.4） |
| vitest（`init` が足す） | 5.1.2 |
| git | 2.54.0 |
| JDK、Gradle | 要りません |

確かめた範囲:

- **流したもの**: 3 節から 8 節の命令の全部（2026-12-26 に、直した道具で、新しいフォルダで初めから通し直しました）。手元の bare のリポジトリ（`git init --bare`）を GitHub の代わりにして push し、新しく clone したフォルダで、9 節の CI の `run:` の命令を、同じ順に、Node 22 で流しました（全部 0 で終わりました）。`ci.yml` が YAML として読めることも、確かめました（npm の `yaml` で読みました）。7.2 節と 7.10 節の図は、画像にして、目で見ました（基本コースの線が緑）。
- **流していないもの**: GitHub にリポジトリを作ること（`gh repo create`）、GitHub への push、GitHub Actions の上での実行。
- 道具は、npm に出す前のパッケージのファイル（`.tgz`）から入れました。このマニュアルでは、npm から入れる形（`npm install -D @robustive/robustive-harness-ts`）で書きます。

## 3. スケルトンを作る（Vite）

```bash
# 作業のフォルダで
npm create vite@latest memo-app -- --template vue-ts --no-interactive
cd memo-app
git init -b main
npm install
```

できるもの（要るものだけ）: `package.json`、`tsconfig.json`、`tsconfig.app.json`、`tsconfig.node.json`、`vite.config.ts`、`.gitignore`、`src/App.vue`、`src/main.ts`。

Vite の `tsconfig.json` は、参照だけの形です。

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}
```

この形のままで進めます（直しません）。型の検査は `vue-tsc -b` で行います（理由は 6 節）。

## 4. robustive を入れて、`init`

```bash
# memo-app で
npm install -D @robustive/robustive-harness-ts
npx robustive init --lang ja --backend typescript --no-example
npm install
```

引数を全部渡すと、`init` は何も訊きません。引数が無いと、端末では、言語、プロジェクトを分けるか、バックエンドの言語、見本を置くかを訊きます（このマニュアルの答えは、`ja`、分けない、`typescript`、置かない）。

`init` の出力（始めと終わり）:

```text
# init

[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, vitest ^5.1.0; set scripts.test to "vitest run --passWithNoTests")
[exists]: tsconfig.json
[gen]: robustive.config.ts
[gen]: src/domain/usecases/
[gen]: src/domain/actors/index.ts
…
[gen]: src/domain/usecases/signIn.generated.ts
…
[gen]: CLAUDE.md

[gen] 26, [rewrite] 1, [exists] 1
[INFO]: Run "npm install" to install the added dependencies
```

`init` がしたこと:

- `package.json`: `dependencies` に `@robustive/robustive-ts`、`devDependencies` に `vitest` を足し、`scripts.test` を `vitest run --passWithNoTests` にしました。`typescript` は、スケルトンにもうある（`~6.0.3`）ので、足していません。`scripts` の鍵は、名前の順に並べ直されます（`dev`、`build`、`preview` の順が、`build`、`dev`、`preview`、`test` になります。中身は同じです）。
- `tsconfig.json`: もうあるので、触りません（`[exists]`）。
- `robustive.config.ts`: 設定を作りました。`project: "tsconfig.json"` は、Vite の参照だけの `tsconfig.json` のままで動きます。道具は、参照の先（`tsconfig.app.json` など）を、それぞれ読みます。
- 設定の `subjects.actors` は、`{ nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" }` です（1 行で置かれます）。`signsInAs` は「この種別は、サインインしていない人で、サインインすると `authenticatedUser` になる」という印です。5 節で、名前を直し、種別を足します。
- 土台: `src/domain`（アクター、ユースケースの一覧、指示の型、空の登録の表、サインインの対の表 `signIn.generated.ts`）、`src/implementation/shared`（behavior を Robustive-ts につなぐ橋、入口の型）、`src/implementation/frontend-shared`（フロントのサービス `trigger`、バックエンドへ渡す口）、`src/implementation/backend`（バックエンドの口 `usecaseApi.ts`、依存の組み立て `dependencies.ts`）、`src/implementation/test/support/scenario.ts`（振る舞いの試験の支え）。
- エージェントが読むもの: `.claude/rules/robustive-typescript.md`、`.claude/rules/robustive-definitions.md`（規約の写し）、`.claude/skills/robustive/`（スキル）、`CLAUDE.md`（印 `<!-- robustive:begin -->`〜`<!-- robustive:end -->` の間）。これらは道具が持ちます。手で直しません（道具を上げたら `npx robustive rules sync`）。

`init` は、HTTP のサーバと、フロントからバックエンドへ HTTP で届ける口を作りません（バックエンドが TypeScript のときは、道具が URL を決めないため）。

## 5. アクターを 4 つにする

アクター（ユースケースを始めるもの）の種別は、定義の `static authorizations` の鍵になります。`init` は `nobody`（サインインしていない人）と `authenticatedUser`（サインインした人）を置きます。ここに、`service`（定期の仕事など、画面の外から始めるもの）と `agent`（MCP などの入口から、バックエンドのシーンを直に始めるもの）を足します。

足す所は、ドメインの規約（`.claude/rules/robustive-definitions.md` の決まり 6）のとおり、4 か所です: 種別 `ActorKind`、種別のクラス、型 `Actor`、設定の `subjects.actors`。

`init` が置いたファイルの終わりの `isUnauthenticated`（サインインしていない人か）は、そのまま残します。これは、サインインの対の表（`src/domain/usecases/signIn.generated.ts`。設定の `signsInAs` から道具が作る）を読みます。バックエンドの口は、この関数が真を返す種別（`nobody`）が断られたときは 401、ほかの種別が断られたときは 403 を返します。

`src/domain/actors/index.ts`（全文。足したのは、`service` と `agent` の種別、`Service` と `Agent` のクラス、`Actor` に 2 つ、`isService` と `isAgent`）:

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
  service: "service",
  agent: "agent"
} as const

export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]

/** サインインしていない人 */
export class Nobody extends AbstractActor<null, ActorKind> {
  readonly kind = ActorKind.nobody

  constructor() {
    super(null)
  }
}

/** サインインした人が持つもの（中身は、プロダクトが決める） */
export type Account = { readonly id: string }

/** サインインした人 */
export class AuthenticatedUser extends AbstractActor<Account, ActorKind> {
  readonly kind = ActorKind.authenticatedUser
  readonly account: Account

  constructor(account: Account) {
    super(account)
    this.account = account
  }
}

/** サービス（定期の仕事など、画面の外から始めるもの）が持つもの */
export type ServiceIdentity = { readonly name: string }

/** サービス */
export class Service extends AbstractActor<ServiceIdentity, ActorKind> {
  readonly kind = ActorKind.service
  readonly identity: ServiceIdentity

  constructor(identity: ServiceIdentity) {
    super(identity)
    this.identity = identity
  }
}

/** エージェント（MCP などの入口から、バックエンドのシーンを直に始めるもの）が持つもの */
export type AgentIdentity = { readonly id: string }

/** エージェント */
export class Agent extends AbstractActor<AgentIdentity, ActorKind> {
  readonly kind = ActorKind.agent
  readonly identity: AgentIdentity

  constructor(identity: AgentIdentity) {
    super(identity)
    this.identity = identity
  }
}

/** ユースケースを始めるもの */
export type Actor = Nobody | AuthenticatedUser | Service | Agent

export const isNobody = (actor: Actor): actor is Nobody => actor.kind === ActorKind.nobody

export const isAuthenticatedUser = (actor: Actor): actor is AuthenticatedUser =>
  actor.kind === ActorKind.authenticatedUser

export const isService = (actor: Actor): actor is Service => actor.kind === ActorKind.service

export const isAgent = (actor: Actor): actor is Agent => actor.kind === ActorKind.agent

/**
 * サインインしていない人か（種別が、サインインの対の表 `signIn` の鍵にある。表は、設定の `subjects.actors` の
 * `signsInAs` から道具が作る）。断られたら 401 で、行き先のゴールへ
 */
export const isUnauthenticated = (actor: Actor): boolean =>
  Object.prototype.hasOwnProperty.call(signIn, actor.kind)
```

`robustive.config.ts` の `subjects`（`init` が 1 行で置いた所）を、次に置き換えます（ほかの行は、`init` が置いたまま）。名前は、図のアクターの名前になります。表に書いた名前は、シーンの名前の主語としても使えます（`エージェントは…`）。

```ts
  subjects: {
    actors: {
      nobody: { name: "だれでもない人", signsInAs: "authenticatedUser" },
      authenticatedUser: "サインインした人",
      service: "サービス",
      agent: "エージェント"
    }
  },
```

設定の全文（直したあと）:

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  architecture: "client-server",
  subjects: {
    actors: {
      nobody: { name: "だれでもない人", signsInAs: "authenticatedUser" },
      authenticatedUser: "サインインした人",
      service: "サービス",
      agent: "エージェント"
    }
  },
  rules: {
    paths: {
      typescript: [
        "src/implementation/**/*.ts",
        "src/presentation/**/*.ts",
        "src/**/*.tsx",
        "src/**/*.vue"
      ],
      definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"]
    }
  }
})
```

- `nobody` だけが、値を物（`{ name, signsInAs }`）で書きます。サインインしていない人の種別だからです。`init` が置いた `signsInAs: "authenticatedUser"` は、そのまま残します。
- `authenticatedUser`、`service`、`agent` は、名前の文字だけを書きます（`signsInAs` を書きません）。サービスとエージェントは、サインインしていない人ではないので、断られたら 401 でなく 403 になります。
- サインインの対の表（`signIn.generated.ts`）は、`robustive scaffold` が作り直します。このマニュアルでは、対（`nobody` → `authenticatedUser`）を変えないので、表は `init` が置いたままです。

ここでは、`service` と `agent` の種別とクラスを用意するだけです。それらが始めるユースケースは、まだ足しません。足すときは、そのユースケースの定義の `static authorizations` に、その鍵（`service`、`agent`）で、始められるシーンを書きます。読む所:

- エージェントが始めるシーン: `.claude/rules/robustive-definitions.md` の決まり 9（「バックエンドの中で動くアクターが主語のシーンも、入口にできる」。`エージェントはメモをまとめる` の例）。
- 入口のコード（MCP の道具、定期の仕事）を図に出す方法: 道具の README の「画面の外の入口（--entry）」（設定では `entries`）。

このプロダクトでは、Java のアクター（`AppActor.java`）と `ActorResolver` はありません（バックエンドが TypeScript のため）。要求からアクターを決める所は、HTTP のサーバと一緒に、プロダクトが書きます。

## 6. ここまでを確かめる

```bash
# memo-app で
npx robustive check
npx vue-tsc -b
npm test
npx vite build
```

出る文の終わり:

```text
$ npx robustive check
[INFO]: no use case definitions yet (src/domain/usecases)
[ok]: .claude/rules/robustive-typescript.md
[ok]: .claude/rules/robustive-definitions.md
[ok]: .claude/skills/robustive/
[ok]: CLAUDE.md

$ npx vue-tsc -b
（何も出ずに 0）

$ npm test
No test files found, exiting with code 0

$ npx vite build
✓ built in 249ms
```

型の検査について:

- **`vue-tsc -b` を使います。** スケルトンの `npm run build` も、中で `vue-tsc -b` を流します。参照の先（`tsconfig.app.json` と `tsconfig.node.json`）を、両方とも見ます。`tsconfig.app.json` の `include` は `src/**/*.ts` を含むので、道具の土台と雛形も、ここで見られます。
- `npx tsc -p tsconfig.app.json --noEmit` は、`src/main.ts(3,17): error TS2307: Cannot find module './App.vue' …` で止まります。`tsc` は `.vue` を読めないためです。
- `npx tsc --noEmit`（`-p` なし）は、0 で終わりますが、何も見ていません。参照だけの `tsconfig.json` は `files: []` なので、型の誤りがあっても 0 です（わざと誤りを入れて確かめました）。

試験について: この時点では試験のファイルが無いので、`npx vitest run` は 1 で終わります。`npm test`（`init` が置いた `vitest run --passWithNoTests`）なら 0 です。7 節で試験を足したあとは、どちらも 0 です。

## 7. ユースケースを 1 つ足す

題材は、メモを書くユースケース `memo.addMemo` です。サインインした人だけが書けます。サインインしていない人が始めると、サインインを求めるゴールで終わります。

手順は、道具のスキル（`.claude/skills/robustive/add-usecase.md`）の順です: 定義を書く → `visualize`（図）→ `scaffold`（雛形）→ 埋める → 画面から呼ぶ → `update` と `check` → 型の検査と試験。

### 7.1 定義を書く

`src/domain/usecases/memo/addMemo.ts`（全文）:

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

/** usecase: メモを書く（`memo.addMemo`）。サインインした人だけが書ける */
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
  /** サインインした人だけが、画面から始め、バックエンドが受ける */
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを保存する"] }
  } satisfies Authorizations<AddMemoScenes, ActorKind>
}
```

- フォルダ（`memo`）がドメイン、ファイルの名前（`addMemo`）がユースケースの名前です。
- 分岐（basics の並びの次でない行き先）は、元のシーンに `@next` で書きます。
- `static authorizations` には、始められる種別だけを書きます。`nobody`、`service`、`agent` は書きません（書かないのと、空の並びは、同じ意味です）。
- `バックエンドはメモを保存する` は、バックエンドが外から受けるシーン（入口）です。だから、`authenticatedUser` の並びに入れます。

### 7.2 図を作る

```bash
# memo-app で
npx robustive visualize
```

```text
[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
memo
  └─ addMemo
        [gen]: diagrams/memo/addMemo.robustive.svg

[gen] 1, [exists] 0
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
[gen]: diagrams/memo/README.md
[gen]: diagrams/README.md
```

- 図は `diagrams/memo/addMemo.robustive.svg` です。ブラウザやエディタのプレビューで、画像として見られます。流れが正しいかを、ここで、人が確かめます。
- 「呼び出し箇所なし」の赤いバウンダリが出ます。画面から、まだ呼んでいないからです。この時点では、それでかまいません。
- `the screen list "Views" is not found` は、画面の一覧（`Boundaries` と `Views`）が無いという知らせです。無い間は、画面のバウンダリの名前が、呼び出したファイルの名前（`App`）になります。`check` は落としません。
- 成功のゴール（`フロントエンドはメモを一覧に足す`）は、名前に条件（`<条件>場合_`）を付けません。条件の無いゴールは、基本コースの行き先になり、そこへの線が緑で描かれます（アクター → 画面 → `バックエンドはメモを保存する` → `フロントエンドはメモを一覧に足す` → 元の画面）。条件の付いた `サインインしていない場合_…` への線は、黒です。

### 7.3 雛形を作る

```bash
# memo-app で
npx robustive scaffold
```

```text
# TypeScript

memo
  └─ addMemo
        [gen]: src/implementation/shared/behaviors/memo/addMemo.behavior.ts
        [gen]: src/implementation/backend/choreographies/memo/addMemo.choreography.ts
        [gen]: src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts
        [gen]: src/implementation/test/behavior/memo/addMemo.behavior.spec.ts

[gen] 4, [exists] 0, [missing] 0

# Registry

[rewrite]: src/domain/usecases/requirements.generated.ts
[exists]: src/domain/usecases/signIn.generated.ts
[rewrite]: src/implementation/frontend-shared/choreographies.generated.ts
[rewrite]: src/implementation/backend/choreographies.generated.ts

[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.
```

登録の表（`*.generated.ts`）は、`scaffold` が毎回作り直します（中身が同じなら `[exists]`）。定義を足して `scaffold` を流さないと、表が古いと `check` が 1 にします。

雛形のまま、`npx vue-tsc -b` は通ります。`npx robustive check` は 0 で、まだ書いていない所を `[pending]` で言います:

```text
memo
  └─ addMemo
        [unchanged]
        [pending]: basics/ユーザはメモを書く (src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: entry of basics/バックエンドはメモを保存する (src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: basics/バックエンドはメモを保存する (src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: goals/フロントエンドはメモを一覧に足す (src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)
        [pending]: goals/サインインしていない場合_フロントエンドはサインインを求める (src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 5
```

`npx robustive check --strict` は、`[pending]` が残る間は 1 です。

### 7.4 保存先（リポジトリ）を用意する

バックエンドの依存を 1 つ持たせます。メモを足すリポジトリです。ドメインの規約（決まり 11 と 14）に合わせ、リポジトリの関数は、生のアカウントの id でなく、証拠（「この人は、自分のメモを書ける」という型の印つきの値）を受けます。

`src/domain/models/memoEvidence.ts`（全文）:

```ts
import type { Evidence } from "@robustive/robustive-harness-ts"
import type { AuthenticatedUser } from "../actors"

/** サインインした人が、自分のメモを書ける証拠 */
export type MemoWriteAccess = Evidence<"MemoWrite", { readonly accountId: string }>

/** 宣言で絞ったアクター（サインインした人）を受け、本人のアカウントで作る */
export const memoWriteAccessOf = (actor: AuthenticatedUser): MemoWriteAccess =>
  ({ accountId: actor.account.id }) as MemoWriteAccess
```

`src/domain/repositories/memo.repository.ts`（全文）:

```ts
import type { MemoWriteAccess } from "../models/memoEvidence"

export interface MemoRepository {
  /** メモを足す（書いた人は、証拠から取る）。足したメモの id を返す */
  add(access: MemoWriteAccess, title: string, body: string): Promise<{ readonly id: string }>
}
```

`src/dependencies/memoryMemoRepository.ts`（全文。メモリの中の置き物）:

```ts
import type { MemoRepository } from "../domain/repositories/memo.repository"

type Row = { readonly authorId: string; readonly title: string; readonly body: string }

/** メモリの中の実装（プロセスを止めると消える） */
export function memoryMemoRepository(rows: Map<string, Row> = new Map()): MemoRepository {
  return {
    add: async (access, title, body) => {
      const id = `memo-${rows.size + 1}`
      rows.set(id, { authorId: access.accountId, title, body })
      return { id }
    }
  }
}
```

### 7.5 behavior を埋める

雛形の `throw new Error("NotImplementedYet: …")` を、注釈にある次のシーンへの `return` に書き換えます。権限で断られたときの行き先（雛形の終わりの注釈 `unauthorized`）は、注釈を外して、ゴールを選びます。

`src/implementation/shared/behaviors/memo/addMemo.behavior.ts`（全文）:

```ts
import type { Actor } from "../../../../domain/actors"
import { memoWriteAccessOf } from "../../../../domain/models/memoEvidence"
import type { MemoRepository } from "../../../../domain/repositories/memo.repository"
import { R } from "../../../../domain/usecases"
import { AddMemoScenario, type AddMemoScenes } from "../../../../domain/usecases/memo/addMemo"
import {
  type Endpoints,
  entrypointsOf,
  entryRefusalOf,
  InvalidEntryValues,
  type WithEndpoints
} from "../../endpoints"
import type { HandOverToBackend } from "../../handOverToBackend"
import type { Behavior, Scenario, UnauthorizedGoals } from "../../scenarioDelegate"

const { basics: EB } = R.memo.addMemo.keys

/** 始めるシーンの宣言（シーンの本体で、アクターの型を絞る） */
const entrypoints = entrypointsOf(AddMemoScenario)

/** 入口（バックエンドが外から受けるシーンと、来る値の形） */
export type AddMemoEndpoints = Endpoints<
  AddMemoScenes,
  Pick<AddMemoScenes["basics"], typeof EB.バックエンドはメモを保存する>
>

export type AddMemoDependencies = {
  frontend: { handOverToBackend: HandOverToBackend<AddMemoScenes, AddMemoEndpoints> }
  backend: { memos: MemoRepository }
}

export function createAddMemoBehavior({
  frontend,
  backend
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

  return (actor: Actor, scenario: Scenario<AddMemoScenes>) => ({
    endpoints: {
      basics: {
        // 来た値の形だけを確かめて、同じ名前のシーンへ進む
        [EB.バックエンドはメモを保存する]: async ({ title, body }) => {
          if (typeof title !== "string") throw new InvalidEntryValues("title")
          if (typeof body !== "string") throw new InvalidEntryValues("body")
          return scenario.just(scenario.basics.バックエンドはメモを保存する({ title, body }))
        }
      }
    },
    unauthorized: {
      basics: {
        [B.ユーザはメモを書く]: () =>
          scenario.goals.サインインしていない場合_フロントエンドはサインインを求める(),
        [B.バックエンドはメモを保存する]: () =>
          scenario.goals.サインインしていない場合_フロントエンドはサインインを求める()
      }
    } satisfies UnauthorizedGoals<typeof AddMemoScenario.authorizations, AddMemoScenes>,
    [B.ユーザはメモを書く]: ({ title, body }) =>
      frontend.handOverToBackend(scenario.basics.バックエンドはメモを保存する({ title, body }), scenario),
    [B.バックエンドはメモを保存する]: async ({ title, body }) => {
      // 名義は、アクターから取る（宣言で型を絞る。絞れなければ断る）
      if (!entrypoints.basics[B.バックエンドはメモを保存する].canBeInteractedBy(actor)) {
        return Promise.reject(entryRefusalOf(actor, B.バックエンドはメモを保存する))
      }
      const { id } = await backend.memos.add(memoWriteAccessOf(actor), title, body)
      return scenario.just(scenario.goals.フロントエンドはメモを一覧に足す({ id, title }))
    }
  })
}
```

- `endpoints` の入口は、来た値の形だけを確かめます。形が悪ければ `InvalidEntryValues`（バックエンドの口は 400）。
- `unauthorized` は、サインインしていない人（設定で `signsInAs` を持つ `nobody`）が断られたときの行き先です。バックエンドの口は、401 で、本文にこのゴールを返します。鍵は、サインインしたあとの種別（`authenticatedUser`）が始められるシーンの全部です（型 `UnauthorizedGoals` が、足りない鍵を止めます）。

ここで `npx vue-tsc -b` を流すと、バックエンドの依存を渡していないので、止まります:

```text
src/implementation/backend/dependencies.ts(24,14): error TS2741: Property 'memo' is missing in type '{}' but required in type 'Written<BackendChoreographyDependencies>'.
```

### 7.6 `dependencies.ts` に、依存を書き足す

`src/implementation/backend/dependencies.ts` は、`init` が置いたファイルです（プロダクトのもの。手で直してよい）。2 か所を直します。

頭の読み込みに 1 行足します:

```ts
import { memoryMemoRepository } from "../../dependencies/memoryMemoRepository"
import { requirements } from "../../domain/usecases/requirements.generated"
```

`backendDependencies` を、次に置き換えます（`{}` だった所）:

```ts
export const backendDependencies: Written<Needed> = {
  memo: { addMemo: { memos: memoryMemoRepository() } }
}
```

依存の無いユースケースは、ここに書かなくてかまいません。

### 7.7 フロントの choreography を埋める

goals のガワ（`mutation`）を、画面の状態を変える処理に書き換えます。状態の置き場は、フロントの choreography が受けるもの（`FrontendChoreographyContext`）に足します。振る舞いの試験の支えは、状態を渡さずにサービスを作るので、省ける項目（`state?`）にします。

`src/implementation/frontend-shared/choreographies/context.ts`（全文）:

```ts
import type { BackendPort } from "../../shared/handOverToBackend"

/** 画面が見る状態（画面が Vue の reactive で作って渡す） */
export type FrontendState = {
  /** 一覧に出すメモ */
  memos: { id: string; title: string }[]
  /** サインインを求めるか */
  signInRequired: boolean
}

/**
 * フロントの choreography が受けるもの（画面の側の道具）。状態の置き場（Vue の reactive、React の store など）を足すときは、
 * ここに足す
 */
export type FrontendChoreographyContext = {
  readonly backend: BackendPort
  /** 画面の状態（振る舞いの試験では、渡さない） */
  readonly state?: FrontendState
}
```

`src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts` の `mutation` を、次に置き換えます（ほかは雛形のまま）:

```ts
  const mutation = (): Mutation<AddMemoScenes> => ({
    [G.フロントエンドはメモを一覧に足す]: ({ id, title }) => {
      context.state?.memos.push({ id, title })
    },
    [G.サインインしていない場合_フロントエンドはサインインを求める]: () => {
      if (context.state !== undefined) context.state.signInRequired = true
    }
  })
```

バックエンドの choreography（`src/implementation/backend/choreographies/memo/addMemo.choreography.ts`）は、雛形のままです。

### 7.8 振る舞いの試験を埋める

骨組みの置き物 `todo("…")` を、値とアクターに置き換えます。バックエンドでだけ断られる道筋は、3 つめの引数に `{ backendActor: new Nobody() }` を渡します。

`src/implementation/test/behavior/memo/addMemo.behavior.spec.ts`（全文）:

```ts
import { describe, expect, it } from "vitest"
import { AuthenticatedUser, Nobody } from "../../../../domain/actors"
import { R } from "../../../../domain/usecases"
import { useScenarioRunner } from "../../support/scenario"

describe(R.memo.keys.addMemo, () => {
  const U = R.memo.addMemo
  const scenario = useScenarioRunner()

  describe("Basics", () => {
    describe(U.keys.basics.ユーザはメモを書く, () => {
      it("should follow the basic course", async () => {
        const result = await scenario.run(
          U.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳を買う" }),
          new AuthenticatedUser({ id: "u-1" })
        )
        expect(result.path).toEqual([
          U.keys.basics.ユーザはメモを書く,
          U.keys.basics.バックエンドはメモを保存する,
          U.keys.goals.フロントエンドはメモを一覧に足す
        ])
      })
    })
  })

  describe("Alternatives", () => {
    describe(U.keys.basics.ユーザはメモを書く, () => {
      describe(U.keys.goals.サインインしていない場合_フロントエンドはサインインを求める, () => {
        it(`should reach ${U.keys.goals.サインインしていない場合_フロントエンドはサインインを求める}`, async () => {
          const result = await scenario.run(
            U.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳を買う" }),
            new Nobody()
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザはメモを書く,
            U.keys.goals.サインインしていない場合_フロントエンドはサインインを求める
          ])
        })
      })
    })
    describe(U.keys.basics.バックエンドはメモを保存する, () => {
      describe(U.keys.goals.サインインしていない場合_フロントエンドはサインインを求める, () => {
        it(`should reach ${U.keys.goals.サインインしていない場合_フロントエンドはサインインを求める}`, async () => {
          const result = await scenario.run(
            U.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳を買う" }),
            new AuthenticatedUser({ id: "u-1" }),
            { backendActor: new Nobody() }
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザはメモを書く,
            U.keys.basics.バックエンドはメモを保存する,
            U.keys.goals.サインインしていない場合_フロントエンドはサインインを求める
          ])
        })
      })
    })
  })
})
```

```bash
# memo-app で
npx vue-tsc -b
npx vitest run
npx robustive check
```

```text
$ npx vitest run
 Test Files  1 passed (1)
      Tests  3 passed (3)

$ npx robustive check
…
memo
  └─ addMemo
        [unchanged]

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
…
```

`[pending]` が消えました。「呼び出し箇所なし」は、まだ残ります。ただし、図（基準）にも同じ赤があるので、`check` も `check --strict` も 0 です。呼び出しが無いことは、`operations with no call site` の一覧で言われるだけです（落としません）。

### 7.9 画面から呼ぶ

画面から、`trigger(R.memo.addMemo.basics.ユーザはメモを書く(…), actor)` で始めます。`trigger` は、フロントのサービス（`createFrontendService`）が持ちます。サービスを作るには、バックエンドへ届ける口（`BackendPort`）が要ります。HTTP で届ける口を、画面の側に書きます。

`src/presentation/httpBackendPort.ts`（全文）:

```ts
import type { BackendPort } from "../implementation/shared/handOverToBackend"

/**
 * バックエンドの HTTP の口へ、要求を届ける。受ける HTTP のサーバ（`createUsecaseApi` をつなぐ所）は、プロダクトが作る。
 * 道（`/api/usecase`）は、そのサーバと合わせる
 */
export const httpBackendPort =
  (baseUrl: string): BackendPort =>
  async (request) => {
    const response = await fetch(`${baseUrl}/api/usecase`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      credentials: "include"
    })
    const body: unknown = await response.json().catch(() => undefined)
    return { status: response.status, body }
  }
```

道 `/api/usecase` は、このマニュアルで決めた仮のものです。受けるサーバは作りません。サーバを書くときは、届いた本文（`UsecaseRequest`）と、要求から決めたアクターを、`createUsecaseApi({ choreographies: createBackendChoreographyTable() })` が返す関数に渡し、返る `{ status, body }` を、そのまま応答にします。

`src/App.vue`（全文。スケルトンの中身を置き換える）:

```vue
<script setup lang="ts">
import { reactive, ref } from "vue"
import { type Actor, Nobody } from "./domain/actors"
import { R } from "./domain/usecases"
import type { FrontendState } from "./implementation/frontend-shared/choreographies/context"
import { createFrontendService } from "./implementation/frontend-shared/service"
import { httpBackendPort } from "./presentation/httpBackendPort"

const state = reactive<FrontendState>({ memos: [], signInRequired: false })
const service = createFrontendService({ backend: httpBackendPort(""), state })

// アクターは、サインインの仕組みが決める（ここでは、まだサインインしていない人）
const actor: Actor = new Nobody()

const title = ref("")
const body = ref("")

async function addMemo() {
  await service.trigger(
    R.memo.addMemo.basics.ユーザはメモを書く({ title: title.value, body: body.value }),
    actor
  )
}
</script>

<template>
  <form @submit.prevent="addMemo">
    <input v-model="title" placeholder="題" />
    <textarea v-model="body" placeholder="本文" />
    <button type="submit">メモを書く</button>
  </form>
  <p v-if="state.signInRequired">サインインしてください</p>
  <ul>
    <li v-for="memo in state.memos" :key="memo.id">{{ memo.title }}</li>
  </ul>
</template>
```

アクターが `Nobody` なので、ボタンを押すと、フロントで断られ、「サインインしてください」が出ます（バックエンドへは届きません）。サインインの仕組みを作ったら、`AuthenticatedUser` を渡します。`src/components/HelloWorld.vue` は使わなくなります（残しても、型の検査とビルドは通ります）。

### 7.10 図を作り直して、確かめる

画面から呼んだので、図が今の定義とコードからずれます。`check` は 0 ですが、`check --strict` は 1 です:

```text
$ npx robustive check
memo
  └─ addMemo
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams
```

`update` で図を作り直します（端末では、書く前に訊きます）。

```bash
# memo-app で
npx robustive update
```

```text
[INFO]: treated as a rename: diagrams/memo/addMemo.robustive.svg: boundary:呼び出し箇所なし@basics/ユーザはメモを書く → boundary:App
memo
  └─ addMemo
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[gen]: diagrams/memo/addMemo.robustive.svg
[gen]: diagrams/memo/README.md
[gen]: diagrams/README.md
```

赤いバウンダリが、`App`（呼び出したファイルの名前）に変わりました。位置は引き継がれます。

最後に、CI と同じ命令を流します:

```bash
# memo-app で
npx robustive check --strict
npx vue-tsc -b
npx vitest run
npx vite build
```

```text
$ npx robustive check --strict
memo
  └─ addMemo
        [unchanged]

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1
[ok]: .claude/rules/robustive-typescript.md
[ok]: .claude/rules/robustive-definitions.md
[ok]: .claude/skills/robustive/
[ok]: CLAUDE.md

$ npx vitest run
 Test Files  1 passed (1)
      Tests  3 passed (3)

$ npx vite build
✓ built in 53ms
```

全部 0 です。もう一度 `npx robustive scaffold` を流すと、全部 `[exists]` で、試験の無い道筋も言われません。

## 8. GitHub に置く

### 8.1 `.gitignore`

Vite のスケルトンの `.gitignore` のままで足ります（直しません）。`node_modules` と `dist` は、もう外れています。`vue-tsc -b` の `*.tsbuildinfo` は `node_modules/.tmp/` に出るので、外れます。

次のものは、**コミットします**（外さない）:

- `diagrams/`（図と目次）: `check` が比べる基準です。
- `.claude/` と `CLAUDE.md`: `check` が、規約の写しとスキルと節の古さを見ます。無いと `check` が 1 になります。
- `package-lock.json`: CI の `npm ci` が使います。

### 8.2 コミットして、リポジトリを作り、push する

```bash
# memo-app で
git add .
git commit -m "Start"
```

GitHub CLI（`gh`）を使うとき（流していません）:

```bash
# memo-app で
gh repo create memo-app --private --source=. --remote=origin --push
```

GitHub の画面で作るとき（「Create a new repository」で、README や `.gitignore` を足さずに、空のリポジトリを作る）:

```bash
# memo-app で
git remote add origin git@github.com:<あなた>/memo-app.git
git push -u origin main
```

確かめたのは、GitHub の代わりに、手元の bare のリポジトリを使った形です:

```bash
git init --bare ../remote/memo-app.git
git remote add origin ../remote/memo-app.git
git push -u origin main
```

このパターンには、サブモジュールはありません。

## 9. GitHub Actions の CI

`.github/workflows/ci.yml`（全文）:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-node@v5
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx robustive check --strict
      - run: npx vue-tsc -b
      - run: npx vitest run
      - run: npx vite build
```

1 行ずつ:

| 行 | 何をするか |
| --- | --- |
| `on: push: branches: [main]` と `pull_request:` | main への push と、PR で流す |
| `runs-on: ubuntu-latest` | Linux の上で流す |
| `actions/checkout@v5` | リポジトリを取り出す |
| `actions/setup-node@v5`（`node-version: 22`、`cache: npm`） | Node 22 を入れ、npm の取り置きを使う（`package-lock.json` を鍵にする） |
| `npm ci` | `package-lock.json` のとおりに、依存を入れる |
| `npx robustive check --strict` | 定義、コード、図（基準）を比べる。`unchanged` でないもの（図を作り直していない、`[pending]` が残る）があれば 1。規約の写しなどが古くても 1 |
| `npx vue-tsc -b` | 型の検査（`.vue` も、道具の土台と雛形も） |
| `npx vitest run` | 振る舞いの試験（フロントとバックエンドを、プロセスの中で直につなぐ） |
| `npx vite build` | 画面のビルド |

- 型の検査は、`tsc` でなく `vue-tsc -b` です（6 節）。
- `npx vite build` の代わりに `npm run build`（`vue-tsc -b && vite build`）とも書けますが、型の検査が 2 度になるので、分けています。
- 非公開のリポジトリでサブモジュールを取るときのトークンの置き方: このパターンには、ありません（サブモジュールを使いません）。

書いたら、コミットして push します:

```bash
# memo-app で
git add .github/workflows/ci.yml
git commit -m "Add CI"
git push
```

確かめたこと: 手元の bare のリポジトリから新しく clone したフォルダで、Node 22.14.0 にして、`run:` の 5 つの命令を、この順に流しました。全部 0 で、clone したフォルダの `git status` は、何も変わっていませんでした。GitHub Actions の上では、流していません。

```bash
git clone ../remote/memo-app.git ci-clone
cd ci-clone
npm ci && npx robustive check --strict && npx vue-tsc -b && npx vitest run && npx vite build
```

## 10. つまずいた所と、直し方

### `npx tsc -p tsconfig.app.json --noEmit` が `.vue` で止まる

```text
src/main.ts(3,17): error TS2307: Cannot find module './App.vue' or its corresponding type declarations.
```

`tsc` は `.vue` を読めません。**直し方**: `npx vue-tsc -b` を使います。

### `npx tsc --noEmit` が、型の誤りがあっても 0 になる

参照だけの `tsconfig.json` は `files: []` なので、`-p` も `-b` も無い `tsc` は、何も見ません。**直し方**: `npx vue-tsc -b` を使います。

### 試験が無い間、`npx vitest run` が 1 で終わる

`No test files found` で 1 です。**直し方**: 試験を足すまでは `npm test`（`init` が置いた `vitest run --passWithNoTests`）を使います。ユースケースを 1 つ足せば、骨組みの試験ができるので、`npx vitest run` も 0 になります。

### behavior に依存を足すと、`dependencies.ts` で型の検査が止まる

```text
src/implementation/backend/dependencies.ts(24,14): error TS2741: Property 'memo' is missing in type '{}' but required in type 'Written<BackendChoreographyDependencies>'.
```

書き忘れを止めるためのものです。**直し方**: 7.6 節のとおり、`backendDependencies` に `<ドメイン>: { <ユースケース>: { … } }` を足します。

### 画面から呼んだあと、`check --strict` が 1 になる

`[resolved]: operation with no call site: basics/ユーザはメモを書く` と言われます。図（基準）が、まだ「呼び出し箇所なし」のままだからです。**直し方**: `npx robustive update` で図を作り直し、図と目次をコミットします。

### `the screen list "Views" is not found in --source` と、毎回言われる

画面の一覧（`Boundaries` と `Views`）を書いていない間の知らせです。`check` は落としません。図のバウンダリの名前は、呼び出したファイルの名前（`App`）になります。**直し方**: 画面の名前を図に出したくなったら、ドメインの規約の決まり 13 と、実装の規約の決まり 8 の形で、画面の一覧を書きます。
