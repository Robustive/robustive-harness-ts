# Java の Usecase API（`init` が置く、バックエンドの口）

最終更新: 2026-12-27（10 節: Gradle の設定がもうあるとき、道具が持つ台本 robustive.gradle.kts を置く）

決定と理由は [`docs/SPEC.md`](../SPEC.md) の 8.10 節。ここは、細かい所。

バックエンドが Java のとき（`init --backend java` と `init --projects`）、`init` が、TypeScript の `src/implementation/backend/usecaseApi.ts` に当たる口と、それを Spring Boot で外へ出す薄い入口、Gradle の設定を置く。作りは、できるだけ `usecaseApi.ts` に合わせる。

## 1. 置き場と、置き方

Java の根は、1 つのフォルダの形では `java/`、分けた形ではバックエンドの根（`projects.backend`）。下の道は、Java の根から。`<base>` は、設定の `code.java.basePackage` を道にしたもの。

| 道 | 役目 | TypeScript で当たるもの |
| --- | --- | --- |
| `settings.gradle.kts`、`build.gradle.kts`、`domain/build.gradle.kts`、`implementation/build.gradle.kts` | Gradle の設定（2 節） | （`package.json`、`tsconfig.json`） |
| `.gitignore` | `.gradle/` と `build/` | 無い |
| `domain/src/main/java/<base>/domain/actors/AppActor.java` | プロダクトのアクター（3 節） | `src/domain/actors/index.ts` |
| `implementation/src/main/java/<base>/implementation/shared/InvalidEntryValues.java`、`EntryRefused.java`、`ActorRefusal.java` | 形の悪い値の断り（400）、種別の断り（401／403） | `shared/endpoints.ts` の同じ名前のもの |
| `implementation/src/main/java/<base>/implementation/backend/UsecaseApi.java` | 要求を、決まったアクターで流して、応答にする（4 節）。Spring の型を使わない | `backend/usecaseApi.ts` |
| 同じフォルダの `GoalBody.java` | ゴールのコンテキストを、本文の物（`Map`）にする（5 節）。Spring の型を使わない | （Robustive-ts のコンテキストが、そのまま本文） |
| 同じフォルダの `BackendDependencies.java` | 振る舞いに渡す依存の組み立て（6 節） | `backend/dependencies.ts` |
| 同じフォルダの `UsecaseApiController.java`、`ActorResolver.java`、`Application.java` | Spring Boot の入口（7 節） | 無い（プロダクトが書く） |
| `implementation/src/main/resources/application.properties` | Spring の設定（7 節） | 無い |
| `implementation/src/test/java/<base>/implementation/backend/UsecaseApiTest.java` | 口を直に呼ぶ試験 1 つ（定義に無い名前は 404） | 無い |

- **どれも、無いときだけ置く。置いたあとは、プロダクトのもの**（手で直してよい。`init` は、もう触らない。TypeScript の土台と同じ）。
- 文は、道具の中に持つ（`src/core/initBase/`。言語とパッケージを受ける純粋な関数）。注釈は、選んだ言語（`ja`／`en`）。
- **Spring を読んでよいのは、`backend` のパッケージの `UsecaseApiController`、`ActorResolver`、`Application`、`BackendDependencies` だけ。振る舞い（`<Usecase>Behavior`）と `UsecaseApi`、`GoalBody`、`shared` は、Spring を読まない**（ユーザーの決定）。
- Gradle の wrapper（`gradlew`）は、置かない（バイナリを含む。プロダクトが `gradle wrapper` で作る）。

## 2. Gradle の設定

Kotlin DSL。版は、根の `build.gradle.kts` の 1 か所に持つ: Java 25（toolchain）、Spring Boot 4.2.0、`io.github.robustive:robustive-java:0.1.0`（道具の中の定数。上げるときは、道具の版と一緒に）。

