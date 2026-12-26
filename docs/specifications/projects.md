# プロジェクトを分けた形（`projects`）

最終更新: 2026-12-26（6 節: そのフロントが始められるユースケースに、choreography のファイルが無ければ、check が 1）

正は [SPEC](../SPEC.md) の 8.11 節。ここは、欄の読み方、既定の道、言う文の細かい所（案）。決定と食い違ったら SPEC が正。

## 1. 置き方

```
parent/                 # git。robustive.config.ts、CLAUDE.md、.claude/、道具を入れる package.json
  frontend/             # 別の git（親のサブモジュール）。TypeScript（フロントと BFF）。behavior、choreography、画面
  backend/              # 別の git（親のサブモジュール）。Java（Gradle。根に domain/、implementation/）
  usecase-contract/     # 親のリポジトリの中（ユーザーの決定。2026-12-25。不都合が出れば、別の git）。定義（src/domain。TypeScript）、中立の形（scenes.json）、図（diagrams/）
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
  subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" } },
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

## 7. 入口の型は、定義の隣に置く（`projects` を書いたときだけ）

`projects` を書かない形では、入口の型（`<Usecase>Endpoints`）は、今までどおり、behavior のファイルに書く。`projects` を書いた形では、**定義の隣のファイル**に書く（SPEC 8.11 節。フロントが 2 つ以上になっても、約束が 1 か所にそろう。中立の形を作るのに、フロントのコードが要らない）。

```ts
// <usecases>/lending/borrowBook.endpoints.ts（約束の根の下）
import type { Endpoints } from "../endpoints"
import { R } from ".."
import type { BorrowBookScenes } from "./borrowBook"

const { basics: EB } = R.lending.borrowBook.keys

/** 入口（バックエンドが外から受けるシーンと、来る値の形） */
export type BorrowBookEndpoints = Endpoints<
  BorrowBookScenes,
  { [EB.バックエンドは貸し出しを記録する]: { bookId: string; channel: "counter" | "online" } }
>
```

- **ファイル**: `<usecases>/<ドメイン>/<ユースケース>.endpoints.ts`。型の名前は、今と同じ `<Usecase>Endpoints`。
- **`Endpoints` の型**（入口の表の形を確かめる型）は、約束の根の土台 `<usecases>/endpoints.ts` に置く（プロダクトのファイル。`init` が、無ければ作る。今あるプロダクトを分けるときは、フロントの `shared/endpoints.ts` から、この型だけを移す。フロントの `shared/endpoints.ts` は、`WithEndpoints` などを持ち続け、この型を読み込む）。約束の根は、フロントのファイルを読み込まない。
- **読み手**（中立の形）: このファイルの `<Usecase>Endpoints` を、名前で読む。behavior は、読まなくても、中立の形が作れる。behavior があり、`create…Behavior` の返り値の型が `WithEndpoints<B, Z, E, …>` なら、その E が、このファイルの型と同じものであることを確かめる（違えば、止まる。今の「食い違えば、止まる」と同じ扱い）。
- **behavior のファイルに `<Usecase>Endpoints` を宣言していたら、誤り**（移す先のファイルを言う）。
- **入口がまだ無い、の知らせ**（`Endpoint Not Defined`）は、書く先を、このファイルに言い換える。
- **`scaffold`**: 今、behavior の雛形に出している入口の型の部分（バックエンドが TypeScript のときの入口の候補。バックエンドが Java のときは、出していなければ、出さない）を、このファイルに出す（無いときだけ作る。もうあれば、書き換えない）。behavior の雛形は、型を、このファイルから読み込む。
- 生成物の中の道（`endpoints.definedAt.file`）は、約束の根から見た道。

## 8. フロントのプロジェクトが 2 つ以上

```ts
projects: {
  frontend: {
    "user-frontend": ["userGuest", "user"], // フロントの根 → そのフロントのアクターの種別
    "admin-frontend": ["adminGuest", "admin"]
  },
  backend: "backend",
  contract: "usecase-contract"
}
```

- `projects.frontend` は、文字 1 つ（フロントが 1 つ。種別は言わない。全部のユースケースが、そのフロントのもの）か、**根 → 種別の並び**の物（1 つ以上）。種別は、定義の `static authorizations` の鍵（`ActorKind`）。
- **どのフロントが、どのユースケースを始めるかは、定義で決まる**（ユーザーの決定）: Scenario のクラスの `static authorizations` に、そのフロントの種別が 1 つでも並んでいれば、そのフロントのユースケース。設定に、ユースケースの一覧を書かない。
- 同じ種別を、2 つのフロントに並べてよい（道具は、止めない）。どのフロントにも並ばない種別は、フロントを持たないアクター（バックエンドの中で動くエージェント、タイマーなど）。**並べた種別は、設定の `subjects.actors` の表の鍵にあるか、どれかの定義の `authorizations` の鍵にあれば、よい**（ユーザーの決定。2026-12-26。前は、定義に無ければ誤り。初めの 1 つめのユースケースが、サインインした人だけのものだと、`nobody` で当たった。自分のユースケースをまだ持たないフロントも、書けなかった）。どちらにも無い種別を書いたら、`check` と `scaffold` が、名指しで言って 1（文: `…: the actor kind <種別> is neither in subjects.actors of the configuration nor in any static authorizations of the definitions`）。
- **フロントの土台の型は、そのフロントが始められるユースケースだけを求める**（2026-12-26。メインの案）。`init` が置く `service.ts` の、choreography の表の型（`FrontendChoreographies`）は、約束の根の全部のユースケースでなく、そのフロントの生成の表（`choreographies.generated.ts`）に載るものだけを求める。前は、全部のドメインを求め、ほかのフロントだけが始めるユースケースがあると、型の検査が `Property '<ドメイン>' is missing` で落ちた。`trigger` に渡せるユースケースも、表に載るものだけ。表に全部のユースケースが載るとき（1 つのフォルダの形）は、型は、前と同じ（全部のドメインとユースケース）。生成の表の形は、変えない。もう置かれた `service.ts` は、変わらない（README に、直し方）。
- **そのフロントが始められるユースケースに、フロントの choreography のファイルが無ければ、`check` が言って 1**（2026-12-26。メインの案。種別を並べたフロントだけ）。文: `[ERROR]: <フロントの choreography のファイルの道>: the frontend choreography of <ドメイン>.<ユースケース> is missing (robustive scaffold generates it)`（ユースケースごとに 1 行。ドメイン、ユースケースの名前の順）。理由: 生成の表は、ファイルのあるユースケースだけを載せ（[registration-tables.md](registration-tables.md) の 3 節）、土台の型は、その表から決まるので、丸ごと書いていないフロントを、表の古さも、型の検査も、止めない（前は、型が全部のドメインを求めたので、型の検査が止めた）。`check --project <名前>` では、そのフロントのものだけ番号に入れ、ほかのフロントのものは `the frontend <名前>` として `[INFO]`（10.1 節の、登録の表の行と同じ扱い）。バックエンドの見方では、番号に入れない。種別を言わないフロント（文字 1 つ）と、`projects` を書かない形は、変えない（型が、全部を求める）。
- **そのフロントが始められるユースケース**は、並べた種別のどれかが、`authorizations` で、シーンを 1 つ以上始められるもの。**空の並び（`nobody: {}`、`nobody: { basics: [] }`）は、書かないのと同じ**（ユーザーの決定。2026-12-26。規約 `rules/definitions.md` の決まり 5 と同じ見方。前は、鍵があるだけで、そのフロントの持ち物と見なし、雛形と図を作った）。生成の `ActorKind` に入る種別は、変えない（鍵があれば入る）。
- 誤り（2）: 空の物、空の並び、文字でない種別、根の道の誤り（2 節と同じ決まり。フロントどうしも、同じ道・入れ子は、誤り）、根の終わりのフォルダの名前が、ほかのフロントと同じか、environment の名前の決まり（小文字の英字で始まり、小文字の英字、数字、`-`）に合わない。
- **フロントごとのもの**（どれも、そのフロントの根の下の、既定の道。フロントが 2 つ以上のとき、`source`、`project`、`code.behaviors`、`code.frontendChoreographies`、`code.tests`、`environments` を書いたら、使い方の誤り 2。フロントごとに違う道を書く口は、要ると分かってから足す）:
  - 読むコード（`<f>/src`）と `tsconfig.json`。
  - 雛形: そのフロントのユースケースの、behavior、フロントの choreography、フロントの choreography の登録の表、試験の骨組み。**ほかのフロントだけのユースケース、どのフロントも始めないユースケースの雛形は、作らない。**
  - 図: `<out>/<根の終わりのフォルダの名前>/…`（environment と同じ並び。まとめの目次も、同じ）。そのフロントのユースケースだけ。図のアクターは、そのフロントの種別と、どのフロントにも並ばない種別（ほかのフロントの種別は、出さない）。
  - `check`、`visualize`、`update`: フロントごとに、見出しの 1 行（`# frontend: <名前>`）を出してから、今までの出力。`--env <名前>` で、1 つだけを流せる。
