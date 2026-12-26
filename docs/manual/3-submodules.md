# 導入マニュアル 3: フロントが TypeScript、バックエンドが Java。親のリポジトリが、2 つを git のサブモジュールで持つ

最終更新: 2026-12-26（道具の直しに合わせて、通し直した）

## 1. できあがる形

リポジトリは 3 つです。親が、フロントとバックエンドを、git のサブモジュール（ほかのリポジトリを、決まったコミットで中に持つ仕組み）として持ちます。

```
memo-app/                  # 親のリポジトリ（GitHub: <owner>/memo-app）
  package.json             # 依存は、ここにだけ入れる（@robustive/robustive-ts と道具）
  package-lock.json
  robustive.config.ts      # 設定。projects に 3 つのフォルダを書く
  CLAUDE.md、.claude/      # 親で開いたエージェントが読むもの（道具が作る）
  usecase-contract/        # 約束のフォルダ（親のリポジトリの中）
    src/domain/            #   定義（Scenes）、アクター、入口の型
    scenes.json            #   中立の形（定義を、言語に寄らない JSON にしたもの。Java の生成の元）
    diagrams/              #   ロバストネス図
  frontend/                # サブモジュール（GitHub: <owner>/memo-frontend）。Vite の vue-ts
  backend/                 # サブモジュール（GitHub: <owner>/memo-backend）。Java（Gradle、Spring Boot）
```

この文で使う言葉:

- **定義**: ユースケースの流れを書いた TypeScript のファイル（Robustive-ts の Scenes と、`Scenario` を継ぐクラス）。正は、これです。
- **約束の根**: 定義を置くフォルダ（ここでは `usecase-contract/`）。フロントとバックエンドの間の約束が、ここにそろいます。
- **コーディネーター**: 親のフォルダで、定義を書き、書き換える命令（`visualize`、`scaffold`、`update`、`rules sync`）を流す人かエージェント。

だれが何を書くか:

| 書く人 | 書くもの | 流す所 |
| --- | --- | --- |
| コーディネーター | 定義、入口の型、図（命令で作る）、設定 | 親 |
| フロント | behavior のフロントのシーン、choreography（ゴールで画面の状態を変える所）、画面、試験 | `frontend/` |
| バックエンド | Java の振る舞い（`<Usecase>Behavior`）、その試験、`BackendDependencies.java`、アクターを決める口 | `backend/` |

CI は、子のリポジトリ（フロントとバックエンド）にだけ置きます。親には置きません。

**進める順**: この文は、節を 3 → 4 → 5 → 6 → 8 → 9 → 7 の順に行います。7 節（ユースケースを足す）は、枝（ブランチ）と CI を使うので、8 節と 9 節で 3 つのリポジトリと CI を置いたあとに行います。

## 2. 前提と、確かめた範囲

確かめた版:

| もの | 版 |
| --- | --- |
| robustive-harness-ts（命令 `robustive`） | 0.3.0 以上（まだ公開されていない版で確かめた） |
| Node | 24.20.0（手元）。CI は 22。20 以上が要る |
| npm | 11.19.0 |
| `@robustive/robustive-ts` | 1.5.0（`init` が `^1.5.0` で足す） |
| create-vite | 9.4.2（vite 8.4.6、vue 3.5.48、vue-tsc 3.4.4、フロントの typescript 6.0.3） |
| vitest | 5.1.2 |
| JDK | 25.0.5.1 |
| Gradle | 9.9.4（`gradle wrapper` で wrapper を作り、以後 `./gradlew`） |
| Spring Boot、robustive-java | 4.2.0、`io.github.robustive:robustive-java:0.1.0`（`init` が置く Gradle の設定のまま） |
| git | 2.54.0 |

確かめた範囲:

- **通したもの（手元。2026-12-26 に、Vite のスケルトンから、初めからやり直した）**: 3 節から 7 節の全部の命令。`./gradlew build`。サーバーを起こして、フロントの届け口 `httpBackendPort` から 1 往復（Node から直に、と、Vite の開発サーバのプロキシを通して）。プロキシ越しに `curl` で、見出しなし（401 とサインインのゴール）、`agent`（403）、サインインした人（200）も見た。リポジトリは、GitHub の代わりに、手元の bare リポジトリ（`git init --bare`）3 つで、子を先に push、親で `git submodule add`、定義を先に出す枝の流れ、子と親のマージまで通した。途中の状態（雛形のまま、片方だけ埋めた）で、`check --project frontend --strict` と `--project backend --strict` が、相手を待たずに決まることを見た。CI は、`ci.yml` の `run:` の命令を、bare リポジトリから新しく clone したフォルダで、同じ順に全部流した（9.5 節の表の場合の全部）。`ci.yml` は、YAML として読めることを確かめた（npm の `yaml` で読んだ）。
- **通していないもの**: GitHub にリポジトリを作ること、GitHub への push、`gh` の命令。GitHub Actions の実行（`actions/checkout`、`actions/setup-node`、`actions/setup-java`、`gradle/actions/setup-gradle` の動き、`secrets` のトークン、非公開のリポジトリの読み取り）。手元では、`actions/checkout` の代わりに `git clone --recurse-submodules` を流した。

## 3. スケルトンを作る（Vite）

親のフォルダを作り、`package.json` を置き、その中の `frontend/` に Vite のスケルトンを作ります。

```bash
mkdir memo-app && cd memo-app
npm init -y
npm create vite@latest frontend -- --template vue-ts --no-interactive
```

```text
create-vite v9.4.2
◇  Scaffolding project in …/memo-app/frontend...
└  Done.
```

`frontend/` には、`package.json`、`tsconfig.json`（参照だけの形）、`tsconfig.app.json`、`tsconfig.node.json`、`vite.config.ts`、`src/` ができます。フロントの依存は、4 節の終わりで入れます。

## 4. robustive を入れて、`init`

### 4.1 親に入れて、`init --projects`

道具は、親にだけ入れます。

```bash
# 親（memo-app）で
npm install -D @robustive/robustive-harness-ts
npx robustive init --projects --base-package com.example.memo --lang ja
```

言う文の終わり:

```text
[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0)
[exists]: frontend/tsconfig.json
…
[gen] 57, [rewrite] 1, [exists] 1
[INFO]: Run "npm install" to install the added dependencies
[INFO]: the dependencies are installed only in this folder; usecase-contract, frontend, backend read @robustive/robustive-ts from its node_modules (do not install them in a child folder: two copies make the types disagree)
[INFO]: robustive does not run git; run "git init" in this folder (the parent, which keeps the contract folder), and make frontend, backend separate repositories added to it as submodules ("git submodule add <URL> <folder>")
[INFO]: build the backend with "gradle build" in backend (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too
[INFO]: when you add a use case, add its dependencies to backend/implementation/src/main/java/com/example/memo/implementation/backend/BackendDependencies.java (the Java compiler stops until you do)
[INFO]: frontend/tsconfig.json exists; make sure its "include" (or that of a tsconfig it references) covers usecase-contract/src
```

最後の `[INFO]` は、4.3 で直します。

置かれるもの（要点）:

- 親: `package.json` に依存（`@robustive/robustive-ts`、`typescript`、`vitest`）、`robustive.config.ts`、`CLAUDE.md`、`.claude/`（ドメインの規約の写し、スキル）。
- `usecase-contract/`: `src/domain/actors/index.ts`、`src/domain/usecases/`（`index.ts`、`directive.ts`、`endpoints.ts`、`requirements.generated.ts`、`signIn.generated.ts`）、`scenes.json`。`signIn.generated.ts` は、サインインする前とあとの種別の表です（設定から作る。5.1）。
- `frontend/`: `src/implementation/`（behavior を Robustive-ts につなぐ橋、フロントのサービス、HTTP の届け口 `httpBackendPort.ts` など）、`CLAUDE.md`、`.claude/`。**`tsconfig.json` は、もうあるので触りません**（`[exists]`）。
- `backend/`: Gradle の設定、`.gitignore`、アクター `AppActor.java`、Usecase API（`UsecaseApi`、`UsecaseApiController`、`ActorResolver`、`Application`、`BackendDependencies`）、断りの部品（`InvalidEntryValues`、`EntryRefused`、`ActorRefusal`）、道具が持つ Java の層、`CLAUDE.md`、`.claude/`。

`init` は、`frontend/` に `package.json` を作らず、Vite の `package.json` と `vite.config.ts` にも触りません。

