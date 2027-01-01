import type { TextLanguage } from "../rules.js"

/**
 * Java の生成物（道具が持つ層）と骨組み（手で書く層）の、注釈と、例外の文（SPEC 8.10 節の「言語」。設定の `language`）。
 * 言葉ごとの表で持ち、2 つの言葉で、鍵の組が同じことを、型（JavaWords）で保つ。`check` が数える印
 * （`NotImplementedYet("<ドメイン>.<ユースケース>.…")`）、シーンの名前、型の名前（入口の値の読み手 `入口の値_<シーン>` も）は、
 * ここに置かない（言葉で変えない）
 */
export interface JavaWords {
  /** 生成物の頭の注釈（sources は、定義のファイル） */
  readonly generatedHead: (sources: readonly string[]) => string
  /** 生成物の頭の注釈の、中立の形の中の場所（`<中立の形>（$defs.<名前>）`） */
  readonly contractPlace: (contractFile: string, place: string) => string
  /** 説明の 1 行目から、名前の所を切り出す区切り */
  readonly titleEnd: RegExp
  /** 題と、ユースケースの印（`<題>（<d>.<u>）`） */
  readonly titled: (title: string, label: string) => string

  // シーンの型と FACTORY
  readonly holderDoc: (label: string) => string
  readonly factoryDoc: string
  readonly courseDoc: (course: string) => string

  // 始めてよいかを確かめる関数
  readonly authorizerDoc: (titled: string, className: string) => readonly string[]
  readonly canAuthorizeDoc: readonly string[]

  // 証拠の型の、手書きのクラス
  readonly evidenceHolderDoc: (file: string) => readonly string[]
  readonly evidenceFactoryDoc: (name: string) => string
  readonly evidenceValueDoc: (name: string) => string
  readonly objectsImportNote: string

  // アクターの種別と、ユースケースの一覧
  readonly actorKindDoc: readonly string[]
  readonly unauthenticatedDoc: readonly string[]
  readonly frontendOnlyNote: string
  readonly catalogDoc: string
  readonly catalogEntryDoc: readonly string[]
  readonly catalogItemDoc: readonly string[]
  readonly catalogAllDoc: string
  readonly catalogFindDoc: string

  // 入口の値の読み手
  readonly readerDoc: (course: string, scene: string, typeName: string) => readonly string[]
  readonly readerConstructorDoc: string
  readonly readerString: string
  readonly readerInteger: string
  readonly readerBoolean: string
  readonly readerRaw: string
  readonly readerHas: (field: string) => string
  readonly readerIsNull: (field: string) => string

  // 振る舞いをつなぐクラス
  readonly delegateDoc: (
    titled: string,
    behavior: string,
    endpointsType: string | null
  ) => readonly string[]
  readonly delegateScenesDoc: string
  readonly delegateEndpointsDoc: readonly string[]
  readonly delegateEntryDoc: (course: string, scene: string) => string
  readonly delegateUnauthorizedDoc: string
  readonly delegateUnauthorizedEntryDoc: (course: string, scene: string) => string
  readonly heldDoc: string
  readonly createParamDoc: (behavior: string) => string
  readonly ofDoc: string
  readonly ofProductDoc: (product: string) => string
  readonly notProductActor: string
  readonly nextDoc: string
  readonly goalsDoNotRun: string
  readonly validateEntryDoc: string
  readonly unauthorizedMethodDoc: string
  readonly justDoc: string
  readonly withDirectiveDoc: string
  readonly withStatusDoc: (directive: string) => string

  // R と、振る舞いの表
  readonly rDoc: readonly string[]
  readonly rDomainDoc: (domain: string) => string
  readonly factoriesDoc: string
  readonly behaviorDelegatesDoc: (self: string) => readonly string[]
  readonly depsDoc: string
  readonly domainDepsDoc: (domain: string) => string
  readonly delegateMapDoc: string