- `settings.gradle.kts`: `pluginManagement` に `gradlePluginPortal()` と `mavenCentral()`。`dependencyResolutionManagement` は `RepositoriesMode.FAIL_ON_PROJECT_REPOS` と `mavenCentral()`。`rootProject.name` は、Java の根のフォルダの名前（`java`、`backend` など）。`include("domain", "implementation")`。
- 根の `build.gradle.kts`: Spring Boot のプラグインを `apply false`。`subprojects` に、`java-library`、toolchain、`options.encoding = "UTF-8"`、JUnit Platform、**`main` の源に `src/generated/java` を足す**、依存（Spring Boot の BOM を `platform` で。robustive-java を `api`。試験に JUnit Jupiter、AssertJ、`junit-platform-launcher`）。
- `domain/build.gradle.kts`: 注釈だけ（Spring を読まない）。
- `implementation/build.gradle.kts`: Spring Boot のプラグイン。`implementation(project(":domain"))`、`spring-boot-starter-webmvc`、試験に `spring-boot-starter-test`。

源のフォルダの名前（`src/generated/java`、`src/main/java`、`src/test/java`）は、設定の `code.java` の既定。設定で変えたプロダクトは、Gradle の設定を手で合わせる（`init` は、既定の道で書く）。

## 3. アクター

- **生成の `ActorKind` に、設定の `subjects.actors` の表の鍵も入れる**（ユーザーの決定）。中立の形の `actors.kinds` は、全部のユースケースの `static authorizations` の鍵（今までどおり、定義の順に、初めて出た順）のあとに、`subjects.actors` の表の鍵のうち、まだ無いものを、設定に書いた順で足す。`subjects.actors` が表でない（主語の並び、書いていない）なら、足さない。今あるプロダクトで、表の鍵が全部、定義に出ていれば、何も変わらない。
- `AppActor.java`: `sealed interface AppActor extends Actor`（実行の仕組みの `io.github.robustive.Actor`）。`init` のときの設定の `subjects.actors` の表の鍵ごとに、record を 1 つ（名前は、鍵の頭を大文字に。`nobody` は部品なしの `Nobody()`、ほかは `(String id)`）。`kind()` が、`ActorKind.<鍵>` を返す。TypeScript の `src/domain/actors/index.ts` に当たる。
- 設定の表に `nobody` が無いとき（か、表でないとき）は、`AppActor.java` を置かず、`ActorResolver` の仮の中身（7 節）も置けないので、`[INFO]` で、アクターと `ActorResolver` を書くよう言う。

## 4. `UsecaseApi`

```java
public final class UsecaseApi {
  public record Request(String domain, String usecase, String course, String scene, Object values, String id) {}
  public record Response(int status, Map<String, Object> body) {}
  public record CompletionRecord(String usecase, String result, List<String> scenes, String error) {}

  public UsecaseApi(DelegateMap delegates, Consumer<CompletionRecord> record) { … }
  public Response handle(Request request, Actor actor) { … }
}
```

判定の順と、応答（`usecaseApi.ts` と同じ）:

| 順 | 判定 | 応答 |
| --- | --- | --- |
| 1 | 名前のどれかが `null`。コースが `basics` でも `alternatives` でもない。ドメインとユースケースが、生成の `R.FACTORIES` に無い | 404 `{error:"notFound"}` |
| 2 | 値が物（`Map`）でない。捨てる鍵を除いたあと、`RawValues.of` が断る（JSON の値でないもの） | 400 `{error:"invalid"}` |
| 3 | 流す（`R.FACTORIES.usecaseFrom` → id があれば `withId` → 記録の包み（`ScenarioDelegateWrapper`）を付けた委譲を `set` → `interactedBy(actor)`） | 下 |
| 3a | 失敗が `NoSuchScene`（入口に無いシーン。生成の `validateEntry` が断る） | 404 |
| 3b | 失敗が `BehaviorThrew` で、中身が `InvalidEntryValues` | 400 |
| 3c | 失敗が `NotAuthorized`（行き先の無い断り）: `ActorRefusal.of(actor)`。失敗が `BehaviorThrew` で、中身が `EntryRefused`: その `refusal()` | サインインしていない人（設定の `signsInAs` を持つ種別。[authorizations.md](authorizations.md) の 7 節）は 401 `{error:"unauthorized"}`、ほかの種別は 403 `{error:"forbidden"}` |
| 3d | ほかの失敗（`BehaviorThrew`、`NotRunHere`、`NotImplementedYet`、`StepLimitExceeded`）と、流す所が投げた `RuntimeException` | 500 `{error:"internal"}` |
| 4 | 成功で、権限の行き先のゴールで終えた（`unauthorized()`） | 401。本文は、ゴール |
| 5 | 成功で、指示が `responseWith` | その番号。200〜599 の外は 500 |
| 6 | ほかの成功 | 200。本文は、ゴール |