### 4.2 依存を入れる

```bash
# 親で
npm install
# フロントで（vite、vue、vue-tsc など。@robustive/robustive-ts は入れない）
cd frontend
npm install
```

**フロントに `@robustive/robustive-ts` を入れないでください。** フロントのファイルと約束の根のファイルは、上へ辿って、親の `node_modules` の 1 つを読みます。フロントにもう 1 つ入れると、型の検査は通るのに、ビルドと試験でだけクラスが別物になります。

### 4.3 フロントの `tsconfig.app.json` に、約束の根を足す（手で直す）

`init` の最後の `[INFO]` が言う所です。Vite の `tsconfig.json` は、参照だけの形（`files: []` と `references`）です。道具は、参照の先（`tsconfig.app.json` と `tsconfig.node.json`）を読みます。`tsconfig.app.json` の `include` は `src` だけなので、隣の `usecase-contract/src` を足します。`init` は、もうある `tsconfig.json` に触らないので、ここは手で直します。

`frontend/tsconfig.app.json`（全文。変えたのは `include` の行だけ）:

```json
{
  "extends": "@vue/tsconfig/tsconfig.dom.json",
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "types": ["vite/client"],
    "allowArbitraryExtensions": true,

    /* Linting */
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue", "../usecase-contract/src/**/*.ts"]
}
```

### 4.4 フロントに vitest と、`scripts` を足す

`scaffold` が作るフロントの試験は、vitest で書かれます。親の vitest は、フロントの CI では使えない（フロントの `npm ci` で入らない）ので、フロントにも入れます。vitest は Robustive-ts の写しを作らないので、入れてかまいません。

```bash
# frontend で
npm install -D vitest
npm pkg set scripts.test="vitest run --passWithNoTests" scripts.typecheck="vue-tsc -b"
```

`typecheck` は `tsc` でなく `vue-tsc` です（`tsc` は `.vue` を読めません）。`--passWithNoTests` は、試験がまだ無い間も 0 で終わるためです。

### 4.5 バックエンドに Gradle の wrapper を作る

`init` は wrapper を置きません（バイナリを含むため）。Gradle を入れた所で、1 度だけ作ります。

```bash
# backend で
gradle wrapper
./gradlew build
```

```text
BUILD SUCCESSFUL in 4s
9 actionable tasks: 9 executed
```

以後は `./gradlew` を使います。`gradle/wrapper/gradle-wrapper.jar` も、リポジトリに入れます。

## 5. アクターを 4 つにする

アクターの種別（定義の `static authorizations` の鍵）を、次の 4 つにします。

| 鍵 | 図の名前 | 何か | どこから始めるか |
| --- | --- | --- | --- |
| `nobody` | だれでもない人 | サインインしていない人 | 画面 |
| `authenticatedUser` | サインインした人 | サインインした人 | 画面 |
| `service` | サービス | 定期の仕事など | サーバーの中（画面の外） |
| `agent` | エージェント | MCP などの入口から、バックエンドのシーンを直に始めるもの | バックエンド |

直すのは 4 か所です: 設定、約束の根のアクター、Java のアクター、Java の `ActorResolver`。

### 5.1 設定（`robustive.config.ts`）

`subjects.actors` に 4 つの名前を書きます。`nobody` は、`init` が置いた形（`{ name, signsInAs }`）のまま、名前だけを変えます。`signsInAs: "authenticatedUser"` は、「`nobody` はサインインしていない人で、サインインすると `authenticatedUser` になる」という意味です。道具は、これから `signIn.generated.ts`（TypeScript）と、Java の `ActorKind` の `unauthenticated()` を作ります。`init` が置いた断りの部品（TypeScript の `isUnauthenticated`、`actorRefusalOf`、Java の `ActorRefusal`）は、これを読んで、サインインしていない人を 401、ほかの種別を 403 で断ります。

`projects.frontend` は、文字 1 つ（`"frontend"`）でも動きます。ここでは、**フロントの根 → そのフロントが始める種別**の物の形にします。`service` と `agent` はフロントを持たないアクターなので、並べません。そうすると、それらだけが始めるユースケースには、フロントの雛形を作りません（図は、バックエンドの図のフォルダに出ます）。

`robustive.config.ts`（親。全文）:

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  projects: {
    frontend: { frontend: ["nobody", "authenticatedUser"] },
    backend: "backend",
    contract: "usecase-contract"
  },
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
  rules: {}
})
```

物の形の並びに書く種別は、`subjects.actors` の表にあれば足ります。定義の `static authorizations` に出ていなくてもかまいません（7.1 の定義は、`nobody` を書きません）。

### 5.2 約束の根のアクター（`usecase-contract/src/domain/actors/index.ts`）

種別、クラス、`Actor` の 3 か所に足します。`init` が置いた `isUnauthenticated`（サインインしていない人か。`signIn.generated.ts` を読む）は、そのまま残します。全文:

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

/** 人でないものの名義（サービスとエージェント） */
export type Principal = { readonly id: string }

/** サービス（定期の仕事など、画面の外から始めるもの） */
export class Service extends AbstractActor<Principal, ActorKind> {
  readonly kind = ActorKind.service
  readonly principal: Principal

  constructor(principal: Principal) {
    super(principal)
    this.principal = principal
  }
}

/** エージェント（MCP などの入口から、バックエンドのシーンを直に始めるもの） */
export class Agent extends AbstractActor<Principal, ActorKind> {
  readonly kind = ActorKind.agent
  readonly principal: Principal

  constructor(principal: Principal) {
    super(principal)
    this.principal = principal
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

### 5.3 Java のアクター（`AppActor.java`）

道は `backend/domain/src/main/java/com/example/memo/domain/actors/AppActor.java`。`kind()` が返す `ActorKind`（Java の列挙）は、道具が作ります（5.5 の `scaffold`）。全文:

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

  /** 種別 {@code agent} のアクター（MCP などの入口から始めるもの。{@code id} は、エージェントの名前） */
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

### 5.4 Java の `ActorResolver` を置き換える

`init` が置いた `Application` は、いつも `new AppActor.Nobody()` を返す仮の `ActorResolver` を持ちます。ほかに `ActorResolver` の部品（`@Component`）があれば、そちらに置き換わります。ここでは、見出しのトークンで決める最小の形を足します。**トークンを確かめないので、試しのためだけの形です。** 本番では、セッションか、署名を確かめたトークンから決めます。

`backend/implementation/src/main/java/com/example/memo/implementation/backend/HeaderTokenActorResolver.java`（新しいファイル。全文）:

```java
package com.example.memo.implementation.backend;

import com.example.memo.domain.actors.AppActor;
import io.github.robustive.Actor;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;

/**
 * 見出し {@code Authorization: Bearer <種別>:<id>} から、アクターを決める（試しのための最小の形）。
 * トークンを確かめないので、本番では、セッションか、署名を確かめたトークンから決める形に置き換える。
 * サービス（定期の仕事）は、サーバーの中から始めるので、HTTP の見出しからは作らない
 */
@Component
class HeaderTokenActorResolver implements ActorResolver {

  private static final String PREFIX = "Bearer ";

  @Override
  public Actor resolve(HttpServletRequest request) {
    String header = request.getHeader("Authorization");
    if (header == null || !header.startsWith(PREFIX)) {
      return new AppActor.Nobody();
    }
    String token = header.substring(PREFIX.length());
    int colon = token.indexOf(':');
    if (colon <= 0 || colon == token.length() - 1) {
      return new AppActor.Nobody();
    }
    String kind = token.substring(0, colon);
    String id = token.substring(colon + 1);
    return switch (kind) {
      case "user" -> new AppActor.AuthenticatedUser(id);
      case "agent" -> new AppActor.Agent(id);
      default -> new AppActor.Nobody();
    };
  }
}
```

### 5.5 `rules sync` と `scaffold`

設定を変えたので、`CLAUDE.md` の節（フロントの種別の表を持つ）と、Java の `ActorKind` を作り直します。

```bash
# 親で
npx robustive rules sync
npx robustive scaffold
```

```text
[rewrite]: CLAUDE.md
…
# backend: Java

(shared)
      …
      [gen]: backend/domain/src/generated/java/com/example/memo/domain/actors/ActorKind.java

[gen] 1, [exists] 4, [delete] 0, [scaffold] 0
```

`ActorKind.java` に `service` と `agent` が足されます。`unauthenticated()` は、設定の `signsInAs` から作られます:

```java
  /** サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401） */
  public boolean unauthenticated() {
    return this == nobody;
  }