  // 骨組み（手で書く振る舞いと、その試験）
  readonly unauthorizedHeading: string
  readonly importActorKind: (pkg: string) => string
  readonly nobodyOnly: string
  readonly unauthorizedGoals: string
  readonly behaviorDoc: (titled: string) => readonly string[]
  readonly portsDoc: string
  readonly entryCheck: string
  readonly testDoc: (titled: string, notImplemented: string) => readonly string[]
  readonly testMethod: string
  readonly noEntry: string
}

export const JAVA_WORDS: Readonly<Record<TextLanguage, JavaWords>> = {
  ja: {
    generatedHead: (sources) =>
      `// 生成物。手で直さない（robustive scaffold で作り直す）。定義: ${sources.join("、")}`,
    contractPlace: (contractFile, place) => `${contractFile}（${place}）`,
    titleEnd: /[（。]/,
    titled: (title, label) => `${title}（${label}）`,

    holderDoc: (label) =>
      `${label} の入れ物（シーンの型と {@code FACTORY}）。{@code R} のドメインの interface が継ぐ`,
    factoryDoc: "/** 名前と、始めてよいかを確かめる関数（定義の static authorizations） */",
    courseDoc: (course) => `/** ${course} のシーン */`,

    authorizerDoc: (titled, className) => [
      `${titled}を、始めてよいかを確かめる関数（定義の {@code static authorizations}）。`,
      `{@code ${className}.FACTORY} が持つ`
    ],
    canAuthorizeDoc: [
      "アクターの種別が、コース {@code course} のシーン {@code sceneName} から始めてよいか。種別が {@code ActorKind} でなければ",
      "（知らない enum、null）、断る。並びに無い種別は、断る"
    ],

    evidenceHolderDoc: (file) => [
      `証拠の型（${file}）の、実装と、作る関数（手で書く所。骨組みから書き始める）。`,
      "",
      "<p>作る関数の引数と中身は、プロダクトが書く。証拠を作れるのは、このファイルの中だけ（証拠の interface は",
      "{@code permits} で、実装は private のコンストラクタで、絞る）。証拠は、権限を確かめた所で作り、入口では作らない。"
    ],
    evidenceFactoryDoc: (name) =>
      `/** {@link ${name}} を作る（引数と中身は、プロダクトが書く。権限を確かめた所から呼ぶ） */`,
    evidenceValueDoc: (name) =>
      `/** {@link ${name}} の実装（作れるのは、このファイルの中だけ。コンストラクタは private のまま） */`,
    objectsImportNote: "// import java.util.Objects; が要る",

    actorKindDoc: [
      "アクターの種別（定義の {@code static authorizations} の鍵を、定義の順に集め、設定の {@code subjects.actors} の表の鍵のうち",
      "無いものを足したもの）。定数の名前は、定義の文字のまま。プロダクトのアクター（実行の仕組みの {@code Actor}）が、",
      "{@code kind()} で、どれか 1 つを返す"
    ],
    unauthenticatedDoc: [
      "サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401）"
    ],
    frontendOnlyNote: "（フロントの中だけ）",
    catalogDoc:
      "ユースケースの一覧（ドメイン、名前、入口、フロントの中だけか）。定義（{@code requirements}）の順",
    catalogEntryDoc: [
      "入口",
      "",
      "@param course コース（basics か alternatives）",
      "@param scene シーンの名前（定義の日本語のまま）"
    ],
    catalogItemDoc: [
      "1 つのユースケース",
      "",
      "@param domain ドメインの名前",
      "@param usecase ユースケースの名前",
      "@param frontendOnly フロントの中だけのユースケースか（Java に、シーンの型と振る舞いが無い）",
      "@param entries 入口（定義の順。フロントの中だけなら、空）"
    ],
    catalogAllDoc: "/** 全部のユースケース（定義の順） */",
    catalogFindDoc:
      "/** ドメインと、ユースケースの名前から引く（外から来た名前でよい）。無ければ空 */",

    readerDoc: (course, scene, typeName) => [
      `入口 ${course}.${scene} の値の読み手（入口の型 {@code ${typeName}} の項目ごとのメソッド）。`,
      "どれも、まだ確かめていない値を返す: 文字、数、真偽の項目は、型が合わなければ空。そのほかの型の項目は、生の値のまま。",
      "形の確かめは、手書きの入口が行う。"
    ],
    readerConstructorDoc: "/** 同じパッケージ（振る舞いをつなぐクラスと、試験）から作る */",
    readerString: "文字なら、その値",
    readerInteger: "整数の数で、long に収まるなら、その値",
    readerBoolean: "真偽なら、その値",
    readerRaw: "生の値（無ければ Absent）",
    readerHas: (field) => `/** ${field} があるか（値が null でも、ある） */`,
    readerIsNull: (field) => `/** ${field} があって、値が null か */`,

    delegateDoc: (titled, behavior, endpointsType) => [
      `${titled}の、バックエンドの振る舞いをつなぐ（実行の仕組みの {@code ScenarioDelegate}）。`,
      `手で書く {@code ${behavior}} の欄を、名前でじかに読んで、シーンと入口と権限の行き先を振り分ける。`,
      "手で書くクラスは、アクターが同じ（同じインスタンス）あいだ、1 つを使い回す。",
      endpointsType !== null
        ? `入口は、入口の型（{@code ${endpointsType}}）にあるシーン。`
        : "入口は、まだ無い（behavior に入口の型を書いてから、robustive scaffold を流し直す）。"
    ],
    delegateScenesDoc:
      "/** バックエンドのシーン（basics と alternatives。引数は、シーンの項目） */",
    delegateEndpointsDoc: [
      "入口（外から来た、まだ確かめていない値から、始めのシーンを作る）。",
      "入口は、来た値の形のチェックだけ（アクターも口の束も使わない。規約の決まり 9）。"
    ],
    delegateEntryDoc: (course, scene) =>
      `/** 入口: ${course}.${scene}。本文は、まだ確かめていない値（読み手で、項目ごとに読む） */`,
    delegateUnauthorizedDoc:
      "/** 権限で断られたときの行き先（入口のあるシーンだけ）。書かなければ {@code null}（行き先なし） */",
    delegateUnauthorizedEntryDoc: (course, scene) =>
      `/** 行き先: ${course}.${scene}。既定は {@code null}（行き先なし） */`,
    heldDoc: "/** 手で書くクラスと、それを作ったアクター（1 つの欄で持ち、組を取り違えない） */",
    createParamDoc: (behavior) =>
      `@param create アクターから、手で書くクラスを作る（{@code actor -> new ${behavior}(deps, actor)}）`,
    ofDoc:
      "/** 来たアクターの、手で書くクラス。持っているものを作ったアクターと、同じインスタンスでなければ、作り直す */",
    ofProductDoc: (product) =>
      `/** 来たアクターを {@code ${product}} に狭めて、手で書くクラスを返す。持っているものを作ったアクターと、同じインスタンスでなければ、作り直す */`,
    notProductActor: "このプロダクトのアクターでない: ",
    nextDoc:
      "/** バックエンドのシーンは、手書きの欄のメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */",
    goalsDoNotRun: "goals は流さない: ",
    validateEntryDoc:
      "/** 入口: 道のコースと、シーンの名前の、両方で引く。無い組（goals、知らないコース、入口の無い名前）は、無いシーン */",
    unauthorizedMethodDoc:
      "/** 権限で断られたとき: 入口のあるシーンは、{@code unauthorized} の欄へ。ほかは、行き先なし（{@code null}） */",
    justDoc: "/** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */",
    withDirectiveDoc: "/** 指示を添える（シナリオは、ここで止まる） */",
    withStatusDoc: (directive) =>
      `/** ゴールに、応答の状態の番号を添える（{@code ${directive}.responseWith}） */`,

    rDoc: [
      "ユースケースの名前の入れ物（インスタンスを作らない）。{@code R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)} で、",
      "流せる {@code Usecase} を作る（{@code new} を付けると、シーンの値）。外から来た名前で引くときは {@link #FACTORIES}。",
      "載せるのは、言語をまたぐユースケース（定義の順）。"
    ],
    rDomainDoc: (domain) => `/** ドメイン ${domain} */`,
    factoriesDoc: "/** {@code FACTORY} の一覧（外から来た名前で引く） */",
    behaviorDelegatesDoc: (self) => [
      "ユースケースごとの依存から、振る舞いの表（実行の仕組みの {@code DelegateMap}）を組み立てる。robustive scaffold が作る",
      `（手で直さない）。{@code ${self}.of(deps).requireAll(R.FACTORIES)} で、入れ忘れを確かめられる`
    ],
    depsDoc: "/** ユースケースごとの、振る舞いに渡す依存（ドメインごとに入れ子） */",
    domainDepsDoc: (domain) => `ドメイン ${domain} の、ユースケースごとの依存`,
    delegateMapDoc:
      "/** 振る舞いの表（ユースケースごとに、呼ばれるたびに、新しい振る舞いをつなぐクラスを作る） */",

    unauthorizedHeading:
      "// 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:",
    importActorKind: (pkg) => `//   // import ${pkg}.ActorKind; を足す`,
    nobodyOnly:
      "// ゴールを返すのは、だれでもない人が断られたときだけ。ほかは null（規約の決まり 11）",
    unauthorizedGoals: "// 行き先のゴール（どれか）:",
    behaviorDoc: (titled) => [
      `${titled}の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。`,
      "口の束とアクターを受けて作る。欄（{@code endpoints}、{@code unauthorized}、{@code scenes}）の中に、シーンの処理を書く。",
      "",
      "<p>注意: 欄の初期化は、コンストラクタの本体より先に走る。{@code deps} と {@code actor} は、メソッドの中で使う",
      "（欄の初期化の式の中で、じかに読むと null）。"
    ],
    portsDoc: "/** この振る舞いが使う口 */",
    entryCheck: "// 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）",
    testDoc: (titled, notImplemented) => [
      `${titled}の振る舞いの試験（手で書く所。骨組みから書き始める）。`,
      "Spring なしで、偽物の口を渡して、入口から流す。",
      "",
      `<p>今は、振る舞いが、まだ書いていない（{@code ${notImplemented}}）ことだけを確かめる。振る舞いを書くと、この試験は落ちる。`,
      "そのときに、本物の試験に書き換える。"
    ],
    testMethod: "まだ書いていない",
    noEntry: "// 入口が無い（流せる所が無い）"
  },
  en: {
    generatedHead: (sources) =>
      `// Generated. Do not edit by hand (robustive scaffold makes it again). Definitions: ${sources.join(", ")}`,
    contractPlace: (contractFile, place) => `${contractFile} (${place})`,
    titleEnd: /[（。]|\s\(|\.(\s|$)/,
    titled: (title, label) => `${title} (${label})`,

    holderDoc: (label) =>
      `The holder of ${label} (the scenes type and {@code FACTORY}). The domain interface of {@code R} extends it`,
    factoryDoc:
      "/** The names, and the function that checks who may start (static authorizations in the definition) */",
    courseDoc: (course) => `/** The ${course} scenes */`,

    authorizerDoc: (titled, className) => [
      `The function that checks who may start ${titled} ({@code static authorizations} in the definition).`,
      `{@code ${className}.FACTORY} holds it`
    ],
    canAuthorizeDoc: [
      "Whether the actor's kind may start from the scene {@code sceneName} in the course {@code course}. A kind that is not an",
      "{@code ActorKind} (an unknown enum, null) is refused. A kind that is not in the list is refused"
    ],

    evidenceHolderDoc: (file) => [
      `The implementations and factory functions of the evidence types (${file}). Written by hand, starting from this skeleton.`,
      "",
      "<p>The product writes the parameters and bodies of the factory functions. Evidence can be made only in this file (the",
      "evidence interfaces are narrowed with {@code permits}, and the implementations with private constructors). Make evidence",
      "where the authorizations are checked, not in an endpoint."
    ],
    evidenceFactoryDoc: (name) =>
      `/** Makes a {@link ${name}} (the product writes the parameters and the body; call it where the authorizations are checked) */`,
    evidenceValueDoc: (name) =>
      `/** The implementation of {@link ${name}} (it can be made only in this file; keep the constructor private) */`,
    objectsImportNote: "// needs import java.util.Objects;",

    actorKindDoc: [
      "The actor kinds (the keys of {@code static authorizations} in the definitions, in the order of the definitions, then",
      "the keys of the {@code subjects.actors} table in the config that are not among them). The constant names are the keys",
      "as written. The product's actor (the runtime's {@code Actor}) returns one of them from {@code kind()}"
    ],
    unauthenticatedDoc: [
      "Whether this is the kind of someone not signed in (a kind with {@code signsInAs} in {@code subjects.actors} of the",
      "config; refusing it is 401)"
    ],
    frontendOnlyNote: " (frontend only)",
    catalogDoc:
      "The list of use cases (domain, name, endpoints, and whether it runs only on the frontend). In the order of the definitions ({@code requirements})",
    catalogEntryDoc: [
      "An endpoint",
      "",
      "@param course the course (basics or alternatives)",
      "@param scene the scene name (as written in the definition)"
    ],
    catalogItemDoc: [
      "One use case",
      "",
      "@param domain the domain name",
      "@param usecase the use case name",
      "@param frontendOnly whether the use case runs only on the frontend (Java has no scenes type and no behavior for it)",
      "@param entries the endpoints (in the order of the definition; empty if it runs only on the frontend)"
    ],
    catalogAllDoc: "/** All the use cases (in the order of the definitions) */",
    catalogFindDoc:
      "/** Looks up by the domain and use case names (names from outside are fine). Empty if there is none */",

    readerDoc: (course, scene, typeName) => [
      `Reads the values of the endpoint ${course}.${scene} (one method per field of the endpoint type {@code ${typeName}}).`,
      "Every method returns a value that is not checked yet: a string, number or boolean field is empty if the type does not match.",
      "A field of any other type is the raw value. The hand-written endpoint checks the shape."
    ],
    readerConstructorDoc:
      "/** Made from the same package (the class that connects the behavior, and the tests) */",
    readerString: "the value, if it is a string",
    readerInteger: "the value, if it is an integer that fits in a long",
    readerBoolean: "the value, if it is a boolean",
    readerRaw: "the raw value (Absent if there is none)",
    readerHas: (field) =>
      `/** Whether ${field} is there (it is there even if the value is null) */`,
    readerIsNull: (field) => `/** Whether ${field} is there and its value is null */`,

    delegateDoc: (titled, behavior, endpointsType) => [
      `Connects the backend behavior of ${titled} (the runtime's {@code ScenarioDelegate}).`,
      `Reads the fields of the hand-written {@code ${behavior}} directly by name, and dispatches the scenes, the endpoints`,
      "and the destinations of refusals. It reuses one hand-written instance while the actor is the same (the same instance).",
      endpointsType !== null
        ? `The endpoints are the scenes in the endpoint type ({@code ${endpointsType}}).`
        : "There are no endpoints yet (write the endpoint type in the behavior, then run robustive scaffold again)."
    ],
    delegateScenesDoc:
      "/** The backend scenes (basics and alternatives; the parameters are the scene's fields) */",
    delegateEndpointsDoc: [
      "The endpoints (make the first scene from values that came from outside and are not checked yet).",
      "An endpoint only checks the shape of the values (it uses neither the actor nor the ports; rule 9 of the rules)."
    ],
    delegateEntryDoc: (course, scene) =>
      `/** Endpoint: ${course}.${scene}. The body holds values that are not checked yet (read them field by field with the reader) */`,
    delegateUnauthorizedDoc:
      "/** Where to go when the authorizations refuse the actor (only scenes with an endpoint). If not written, {@code null} (nowhere) */",
    delegateUnauthorizedEntryDoc: (course, scene) =>
      `/** Destination: ${course}.${scene}. The default is {@code null} (nowhere) */`,
    heldDoc:
      "/** The hand-written instance and the actor it was made for (kept in one field, so the pair never gets mixed up) */",
    createParamDoc: (behavior) =>
      `@param create makes the hand-written class from an actor ({@code actor -> new ${behavior}(deps, actor)})`,
    ofDoc:
      "/** The hand-written instance for the actor. Made again unless the held one was made for the same actor instance */",
    ofProductDoc: (product) =>
      `/** Narrows the actor to {@code ${product}} and returns the hand-written instance. Made again unless the held one was made for the same actor instance */`,
    notProductActor: "not an actor of this product: ",
    nextDoc:
      "/** Backend scenes go to the methods of the hand-written fields. Frontend scenes do not run here. Goals do not run */",
    goalsDoNotRun: "goals do not run: ",
    validateEntryDoc:
      "/** Endpoints: looked up by both the course in the path and the scene name. Any other pair (goals, an unknown course, a name without an endpoint) is no scene */",
    unauthorizedMethodDoc:
      "/** When the authorizations refuse: scenes with an endpoint go to the {@code unauthorized} field. Others go nowhere ({@code null}) */",
    justDoc: "/** Without a directive (go on to the next scene, or stop at a goal) */",
    withDirectiveDoc: "/** With a directive (the scenario stops here) */",
    withStatusDoc: (directive) =>
      `/** Adds the response status code to a goal ({@code ${directive}.responseWith}) */`,

    rDoc: [
      "The holder of the use case names (never instantiated). {@code R.<domain>.<usecase>.<course>.<scene>(values)} makes a",
      "{@code Usecase} that can run (with {@code new}, the scene's values). To look up by names from outside, use {@link #FACTORIES}.",
      "It lists the use cases that cross languages (in the order of the definitions)."
    ],
    rDomainDoc: (domain) => `/** The domain ${domain} */`,
    factoriesDoc: "/** The list of {@code FACTORY} (looked up by names from outside) */",
    behaviorDelegatesDoc: (self) => [
      "Builds the behavior table (the runtime's {@code DelegateMap}) from each use case's dependencies. Generated by robustive",
      `scaffold (do not edit by hand). {@code ${self}.of(deps).requireAll(R.FACTORIES)} checks that none is missing`
    ],
    depsDoc: "/** The dependencies passed to each use case's behavior (nested by domain) */",
    domainDepsDoc: (domain) => `The dependencies of each use case in the domain ${domain}`,
    delegateMapDoc:
      "/** The behavior table (for each use case, makes a new class that connects the behavior on every call) */",

    unauthorizedHeading:
      "// Where to go when the authorizations refuse the actor (to write it, override the method and return a goal; if not written, nowhere):",
    importActorKind: (pkg) => `//   // add import ${pkg}.ActorKind;`,
    nobodyOnly:
      "// Return a goal only when nobody (not signed in) is refused; otherwise null (rule 11 of the rules)",
    unauthorizedGoals: "// The goal to go to (one of these):",
    behaviorDoc: (titled) => [
      `The backend behavior of ${titled} (written by hand, starting from this skeleton).`,
      "Made from the ports and the actor. Write the scenes' processing in the fields ({@code endpoints}, {@code unauthorized},",
      "{@code scenes}).",
      "",
      "<p>Note: the fields are initialized before the constructor body runs. Use {@code deps} and {@code actor} inside the",
      "methods (read directly in a field initializer, they are null)."
    ],
    portsDoc: "/** The ports this behavior uses */",
    entryCheck:
      "// An endpoint only checks the shape of the values (it uses neither the actor nor deps; rule 9 of the rules)",
    testDoc: (titled, notImplemented) => [
      `The behavior test of ${titled} (written by hand, starting from this skeleton).`,
      "Runs from an endpoint without Spring, with fake ports.",
      "",
      `<p>For now, it only checks that the behavior is not written yet ({@code ${notImplemented}}). Once the behavior is written,`,
      "this test fails; then rewrite it into a real test."
    ],
    testMethod: "notImplementedYet",
    noEntry: "// There is no endpoint (nothing can run)"
  }
}

/** 言葉の表（省けば、日本語） */
export const javaWords = (language: TextLanguage | undefined): JavaWords =>
  JAVA_WORDS[language ?? "ja"]
