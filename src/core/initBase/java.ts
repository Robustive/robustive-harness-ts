import type { InitLanguage } from "../init.js"
import { type InitFile, pick, text } from "./common.js"

/**
 * `init` が、バックエンドが Java のときに置く、Java 版の Usecase API、アクターのクラス、Gradle の設定（SPEC 8.10 節、
 * specifications/java-usecase-api.md）の文。文の処理だけ（ファイルを読まない・書かない）。道は、プロダクトの根（設定のファイルの
 * あるフォルダ）から見た、`/` 区切りのもの
 */

/** Java の版（toolchain。java-usecase-api.md の 2 節。版は、ここ 1 か所だけで持つ） */
export const JAVA_VERSION = 25
/** Spring Boot の版（プラグインと BOM） */
export const SPRING_BOOT_VERSION = "4.2.0"
/** 実行の仕組み（robustive-java）の版。上げるときは、道具の版と一緒に */
export const ROBUSTIVE_JAVA_VERSION = "0.1.0"
/** 実行の仕組みの、Maven の座標（版を除く） */
export const ROBUSTIVE_JAVA_ARTIFACT = "io.github.robustive:robustive-java"

/** Java の土台の文を作る材料 */
export interface InitJavaOptions {
  readonly language: InitLanguage
  /** 設定の `code.java.basePackage` */
  readonly basePackage: string
  /**
   * Java の根（プロダクトの根から見た道。1 つのフォルダの形では `java`、分けた形ではバックエンドの根）。終わりのフォルダの
   * 名前が、Gradle の `rootProject.name` と、Spring の `spring.application.name` になる
   */
  readonly root: string
  /** 設定の `subjects.actors` の表の鍵（書いた順）。表でなければ（主語の並び、書いていない）null */
  readonly actorKinds: readonly string[] | null
}

/** だれでもない人の種別の名前 */
const NOBODY = "nobody"

/** 置くファイルの、Java の根から見た道（源のフォルダは、設定の `code.java` の既定） */
const JAVA_PATHS = {
  settings: "settings.gradle.kts",
  build: "build.gradle.kts",
  domainBuild: "domain/build.gradle.kts",
  implementationBuild: "implementation/build.gradle.kts",
  gitignore: ".gitignore",
  domainMain: "domain/src/main/java",
  implementationMain: "implementation/src/main/java",
  implementationResources: "implementation/src/main/resources",
  implementationTest: "implementation/src/test/java"
} as const

/** Java の根のフォルダの名前（道の終わりの 1 つ） */
const rootNameOf = (root: string): string => {
  const parts = root.split("/").filter((p) => p !== "" && p !== ".")
  return parts[parts.length - 1] ?? "java"
}

/** 種別の名前から、record の名前（頭を大文字に） */
const recordNameOf = (kind: string): string => `${kind.slice(0, 1).toUpperCase()}${kind.slice(1)}`

/** `AppActor` と、`ActorResolver` の仮の中身を置けるか（設定の表に `nobody` があるか。java-usecase-api.md の 3 節） */
export const hasNobody = (o: Pick<InitJavaOptions, "actorKinds">): boolean =>
  o.actorKinds?.includes(NOBODY) === true

/** settings.gradle.kts */
function settingsText({ language: l, root }: InitJavaOptions): string {
  return text([
    pick(
      l,
      `// バックエンド（Java）のビルド。層ごとのモジュール: domain（道具が作る型と、手で書く証拠）、implementation（振る舞いと、Usecase API）`,
      `// The backend (Java) build. One module per layer: domain (the types the tool generates, and hand-written evidence), implementation (the behaviors, and the Usecase API)`
    ),
    ``,
    `pluginManagement {`,
    `  repositories {`,
    `    gradlePluginPortal()`,
    `    mavenCentral()`,
    `  }`,
    `}`,
    ``,
    `dependencyResolutionManagement {`,
    `  repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS`,
    `  repositories { mavenCentral() }`,
    `}`,
    ``,
    `rootProject.name = ${JSON.stringify(rootNameOf(root))}`,
    ``,
    `include("domain", "implementation")`
  ])
}

/** 根の build.gradle.kts（版は、ここ 1 か所） */
function buildText({ language: l }: InitJavaOptions): string {
  return text([
    pick(
      l,
      `// 全部のモジュールに共通の設定: Java の版、文字コード、試験、道具が作るソース（src/generated/java）。版は、ここ 1 か所に持つ`,
      `// Settings shared by every module: the Java version, the encoding, tests, and the sources the tool generates (src/generated/java). The versions live here only`
    ),
    ``,
    `plugins { id("org.springframework.boot") version "${SPRING_BOOT_VERSION}" apply false }`,
    ``,
    `val javaVersion = ${JAVA_VERSION}`,
    `val robustiveJava = "${ROBUSTIVE_JAVA_ARTIFACT}:${ROBUSTIVE_JAVA_VERSION}"`,
    `val springBootBom = "org.springframework.boot:spring-boot-dependencies:${SPRING_BOOT_VERSION}"`,
    ``,
    `subprojects {`,
    `  apply(plugin = "java-library")`,
    ``,
    `  configure<JavaPluginExtension> { toolchain { languageVersion = JavaLanguageVersion.of(javaVersion) } }`,
    ``,
    `  tasks.withType<JavaCompile>().configureEach { options.encoding = "UTF-8" }`,
    ``,
    `  tasks.withType<Test>().configureEach {`,
    `    useJUnitPlatform()`,
    `    testLogging { events("skipped", "failed") }`,
    `  }`,
    ``,
    pick(
      l,
      `  // 道具が作るソース（robustive scaffold。手で直さない）を、本体のソースに足す`,
      `  // Add the sources the tool generates (robustive scaffold; do not edit them) to the main sources`
    ),
    `  configure<SourceSetContainer> { named("main") { java.srcDir("src/generated/java") } }`,
    ``,
    `  dependencies {`,
    `    "implementation"(platform(springBootBom))`,
    `    "api"(robustiveJava)`,
    `    "testImplementation"(platform(springBootBom))`,
    `    "testImplementation"("org.junit.jupiter:junit-jupiter")`,
    `    "testImplementation"("org.assertj:assertj-core")`,
    `    "testRuntimeOnly"("org.junit.platform:junit-platform-launcher")`,
    `  }`,
    `}`
  ])
}

/** domain/build.gradle.kts（注釈だけ） */
function domainBuildText({ language: l }: InitJavaOptions): string {
  return text([
    pick(
      l,
      `// ドメイン（シーンの型、アクターの種別、ユースケースの一覧）。Spring を読まない`,
      `// The domain (the scene types, the actor kinds, the use case list). It does not read Spring`
    )
  ])
}

/** implementation/build.gradle.kts */
function implementationBuildText({ language: l }: InitJavaOptions): string {
  return text([
    pick(
      l,
      `// アプリケーション層（振る舞いと、Usecase API）。Spring を読むのは、backend のパッケージの入口（コントローラ、アクターを決める口、起動のクラス、依存の組み立て）だけ`,
      `// The application layer (the behaviors, and the Usecase API). Only the entry classes in the backend package (the controller, the actor resolver, the application class, the dependency wiring) read Spring`
    ),
    ``,
    `plugins { id("org.springframework.boot") }`,
    ``,
    `dependencies {`,
    `  implementation(project(":domain"))`,
    `  implementation("org.springframework.boot:spring-boot-starter-webmvc")`,
    `  testImplementation("org.springframework.boot:spring-boot-starter-test")`,
    `}`
  ])
}

