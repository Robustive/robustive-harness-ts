# プロジェクトを分けた形（`projects`）

最終更新: 2026-12-25（12 節: behavior の雛形の、バックエンドで動くシーンは RunsInBackend）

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
- 同じ種別を、2 つのフロントに並べてよい（道具は、止めない）。どのフロントにも並ばない種別は、フロントを持たないアクター（バックエンドの中で動くエージェント、タイマーなど）。どの定義の `authorizations` にも無い種別を書いたら、`check` と `scaffold` が、名指しで言って 1。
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
- **フロントの名前**: そのフロントの流れだけを流す（フロントが 2 つ以上なら、`--env <名前>` と同じ流れ。1 つなら、いつもの流れ）。`[pending]` の行は、**そのフロントの根の下のファイルのものだけ**を出し、数の行の `[pending]` も、その数。ほかは、いつもの `check` と同じ（違いの行、警告、符号）。
- **バックエンドの名前**: 検査は、全部を流す（終わりの符号は、いつもの `check` と同じ）。出すのは、
  - 見出し `# backend: <名前>`。
  - ドメインの木（定義の順）で、ユースケースごとに 1 度、**バックエンドの根の下のファイルの `[pending]` の行だけ**（フロントが 2 つ以上で、同じユースケースが 2 つの流れに出ても、1 度）。`[pending]` の無いユースケースは、出さない。図の違いの行は、出さない。
  - 数の行 `[pending] <数>`。
  - 中立の形と Java の層の行（`[ok]: …` か、古さの知らせ）と、Java の規約の写し・バックエンドの節・スキルの古さ。
  - 符号が 0 でなく、その理由が、上に出したものの中に無いとき（図の違いなど）は、終わりに 1 行: `[INFO]: check found problems outside this project; run \`robustive check\` in the folder of robustive.config.ts`。
- どのフォルダから流しても、同じ中身（道は、流したフォルダから見た道）。

## 11. 段 1 の残りを、ここで直す

- **`environments` があるとき、`source` の既定（`<f>/src`）を足さない**（environment の `source` は、頭の `source` に足されるので、既定があると、ほかの組の `Views` が先に見つかる）。`environments` を書き、頭の `source` を書かなければ、頭の `source` は空。
- **どのユースケースにも当たらない `<名前>.endpoints.ts`**（`<usecases>/<ドメイン>/` の下。ファイルの名前を間違えると、入口が黙って消える）は、中立の形の読みの誤り（今ある、当たらない behavior のファイルの誤りと、同じ扱いと文の調子）。

## 12. behavior の雛形の、バックエンドで動くシーン（`RunsInBackend`）

ユーザーの決定（2026-12-25）。`projects` を書いた形（バックエンドは Java）だけ。`projects` を書かない形は、1 バイトも変えない。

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
