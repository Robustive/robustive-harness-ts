# 申し送り: 道具の規約・スキル・`CLAUDE.md` の節を、今あるプロダクトに取り入れる（0.2.0）

最終更新: 2026-12-24（`code.imports` は、別名のプロダクトが足すもの、と直した。prototype-boilerplate の指摘）

宛先: `@robustive/robustive-harness-ts` を使う、今あるプロダクト（prototype-boilerplate、Inspector、robustive-java-poc）のセッション。
出どころ: robustive-harness-ts のセッション。ここに書いた動きは、0.2.0 で、空のフォルダに流して確かめた。

## 1. 目的

道具が 0.2.0 から持つようになった、エージェントのための文を、プロダクトに取り入れる。取り入れたら、プロダクトの手書きの規約から、道具と重なる所を消す（同じことを、2 か所に持たない）。

道具が持つもの（プロダクトでは、手で直さない。`robustive rules sync` が作り直し、`check` が古さを見る）:

| 置き場 | 中身 |
| --- | --- |
| `.claude/rules/robustive-definitions.md` | ドメインの規約（定義の書き方、証拠の型、`@entity`、画面の一覧、リポジトリ）。決まり 15 個 |
| `.claude/rules/robustive-typescript.md` | 実装の規約（behavior、choreography、画面からの始め方、名義と権限、外から来た値）。決まり 18 個 |
| `.claude/rules/robustive-java.md` | Java の実装の規約（設定の `code.backend` が `"java"` のときだけ） |
| `.claude/skills/robustive/` | 作業の手順（ユースケースを足す・変える、`check` を直す、図） |
| `CLAUDE.md` の、印の間の節 | 流す命令、触らないファイル、フォルダの形、スキルと規約への案内 |

## 2. `init` は、流さない

`robustive init` は、新しいプロダクトのための命令（一覧は [../init.md](../init.md)）。今あるプロダクトで流すと、手で書いたものは書き換えないが、**無い土台のファイルを作る**（`src/implementation/shared/endpoints.ts` など。プロダクトの土台と、形や置き場が違うことがある）。取り入れるのは、`rules sync` で足りる。

## 3. 手順

1. **道具を 0.2.0 に上げる**（robustive-java-poc は、手元の `dist` を読むので、そのまま）。上げたときに変わることは、README の「0.1.0 から上げるとき」の節。
2. **設定（`robustive.config.ts`）を見る。**
   - `rules.paths.definitions`: 書かなければ、`usecases` のフォルダの下だけ。証拠の型、`@entity`、画面の一覧、リポジトリの決まりも読ませるには、`src/domain` の全体と、リポジトリの実装の置き場を書く。例: `definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"]`（置き場は、プロダクトに合わせる）。
   - `rules.paths.typescript`: **書かなければ、写しに `paths:` が付かず、いつも読まれる**（83 KB）。behavior・choreography・画面のファイルに絞る。例は [../init.md](../init.md) の 3 節。
   - `code.imports`: 別名で読み込むプロダクトは、`code: { imports: "alias" }` を**足す**（0.2.0 から、書かなければ相対の道）。
   - `language`: 定義とシーンの名前が英語なら `"en"`（ドメインの規約とスキルが、英語の版になる。実装の規約は、今は日本語だけ）。
3. **`CLAUDE.md` に、印を 2 行だけ足す**（節を置きたい所に。中身は書かない）。印が無ければ、`rules sync` は `CLAUDE.md` に触らない。印の外は、1 バイトも変わらない。
   ```md
   <!-- robustive:begin -->
   <!-- robustive:end -->
   ```
4. **`robustive rules sync` を流す。** 規約の写し、スキル、`CLAUDE.md` の節ができる。
5. **できた節と、写しを読み、プロダクトの手書きの文と比べる**（6 節）。
6. **`robustive check` を流す。** 0.2.0 で `check` が見るものは増えていない（規約の写しとスキルと節の古さ、は見る）。

## 4. 手書きの規約から消すもの・残すもの

