# 導入マニュアル 2: フロントが TypeScript、バックエンドが Java のモノレポ

最終更新: 2026-12-26（道具の直しに合わせて、通し直した）

リポジトリ 1 つに、画面（Vite と Vue の TypeScript）と、バックエンド（Java と Spring Boot）を並べる形です。robustive を入れて、アクターを 4 つにし、ユースケースを 1 つ足し、GitHub Actions の CI を置くところまでを、順に書きます。

この文書で使う、道具の言葉:

- **定義**: ユースケースを書いた TypeScript のファイル（Robustive-ts の Scenes と、`Scenario` を継ぐクラス）。正はここです。図と雛形は、ここから作ります。
- **中立の形**: 定義を、言語によらない JSON にしたもの（`contract/scenes.json`）。Java のコードは、ここから作ります。
- **道具が持つ層**: `robustive scaffold` が毎回作り直す Java（`java/*/src/generated/java` の下）。手で直しません。
- **手で書く層**: Java の振る舞い（`<Usecase>Behavior`）と、その試験。`scaffold` は、無いときだけ骨組みを作ります。
- **Usecase API**: Java のバックエンドの入口。`POST /api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}` を受けて、ユースケースを流します。

## 1. できあがる形

リポジトリは 1 つです。根が Vite のプロジェクトで、Java は `java/` の下に入ります。

```text
memo-app/                         ← リポジトリの根（Vite のプロジェクト）
├── .github/workflows/ci.yml      ← CI（ジョブ 2 つ: frontend と backend）
├── .claude/                      ← エージェントが読む規約の写しとスキル（道具が持つ）
├── CLAUDE.md                     ← 印の間の節は道具が持つ。印の外は自由
├── robustive.config.ts           ← 道具の設定
├── package.json, package-lock.json
├── tsconfig.json, tsconfig.app.json, tsconfig.node.json   ← Vite のまま
├── vite.config.ts                ← /api を Java へ回すプロキシを足す
├── contract/scenes.json          ← 中立の形（道具が作る）
├── diagrams/                     ← ロバストネス図と目次（道具が作る。人が位置を直す）
├── src/
│   ├── App.vue                   ← 画面。ユースケースを始める
│   ├── domain/
│   │   ├── actors/index.ts       ← アクター（TypeScript）
│   │   ├── usecases/memo/addMemo.ts   ← 定義
│   │   └── usecases/*.generated.ts    ← 登録の表と、サインインの対の表（道具が作る）
│   └── implementation/
│       ├── shared/behaviors/memo/addMemo.behavior.ts
│       ├── frontend-shared/      ← 画面の側（choreography、サービス、httpBackendPort.ts）
│       └── test/frontend-shared/addMemo.spec.ts
└── java/                         ← Gradle のプロジェクト（rootProject.name は java）
    ├── gradlew, gradle/wrapper/
    ├── settings.gradle.kts, build.gradle.kts
    ├── domain/
    │   ├── src/main/java/…/domain/actors/AppActor.java        ← アクター（Java）
    │   └── src/generated/java/…                                ← 道具が持つ層
    └── implementation/
        ├── src/main/java/…/implementation/backend/            ← Usecase API（Spring Boot の入口）
        ├── src/main/java/…/implementation/behaviors/memo/AddMemoBehavior.java
        ├── src/main/java/…/dependencies/InMemoryMemoStore.java
        ├── src/test/java/…
        └── src/generated/java/…                                ← 道具が持つ層
```

だれが何を書くか:

| 書くもの | だれが |
| --- | --- |
| 定義（`src/domain/usecases/`）、アクター | 人かエージェント |
| TypeScript の behavior、choreography、画面、試験 | 人かエージェント（`scaffold` が雛形を作る） |
| Java の振る舞いと試験、`BackendDependencies.java`、`ActorResolver` の部品 | 人かエージェント（`scaffold` が骨組みを作る） |
| 中立の形、道具が持つ Java の層、`*.generated.ts`、図の中身、規約の写し、スキル、`CLAUDE.md` の印の節 | 道具（手で直さない） |

## 2. 前提と、確かめた範囲

確かめた版（2026-12-26、macOS）:

| もの | 版 |
| --- | --- |
| `@robustive/robustive-harness-ts` | 0.3.0 以上（確かめたのは、公開前の 0.2.0 の包み。0.3.0 は、まだ npm に出ていない） |
| `@robustive/robustive-ts` | 1.5.0（`init` が `^1.5.0` を足す） |
| Node / npm | 24.20.0 / 11.19.0（手元）。Node は 20 以上が要る。CI は Node 22 |
| create-vite / Vite / Vue | 9.4.2 / 8.4.6 / 3.5.48（テンプレート `vue-ts`） |
| TypeScript / vue-tsc / vitest | 6.0.3（Vite のスケルトンの版）/ 3.4.4 / 5.1.2 |
| JDK | 25（OpenJDK 25.0.5.1） |
| Gradle | 9.9.4（wrapper を作るためだけに使う。以後は `./gradlew`） |
| Spring Boot / robustive-java | 4.2.0 / `io.github.robustive:robustive-java:0.1.0`（`init` が置く Gradle の設定のまま） |
| git | 2.54.0 |

**通したもの**（手元で流して、結果を見た）:

- 新しいフォルダで、3 節から 7 節の命令の全部。`robustive check`、`vue-tsc -b`、`vitest`、`vite build`、`./gradlew build`。
- サーバを起こして、`curl` で 200、401（本文がゴール）、400、403（エージェントとサービス）を見た（起こし方は jar。`./gradlew :implementation:bootRun` は流していない）。
- Vite の開発サーバのプロキシ越しに、`curl` と、Node から呼んだ `httpBackendPort` で、200 と 401 を見た。
- 手元の bare リポジトリ（`git init --bare`）に push し、新しく clone したフォルダで、`ci.yml` の `run:` の命令を、同じ順に全部流した。
- `ci.yml` が YAML として読めること（Ruby の `YAML.load_file`）。

**通していないもの**:

- GitHub でのリポジトリの作成と push（手元の bare リポジトリで代えた）。
- GitHub Actions での実行（`actions/*` と `gradle/actions/setup-gradle` は流していない。Node 22 でも流していない）。
- ブラウザで画面を開いて、ボタンを押すこと（画面からの呼び出しは、vitest と、`httpBackendPort` を Node から呼ぶ形で確かめた）。

## 3. スケルトンを作る（Vite）

```bash
npm create vite@latest memo-app -- --template vue-ts --no-interactive
cd memo-app
git init -b main
npm install
```

できるもの: `package.json`（`dev`、`build`、`preview`）、`tsconfig.json`（参照だけ）、`tsconfig.app.json`、`tsconfig.node.json`、`vite.config.ts`、`src/App.vue`、`.gitignore`（`node_modules`、`dist` などを外す）。

## 4. robustive を入れて、`init`

```bash
# memo-app で
npm install -D @robustive/robustive-harness-ts
npx robustive init --lang ja --backend java --base-package com.example.memo --no-example
npm install          # init は package.json に依存を書くだけ。入れるのは人
```

- 端末で流すと、引数を全部渡しても、`Split into projects (frontend, backend, contract in their own folders)? [y/N]` を訊きます。このパターンは分けないので、そのまま Enter（N）です。
- `--base-package` は、Java のパッケージの根です。`java/…/com/example/memo/…` の道になります。

出力（抜粋）:

