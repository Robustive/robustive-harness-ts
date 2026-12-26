# 設定のファイルの読み方の細かい所

最終更新: 2026-12-26（subjects.actors の表の値に、物 { name, signsInAs } も書ける）

正は [SPEC](../SPEC.md) の 8.2 節（細かい所は、案）。ここは、その手順と場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/021](../decisions/021-exception-entry-and-config-file.md)。見本は [examples/app/robustive.config.ts](../../examples/app/robustive.config.ts)。

## 欄の一覧（SPEC の 8.2 節）

| 欄 | 中身 | 当たる引数 |
| --- | --- | --- |
| `language` | 言語（SPEC の 8.10 節）。`"ja"`（既定）か `"en"`。省ける。`init` が書き、`init` の書くアクターの名前と、`CLAUDE.md` の robustive の節（[init.md](init.md) の 8 節）、定義のための規約の写しと、スキルの写し（[rules.md](rules.md) の 6 節）の言語を決める。`scaffold` の出すものの注釈と置き物の文（TypeScript の雛形、振る舞いの試験の骨組み、登録の表の頭の行と注釈、Java の生成物と骨組みの注釈。[scaffold-typescript.md](scaffold-typescript.md) の 4.1 節、[scaffold-java.md](scaffold-java.md) の 5.1 節）の言語も決める（印の文字 `NotImplementedYet: …`、シーンの名前、型の名前は、変えない）。途中で変えると、登録の表と Java の生成物は、`check` が古いと言い、`scaffold` で作り直る。もうある雛形と骨組みは、書き換えない。ほかの値は、使い方の誤り（2） | （引数は無い） |
| `usecases` | 定義のある所。フォルダか、ファイルの並び（1 節）。`projects` を書かなければ、必須 | Scenes のファイル、`--out`、`--root` |
| `out` | 図を出すフォルダ（`projects` を書かなければ、必須） | `--out`（ドメインがあれば `--root`） |
| `source` | behavior、choreography、画面のコードのフォルダかファイル | `--source` |
| `project` | 使う側の `tsconfig.json` | `--project` |
| `entries` | 画面の外の入口（SPEC の 4.4.1 節）。`{ boundary, actor, files }` の並び | `--entry` |
| `maxWidth`、`trigger`、`navigate`、`views` | 同じ名前の引数と同じ | `--max-width` など |
| `rules` | 規約の写し先と、`paths:` の指定（SPEC の 8.3 節、8.10 節。[rules.md](rules.md) の 2 節、6 節。`projects` を書いた形では [projects.md](projects.md) の 9 節: 写し先は役目ごとの根で、`rules.out` は書けない）。`paths` の鍵は `typescript`（実装の規約。書かなければ、`paths:` 無し。`init` は `src/implementation` と `src/presentation` の `.ts`、どこにあっても `.tsx` と `.vue` を書く）、`java`、`definitions`（定義のための規約 = ドメイン `src/domain` と、リポジトリの実装 `src/dependencies` の規約。書かなければ、`usecases` から決める。`init` は `src/domain/**/*.ts` と `src/dependencies/**/*.ts` を書く） | （引数は無い） |
| `architecture` | プロダクトの作り（SPEC の 4.10 節）。`"client-server"` か `"standalone"`。省ける（`"standalone"`）。システムのシーンの主語の書き方を決める。`code.backend` が `"java"` なら、`"client-server"` と書く（違えば、使い方の誤り 2） | （引数は無い） |
| `subjects` | 主語の一覧に足すもの（SPEC の 4.10 節）。`{ actors, frontend, backend, system }`（どれも、文字の並び。省ける。`actors` は、アクターの鍵 → 名前の表でも書ける。表の値は、名前のほかに、物 `{ name, signsInAs? }` でもよい（サインインする前とあと。[authorizations.md](authorizations.md) の 7 節）。4.12.1 節。下の subjects の節） | （引数は無い） |
| `code` | 雛形の置き場と、バックエンドの言語と、雛形の読み込みの書き方（SPEC の 8.6 節、8.7 節。5 節）。省ける（既定の道を使う。バックエンドは TypeScript。読み込みは相対の道） | （引数は無い） |
| `environments` | 画面のまとまり（Web、スマホなど）ごとの、図の読み方（下の environment の節）。省ける | `--env`（1 つだけを流す） |
| `projects` | プロジェクトを分けた形の、3 つの根（SPEC の 8.11 節）。`{ frontend, backend, contract }`。`frontend` は、文字 1 つか、フロントが 2 つ以上なら、フロントの根 → そのフロントのアクターの種別の並びの物（`{ "user-frontend": ["userGuest", "user"], "admin-frontend": ["adminGuest", "admin"] }`。[projects.md](projects.md) の 8 節）。省ける。書けば、`usecases` と `out` を含め、省いた欄の既定の道が、根から決まる。`code.backend` が `"java"` のときだけ。欄の読み方、既定の道、生成物の中の道、根が無いときは [projects.md](projects.md) | （引数は無い） |

