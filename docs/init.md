# `robustive init` がやること

最終更新: 2026-12-25（11 節: 親とサブモジュールでの持ち方、git に入れる手順、リポジトリごとの CI を足した）

`robustive init` は、流したフォルダを、robustive 駆動開発を始められる形にする命令。ここは、その動きを一覧にした、読むための説明。決定と理由は [SPEC](SPEC.md) の 8.10 節、細かい所は [specifications/init.md](specifications/init.md) が正（食い違ったら、そちらが正）。

## 1. ひと目で

```bash
npm init -y          # package.json が要る（Vite などのスケルトンでもよい）
npx robustive init   # 端末では、言語・バックエンド・見本を訊く
npm install          # init は、依存を足すだけで、入れない
```

`init` がやることは、7 つ。この順に行う。

| 順 | やること | もうあるとき |
| --- | --- | --- |
| 1 | `package.json` に、依存と `scripts.test` を足す | あるものは、版を含めて触らない |
| 2 | `tsconfig.json` を作る | 触らない |
| 3 | `robustive.config.ts`（道具の設定）を作る | 触らない（言語とバックエンドは、そこから読む） |
| 4 | フォルダと、土台のファイルを置く | 無いものだけ作る |
| 5 | 見本のユースケース（メモを足す）を置く（頼んだときだけ） | 無いものだけ作る |
| 6 | 規約の写しと、スキルを置く（エージェントが読むもの） | 古ければ、作り直す |
| 7 | `CLAUDE.md` に、印で囲んだ節を書く | 印の間だけを置き換える。印の外は、1 バイトも変えない |

- **何度流しても、同じ結果になる。** 2 度めは、全部 `[exists]`（触らなかった）になる。
- **手で書いたものを、書き換えない。** 書き換えるのは、道具が持つもの（規約の写し、スキル、`CLAUDE.md` の印の間）だけ。
- **外の命令を呼ばない。ネットワークを使わない。** 依存を入れるのは、人が行う。

## 2. 引数と、訊くこと

```
robustive init [--lang ja|en] [--backend typescript|java] [--base-package <Java のパッケージ>] [--example|--no-example]
```

端末で流すと、引数に無いものを訊く。端末でなければ（CI など）、既定を使う。

| 決めること | 引数 | 既定 | 何が変わるか |
| --- | --- | --- | --- |
| 言語 | `--lang ja\|en` | `ja` | 設定のアクターの名前、土台と見本の注釈、見本のシーンの名前、`CLAUDE.md` の節、ドメインの規約とスキルの版。そのあとの `scaffold` の注釈も |
| バックエンドの言語 | `--backend typescript\|java` | `typescript` | 置く土台（4 節）と、写す規約（6 節） |
| Java のパッケージの根 | `--base-package com.example.app` | 無い（Java なら、要る） | 設定の `code.java.basePackage` |
| 見本のユースケース | `--example`／`--no-example` | 置かない | 5 節 |

設定のファイルがもうあれば、言語とバックエンドは、設定から読む（引数は使わない）。

端末では、言語のあとに、プロジェクトを分けるか（11 節）も訊く（`--projects`、`--backend typescript`、`--example` のどれかがあれば、訊かない）。

## 3. `package.json`、`tsconfig.json`、`robustive.config.ts`

### `package.json`（足すだけ）

| 欄 | 足すもの |
| --- | --- |
| `dependencies` | `@robustive/robustive-ts`（`^1.5.0`） |
| `devDependencies` | `typescript`（`^5.9.0`）、`vitest`（`^5.1.0`） |
| `scripts.test` | `vitest run --passWithNoTests`（無いか、`npm init` の置き物のときだけ） |

どれも、もうあれば触らない。ファイルの字下げと、ほかの欄は、そのまま。

### `tsconfig.json`（無いときだけ）

`strict`、`noEmit`、`moduleResolution: "Bundler"` の小さいもの。`baseUrl` と `paths`（別名）は書かない。土台も雛形も、相対の道で読み込むため。

### `robustive.config.ts`（無いときだけ）

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  architecture: "client-server",
  subjects: { actors: { nobody: "ゲスト", authenticatedUser: "ユーザ" } },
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

- 英語のときは、`language: "en"` が足され、アクターの名前が `Guest`、`User` になる。
- Java のときは、`code: { backend: "java", java: { basePackage: "…" } }` と、`rules.paths.java` が足される。
- `rules.paths` は、エージェントが、どのファイルを触るときに、どの規約を読むか（6 節）。

## 4. 土台のファイル