```text
# init

[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, vitest ^5.1.0; set scripts.test to "vitest run --passWithNoTests")
[exists]: tsconfig.json
[gen]: robustive.config.ts
…
[gen]: src/domain/usecases/signIn.generated.ts
…
[gen]: src/implementation/frontend-shared/httpBackendPort.ts
[gen]: java/settings.gradle.kts
…
[gen]: java/implementation/src/main/java/com/example/memo/implementation/shared/ActorRefusal.java
…
[gen]: java/implementation/src/test/java/com/example/memo/implementation/backend/UsecaseApiTest.java
…
[gen]: CLAUDE.md

[gen] 47, [rewrite] 1, [exists] 1
[INFO]: Run "npm install" to install the added dependencies
[INFO]: build the backend with "gradle build" in java (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too
[INFO]: when you add a use case, add its dependencies to java/implementation/src/main/java/com/example/memo/implementation/backend/BackendDependencies.java (the Java compiler stops until you do)
```

`init` が置くもの（主なもの）:

| 置き場 | 中身 |
| --- | --- |
| `robustive.config.ts` | 設定。アクターの表 `subjects.actors`（`nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ"`）、`code: { backend: "java", java: { basePackage: "com.example.memo" } }`、`rules.paths.java` を含む |
| `src/domain/` | アクター（`nobody`、`authenticatedUser` と、サインインしていない人かを見る `isUnauthenticated`）、ユースケースの一覧 `R`、指示の型、空の登録の表、**サインインの対の表 `signIn.generated.ts`**（設定の `signsInAs` から。`scaffold` が作り直す） |
| `src/implementation/shared/`、`frontend-shared/` | behavior を Robustive-ts につなぐ橋（権限で断られたときの行き先 `unauthorized` を、`isUnauthenticated` で引く）、入口の型（`endpoints.ts`）、フロントのサービス（`trigger`）、**フロントの届け口 `httpBackendPort.ts`**（Usecase API へ `fetch` で届ける） |
| `java/` の Gradle の設定 | 根の `build.gradle.kts` に版を 1 か所で持つ（Java 25、Spring Boot 4.2.0、robustive-java 0.1.0）。`src/generated/java` を源に足す |
| `java/domain/…/actors/AppActor.java` | Java のアクター（`Nobody()`、`AuthenticatedUser(String id)`） |
| `java/implementation/…/backend/` | Usecase API: `UsecaseApi`、`GoalBody`、`BackendDependencies`、`UsecaseApiController`、`ActorResolver`、`Application`。`application.properties` |
| `java/implementation/…/shared/` | `InvalidEntryValues`（400）、`EntryRefused`、`ActorRefusal`（401／403。生成の `ActorKind` の `unauthenticated()` で分ける） |
| `java/implementation/src/test/…/backend/UsecaseApiTest.java` | Usecase API を、Spring を起こさずに直に呼ぶ試験 1 つ（定義に無い名前は 404）。`new BackendDependencies().behaviorDeps()` を引数なしで呼ぶ（7.5 節） |
| `contract/scenes.json` と `java/*/src/generated/java/` | ユースケースが 0 個の中立の形と、道具が持つ層（`R`、`ActorKind`、`BehaviorDelegates` など） |
| `.claude/`、`CLAUDE.md` | 規約の写し（TypeScript、Java、ドメイン）、スキル、印の節 |

細かい所は、道具の `README.ja.md` の「init」と、`docs/specifications/java-usecase-api.md` にあります。

**手で直す所（`init` のあと）**:

- **`package.json` の `scripts`**: `init` は `test` を足し、`scripts` の鍵を名前の順に並べ直します（`build`、`dev`、`preview`、`test`）。中身は変わらないので、そのままでかまいません。
- **`tsconfig`**: Vite の `tsconfig.json` は参照だけ（`files: []` と `references`）の形です。`init` は触らず（`[exists]`）、設定の `project: "tsconfig.json"` のままで、道具は参照の先を読みます。直す所はありません。ただし、型の検査の命令は選びます（下の表）。

| 命令 | 結果 |
| --- | --- |
| `npx vue-tsc -b` | **これを使う**。`tsconfig.app.json` の `src/**/*.ts`、`*.vue` を全部見る。誤りがあれば 0 以外 |
| `npx tsc --noEmit` | 0 で終わるが、何も見ていない（根の `tsconfig.json` は `files: []`）。わざと誤りを入れても 0 |
| `npx tsc --noEmit -p tsconfig.app.json` | `src/main.ts(3,17): error TS2307: Cannot find module './App.vue'`。`tsc` は `.vue` を読めない |

**Gradle の wrapper を作る**（`init` は置かない）。手元に Gradle が要るのは、ここだけです。

```bash
cd java
gradle wrapper            # gradlew、gradlew.bat、gradle/wrapper/ ができる
./gradlew build
cd ..
```

```text
BUILD SUCCESSFUL in 5s
9 actionable tasks: 9 executed
```

`gradle/wrapper/gradle-wrapper.jar` も、リポジトリに入れます（CI が `./gradlew` で使う）。

## 5. アクターを 4 つにする

アクターの種別は、定義の `static authorizations` の鍵です。4 つにします。

| 鍵 | 図の名前 | だれか |
| --- | --- | --- |
| `nobody` | だれでもない人 | サインインしていない人 |
| `authenticatedUser` | サインインした人 | サインインした人 |
| `service` | サービス | 定期の仕事など、画面の外から始める |
| `agent` | エージェント | MCP などの入口から、バックエンドのシーンを直に始める |

直すのは 4 か所です: 設定、TypeScript のアクター、Java のアクター、Java の `ActorResolver`。そのあと `scaffold` を流すと、道具が持つ Java の `ActorKind` に 4 つが入ります。

「サインインしていない人」がだれで、サインインすると何になるかは、設定の表の `signsInAs` だけに書きます。`init` が置いた土台（TypeScript の `isUnauthenticated`、`scenarioDelegate.ts` の `unauthorized`、`endpoints.ts` の `actorRefusalOf`、Java の `ActorRefusal`）は、そこから道具が作る表（`signIn.generated.ts`）と `ActorKind.unauthenticated()` を読むので、手で直しません。

### 5.1 設定（`robustive.config.ts`）

`subjects.actors` の表を書き換えます（ほかの欄は `init` のまま）。全文:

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
  code: { backend: "java", java: { basePackage: "com.example.memo" } },
  rules: {
    paths: {
      typescript: [
        "src/implementation/**/*.ts",
        "src/presentation/**/*.ts",
        "src/**/*.tsx",
        "src/**/*.vue"
      ],
      java: ["java/**/*.java"],
      definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"]
    }
  }
})
```

- 表の名前は、図のアクターの名前になり、シーンの主語にも足されます（`エージェントは…` と書けます）。`サービス` は既定の主語と同じ文字ですが、書いてかまいません。
- `nobody` の値は、名前（`name`）と、サインインするとなる種別（`signsInAs`）の物です。`signsInAs` を書いた種別が、サインインしていない人です。その人が種別で断られると 401 で、行き先のゴールへ進みます。ほかの種別が断られると 403 です。

### 5.2 TypeScript のアクター（`src/domain/actors/index.ts`）

種別、クラス、`Actor` の 3 か所に足します（`isUnauthenticated` は `init` のまま）。全文:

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

/** サービス（定期の仕事など、画面の外から始める）が持つもの */
export type ServiceAccount = { readonly id: string }

/** サービス */
export class Service extends AbstractActor<ServiceAccount, ActorKind> {
  readonly kind = ActorKind.service
  readonly account: ServiceAccount

  constructor(account: ServiceAccount) {
    super(account)
    this.account = account
  }
}

/** エージェント（MCP などの入口から、バックエンドのシーンを直に始める）が持つもの */
export type AgentAccount = { readonly id: string }

/** エージェント */
export class Agent extends AbstractActor<AgentAccount, ActorKind> {
  readonly kind = ActorKind.agent
  readonly account: AgentAccount

  constructor(account: AgentAccount) {
    super(account)
    this.account = account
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

### 5.3 道具が持つ `ActorKind` を作り直す

```bash
npx robustive scaffold
```

```text
[INFO]: no use case definitions yet (src/domain/usecases)
# frontend: TypeScript