- `robustive visualize`、`robustive check` を、引数なしで流せる（プロダクトの `package.json` は、`"gen:diagram": "robustive visualize"`、`"check": "robustive check"` と書くだけ）。

## 1. `usecases` の読み方

- **フォルダのとき**: 直下の `.ts` のうち、定義（`<名前>Scenes` の型）のあるものを、`out` に出す。直下のフォルダ（1 段だけ）は、**ドメイン**: その直下の `.ts` のうち、定義のあるものを、`out/<ドメイン>` に出し、`out` に、全体の目次を書く（ドメインごとに `--out` と `--root` を渡して流すのと同じ）。定義の無いファイル（`index.ts` など）は、黙って飛ばす。並びは、名前の符号の順（D-5）。
- **ファイルの並びのとき**: その全部を、`out` に出す（定義の無いファイルは、誤り）。
- **一覧と指示の型の置き場**: フォルダのとき、`init` は、その直下に、ユースケースの一覧（`index.ts`。`R`）、指示の型（`directive.ts`）、登録の表（`requirements.generated.ts`）を置く（無いときだけ。SPEC 8.10 節）。`scaffold` の雛形は、`R` と指示の型を、このフォルダから読み込む（相対の道のとき。[scaffold-typescript.md](scaffold-typescript.md) の 0.1 節）。ファイルの並びのときは、既定の置き場（`src/domain/usecases`）から読み込む。
- 道は、**設定のファイルのあるフォルダから見たもの**。

## 2. 読み込み

- 設定のファイルは、実行して読む（プロダクトのコードは、読むだけで実行しない — D-7 — が、設定は別）。依存している `typescript` で、JavaScript に直してから、読み込む（依存は、足さない）。
- `defineConfig` は、値をそのまま返すだけ（型の検査のため）。
- **設定のファイルからの import は、`@robustive/robustive-harness-ts` からのものだけ**（ほかのファイルやパッケージの import は、初めの版では、誤りにする）。
- 探し方: 流したフォルダの `robustive.config.ts`。`--config <ファイル>` で、場所を渡せる。
- パッケージは、`defineConfig` と、設定の型を、外へ出す（`package.json` の `exports`。`bin` は、今のまま）。

## 3. 引数との関係

- 設定のファイルがあり、Scenes のファイルを渡さなければ、設定の全部を流す。
- 設定のファイルがあり、Scenes のファイルを渡せば、**そのユースケースだけ**を流す（出力先などは、設定から決まる。設定の `usecases` に無いファイルは、誤り）。
- 設定のファイルがあるとき、一緒に渡せる引数は、Scenes のファイルと `--config`、それに、命令ごとの引数だけ。ほかの引数（`--out`、`--source` など）を渡したら、使い方の誤り（2）にする（どちらが効くかで、迷わせない）。命令ごとの一覧は、SPEC の 8.5 節:
  - `visualize`: Scenes のファイルと `--config`。
  - `update`: それに `--relayout` と `--accept-regressed`。
  - `check`: Scenes のファイル、`--config`、`--strict`。
- 設定のファイルが無ければ、引数だけで動く。
- **同じ意味の引数で流したときと、図も、目次も、1 バイトも違わない**（D-5）。

## 4. 誤り

- 知らない欄、型の違う値、必須の欄（`usecases`、`out`。`projects` を書けば、省ける）の不足は、使い方の誤り（2）。どの欄かを言う。

## 5. `code`（雛形の置き場）

`robustive scaffold`（SPEC の 8.6 節）が、雛形を置くフォルダ。欄も、`code` そのものも、省ける（省いた欄は、既定の道）。ほかの命令は、読まない（確かめるだけ）。

```ts
code: {
  behaviors: "src/implementation/shared/behaviors", // behavior（<d>/<u>.behavior.ts）
  backendChoreographies: "src/implementation/backend/choreographies", // バックエンドの choreography（<d>/<u>.choreography.ts）
  frontendChoreographies: "src/implementation/frontend-shared/choreographies", // フロントの choreography
  tests: { backend: "src/implementation/test/backend", frontend: "src/implementation/test/frontend-shared" }, // か "beside"
  imports: "relative" // か "alias"（雛形の読み込みの書き方。5.2）
}
```