/** .gitignore */
const gitignoreText = (): string => text([".gradle/", "build/"])

/** domain の main の AppActor.java（設定の表の鍵ごとに record。java-usecase-api.md の 3 節） */
function appActorText(o: InitJavaOptions): string {
  const l = o.language
  const P = o.basePackage
  const kinds = o.actorKinds ?? []
  const withId = kinds.some((k) => k !== NOBODY)
  const lines = [
    `package ${P}.domain.actors;`,
    ``,
    `import io.github.robustive.Actor;`,
    ...(withId ? [`import java.util.Objects;`] : []),
    ``,
    pick(
      l,
      `/** アクター（手で書く所。プロダクトのアクター）。{@code kind()} で、道具が作る {@link ActorKind} を返す */`,
      `/** The actors (written by hand; the product's actors). {@code kind()} returns the {@link ActorKind} that the tool generates */`
    ),
    `public sealed interface AppActor extends Actor {`
  ]
  for (const kind of kinds) {
    const name = recordNameOf(kind)
    lines.push(``)
    if (kind === NOBODY) {
      lines.push(
        pick(
          l,
          `  /** だれでもない人（サインインしていない人） */`,
          `  /** Nobody (a person who has not signed in) */`
        ),
        `  record ${name}() implements AppActor {`
      )
    } else {
      lines.push(
        pick(
          l,
          `  /** 種別 {@code ${kind}} のアクター（{@code id} は、名義） */`,
          `  /** An actor of the kind {@code ${kind}} ({@code id} is the identity) */`
        ),
        `  record ${name}(String id) implements AppActor {`,
        `    public ${name} {`,
        `      Objects.requireNonNull(id, "id");`,
        `    }`,
        ``
      )
    }
    lines.push(
      `    @Override`,
      `    public ActorKind kind() {`,
      `      return ActorKind.${kind};`,
      `    }`,
      `  }`
    )
  }
  lines.push(`}`)
  return text(lines)
}

/** shared の InvalidEntryValues.java（400） */
function invalidEntryValuesText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.shared;`,
    ``,
    `/**`,
    pick(
      l,
      ` * 入口が、来た値の形を断った（Usecase API は 400）。入口のメソッド（振る舞いの {@code endpoints} の欄）が投げる。`,
      ` * The entry point refused the shape of the values that came in (the Usecase API answers 400). The entry method (the`
    ),
    ...(l === "ja" ? [] : [` * {@code endpoints} field of the behavior) throws it.`]),
    ` *`,
    ` * <pre>{@code`,
    ` * String bookId = raw.bookId().orElseThrow(() -> new InvalidEntryValues("bookId"));`,
    ` * }</pre>`,
    ` */`,
    `public final class InvalidEntryValues extends RuntimeException {`,
    ``,
    pick(l, `  /** どの項目か */`, `  /** Which field */`),
    `  private final String what;`,
    ``,
    pick(
      l,
      `  /** @param what どの項目か（値は入れない） */`,
      `  /** @param what which field (do not put the value in it) */`
    ),
    `  public InvalidEntryValues(String what) {`,
    `    super("invalid entry values: " + what);`,
    `    this.what = what;`,
    `  }`,
    ``,
    `  public String what() {`,
    `    return what;`,
    `  }`,
    `}`
  ])
}

/** shared の EntryRefused.java（種別の断り） */
function entryRefusedText(o: InitJavaOptions): string {
  const { language: l, basePackage: P } = o
  const example = hasNobody(o)
    ? pick(
        l,
        ` * if (actor instanceof AppActor.Nobody) throw EntryRefused.of(actor, "バックエンドは貸し出しを記録する");`,
        ` * if (actor instanceof AppActor.Nobody) throw EntryRefused.of(actor, "backendRecordsLoan");`
      )
    : pick(
        l,
        ` * if (actor.kind() != ActorKind.member) throw EntryRefused.of(actor, "バックエンドは貸し出しを記録する");`,
        ` * if (actor.kind() != ActorKind.member) throw EntryRefused.of(actor, "backendRecordsLoan");`
      )
  return text([
    `package ${P}.implementation.shared;`,
    ``,
    `import io.github.robustive.Actor;`,
    ``,
    `/**`,
    pick(
      l,
      ` * シーンの本体が、アクターの種別で断った（Usecase API は、{@link #refusal} の番号）。`,
      ` * The scene body refused the actor by its kind (the Usecase API answers with the status of {@link #refusal}).`
    ),
    ` *`,
    ` * <pre>{@code`,
    example,
    ` * }</pre>`,
    ` */`,
    `public final class EntryRefused extends RuntimeException {`,
    ``,
    `  private final String scene;`,
    `  private final ActorRefusal refusal;`,
    ``,
    `  public EntryRefused(String scene, ActorRefusal refusal) {`,
    `    super("refused at " + scene + " (status " + refusal.status + ")");`,
    `    this.scene = scene;`,
    `    this.refusal = refusal;`,
    `  }`,
    ``,
    pick(
      l,
      `  /** アクターの種別から、断りの答えを決める（サインインしていない人は 401、ほかは 403） */`,
      `  /** Decides the refusal from the actor's kind (401 for someone not signed in, 403 for the others) */`
    ),
    `  public static EntryRefused of(Actor actor, String scene) {`,
    `    return new EntryRefused(scene, ActorRefusal.of(actor));`,
    `  }`,
    ``,
    `  public String scene() {`,
    `    return scene;`,
    `  }`,
    ``,
    `  public ActorRefusal refusal() {`,
    `    return refusal;`,
    `  }`,
    `}`
  ])
}

/** shared の ActorRefusal.java（401／403） */
function actorRefusalText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.shared;`,
    ``,
    `import ${P}.domain.actors.ActorKind;`,
    `import io.github.robustive.Actor;`,
    ``,
    `/**`,
    pick(
      l,
      ` * アクターの種別で断ったときの応答（サインインしていない人は 401。サインインすれば解ける。ほかの種別は 403）。宣言で実行の仕組みが断るときと、`,
      ` * The response when an actor is refused by its kind (401 for someone not signed in, which signing in can solve; 403 for the other kinds).`
    ),
    pick(
      l,
      ` * シーンの本体が断るときで、同じ答え`,
      ` * The same answer whether the runtime refuses by the declaration or the scene body refuses`
    ),
    ` */`,
    `public enum ActorRefusal {`,
    `  unauthorized(401),`,
    `  forbidden(403);`,
    ``,
    pick(l, `  /** 応答の状態の番号 */`, `  /** The response status code */`),
    `  public final int status;`,
    ``,
    `  ActorRefusal(int status) {`,
    `    this.status = status;`,
    `  }`,
    ``,
    `  /**`,
    pick(
      l,
      `   * サインインしていない人（種別の {@link ActorKind#unauthenticated()} が true。設定の {@code subjects.actors} で`,
      `   * 401 for someone not signed in (the kind's {@link ActorKind#unauthenticated()} is true: a kind with {@code signsInAs}`
    ),
    pick(
      l,
      `   * {@code signsInAs} を持つ種別）なら 401、ほかは 403`,
      `   * in {@code subjects.actors} of the config), 403 for the others`
    ),
    `   */`,
    `  public static ActorRefusal of(Actor actor) {`,
    `    return actor.kind() instanceof ActorKind kind && kind.unauthenticated()`,
    `        ? unauthorized`,
    `        : forbidden;`,
    `  }`,
    `}`
  ])
}