ユースケースが 1 つも無くても、型の検査が通る形で置く。どれも、Robustive-ts の公開の型だけで書いてある。置いたあとは、プロダクトのもの（手で直してよい。`init` は、もう触らない）。ただし `*.generated.ts` は、`scaffold` が毎回作り直す。

| ファイル | 役目 | Java のとき |
| --- | --- | --- |
| `src/domain/actors/index.ts` | アクターの種別（`nobody`、`authenticatedUser`）とクラス | 置く |
| `src/domain/usecases/index.ts` | `R = new Robustive(requirements)` と、型（`Usecase`、`Scenes` など） | 置く |
| `src/domain/usecases/directive.ts` | 指示の型 | 置く |
| `src/domain/usecases/requirements.generated.ts` | ユースケースの登録の表（空。`scaffold` が作り直す） | 置く |
| `src/implementation/frontend-shared/choreographies.generated.ts` | フロントの choreography の登録の表（空） | 置く |
| `src/implementation/backend/choreographies.generated.ts` | バックエンドの choreography の登録の表（空） | 置かない |
| `src/implementation/shared/scenarioDelegate.ts` | behavior を、Robustive-ts の delegate につなぐ | 置く |
| `src/implementation/shared/handOverToBackend.ts` | フロントからバックエンドへ渡す口の型。外から来た値から捨てる鍵 | 置く |
| `src/implementation/shared/endpoints.ts` | バックエンドの入口の型。形の悪い値を断る `InvalidEntryValues`。宣言からアクターの型を絞る `entrypointsOf` と、断りの部品 | 置く |
| `src/implementation/frontend-shared/choreographies/context.ts` | フロントの choreography が受けるもの | 置く |
| `src/implementation/frontend-shared/handOverToBackend.ts` | 渡す口の実装 | 置く |
| `src/implementation/frontend-shared/service.ts` | 画面からユースケースを始める `trigger` | 置く |
| `src/implementation/backend/usecaseApi.ts` | 要求を受けて、ユースケースを流す口（200／400／401／403／404 の答え分け） | 置かない |
| `src/implementation/backend/dependencies.ts` | バックエンドの依存の組み立て | 置かない |
| `src/implementation/test/support/scenario.ts` | 振る舞いの試験の支え | 置かない |

フォルダ `src/domain/usecases/` も作る。`src/dependencies`（リポジトリの実装の置き場）と、`src/presentation`、`diagrams` は、作らない（要るときに、できる）。

## 5. 見本のユースケース（`--example` のときだけ）

題材は、メモを足す（`notes.addNote`）。基本コース、代替コース（長すぎるメモを切り詰める）、ゴール 2 つ、権限（サインインした人だけ）を含み、フロントとバックエンドの両方を通る。

| ファイル | 中身 | Java のとき |
| --- | --- | --- |
| `src/domain/usecases/notes/addNote.ts` | 定義 | 置く |
| `src/implementation/shared/behaviors/notes/addNote.behavior.ts` | 埋めた behavior（入口つき） | 置く（入口の型まで） |
| `src/implementation/frontend-shared/choreographies/notes/addNote.choreography.ts` | フロントの choreography | 置く |
| `src/implementation/backend/choreographies/notes/addNote.choreography.ts` | バックエンドの choreography | 置かない |
| `src/implementation/test/behavior/notes/addNote.behavior.spec.ts` | 振る舞いの試験 | 置かない |

登録の表にも、見本が載る。TypeScript なら、`init --example` → 依存を入れる → 試験が通り、`check` が 0 になる。図は置かない（`visualize` が作る）。

## 6. エージェントが読むもの（規約の写しと、スキル）

道具が持つ文を、プロダクトに写す。写しは、手で直さない（道具を上げたら `robustive rules sync` で作り直す。古いと、`check` が 1 にする）。

| 置くもの | 中身 | いつ読まれるか |
| --- | --- | --- |
| `.claude/rules/robustive-definitions.md` | ドメインの規約（定義の書き方、証拠の型、`@entity`、画面の一覧、リポジトリ）。設定の言語の版 | `rules.paths.definitions` に合うファイルを触るとき |
| `.claude/rules/robustive-typescript.md` | 実装の規約（behavior、choreography、画面からの始め方、名義と権限、外から来た値）。今は日本語だけ | `rules.paths.typescript` に合うファイルを触るとき |
| `.claude/rules/robustive-java.md` | Java の実装の規約（バックエンドが Java のときだけ） | `rules.paths.java` に合うファイルを触るとき |
| `.claude/skills/robustive/SKILL.md` | 作業の手順の入口 | エージェントが、作業を始めるときに呼ぶ |
| `.claude/skills/robustive/add-usecase.md` | ユースケースを足す手順 | 同じ |
| `.claude/skills/robustive/change-usecase.md` | ユースケースを変える手順 | 同じ |
| `.claude/skills/robustive/fix-check.md` | `check` が落ちたときの直し方 | 同じ |
| `.claude/skills/robustive/diagram.md` | 図を作る・直す手順 | 同じ |