- 道は、設定のファイルのあるフォルダから見たもの。
- `tests` は、フォルダの組（`{ backend, frontend }`。どちらも省ける）か、`"beside"`（choreography の隣の `<u>.choreography.spec.ts`）。
- `backendApi`（バックエンドの口。ファイルかフォルダ）と `actorResolver`（要求から、アクターを決める所のファイル）は、`CLAUDE.md` の節の「フォルダの形」の表のためだけの欄（SPEC の 8.10 節。[init.md](init.md) の 8 節）。雛形は、使わない。どちらも省ける（空でない文字）。道があるかは、確かめない。
- 知らない欄（`code.x`、`code.tests.x`）、型の違う値（空の文字を含む。`tests` の、`"beside"` でない文字）は、ほかの欄と同じに、使い方の誤り（2）。どの欄かを言う。

### 5.1 バックエンドが Java のとき（`code.backend`、`code.definitions`、`code.java`）

SPEC の 8.7 節。細かい所は [scaffold-java.md](scaffold-java.md)。

```ts
code: {
  backend: "java", // 既定は "typescript"
  definitions: {
    requirements: "src/domain/usecases/index.ts", // requirements（ユースケースの一覧）
    directive: "src/domain/usecases/directive.ts", // 指示の型
    authorization: "src/domain/actors/usecaseAuthorization.ts" // ActorKind と USECASE_AUTHORIZATION
  },
  java: {
    contract: "contract/scenes.json", // 中立の形
    basePackage: "prototype", // プロダクトのパッケージの根
    runtimePackage: "robustive", // 実行の仕組みのパッケージ
    domainGenerated: "java/domain/src/generated/java", // 道具が持つ層（domain）
    domainMain: "java/domain/src/main/java", // 手で書く層（証拠の型の、手書きのクラスの骨組み。SPEC 8.7.1 節）
    implementationGenerated: "java/implementation/src/generated/java", // 道具が持つ層（implementation）
    implementationMain: "java/implementation/src/main/java", // 手で書く層（振る舞いの骨組み）
    implementationTest: "java/implementation/src/test/java" // 手で書く層（試験の骨組み）
  }
}
```

- どの欄も省ける（省けば、上の既定）。道は、設定のファイルのあるフォルダから見たもの。
- `backend` は `"typescript"` か `"java"`。ほかの値は、使い方の誤り（2）。
- `backend` が `"java"` で、`project`（`tsconfig.json`）が無ければ、使い方の誤り（2）（引数の型を、型の検査器で辿るため）。
- 知らない欄（`code.definitions.x`、`code.java.x`）、型の違う値（空の文字を含む）は、使い方の誤り（2）。`basePackage` と `runtimePackage` は、点で区切った Java の識別子（ASCII）で、予約の語を含まないこと（違えば 2）。
- `backend` が `"typescript"` のときも、`definitions` と `java` は書ける（確かめるだけで、使わない）。
- `scaffold` と `check` が使う。`visualize` と `update` は、使わない（確かめるだけ）。
- Java の側は、`code.behaviors`（入口の型を読む behavior の置き場）も使う。`code.backendChoreographies` と `code.tests.backend` は、使わない（作らない）。

### 5.2 雛形の読み込みの書き方（`code.imports`。SPEC の 8.6 節）

- `"relative"`（既定）: 雛形（behavior、2 つの choreography、振る舞いの試験の骨組み、バックエンドが Java のときのフロントの試験の骨組み）は、ほかのファイルを、出すファイルの置き場からの相対の道で読み込む（細かい所は [scaffold-typescript.md](scaffold-typescript.md) の 0.1 節）。
- `"alias"`: prototype-boilerplate の別名（`@domain/…`、`@shared/…`、`@frontend-shared/…`）で読み込む（前の形。1 バイトも同じ）。
- ほかの値は、使い方の誤り（2）。`scaffold` だけが使う（ほかの命令は、確かめるだけ）。
- 別名ごとの根（`@domain` → `src/domain` など）は、今は固定の既定（設定の欄は、作らない）。

## 6. 作りで決めた細かい所（案）