[gen] 0, [exists] 0, [missing] 0

# Registry

[exists]: src/domain/usecases/requirements.generated.ts
[exists]: src/domain/usecases/signIn.generated.ts
[exists]: src/implementation/frontend-shared/choreographies.generated.ts

# Usecase API Contract

[rewrite]: contract/scenes.json

# backend: Java

(shared)
      …
      [gen]: java/domain/src/generated/java/com/example/memo/domain/actors/ActorKind.java
      …
[gen] 1, [exists] 4, [delete] 0, [scaffold] 0
```

定義が 0 個でも、`ActorKind` は、設定の `subjects.actors` の表の鍵を持ちます。`unauthenticated()` は、`signsInAs` を書いた種別で `true` です（生成物から、抜き出し）:

```java
public enum ActorKind {
  nobody,
  authenticatedUser,
  service,
  agent;

  /** サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401） */
  public boolean unauthenticated() {
    return this == nobody;
  }
}
```

並びは、定義の `static authorizations` の鍵を定義の順に集め、表の鍵のうち無いものを足したものです。7 節で定義を足すと、`authenticatedUser, nobody, service, agent` の順に変わります（名前で引くので、動きは変わりません）。

`signIn.generated.ts`（`init` が置き、`scaffold` が作り直す）の中身:

```ts
// robustive scaffold が作る。手で直さない（作り直すと、消える）

/** サインインしていない人の種別 → サインインしたあとの種別（設定の subjects.actors の signsInAs） */
export const signIn = {
  nobody: ["authenticatedUser"]
} as const
```

### 5.4 Java のアクター（`java/domain/src/main/java/com/example/memo/domain/actors/AppActor.java`）

`init` が置いたファイルに、`Service` と `Agent` の record を足します。全文:

```java
package com.example.memo.domain.actors;

import io.github.robustive.Actor;
import java.util.Objects;

/** アクター（手で書く所。プロダクトのアクター）。{@code kind()} で、道具が作る {@link ActorKind} を返す */
public sealed interface AppActor extends Actor {

  /** だれでもない人（サインインしていない人） */
  record Nobody() implements AppActor {
    @Override
    public ActorKind kind() {
      return ActorKind.nobody;
    }
  }

  /** 種別 {@code authenticatedUser} のアクター（{@code id} は、名義） */
  record AuthenticatedUser(String id) implements AppActor {
    public AuthenticatedUser {
      Objects.requireNonNull(id, "id");
    }

    @Override
    public ActorKind kind() {
      return ActorKind.authenticatedUser;
    }
  }

  /** 種別 {@code service} のアクター（定期の仕事など。{@code id} は、仕事の名前） */
  record Service(String id) implements AppActor {
    public Service {
      Objects.requireNonNull(id, "id");
    }

    @Override
    public ActorKind kind() {
      return ActorKind.service;
    }
  }

  /** 種別 {@code agent} のアクター（MCP などの入口から始める。{@code id} は、エージェントの名前） */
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

`ActorResolver` は、HTTP の要求から、アクターを決める口です。`init` の置いた `Application` は、仮の中身（いつも、だれでもない人）を持ちます。仮の中身は、ほかに `ActorResolver` の部品が無いときだけ使われます（`@ConditionalOnMissingBean`）。部品を 1 つ足せば、置き換わります。

ここでは、見出し `Authorization: Bearer <トークン>` を、決まった表で引く、開発用の最小の例を置きます。本番では、表の代わりに、トークンやセッションを確かめる所を書きます。

`java/implementation/src/main/java/com/example/memo/implementation/backend/HeaderTokenActorResolver.java`（新しいファイル）:

```java
package com.example.memo.implementation.backend;

import com.example.memo.domain.actors.AppActor;
import io.github.robustive.Actor;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * 見出し {@code Authorization: Bearer <トークン>} から、アクターを決める（開発用の最小の例）。トークンは、下の表で引く。
 * 表に無い・見出しが無いときは、だれでもない人。本番では、表の代わりに、トークンを検証する所（セッション、JWT など）を書く。
 * この部品があるので、{@link Application} の仮の中身（いつも、だれでもない人）は使われない
 */
@Component
public class HeaderTokenActorResolver implements ActorResolver {

  private static final String PREFIX = "Bearer ";

  private static final Map<String, AppActor> TOKENS =
      Map.of(
          "dev-user-token", new AppActor.AuthenticatedUser("user-1"),
          "dev-service-token", new AppActor.Service("nightly-job"),
          "dev-agent-token", new AppActor.Agent("mcp-agent"));

  @Override
  public Actor resolve(HttpServletRequest request) {
    String header = request.getHeader("Authorization");
    if (header == null || !header.startsWith(PREFIX)) {
      return new AppActor.Nobody();
    }
    AppActor actor = TOKENS.get(header.substring(PREFIX.length()));
    return actor == null ? new AppActor.Nobody() : actor;
  }
}
```

### 5.6 `service` と `agent` が始めるユースケース

この文書では、種別とクラスを用意するところまでです。それらが始めるユースケースを足すときは、定義の `Scenario` のクラスの `static authorizations` に、その鍵で、始められるシーンを書きます。

- 読む所: `.claude/rules/robustive-definitions.md`（`init` が写した、ドメインの規約）の決まり 5、6、9。
- `agent` のように**バックエンドの中で動くアクター**が主語のシーン（`エージェントは…`）は、それ自身を入口にできます。手前に `バックエンドは…` のシーンをはさみません（決まり 9）。
- 画面の外からユースケースを始めるコードを図に出すには、設定の `entries`（引数では `--entry`）を書きます（道具の `README.ja.md` の「画面の外の入口（--entry）」）。

## 6. ここまでを確かめる

```bash
# memo-app で
npx robustive check
npx vue-tsc -b
npm test
npx vite build
(cd java && ./gradlew build)
```

`check` の終わり（定義が 0 個の間）:

```text
[INFO]: no use case definitions yet (src/domain/usecases)
[ok]: .claude/rules/robustive-typescript.md
[ok]: .claude/rules/robustive-java.md
[ok]: .claude/rules/robustive-definitions.md
[ok]: .claude/skills/robustive/
[ok]: CLAUDE.md
[ok]: contract/scenes.json, the Java layer owned by the tool, and the skeletons
```

`npm test` は、試験が 0 件なので `--passWithNoTests` で 0 です。`vue-tsc -b` は何も言わずに 0、`vite build` は `✓ built in …`、Gradle は `BUILD SUCCESSFUL` です。

## 7. ユースケースを 1 つ足す

足すのは、メモを足すユースケース（ドメイン `memo`、ユースケース `addMemo`）です。手順は、道具のスキル（`.claude/skills/robustive/add-usecase.md`）と、Java の規約（`.claude/rules/robustive-java.md` の「すすめる流れ」）の順です: 定義 → `visualize` → `scaffold` → 埋める → `update`／`check` → 型の検査と試験。

### 7.1 定義を書く

`src/domain/usecases/memo/addMemo.ts`（新しいファイル。フォルダの名前がドメイン、ファイルの名前がユースケース）:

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

/** usecase: メモを足す（`memo.addMemo`）。サインインした人だけが書ける */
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
  /** サインインした人だけが、画面から始め、バックエンドが受ける（書かない種別は、どのシーンも始められない） */
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを保存する"] }
  } satisfies Authorizations<AddMemoScenes, ActorKind>
}
```

- シーンの名前の頭が、だれがするか（主語）です。`ユーザは…` は画面の操作、`バックエンドは…` は Java で動くシーン、goals は `フロントエンドは…` です。
- `〜の場合_` は、そのシーンへ入る条件です。図の線の文字になります。成功のゴール `フロントエンドはメモを一覧に足す` は、条件を付けません（条件の無い線が基本コースで、図では緑になります）。
- `@next` は分岐です。basics の中は、書かなくても、書いた順に次へ進みます（`ユーザはメモを書く` → `バックエンドはメモを保存する`）。
- `static authorizations` には、始められる種別だけを書きます。並びにあるシーンだけを、その種別が始められます。書かない種別（`nobody`、`service`、`agent`）は、どのシーンも始められません。空の並び（`nobody: {}`）は、書かないのと同じなので、書きません。
- `バックエンドはメモを保存する` は、Usecase API が外から受ける入口になります。

### 7.2 図を作る

```bash
npx robustive visualize src/domain/usecases/memo/addMemo.ts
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