- 捨てる鍵は、TypeScript と同じ 7 つ（`meta`、`scene`、`course`、`directive`、`__proto__`、`constructor`、`prototype`）。
- 記録（`CompletionRecord`）: `usecase` は `<ドメイン>.<ユースケース>`、`result` は `success`／`failure`、`scenes` は通ったシーンの名前、`error` は失敗の誤りのクラスの単純名（`NotAuthorized`、`StepLimitExceeded` は、その名前）。値は入れない。
- 500 のとき、`System.Logger` に WARNING で 1 行（`[USECASE] <ドメイン>.<ユースケース> internal error=<誤りのクラスの単純名>`）。誤りの文とスタックは、出さない（値が入りうる）。
- `ActorRefusal`: `unauthorized`（401）と `forbidden`（403）。`ActorRefusal.of(actor)` は、種別が、生成の `ActorKind` の `unauthenticated()`（設定の `signsInAs` を持つ種別。2026-12-26。前は、種別の名前が `nobody`）なら `unauthorized`、ほかは `forbidden`。
- `InvalidEntryValues`、`EntryRefused` は `RuntimeException`（入口で `raw.bookId().orElseThrow(() -> new InvalidEntryValues("bookId"))` と書ける）。

**TypeScript と違う所**（道具では、そろえられない）:

- だれでもない人が、形の悪い値を送ると、TypeScript は 401、Java は 400。実行の仕組み（robustive-java）が、入口の確かめを、権限より先に、だれに対しても呼ぶため。
- 記録の誤りの名前（TypeScript の `EndpointNotFound` は、Java では `SceneNotFound`）。Java は、権限の断りでも記録を渡す。
- 本文の鍵の順（Java は、値、`scene`、`course`）。JSON としては同じ。
- `responseWith` の番号の範囲（TypeScript は、確かめない）。

## 5. `GoalBody`

ゴールのコンテキストを、`Map`（鍵の順を保つ）にする。JSON の文にするのは、Spring に任せる。`directive` は出さない。終わりに `scene`（シーンの名前）と `course` を足す。

- record の部品を、順に並べる。部品が 1 つで、道具の作る id の型（`<base>.domain.models` の、値 1 つの record）は、中身の値にする。ほかの record は、物。enum は名前。`List` は配列。
- `@Omittable` の部品が `null` なら、項目を出さない。ほかの `null` は、`null` と出す。
- `@Discriminator` の枝は、判別の項目を先頭に置く（項目の名前が `case` のときは、終わりに）。

## 6. 依存の組み立て

`BackendDependencies.java`（`@Configuration`）が、`BehaviorDelegates.Deps` を `@Bean` で返す。ユースケースが 0 個の間は `new BehaviorDelegates.Deps()`。**ユースケースを足したら、手で書き足す**（足りなければ、コンパイルが止める。TypeScript の `dependencies.ts` と違い、依存の無いユースケースも書く。`Deps` の record が、全部の部品を求めるため）。

## 7. Spring Boot の入口

- **URL**（ユーザーの決定）: `POST /api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}`。本文は、値の物（JSON）。任意で `meta: { "id": "<シナリオの id>" }`（文字のときだけ使う。無ければ、実行の仕組みが振る）。応答の本文は、`UsecaseApi.Response` の `body`、状態は `status`。
- `UsecaseApiController`: 道の 4 つと本文から `Request` を作り、`ActorResolver` でアクターを決め、`UsecaseApi.handle` に渡す。読めない本文（JSON でない、本文なし）は 400 `{error:"invalid"}`。ほかのメソッドは、Spring の既定（405）。
- `ActorResolver`: `Actor resolve(HttpServletRequest request)` の interface。プロダクトが書く口。`Application` が、仮の中身（いつも `new AppActor.Nobody()`）を、**ほかに `ActorResolver` の部品が無いときだけ**使う形（`@ConditionalOnMissingBean`）で持つ。プロダクトは、自分の `ActorResolver` を部品として足せば、置き換わる。
- `Application`: `@SpringBootApplication`。`UsecaseApi` を、`BehaviorDelegates.of(deps)` と、記録を INFO で 1 行出す渡し先（`[USECASE] <ユースケース> <result> scenes=[…]`。失敗なら `error=<名前>`）で作る。
- `application.properties`: `spring.application.name=<Java の根のフォルダの名前>`、`spring.threads.virtual.enabled=true`。