- `usecases` のフォルダの直下に、定義のあるファイルと、ドメインのフォルダの、両方があれば、誤り（2）（直下の図の目次と、全体の目次が、同じファイルになるため）。
- **定義のあるファイルが 1 つも無いとき**（`usecases` がフォルダで、その下に定義が無い。`init` の直後など）: `visualize` と `update` は、標準出力に `[INFO]: no use case definitions yet (<usecases の道>)` と言い、図を作らずに 0（ユーザーの決定。2026-12-24。前は、誤り（2）。`init` の直後に流しても、止まらないように）。`scaffold` は、同じ 1 行を頭に言い、空の登録の表を作って 0（[registration-tables.md](registration-tables.md) の 1 節）。`check` は、止めずに、標準出力に `[INFO]: no use case definitions yet (<usecases の道>)` と言い、図の比べを流さずに、定義が無くてもできる検査（規約の写し、`CLAUDE.md` の節、登録の表、バックエンドが Java なら中立の形と Java の層）を流して、その結果の符号で終える（何も悪くなければ 0。[check.md](check.md) の 4 節）。図を読まないので、画面の一覧（`Views`）が無い、という警告も出ない。Scenes のファイルを渡したら、どの命令も、使い方の誤り（2。`usecases` に無いファイル）。
- `index.ts` も、定義があれば、読む（名前では、飛ばさない。Inspector の `profile/index.ts` には、`ProfileScenes` の定義があり、今のスクリプトは、名前で飛ばしている）。
- `source` と、`entries` の `files` は、文字の並びだけ（文字 1 つは、型の違い）。
- 設定のファイルが読めない（`--config` のファイルが無い、構文の誤り、実行中の例外、`export default` が無い、ほかの import）のも、使い方の誤り（2）。
- 読み込みは、プロダクトのフォルダに、一時のファイルを書かない。`@robustive/robustive-harness-ts` の import は、読み込む前に、`defineConfig` の差し込みに置き換える（プロダクトに、パッケージが入っていなくても、読める。パッケージの名前は、自分の `package.json` から取る）。

## environment（SPEC の 8.2.1 節）

- **environment に書ける欄**は、図を読むためのものだけ: `source`、`entries`（どちらも、頭の欄に**足す**）、`views`、`trigger`、`navigate`（頭の欄の代わりに使う）、`exclude`。ほかの欄は、使い方の誤り（2）。`usecases`、`project`、`out`、`maxWidth`、`rules`、`subjects`、`code` は、頭だけ。
- **名前**: `environments` の鍵。小文字の英字で始まり、小文字の英字、数字、`-` だけ（フォルダの名前になる）。1 つ以上。空の `environments: {}` は、使い方の誤り（2）。
- **読むもの**（environment `e` の図）: `source` は、頭の `source` のあとに `e.source` を続けたもの。`entries` も同じ。`views`、`trigger`、`navigate` は、`e` にあればそれ、無ければ頭のもの（それも無ければ、既定）。`project`、`maxWidth`、主語、Java の振る舞いの読み（`code.backend` が `"java"` のとき）は、頭のものを、どの environment でも使う。
- **`exclude`**: この environment の図に出さないもの。**書かなければ、全部が出る**（ユースケースを足したとき、何もしなくても、全部の environment に出る）。文字の並び。`"<ドメイン>"` は、そのドメインの全部。`"<ドメイン>/<ユースケース>"` は、その 1 つ（ユースケースの名前は、定義のファイルの名前から拡張子を除いたもの。ドメインの無いユースケースは、名前だけ）。定義に無いドメイン、ユースケース、同じものを 2 度書くことは、使い方の誤り（2。どれかを言う）。全部を外した environment も、誤り。
- **出し先**: environment `e` の根は `<out>/<e>`。その下は、environment の無い設定で `out` を `<out>/<e>` にしたときと、1 バイトも違わない（ドメインのフォルダ、フォルダの目次、全体の目次。`diagrams/web/messaging/…`、全体の目次は `diagrams/web/README.md`）。外したユースケースの図は、作らず、もうあれば、余る図として扱う（今ある決まりのまま）。
- **まとめの目次**（`<out>/README.md`）: 1 行めは、道具が作った印（フォルダの目次と同じ形の注釈）。見出し `# ロバストネス図` と、environment ごとの 1 行 `- [<名前>](<名前>/README.md)`（設定に書いた順）。日時などは、書かない（同じ設定から、1 バイトも違わない）。`visualize` と `update` が書く（`--env` で 1 つだけを流したときも、全部の environment を並べる）。`check` は、違えば知らせ（落とさない。`--strict` は 1）。
- **命令**: `visualize`、`update`、`check` は、全部の environment を、設定に書いた順に流す。environment ごとに、見出しの 1 行（`# environment: <名前>`）を出してから、今までの出力を出す（`visualize` は、environment ごとの木と数の行。[visualize-update-check.md](visualize-update-check.md) の 1.1。`update` と `check` も、environment ごとに、ドメインごとの木と、数の行を 1 度。[check.md](check.md) の 3 節）。見出しは、`scaffold` の `# backend: Java` と同じ形で、見出しのあとに空行を 1 つ。2 つめからの見出しは、前にも空行を 1 つ。3 つの命令とも同じ。終わりの符号は、いちばん大きいもの。1 つが誤りで止まっても、残りを流す（`update` の、端末での「書く前に訊く」は、environment ごと）。`--env <名前>` は、1 つだけ（設定に無い名前、`environments` の無い設定での `--env` は、使い方の誤り 2）。Scenes のファイルを渡したときは、そのユースケースを、外していない environment の全部で流す。
- **`scaffold`、`rules sync`、`rules check`**: environment を見ない（頭の欄だけ。`--env` を渡せば、使い方の誤り 2）。`check` が見る、規約の写しと、中立の形と Java の生成物は、1 回だけ見る（environment ごとに繰り返さない）。
- **移すとき**: `environments` を足す前に `<out>` の直下にあった図と目次は、道具は消さない。人が消す（`<out>/README.md` は、まとめの目次に置き換わる）。
- **作りで決めた細かい所（案）**:
  - まとめの目次は、全部の environment を流したあとに書く。`<out>` に、印の無い `README.md` があれば、書き換えずに警告する（全体の目次と同じ）。`check` の知らせは、`no environments table of contents`／`the environments table of contents differs from the environments in the config`。端末の `update` で、全部の environment の書き換えを断ったときは、まとめの目次も書かない。
  - `exclude` に、`"account"` と `"account/signIn"` を両方書くのは、通す（同じ文字の 2 度書きだけが、誤り）。定義に無い名前と、全部を外すことの検査は、`--env` で 1 つだけを流すときも、全部の environment に行う。
  - Scenes のファイルを渡し、それを外してある environment は、見出しも出さずに飛ばす。流す environment が 1 つも残らなければ、使い方の誤り（2）。
  - 頭だけの欄を environment に書いたら、`environments.<名前>.<欄> cannot be written in an environment` と言う（知らない欄とは、分ける）。
  - `--env` は 1 回だけ（`--env=<名前>` の形も読む）。
  - `check --strict` の「まだ書いていない」の数は、environment ごとに数えて足す（共通の層の印は、environment の数だけ重なる）。