- **どのフロントも始めないユースケース**（フロントを持たないアクターだけが始める）: TypeScript の雛形は、作らない。図は、`<out>/<バックエンドの根の終わりのフォルダの名前>/…` に出す（名前が、フロントと重なれば、誤り 2）。
- **1 つだけのもの**（フロントの数に依らない）: 定義、入口の型、ユースケースの登録の表（`requirements.generated.ts`）、中立の形、Java の生成物と骨組み。
- 入口の型の確かめ（7 節）は、behavior のある、全部のフロントで行う。
- フロントが 1 つの物（`{ "frontend": ["user"] }`）は、文字 1 つと、種別で絞ることのほかは、同じ（図のフォルダは、分けない）。

## 9. 規約、`CLAUDE.md` の節、スキルを、役目ごとに配る

`projects` を書いた形では、エージェントが読むものを、設定のフォルダ（親）に固めず、**その役目のプロジェクトの根**に置く（SPEC 8.11 節。同じものを、2 か所に置かない）。エージェントが 3 人（親のコーディネーター、フロント、バックエンド）でも、親で開いた 1 人でも、同じ置き方（ユーザーの決定）。`projects` を書かない形は、今のまま。

| 置き場 | `CLAUDE.md` の節 | 規約の写し（`.claude/rules/`） | スキル（`.claude/skills/`） |
| --- | --- | --- | --- |
| 親（設定のフォルダ） | 全体の案内と、コーディネーターの役目 | `robustive-definitions.md`（ドメインの規約。定義を書くコーディネーターは親で開くので、親に置く。ユーザーの決定） | `robustive/`（全体の流れ） |
| 約束の根 | 置かない | 置かない | 置かない |
| フロントの根（フロントごと） | フロントの役目 | `robustive-typescript.md`（実装の規約） | `robustive-frontend/`（フロントの持ち場） |
| バックエンドの根 | バックエンドの役目 | `robustive-java.md`（Java の規約） | `robustive-backend/`（Java の持ち場） |

### 9.1 規約の写し