- **消す**: 道具の規約に、同じ決まりがある所。先の照らし合わせ（2026-12-24）で、それぞれのセッションが拾った一覧が、そのまま使える。見立ては、prototype-boilerplate が 306 行のうち 60〜70 行、Inspector が 95 行のうち半分ほど。
- **残す**: プロダクトだけの仕組み（層と別名、状態の番号、GET の入口、認証、エージェント、など）。
- **直す**: プロダクトの側が古かった書き方（`scenario.respond()`、`NoImplementationNeeded`、`scenarioOf(…)`、`alternatives: {}`、委譲の `authorize`、入口の表 `usecaseEntryScenes`）。道具の規約が正。

## 5. 道具の規約と、プロダクトの土台が、食い違う所（**ユーザーに確かめる**）

道具の規約と雛形は、`init` の土台の形を前提に書いてある。プロダクトの土台が違うと、エージェントは、食い違う 2 つの文を読むことになる。どちらかに決める: **土台を、道具の形に寄せる**か、**手書きの規約に「このプロダクトでは、こう違う」を、はっきり書く**（道具の写しは直せないので、違いは、プロダクトの側に書く）。

| 所 | 道具（`init` の土台と規約） | 違いが分かっているプロダクト |
| --- | --- | --- |
| 渡す口 `handOverToBackend` の引数 | `(entry, scenario)` | prototype-boilerplate は `(actor, entry, scenario)`。Inspector は、4 つめもある |
| 入口の関数 | `(raw, actor)`。`WithEndpoints<B, Z, E, T>` の 4 つめが `typeof XxxScenario.authorizations` | 0.1.0 の形は `(raw)` |
| 入口の形が悪いとき | `InvalidEntryValues` を投げる（口が 400） | どちらも、ゴールで返す（`InvalidEntryValues` は 0 件） |
| 401 の本文 | `unauthorized` の表にゴールがあれば、そのゴール | 違う |
| アクターの型を絞る | `entrypointsOf(XxxScenario).<コース>.<シーン>.canBeInteractedBy(actor)` と `entryRefusalOf` | 無い（先方の `entrypointAt` など） |
| リポジトリの実装の置き場 | `src/dependencies` | プロダクトによる |
| フロントの choreography の context | `context.backend` | prototype-boilerplate は `platform.backend` |

プロダクトごとの注意:

- **prototype-boilerplate**: 別名（`@domain/…` など）で読み込む作り。0.1.0 は別名が既定だったが、0.2.0 から、既定が相対の道に変わった。**設定に `code: { imports: "alias" }` を足す**（足さないと、次に `scaffold` が作る雛形が、相対の道になる。上げた時点では何も起きないので、気づきにくい）。渡す口の形が違うままだと、入口のある新しいユースケースを `scaffold` したとき、フロントの choreography が型の検査で止まる。
- **Inspector**: `scaffold` を使っていない。設定に `architecture` が無く（standalone）、シーンの主語が `システムは…`。道具の規約の例は、`フロントエンドは…`／`バックエンドは…`。スキルの手順は `scaffold` を通る形なので、使うかどうかも、確かめる。
- **robustive-java-poc**: バックエンドが Java。スキルの手順は、今は、バックエンドが TypeScript の形だけ（Java のときは、頭で断る）。規約の写し（`robustive-java.md` を含む）と、`CLAUDE.md` の節は、そのまま使える。

## 6. 確かめること（済んだら、ユーザーに報告）

- `rules sync` のあと、`rules check` と `check` が 0。
- `CLAUDE.md` の、印の外が変わっていないこと（差分で見る）。
- 節の「フォルダの形」の表が、プロダクトの置き場と合っていること（設定の `code` から作る。合わなければ、設定を直す。節を手で直さない）。
- 手書きの規約と、道具の写しの間に、食い違う文が残っていないこと（5 節で決めたとおりになっていること）。
- 道具の規約に、プロダクトの経験から見て、足りない・誤っている決まりがあれば、直さずに、ユーザーに伝える（道具の側で直す）。