## 8. `init` が、生成物も作る

バックエンドが Java で、定義が 0 個のとき、`init` は、土台を置いたあと、`scaffold` が作るものと 1 バイトも同じ、0 個の形の中立の形（`scenes.json`）と、道具が持つ Java の層（`R`、`ResponseDirective`、`UsecaseCatalog`、`ActorKind`、`BehaviorDelegates`）も作る（ユーザーの決定）。`init` の直後に、Gradle のビルドが通り、`check` が 0 になる。定義がもうあるときは、作らずに、`scaffold` を流すよう `[INFO]` で言う。

- **依存を入れる前でも、読める**（メインの案）: `init` は、依存を入れる前に流れるので、指示の型（`directive.ts`）の `SwiftEnumCases` が、まだ解けない。中立の形の読み手は、`@robustive/robustive-ts` から読み込んだ `SwiftEnumCases`（別名でもよい）に限り、名前が解けなくても、型引数から読む。入れたあとの `scaffold` の出力と、1 バイトも同じ（道具の試験で確かめる）。比べた案: 入っていなければ作らずに、入れてから `scaffold` を流すよう言う（`init` の直後に、ビルドも `check` も通らない）。
- 1 つのフォルダの形の Java の根は、`java`（設定の `code.java` の既定の道の根）。設定で道を変えたプロダクトでも、土台と Gradle の設定は、既定の道に置く。

## 9. フロントの届け口（`httpBackendPort.ts`）

バックエンドが Java のとき、`init` は、フロントの土台（`src/implementation/frontend-shared/`。分けた形では、フロントの根ごと）に、`httpBackendPort.ts` も置く（ユーザーの決定。2026-12-25。無いときだけ。置いたあとは、プロダクトのもの）。7 節の URL と本文の形に合わせた、`BackendPort` の中身。

```ts
export const httpBackendPort =
  (baseUrl: string, init: RequestInit = {}): BackendPort =>
  async ({ domain, usecase, course, scene, values, id }) => { … }
```

- 道は `${baseUrl}/api/domain/<ドメイン>/usecase/<ユースケース>/course/<コース>/scene/<シーン>`（4 つの名前は `encodeURIComponent`）。メソッドは `POST`。本文は `JSON.stringify({ ...values, meta: { id } })`。見出しは、`init.headers` に `content-type: application/json` を重ねる。
- 認証の載せ方（`credentials`、`Authorization` など）は、2 つめの引数 `init` で、プロダクトが渡す（`method` と `body` は、渡しても使わない）。
- 応答は `{ status, body }`。本文が JSON として読めなければ、`body` は `undefined`（渡す口 `createHandOverToBackend` が、ゴールでない応答として `UsecaseApiError` にする）。`fetch` が投げた誤り（つながらない）は、そのまま投げる。
- バックエンドが TypeScript の形には、置かない（道具が、URL を決めていない）。
- `CLAUDE.md` の節（フロントの役目、1 つのフォルダの形）の、フォルダの形の表に、このファイルがあるときだけ、行を出す（入口の型の行の次。バックエンドの言語は見ない）。

## 10. 言う文と、確かめ