- 写し先は、上の表の根の `.claude/rules/`。**`rules.out` を書いたら、使い方の誤り（2）**（置き場は、根で決まる）。
- `paths:` の glob は、**その根から見た道**（写しのある `.claude` の親のフォルダから見る、という Claude Code の決まりに合わせる）。既定: 実装の規約は `src/implementation/**/*.ts`、`src/presentation/**/*.ts`、`src/**/*.tsx`、`src/**/*.vue`。ドメインの規約は、親から見た道 `<約束の根>/src/domain/**/*.ts`（例: `usecase-contract/src/domain/**/*.ts`）。Java の規約は、今の既定（`projects` を書かない形で `init --backend java` が書くもの）から、根までの頭を除いたもの。`rules.paths.<種類>` を書けば、その並び（その種類の根から見た道として、そのまま写す）。
- 写しの中身（頭の注釈、本文）は、`projects` を書かない形と同じ。
- `rules sync` は、全部の根に写す。`rules check` と `check` は、全部の根の写しの古さを見る（言う文の道は、流したフォルダから見た道）。フロントが 2 つ以上なら、フロントごとに。
- 約束の根には、何も置かない（Claude Code は、開いたフォルダより下の `.claude/rules/` を、確かに読むとは言えない。親で開いたコーディネーターに届くよう、親に置く）。約束の根の `.claude/rules/robustive-definitions.md` は、見ない・消さない（この置き方は、出していない）。
- 親の `.claude/rules/` に、前の形の実装の規約の写し（`robustive-typescript.md`、`robustive-java.md`）が残っていたら、`rules sync` と `rules check` が、消すように 1 行で知らせる（道具は、消さない。符号は変えない）。

### 9.2 `CLAUDE.md` の節

印と、書き方の決まり（無ければ作る・印の間だけ置き換える・壊れた印は 1）は、[init.md](init.md) の 8 節と同じ。**`rules sync` は、印のある `CLAUDE.md` だけを作り直す**（親、フロントの根、バックエンドの根。印が無ければ、触らない）。`rules check` と `check` は、印のある所の古さを見る。初めて書くのは、`init`（次の段）。それまでは、人が印の 2 行を置く。中身は、設定の `language` の言葉。時刻と、道具の版は、入れない。

- **親の節**
  - robustive 駆動開発であること。プロジェクトを分けた形であること。
  - プロジェクトの表（設定に書いた順: 約束、フロント（1 つずつ）、バックエンド。欄は、フォルダ、何があるか、だれの持ち場か、フロントはアクターの種別）。
  - 役目: 定義（約束の根の `src/domain`）と、入口の型（`<ユースケース>.endpoints.ts`）を書く・変えるのは、ここ（コーディネーター）。書き換える命令（`scaffold`、`visualize`、`update`、`rules sync`）を流すのも、ここだけ。
  - 流す命令（パッケージマネージャに合わせた形）。
  - 渡し方: `scaffold` のあと、それぞれの側は、`check --project <名前>`（10 節）で、自分の書く所を知る。ほかのエージェントに渡すときは、「ユースケースの名前」と「その命令」を伝える（事情があれば、言葉を添える）。1 人で作るときは、自分で、それぞれの根へ移って続ける（そこの規約とスキルに従う）。
  - 触らないファイル（根ごとに: 生成物、図のファイルの中身、中立の形、Java の `generated`、規約の写し、スキル、節）。
  - スキル（`.claude/skills/robustive/`）への案内。規約の写しが、どの根にあるか。
  - プロダクトの言語の 1 行。
- **フロントの節**（フロントごと。道は、そのフロントの根から見た道）
  - 役目: このフォルダは、プロダクト（親のフォルダ）のフロントの 1 つ。持ち場は、behavior のフロントのシーン、choreography、画面、試験。フロントが 2 つ以上なら、このフロントのアクターの種別。
  - やることを知る命令と、終わりの条件: `check --project <このフロントの名前>`（10 節。子のフォルダから流せる形で書く。下）が 0 で、`[pending]` が無い。
  - 直さないもの: 定義と入口の型（約束の根。相対の道で言う）。変えたくなったら、コーディネーター（親で開いたエージェントか、人）に頼む。書き換える命令（`scaffold` など）を、流さない。生成物（`*.generated.ts`）、規約の写し、スキル、この節。
  - フォルダの形（設定の `code` の置き場を、この根から見た道で。土台の行は、[init.md](init.md) の 8 節と同じく、あるときだけ）。
  - スキル（`.claude/skills/robustive-frontend/`）と、規約の写しへの案内。プロダクトの言語の 1 行。
- **バックエンドの節**: フロントの節と同じ並びで、Java の持ち場（手で書く層 `implementation/src/main/java` と試験。道具が持つ層 `…/generated/java` は直さない）。命令は `check --project <バックエンドの名前>`。スキルは `robustive-backend/`。
- **子のフォルダから流す命令の形**: 道具は、親に入っている（バックエンドには `package.json` が無い）。子の節には、**子のフォルダから、1 つの命令で流せる形**を書く（`cd` をつながない）。親への道は、子の根から見た相対の道（`..`。入れ子なら `../..`）。パッケージマネージャ（親の。[init.md](init.md) の 9 節）ごとに、確かめた形（2026-12-25。`package.json` の無いフォルダと、道具を入れていない `package.json` のあるフォルダの両方から、親の道具が流れ、終わりの符号が返ることを確かめた）:

  | パッケージマネージャ | 形 | 言う文の道 |
  | --- | --- | --- |
  | npm | `npx --prefix <親への道> robustive check --config <親への道>/<設定のファイル> --project <名前>` | 流したフォルダ（子）から見た道（`npx --prefix` は、流したフォルダを変えない） |
  | yarn（4） | `yarn --cwd <親への道> robustive check --project <名前>` | 親から見た道（親へ移って流れる。設定は、親で見つかる） |
  | pnpm | `pnpm --dir <親への道> robustive check --project <名前>` | 親から見た道（同じ） |

  節には、どちらから見た道かを、1 行で添える。