```

`init` が置いた `ActorRefusal`（`backend/implementation/src/main/java/com/example/memo/implementation/shared/ActorRefusal.java`）は、これを読みます。手で直す所はありません。

### 5.6 `service` と `agent` が始めるユースケースを足すとき

ここでは、種別とクラスを用意するだけです。それらが始めるユースケースを足すときは、定義の `static authorizations` に、その鍵（`service`、`agent`）で、始めるシーンを並べます。読む所:

- エージェントがバックエンドのシーンを直に始める形: 親の `.claude/rules/robustive-definitions.md` の決まり 9（「バックエンドの中で動くアクターが主語のシーンも、入口にできる」。入口の型と入口の関数は、手で足す）。
- 図に、画面の外の入口を出す: README の「画面の外の入口（--entry）」（設定の `entries`）。
- `projects.frontend` に並べていない種別だけが始めるユースケースは、フロントの雛形を作らず、図は `usecase-contract/diagrams/backend/` に出ます（README の「フロントが 2 つ以上」）。

## 6. ここまでを確かめる

```bash
# 親で
npx robustive check
```

```text
[INFO]: no use case definitions yet (usecase-contract/src/domain/usecases)
[ok]: frontend/.claude/rules/robustive-typescript.md
…
[ok]: backend/CLAUDE.md
[ok]: usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons
```

終わりの番号は 0 です。

```bash
# frontend で
npm run typecheck
npm test
npx vite build
```

```text
No test files found, exiting with code 0
…
✓ built in 262ms
```

```bash
# backend で
./gradlew build
```

```text
BUILD SUCCESSFUL in 3s
```

## 7. ユースケースを 1 つ足す

8 節と 9 節を済ませてから行います（3 つのリポジトリと、子の CI がある状態）。

足すのは、メモを足すユースケース `memo.addMemo` です。サインインした人だけが書けます。サインインしていない人が始めると、サインインを求めて終わります（バックエンドは 401 と、そのゴールを返します）。

**定義を先に出します。** 定義の変更は、親・フロント・バックエンドの 3 つに書かれます。次の順で進めます。

1. 親で、定義を書き、`visualize` と `scaffold` を流す。
2. 親に書かれたものを、親の枝 `add-memo` に push する（マージは、まだ）。子に書かれたものは、子の同じ名前の枝 `add-memo` に push する。
3. フロントとバックエンドが、それぞれの枝で埋めて、PR を出す（順は、どちらが先でもよい）。子の CI は、親の `add-memo` の枝を取り出して `check --project` を流す。
4. 子が両方マージされたら、親の枝で、サブモジュールの番号を進め、`update` と、引数なしの `check --strict` を流して、親をマージする。

### 7.1 親で、定義を書く

```bash
# 親で
git switch -c add-memo
mkdir -p usecase-contract/src/domain/usecases/memo
```

`usecase-contract/src/domain/usecases/memo/addMemo.ts`（全文）:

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
 * usecase: メモを足す（`memo.addMemo`）。サインインした人だけが書ける。バックエンドが保存し、画面の一覧に足す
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
  /** サインインした人だけが、画面から始め、バックエンドが受ける */
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを保存する"] }
  } satisfies Authorizations<AddMemoScenes, ActorKind>
}
```

- `basics` は、書いた順に進みます。分かれる所と、ゴールへの行き先は `@next` で書きます。
- 成功のゴールは、条件を付けない名前（`フロントエンドはメモを一覧に足す`）にします。図では、アクターから成功のゴールまでの基本コースの線が、緑になります。条件のある行き先（`サインインしていない場合_…`）は、黒い線になります。
- `static authorizations` には、始められる種別だけを書きます。値は、その種別が始められるシーンの並びです。入口（バックエンドが外から受けるシーン）も並べます。書かない種別（`nobody`、`service`、`agent`）は、どのシーンからも始められません。空の並び（`nobody: {}` など）は、書かないのと同じです。

### 7.2 図を作る（`visualize`）

```bash
# 親で
npx robustive visualize usecase-contract/src/domain/usecases/memo/addMemo.ts
```

```text
[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
memo
  └─ addMemo
        [gen]: usecase-contract/diagrams/memo/addMemo.robustive.svg

[gen] 1, [exists] 0
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
[gen]: usecase-contract/diagrams/memo/README.md
[gen]: usecase-contract/diagrams/README.md
```

- 画面がまだ呼ばないので、`ユーザはメモを書く` を受けるバウンダリが、赤い「呼び出し箇所なし」になります。この時点では、それでかまいません。
- `サインインした人` → `ユーザはメモを書く` → `バックエンドはメモを保存する` → `フロントエンドはメモを一覧に足す` → 元の画面、の線が緑です。
- `Views` の警告は、画面の一覧を書くまで出ます（README の「困ったとき」）。この文では、画面の一覧を書きません。

図（`.robustive.svg`）を、親のドラフトの PR などで、人に確かめてもらいます。

### 7.3 雛形を作る（`scaffold`）

```bash
# 親で
npx robustive scaffold
```