スキルの手順は、今は、バックエンドが TypeScript の形だけ（Java のときは、頭で断る）。

## 7. `CLAUDE.md` の節

`<!-- robustive:begin -->` と `<!-- robustive:end -->` の間に、節を書く。

- `CLAUDE.md` が無ければ、節だけのファイルを作る。あって、印が無ければ、終わりに足す。印があれば、その間だけを置き換える。
- 印が壊れている（片方だけ、2 組、順が逆）ときは、何も書かずに止まる（1）。

節の中身（設定から作る）:

| 見出し | 書くこと |
| --- | --- |
| robustive 駆動開発 | 定義が正であること。シーンの名前と注釈を書く言語 |
| 流す命令 | 定義を変えたら `scaffold`、書き終えたら `check`、図は `visualize`／`update`、道具を上げたら `rules sync`（パッケージマネージャに合わせて `npx`／`yarn`／`pnpm`） |
| 触らないファイル | `*.generated.ts`、図のファイルの中身、規約の写し、スキル、この節 |
| フォルダの形 | 定義、behavior、choreography、アクター、入口の型、バックエンドの口、試験の支え、リポジトリの実装、図の置き場 |
| 書き方と手順 | スキルと、規約の写しへの案内 |

- フォルダの形の、土台の行（アクター、入口の型、バックエンドの口、試験の支え）は、そのファイルがあるときだけ出す。ファイルを消せば、節は古くなる（`rules sync` で作り直す）。
- バックエンドの口の置き場は、設定の `code.backendApi`（ファイルかフォルダ）で書ける。`code.actorResolver` を書けば、「要求から、アクターを決める所」の行も出る（どちらも、バックエンドが TypeScript のときだけ）。

この節も、道具が持つ。`rules sync` が作り直し、`check` と `rules check` が、古さを見る。

## 8. 言う文と、終わりの符号

置いたものを、1 つ 1 行で言う。

```
# init

[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0; set scripts.test to "vitest run --passWithNoTests")
[gen]: tsconfig.json
[gen]: robustive.config.ts
[gen]: src/domain/usecases/
…
[gen]: CLAUDE.md

[gen] 26, [rewrite] 1, [exists] 0
[INFO]: Run "npm install" to install the added dependencies
```

| ラベル | 意味 |
| --- | --- |
| `[gen]` | 作った |
| `[rewrite]` | 今あるファイルに足した、節を置き換えた |
| `[exists]` | あって、触らなかった |

空のフォルダ（`npm init -y` だけ）で流したときの数:

| 場合 | `[gen]` | `[rewrite]` |
| --- | --- | --- |
| TypeScript、見本なし | 26 | 1 |
| TypeScript、見本あり | 31 | 1 |
| Java、見本あり | 26 | 1 |

| 終わりの符号 | いつ |
| --- | --- |
| 0 | 済んだ |
| 1 | 書けない。`CLAUDE.md` の印が壊れている |
| 2 | 使い方の誤り。`package.json` が無い・読めない |

## 9. `init` がやらないこと

- 依存を入れること（`npm install` などは、人が流す）。
- 図を作ること（`visualize`）。
- 画面（Vue、React）や、HTTP のサーバを作ること。バックエンドの口（`usecaseApi.ts`）を、サーバにつなぐのは、プロダクトの側。
- 認証を作ること。アクターを、要求から作る所は、プロダクトの側。
- `src/dependencies`、`src/presentation` のフォルダを作ること。
- Java のとき: Gradle の設定、robustive-java への依存、HTTP の入口。Java のコードは、`scaffold` が作る。
- もうある設定・`tsconfig.json`・土台のファイルを、新しい版に合わせて直すこと（道具を上げたときに作り直されるのは、規約の写し、スキル、`CLAUDE.md` の節だけ）。

## 10. `init` のあと

```bash
npm install                 # 足した依存を入れる
npx robustive scaffold      # 定義を足したら。雛形と、登録の表
npx robustive visualize     # 図を、初めて作る
npx robustive check         # 定義とコードが合っているかを確かめる
```