/** backend の UsecaseApi.java（Spring を読まない。java-usecase-api.md の 4 節） */
function usecaseApiText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.backend;`,
    ``,
    `import ${P}.domain.usecases.R;`,
    `import ${P}.domain.usecases.ResponseDirective;`,
    `import ${P}.implementation.shared.ActorRefusal;`,
    `import ${P}.implementation.shared.EntryRefused;`,
    `import ${P}.implementation.shared.InvalidEntryValues;`,
    `import io.github.robustive.Actor;`,
    `import io.github.robustive.Context;`,
    `import io.github.robustive.DelegateMap;`,
    `import io.github.robustive.FailureReason;`,
    `import io.github.robustive.InteractResult;`,
    `import io.github.robustive.RawValues;`,
    `import io.github.robustive.ScenarioDelegate;`,
    `import io.github.robustive.ScenarioDelegateWrapper;`,
    `import io.github.robustive.Scenes;`,
    `import io.github.robustive.Usecase;`,
    `import java.util.LinkedHashMap;`,
    `import java.util.List;`,
    `import java.util.Map;`,
    `import java.util.Objects;`,
    `import java.util.Optional;`,
    `import java.util.Set;`,
    `import java.util.function.Consumer;`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * フロントから届いた要求を流す（届け方とアクターの決め方は、プロダクトが決める。ここは、決まったアクターで流すだけ。Spring を読まない）。`,
          ` * 受けるのは、振る舞いの {@code endpoints} の欄に書いた入口のシーンだけ。名前が定義に無いか、入口でなければ 404（だれが送っても）。`,
          ` * コースが goals でも 404。来た値からは、印の鍵と {@code __proto__} などを捨てる。値が物でないか、入口が値の形を断れば 400。`,
          ` * サインインしていない人の断りは 401（行き先のゴールがあれば、本文はそのゴール）。ほかの種別の断りは 403`
        ]
      : [
          ` * Runs a request from the frontend (the product decides how requests arrive and how the actor is resolved; this only`,
          ` * runs with the actor it is given, and does not read Spring). It accepts only the entry scenes written in the`,
          ` * {@code endpoints} field of the behavior. A name that is not in the definitions, or a scene that is not an entry,`,
          ` * is 404 (whoever sends it). The goals course is 404 too. The marker keys and {@code __proto__} and the like are`,
          ` * dropped from the incoming values. Values that are not an object, or that the entry refuses, are 400. Refusing`,
          ` * someone not signed in is 401 (with the goal as the body when there is one to go to). Refusing another kind is 403`
        ]),
    ` */`,
    `public final class UsecaseApi {`,
    ``,
    `  /**`,
    pick(
      l,
      `   * フロントからバックエンドへ渡す要求（入口のシーンと、その値）`,
      `   * A request from the frontend to the backend (the entry scene, and its values)`
    ),
    `   *`,
    pick(
      l,
      `   * @param values 来た値（JSON の道具が読んだまま。物なら {@link Map}）`,
      `   * @param values the incoming values (as the JSON library read them; a {@link Map} for an object)`
    ),
    pick(
      l,
      `   * @param id シナリオの id（フロントとバックエンドの記録を結ぶ）。無ければ {@code null}`,
      `   * @param id the scenario id (ties the frontend and backend records together); {@code null} if none`
    ),
    `   */`,
    `  public record Request(`,
    `      String domain, String usecase, String course, String scene, Object values, String id) {}`,
    ``,
    pick(
      l,
      `  /** バックエンドの応答（本文は、ゴールのコンテキストか、誤りの形 {@code {error}}） */`,
      `  /** The backend response (the body is the goal context, or the error shape {@code {error}}) */`
    ),
    `  public record Response(int status, Map<String, Object> body) {}`,
    ``,
    `  /**`,
    pick(
      l,
      `   * 1 回の実行の記録（通ったシーンの名前。値は入れない）`,
      `   * The record of one run (the names of the scenes it went through; no values)`
    ),
    `   *`,
    pick(
      l,
      `   * @param result {@code success} か {@code failure}`,
      `   * @param result {@code success} or {@code failure}`
    ),
    pick(
      l,
      `   * @param error 失敗の誤りの名前（{@code SceneNotFound}、{@code InvalidEntryValues} など）。成功なら {@code null}`,
      `   * @param error the name of the failure's error ({@code SceneNotFound}, {@code InvalidEntryValues}, ...); {@code null} on success`
    ),
    `   */`,
    `  public record CompletionRecord(String usecase, String result, List<String> scenes, String error) {}`,
    ``,
    `  private static final System.Logger LOG = System.getLogger(UsecaseApi.class.getName());`,
    ``,
    `  /**`,
    ...(l === "ja"
      ? [
          `   * 外から来た値から捨てる鍵。{@code scene}、{@code course}、{@code directive} は、コンテキストの印。{@code meta} は、要求の控え（id）の置き場。`,
          `   * {@code __proto__}、{@code constructor}、{@code prototype} は、TypeScript の側で、プロトタイプを変えうる`
        ]
      : [
          `   * The keys dropped from the incoming values. {@code scene}, {@code course} and {@code directive} are context markers.`,
          `   * {@code meta} holds the request's notes (the id). {@code __proto__}, {@code constructor} and {@code prototype} can`,
          `   * change the prototype on the TypeScript side`
        ]),
    `   */`,
    `  private static final Set<String> DROPPED_KEYS =`,
    `      Set.of("meta", "scene", "course", "directive", "__proto__", "constructor", "prototype");`,
    ``,
    pick(
      l,
      `  /** 外から始められるコース（goals から始めると、どのシーンも動かさずに、渡した値が結果になる） */`,
      `  /** The courses that can be started from outside (starting from goals would make the given values the result without running any scene) */`
    ),
    `  private static final Set<String> ENTRY_COURSES = Set.of("basics", "alternatives");`,
    ``,
    `  private static final Response NOT_FOUND = error(404, "notFound");`,
    `  private static final Response INVALID = error(400, "invalid");`,
    `  private static final Response INTERNAL = error(500, "internal");`,
    ``,
    `  private final DelegateMap delegates;`,
    `  private final Consumer<CompletionRecord> record;`,
    ``,
    `  /**`,
    pick(
      l,
      `   * @param delegates 振る舞いの表（{@code BehaviorDelegates.of(deps)}）`,
      `   * @param delegates the behavior table ({@code BehaviorDelegates.of(deps)})`
    ),
    pick(
      l,
      `   * @param record 終わるたびに、記録を渡す先`,
      `   * @param record where the record goes after every run`
    ),
    `   */`,
    `  public UsecaseApi(DelegateMap delegates, Consumer<CompletionRecord> record) {`,
    `    this.delegates = Objects.requireNonNull(delegates, "delegates");`,
    `    this.record = Objects.requireNonNull(record, "record");`,
    `  }`,
    ``,
    pick(
      l,
      `  /** 要求を、決まったアクターで流して、応答にする */`,
      `  /** Runs the request with the given actor, and turns the result into a response */`
    ),
    `  public Response handle(Request request, Actor actor) {`,
    `    Objects.requireNonNull(request, "request");`,
    `    Objects.requireNonNull(actor, "actor");`,
    `    String domain = request.domain();`,
    `    String name = request.usecase();`,
    `    String course = request.course();`,
    `    String scene = request.scene();`,
    pick(
      l,
      `    // 外から始められるのは basics と alternatives だけ（ほかは、だれが送っても 404）`,
      `    // Only basics and alternatives can be started from outside (anything else is 404, whoever sends it)`
    ),
    `    if (domain == null`,
    `        || name == null`,
    `        || course == null`,
    `        || scene == null`,
    `        || !ENTRY_COURSES.contains(course)`,
    `        || !R.FACTORIES.usecasesOf(domain).contains(name)) {`,
    `      return NOT_FOUND;`,
    `    }`,
    pick(
      l,
      `    // 値が物でない（null、配列、文字など）なら 400（名前の 404 が先）`,
      `    // Values that are not an object (null, an array, a string, ...) are 400 (the 404 for names comes first)`
    ),
    `    Optional<RawValues> values = withoutDroppedKeys(request.values());`,
    `    if (values.isEmpty()) {`,
    `      return INVALID;`,
    `    }`,
    `    Usecase<?, ResponseDirective> usecase =`,
    `        R.FACTORIES.usecaseFrom(domain, name, course, scene, values.get()).orElseThrow();`,
    `    if (request.id() != null) {`,
    `      usecase = usecase.withId(request.id());`,
    `    }`,
    `    try {`,
    `      return respond(run(usecase, actor), actor);`,
    `    } catch (RuntimeException e) {`,
    pick(
      l,
      `      // 記録の渡し先が投げた、本文にできない値があった、など`,
      `      // The record consumer threw, a value could not be turned into a body, and the like`
    ),
    `      return internal(domain + "." + name, e);`,
    `    }`,
    `  }`,
    ``,
    `  private <S extends Scenes> InteractResult<S, ResponseDirective> run(`,
    `      Usecase<S, ResponseDirective> usecase, Actor actor) {`,
    `    return usecase.set(new Recorded<>(delegates.get(usecase), record)).interactedBy(actor);`,
    `  }`,
    ``,
    `  private static Response respond(InteractResult<?, ResponseDirective> result, Actor actor) {`,
    `    String where = result.domain() + "." + result.usecase();`,
    `    return switch (result) {`,
    `      case InteractResult.Success<?, ResponseDirective> success -> {`,
    `        Context<?, ResponseDirective> goal = success.lastSceneContext();`,
    `        Map<String, Object> body = GoalBody.of(goal);`,
    `        if (success.unauthorized()) {`,
    `          yield new Response(401, body);`,
    `        }`,
    `        if (goal.directive() instanceof ResponseDirective.responseWith(long statusCode)) {`,
    pick(
      l,
      `          // 応答の番号は、200 から 599 だけ。ほかは、振る舞いの誤りなので 500`,
      `          // Only 200 to 599 are response statuses; anything else is a mistake in the behavior, so 500`
    ),
    `          yield statusCode >= 200 && statusCode <= 599`,
    `              ? new Response((int) statusCode, body)`,
    `              : internal(where, null);`,
    `        }`,
    `        yield new Response(200, body);`,
    `      }`,
    `      case InteractResult.Failure<?, ResponseDirective> failure ->`,
    `          switch (failure.reason()) {`,
    `            case FailureReason.NoSuchScene noSuchScene -> NOT_FOUND;`,
    pick(
      l,
      `            // 種別の断り（宣言で実行の仕組みが断った）: サインインしていない人は 401、ほかは 403`,
      `            // Refused by kind (the runtime refused by the declaration): 401 for someone not signed in, 403 for the others`
    ),
    `            case FailureReason.NotAuthorized notAuthorized -> refused(ActorRefusal.of(actor));`,
    `            case FailureReason.BehaviorThrew(InvalidEntryValues invalid) -> INVALID;`,
    pick(
      l,
      `            // シーンの本体が、種別で断った`,
      `            // The scene body refused by kind`
    ),
    `            case FailureReason.BehaviorThrew(EntryRefused refusedAt) ->`,
    `                refused(refusedAt.refusal());`,
    `            case FailureReason.BehaviorThrew threw -> internal(where, threw.error());`,
    `            case FailureReason.NotRunHere notRunHere -> internal(where, notRunHere.error());`,
    `            case FailureReason.NotImplementedYet notYet -> internal(where, notYet.error());`,
    `            case FailureReason.StepLimitExceeded exceeded -> internal(where, null);`,
    `          };`,
    `    };`,
    `  }`,
    ``,
    pick(
      l,
      `  /** 来た値（物）の、捨てる鍵を除いた写し。物でない（null、配列、文字など）か、JSON の値でないものを含めば、空 */`,
      `  /** A copy of the incoming values (an object) without the dropped keys. Empty if they are not an object (null, an array, a string, ...) or hold something that is not a JSON value */`
    ),
    `  private static Optional<RawValues> withoutDroppedKeys(Object values) {`,
    `    if (!(values instanceof Map<?, ?> map)) {`,
    `      return Optional.empty();`,
    `    }`,
    `    Map<Object, Object> kept = new LinkedHashMap<>();`,
    `    map.forEach(`,
    `        (key, value) -> {`,
    `          if (!DROPPED_KEYS.contains(key)) {`,
    `            kept.put(key, value);`,
    `          }`,
    `        });`,
    `    try {`,
    `      return Optional.of(RawValues.of(kept));`,
    `    } catch (IllegalArgumentException e) {`,
    `      return Optional.empty();`,
    `    }`,
    `  }`,
    ``,
    `  private static Response refused(ActorRefusal refusal) {`,
    `    return error(refusal.status, refusal.name());`,
    `  }`,
    ``,
    pick(
      l,
      `  /** 500。誤りの文は、出さない（値が入りうる）。種類の名前だけ */`,
      `  /** 500. The error message is not logged (it may hold values); only the name of its class */`
    ),
    `  private static Response internal(String where, Throwable error) {`,
    `    LOG.log(`,
    `        System.Logger.Level.WARNING,`,
    `        "[USECASE] {0} internal error={1}",`,
    `        where,`,
    `        error == null ? "-" : error.getClass().getSimpleName());`,
    `    return INTERNAL;`,
    `  }`,
    ``,
    `  private static Response error(int status, String code) {`,
    `    return new Response(status, Map.of("error", code));`,
    `  }`,
    ``,
    pick(l, `  /** 失敗の誤りの名前 */`, `  /** The name of the failure's error */`),
    `  private static String errorNameOf(FailureReason reason) {`,
    `    return switch (reason) {`,
    `      case FailureReason.NoSuchScene noSuchScene -> noSuchScene.error().getClass().getSimpleName();`,
    `      case FailureReason.NotAuthorized notAuthorized -> "NotAuthorized";`,
    `      case FailureReason.BehaviorThrew threw -> threw.error().getClass().getSimpleName();`,
    `      case FailureReason.NotRunHere notRunHere -> notRunHere.error().getClass().getSimpleName();`,
    `      case FailureReason.NotImplementedYet notYet -> notYet.error().getClass().getSimpleName();`,
    `      case FailureReason.StepLimitExceeded exceeded -> "StepLimitExceeded";`,
    `    };`,
    `  }`,
    ``,
    pick(
      l,
      `  /** 終わったときに、記録を渡す（実行の仕組みの {@code ScenarioDelegateWrapper}） */`,
      `  /** Hands over the record when a run completes (the runtime's {@code ScenarioDelegateWrapper}) */`
    ),
    `  private static final class Recorded<S extends Scenes, D> extends ScenarioDelegateWrapper<S, D> {`,
    `    private final Consumer<CompletionRecord> record;`,
    ``,
    `    Recorded(ScenarioDelegate<S, D> inner, Consumer<CompletionRecord> record) {`,
    `      super(inner);`,
    `      this.record = record;`,
    `    }`,
    ``,
    `    @Override`,
    `    public void complete(InteractResult<S, D> result) {`,
    `      super.complete(result);`,
    `      record.accept(`,
    `          new CompletionRecord(`,
    `              result.domain() + "." + result.usecase(),`,
    `              result instanceof InteractResult.Success<S, D> ? "success" : "failure",`,
    `              result.performedScenario().stream().map(Context::sceneName).toList(),`,
    `              result instanceof InteractResult.Failure<S, D> failure`,
    `                  ? errorNameOf(failure.reason())`,
    `                  : null));`,
    `    }`,
    `  }`,
    `}`
  ])
}

