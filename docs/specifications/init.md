# `init`（robustive 駆動開発を始める）

最終更新: 2026-12-24（段 2 で決めた細かい所、言語をはっきり書く行、2 つの言葉のずれを見る試験）

正は [SPEC](../SPEC.md) の 8.10 節。ここは、引数、手順、置くファイルの形、言う文の細かい所（案）。決定と食い違ったら SPEC が正。

## 1. 引数

```
robustive init [--lang ja|en] [--backend typescript|java] [--base-package <Java のパッケージ>] [--example|--no-example]
```

- 流したフォルダを、プロダクトの根とする。`package.json` が無ければ、何も書かずに 2（`[ERROR]: package.json not found (run "npm init" or "yarn init" first)`）。
- 知らない引数、値の無い引数、`typescript`／`java` でない `--backend`、Java の識別子の並びでない `--base-package`、`--example` と `--no-example` の両方は、使い方の誤り（2）。
- `--base-package` は、バックエンドが Java のときだけ使う（TypeScript のときに渡したら、使い方の誤り）。

## 2. 訊くこと

標準入力と標準出力が、どちらも端末のときだけ訊く（`update` の「作り直すか」と同じ見分け）。引数で渡したものは、訊かない。端末でなければ、既定。

| 訊くこと | 訊く文 | 既定 | 訊かない場合 |
| --- | --- | --- | --- |
| 言語 | `Language? [ja/en] (ja)` | `ja` | `--lang` がある。設定のファイルがもうある（設定の `language` を使う。無ければ `ja`） |
| バックエンドの言語 | `Backend language? [typescript/java] (typescript)` | `typescript` | `--backend` がある。設定のファイルがもうある（設定の `code.backend` を使う） |
| Java のパッケージの根 | `Java base package? (e.g. com.example.app)` | 無い（端末でなく、引数も無ければ、使い方の誤り 2） | TypeScript。`--base-package` がある。設定のファイルがもうある |
| 見本のユースケース | `Add an example use case? [y/N]` | 置かない | `--example`／`--no-example` がある |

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
   - `scripts.test` が無いか、`npm init` の置き物（`echo \"Error: no test specified\" && exit 1`）なら、`"vitest run"` にする。ほかの中身なら、触らない。`scripts` が無ければ作る。足すときは、`scripts` の鍵を、名前の順に並べ直す。
   - 書くときは、足した欄の鍵を名前の順に並べ直し、ファイル全体を、元の字下げ（頭の字下げの幅を見る。分からなければ 2 つの空白）と、終わりの改行 1 つで書く。ほかの欄の順と中身は、変えない。JSON として読めなければ、書かずに 2。