- `operations with no call site` は、画面がまだ `ユーザはメモを書く` を呼んでいない、という意味です。図では、赤いバウンダリ「呼び出し箇所なし」になります。画面を書く前なので、このままで進めます。
- `[WARN]: the screen list "Views" …` は、画面の一覧（`Boundaries` と `Views`）がまだ無い、という知らせです。画面の一覧を書くまで出ます（`.claude/rules/robustive-typescript.md` の決まり 8）。

### 7.3 雛形を作る

```bash
npx robustive scaffold
```

```text
# frontend: TypeScript

memo
  └─ addMemo
        [gen]: src/implementation/shared/behaviors/memo/addMemo.behavior.ts
        [gen]: src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts
        [gen]: src/implementation/test/frontend-shared/addMemo.spec.ts

[gen] 3, [exists] 0, [missing] 0

# Registry

[rewrite]: src/domain/usecases/requirements.generated.ts
[exists]: src/domain/usecases/signIn.generated.ts
[rewrite]: src/implementation/frontend-shared/choreographies.generated.ts

# Usecase API Contract

[rewrite]: contract/scenes.json

# backend: Java
…
memo
  └─ addMemo
        [gen]: java/domain/src/generated/java/com/example/memo/domain/usecases/memo/AddMemoUsecase.java
        [gen]: java/domain/src/generated/java/com/example/memo/domain/usecases/memo/AddMemoAuthorizer.java
        [gen]: java/implementation/src/generated/java/com/example/memo/implementation/behaviors/memo/AddMemoDelegate.java
        [scaffold]: java/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java
        [scaffold]: java/implementation/src/test/java/com/example/memo/implementation/behaviors/memo/AddMemoBehaviorTest.java

[gen] 7, [exists] 1, [delete] 0, [scaffold] 2
```

TypeScript の behavior の雛形（`addMemo.behavior.ts`）では、バックエンド（Java）で動くシーンと入口が、初めから `RunsInBackend:` の印で出ます。TypeScript の側で書くのは、画面のシーン `ユーザはメモを書く` だけです（抜き出し）:

```ts
    endpoints: {
      basics: {
        [EB.バックエンドはメモを保存する]: async () => {
          // バックエンド（Java）で動くシーン。ここには書かない
          throw new Error("RunsInBackend: memo.addMemo.endpoints.basics.バックエンドはメモを保存する")
        }
      }
    },
    [B.ユーザはメモを書く]: () => {
      // 次のシーン（条件を書いて、どれかへ進む）:
      //   return frontend.handOverToBackend(scenario.basics.バックエンドはメモを保存する({ … }), scenario)
      //   return scenario.just(scenario.goals.サインインしていない場合_フロントエンドはサインインを求める())
      throw new Error("NotImplementedYet: memo.addMemo.basics.ユーザはメモを書く")
    },
    [B.バックエンドはメモを保存する]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: memo.addMemo.basics.バックエンドはメモを保存する")
    }
```

この時点の `check` は、まだ書いていない所を `[pending]` と言います。`RunsInBackend:` の印は数えません。`check` は 0、`check --strict` は 1 です:

```text
memo
  └─ addMemo
        [unchanged]
        [pending]: basics/ユーザはメモを書く (src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: entry of basics/バックエンドはメモを保存する (java/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java)
        [pending]: basics/バックエンドはメモを保存する (java/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java)
        [pending]: goals/フロントエンドはメモを一覧に足す (src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)
        [pending]: goals/サインインしていない場合_フロントエンドはサインインを求める (src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 5
```

書く所は、Java の振る舞い（入口とシーンの本体。7.4 節）と、TypeScript の画面のシーンと choreography（7.7 節）です。

### 7.4 Java の振る舞いを埋める

骨組みの `AddMemoBehavior.java` は、権限で断られたときの行き先の書き方を、`unauthorized` の欄の前に注釈で持っています:

```java
  // 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:
  //   // import com.example.memo.domain.actors.ActorKind; を足す
  //   @Override
  //   public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する() {
  //     if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
  //       // 行き先のゴール（どれか）:
  //       return just(new AddMemo.Goals.フロントエンドはメモを一覧に足す(…));
  //       return just(new AddMemo.Goals.サインインしていない場合_フロントエンドはサインインを求める());
  //     }
  //     return null;
  //   }
  public final Unauthorized unauthorized = new Unauthorized() {};
```

この注釈を外し、ゴールをサインインのゴール 1 つにします。`kind.unauthenticated()` は、設定で `signsInAs` を書いた種別（ここでは `nobody`）で `true` です。

`java/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java`（骨組みを書き換える）。全文:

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
import java.util.Objects;

/**
 * メモを足す（memo.addMemo）の、バックエンドの振る舞い。入口は、来た値（title と body）の形を確かめるだけ。シーンの本体で、
 * アクターから書いた人の id を取り、メモを保存して、id と title を返す。
 */
public final class AddMemoBehavior {

  /** メモの置き場の口 */
  public interface MemoStore {
    /** メモを保存し、振った id を返す */
    String save(String authorId, String title, String body);
  }

  /** この振る舞いが使う口 */
  public record Deps(MemoStore memos) {
    public Deps {
      Objects.requireNonNull(memos, "memos");
    }
  }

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