/** backend の GoalBody.java（Spring を読まない。java-usecase-api.md の 5 節） */
function goalBodyText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.backend;`,
    ``,
    `import io.github.robustive.Context;`,
    `import io.github.robustive.Discriminator;`,
    `import io.github.robustive.Omittable;`,
    `import java.lang.reflect.InvocationTargetException;`,
    `import java.lang.reflect.RecordComponent;`,
    `import java.util.ArrayList;`,
    `import java.util.LinkedHashMap;`,
    `import java.util.List;`,
    `import java.util.Map;`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * ゴールのコンテキストを、応答の本文の物にする（JDK だけ。JSON の文にするのは、呼ぶ側の道具）。フロントが、robustive-ts のコンテキストとして`,
          ` * 読む形:`,
          ` *`,
          ` * <ul>`,
          ` *   <li>シーンの値を、平らに並べ（record の部品の順）、そのあとに {@code scene}、{@code course}。指示（{@code directive}）は出さない`,
          ` *   <li>id の record（{@code <basePackage>.domain.models} の、部品が {@code value} 1 つの record）は、中身の値そのもの`,
          ` *   <li>{@code enum} は、定数の名前。{@link List} は配列。ほかの record は、物（部品の順）`,
          ` *   <li>{@link Omittable} の部品は、値が {@code null} なら、項目ごと書かない`,
          ` *   <li>{@link Discriminator} の付いた sealed interface の枝の record は、判別の項目（値は、枝の名前）を先頭に置く（{@code case} なら最後）`,
          ` * </ul>`
        ]
      : [
          ` * Turns the goal context into the response body object (JDK only; the caller's library writes the JSON). The shape the`,
          ` * frontend reads as a robustive-ts context:`,
          ` *`,
          ` * <ul>`,
          ` *   <li>The scene's values flat (in record component order), then {@code scene} and {@code course}. The directive is left out`,
          ` *   <li>An id record (a record in {@code <basePackage>.domain.models} with one component {@code value}) becomes its value`,
          ` *   <li>An {@code enum} becomes the constant name. A {@link List} becomes an array. Other records become objects (component order)`,
          ` *   <li>An {@link Omittable} component whose value is {@code null} is left out with its field`,
          ` *   <li>A branch record of a sealed interface marked {@link Discriminator} gets the discriminator field (the branch name) first ({@code case} goes last)`,
          ` * </ul>`
        ]),
    ` */`,
    `final class GoalBody {`,
    ``,
    pick(
      l,
      `  /** 道具が作る、値の型の置き場（id の record を見分ける） */`,
      `  /** Where the tool puts the value types (to tell the id records) */`
    ),
    `  private static final String MODELS_PACKAGE = "${P}.domain.models";`,
    ``,
    pick(
      l,
      `  /** robustive-ts の {@code SwiftEnum} の判別の項目（値のあとに足す） */`,
      `  /** The discriminator field of robustive-ts's {@code SwiftEnum} (added after the values) */`
    ),
    `  private static final String SWIFT_ENUM_DISCRIMINATOR = "case";`,
    ``,
    `  private GoalBody() {}`,
    ``,
    pick(
      l,
      `  /** 本文の物（シーンの値と、{@code scene}、{@code course}） */`,
      `  /** The body object (the scene's values, {@code scene} and {@code course}) */`
    ),
    `  static Map<String, Object> of(Context<?, ?> context) {`,
    `    Map<String, Object> body = fields(context.scene());`,
    `    body.put("scene", context.sceneName());`,
    `    body.put("course", context.course().name());`,
    `    return body;`,
    `  }`,
    ``,
    `  private static Map<String, Object> fields(Object record) {`,
    `    Class<?> type = record.getClass();`,
    `    if (!type.isRecord()) {`,
    `      throw new IllegalArgumentException(${pick(l, `"record ではない: "`, `"not a record: "`)} + type.getName());`,
    `    }`,
    `    Map<String, Object> node = new LinkedHashMap<>();`,
    `    for (RecordComponent component : type.getRecordComponents()) {`,
    `      Object value = read(component, record);`,
    `      if (value == null && component.isAnnotationPresent(Omittable.class)) {`,
    `        continue;`,
    `      }`,
    `      node.put(component.getName(), value(value));`,
    `    }`,
    `    return node;`,
    `  }`,
    ``,
    `  private static Object value(Object value) {`,
    `    return switch (value) {`,
    `      case null -> null;`,
    `      case String text -> text;`,
    `      case Number number -> number;`,
    `      case Boolean bool -> bool;`,
    `      case Enum<?> constant -> constant.name();`,
    `      case List<?> list -> {`,
    `        List<Object> items = new ArrayList<>(list.size());`,
    `        list.forEach(item -> items.add(value(item)));`,
    `        yield items;`,
    `      }`,
    `      case Record record when isWrapper(record.getClass()) ->`,
    `          value(read(record.getClass().getRecordComponents()[0], record));`,
    `      case Record record -> {`,
    `        Discriminator discriminator = discriminatorOf(record.getClass());`,
    `        if (discriminator != null) {`,
    `          yield branch(record, discriminator.value());`,
    `        }`,
    `        Class<?> enclosing = record.getClass().getEnclosingClass();`,
    `        if (enclosing != null && enclosing.isInterface() && enclosing.isSealed()) {`,
    `          throw new IllegalArgumentException(`,
    pick(
      l,
      `              "判別の項目の名前が分からない（sealed interface に @Discriminator が無い）: " + record.getClass().getName());`,
      `              "the discriminator field name is unknown (no @Discriminator on the sealed interface): " + record.getClass().getName());`
    ),
    `        }`,
    `        yield fields(record);`,
    `      }`,
    `      default -> throw new IllegalArgumentException(${pick(l, `"本文にできない型: "`, `"a type that cannot go into the body: "`)} + value.getClass().getName());`,
    `    };`,
    `  }`,
    ``,
    `  private static Discriminator discriminatorOf(Class<?> type) {`,
    `    for (Class<?> parent : type.getInterfaces()) {`,
    `      Discriminator found = parent.getAnnotation(Discriminator.class);`,
    `      if (found != null && parent.isSealed()) {`,
    `        return found;`,
    `      }`,
    `    }`,
    `    return null;`,
    `  }`,
    ``,
    `  private static Map<String, Object> branch(Record record, String discriminator) {`,
    `    String tag = record.getClass().getSimpleName();`,
    `    Map<String, Object> body = fields(record);`,
    `    if (SWIFT_ENUM_DISCRIMINATOR.equals(discriminator)) {`,
    `      body.put(discriminator, tag);`,
    `      return body;`,
    `    }`,
    `    Map<String, Object> node = new LinkedHashMap<>();`,
    `    node.put(discriminator, tag);`,
    `    node.putAll(body);`,
    `    return node;`,
    `  }`,
    ``,
    `  private static boolean isWrapper(Class<?> type) {`,
    `    RecordComponent[] components = type.getRecordComponents();`,
    `    return type.getPackageName().equals(MODELS_PACKAGE)`,
    `        && type.getEnclosingClass() == null`,
    `        && components.length == 1`,
    `        && components[0].getName().equals("value");`,
    `  }`,
    ``,
    `  private static Object read(RecordComponent component, Object record) {`,
    `    try {`,
    `      return component.getAccessor().invoke(record);`,
    `    } catch (IllegalAccessException | InvocationTargetException e) {`,
    `      throw new IllegalStateException(${pick(l, `"record の部品を読めない: "`, `"cannot read the record component: "`)} + component, e);`,
    `    }`,
    `  }`,
    `}`
  ])
}