### 9.3 スキル

- 置き場と名前: 親 `robustive`（今の名前。中身は、分けた形の全体の流れ）、フロント `robustive-frontend`、バックエンド `robustive-backend`。名前を分けるのは、親で開いた 1 人のエージェントが、子のスキルも読んだとき、同じ名前でぶつからないようにするため。
- 源は、道具のパッケージの `skills/projects/<言語>/{coordinator,frontend,backend}/`（日本語と英語。2 つの言葉の版が、ずれないことを、試験で見る。[init.md](init.md) の 8 節と同じ見方）。`rules sync` が写し、`rules check` と `check` が古さを見る（今のスキルと同じ扱い）。
- 中身（どれも、頭の `SKILL.md` と、要るなら、手順のファイル。今のスキル `skills/robustive/<言語>/` の文と、Java の規約の「すすめる流れ」を、役目ごとに分け直す。同じ文を、2 つのスキルに書かない）:
  - **コーディネーター**: ユースケースを足す（定義 → 入口の型 → `scaffold` → `visualize` → 人が図を確かめる → 2 つの側へ渡すか、自分で続ける → 全体の `check`）。ユースケースを変える。図を見る・直す。`check` の言ったことのうち、定義と図の側のものを直す。フロントが 2 つ以上のとき、どのフロントが始めるかは `static authorizations` の種別で決まること。
  - **フロント**: `check --project` で書く所を知る → behavior のフロントのシーンと choreography のガワを埋める → 試験 → `check --project` が 0。`check` の言ったことのうち、フロントのコードの側のものを直す。定義と入口の型は、頼む。
  - **バックエンド**: `check --project` で書く所を知る → Java の骨組み（シーンのメソッド、入口のメソッド）を埋める → 試験 → `check --project` が 0。道具が持つ層は直さない。入口の値の形を変えたくなったら、頼む。

## 10. `check --project <名前>`（自分の側の、書く所を知る）

渡し方の決定（ユーザー。2026-12-25）: コーディネーターは、やることの一覧を、ファイルにも言葉にも、まとめない。**それぞれの側が、`check` で、今の状態から知る**（一覧が、古くならない。エージェントが 1 人でも 3 人でも、同じ命令）。

- `projects` を書いた設定だけ（書かなければ、使い方の誤り 2）。名前は、フロントかバックエンドの、根の終わりのフォルダの名前（約束の根の名前と、知らない名前は、誤り 2。文に、使える名前を並べる）。`--env` と一緒には、書けない（2）。`check` だけの引数（`visualize`、`update` には無い）。
- **フロントの名前**: そのフロントの流れだけを流す（フロントが 2 つ以上なら、`--env <名前>` と同じ流れ。1 つなら、いつもの流れ）。`[pending]` の行は、**そのフロントの根の下のファイルのものだけ**を出し、数の行の `[pending]` も、その数。図の木（違いの行、数の行）と警告、赤の一覧は、いつもの `check` と同じに出す。番号に入れない検査（10.1 節）の `[ERROR]` と `[ok]` の行は、出さない。終わりの番号は、10.1 節。
- **バックエンドの名前**: 検査は、全部を流す（終わりの番号は、10.1 節）。出すのは、
  - 見出し `# backend: <名前>`。
  - ドメインの木（定義の順）で、ユースケースごとに 1 度、**バックエンドの根の下のファイルの `[pending]` の行だけ**（フロントが 2 つ以上で、同じユースケースが 2 つの流れに出ても、1 度）。`[pending]` の無いユースケースは、出さない。図の違いの行は、出さない。
  - 数の行 `[pending] <数>`。
  - 中立の形と Java の層の行（`[ok]: …` か、古さの知らせ）と、Java の規約の写し・バックエンドの節・スキルの古さ。
  - 番号に入れなかった理由があるときは、終わりに `[INFO]` を 1 行（10.1 節）。
- どのフォルダから流しても、同じ中身（道は、流したフォルダから見た道）。

### 10.1 終わりの番号は、その側の検査だけで決める

ユーザーの決定（2026-12-26）。子のリポジトリの CI（14 節の 10）で、フロントの PR とバックエンドの PR が、相手を待たずに通るため。前は、出す行だけを絞り、番号は全体の `check` と同じだった（相手の側が古いと、自分の PR も 1）。**引数なしの `check` は、変えない**（全部を見る。手元で、親から流す）。

`--project <名前>` を付けたときに、番号に入れるもの（○）と、入れないもの（×。下の `[INFO]` で言うだけ）:

| 1 にする理由（`check.md`） | フロント X の見方 | バックエンドの見方 |
| --- | --- | --- |
| 読めない（定義、設定、`tsconfig`、源、根のフォルダが無い） | ○（流れが、読めない） | ○ |
| 定義の誤り（`@next`、同じ名前のシーン、`static authorizations` が無い、だれも始められないシーン、主語と `architecture`、どの定義にも無い種別） | ○（メインの案。定義が誤りなら、どの側も、合っているとは言えない） | ○ |
| 次のシーンの食い違い | ○ 元のシーンが、フロントで動くもの（`sceneSideOf`。12 節） | ○ 元のシーンが、バックエンドで動くもの |
| 登録の表の古さ | ○ X の根の下の表（`choreographies.generated.ts`）。× 約束の根の表、ほかのフロントの表 | × |
| 中立の形と Java の層 | × （ただし、中立の形を作る読みが、X の根の下のファイルを誤りと言ったときは ○） | ○ Java の層と骨組みが、**約束の根にある中立の形（`scenes.json`）から作ったもの**と合うか。× 中立の形そのものの古さ（約束の根のもの）、フロントのファイルが源の誤り |
| 規約の写し、スキル、`CLAUDE.md` の節の古さ | ○ X の根のもの。× 親、ほかのフロント、バックエンドのもの | ○ バックエンドの根のもの。× ほか |
| 新しい読めなかった式（regressed） | ○ 式のあるファイルが、X の根の下 | ○ 式のあるファイルが、バックエンドの根の下 |
| 図の違い（ほかの regressed、重なり、読めない図のファイル）、`--strict` の、`unchanged` でない印と目次の違い | ×（図と目次は、約束の根のもの。両方の側の線から作る） | × |
| `--strict` の「まだ書いていない」（`[pending]`） | ○ X の根の下の数 | ○ バックエンドの根の下の数 |

- フロントが 2 つ以上のとき、フロント X の見方は、X の流れだけを流す（今と同じ）。ほかのフロントの根のものは、番号に入れない。
- 番号に入れなかった理由が 1 つでもあれば、終わりに 1 行: `[INFO]: problems outside this project do not fail it (<種類を、決まった順に、「, 」で>); run \`robustive check\` in the folder of robustive.config.ts`。種類は `the contract`（中立の形、約束の根の登録の表）、`the diagrams`、`the backend`、`the frontend <名前>`（名前ごと）、`the parent`（親の写しと節）。前の `[INFO]: check found problems outside this project; …` は、これに替える。
- 番号に入れる理由の行（`[ERROR]`、`[regressed]`、`--strict` の誤りの行）は、その見方でも、いつもの `check` と同じ文で出す（バックエンドの見方で、自分の `[pending]` で `--strict` が 1 になったのに、誤りの行が出ず、外の問題と言っていたのを、直す）。番号に入れない理由の行は、出さない。
- 細かい所（メインの案。実装のときに決めた）:
  - 中立の形の読みが始められない（`tsconfig` が読めない、指示の型が無い）ときは、表の 1 行め（読めない）として、どちらの見方でも 1。
  - 約束の根に `scenes.json` が無い・読めないとき: バックエンドの見方は 1（比べる相手が無い。`[HINT]: run robustive scaffold`）。フロントの見方は、番号に入れず `the contract`。
  - 約束の根の表（`requirements.generated.ts`）が無い・古い、表を作るときの定義のファイルの誤り（`Scenario` を継ぐクラスが 1 つでない、など）: どちらの見方でも、番号に入れず `the contract`。
  - 次のシーンの食い違いの、動く側: 入口の候補のあるアクターのシーンと、主語がバックエンドのシーンは、バックエンド。主語がフロントエンド・ユーザのシーンは、フロント。決まらない主語（システム、一覧に無い主語）は、どちらの見方でも番号に入れる。バックエンドの見方で、フロントのものを `[INFO]` に言うときは、そのユースケースを流したフロントの名前。
  - バックエンドの見方の `[ok]: <中立の形>, the Java layer owned by the tool, and the skeletons` は、Java の層が `scenes.json` と合えば出す（`scenes.json` そのものが古いことは、`the contract` で言う）。
  - 新しい読めなかった式は、今の読みで当たった式のファイルの根で分ける。
- `--strict` の「まだ書いていない」の数は、ファイルと印ごとに 1 度だけ数える（フロントが 2 つ以上でも、Java の印を、流れの数だけ重ねて数えない。引数なしの `check --strict` も同じ）。
- `--project` を付けた見方では、`[INFO]: Run "robustive update" …` の案内を出さない（図を作り直すのは、親のコーディネーター）。
- `--project <フロント>` で、そのフロントが始めるユースケースが、まだ 1 つも無いとき（6 節）は、使い方の誤り（2）にせず、図の比べの無い見方で流す（規約の写しなど、その根の検査だけ）。Scenes のファイルを渡したときと、`--env` を書いたときは、前のまま 2。
- 引数なしの `check` の、フロントの節ごとの数の行（`[pending] N`）は、節ごとに数える（同じ Java の印が、2 つの節に出る）。`--strict` の誤りの行の数だけが、重ねない数。
- **この見方が緑でも、全体が合っているとは限らない**（相手の側の遅れは、ここでは落ちない）。全体は、親で、引数なしの `check`。
- `check` が見ないもの（今も）: フロントに、behavior や choreography が丸ごと無い、choreography の鍵が足りない・余る。これは、フロントの型の検査（`tsc`）が止める。子の CI は、`check --project` と `tsc` の両方を流す。

## 11. 段 1 の残りを、ここで直す

- **`environments` があるとき、`source` の既定（`<f>/src`）を足さない**（environment の `source` は、頭の `source` に足されるので、既定があると、ほかの組の `Views` が先に見つかる）。`environments` を書き、頭の `source` を書かなければ、頭の `source` は空。
- **どのユースケースにも当たらない `<名前>.endpoints.ts`**（`<usecases>/<ドメイン>/` の下。ファイルの名前を間違えると、入口が黙って消える）は、中立の形の読みの誤り（今ある、当たらない behavior のファイルの誤りと、同じ扱いと文の調子）。

## 12. behavior の雛形の、バックエンドで動くシーン（`RunsInBackend`）

