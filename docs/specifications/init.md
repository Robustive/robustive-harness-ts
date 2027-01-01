# `init`（robustive 駆動開発を始める）

最終更新: 2026-12-26（置く設定のアクターの行を、signsInAs つきの形に。signIn.generated.ts も置く）

正は [SPEC](../SPEC.md) の 8.10 節。ここは、引数、手順、置くファイルの形、言う文の細かい所（案）。決定と食い違ったら SPEC が正。

## 1. 引数

```
robustive init [--lang ja|en] [--backend typescript|java] [--base-package <Java のパッケージ>] [--example|--no-example]
```

- 流したフォルダを、プロダクトの根とする。`package.json` が無ければ、何も書かずに 2（`[ERROR]: package.json not found (run "npm init" or "yarn init" first)`）。
- 知らない引数、値の無い引数、`typescript`／`java` でない `--backend`、Java の識別子の並びでない `--base-package`、`--example` と `--no-example` の両方は、使い方の誤り（2）。
- `--base-package` は、バックエンドが Java のときだけ使う（TypeScript のときに渡したら、使い方の誤り）。
- `--projects`（と、`--frontend`、`--backend-dir`、`--contract`）は、プロジェクトを分けた形で始める（[projects.md](projects.md) の 13 節）。設定のファイルに `projects` があるときも、その形（引数に `--projects` が無くても）。ここから下は、`projects` の無い形のこと。

## 2. 訊くこと

標準入力と標準出力が、どちらも端末のときだけ訊く（`update` の「作り直すか」と同じ見分け）。引数で渡したものは、訊かない。端末でなければ、既定。

| 訊くこと | 訊く文 | 既定 | 訊かない場合 |
| --- | --- | --- | --- |
| 言語 | `Language? [ja/en] (ja)` | `ja` | `--lang` がある。設定のファイルがもうある（設定の `language` を使う。無ければ `ja`） |
| バックエンドの言語 | `Backend language? [typescript/java] (typescript)` | `typescript` | `--backend` がある。設定のファイルがもうある（設定の `code.backend` を使う） |
| Java のパッケージの根 | `Java base package? (e.g. com.example.app)` | 無い（端末でなく、引数も無ければ、使い方の誤り 2） | TypeScript。`--base-package` がある。設定のファイルがもうある |
| 見本のユースケース | `Add an example use case? [y/N]` | 置かない | `--example`／`--no-example` がある |

- 言語のあと、バックエンドの前に、分けるか（`Split into projects (frontend, backend, contract in their own folders)? [y/N]`。既定は分けない。答えは見本と同じ `y`／`n`）を訊く（[projects.md](projects.md) の 13.1 節）。`--projects`、`--backend typescript`、`--example` のどれかがあるか、設定のファイルがもうあれば、訊かない。分けると答えたら、そのあとは、projects.md の 13 節（フォルダの名前と、Java のパッケージの根を訊く）。
- 答えが読めない文字なら、同じ問いを、もう 1 度だけ訊く。2 度めも読めなければ、既定（Java のパッケージの根は、使い方の誤り 2）。
- 空の答えは、既定。
- 答えは、大文字と小文字を区別しない。バックエンドは `typescript`／`java` だけ。見本は `y`／`yes`／`n`／`no`。端末が閉じたときは、空の答えと同じ。
- Java のパッケージの根には既定が無いので、空の答えも、読めない答えに数える（2 度で、使い方の誤り 2: `no Java base package was given (e.g. com.example.app)`）。端末でなく、`--backend java` だけのときは `--backend java needs --base-package <Java package>`（2）。
- 設定のファイルがもうあるときは、`--lang`、`--backend`、`--base-package` を使わない（言語とバックエンドは、設定から読む）。
- 訊く前・書く前に見るもの: `package.json` が JSON として読めること、もうある設定が読めること、`CLAUDE.md` の印が壊れていないこと。どれかが悪ければ、何も書かずに止まる。

## 3. 手順（この順。どれも、何度流しても同じ結果）