- 置いたファイルは、今の `init` と同じ形の行で言う。終わりの `[INFO]`（毎回言う。2 度めの `init` でも）:
  - `build the backend with "gradle build" in <Java の根> (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too`
  - `when you add a use case, add its dependencies to <BackendDependencies.java の道> (the Java compiler stops until you do)`
  - **Gradle の設定がもうあるとき**（ユーザーの決定。2026-12-27。4 つのファイル `settings.gradle.kts`、`build.gradle.kts`、`domain/build.gradle.kts`、`implementation/build.gradle.kts` のどれかが、もうあって、`init` の置く文と 1 バイトでも違う。Spring Initializr などで先に作ったプロジェクト）: 触らずに、終わりに 1 行言う（フロントの `tsconfig.json` の知らせと同じ考え。`init` が置いたままのファイルなら、言わない）。文: `<Java の根> already has Gradle settings (<あった、違うファイルを、上の順に「, 」で>), so robustive did not write them; add what the placed code needs: the source folder "src/generated/java" in domain and implementation, "io.github.robustive:robustive-java:<版>" (api, in domain), Spring Boot <版> with "spring-boot-starter-webmvc" in implementation (which depends on domain), Java <版>, UTF-8 sources (see "Java Usecase API" in the README)`。版は、道具の中の定数。
  - **そのとき、道具が持つ Gradle の台本を置く**（ユーザーの決定。2026-12-27）。もうある設定は Kotlin の台本で、書き方が何通りもあり、道具が安全に書き換えられない。そこで、道具が要るものを、別の台本に持ち、プロダクトが 1 行で読ませる。
    - 置くもの: `domain/robustive.gradle.kts` と `implementation/robustive.gradle.kts`（Java の根から。モジュールの `build.gradle.kts` の隣）。頭に「道具が作る。手で直さない」の注釈。中身は、(1) `main` の源に `src/generated/java` を足す、(2) `io.github.robustive:robustive-java:<版>` を `implementation` の構成で足す（`api` にしない。`java-library` でないモジュールでも読めるように。どちらのモジュールにも足す）、(3) Java のコンパイルの文字コードを UTF-8 に。型つきの名前に寄らない書き方（`configure<SourceSetContainer>`、`"implementation"(…)`）で書く。Java の版、Spring Boot、モジュールの間の依存は、入れない（プロダクトの設定のもの）。
    - 置く・作り直す: `init` が、上の「Gradle の設定がもうあるとき」に当たるモジュール（`domain/build.gradle.kts` か `implementation/build.gradle.kts` が、もうあって、置く文と違う）に置く。`scaffold` は、この台本が**あるモジュールだけ**、毎回作り直す（道具が持つ層と同じ。ラベルは `[gen]`。robustive-java の版を上げたとき、道具が書き換えられる）。無いモジュールには、作らない（`init` が置いた設定のプロダクトは、今までどおり）。`check` は、見ない。`scaffold` が台本を探す所は、`init` が置く所と同じ（Java の根の `domain/` と `implementation/`。Java の根は、`projects` があればバックエンドの根、無ければ設定のフォルダの `java/`）。出す行は、Java の節の `(shared)` の終わり（書けば `[gen]`、同じ中身なら `[exists]`。数の行にも数える）。知らせは、`build.gradle.kts` が違うモジュールがある間、毎回言う（プロダクトが 1 行を足したあとも。道具は、台本の中身を読まない）。
    - プロダクトが足す 1 行: それぞれの `build.gradle.kts` の終わりに `apply(from = "robustive.gradle.kts")`。道具は、足さない。台本を置いたとき、上の知らせの文の「add what the placed code needs: …」を、次に替える: `add apply(from = "robustive.gradle.kts") to <台本を置いたモジュールの build.gradle.kts を「 and 」で> (robustive wrote those scripts: the generated sources, robustive-java <版>, UTF-8), and add the rest yourself: Spring Boot <版> with "spring-boot-starter-webmvc" in implementation (which depends on domain), Java <版>`。
  - **wrapper がもうあるとき**（Java の根に `gradlew` がある）: 上のビルドの案内は、`build the backend with "./gradlew build" in <Java の根> (start it with "./gradlew :implementation:bootRun")` と言う（wrapper を作れ、とは言わない）。
  - 設定の表に `nobody` が無いとき: `subjects.actors in robustive.config.ts is not a table with nobody, so AppActor.java and the placeholder ActorResolver were not placed; write the actor classes (kind() returns ActorKind) and an ActorResolver bean`
  - 定義がもうあるとき: `use case definitions already exist, so the neutral contract and the Java generated files were not created; run "<道具の命令> scaffold"`
- `CLAUDE.md` の節（1 つのフォルダの形と、分けた形のバックエンドの節）: Usecase API のフォルダ（`<手で書く層>/<base>/implementation/backend`）があるときだけ、フォルダの形の表に、その行と、ビルドの命令（`gradle build`、`gradle :implementation:bootRun`）の 1 行を出す。
- 道具の試験: 置く文が、言語とパッケージで決まること。0 個の生成物が、`scaffold` の出力と同じこと。Java のコンパイルは、道具の試験では流さない（JDK と Gradle に寄る）。手元で、`init` → `gradle build` が通ること、定義を 1 つ足して `scaffold` → 埋める → `gradle build` と、実サーバでの 1 往復が通ることを、確かめる。