  public final Unauthorized unauthorized =
      new Unauthorized() {
        @Override
        public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する() {
          // サインインしていない人が断られたときだけ、サインインを求めるゴール（規約の決まり 11）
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
          // ここに来るのは、static authorizations の並びにある authenticatedUser だけ。名義は、アクターから取る
          if (!(actor instanceof AppActor.AuthenticatedUser user)) {
            throw EntryRefused.of(actor, "バックエンドはメモを保存する");
          }
          String id = deps.memos().save(user.id(), title, body);
          return just(new AddMemo.Goals.フロントエンドはメモを一覧に足す(id, title));
        }
      };
}
```

- 3 つの欄（`endpoints`、`unauthorized`、`scenes`）のメソッドの名前は、シーンの名前のままです（Java のコンパイルが強います）。
- 入口（`endpoints`）は、来た値の形だけを見ます。無ければ `InvalidEntryValues` を投げます（Usecase API は 400）。
- 権限で断られたときの行き先（`unauthorized`）は、サインインしていない人のときだけゴールを返します（Usecase API は 401 で、本文がゴール）。ほかの種別（`service`、`agent`）は `null`（403）です。
- 次のシーンは `new AddMemo.<コース>.<シーン>(…)` と、ユースケースとコースの名前を付けて作ります（道具が、ここから図の線を読みます）。

依存の実装（メモリの中の置き場）。`java/implementation/src/main/java/com/example/memo/dependencies/InMemoryMemoStore.java`（新しいファイル）:

```java
package com.example.memo.dependencies;

import com.example.memo.implementation.behaviors.memo.AddMemoBehavior;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/** メモの置き場（メモリの中。サーバを止めると消える）。本物の DB に替えるときは、この口の実装を差し替える */
public final class InMemoryMemoStore implements AddMemoBehavior.MemoStore {

  /** 保存したメモ */
  public record StoredMemo(String id, String authorId, String title, String body) {}

  private final AtomicLong sequence = new AtomicLong();
  private final Map<String, StoredMemo> memos = new ConcurrentHashMap<>();

  @Override
  public String save(String authorId, String title, String body) {
    String id = "memo-" + sequence.incrementAndGet();
    memos.put(id, new StoredMemo(id, authorId, title, body));
    return id;
  }

  public Map<String, StoredMemo> all() {
    return Map.copyOf(memos);
  }
}
```

### 7.5 `BackendDependencies.java` に書き足す

ユースケースを足したら、ここに、そのユースケースの `Deps` を書き足します（依存の無いユースケースも書きます）。書かないと、Java のコンパイルが止まります:

```text
BackendDependencies.java:16: エラー: レコード Depsのコンストラクタ Depsは指定された型に適用できません。
    return new BehaviorDelegates.Deps();
           ^
  期待値: Memo
  検出値:    引数がありません
```

`java/implementation/src/main/java/com/example/memo/implementation/backend/BackendDependencies.java` の全文:

```java
package com.example.memo.implementation.backend;

import com.example.memo.dependencies.InMemoryMemoStore;
import com.example.memo.implementation.behaviors.BehaviorDelegates;
import com.example.memo.implementation.behaviors.memo.AddMemoBehavior;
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

**`UsecaseApiTest` との関係**: `init` の置いた `UsecaseApiTest`（`java/implementation/src/test/java/com/example/memo/implementation/backend/UsecaseApiTest.java`）は、Spring を起こさずに、`new BackendDependencies().behaviorDeps()` を**引数なしで**呼び、Usecase API を組み立てます。上の形（置き場を `behaviorDeps` の中で作る）なら、試験は、そのまま通ります。

`behaviorDeps` に引数（ほかの `@Bean`。たとえば DB の接続）を足すと、試験のコンパイルが止まります（手元で、引数を 1 つ足して見た）:

```text
UsecaseApiTest.java:24: エラー: クラス BackendDependenciesのメソッド behaviorDepsは指定された型に適用できません。
      new UsecaseApi(BehaviorDelegates.of(new BackendDependencies().behaviorDeps()), records::add);
                                                                   ^
  期待値: InMemoryMemoStore
  検出値:    引数がありません
```

そのときは、試験の `behaviorDeps()` の呼び出しにも、同じ引数（試験用の置き物）を渡すように直します。

### 7.6 Java の試験

骨組みの試験（`まだ書いていない()`。入口が `NotImplementedYet` を投げることを確かめる）は、振る舞いを書くと通らなくなります（`Deps` に口を足したので、`new AddMemoBehavior.Deps()` のところで、試験のコンパイルが止まる）。本物の試験に書き換えます。`java/implementation/src/test/java/com/example/memo/implementation/behaviors/memo/AddMemoBehaviorTest.java` の全文:

```java
package com.example.memo.implementation.behaviors.memo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.memo.dependencies.InMemoryMemoStore;
import com.example.memo.domain.actors.AppActor;
import com.example.memo.domain.usecases.R;
import com.example.memo.domain.usecases.ResponseDirective;
import com.example.memo.domain.usecases.memo.AddMemoUsecase.AddMemo;
import com.example.memo.implementation.behaviors.memo.AddMemoDelegate.Endpoints;
import com.example.memo.implementation.shared.InvalidEntryValues;
import io.github.robustive.Actor;
import io.github.robustive.DelegateMap;
import io.github.robustive.InteractResult;
import io.github.robustive.RawValues;
import io.github.robustive.Scenes;
import io.github.robustive.Usecase;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** メモを足す（memo.addMemo）の振る舞いの試験。Spring なしで、メモリの置き場を渡して、実行の仕組みを通して流す */
class AddMemoBehaviorTest {

  private static final Actor USER = new AppActor.AuthenticatedUser("user-1");
  private static final Actor NOBODY = new AppActor.Nobody();

  /** 入口 basics.バックエンドはメモを保存する から流す */
  private static InteractResult<?, ResponseDirective> fromEntry(
      InMemoryMemoStore store, Map<String, Object> values, Actor actor) {
    var delegates =
        DelegateMap.builder()
            .put(
                R.Memo.AddMemo.FACTORY,
                () ->
                    new AddMemoDelegate(
                        a -> new AddMemoBehavior(new AddMemoBehavior.Deps(store), a)))
            .build();
    var usecase =
        R.FACTORIES
            .usecaseFrom("memo", "addMemo", "basics", "バックエンドはメモを保存する", RawValues.of(values))
            .orElseThrow();
    return run(usecase, delegates, actor);
  }

  /** 振る舞いを表から引いて渡し、流す */
  private static <S extends Scenes> InteractResult<S, ResponseDirective> run(
      Usecase<S, ResponseDirective> usecase, DelegateMap delegates, Actor actor) {
    return usecase.set(delegates.get(usecase)).interactedBy(actor);
  }

  private static Object lastScene(InteractResult<?, ?> result) {
    assertThat(result).isInstanceOf(InteractResult.Success.class);
    return ((InteractResult.Success<?, ?>) result).lastSceneContext().scene();
  }

  @Test
  void サインインした人は_メモを保存して_idとtitleを返す() {
    var store = new InMemoryMemoStore();
    var result = fromEntry(store, Map.of("title", "買い物", "body", "牛乳"), USER);
    assertThat(lastScene(result))
        .isEqualTo(new AddMemo.Goals.フロントエンドはメモを一覧に足す("memo-1", "買い物"));
    assertThat(store.all().get("memo-1").authorId()).isEqualTo("user-1");
  }

  @Test
  void だれでもない人は_サインインを求めるゴールで終わる() {
    var store = new InMemoryMemoStore();
    var result = fromEntry(store, Map.of("title", "買い物", "body", "牛乳"), NOBODY);
    assertThat(lastScene(result))
        .isEqualTo(new AddMemo.Goals.サインインしていない場合_フロントエンドはサインインを求める());
    assertThat(store.all()).isEmpty();
  }

  @Test
  void titleが無ければ_入口が断る() {
    var behavior =
        new AddMemoBehavior(new AddMemoBehavior.Deps(new InMemoryMemoStore()), USER);
    var raw = new Endpoints.入口の値_バックエンドはメモを保存する(RawValues.of(Map.of("body", "牛乳")));
    assertThatThrownBy(() -> behavior.endpoints.バックエンドはメモを保存する(raw))
        .isInstanceOf(InvalidEntryValues.class);
  }
}
```