/** backend の BackendDependencies.java（java-usecase-api.md の 6 節） */
function backendDependenciesText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.backend;`,
    ``,
    `import ${P}.implementation.behaviors.BehaviorDelegates;`,
    `import org.springframework.context.annotation.Bean;`,
    `import org.springframework.context.annotation.Configuration;`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * 振る舞いに渡す依存（ドメインごと、ユースケースごと）。ユースケースを足したら、ここに足す（足りなければ、コンパイルで止まる。依存の`,
          ` * 無いユースケースも書く）。口の実装（DB を読む・書くコード）は {@code dependencies} に置き、ここで組み立てて渡す`
        ]
      : [
          ` * The dependencies handed to the behaviors (per domain, per use case). When you add a use case, add it here (the`,
          ` * compiler stops if one is missing; write use cases without dependencies too). Put the port implementations (the code`,
          ` * that reads and writes the DB) in {@code dependencies}, and wire them here`
        ]),
    ` */`,
    `@Configuration`,
    `public class BackendDependencies {`,
    ``,
    `  @Bean`,
    `  BehaviorDelegates.Deps behaviorDeps() {`,
    `    return new BehaviorDelegates.Deps();`,
    `  }`,
    `}`
  ])
}

/** backend の UsecaseApiController.java（java-usecase-api.md の 7 節） */
function controllerText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.backend;`,
    ``,
    `import jakarta.servlet.http.HttpServletRequest;`,
    `import java.util.Map;`,
    `import org.springframework.http.ResponseEntity;`,
    `import org.springframework.http.converter.HttpMessageNotReadableException;`,
    `import org.springframework.web.bind.annotation.ExceptionHandler;`,
    `import org.springframework.web.bind.annotation.PathVariable;`,
    `import org.springframework.web.bind.annotation.PostMapping;`,
    `import org.springframework.web.bind.annotation.RequestBody;`,
    `import org.springframework.web.bind.annotation.RestController;`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * Usecase API の HTTP の口（{@code POST /api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}}）。本文は、値の物`,
          ` * （任意で {@code meta: { id }}）。アクターは {@link ActorResolver} で決め、{@link UsecaseApi} に渡すだけ`
        ]
      : [
          ` * The HTTP entry of the Usecase API ({@code POST /api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}}).`,
          ` * The body is the values object (optionally with {@code meta: { id }}). It resolves the actor with {@link ActorResolver}`,
          ` * and hands everything to {@link UsecaseApi}`
        ]),
    ` */`,
    `@RestController`,
    `public class UsecaseApiController {`,
    ``,
    `  private final UsecaseApi api;`,
    `  private final ActorResolver actors;`,
    ``,
    `  public UsecaseApiController(UsecaseApi api, ActorResolver actors) {`,
    `    this.api = api;`,
    `    this.actors = actors;`,
    `  }`,
    ``,
    `  @PostMapping("/api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}")`,
    `  public ResponseEntity<Map<String, Object>> handle(`,
    `      @PathVariable String domain,`,
    `      @PathVariable String usecase,`,
    `      @PathVariable String course,`,
    `      @PathVariable String scene,`,
    `      @RequestBody(required = false) Object body,`,
    `      HttpServletRequest request) {`,
    `    UsecaseApi.Response response =`,
    `        api.handle(`,
    `            new UsecaseApi.Request(domain, usecase, course, scene, body, idOf(body)),`,
    `            actors.resolve(request));`,
    `    return ResponseEntity.status(response.status()).body(response.body());`,
    `  }`,
    ``,
    pick(
      l,
      `  /** 読めない本文（JSON でない）は 400 */`,
      `  /** An unreadable body (not JSON) is 400 */`
    ),
    `  @ExceptionHandler(HttpMessageNotReadableException.class)`,
    `  public ResponseEntity<Map<String, Object>> unreadable() {`,
    `    return ResponseEntity.status(400).body(Map.of("error", "invalid"));`,
    `  }`,
    ``,
    pick(
      l,
      `  /** 本文の {@code meta.id}（文字のときだけ） */`,
      `  /** The body's {@code meta.id} (only when it is a string) */`
    ),
    `  private static String idOf(Object body) {`,
    `    return body instanceof Map<?, ?> values`,
    `            && values.get("meta") instanceof Map<?, ?> meta`,
    `            && meta.get("id") instanceof String id`,
    `        ? id`,
    `        : null;`,
    `  }`,
    `}`
  ])
}