## subjects（SPEC の 4.10 節、4.12.1 節）

主語の一覧と、アクターの名前。どの欄も省ける。書いた主語は、既定の一覧に足される。

```ts
subjects: {
  actors: { member: "会員", librarian: "司書", scheduler: "タイマー" }, // か ["エージェント", "PMO"]
  frontend: [],
  backend: [],
  system: []
}
```

- `frontend`、`backend`、`system` は、主語の並び（文字の配列）。
- `actors` は、主語の並びか、**`static authorizations` の鍵 → 名前の表**。
  - 表の名前は、図のアクターの名前になる（鍵 `member` のアクターは `会員`。表に無い鍵は、鍵のまま。2 人以上なら ` / ` でつなぐ）。
  - 表の名前は、並びで書いたときと同じに、アクターの主語にも足される（`会員は…` と書ける）。足す順は、表に書いた順。
  - 既定の主語（`ユーザ`、`サービス`）は、どの鍵とも結び付けない。名前に、既定の主語と同じ文字を書いてもよい（`authenticatedUser: "ユーザ"`。主語の一覧では、1 つにまとまる）。
  - 鍵の名前の表は、Scenario のクラスのある定義にだけ効く（図のアクターを、鍵から作るのは、中身を読めた `static authorizations` のある定義だけ）。
- **誤り**（使い方の誤り、2）:
  - `subjects` が物でない、知らない欄。
  - `frontend`、`backend`、`system` が文字の並びでない。`actors` が、文字の並びでも、物（表）でもない: `subjects.actors は、主語の並び（文字の配列）か、鍵 → 名前の表（{ member: "会員" }）`。
  - 表の鍵が識別子の形（`[A-Za-z_$][A-Za-z0-9_$]*`）でない: `subjects.actors の鍵「<鍵>」が、識別子の形でない（authorizations の鍵を書く）`。
  - 表の名前が、空か、文字でない: `subjects.actors.<鍵> は、空でない名前（文字）`。
  - 同じ名前を 2 つの鍵に書いた: `subjects.actors の名前「<名前>」が、2 つの鍵（<鍵>、<鍵>）にある`。
  - 同じ主語が、2 つの種類にある（表の名前を含めて。既定の一覧も含めて）: `主語「<主語>」が、2 つの種類（<種類>、<種類>）にある`。