`run` を型引数つきのメソッドに分けているのは、`usecase.set(delegates.get(usecase))` を `Usecase<?, …>` のまま書くと、Java のコンパイルが型を合わせられずに止まるためです（10 節）。

```bash
cd java && ./gradlew build && cd ..
```

```text
BUILD SUCCESSFUL in 3s
```

（`AddMemoBehaviorTest` 3 件、`init` の置いた `UsecaseApiTest` 1 件が通る。）

### 7.7 TypeScript の側を埋める

**behavior**（`src/implementation/shared/behaviors/memo/addMemo.behavior.ts`）。TypeScript の側で書くのは、画面のシーン `ユーザはメモを書く` と、権限で断られたときの行き先（`unauthorized`）だけです。バックエンドのシーンと入口は、雛形の `RunsInBackend:` のままにします（Java の振る舞いが動かす）。画面のシーンは、入口のシーンを、渡す口（`handOverToBackend`）でバックエンドへ渡します。雛形の注釈（名義の取り方と、行き先の書き方）を消し、行き先を書きます。全文:

```ts
import type { Actor } from "../../../../domain/actors"
import { R } from "../../../../domain/usecases"
import type { AddMemoScenario, AddMemoScenes } from "../../../../domain/usecases/memo/addMemo"
import type { Endpoints, WithEndpoints } from "../../endpoints"
import type { HandOverToBackend } from "../../handOverToBackend"
import type { Behavior, Scenario, UnauthorizedGoals } from "../../scenarioDelegate"

const { basics: EB } = R.memo.addMemo.keys

/** 入口（バックエンドが外から受けるシーンと、来る値の形） */
export type AddMemoEndpoints = Endpoints<
  AddMemoScenes,
  Pick<AddMemoScenes["basics"], typeof EB.バックエンドはメモを保存する>
>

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

  return (_actor: Actor, scenario: Scenario<AddMemoScenes>) => ({
    endpoints: {
      basics: {
        [EB.バックエンドはメモを保存する]: async () => {
          // バックエンド（Java）で動くシーン。ここには書かない
          throw new Error("RunsInBackend: memo.addMemo.endpoints.basics.バックエンドはメモを保存する")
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
    [B.バックエンドはメモを保存する]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: memo.addMemo.basics.バックエンドはメモを保存する")
    }
  })
}
```

- `unauthorized` の鍵は、サインインしたあとの種別（`authenticatedUser`）が始められるシーンの全部です（`UnauthorizedGoals` の型が強います）。サインインしていない人（`isUnauthenticated` が真）が断られたときだけ、ここのゴールへ進みます。
- 雛形の `createAddMemoBehavior(_dependencies: …)` を、`({ frontend }: …)` に、`(_actor, _scenario)` を `(_actor, scenario)` に直します。

**画面の状態の置き場**（`src/implementation/frontend-shared/choreographies/context.ts`。`init` が置いたファイルに、`memoList` を足す）。全文:

```ts
import type { BackendPort } from "../../shared/handOverToBackend"

/** 画面に出すメモの一覧と、サインインを求めるか（画面が reactive で渡す） */
export type MemoListState = {
  memos: { id: string; title: string }[]
  signInRequested: boolean
}

/**
 * フロントの choreography が受けるもの（画面の側の道具）。状態の置き場（Vue の reactive、React の store など）を足すときは、
 * ここに足す
 */
export type FrontendChoreographyContext = {
  readonly backend: BackendPort
  readonly memoList: MemoListState
}
```

**フロントの choreography**（`src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts`）。goals のガワ（`mutation`）を、画面の状態を変える処理に書き換えます。全文:

```ts
import { R } from "../../../../domain/usecases"
import type { AddMemoScenes } from "../../../../domain/usecases/memo/addMemo"
import type { ResponseDirective } from "../../../../domain/usecases/directive"
import type { FrontendChoreographyContext } from "../context"
import {
  createAddMemoBehavior,
  type AddMemoDependencies
} from "../../../shared/behaviors/memo/addMemo.behavior"
import { createHandOverToBackend } from "../../handOverToBackend"
import { notImplemented } from "../../../shared/handOverToBackend"
import type { Choreography, Mutation } from "../../../shared/scenarioDelegate"

export function createFrontendAddMemoChoreography(
  context: FrontendChoreographyContext
): () => Choreography<"memo", "addMemo", AddMemoScenes, ResponseDirective> {
  const { goals: G } = R.memo.addMemo.keys

  const mutation = (): Mutation<AddMemoScenes> => ({
    [G.フロントエンドはメモを一覧に足す]: ({ id, title }) => {
      context.memoList.memos.push({ id, title })
      context.memoList.signInRequested = false
    },
    [G.サインインしていない場合_フロントエンドはサインインを求める]: () => {
      context.memoList.signInRequested = true
    }
  })

  return () => ({
    behavior: createAddMemoBehavior({
      frontend: { handOverToBackend: createHandOverToBackend(context.backend) },
      backend: notImplemented<AddMemoDependencies["backend"]>()
    }),
    mutation
  })
}
```

**フロントの試験**（`src/implementation/test/frontend-shared/addMemo.spec.ts`。雛形は `it.todo` だけ）。バックエンドの代わりの `BackendPort` を渡して、フロントのサービスから流します。全文:

```ts
import { describe, expect, it } from "vitest"
import { AuthenticatedUser, Nobody } from "../../../domain/actors"
import { R } from "../../../domain/usecases"
import type { MemoListState } from "../../frontend-shared/choreographies/context"
import { createFrontendService } from "../../frontend-shared/service"
import type { UsecaseRequest } from "../../shared/handOverToBackend"

/** バックエンドの代わり: 受けた要求を覚え、決まった応答を返す */
const fakeBackend = (status: number, body: unknown) => {
  const requests: UsecaseRequest[] = []
  const port = async (request: UsecaseRequest) => {
    requests.push(request)
    return { status, body }
  }
  return { requests, port }
}

const emptyList = (): MemoListState => ({ memos: [], signInRequested: false })

describe("フロントのサービス: memo.addMemo", () => {
  it("サインインした人が書くと、バックエンドへ渡し、返ったメモを一覧に足す", async () => {
    const backend = fakeBackend(200, {
      id: "memo-1",
      title: "買い物",
      scene: "フロントエンドはメモを一覧に足す",
      course: "goals"
    })
    const memoList = emptyList()
    const service = createFrontendService({ backend: backend.port, memoList })

    const result = await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new AuthenticatedUser({ id: "user-1" })
    )

    expect(result.type).toBe("success")
    expect(backend.requests).toHaveLength(1)
    expect(backend.requests[0]).toMatchObject({
      domain: "memo",
      usecase: "addMemo",
      course: "basics",
      scene: "バックエンドはメモを保存する",
      values: { title: "買い物", body: "牛乳" }
    })
    expect(memoList.memos).toEqual([{ id: "memo-1", title: "買い物" }])
  })

  it("サインインしていない人は、バックエンドへ渡さず、サインインを求める", async () => {
    const backend = fakeBackend(500, undefined)
    const memoList = emptyList()
    const service = createFrontendService({ backend: backend.port, memoList })

    await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new Nobody()
    )

    expect(backend.requests).toHaveLength(0)
    expect(memoList.signInRequested).toBe(true)
  })
})
```