/** backend の ActorResolver.java（プロダクトが書く口） */
function actorResolverText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.backend;`,
    ``,
    `import io.github.robustive.Actor;`,
    `import jakarta.servlet.http.HttpServletRequest;`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * 要求から、アクターを決める（プロダクトが書く。セッション、トークンなど）。決められなければ、だれでもない人を返す（断るのは、実行の仕組みと`,
          ` * 振る舞い）。この interface の部品（{@code @Component} など）を足せば、{@link Application} の仮の中身と置き換わる`
        ]
      : [
          ` * Resolves the actor from a request (the product writes it: a session, a token, ...). When it cannot, it returns nobody`,
          ` * (refusing is the job of the runtime and the behaviors). Adding a bean of this interface ({@code @Component} and the`,
          ` * like) replaces the placeholder in {@link Application}`
        ]),
    ` */`,
    `@FunctionalInterface`,
    `public interface ActorResolver {`,
    `  Actor resolve(HttpServletRequest request);`,
    `}`
  ])
}

/** backend の Application.java（java-usecase-api.md の 7 節） */
function applicationText(o: InitJavaOptions): string {
  const { language: l, basePackage: P } = o
  const nobody = hasNobody(o)
  return text([
    `package ${P}.implementation.backend;`,
    ``,
    ...(nobody ? [`import ${P}.domain.actors.AppActor;`] : []),
    `import ${P}.domain.usecases.R;`,
    `import ${P}.implementation.behaviors.BehaviorDelegates;`,
    `import io.github.robustive.DelegateMap;`,
    `import org.springframework.boot.SpringApplication;`,
    ...(nobody
      ? [`import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;`]
      : []),
    `import org.springframework.boot.autoconfigure.SpringBootApplication;`,
    `import org.springframework.context.annotation.Bean;`,
    ``,
    pick(
      l,
      `/** 起動のクラス。振る舞いの表と、Usecase API を組み立てる */`,
      `/** The application class. Wires the behavior table and the Usecase API */`
    ),
    `@SpringBootApplication`,
    `public class Application {`,
    ``,
    `  private static final System.Logger LOG = System.getLogger("${P}.usecase");`,
    ``,
    `  public static void main(String[] args) {`,
    `    SpringApplication.run(Application.class, args);`,
    `  }`,
    ``,
    `  @Bean`,
    `  UsecaseApi usecaseApi(BehaviorDelegates.Deps deps) {`,
    `    DelegateMap delegates = BehaviorDelegates.of(deps);`,
    pick(
      l,
      `    // 入れ忘れの確かめ（起動のとき）`,
      `    // Check for a missing behavior (at startup)`
    ),
    `    delegates.requireAll(R.FACTORIES);`,
    `    return new UsecaseApi(`,
    `        delegates,`,
    `        record ->`,
    `            LOG.log(`,
    `                System.Logger.Level.INFO,`,
    `                "[USECASE] {0} {1} scenes={2}{3}",`,
    `                record.usecase(),`,
    `                record.result(),`,
    `                record.scenes(),`,
    `                record.error() == null ? "" : " error=" + record.error()));`,
    `  }`,
    ...(nobody
      ? [
          ``,
          `  /**`,
          ...(l === "ja"
            ? [
                `   * 仮のアクターの決め方（いつも、だれでもない人）。ほかに {@link ActorResolver} の部品が無いときだけ使う。プロダクトが、セッションや`,
                `   * トークンを読む {@link ActorResolver} を部品として足せば、置き換わる`
              ]
            : [
                `   * The placeholder actor resolver (always nobody), used only when there is no other {@link ActorResolver} bean. Adding`,
                `   * an {@link ActorResolver} bean that reads the session or a token replaces it`
              ]),
          `   */`,
          `  @Bean`,
          `  @ConditionalOnMissingBean(ActorResolver.class)`,
          `  ActorResolver nobodyActorResolver() {`,
          `    return request -> new AppActor.Nobody();`,
          `  }`
        ]
      : []),
    `}`
  ])
}