```text
# frontend: TypeScript

memo
  └─ addMemo
        [gen]: usecase-contract/src/domain/usecases/memo/addMemo.endpoints.ts
        [gen]: frontend/src/implementation/shared/behaviors/memo/addMemo.behavior.ts
        [gen]: frontend/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts
        [gen]: frontend/src/implementation/test/frontend-shared/addMemo.spec.ts

[gen] 4, [exists] 0, [missing] 0

# Registry

[rewrite]: usecase-contract/src/domain/usecases/requirements.generated.ts
[exists]: usecase-contract/src/domain/usecases/signIn.generated.ts
[rewrite]: frontend/src/implementation/frontend-shared/choreographies.generated.ts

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

- `addMemo.endpoints.ts`（入口の型）: バックエンドが外から受けるシーン（`バックエンドはメモを保存する`）と、来る値の形。雛形のままでよい。
- フロントの behavior の雛形は、バックエンド（Java）で動くシーンと入口を、初めから `throw new Error("RunsInBackend: …")` の形で出します。ここは書きません（`check` は、この印を数えません）。
- Java の骨組みは、`unauthorized` の欄の前に、断られたときの行き先の書き方を、注釈で出します（`if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) { … }` の形。7.6 で、注釈を外して書きます）。

この時点の `check`（親で、引数なし）は 0 です。まだ書いていない所が `[pending]` で出ます。`--strict` を付けると 1 です（`[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (5)`）。

```text
memo
  └─ addMemo
        [unchanged]
        [pending]: basics/ユーザはメモを書く (frontend/src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: entry of basics/バックエンドはメモを保存する (backend/…/AddMemoBehavior.java)
        [pending]: basics/バックエンドはメモを保存する (backend/…/AddMemoBehavior.java)
        [pending]: goals/フロントエンドはメモを一覧に足す (frontend/…/addMemo.choreography.ts)
        [pending]: goals/サインインしていない場合_フロントエンドはサインインを求める (frontend/…/addMemo.choreography.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 5
```

### 7.4 定義を先に出す（親の枝と、子の同じ名前の枝）

親に書かれたもの（定義、入口の型、`scenes.json`、表、図）を先にコミットします。子のコミットは、そのあとにします（親のコミットに、子の番号を混ぜないため）。

```bash
# 親で
git add -A
git commit -m "memo.addMemo: 定義、入口の型、中立の形、図"
git push -u origin add-memo

# 子ごとに、同じ名前の枝へ（scaffold が書いた雛形と生成物）
git -C frontend switch -c add-memo
git -C frontend add -A
git -C frontend commit -m "memo.addMemo: 雛形"
git -C frontend push -u origin add-memo

git -C backend switch -c add-memo
git -C backend add -A
git -C backend commit -m "memo.addMemo: 生成物と骨組み"
git -C backend push -u origin add-memo
```

それぞれの側は、自分の書く所を `check --project` で知ります（子のフォルダから、親の道具で流す形）:

```bash
# backend で
npx --prefix .. robustive check --config ../robustive.config.ts --project backend --strict
```

```text
# backend: backend

memo
  └─ addMemo
        [pending]: entry of basics/バックエンドはメモを保存する (implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java)
        [pending]: basics/バックエンドはメモを保存する (implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java)

[pending] 2
…
[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (2)
[HINT]: write the parts not written yet, and remove the throws of the marks
```

```bash
# frontend で
npx --prefix .. robustive check --config ../robustive.config.ts --project frontend --strict
```

```text
memo
  └─ addMemo
        [unchanged]
        [pending]: basics/ユーザはメモを書く (src/implementation/shared/behaviors/memo/addMemo.behavior.ts)
        [pending]: goals/フロントエンドはメモを一覧に足す (src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)
        [pending]: goals/サインインしていない場合_フロントエンドはサインインを求める (src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 3
…
[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (3)
[HINT]: write the parts not written yet, and remove the throws of the marks
```

どちらも 1 で、数は自分の側の印だけです（フロントは 3、バックエンドは 2。相手の印を足さない）。相手が書き終わるのを待たずに、自分の側を埋めれば 0 になります（7.5、7.6）。

### 7.5 フロントが埋める（`frontend` の枝 `add-memo`）

**画面の状態の置き場**を、choreography が受けるもの（context）に足します。`frontend/src/implementation/frontend-shared/choreographies/context.ts`（全文）:

```ts
import type { BackendPort } from "../../shared/handOverToBackend"

/** 画面に出すメモ（一覧の 1 行） */
export type MemoListItem = { readonly id: string; readonly title: string }

/** メモの画面の状態（Vue では reactive で包んで渡す） */
export type MemoScreenState = {
  items: MemoListItem[]
  signInRequested: boolean
}

/**
 * フロントの choreography が受けるもの（画面の側の道具）。状態の置き場（Vue の reactive、React の store など）を足すときは、
 * ここに足す
 */
export type FrontendChoreographyContext = {
  readonly backend: BackendPort
  readonly memoScreen: MemoScreenState
}
```

**behavior**（`frontend/src/implementation/shared/behaviors/memo/addMemo.behavior.ts`。全文）。画面のシーンは、入力をそのままバックエンドの入口へ渡します。バックエンドで動くシーンは、雛形の `RunsInBackend` のままです。サインインしていない人が断られたときの行き先（`unauthorized`）は、雛形の注釈を外し、ゴールを 1 つ選んで書きます（`UnauthorizedGoals` の読み込みも足す）。雛形の `_dependencies` は、`{ frontend }` に変えます。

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

  return (_actor: Actor, scenario: Scenario<AddMemoScenes>) => ({
    endpoints: {
      basics: {
        [EB.バックエンドはメモを保存する]: async () => {
          // バックエンド（Java）で動くシーン。ここには書かない
          throw new Error("RunsInBackend: memo.addMemo.endpoints.basics.バックエンドはメモを保存する")
        }
      }
    },
    // 画面のシーン: 入力を、そのままバックエンドの入口へ渡す
    [B.ユーザはメモを書く]: ({ title, body }) =>
      frontend.handOverToBackend(scenario.basics.バックエンドはメモを保存する({ title, body }), scenario),
    [B.バックエンドはメモを保存する]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: memo.addMemo.basics.バックエンドはメモを保存する")
    },
    // サインインしていない人が断られたときの行き先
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

**choreography**（`frontend/src/implementation/frontend-shared/choreographies/memo/addMemo.choreography.ts`。全文）。ゴールのガワ（`mutation`）を、画面の状態を変える処理にします。

```ts
import { R } from "../../../../../../usecase-contract/src/domain/usecases"
import type { AddMemoScenes } from "../../../../../../usecase-contract/src/domain/usecases/memo/addMemo"
import type { ResponseDirective } from "../../../../../../usecase-contract/src/domain/usecases/directive"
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
      context.memoScreen.items.push({ id, title })
      context.memoScreen.signInRequested = false
    },
    [G.サインインしていない場合_フロントエンドはサインインを求める]: () => {
      context.memoScreen.signInRequested = true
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

**試験**（`frontend/src/implementation/test/frontend-shared/addMemo.spec.ts`。全文）。バックエンドは、偽物の口で代えます。

```ts
import { describe, expect, it } from "vitest"
import { AuthenticatedUser, Nobody } from "../../../../../usecase-contract/src/domain/actors"
import { R } from "../../../../../usecase-contract/src/domain/usecases"
import type { MemoScreenState } from "../../frontend-shared/choreographies/context"
import { createFrontendService } from "../../frontend-shared/service"
import type { BackendPort, UsecaseRequest } from "../../shared/handOverToBackend"

/** 偽のバックエンド: 送られた要求を控え、決まった応答を返す */
function fakeBackend(response: { status: number; body: unknown }) {
  const requests: UsecaseRequest[] = []
  const backend: BackendPort = async (request) => {
    requests.push(request)
    return response
  }
  return { backend, requests }
}

describe("フロントのサービス: memo.addMemo", () => {
  it("基本コース: 保存されたメモを、一覧に足す", async () => {
    const { backend, requests } = fakeBackend({
      status: 200,
      body: {
        id: "memo-1",
        title: "買い物",
        scene: "フロントエンドはメモを一覧に足す",
        course: "goals"
      }
    })
    const memoScreen: MemoScreenState = { items: [], signInRequested: false }
    const service = createFrontendService({ backend, memoScreen })

    const result = await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new AuthenticatedUser({ id: "u1" })
    )

    expect(result.type).toBe("success")
    expect(requests.map((r) => [r.domain, r.usecase, r.course, r.scene, r.values])).toEqual([
      ["memo", "addMemo", "basics", "バックエンドはメモを保存する", { title: "買い物", body: "牛乳" }]
    ])
    expect(memoScreen.items).toEqual([{ id: "memo-1", title: "買い物" }])
  })

  it("サインインしていない人: バックエンドへ送らずに、サインインを求める", async () => {
    const { backend, requests } = fakeBackend({ status: 500, body: undefined })
    const memoScreen: MemoScreenState = { items: [], signInRequested: false }
    const service = createFrontendService({ backend, memoScreen })

    await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new Nobody()
    )

    expect(requests).toEqual([])
    expect(memoScreen.signInRequested).toBe(true)
    expect(memoScreen.items).toEqual([])
  })
})
```

ここまでで、`npm run typecheck` と `npm test` は通ります（`Tests  2 passed (2)`）。**画面から呼ぶ前**の `check --project frontend --strict` は 0 ですが、呼び出しが無いことを言います:

```text
[WARN]: the screen list "Views" is not found in --source; boundaries that receive operations are named after their files
memo
  └─ addMemo
        [unchanged]

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1
operations with no call site (1):
  addMemo: basics/ユーザはメモを書く — addMemo.robustive.svg
```

**画面から呼ぶ。** `frontend/src/App.vue`（全文。Vite のスケルトンのものを置き換える）。サインインの代わりに、名義を入れる欄を置きます。名義があれば、サインインした人として、見出し `Authorization: Bearer user:<名義>` を付けて送ります（5.4 の `HeaderTokenActorResolver` が読みます）。

```vue
<script setup lang="ts">
import { reactive, ref } from "vue"
import { AuthenticatedUser, Nobody } from "../../usecase-contract/src/domain/actors"
import { R } from "../../usecase-contract/src/domain/usecases"
import type { MemoScreenState } from "./implementation/frontend-shared/choreographies/context"
import { httpBackendPort } from "./implementation/frontend-shared/httpBackendPort"
import { createFrontendService } from "./implementation/frontend-shared/service"
import type { BackendPort } from "./implementation/shared/handOverToBackend"

// サインインの代わり（試しのため）: 名義を入れると、サインインした人として送る
const userId = ref("")
const title = ref("")
const body = ref("")
const memoScreen = reactive<MemoScreenState>({ items: [], signInRequested: false })

// バックエンド（Vite のプロキシで、/api を Spring Boot へ）。見出しのトークンは、バックエンドの HeaderTokenActorResolver が読む
const backend: BackendPort = (request) =>
  httpBackendPort("", {
    headers: userId.value === "" ? {} : { Authorization: `Bearer user:${userId.value}` }
  })(request)

const service = createFrontendService({ backend, memoScreen })

async function addMemo() {
  const actor = userId.value === "" ? new Nobody() : new AuthenticatedUser({ id: userId.value })
  await service.trigger(
    R.memo.addMemo.basics.ユーザはメモを書く({ title: title.value, body: body.value }),
    actor
  )
  title.value = ""
  body.value = ""
}
</script>

<template>
  <main>
    <h1>メモ</h1>
    <label>名義（空ならサインインしていない） <input v-model="userId" /></label>
    <p v-if="memoScreen.signInRequested">サインインしてください。</p>
    <form @submit.prevent="addMemo">
      <input v-model="title" placeholder="題" />
      <textarea v-model="body" placeholder="本文"></textarea>
      <button type="submit">足す</button>
    </form>
    <ul>
      <li v-for="memo in memoScreen.items" :key="memo.id">{{ memo.title }}</li>
    </ul>
  </main>
</template>
```

`httpBackendPort("", …)` は、同じオリジンの `/api/…` へ送ります。開発のときは、Vite のプロキシで、Spring Boot へ渡します。`frontend/vite.config.ts`（全文）:

```ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    // 開発のとき、/api をバックエンド（Spring Boot。既定は 8080 番）へ渡す
    proxy: { '/api': process.env.BACKEND_URL ?? 'http://localhost:8080' }
  }
})
```

**1 往復の試験**（サーバーを起こしたときだけ流す）。`frontend/e2e/roundtrip.spec.ts`（全文）。`ROUNDTRIP_URL` が無ければ飛ばすので、ふだんの `npm test` と CI では、飛ばされます。

```ts
import { describe, expect, it } from "vitest"
import { AuthenticatedUser } from "../../usecase-contract/src/domain/actors"
import { R } from "../../usecase-contract/src/domain/usecases"
import type { MemoScreenState } from "../src/implementation/frontend-shared/choreographies/context"
import { httpBackendPort } from "../src/implementation/frontend-shared/httpBackendPort"
import { createFrontendService } from "../src/implementation/frontend-shared/service"

// 起こしたサーバーに、本当に届ける（URL が無ければ、飛ばす）
const url = process.env.ROUNDTRIP_URL

describe.skipIf(url === undefined)("1 往復: memo.addMemo", () => {
  it("サインインした人のメモが、一覧に足される", async () => {
    const memoScreen: MemoScreenState = { items: [], signInRequested: false }
    const service = createFrontendService({
      backend: httpBackendPort(url!, { headers: { Authorization: "Bearer user:u1" } }),
      memoScreen
    })
    const result = await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new AuthenticatedUser({ id: "u1" })
    )
    expect(result.type).toBe("success")
    expect(memoScreen.items[0]?.title).toBe("買い物")
  })

  it("見出しの無い要求は、バックエンドが 401 とサインインのゴールで答える", async () => {
    const memoScreen: MemoScreenState = { items: [], signInRequested: false }
    // フロントの宣言を通すため、サインインした人として始め、見出しを付けずに送る
    const service = createFrontendService({ backend: httpBackendPort(url!), memoScreen })
    await service.trigger(
      R.memo.addMemo.basics.ユーザはメモを書く({ title: "買い物", body: "牛乳" }),
      new AuthenticatedUser({ id: "u1" })
    )
    expect(memoScreen.signInRequested).toBe(true)
    expect(memoScreen.items).toEqual([])
  })
})
```

画面から呼んだあとの `check --project frontend --strict` は 0 です。図の違い（呼び出し箇所なし → 呼び出し箇所あり）は、フロントの番号に入れず、最後の `[INFO]` の 1 行で知らせます。`update` は案内しません。図を作り直すのは、親（7.7）です。

```bash
# frontend で
npm run typecheck && npm test
npx --prefix .. robustive check --config ../robustive.config.ts --project frontend --strict
```

```text
memo
  └─ addMemo
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[ok]: .claude/rules/robustive-typescript.md
[ok]: .claude/skills/robustive-frontend/
[ok]: CLAUDE.md
[INFO]: problems outside this project do not fail it (the diagrams); run `robustive check` in the folder of robustive.config.ts
```

コミットして、PR を出します。

```bash
# frontend で
git add -A
git commit -m "memo.addMemo: フロントを埋める"
git push
```

**バックエンドがまだ書いていなくても、フロントの CI は通ります。** 手元で、9 節の並びを、この枝で流したときの終わり（バックエンドは、まだ骨組みのまま）:

```text
[INFO]: problems outside this project do not fail it (the diagrams, the backend); run `robustive check` in the folder of robustive.config.ts
…
 Test Files  1 passed | 1 skipped (2)
      Tests  2 passed | 2 skipped (4)
…
✓ built in 248ms
```

### 7.6 バックエンドが埋める（`backend` の枝 `add-memo`）

骨組みのままでは、`./gradlew build` が `BackendDependencies.java` で止まります（`レコード Depsのコンストラクタ Depsは指定された型に適用できません`。依存の書き足しを忘れないためです）。バックエンドの CI の並びも、`check --project backend --strict` で 1 になります（`NotImplementedYet` が 2 つ）。

**メモの置き場**（メモリの中）。口（interface）は振る舞いの中に置き、実装は `dependencies` のパッケージに置きます。`backend/implementation/src/main/java/com/example/memo/dependencies/memo/InMemoryMemoStore.java`（新しいファイル。全文）:

```java
package com.example.memo.dependencies.memo;

import com.example.memo.implementation.behaviors.memo.AddMemoBehavior;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;

/** メモの置き場（メモリの中。サーバーを止めると消える）。{@link AddMemoBehavior.MemoStore} を実装する */
public final class InMemoryMemoStore implements AddMemoBehavior.MemoStore {

  /** 置いたメモ */
  public record StoredMemo(String id, String authorId, String title, String body) {}

  private final AtomicLong sequence = new AtomicLong();
  private final List<StoredMemo> memos = new CopyOnWriteArrayList<>();

  @Override
  public String save(String authorId, String title, String body) {
    String id = "memo-" + sequence.incrementAndGet();
    memos.add(new StoredMemo(id, authorId, title, body));
    return id;
  }

  /** 置いたメモの全部（試験と、確かめのため） */
  public List<StoredMemo> all() {
    return List.copyOf(memos);
  }
}
```

**振る舞い**（`backend/implementation/src/main/java/com/example/memo/implementation/behaviors/memo/AddMemoBehavior.java`。骨組みを書き換えた全文）。入口は、来た値の形だけを確かめます。名義は、シーンの本体で、アクターから取ります。断られたのがサインインしていない人（`ActorKind` の `unauthenticated()` が true）のときだけ、サインインを求めるゴールを返します（`backend/.claude/rules/robustive-java.md` の決まり 9、11）。`unauthorized` は、骨組みの注釈を外して書き、`ActorKind` の `import` を足します。

```java
package com.example.memo.implementation.behaviors.memo;

import static com.example.memo.implementation.behaviors.memo.AddMemoDelegate.just;
import static com.example.memo.implementation.behaviors.memo.AddMemoDelegate.withStatus;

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

/** メモを足す（memo.addMemo）の、バックエンドの振る舞い */
public final class AddMemoBehavior {

  /** メモを置く口（実装は dependencies に置く） */
  public interface MemoStore {
    /** メモを置き、その id を返す */
    String save(String authorId, String title, String body);
  }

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
          // 入口は、来た値の形のチェックだけ（規約の決まり 9）
          String title = raw.title().orElseThrow(() -> new InvalidEntryValues("title"));
          String body = raw.body().orElseThrow(() -> new InvalidEntryValues("body"));
          return just(new AddMemo.Basics.バックエンドはメモを保存する(title, body));
        }
      };

  public final Unauthorized unauthorized =
      new Unauthorized() {
        @Override
        public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する() {
          // ゴールを返すのは、サインインしていない人が断られたときだけ（規約の決まり 11）
          if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
            return withStatus(new AddMemo.Goals.サインインしていない場合_フロントエンドはサインインを求める(), 401);
          }
          return null;
        }
      };

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<AddMemo, ResponseDirective> バックエンドはメモを保存する(String title, String body) {
          // 名義は、アクターから取る（宣言で通ったのは、サインインした人だけ）
          if (!(actor instanceof AppActor.AuthenticatedUser user)) {
            throw EntryRefused.of(actor, "バックエンドはメモを保存する");
          }
          String id = deps.memos().save(user.id(), title, body);
          return just(new AddMemo.Goals.フロントエンドはメモを一覧に足す(id, title));
        }
      };
}
```

**依存の組み立て**（`backend/implementation/src/main/java/com/example/memo/implementation/backend/BackendDependencies.java`。全文）。`behaviorDeps()` は、引数を取らない形のままにします。`init` が置いた `UsecaseApiTest` が、引数なしで呼ぶためです（引数を足すと、その試験がコンパイルで止まります）。

```java
package com.example.memo.implementation.backend;

import com.example.memo.dependencies.memo.InMemoryMemoStore;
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
    // 引数を取らない形のまま（init が置いた UsecaseApiTest が、これを引数なしで呼ぶ）
    return new BehaviorDelegates.Deps(
        new BehaviorDelegates.Deps.Memo(new AddMemoBehavior.Deps(new InMemoryMemoStore())));
  }
}
```

**試験**（`backend/implementation/src/test/java/com/example/memo/implementation/behaviors/memo/AddMemoBehaviorTest.java`。骨組みを書き換えた全文）。Spring を起こさずに、口（`UsecaseApi`）から流します。

```java
package com.example.memo.implementation.behaviors.memo;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.memo.dependencies.memo.InMemoryMemoStore;
import com.example.memo.domain.actors.AppActor;
import com.example.memo.implementation.backend.UsecaseApi;
import com.example.memo.implementation.behaviors.BehaviorDelegates;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** メモを足す（memo.addMemo）の振る舞いの試験。Spring なしで、口（UsecaseApi）から流す */
class AddMemoBehaviorTest {

  private final InMemoryMemoStore store = new InMemoryMemoStore();
  private final UsecaseApi api =
      new UsecaseApi(
          BehaviorDelegates.of(
              new BehaviorDelegates.Deps(
                  new BehaviorDelegates.Deps.Memo(new AddMemoBehavior.Deps(store)))),
          record -> {});

  private static UsecaseApi.Request request(Object values) {
    return new UsecaseApi.Request(
        "memo", "addMemo", "basics", "バックエンドはメモを保存する", values, null);
  }

  @Test
  void サインインした人は_メモを保存し_一覧に足すゴールで終わる() {
    var response =
        api.handle(
            request(Map.of("title", "買い物", "body", "牛乳")), new AppActor.AuthenticatedUser("u1"));

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.body())
        .containsEntry("id", "memo-1")
        .containsEntry("title", "買い物")
        .containsEntry("scene", "フロントエンドはメモを一覧に足す");
    assertThat(store.all())
        .containsExactly(new InMemoryMemoStore.StoredMemo("memo-1", "u1", "買い物", "牛乳"));
  }

  @Test
  void だれでもない人は_サインインを求めるゴールで_401() {
    var response =
        api.handle(request(Map.of("title", "買い物", "body", "牛乳")), new AppActor.Nobody());

    assertThat(response.status()).isEqualTo(401);
    assertThat(response.body())
        .containsEntry("scene", "サインインしていない場合_フロントエンドはサインインを求める");
    assertThat(store.all()).isEmpty();
  }

  @Test
  void エージェントは断られる_403() {
    var response =
        api.handle(request(Map.of("title", "買い物", "body", "牛乳")), new AppActor.Agent("a1"));

    assertThat(response.status()).isEqualTo(403);
    assertThat(store.all()).isEmpty();
  }

  @Test
  void 題が無ければ_400() {
    var response = api.handle(request(Map.of("body", "牛乳")), new AppActor.AuthenticatedUser("u1"));

    assertThat(response.status()).isEqualTo(400);
    assertThat(store.all()).isEmpty();
  }
}
```

```bash
# backend で
./gradlew build
npx --prefix .. robustive check --config ../robustive.config.ts --project backend --strict
```

```text
BUILD SUCCESSFUL in 3s
# backend: backend

[pending] 0
[ok]: ../usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons
[ok]: .claude/rules/robustive-java.md
[ok]: CLAUDE.md
[ok]: .claude/skills/robustive-backend/
[INFO]: problems outside this project do not fail it (the diagrams); run `robustive check` in the folder of robustive.config.ts
```

```bash
# backend で
git add -A
git commit -m "memo.addMemo: バックエンドを埋める"
git push
```

**サーバーを起こして、1 往復を確かめる**（任意。CI では流しません）:

```bash
# backend で（端末 1）。8080 番が使われていれば --args='--server.port=<番号>'
./gradlew :implementation:bootRun

# frontend で（端末 2）。Node から、届け口 httpBackendPort で直に
ROUNDTRIP_URL=http://localhost:8080 npx vitest run e2e

# frontend で（端末 2）。Vite の開発サーバ（プロキシ）を通す
npm run dev                                          # 端末 3 で起こしておく（http://localhost:5173）
ROUNDTRIP_URL=http://localhost:5173 npx vitest run e2e
```

```text
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

サーバーのログに、1 回ごとに 1 行出ます:

```text
[USECASE] memo.addMemo success scenes=[バックエンドはメモを保存する, フロントエンドはメモを一覧に足す]
[USECASE] memo.addMemo success scenes=[バックエンドはメモを保存する, サインインしていない場合_フロントエンドはサインインを求める]
```

2 行めは、2 つめの試験（見出しなし）のものです。バックエンドは、見出しの無い要求をだれでもない人として受け、宣言で断り、`unauthorized` のゴールを 401 で返します。

種別ごとの断り方は、`curl` でも見られます（Vite のプロキシ越し。シーンの名前は URL の形に直す）:

```bash
U='http://localhost:5173/api/domain/memo/usecase/addMemo/course/basics/scene/%E3%83%90%E3%83%83%E3%82%AF%E3%82%A8%E3%83%B3%E3%83%89%E3%81%AF%E3%83%A1%E3%83%A2%E3%82%92%E4%BF%9D%E5%AD%98%E3%81%99%E3%82%8B'
curl -s -w ' %{http_code}\n' -X POST "$U" -H 'Content-Type: application/json' -d '{"title":"a","body":"b"}'
curl -s -w ' %{http_code}\n' -X POST "$U" -H 'Authorization: Bearer agent:a1' -H 'Content-Type: application/json' -d '{"title":"a","body":"b"}'
curl -s -w ' %{http_code}\n' -X POST "$U" -H 'Authorization: Bearer user:u2' -H 'Content-Type: application/json' -d '{"title":"a","body":"b"}'
```

```text
{"scene":"サインインしていない場合_フロントエンドはサインインを求める","course":"goals"} 401
{"error":"forbidden"} 403
{"id":"memo-3","title":"a","scene":"フロントエンドはメモを一覧に足す","course":"goals"} 200
```

手元では 5173 番がほかのプロセスに使われていたので、バックエンドを `--args='--server.port=18093'` で、Vite を `BACKEND_URL=http://localhost:18093 npx vite --port 15193 --strictPort` で起こして、同じものを通しました（URL の番号も、それに合わせた）。止めるときは、起こした端末で Ctrl+C です（手元では、起こしたプロセスを pid で止めた）。

### 7.7 子をマージしたあと、親で仕上げる

フロントとバックエンドの PR を、それぞれマージします（手元では、子の `main` へ `git merge --no-ff add-memo` して push しました）。そのあと、親の枝 `add-memo` で:

```bash
# 親で（枝 add-memo）
git -C frontend fetch && git -C frontend checkout origin/main
git -C backend fetch && git -C backend checkout origin/main
npx robustive check --strict
```

画面から呼んだので、図が古いと言います（1）:

```text
memo
  └─ addMemo
        [resolved]: operation with no call site: basics/ユーザはメモを書く

[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 0
[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams
…
[ERROR]: --strict: some results are not unchanged (resolved, deviated, regressed)
[HINT]: run robustive update with the same arguments (without --strict), and commit the regenerated diagrams and table of contents
```

```bash
# 親で
npx robustive update
npx robustive check --strict      # 0
git add -A
git commit -m "memo.addMemo: サブモジュールを進め、図を作り直す"
git push --recurse-submodules=check
```

`update` は `[INFO]: treated as a rename: …: boundary:呼び出し箇所なし@basics/ユーザはメモを書く → boundary:App` と言い、赤いバウンダリが `App` になった図を書きます（端末で流すと、書く前に訊きます）。`update` を案内するのは、引数なしの `check`（親）だけです。子の `check --project` は案内しません。`--recurse-submodules=check` は、子のコミットがまだ push されていなければ、push を断ります。最後に、親の PR（`add-memo` → `main`）をマージします。

## 8. GitHub に置く

6 節の状態（ユースケースが 0 個）で行います。リポジトリは 3 つ: `<owner>/memo-app`（親）、`<owner>/memo-frontend`、`<owner>/memo-backend`。

### 8.1 `.gitignore`

| リポジトリ | `.gitignore` |
| --- | --- |
| 親 | 手で作る: `node_modules/` |
| フロント | Vite のスケルトンのもの（`node_modules`、`dist` など）のまま |
| バックエンド | `init` が置いたもの（`.gradle/`、`build/`）のまま。`gradle/wrapper/gradle-wrapper.jar` は入れる |

```bash
# 親で
printf 'node_modules/\n' > .gitignore
```

親の `.gitignore` に、`frontend/` と `backend/` を書かないでください。サブモジュールにすれば、親で開いたエージェントの検索で、子のファイルが見えます（`.gitignore` で外すと見えません）。

### 8.2 リポジトリを作る（流していない）

```bash
gh repo create <owner>/memo-app --private
gh repo create <owner>/memo-frontend --private
gh repo create <owner>/memo-backend --private
```

画面で作るときは、README も `.gitignore` も足さない、空のリポジトリにします（手元の `main` をそのまま push するため）。

### 8.3 子を先に push し、そのあと親で `git submodule add`

```bash
# frontend で
git init -b main
git add .
git commit -m "Start frontend"
git remote add origin https://github.com/<owner>/memo-frontend.git
git push -u origin main

# backend で
git init -b main
git add .
git commit -m "Start backend"
git remote add origin https://github.com/<owner>/memo-backend.git
git push -u origin main

# 親で
git init -b main
git submodule add https://github.com/<owner>/memo-frontend.git frontend
git submodule add https://github.com/<owner>/memo-backend.git backend
git submodule absorbgitdirs
git add .
git commit -m "Start"
git remote add origin https://github.com/<owner>/memo-app.git
git push -u origin main
```

`git submodule add` は、今あるフォルダを、そのまま使います:

```text
Adding existing repo at 'frontend' to the index
Adding existing repo at 'backend' to the index
```

`git submodule absorbgitdirs` は好みです。子の `.git` を、親の `.git/modules/` へ移します（clone したときと同じ形になります）。

手元では、URL の代わりに、bare リポジトリの道（`…/remotes/memo-frontend.git` など）で、同じ並びを流しました（`git submodule add` は `git -c protocol.file.allow=always submodule add …` で。10 節の 1）。

### 8.4 新しい人の取り出し

```bash
git clone --recurse-submodules https://github.com/<owner>/memo-app.git
cd memo-app
npm install                    # 依存は、親にだけ
(cd frontend && npm install)   # フロントの道具（vite、vue、vitest など）
```

子は、枝から外れた HEAD で取り出されます。子でコミットする前に、`git -C frontend switch main` で枝へ移ります。

## 9. GitHub Actions の CI

CI は、子のリポジトリごとに置きます（`frontend/.github/workflows/ci.yml`、`backend/.github/workflows/ci.yml`）。親には置きません。実装、PR、マージを行うのは子だからです。

`robustive check` は、親と 2 つの子が並んでいないと流れません。なので、子の CI は、**親を、PR と同じ名前の枝で（無ければ `main` で）、サブモジュールごと取り出し、自分のフォルダだけを、PR のコミットに移して**流します。

**この見方が緑でも、全体が合っているとは限りません。** `check --project <名前>` の終わりの番号は、その側の検査だけで決まります（相手の側の遅れでは落ちない）。比べる相手は、親（の枝）が指す、もう 1 つの子のコミットです。全体は、親をマージする前に、親で、引数なしの `check --strict` で確かめます（7.7）。

**フロントの遅れの一部は、`check` が見ません。** choreography の鍵が足りない・余ること、behavior が無いことは、フロントの型の検査が止めます（choreography のファイルが丸ごと無いことは、`check` が `the frontend choreography of … is missing` と言います）。なので、フロントの CI は、`check` と型の検査の両方を流します。

### 9.1 フロントの `ci.yml`（全文）

`frontend/.github/workflows/ci.yml`:

```yaml
name: ci

on:
  pull_request:
  push:
    branches: [main]

env:
  # 親のリポジトリ（<owner>/memo-app）。名前を変えたら、ここを直す
  PARENT_REPOSITORY: ${{ github.repository_owner }}/memo-app
  # PR の枝の名前（main への push なら main）と、確かめるコミット
  BRANCH: ${{ github.head_ref || github.ref_name }}
  COMMIT: ${{ github.event.pull_request.head.sha || github.sha }}

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - name: 親に、同じ名前の枝があるかを見る（無ければ main）
        id: parent
        env:
          TOKEN: ${{ secrets.ROBUSTIVE_REPOS_TOKEN || github.token }}
        run: |
          if git ls-remote --exit-code --heads "https://x-access-token:${TOKEN}@github.com/${PARENT_REPOSITORY}.git" "$BRANCH" > /dev/null; then
            echo "ref=$BRANCH" >> "$GITHUB_OUTPUT"
          else
            echo "ref=main" >> "$GITHUB_OUTPUT"
          fi

      - name: 親を、サブモジュールごと取り出す
        uses: actions/checkout@v5
        with:
          repository: ${{ env.PARENT_REPOSITORY }}
          ref: ${{ steps.parent.outputs.ref }}
          submodules: recursive
          token: ${{ secrets.ROBUSTIVE_REPOS_TOKEN || github.token }}
          path: parent

      - name: 自分のフォルダ（frontend）を、PR のコミットに移す
        working-directory: parent
        run: |
          git -C frontend fetch origin "$BRANCH"
          git -C frontend checkout "$COMMIT"

      - uses: actions/setup-node@v5
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: |
            parent/package-lock.json
            parent/frontend/package-lock.json

      - name: 親で、依存を入れる（@robustive/robustive-ts と道具は、親にだけ）
        working-directory: parent
        run: npm ci

      - name: robustive check（フロントの側だけで、番号を決める）
        working-directory: parent
        run: npx robustive check --project frontend --strict

      - name: フロントで、依存を入れる（vite、vue、vitest など）
        working-directory: parent/frontend
        run: npm ci

      - name: 型の検査
        working-directory: parent/frontend
        run: npm run typecheck

      - name: 試験
        working-directory: parent/frontend
        run: npm test

      - name: ビルド
        working-directory: parent/frontend
        run: npx vite build
```

### 9.2 バックエンドの `ci.yml`（全文）

`backend/.github/workflows/ci.yml`。`check` のために Node が要ります（Java のビルドには要りません）。フロントの `npm ci` は要りません。

```yaml
name: ci

on:
  pull_request:
  push:
    branches: [main]

env:
  # 親のリポジトリ（<owner>/memo-app）。名前を変えたら、ここを直す
  PARENT_REPOSITORY: ${{ github.repository_owner }}/memo-app
  # PR の枝の名前（main への push なら main）と、確かめるコミット
  BRANCH: ${{ github.head_ref || github.ref_name }}
  COMMIT: ${{ github.event.pull_request.head.sha || github.sha }}

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - name: 親に、同じ名前の枝があるかを見る（無ければ main）
        id: parent
        env:
          TOKEN: ${{ secrets.ROBUSTIVE_REPOS_TOKEN || github.token }}
        run: |
          if git ls-remote --exit-code --heads "https://x-access-token:${TOKEN}@github.com/${PARENT_REPOSITORY}.git" "$BRANCH" > /dev/null; then
            echo "ref=$BRANCH" >> "$GITHUB_OUTPUT"
          else
            echo "ref=main" >> "$GITHUB_OUTPUT"
          fi

      - name: 親を、サブモジュールごと取り出す
        uses: actions/checkout@v5
        with:
          repository: ${{ env.PARENT_REPOSITORY }}
          ref: ${{ steps.parent.outputs.ref }}
          submodules: recursive
          token: ${{ secrets.ROBUSTIVE_REPOS_TOKEN || github.token }}
          path: parent

      - name: 自分のフォルダ（backend）を、PR のコミットに移す
        working-directory: parent
        run: |
          git -C backend fetch origin "$BRANCH"
          git -C backend checkout "$COMMIT"

      - uses: actions/setup-node@v5
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: parent/package-lock.json

      - name: 親で、依存を入れる（robustive check のため。Java のビルドには要らない）
        working-directory: parent
        run: npm ci

      - name: robustive check（バックエンドの側だけで、番号を決める）
        working-directory: parent
        run: npx robustive check --project backend --strict

      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 25

      - uses: gradle/actions/setup-gradle@v5

      - name: ビルドと試験
        working-directory: parent/backend
        run: ./gradlew build
```

### 9.3 1 行ずつの説明

| 所 | 意味 |
| --- | --- |
| `on: pull_request` と `push: branches: [main]` | PR ごとと、`main` にマージしたときに流す |
| `env.PARENT_REPOSITORY` | 親のリポジトリ。子と同じ持ち主の下にある前提（`github.repository_owner`） |
| `env.BRANCH` | PR なら PR の枝の名前（`github.head_ref`）、`main` への push なら `main`（`github.ref_name`） |
| `env.COMMIT` | PR なら PR の先頭のコミット（`pull_request.head.sha`）。push なら、そのコミット（`github.sha`）。PR の `github.sha` は、GitHub が作る仮のマージのコミットなので、使わない |
| 「親に、同じ名前の枝があるかを見る」 | `git ls-remote --exit-code --heads` は、枝が無ければ 0 以外で終わる。そのときは `main` を使う（定義を変えない PR は、親に枝を作らない）。結果を `$GITHUB_OUTPUT` の `ref` に書く |
| `actions/checkout@v5` の `repository:` | 自分でなく、親のリポジトリを取り出す |
| `ref:` | 前のステップが決めた枝（`steps.parent.outputs.ref`） |
| `submodules: recursive` | 親が指すコミットで、フロントとバックエンドも取り出す（`check` は、3 つが並んでいないと止まる） |
| `token:` | 親と、もう 1 つの子を読むトークン。`secrets.ROBUSTIVE_REPOS_TOKEN` が無ければ、そのリポジトリの `github.token`（公開のリポジトリなら、これで読める） |
| `path: parent` | 取り出す先。以後のステップは `parent/` の下で流す |
| 「自分のフォルダを、PR のコミットに移す」 | 親が指す自分のコミットは、古い（マージ前の PR を含まない）。PR の枝を取ってきて、PR のコミットへ移す |
| `actions/setup-node@v5` | Node 22。`cache: npm` は、`cache-dependency-path` のロックのファイルで鍵を作る（取り出したあとに置くのは、ロックのファイルが要るため） |
| 親で `npm ci` | 道具と `@robustive/robustive-ts` を、親にだけ入れる |
| `npx robustive check --project frontend --strict` | フロントの書く所（`[pending]`）が残っていれば 1。相手の側のことは、番号に入れない |
| フロントで `npm ci` | vite、vue、vue-tsc、vitest。Robustive-ts は入れない（親のものを読む） |
| `npm run typecheck`（`vue-tsc -b`） | `check` が見ない、フロントの抜けを止める |
| `npm test`（`vitest run --passWithNoTests`） | フロントの試験。1 往復の試験（`e2e/`）は、`ROUNDTRIP_URL` が無いので飛ばされる |
| `npx vite build` | 本番のビルド |
| `actions/setup-java@v5`、`gradle/actions/setup-gradle@v5` | JDK 25（temurin）と、Gradle のキャッシュ。Gradle そのものは、wrapper（`./gradlew`）が取ってくる |
| `./gradlew build` | コンパイルと、JUnit の試験 |

### 9.4 非公開のリポジトリのとき（流していない）

`github.token` は、自分のリポジトリしか読めません。3 つが非公開なら、親と、もう 1 つの子を読めるトークンを作り、子ごとの `secrets` に置きます。

1. GitHub の Settings → Developer settings → Personal access tokens → Fine-grained tokens で、トークンを作る。Repository access に `memo-app`、`memo-frontend`、`memo-backend` の 3 つを選び、Permissions の Contents を Read-only にする（GitHub App のトークンでもよい）。
2. 子のリポジトリごとに、secret `ROBUSTIVE_REPOS_TOKEN` に置く。

   ```bash
   gh secret set ROBUSTIVE_REPOS_TOKEN --repo <owner>/memo-frontend
   gh secret set ROBUSTIVE_REPOS_TOKEN --repo <owner>/memo-backend
   ```

3. `ci.yml` は、そのままで、このトークンを使う（`secrets.ROBUSTIVE_REPOS_TOKEN || github.token`）。

`.gitmodules` の URL は `https://github.com/…` の形にします（`actions/checkout` は、渡したトークンで、サブモジュールも取り出します）。フォークからの PR には、secrets が渡らず、PR の枝もフォークにあるので、この並びは流れません。

### 9.5 手元で確かめたこと

`actions/checkout` そのものは、手元では流せません。代わりに、新しいフォルダで、bare リポジトリから、同じ並びの git の命令を流し、そのあとの `run:` を全部、同じ順に流しました。

```bash
# BRANCH と COMMIT は、確かめる子の枝とコミット。SIDE は frontend か backend
if git ls-remote --exit-code --heads "$PARENT_URL" "$BRANCH" > /dev/null; then REF=$BRANCH; else REF=main; fi
git -c protocol.file.allow=always clone --recurse-submodules --branch "$REF" "$PARENT_URL" parent
cd parent
git -C $SIDE fetch origin "$BRANCH"
git -C $SIDE checkout "$COMMIT"
npm ci
npx robustive check --project $SIDE --strict
# フロント
(cd frontend && npm ci && npm run typecheck && npm test && npx vite build)
# バックエンド
(cd backend && ./gradlew build)
```

通した場合（どれも、その時点の bare リポジトリから clone し直した）:

| 子 | 枝 | 親の枝 | 結果 |
| --- | --- | --- | --- |
| フロント、バックエンド | `main`（ユースケース 0 個） | `main` | 通った |
| フロント | `add-memo`（雛形のまま） | `add-memo` | `check --project frontend --strict` で 1（`NotImplementedYet` が 3 つ）。`[INFO]: problems outside this project do not fail it (the backend); …` も出る（親が指すバックエンドは、まだ `main` で、骨組みが無い。番号には入らない） |
| バックエンド | `add-memo`（骨組みのまま） | `add-memo` | `check --project backend --strict` で 1（`NotImplementedYet` が 2 つ） |
| フロント | `add-memo`（埋めたあと。バックエンドは、まだ骨組み） | `add-memo` | 通った（`[INFO]: problems outside this project do not fail it (the diagrams, the backend); …`） |
| バックエンド | `add-memo`（埋めたあと） | `add-memo` | 通った（`./gradlew build` の試験は 5 つ） |
| フロント、バックエンド | `main`（マージのあと） | `main` | 通った。取り出した親で、引数なしの `check --strict` も 0 |
| フロント | `fix-style`（親に同じ名前の枝が無い） | `main` に落ちた | 通った |

`protocol.file.allow=always` は、手元の道（file）のサブモジュールを取り出すためだけのものです（GitHub の URL では要りません。10 節の 1）。

## 10. つまずいた所と、直し方

1. **`fatal: transport 'file' not allowed`（手元の bare リポジトリから `git clone --recurse-submodules` したとき）**
   - git が、手元の道（file）のサブモジュールを、既定で取り出さない。手元で試すときだけ、`git -c protocol.file.allow=always clone …`（`submodule add` も同じ）にする。GitHub の URL では起きない。

2. **`./gradlew build` が `BackendDependencies.java` で止まる**（`scaffold` の直後）
   - `BackendDependencies.java:16: エラー: レコード Depsのコンストラクタ Depsは指定された型に適用できません。` 依存の書き足しを忘れないための止まり方。`BehaviorDelegates.Deps` に、ユースケースの `Deps` を渡す（7.6）。

3. **開発サーバの番号が、ほかのプロセスに使われている**
   - 手元では、起こす前に `lsof -nP -iTCP:5173 -sTCP:LISTEN` で見ると、5173 番が使われていた。バックエンドは `./gradlew :implementation:bootRun --args='--server.port=18093'` のように、ほかの番号で起こす。Vite は `--port 15193 --strictPort` で番号を決め、プロキシの先を `BACKEND_URL=http://localhost:18093` で変える（7.5 の `vite.config.ts`）。

4. **親の `check --strict` が `[resolved]: operation with no call site` で 1**（子をマージしたあと）
   - 画面から呼んだので、図の「呼び出し箇所なし」が無くなった。親で `npx robustive update` を流し、作り直した図をコミットする（7.7）。

5. **`npm warn install-scripts 1 package has install scripts not yet covered by allowScripts: fsevents@2.3.3`**（macOS で `npm ci`。親でも、フロントでも）
   - 知らせだけで、`check`、型の検査、試験、ビルドは通った。fsevents は macOS だけのもので、CI（ubuntu）では入らない。