2. **`tsconfig.json`**: 無ければ、小さいものを作る（4 節）。あれば、触らない。
3. **`robustive.config.ts`**: 無ければ作る（5 節）。あれば、触らない（バックエンドは、その設定から読む）。
4. **フォルダと、土台のファイル**: 無いものだけ作る（6 節）。
5. **見本のユースケース**: 置く、と決まったときだけ。無いものだけ作る（7 節）。
6. **規約の写しと、スキル**: `rules sync` と同じ動き（[rules.md](rules.md)）。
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
  subjects: { actors: { nobody: "ゲスト", authenticatedUser: "ユーザ" } },
  rules: { paths: { typescript: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue"] } }
})
```

- 言語が `en` のときは、頭（`usecases` の前）に `language: "en"` を足し（`ja` は既定なので、書かない）、アクターの名前を `Guest`、`User` にする。
- `architecture` は、いつも `"client-server"`（土台が、フロントとバックエンドに分かれた作りのため）。

- `source` は `["src"]`（Vite のスケルトンの画面を、今の場所から読む。画面を動かさない）。
- `code` は、書かない（既定の置き場を使う。[config-file.md](config-file.md) の 5 節）。
- バックエンドが Java のときは、`code: { backend: "java", java: { basePackage: "<渡したパッケージ>" } }` を足し、`rules.paths` に `java: ["java/**/*.java"]` を足す。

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
| `src/implementation/shared/endpoints.ts` | 入口の型（バックエンドが受けるシーンの絞り。形は、段 3 で決める） |
| `src/implementation/frontend-shared/choreographies/context.ts` | フロントの choreography が受けるもの |
| `src/implementation/frontend-shared/handOverToBackend.ts`、`service.ts` | 口の実装と、フロントの `trigger` |
| `src/implementation/backend/usecaseApi.ts`、`dependencies.ts` | 要求を流す口と、バックエンドの依存の組み立て（バックエンドが TypeScript のときだけ） |
| `src/implementation/test/support/scenario.ts` | 振る舞いの試験の支え（バックエンドが TypeScript のときだけ） |

ユースケースが 0 個でも、型の検査が通ること（道具の試験で、本物の Robustive-ts に当てて確かめる）。

## 7. 見本のユースケース

段 3 で決める。

## 8. `CLAUDE.md` の節

- 印: `<!-- robustive:begin -->` と `<!-- robustive:end -->`（それぞれ、1 行）。
- `CLAUDE.md` が無ければ、節だけのファイルを作る。あって、印が無ければ、終わりに、空行 1 つを置いて足す。印があれば、その間だけを置き換える。印の外は、1 バイトも変えない。
- 始めの印はあるのに終わりの印が無い、印が 2 組ある、順が逆、のときは、書かずに 1（`[ERROR]: CLAUDE.md: the robustive markers are broken (expected one "<!-- robustive:begin -->" followed by one "<!-- robustive:end -->")`）。
- 中身（日本語。規約の写しと同じ言葉）は、設定から作る。時刻は、入れない。
  - 見出しと、robustive 駆動開発であること（定義が正。定義から雛形と図を作り、`check` で確かめる）。
  - 流す命令（定義を変えたら `scaffold`、書き終えたら `check`、図は `visualize`／`update`、道具を上げたら `rules sync`）。パッケージマネージャに合わせた形（`yarn robustive …`／`npx robustive …`／`pnpm robustive …`）。
  - 触らないファイル（`*.generated.ts`、図のファイルの中身、規約の写し、スキル、この節。バックエンドが Java なら、`generated` のフォルダと中立の形）。
  - フォルダの形（設定の `usecases`、`code` の置き場、`out` を、表で）。
  - スキル（`.claude/skills/robustive/`）と、規約の写しへの案内。
- 節には、道具の版を入れない（道具を上げただけでは、節は古くならない。中身が変わったときだけ、古くなる）。パッケージマネージャは、命令の形として中身に入る。
- 節は、設定のファイルのあるフォルダの `CLAUDE.md` に置き、設定から作る。設定のファイルが無ければ、`rules sync`、`rules check`、`check` は、節を見ない。
- スキルへの案内の行は、スキルのフォルダ（`.claude/skills/robustive/`）があるときだけ出す。
- 印は、行の全体が印のときだけ、印と見る（終わりの `\r` は許す）。
- **プロダクトの言語を、はっきり書く**（Anthropic の多言語の手引きの「入力と出力の言語を、はっきり書く」に沿う）: 「シーンの名前、コードの注釈は、<言語> で書く」の 1 行。規約の写しがどちらの言葉でも、エージェントが書くものの言葉は、ここで決まる。
- **2 つの言葉の版が、ずれないことを、試験で見る**（この節、スキル、定義のための規約）: 見出しの数と並び、表の行の数、コードの例の数が、同じ。
- この節も、道具が持つ: `rules sync` が作り直し、`rules check` と `check` が、古さを見る（印があるときだけ。印が無い `CLAUDE.md` は、見ない）。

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
[gen]: .claude/rules/robustive-typescript.md
[gen]: .claude/skills/robustive/SKILL.md
[rewrite]: CLAUDE.md

[gen] 5, [rewrite] 2, [exists] 0
[INFO]: Run "yarn install" to install the added dependencies
```

- ラベル: `[gen]`（作った）、`[rewrite]`（今あるファイルに足した・節を置き換えた）、`[exists]`（あって、触らなかった・同じ中身）。
- `[INFO]: Run "<命令>" …` は、`package.json` に依存を足したときだけ。
- 言語が `en` のときは、終わりに `[INFO]: the implementation rules (robustive-typescript.md) are available in Japanese only for now`（`rules sync` も言う）。
- 終わりの符号: 0。使い方の誤りは 2。書けないとき、`CLAUDE.md` の印が壊れているときは 1。