/** application.properties */
function propertiesText({ language: l, root }: InitJavaOptions): string {
  return text([
    `spring.application.name=${rootNameOf(root)}`,
    pick(
      l,
      `# 要求ごとに、仮想スレッドで流す（振る舞いは、止めて待つ形で書く）`,
      `# Run each request on a virtual thread (write the behaviors in the blocking style)`
    ),
    `spring.threads.virtual.enabled=true`
  ])
}

/** test の UsecaseApiTest.java（定義に無い名前は 404 の 1 つ） */
function usecaseApiTestText({ language: l, basePackage: P }: InitJavaOptions): string {
  return text([
    `package ${P}.implementation.backend;`,
    ``,
    `import static org.assertj.core.api.Assertions.assertThat;`,
    ``,
    `import ${P}.implementation.behaviors.BehaviorDelegates;`,
    `import io.github.robustive.Actor;`,
    `import java.util.ArrayList;`,
    `import java.util.List;`,
    `import java.util.Map;`,
    `import org.junit.jupiter.api.Test;`,
    ``,
    pick(
      l,
      `/** Usecase API を、Spring を起こさずに、直に呼ぶ（依存は、BackendDependencies の組み立てをそのまま使う） */`,
      `/** Calls the Usecase API directly, without starting Spring (the dependencies come from BackendDependencies as wired) */`
    ),
    `class UsecaseApiTest {`,
    ``,
    pick(
      l,
      `  /** 試験のためだけのアクターの種別（ここでは、アクターを見る所まで進まない） */`,
      `  /** An actor kind for this test only (this test never gets as far as looking at the actor) */`
    ),
    `  enum TestKind {`,
    `    someone`,
    `  }`,
    ``,
    `  private static final Actor SOMEONE = () -> TestKind.someone;`,
    ``,
    `  private final List<UsecaseApi.CompletionRecord> records = new ArrayList<>();`,
    `  private final UsecaseApi api =`,
    `      new UsecaseApi(BehaviorDelegates.of(new BackendDependencies().behaviorDeps()), records::add);`,
    ``,
    `  @Test`,
    `  void ${pick(l, "定義に無い名前は404", "namesNotInTheDefinitionsAre404")}() {`,
    `    var response =`,
    `        api.handle(`,
    `            new UsecaseApi.Request("noSuchDomain", "noSuchUsecase", "basics", "noSuchScene", Map.of(), null),`,
    `            SOMEONE);`,
    `    assertThat(response.status()).isEqualTo(404);`,
    `    assertThat(response.body()).isEqualTo(Map.of("error", "notFound"));`,
    `    assertThat(records).isEmpty();`,
    `  }`,
    `}`
  ])
}

/**
 * Java の土台のファイル（java-usecase-api.md の 1 節の表の順）。道は、プロダクトの根から見たもの。設定の表に `nobody` が無いとき
 * （か、表でないとき）は、`AppActor.java` を置かず、`Application` に、`ActorResolver` の仮の中身を置かない（3 節）
 */
export function initJavaFiles(o: InitJavaOptions): InitFile[] {
  const root = o.root === "." || o.root === "" ? "" : `${o.root}/`
  const pkg = o.basePackage.split(".").join("/")
  const at = (p: string): string => `${root}${p}`
  const domainMain = at(`${JAVA_PATHS.domainMain}/${pkg}/domain`)
  const main = at(`${JAVA_PATHS.implementationMain}/${pkg}/implementation`)
  const test = at(`${JAVA_PATHS.implementationTest}/${pkg}/implementation`)
  return [
    { path: at(JAVA_PATHS.settings), text: settingsText(o) },
    { path: at(JAVA_PATHS.build), text: buildText(o) },
    { path: at(JAVA_PATHS.domainBuild), text: domainBuildText(o) },
    { path: at(JAVA_PATHS.implementationBuild), text: implementationBuildText(o) },
    { path: at(JAVA_PATHS.gitignore), text: gitignoreText() },
    ...(hasNobody(o)
      ? [{ path: `${domainMain}/actors/AppActor.java`, text: appActorText(o) }]
      : []),
    { path: `${main}/shared/InvalidEntryValues.java`, text: invalidEntryValuesText(o) },
    { path: `${main}/shared/EntryRefused.java`, text: entryRefusedText(o) },
    { path: `${main}/shared/ActorRefusal.java`, text: actorRefusalText(o) },
    { path: `${main}/backend/UsecaseApi.java`, text: usecaseApiText(o) },
    { path: `${main}/backend/GoalBody.java`, text: goalBodyText(o) },
    { path: `${main}/backend/BackendDependencies.java`, text: backendDependenciesText(o) },
    { path: `${main}/backend/UsecaseApiController.java`, text: controllerText(o) },
    { path: `${main}/backend/ActorResolver.java`, text: actorResolverText(o) },
    { path: `${main}/backend/Application.java`, text: applicationText(o) },
    {
      path: at(`${JAVA_PATHS.implementationResources}/application.properties`),
      text: propertiesText(o)
    },
    { path: `${test}/backend/UsecaseApiTest.java`, text: usecaseApiTestText(o) }
  ]
}