ユーザーの決定（2026-12-25）。**バックエンドが Java の形（設定の `code.backend` が `"java"`）の全部**（2026-12-26 に、`projects` を書かない、1 つのフォルダの形にも広げた。前は、手で書き換えが要った）。バックエンドが TypeScript の形は、1 バイトも変えない。

TypeScript の `Behavior` の型は、全部のシーンの鍵を求めるので、フロントの behavior のファイルには、Java で動くシーンの鍵も要る。そこに「まだ書いていない」の印（`NotImplementedYet`）を付けると、フロントの `check --project` に、フロントが書かない行が出る。そこで、雛形は、初めから、別の印で出す。

```ts
[B.ユーザは貸し出しを延ばす]: () => {
  // 次のシーン:
  //   return scenario.just(scenario.basics.バックエンドは延長を記録する({ … }))
  throw new Error("NotImplementedYet: lending.renewLoan.basics.ユーザは貸し出しを延ばす")
},
[B.バックエンドは延長を記録する]: () => {
  // バックエンド（Java）で動くシーン。ここには書かない
  throw new Error("RunsInBackend: lending.renewLoan.basics.バックエンドは延長を記録する")
}
```

- **当たるガワ**: behavior の雛形のうち、Java の骨組み（`<Usecase>Behavior.java`）にガワの出るシーン（バックエンドの側のシーン）と、入口（`endpoints`）のガワの全部。フロントの側のシーン（主語がアクターかフロントエンド）と、choreography の goals は、今のまま `NotImplementedYet`。
- **印の文字**: `RunsInBackend: <ドメイン>.<ユースケース>.<コース>.<シーンの鍵>`。入口は `RunsInBackend: <ドメイン>.<ユースケース>.endpoints.<コース>.<シーンの鍵>`（`NotImplementedYet` の印と、頭の語のほかは同じ形）。言葉（`language`）で変えない。
- **注釈**: ガワの中に 1 行。`ja` は `// バックエンド（Java）で動くシーン。ここには書かない`、`en` は `// Runs in the backend (Java). Do not write it here`。このガワには、「次のシーン」の注釈を出さない（次のシーンは、Java の骨組みの注釈にある）。
- **`check` は、この印を数えない**（`[pending]` にも、`--strict` の数にも、入れない）。図の線と、次のシーンの食い違いの検査は、今の `throw` のガワと同じ扱い（バックエンドのシーンの線は、Java の振る舞いから読む。SPEC 4.11 節）。
- **もうある behavior のファイルは、書き換えない**（今までどおり）。足りないシーンのガワを言うとき（`scaffold` の、もうあるファイルへの知らせ）は、当たるシーンなら、この形で言う。もうあるファイルの、バックエンドのシーンに `NotImplementedYet` が残っていれば、今までどおり `[pending]` に出る（フロントのスキルが、この印に置き換えるよう言う）。
- バックエンドの一覧（`check --project <バックエンド>`）は、変わらない（Java の骨組みの `NotImplementedYet` を読む）。

## 13. 段 3: 親で流す `init --projects`

ユーザーの決定（2026-12-25。「一旦、今の案で」）。`init` に `--projects` を付けると、流したフォルダ（親）を、分けた形で始められるようにする。付けなければ、今までどおり（1 つのフォルダの形。1 バイトも変えない）。ここに無い所は、[init.md](init.md) と同じ（何度流しても同じ結果、もうあるものは触らない、外の命令を呼ばない、依存は足すだけで入れない、言う文のラベル、`CLAUDE.md` の印の扱い）。

### 13.1 引数と、訊くこと

```
robustive init --projects [--frontend <名前>[,<名前>…]] [--backend-dir <名前>] [--contract <名前>] [--lang ja|en] --base-package <Java のパッケージ>
```

| 決めること | 引数 | 既定 |
| --- | --- | --- |
| 分けた形にするか | `--projects` | しない。端末で、引数に無く、設定のファイルも無ければ、訊く（1 つのフォルダか、分けるか） |
| フロントのフォルダの名前（1 つ以上。並べれば 2 つ以上） | `--frontend a,b` | `frontend` |
| バックエンドのフォルダの名前 | `--backend-dir <名前>` | `backend` |
| 約束のフォルダの名前 | `--contract <名前>` | `usecase-contract` |
| 言語 | `--lang` | `ja` |
| Java のパッケージの根 | `--base-package` | 無い（要る。端末では訊く） |

- 名前は、親の直下のフォルダの名前 1 つ（`/`、`..`、空、同じ名前の重なりは、使い方の誤り 2）。端末では、引数に無い名前を訊く（既定を見せる）。端末でなければ、既定。
- バックエンドは、Java に決まる。`--backend java` は、書いてもよい。`--backend typescript` と一緒は、誤り 2。
- `--frontend`、`--backend-dir`、`--contract` を、`--projects` なしで書いたら、誤り 2。
- **`--example` は、`--projects` と一緒には、まだ書けない**（誤り 2。「まだ」と言う。見本は、あとで）。
- 設定のファイルがもうあるとき: `projects` があれば、名前・言語・パッケージは設定から読む（引数は使わない。`--projects` は、無くてもよい）。`projects` が無い設定に `--projects` を付けたら、誤り 2（今あるプロダクトを分けるのは、手順書の仕事）。
- 流したフォルダに `package.json` が要る（今と同じ。無ければ 2）。

### 13.2 置くもの