```bash
npx vue-tsc -b
npm test
```

```text
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

### 7.8 画面から呼ぶ

ここまでで、`[pending]` は無くなり、`check` は 0 です。ただし、画面がまだ呼んでいないので、`operations with no call site (1)` と言います（図の基準にも赤が入っているので、`--strict` も 0 のまま）:

```text
memo
  └─ addMemo
        [unchanged]

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
```

`src/App.vue` を書き換えます。フロントのサービス（`createFrontendService`）に、届け口 `httpBackendPort` を渡し、`trigger` で始めます。全文:

```vue
<script setup lang="ts">
import { reactive, ref } from "vue"
import { AuthenticatedUser, Nobody } from "./domain/actors"
import { R } from "./domain/usecases"
import type { MemoListState } from "./implementation/frontend-shared/choreographies/context"
import { httpBackendPort } from "./implementation/frontend-shared/httpBackendPort"
import { createFrontendService } from "./implementation/frontend-shared/service"

// 開発用: サインインの代わりに、HeaderTokenActorResolver の表にあるトークンを載せる
const signedIn = ref(true)
const memoList = reactive<MemoListState>({ memos: [], signInRequested: false })
const title = ref("")
const body = ref("")

// baseUrl は空（同じオリジンの /api へ。開発中は、vite.config.ts の server.proxy が Java へ回す）
const service = () =>
  createFrontendService({
    backend: httpBackendPort(
      "",
      signedIn.value ? { headers: { Authorization: "Bearer dev-user-token" } } : {}
    ),
    memoList
  })

async function addMemo() {
  const actor = signedIn.value ? new AuthenticatedUser({ id: "user-1" }) : new Nobody()
  await service().trigger(
    R.memo.addMemo.basics.ユーザはメモを書く({ title: title.value, body: body.value }),
    actor
  )
}
</script>

<template>
  <main>
    <label><input v-model="signedIn" type="checkbox" /> サインインしている</label>
    <form @submit.prevent="addMemo">
      <input v-model="title" placeholder="タイトル" />
      <textarea v-model="body" placeholder="本文" />
      <button type="submit">メモを足す</button>
    </form>
    <p v-if="memoList.signInRequested">サインインしてください</p>
    <ul>
      <li v-for="memo in memoList.memos" :key="memo.id">{{ memo.title }}</li>
    </ul>
  </main>
</template>
```

- フロントのアクター（`AuthenticatedUser`）は、フロントの権限の確かめ（`static authorizations`）に使います。バックエンドのアクターは、送った見出しから `ActorResolver` が決めます。2 つは別です。
- スケルトンの `src/components/HelloWorld.vue` は、使わなくなります（残しても、型の検査とビルドは通ります）。

`vite.config.ts` に、`/api` を Java（8080 番）へ回すプロキシを足します。全文:

```ts
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    // 開発中は、/api を Java の Usecase API（./gradlew :implementation:bootRun。8080 番）へ回す
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
```

### 7.9 図を作り直して、`check`

画面が呼ぶようになったので、図が変わります。`check` は、違いを `resolved` と言い、`--strict` は 1 です:

```text
memo
  └─ addMemo
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams
```

```bash
npx robustive update          # 端末では、書く前に訊く
npx robustive check --strict
```

```text
[INFO]: treated as a rename: diagrams/memo/addMemo.robustive.svg: boundary:呼び出し箇所なし@basics/ユーザはメモを書く → boundary:App
…
[gen]: diagrams/memo/addMemo.robustive.svg
```

`check --strict` の終わり（0 で終わる）:

```text
memo
  └─ addMemo
        [unchanged]

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1
[ok]: .claude/rules/robustive-typescript.md
…
[ok]: contract/scenes.json, the Java layer owned by the tool, and the skeletons
```

図（`diagrams/memo/addMemo.robustive.svg`）は、アクター「サインインした人」→ バウンダリ「App」→ `バックエンドはメモを保存する` → 2 つのゴール、と、画面からの「サインインしていない場合」の線です。条件の無い `フロントエンドはメモを一覧に足す` までの線が、基本コース（緑）です。

### 7.10 サーバを起こして、確かめる

```bash
cd java
./gradlew build
java -jar implementation/build/libs/implementation.jar     # 8080 番。止めるときは Ctrl-C
```

起動は `./gradlew :implementation:bootRun` でもできます（この文書では、jar で確かめた）。別の端末で:

```bash
# シーンの名前は、URL の中で、パーセントの形にする
U='http://localhost:8080/api/domain/memo/usecase/addMemo/course/basics/scene/%E3%83%90%E3%83%83%E3%82%AF%E3%82%A8%E3%83%B3%E3%83%89%E3%81%AF%E3%83%A1%E3%83%A2%E3%82%92%E4%BF%9D%E5%AD%98%E3%81%99%E3%82%8B'

# サインインした人: 200
curl -s -w '\n%{http_code}\n' -X POST -H 'content-type: application/json' \
  -H 'Authorization: Bearer dev-user-token' -d '{"title":"買い物","body":"牛乳"}' "$U"

# だれでもない人（見出しなし）: 401。本文はゴール
curl -s -w '\n%{http_code}\n' -X POST -H 'content-type: application/json' \
  -d '{"title":"買い物","body":"牛乳"}' "$U"
```

```text
{"id":"memo-1","title":"買い物","scene":"フロントエンドはメモを一覧に足す","course":"goals"}
200
{"scene":"サインインしていない場合_フロントエンドはサインインを求める","course":"goals"}
401
```

ほかに見た答え:

| 送ったもの | 答え |
| --- | --- |
| `title` が無い（`{"body":"牛乳"}`、サインインした人） | 400 `{"error":"invalid"}`（入口の `InvalidEntryValues`） |
| `Authorization: Bearer dev-agent-token`（エージェント） | 403 `{"error":"forbidden"}`（並びに無い種別。サインインしていない人でないので、`unauthorized` が `null` を返す） |
| `Authorization: Bearer dev-service-token`（サービス） | 403 `{"error":"forbidden"}`（同じ） |

サーバのログには、1 回ごとに 1 行出ます:

```text
[USECASE] memo.addMemo success scenes=[バックエンドはメモを保存する, フロントエンドはメモを一覧に足す]
[USECASE] memo.addMemo success scenes=[バックエンドはメモを保存する, サインインしていない場合_フロントエンドはサインインを求める]
[USECASE] memo.addMemo failure scenes=[] error=InvalidEntryValues
[USECASE] memo.addMemo failure scenes=[バックエンドはメモを保存する] error=NotAuthorized
[USECASE] memo.addMemo failure scenes=[バックエンドはメモを保存する] error=NotAuthorized
```

（上から、200、401、400、403（エージェント）、403（サービス）。401 は、行き先のゴールで終わったので `success` です。）

**Vite の開発サーバ越し**: サーバを起こしたまま、`npm run dev`（既定は 5173 番）を流し、URL の `http://localhost:8080` を Vite の URL に替えて同じ `curl` を送ると、プロキシ越しに、同じ 200 と 401 が返ります。`App.vue` の `httpBackendPort("")` は、この道（同じオリジンの `/api/…`）へ送ります。（手元では、5173 番が塞がっていたので `npx vite --port 5292` で起こして確かめた。`httpBackendPort("http://localhost:5292", { headers: { Authorization: "Bearer dev-user-token" } })` を Node から呼ぶと `{"status":200,"body":{"id":"memo-3",…}}`、見出しなしの `httpBackendPort("http://localhost:5292", {})` では `{"status":401,"body":{"scene":"サインインしていない場合_フロントエンドはサインインを求める","course":"goals"}}` が返った。）