/**
 * Gradle の設定のファイルの、Java の根から見た道と、init の置く文（java-usecase-api.md の 10 節。もうあって、この文と違えば、
 * 知らせる。並びは、知らせの文の順）
 */
export const initGradleFiles = (o: InitJavaOptions): InitFile[] => [
  { path: JAVA_PATHS.settings, text: settingsText(o) },
  { path: JAVA_PATHS.build, text: buildText(o) },
  { path: JAVA_PATHS.domainBuild, text: domainBuildText(o) },
  { path: JAVA_PATHS.implementationBuild, text: implementationBuildText(o) }
]

/**
 * ビルドの始め方の知らせ（java-usecase-api.md の 10 節）。where は Java の根（言う文の形）、wrapper は、Java の根に `gradlew`
 * があるか
 */
export const gradleBuildNotice = (where: string, wrapper: boolean): string =>
  wrapper
    ? `build the backend with "./gradlew build" in ${where} (start it with "./gradlew :implementation:bootRun")`
    : `build the backend with "gradle build" in ${where} (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too`

/**
 * Gradle の設定がもうあるときの知らせ（java-usecase-api.md の 10 節）。files は、もうあって、init の置く文と違うファイル
 * （Java の根から見た道。initGradleFiles の順）
 */
export const existingGradleNotice = (
  where: string,
  files: readonly string[],
  scripted: readonly string[] = []
): string =>
  scripted.length > 0
    ? `${where} already has Gradle settings (${files.join(", ")}), so robustive did not write them; add apply(from = "${GRADLE_SCRIPT}") to ${scripted.join(" and ")} (robustive wrote those scripts: the generated sources, robustive-java ${ROBUSTIVE_JAVA_VERSION}, UTF-8), and add the rest yourself: Spring Boot ${SPRING_BOOT_VERSION} with "spring-boot-starter-webmvc" in implementation (which depends on domain), Java ${JAVA_VERSION}`
    : `${where} already has Gradle settings (${files.join(", ")}), so robustive did not write them; add what the placed code needs: the source folder "src/generated/java" in domain and implementation, "${ROBUSTIVE_JAVA_ARTIFACT}:${ROBUSTIVE_JAVA_VERSION}" (api, in domain), Spring Boot ${SPRING_BOOT_VERSION} with "spring-boot-starter-webmvc" in implementation (which depends on domain), Java ${JAVA_VERSION}, UTF-8 sources (see "Java Usecase API" in the README)`

/** 道具が持つ Gradle の台本のファイルの名前（java-usecase-api.md の 10 節。モジュールの build.gradle.kts の隣に置く） */
export const GRADLE_SCRIPT = "robustive.gradle.kts"

/** 台本を置くモジュール（Java の根から見たフォルダ。並びは、知らせの文の順） */
export const GRADLE_SCRIPT_MODULES = ["domain", "implementation"] as const

/**
 * 道具が持つ Gradle の台本（`<モジュール>/robustive.gradle.kts`。java-usecase-api.md の 10 節）。もうある Gradle の
 * プロジェクトが、モジュールの build.gradle.kts から `apply(from = "robustive.gradle.kts")` で読む。中身は、道具が作る
 * ソースのフォルダ、実行の仕組み（robustive-java。`implementation` の構成）、Java のコンパイルの文字コードだけ。型つきの
 * 名前（`sourceSets`、`implementation(…)`）は、apply で読む台本からは見えないので、使わない。どちらのモジュールも同じ文
 */
export function gradleScriptText(language: InitLanguage): string {
  const l = language
  return text([
    pick(
      l,
      `// robustive が作る Gradle の台本（robustive scaffold が作り直す。手で直さない）。このモジュールの build.gradle.kts の終わりに apply(from = "${GRADLE_SCRIPT}") と書いて読む`,
      `// A Gradle script robustive writes (robustive scaffold rewrites it; do not edit it). Read it with apply(from = "${GRADLE_SCRIPT}") at the end of this module's build.gradle.kts`
    ),
    pick(
      l,
      `// Java の版、Spring Boot、モジュールの間の依存は、ここに無い（build.gradle.kts に書く）`,
      `// The Java version, Spring Boot, and the dependencies between modules are not here (write them in build.gradle.kts)`
    ),
    ``,
    pick(
      l,
      `// 道具が作るソース（robustive scaffold。手で直さない）を、本体のソースに足す`,
      `// Add the sources the tool generates (robustive scaffold; do not edit them) to the main sources`
    ),
    `configure<SourceSetContainer> { named("main") { java.srcDir("src/generated/java") } }`,
    ``,
    pick(
      l,
      `// 実行の仕組み（robustive-java）。java-library でないモジュールでも読めるように、implementation で足す`,
      `// The runtime (robustive-java). Added with implementation, so that modules without java-library can read it too`
    ),
    `dependencies { "implementation"("${ROBUSTIVE_JAVA_ARTIFACT}:${ROBUSTIVE_JAVA_VERSION}") }`,
    ``,
    `tasks.withType<JavaCompile>().configureEach { options.encoding = "UTF-8" }`
  ])
}

/**
 * init が置く、道具が持つ Gradle の台本（java-usecase-api.md の 10 節）。modules は、build.gradle.kts がもうあって、init の
 * 置く文と違うモジュール（GRADLE_SCRIPT_MODULES のうち）。道は、プロダクトの根から（initJavaFiles と同じ）
 */
export function initGradleScriptFiles(
  o: Pick<InitJavaOptions, "language" | "root">,
  modules: readonly string[]
): InitFile[] {
  const root = o.root === "." || o.root === "" ? "" : `${o.root}/`
  return modules.map((m) => ({
    path: `${root}${m}/${GRADLE_SCRIPT}`,
    text: gradleScriptText(o.language)
  }))
}

/** Java の根から見た、依存の組み立てのファイルの道（言う文の案内に使う） */
export const backendDependenciesPathOf = (
  o: Pick<InitJavaOptions, "root" | "basePackage">
): string => {
  const root = o.root === "." || o.root === "" ? "" : `${o.root}/`
  return `${root}${JAVA_PATHS.implementationMain}/${o.basePackage.split(".").join("/")}/implementation/backend/BackendDependencies.java`
}