定義を足す手順は、スキル（`.claude/skills/robustive/add-usecase.md`）にある。

## 11. プロジェクトを分けて始める（`init --projects`）

フロント（TypeScript）、バックエンド（Java）、約束（定義、中立の形、図）を、別々のフォルダに分けて始める形（約束は親のリポジトリの中、フロントとバックエンドは、親のサブモジュール）。親のフォルダで流す。細かい所は [specifications/projects.md](specifications/projects.md) の 13 節が正。

```bash
npm init -y
npx robustive init --projects --base-package com.example.app
npm install                  # 依存は、親に 1 つだけ入れる
```

```
robustive init --projects [--frontend <名前>[,<名前>…]] [--backend-dir <名前>] [--contract <名前>] [--lang ja|en] --base-package <Java のパッケージ>
```

| 決めること | 引数 | 既定 |
| --- | --- | --- |
| フロントのフォルダ（並べれば 2 つ以上） | `--frontend a,b` | `frontend` |
| バックエンドのフォルダ | `--backend-dir` | `backend` |
| 約束のフォルダ | `--contract` | `usecase-contract` |
| 言語 | `--lang` | `ja` |
| Java のパッケージの根 | `--base-package` | 無い（要る） |

- 端末では、引数に無い名前と、パッケージの根を訊く。バックエンドは、Java に決まる（`--backend typescript` とは書けない）。`--example` は、まだ書けない。
- 名前は、親の直下のフォルダの名前 1 つ（`/`、`..`、空、重なりは、使い方の誤り 2）。フロントが 2 つ以上なら、小文字の英字で始まり、小文字の英字、数字、`-` だけ。
- 設定がもうあって `projects` があれば、名前と言語とパッケージは、設定から読む（`--projects` は、無くてもよい）。`projects` の無い設定に `--projects` は、誤り（今あるプロダクトを分けるのは、手で行う）。

置くもの（言う順も、この順）:

| 置き場 | 置くもの |
| --- | --- |
| 親（流したフォルダ） | `package.json` に依存を足す（`scripts.test` は足さない）。`robustive.config.ts`（`projects` つき。道は書かない）。ドメインの規約の写し。`CLAUDE.md` の節とスキル `robustive`（コーディネーター） |
| 約束 | `src/domain/actors/index.ts`、`src/domain/usecases/` の `index.ts`、`directive.ts`、`requirements.generated.ts`、`endpoints.ts`（入口の表の形を確かめる型 `Endpoints`） |
| フロント（1 つずつ） | `tsconfig.json`（`include` に、自分の `src` と、約束の `src`）。4 節の `src/implementation` の土台（`shared/endpoints.ts` は、`Endpoints` を約束から読み込み、`WithEndpoints` などを持つ）。実装の規約の写し、`CLAUDE.md` の節、スキル `robustive-frontend` |
| バックエンド | フォルダ。Java の規約の写し、`CLAUDE.md` の節、スキル `robustive-backend`（Gradle の設定と Java のコードは作らない。`scaffold` が作る） |

- 約束のファイルは、フロントのファイルを読み込まない（向きは、フロント → 約束だけ。読み込みは、フォルダの名前の入った相対の道）。
- **依存は、親に 1 つだけ。** 約束もフロントも、上へ辿って、親の `node_modules` を読む。子のフォルダに入れると、写しが 2 つになり、型が合わなくなる。子の `package.json` は、作らない。
- **git は、流さない**（サブモジュールも作らない）。親で `git init` し、フロントとバックエンドは、別のリポジトリにして、親のサブモジュールにする（終わりの `[INFO]` が言う。手順は、下の「リポジトリの持ち方」）。
- フロントが 2 つ以上なら、設定の `projects.frontend` は物の形で、どのフロントにも、土台のアクターの種別の全部が並ぶ。フロントごとの種別に直す（終わりに `[INFO]` で知らせる）。直すまでは、定義を置いたあと、並べた種別が、どの定義の `static authorizations` にも無ければ、`check` と `scaffold` が 1 になる（projects.md の 8 節）。
- `init` の直後の `check` は、中立の形と Java の生成物が無い、で 1 になる（1 つのフォルダの形の `init --backend java` と同じ）。`scaffold` を流せば、0 になる。
- 2 度めは、全部 `[exists]`。`init` のあとの `rules check` は 0。

### リポジトリの持ち方（親と、サブモジュール）