| 置き場 | 置くもの |
| --- | --- |
| 親 | `package.json` に依存を足す（`@robustive/robustive-ts`、`typescript`、`vitest`。`scripts.test` は足さない）。`robustive.config.ts`。ドメインの規約の写し。`CLAUDE.md` の節（コーディネーター）。スキル `robustive` |
| 約束の根 | `src/domain/actors/index.ts`、`src/domain/usecases/index.ts`、`directive.ts`、`requirements.generated.ts`、**`endpoints.ts`（`Endpoints` の型の土台。7 節）**、フォルダ `src/domain/usecases/` |
| フロントの根（1 つずつ） | `tsconfig.json`（`include` に、自分の `src` と、隣の約束の根の `src`）。土台（今の `init --backend java` が `src/implementation` の下に置くもの。`shared/endpoints.ts` は、`Endpoints` の型を約束の根から読み込み、`WithEndpoints` などを持つ）。実装の規約の写し。`CLAUDE.md` の節（フロント）。スキル `robustive-frontend` |
| バックエンドの根 | フォルダ。Java の規約の写し。`CLAUDE.md` の節（バックエンド）。スキル `robustive-backend`。Java 版の Usecase API、アクターのクラス、Gradle の設定（[java-usecase-api.md](java-usecase-api.md)。2026-12-25 から。前は、作らなかった）。定義が 0 個なら、0 個の形の Java の生成物も作る（中立の形は、約束の根に） |

- フォルダは、無ければ作る。**`git init` は、しない**（人が行う）。子のフォルダの `package.json` は、作らない・触らない。
- **依存は、親に 1 つだけ**（約束の根もフロントも、上へ辿って、親の `node_modules` の `@robustive/robustive-ts` を読む。フロントに別に入れると、2 つの写しになり、型が合わなくなる。終わりの `[INFO]` と README に、そう書く）。
- 土台の読み込みは、相対の道（フロントから約束の根へは、フォルダの名前の入った、本当の相対の道）。
- 規約の写し、節、スキルは、9 節のとおり（`rules sync` と同じ中身。`init` のあとの `rules check` は 0）。