1. **`package.json`**: 次が無ければ足す（`dependencies` にも `devDependencies` にも無いとき）。もうあれば、版を含めて触らない。
   - `dependencies` に `"@robustive/robustive-ts": "^1.5.0"`（道具が確かめている版の範囲。道具の中の定数）。
   - `devDependencies` に `"typescript": "^5.9.0"`。
   - `devDependencies` に `"vitest": "^5.1.0"`。
   - `scripts.test` が無いか、`npm init` の置き物（`echo \"Error: no test specified\" && exit 1`）なら、`"vitest run --passWithNoTests"` にする（見本を置かない `init` の直後は、試験が 1 つも無い。そこで落とさない）。ほかの中身なら、触らない。`scripts` が無ければ作る。足すときは、`scripts` の鍵を、名前の順に並べ直す。
   - 書くときは、足した欄の鍵を名前の順に並べ直し、ファイル全体を、元の字下げ（頭の字下げの幅を見る。分からなければ 2 つの空白）と、終わりの改行 1 つで書く。ほかの欄の順と中身は、変えない。JSON として読めなければ、書かずに 2。
2. **`tsconfig.json`**: 無ければ、小さいものを作る（4 節）。あれば、触らない。
3. **`robustive.config.ts`**: 無ければ作る（5 節）。あれば、触らない（バックエンドは、その設定から読む）。
4. **フォルダと、土台のファイル**: 無いものだけ作る（6 節）。
   - バックエンドが Java なら、続けて、Java の根に、Java 版の Usecase API、アクターのクラス、Gradle の設定を、無いものだけ置き、定義が 0 個なら、0 個の形の生成物（中立の形と、道具が持つ Java の層）を作る（[java-usecase-api.md](java-usecase-api.md)）。
5. **見本のユースケース**: 置く、と決まったときだけ。無いものだけ作る（7 節）。
6. **規約の写しと、スキル**: `rules sync` と同じ動き（[rules.md](rules.md) の 6 節、7 節）。実装の規約（`robustive-typescript.md`。Java なら `robustive-java.md` も）、定義の規約（`robustive-definitions.md`。設定の `language` の版）、スキル（`.claude/skills/robustive/` の `SKILL.md` と、手順 4 つ。設定の `language` の版。置き場は、設定のフォルダの下に固定）。
7. **`CLAUDE.md` の節**: 8 節。

外の命令（npm、yarn、pnpm）は、呼ばない。ネットワークは、使わない。