## 8. GitHub に置く

### 8.1 `.gitignore`

足すものはありません。

- 根の `.gitignore`（Vite のもの）が、`node_modules`、`dist`、`*.local`、`*.log` などを外します。
- `java/.gitignore`（`init` のもの）が、`.gradle/` と `build/` を外します。

入れるもの: `package-lock.json`（CI の `npm ci` と、`setup-node` の `cache: npm` が使う）、`java/gradlew`、`java/gradlew.bat`、`java/gradle/wrapper/`（`gradle-wrapper.jar` を含む）、`contract/`、`diagrams/`、`.claude/`、`CLAUDE.md`、道具が持つ Java の層（`java/*/src/generated/java`）。`check` が、どれも、リポジトリにあるものと比べます。

### 8.2 リポジトリを作って、push

```bash
# memo-app で
git add -A
git commit -m "Start with robustive"
gh repo create <オーナー>/memo-app --private --source . --remote origin --push
```

画面で作るときは、GitHub で空のリポジトリ（README なし）を作り、次を流します:

```bash
git remote add origin git@github.com:<オーナー>/memo-app.git
git push -u origin main
```

（手元では、`git init --bare` のリポジトリを `origin` にして push し、新しく clone したフォルダで 9 節の命令を流した。GitHub には作っていない。）

## 9. GitHub Actions の CI

`.github/workflows/ci.yml` の全文:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  frontend:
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
      - run: npm test
      - run: npx vite build

  backend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: java
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 25
      - uses: gradle/actions/setup-gradle@v5
      - run: ./gradlew build
```

1 行ずつ:

| 行 | 意味 |
| --- | --- |
| `on: push`（`main`）、`pull_request` | main への push と、PR ごとに流す |
| `frontend` | 画面の側と、定義・図・生成物の合い方を見るジョブ |
| `actions/checkout@v5` | リポジトリを取り出す |
| `actions/setup-node@v5`（`node-version: 22`、`cache: npm`） | Node 22。`package-lock.json` をキーに、npm の置き場を使い回す |
| `npm ci` | `package-lock.json` のとおりに入れる |
| `npx robustive check --strict` | 定義、図、コード（TypeScript と Java）、中立の形、道具が持つ Java の層、規約の写しを比べる。`unchanged` でないもの、`[pending]`（まだ書いていない印）、古い生成物があれば 1。JDK は要らない（Java は文字として読む） |
| `npx vue-tsc -b` | 型の検査（`.vue` を含む）。`tsc --noEmit` は、根の `tsconfig.json` が参照だけなので、何も見ない（4 節） |
| `npm test` | vitest（`vitest run --passWithNoTests`） |
| `npx vite build` | 画面のビルド |
| `backend` | Java のビルドと試験のジョブ（`frontend` と並んで走る） |
| `defaults.run.working-directory: java` | `run:` を `java/` で流す（`uses:` には効かない） |
| `actions/setup-java@v5`（`temurin`、`25`） | JDK 25。Gradle の toolchain（Java 25）が、これを使う |
| `gradle/actions/setup-gradle@v5` | Gradle の置き場を使い回す |
| `./gradlew build` | コンパイルと試験（`AddMemoBehaviorTest`、`UsecaseApiTest`） |

新しく clone したフォルダで、`run:` の命令を同じ順に流した結果（手元、Node 24、JDK 25）:

```text
== npm ci            → 0
== check --strict    → 0（[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1）
== vue-tsc -b        → 0
== npm test          → Tests  2 passed (2)
== vite build        → ✓ built in 254ms
== ./gradlew build   → BUILD SUCCESSFUL in 4s（AddMemoBehaviorTest 3 件、UsecaseApiTest 1 件）
```

GitHub Actions そのものでは、流していません。

**非公開のリポジトリのサブモジュールを取るときのトークン**: このパターンには、サブモジュールがありません。

## 10. つまずいた所と、直し方

### 型の検査が、何も見ずに 0 で終わる

- 起きたこと: `npx tsc --noEmit` が 0 で終わる。わざと型の誤りを入れても 0。
- 理由: Vite の `tsconfig.json` は `files: []` と `references` だけで、`tsc --noEmit` は、そのファイルの中（空）しか見ない。
- 直し方: `npx vue-tsc -b` を使う（`npm run build` の前半と同じ）。`npx tsc --noEmit -p tsconfig.app.json` は、`.vue` を読めずに `Cannot find module './App.vue'` で止まる。

### 端末で `init` を流すと、分けるかを訊かれる

- 起きたこと: `--lang ja --backend java --base-package … --no-example` を全部渡しても、`Split into projects (…)? [y/N]` を訊く。
- 直し方: Enter（N）。このパターンは、分けない形。訊かれないのは、`--projects`、`--backend typescript`、`--example` のどれかがあるときと、設定のファイルがもうあるとき。

### Java の試験で、`usecase.set(delegates.get(usecase))` がコンパイルできない

- 起きたこと: `R.FACTORIES.usecaseFrom(…).orElseThrow()` の結果（`Usecase<?, …>`）に、そのまま `set(delegates.get(usecase))` を書くと、`エラー: 不適合な型: 推論変数Sには、不適合な等価制約CAP#1,CAP#2があります`。
- 直し方: 型引数つきのメソッド `run(Usecase<S, ResponseDirective>, DelegateMap, Actor)` に分ける（7.6 節。道具の見本 `examples/app-java` と同じ形）。

### ユースケースを足したら、Java のコンパイルが止まる

- 起きたこと: `BackendDependencies.java` で `レコード Depsのコンストラクタ Depsは指定された型に適用できません`。
- 直し方: `BehaviorDelegates.Deps` に、足したユースケースの `Deps` を渡す（7.5 節）。依存の無いユースケースも書く。

### `behaviorDeps` に引数を足したら、`UsecaseApiTest` のコンパイルが止まる

- 起きたこと: `BackendDependencies.behaviorDeps` に引数（ほかの `@Bean`）を足すと、`UsecaseApiTest.java:24: エラー: クラス BackendDependenciesのメソッド behaviorDepsは指定された型に適用できません`。`init` の置いた試験が `new BackendDependencies().behaviorDeps()` を引数なしで呼ぶため。
- 直し方: 試験の呼び出しにも、同じ引数（試験用の置き物）を渡す（7.5 節）。この文書の形（置き場を `behaviorDeps` の中で作る）なら、起きない。

### 呼び出しが無い間の `check`

- 起きたこと: 画面がまだ `trigger` を呼ばない間、`check` は `operations with no call site (1)` と言うが、0 で終わる（`--strict` も 0）。図の基準に、赤の「呼び出し箇所なし」が入っているため。
- 画面から呼ぶと、違いが `resolved` になり、`--strict` は 1。`npx robustive update` で図を作り直して、コミットする（7.9 節）。