### 13.3 設定のファイル

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  projects: { frontend: "frontend", backend: "backend", contract: "usecase-contract" },
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" } },
  code: { backend: "java", java: { basePackage: "app" } },
  rules: {}
})
```

- 道（`usecases`、`source`、`project`、`out`、`rules.paths`）は、書かない（3 節と 9.1 節の既定に任せる）。`language: "en"` は、今と同じ。
- フロントの根に `tsconfig.json` がもうあるとき（Vite のスケルトンなど）は、触らずに、終わりに `[INFO]: <フロント>/tsconfig.json exists; make sure its "include" (or that of a tsconfig it references) covers <約束の根>/src` と言う。
- **フロントが 2 つ以上のとき**は、物の形で、どのフロントにも、土台のアクターの種別の全部を並べる（`{ "user-frontend": ["nobody", "authenticatedUser"], "admin-frontend": ["nobody", "authenticatedUser"] }`）。設定を作ったときに、終わりの `[INFO]` で、「フロントごとの種別に直す」と言う（種別を分けるのは、プロダクトの仕事。8 節）。**定義を置くまでの仮置き**: 並べた種別は、設定の表にあるので、そのままでも誤りにならない（6 節）。ただし、どのフロントも、同じ種別のユースケースを自分のものと見るので、定義を足す前に、種別を直す。

### 13.4 言う文と、確かめ

- 言う文は、今の `init` と同じ形で、1 つの並び（道は、流したフォルダから見た道）。順は、親 → 約束の根 → フロント（設定の順） → バックエンド。
- 終わりの `[INFO]`: 依存を入れる命令（今と同じ）、依存は親に 1 つだけ、道具は git を流さない（親で `git init`。フロントとバックエンドは、別のリポジトリにして、親のサブモジュールに）、（2 つ以上なら）種別を直す。
- `init --projects` → 依存を入れる → フロントの型の検査が通る、`rules check` が 0、2 度めの `init` が全部 `[exists]`。**`check` も、`init` の直後から 0**（2026-12-25 から。`init` が、0 個の形の中立の形と Java の生成物も作る。[java-usecase-api.md](java-usecase-api.md) の 8 節。前は、`scaffold` を 1 度流したあとだった: 中立の形と Java の生成物を作るのは `scaffold`。1 つのフォルダの `init --backend java` と同じ）。
- 端末で流す `--projects` の無い `init` は、言語のあとに「分けるか」を 1 つ訊く（既定は、分けない。`--backend typescript`、`--example`、設定のファイルのどれかがあれば、訊かない）。

## 14. リポジトリを分けたときの観点（確かめの表）

ユーザーと整理した観点（2026-12-25）。前提: 親（設定、定義 `usecase-contract/`、図、依存のロック）、フロント（1 つずつ）、バックエンドは、別のリポジトリ。約束のフォルダは、親のリポジトリの中（ユーザーの決定。フロントの CI が取りに行くリポジトリが、親 1 つで済む。定義と設定が、同じコミットにそろう。道具は、変えない。不都合が出れば、別のリポジトリ）。**親は、フロントとバックエンドを、git のサブモジュールで持つ**（ユーザーの決定。2026-12-25）。合う組（どの定義の版と、どのフロント・バックエンドの版か）が、親のコミットに残る。親で開いたエージェントの検索で、子のファイルが見える（試した: 親の `.gitignore` で外すと、Claude Code に付いている検索 `rg` は、親から子のファイルを見つけない。サブモジュールなら見つける）。`clone --recurse-submodules` の 1 度で、並びがそろう。弱い所: 子を進めるたびに、親でも番号を進めるコミットが要る。**道具は、git を呼ばない**（`init` は、サブモジュールを作らない。終わりの `[INFO]` と README で、手順を言う: 親で `git init`、子は `git submodule add <URL> <フォルダ>`。もうあるフォルダに `init` が置いたものは、子のリポジトリに入れる）。

| 観点 | 今の状態 |
| --- | --- |
| 1. またがる robustive 駆動開発（手元） | できる（見本で流した） |
| 2. 個別の単体の試験（手元） | フロントは vitest が通る。Java は `backend/` だけで、コンパイルと試験ができる（Gradle の設定は、`init` が置く。2026-12-25 から） |
| 3. 規約と `CLAUDE.md` の重なり | 置き方では重ならない（9 節）。Claude Code の読まれ方は、対話で確かめていない |
| 4. フロント + バックエンドの e2e（手元） | Java の入口のサーバ（Java 版の `usecaseApi` と Spring Boot の入口、Gradle の設定）は、`init` が置く（ユーザーの決定。2026-12-25。[java-usecase-api.md](java-usecase-api.md)。スクラッチの試作で、フロントの `fetch` の届け口から、動いている Java まで、1 往復を通した）。フロントの届け口（`httpBackendPort.ts`）も、`init` が置く（ユーザーの決定。2026-12-25）。起動の手順と、e2e の試験（ブラウザ）は、プロダクト |
| 5. リポジトリごとの CI | 手元の bare リポジトリで、並びを通した（GitHub Actions そのものは、流していない）。バックエンド: 自分だけを clone して、Gradle の試験が通る（親も約束も要らない）。フロント: 親（サブモジュールなし）と自分を clone → 親とフロントで `npm ci` → 型の検査・`vite build`・vitest が通る。道具の `check --project` は、全部の子が要る（親をサブモジュールごと取り出し、自分のサブモジュールだけ、確かめるコミットへ移せば通る） |
| 6. リポジトリごとのデプロイ | 5 と同じ（フロントのビルドに、定義が要る） |
| 7. 版の合わせ方（どのフロントの版が、どの定義の版と合うか） | 親のコミットが、サブモジュールの番号で持つ |
| 8. またがる変更の出し方（定義を変えると、`scaffold` が親・フロント・バックエンドに書く） | **定義を先に出す**（ユーザーの決定。2026-12-26。観点 10）: 親で、定義・中立の形・約束の根の表と入口の型・図を、枝にして先に push（マージは、まだ）。`scaffold` が子に書いたものは、子の同じ名前の枝に。子は、どちらが先でもよい順で PR。子が両方マージされたら、親の枝で、サブモジュールの番号を進め、引数なしの `check` を流して、親をマージ（子の push 忘れは、`git push --recurse-submodules=check` が断る）。前に通した順は「子を先に push → 親で 1 つのコミット」（2026-12-25。コミットと push は通る。子の CI の `check` が、古い定義に当たって落ちる） |
| 9. デプロイ後の食い違い（フロントとバックエンドが、違う版の定義で動く） | 道具は、見ない（ユーザーの決定。2026-12-25）。README に、出す順を書く: バックエンドを先に出す。定義は、足すだけにする。消す・名前を変えるときは、2 度に分ける（フロントが使わなくなった版を出してから、バックエンドで消す）。比べた案: 約束の指紋を生成物に出す（定義を足すだけでも指紋が変わり、合っているのに違うと出る。フロントに、毎回作り直すファイルが増える）、比べる所も道具が持つ（届け方を道具が持つことが前提。観点 4） |
| 10. `check` を、どこの CI で流すか | **子の CI で流す**（ユーザーの決定。2026-12-25。「実装 → PR → マージをするのは、子のリポジトリがメイン。親の CI は、意味が薄い」）。親をサブモジュールごと取り出し、自分のフォルダだけ PR のコミットに移して、`check --project <名前>`。子の CI が、親と、ほかの子を読む権限（非公開ならトークン）に依る。比べる相手は、親が指す、ほかの子のコミット（そこが合わないと、自分の PR も 1）。親の CI は、すすめない（手元では、親から流す）。**相手の側の遅れで落ちないよう、`check --project` の終わりの番号を、その側の検査だけで決める**（10.1 節。2026-12-26）。**定義を先に出す**: 親で、定義の変更（定義、`scenes.json`、約束の根の表と入口の型、図）を枝にして先に push し、子の CI は、親の、PR と同じ名前の枝を取り出す（無ければ `main`）。`scaffold` が子に書いたものは、それぞれの子の枝に入れる。親のマージ（番号を進める）は最後で、そこで、引数なしの `check`。フロントの並びは、手元の bare リポジトリで通した。バックエンドは、並んだフォルダで `check --project backend` を流しただけ。CI の設定の見本は、置かない（GitHub Actions と、トークンを、流して確かめていない） |
| 11. 親で開いたエージェントの検索で、子のファイルが見えるか | サブモジュールなら見える（`rg` で試した）。`.gitignore` で外すと、見えない |
| 12. 新しい人の立ち上げ（決まった並びに clone する手順） | `git clone --recurse-submodules <親>` → 親とフロントで依存を入れる → `check` が 0（通した）。子は、ブランチから外れた HEAD で取り出されるので、コミットの前に `git switch`。手順は README に |

依存の置き場は、親の `package.json` に 1 つ（13.2 節）。Vite 8 で、開発サーバもビルドも、`vite.config` を足さずに通った。フロントにも `@robustive/robustive-ts` を入れると、写しが 2 つになり、ビルドと試験でだけクラスが別物になる（型の検査は通る。開発サーバでは 1 つになる）。足すなら、`vite.config` に `resolve: { dedupe: ["@robustive/robustive-ts"] }`。