## 4. `tsconfig.json`（無いときだけ）

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src", "robustive.config.ts"]
}
```

`baseUrl` と `paths` は、書かない（TypeScript 7 が `baseUrl` を断る。土台のファイルも、`scaffold` の出す雛形も、相対の道で読み込む。SPEC 8.6 節）。`vitest.config.ts` も、作らない（別名が無いので、要らない）。

## 5. `robustive.config.ts`（無いときだけ）

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" } },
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

- 言語が `en` のときは、頭（`usecases` の前）に `language: "en"` を足し（`ja` は既定なので、書かない）、アクターの名前を `Guest`、`User` にする。
- `architecture` は、いつも `"client-server"`（土台が、フロントとバックエンドに分かれた作りのため）。

- `source` は `["src"]`（Vite のスケルトンの画面を、今の場所から読む。画面を動かさない）。
- `code` は、書かない（既定の置き場を使う。[config-file.md](config-file.md) の 5 節）。
- バックエンドが Java のときは、`code: { backend: "java", java: { basePackage: "<渡したパッケージ>" } }` を足し、`rules.paths` に `java: ["java/**/*.java"]` を足す。
- `rules.paths.definitions` には、リポジトリの実装の置き場 `src/dependencies` も並べる（証拠、Policy、リポジトリの決まりは、ドメインの規約にあるため。SPEC 8.10 節）。`init` は、`src/dependencies` のフォルダを作らない。もうある設定は、書き換えない。

## 6. フォルダと、土台のファイル（無いものだけ）

既定の置き場で、次を置く（中身は、段 3 で書く。注釈は、選んだ言語）。どれも、Robustive-ts の公開の型だけで書く。

| 道 | 役目 |
| --- | --- |
| `src/domain/actors/index.ts` | アクターの種別（`nobody`、`authenticatedUser`）とクラス、`Actor` |
| `src/domain/usecases/index.ts` | `R = new Robustive(requirements)` と、型（`DomainKeys`、`UsecaseKeys`、`Usecase`、`Scenes`、`Directive`） |
| `src/domain/usecases/directive.ts` | 指示の型（`responseWith`） |
| `src/domain/usecases/requirements.generated.ts` と、フロント・バックエンドの `choreographies.generated.ts` | 空の登録の表（`scaffold` が 0 個のときに作る文と、1 バイトも同じ。あとは `scaffold` が作り直す） |
| `src/implementation/shared/scenarioDelegate.ts` | behavior を Robustive-ts の delegate につなぐ（`Behavior`、`Scenario`、`Choreography`、`Mutation`） |
| `src/implementation/shared/handOverToBackend.ts` | フロントからバックエンドへの口の型（`BackendPort`）と、`notImplemented` |
| `src/implementation/shared/endpoints.ts` | バックエンドの入口の型（`Endpoints`、`WithEndpoints`、`EntryActor`）と、形の悪い値を断る `InvalidEntryValues`（SPEC 8.6 節）。宣言からアクターの型を絞る `entrypointsOf` と、種別の断り（`actorRefusalOf`、`entryRefusalOf`、`EntryRefused`。SPEC 8.10 節） |
| `src/implementation/frontend-shared/choreographies/context.ts` | フロントの choreography が受けるもの |
| `src/implementation/frontend-shared/handOverToBackend.ts`、`service.ts` | 口の実装と、フロントの `trigger` |
| `src/implementation/backend/usecaseApi.ts`、`dependencies.ts` | 要求を流す口と、バックエンドの依存の組み立て（バックエンドが TypeScript のときだけ） |
| `src/implementation/test/support/scenario.ts` | 振る舞いの試験の支え（バックエンドが TypeScript のときだけ） |

**バックエンドが Java のとき**は、上の「TypeScript のときだけ」の代わりに、フロントの土台に `src/implementation/frontend-shared/httpBackendPort.ts`（HTTP の届け口）を足し、Java の根に、Java 版の Usecase API、アクターのクラス、Gradle の設定を置き、0 個の形の生成物（中立の形と、道具が持つ Java の層）も作る（[java-usecase-api.md](java-usecase-api.md)。1 つのフォルダの形でも、分けた形でも）。

ユースケースが 0 個でも、型の検査が通ること（道具の試験 `test/initBase.test.ts` で、本物の Robustive-ts に当てて確かめる。`init` の作る `tsconfig.json` と、Vite のスケルトンに近い厳しい設定の両方）。

- 文は、道具の中に持つ（`src/core/initBase/`。言語・バックエンド・置き場を受ける純粋な関数）。空の登録の表は、`scaffold` の表を作る関数を呼んで作る（文は 1 か所）。
- 置き場のうち、設定で変わるのは、`usecases`（`index.ts`、`directive.ts`、表）、2 つの choreography の表、試験の支え。ほかは、既定の置き場に固定。土台どうしの読み込みは、実際の道から計算した相対の道。
- `backend/dependencies.ts` は、依存の無いユースケースを書かなくても、型が通る（雛形のままのユースケースは、書かずに済む。依存の項目を足したユースケースだけ、書き忘れると、型の検査が止める）。
- 試験の支えは、`run(usecase, actor, options?)` の `options.backendActor` で、バックエンドの側のアクターを、フロントと別にできる（権限で断られる道筋を、試験で流すため）。
- 入口の関数（SPEC 8.6 節）: `(raw, actor) => Promise<Context<Z>>`。`raw` は、確かめる前の値（`RawOf<E[K]>`）。`actor` の型は `EntryActor<T, C, K>`（Robustive-ts の `EntriesOf` と `AuthorizedKinds` で、宣言 T から、コース C のシーン K を始められる種別を引き、`Actor` をその種別に絞ったもの）。T は `WithEndpoints<B, Z, E, T>` の 4 つめの型引数（`typeof <クラス>.authorizations`）。バックエンドの委譲は、宣言の確かめ（Robustive-ts が、次の 1 歩より先に行う）を通ったアクターを、そのまま入口に渡す。入口の責務は、来た値の形のチェックだけ（権限は、確かめない）。
- 宣言で絞る部品（SPEC 8.10 節）: `entrypointsOf(XxxScenario).<コース>.<シーン>.canBeInteractedBy(actor)` は、型の述語で、`actor` を `EntryActor<T, コース, シーン>` と同じ型に絞る。実行時は、宣言（`authorizations`）を読み、アクターの種別が、そのコースの並びにそのシーンを持つかで答える。引けるのは、宣言に並んだシーンだけ（ほかの名前は、型の誤り。実行時の表にも無い）。シーンの本体は、絞れなければ `Promise.reject(entryRefusalOf(actor, <シーン>))` で断る。
- バックエンドの口の応答: 入口のシーンは 200。入口でないシーン（フロントのシーン、流れの途中のシーン、goals、コースの違う入口）は、だれが送っても 404。物でない値（`null`、配列、文字など）と、形の悪い値は 400。行き先の無い断りは 401。種別の断り（宣言でライブラリが断ったときと、シーンの本体が `EntryRefused` で断ったとき）は、`actorRefusalOf` の答え（だれでもない人は 401 `unauthorized`、ほかの種別は 403 `forbidden`）。
- 外から来た値: バックエンドの口は、`usecaseFrom` に渡す前に、フロントの渡す口は、応答の本文をゴールにする前に、`meta`、`scene`、`course`、`directive`、`__proto__`、`constructor`、`prototype` を捨てる（`shared/handOverToBackend.ts` の `withoutDroppedKeys`）。バックエンドの口は、名前が文字でないか、コースが `basics`／`alternatives` でなければ、`usecaseFrom` を呼ばずに 404。フロントの渡す口は、本文が物でないか、`course` が `goals` でないか、`scene` が `Object.prototype` にある名前なら、`UsecaseApiError`。
- `init` が登録の表を置くので、そのあと、定義を置いただけで `scaffold` を流さないと、`check` が「登録の表が古い」で 1 になる（定義を足したら `scaffold`、の流れどおり）。

## 7. 見本のユースケース

題材は、メモを足す（`notes.addNote`。英語のときは、シーンの名前も英語: `userWritesNote`、`backendRecordsNote`、`tooLong_backendTruncatesNote`、`frontendShowsAddedNote`、`notSignedIn_frontendAsksToSignIn`）。基本コース、代替コース、ゴール 2 つ、権限（サインインした人だけ）を含み、フロントとバックエンドの両方を通る。

- 置くのは、定義、埋めた behavior（入口つき）、2 つの choreography、振る舞いの試験、見本を載せた登録の表。記録のシーンは、`entrypointsOf` でアクターを絞ってから、メモを、サインインした人の名義（`authorId`）で記録する（本文から名義を受けない）。`init --example` → 入れる → 試験が通り、`check` が 0 になる。`init` のあと `scaffold` を流すと、全部 `[exists]`。
- 図は、置かない（`visualize` が作る）。
- バックエンドが Java のときは、定義、behavior（入口の型つき）、フロントの choreography まで（`scaffold` が、Java を作れる形）。

## 8. `CLAUDE.md` の節

- 印: `<!-- robustive:begin -->` と `<!-- robustive:end -->`（それぞれ、1 行）。
- `CLAUDE.md` が無ければ、節だけのファイルを作る。あって、印が無ければ、終わりに、空行 1 つを置いて足す。印があれば、その間だけを置き換える。印の外は、1 バイトも変えない。
- 始めの印はあるのに終わりの印が無い、印が 2 組ある、順が逆、のときは、書かずに 1（`[ERROR]: CLAUDE.md: the robustive markers are broken (expected one "<!-- robustive:begin -->" followed by one "<!-- robustive:end -->")`）。
- 中身（日本語。規約の写しと同じ言葉）は、設定から作る。時刻は、入れない。
  - 見出しと、robustive 駆動開発であること（定義が正。定義から雛形と図を作り、`check` で確かめる）。
  - 流す命令（定義を変えたら `scaffold`、書き終えたら `check`、図は `visualize`／`update`、道具を上げたら `rules sync`）。パッケージマネージャに合わせた形（`yarn robustive …`／`npx robustive …`／`pnpm robustive …`）。
  - 触らないファイル（`*.generated.ts`、図のファイルの中身、規約の写し、スキル、この節。バックエンドが Java なら、`generated` のフォルダと中立の形）。
  - フォルダの形（設定の `usecases`、`code` の置き場、`out` を、表で）。バックエンドが TypeScript なら、リポジトリの実装（DB を読む・書くコード）の置き場 `src/dependencies` の行も。
    - 土台の行（アクター `src/domain/actors/index.ts`、入口の型 `src/implementation/shared/endpoints.ts`、バックエンドの口 `src/implementation/backend/usecaseApi.ts`、試験の支え）は、**そのファイルがあるときだけ**出す（読む所 `src/command.ts` が、有り無しを見て、純粋な関数に渡す。`init` は、土台を置いたあとで見るので、初めから出る）。
    - 設定の `code.backendApi` を書けば、バックエンドの口の行は、その道（有り無しは見ない）。`code.actorResolver` を書けば、「要求から、アクターを決める所」（英語は `Actor resolver`）の行を、バックエンドの口の次に出す（書かなければ、行は無い）。どちらも、バックエンドが TypeScript のときだけ。
  - スキル（`.claude/skills/robustive/`）と、規約の写しへの案内。規約の案内は、バックエンドが TypeScript なら「ドメイン（`src/domain`）と、リポジトリの実装（`src/dependencies`）の規約は …」。
- 節には、道具の版を入れない（道具を上げただけでは、節は古くならない。中身が変わったときだけ、古くなる）。パッケージマネージャは、命令の形として中身に入る。
- 節は、設定のファイルのあるフォルダの `CLAUDE.md` に置き、設定から作る。設定のファイルが無ければ、`rules sync`、`rules check`、`check` は、節を見ない。
- スキルへの案内の行は、いつも出す（`init` と `rules sync` が、スキルを置くため）。「触らないファイル」に、スキルと、定義の規約の写しも並べる。
- 印は、行の全体が印のときだけ、印と見る（終わりの `\r` は許す）。
- 画面の側の `.ts`（`src/main.ts`、ルーターなど。どの規約の `paths` にも当たらない）で、ユースケースを始める・画面を移るコードを書くときは、実装の規約の写しを読む、と 1 行で案内する。
- **プロダクトの言語を、はっきり書く**（Anthropic の多言語の手引きの「入力と出力の言語を、はっきり書く」に沿う）: 「シーンの名前、コードの注釈は、<言語> で書く」の 1 行。規約の写しがどちらの言葉でも、エージェントが書くものの言葉は、ここで決まる。
- **2 つの言葉の版が、ずれないことを、試験で見る**（この節、スキル、定義のための規約）: 見出しの数と並び、表の行の数、コードの例の数が、同じ。
- この節も、道具が持つ: `rules sync` が作り直し、`rules check` と `check` が、古さを見る（印があるときだけ。印が無い `CLAUDE.md` は、見ない）。
- `projects` を書いた形では、節の置き場（親、フロントの根、バックエンドの根）と中身は、[projects.md](projects.md) の 9.2 節。`init` がそれを書く（無ければ作る。印の扱いは、上と同じ）のは、projects.md の 13 節。

## 9. パッケージマネージャの見分け（言う文のためだけ）

`package.json` の `packageManager`（`yarn@…`、`pnpm@…`、`npm@…`）。無ければ、ロックのファイル（`yarn.lock` → yarn、`pnpm-lock.yaml` → pnpm、`package-lock.json` → npm）。どれも無ければ npm。

## 10. 言う文

形は `scaffold` と同じ（SPEC 8 節）。見出しは `# init`。置いたものを 1 つ 1 行。

```
# init

[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0; set scripts.test to "vitest run")
[gen]: tsconfig.json
[gen]: robustive.config.ts
[gen]: src/domain/usecases/
[gen]: src/domain/actors/index.ts
…（土台のファイルを、1 つ 1 行。見本を置くときは、合わせて 25 行ほど）
[gen]: .claude/rules/robustive-typescript.md
[gen]: .claude/skills/robustive/SKILL.md
[rewrite]: CLAUDE.md

[gen] 20, [rewrite] 2, [exists] 0
[INFO]: Run "yarn install" to install the added dependencies
```

- ラベル: `[gen]`（作った）、`[rewrite]`（今あるファイルに足した・節を置き換えた）、`[exists]`（あって、触らなかった・同じ中身）。
- `[INFO]: Run "<命令>" …` は、`package.json` に依存を足したときだけ。
- 言語が `en` のときは、終わりに `[INFO]: the implementation rules (robustive-typescript.md) are available in Japanese only for now`（`rules sync` も言う）。
- 終わりの符号: 0。使い方の誤りは 2。書けないとき、`CLAUDE.md` の印が壊れているときは 1。