SPEC の 8.11 節の決定。手順は、スクラッチで、手元の bare のリポジトリをリモートにして流した並び（2026-12-25）。

- **親**が 1 つのリポジトリ: 設定、約束のフォルダ（定義、中立の形、図）、親でエージェントが読むもの、`package.json` と依存のロック。**フロント（1 つずつ）とバックエンド**は、それぞれ自分のリポジトリで、親が git のサブモジュールで持つ。
- 理由: 合う組（どの定義の版と、どのフロント・バックエンドの版か）が、親のコミットに残る。親で開いたエージェントの検索で、子のファイルが見える（親の `.gitignore` で外すと、Claude Code の検索は、子のファイルを見つけない）。`git clone --recurse-submodules` の 1 度で、並びがそろう。弱い所: 子を進めるたびに、親でも番号を進めるコミットが要る。

**git に入れる**（`init --projects`、`npm install`、初めの `scaffold` のあと）。`init` は `.gitignore` を作らないので、先に書く（親に `node_modules/`、フロントに `node_modules/` と `dist/`、バックエンドに `build/` と `.gradle/`）。子を先にリポジトリにして push し、そのあと、親で、今あるフォルダのまま、サブモジュールとして足す。

```bash
cd user-frontend && git init && git add . && git commit -m "Start" \
  && git remote add origin <URL> && git push -u origin main && cd ..   # 子ごとに
git init
git submodule add <user-frontend の URL> user-frontend   # "Adding existing repo at 'user-frontend' to the index"
git submodule add <admin-frontend の URL> admin-frontend
git submodule add <backend の URL> backend
git submodule absorbgitdirs   # 好みで。子の .git を、親の .git/modules へ移す
git add . && git commit -m "Start" && git remote add origin <親の URL> && git push -u origin main
```

- つまずき: まだリポジトリでないフォルダへの `git submodule add` は `fatal: 'user-frontend' already exists and is not a valid git repo`。親が先にフォルダのファイルを持つと `fatal: 'user-frontend' already exists in the index`（`git rm -r --cached user-frontend` のあと、フォルダをリポジトリにして、足し直す）。
- 新しい人: `git clone --recurse-submodules <親の URL>` → 親で `npm install` → フロントで `npm install`（vite など、フロントだけの道具）。子は、ブランチから外れた HEAD で取り出されるので、子でコミットする前に `git -C <子> switch main`。
- **依存の注意**: フロントの `package.json` に `@robustive/robustive-ts` を足さない（写しが 2 つになり、型の検査は通るのに、ビルドと試験でだけ、クラスが別物になる）。足すなら、Vite は `resolve: { dedupe: ["@robustive/robustive-ts"] }`。
- **またがる変更**: 親で定義を変え、`scaffold` と `update` → 書き換わるのは、親（定義、`scenes.json`、図）とバックエンド（Java の生成物）。フロントの、もうあるファイルは書き換えない（`scaffold` が足りない所を言う）。子を先にコミットして push し、親で、定義と、進んだサブモジュールの番号を、1 つのコミットにする。`git push --recurse-submodules=check` は、子のコミットが push されていなければ断る（`=on-demand` は、先に子を push する）。ほかの人は `git pull --recurse-submodules`。

**リポジトリごとの CI**（命令を手元で並べて確かめた。CI のサービスでは流していない）:

| リポジトリ | 並べる命令 | 要るもの |
| --- | --- | --- |
| バックエンド | `gradle test`（`settings.gradle` が `domain` と `implementation` を含み、源は `src/generated/java` と `src/main/java`。`io.github.robustive:robustive-java` と JUnit に依る。Gradle の設定は、`init` が作らない） | バックエンドだけ |
| フロント | 親を取り出し、`user-frontend/` に確かめるコミットを置く → 親で `npm ci` → フロントで `npm ci`、`tsc`、`vite build`、`vitest` | 親とフロント |
| フロント（道具の `check --project` も） | 親を `--recurse-submodules` で取り出し、`user-frontend/` の中で、確かめるコミットへ `fetch` と `checkout` → 親で `npm ci` → `robustive check --project user-frontend` | 全部のサブモジュール（無いと、`robustive runs with all the projects side by side` で止まる。サブモジュールなしの clone の空のフォルダでは、規約の写しが無いと言い、`tsconfig.json` が読めずに止まる） |
| 親 | `git clone --recurse-submodules` → 親で `npm ci` → `robustive check --strict`（フロントの `npm ci` は要らない） | 全部のサブモジュール。`--strict` は、「まだ書いていない」の印が残る間は 1 |
