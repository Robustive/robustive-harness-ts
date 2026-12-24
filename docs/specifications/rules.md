# 規約の文と、規約を配る命令の細かい所

最終更新: 2026-12-25（8 節: projects を書いた形の置き場を、projects.md の 9 節へ案内した）

正は [SPEC](../SPEC.md) の 4.9 節（規約の文）と 8.3 節（規約を配る命令。細かい所は、案）、Java の分は 4.11 節、定義のための規約とスキルは 8.10 節。ここは、その手順と場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/022](../decisions/022-copy-rules-into-product.md)、Java の分は [decisions/032](../decisions/032-java-reader.md)。規約の文そのものは [`rules/typescript.md`](../../rules/typescript.md) と [`rules/java.md`](../../rules/java.md)（5 節）、[`rules/definitions.md`](../../rules/definitions.md) と [`rules/definitions.en.md`](../../rules/definitions.en.md)（6 節）。スキルの文は [`skills/robustive/`](../../skills/robustive/)（7 節）。

## 1. 例と、試験を、1 つの源にする（SPEC の 4.9 節）

規約の文の中のコードを、試験（`test/rules.test.ts`）が、取り出して、読み手に流す。

- 例のコードブロックの、すぐ前の行に、印を書く: `<!-- example: <例の名前> <good|bad|common> <ファイルの道> -->`。
  - 同じ名前の印が、いくつあってもよい（1 つの例が、いくつかのファイルから成る）。
  - `common` は、全部の例が使うファイル（Scenes の定義など）。
  - 印の無いコードブロックは、試験は、読まない（一部だけを見せる、短い引用に使える）。
- 印のあるコードは、読み手に、そのまま流せる形で書く（`…` で略さない）。
- 試験は、例ごとに、望む結果を、表で持つ。
  - よい例: 読めなかった式と、その例に関わる警告が、0。望む線（「X から Y へ」）か、望むバウンダリがある。
  - 悪い例: 望む理由の、読めなかった式（か、望む警告）が、出る。
- 規約の文にある例の名前と、試験の表の名前が、過不足なく合うことも、試験が見る（例を足して、試験を足し忘れると、落ちる）。

### 1.1 作りで決めた細かい所（案）

- 例の題材は、図書館（このリポジトリのために書いた）。
- 1 つの例が、2 つの決まりのよい例を兼ねてよい（決まり 6 と 8 は、画面のファイルと、画面の一覧で、1 つの例）。
- 検査が見ない決まり（7、8）の悪い形は、印の無いブロックで見せる。
- 入口を渡す例は、`robustive.config.ts` も、例のファイルとして文に載せ、試験は、それを `--config` で読む。
- 画面の一覧を持たない例で出る警告（「画面の一覧が見つからない」）は、その例に関わらないものとして、数えない。
- **決まり 15〜18**（段 8。SPEC の 8.10 節の「プロダクトの規約と照らして、足す」。決まりは 18）: 名義と権限（15）、外から来た値（16）、委譲と側の境（17）、言葉と落とし穴（18）。例の題材は、メモ（`robustive init --example` の見本。ドメインの規約と同じ）。図の読み手に流す例でないので、印は別の形 `<!-- example-init: <例の名前> <good|bad> <ファイルの道> -->`（`test/rules.test.ts` は読まない）。試験は `test/rules-definitions.test.ts` が、日本語の `init --example` の土台に写して、`scaffold`、型の検査、`check` に流す（6.1 節と同じ。よい例は、どれも 0）。印を付けるのは、土台に足すだけでコンパイルできる、まとまったファイル（決まり 14 の `accountEvidence.ts`、15 の `actorOf.ts`、17 の `logged.ts`）。段 9 で、決まり 14 の例も、この印の形にした（前は、別名 `@domain/…` で書いた、印の無い例で、ほかの例と形が合っていなかった）。behavior の一部、悪い形、`import` の 2 行などは、印の無いブロック（略した形を、土台の behavior に差し込めないため）。
- 「まだ書いていない」の印（決まり 12。SPEC の 8.4 節）: 試験は、例ごとに、`check` と同じ数え方（`readNotImplementedMarks` と `pendingMarks`。ドメインは、定義のファイルのあるフォルダの名前）で、例の `src` の中の印を数え、表の望む数（`pending`。書かなければ 0）と比べる。どの例も見る（よい例は、いつも 0）。ガワのままの悪い例は、シーンの数だけ数えられ、印の形を変えた悪い例は、0（数えられない）ことを確かめる。

## 2. 写しの形（SPEC の 8.3 節）

頭に、`paths:` の指定（渡したときだけ。YAML の前書き）、次に、生成物であることを言うコメント 1 行（元のパッケージの名前と版、手で直さないこと、直し方）、そのあとに、規約の文を、そのまま（例の印も、そのまま）。版は、自分の `package.json` の `version`。時刻は、入れない（D-5）。

```md
---
paths:
  - "src/**/*.ts"
---

<!-- @robustive/robustive-harness-ts 0.1.0 の規約の写し（生成物）。手で直さない。直すときは、@robustive/robustive-harness-ts の規約の文を直し、`robustive rules sync` を流す -->

# TypeScript の書き方の決まり…
```

写し先と `paths:` は、設定のファイル（SPEC の 8.2 節）の欄 `rules` だけから渡す（引数は、`--config` だけ。ほかの引数は、使い方の誤り 2）:

```ts
rules: {
  out: ".claude/rules", // 写し先のフォルダ。既定は .claude/rules
  paths: { typescript: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue"] } // 言語ごとの、paths: の指定
}
```

- `rules.out` は、設定のファイルのあるフォルダから見た道。`paths` の道は、書いたとおりに写す（読まない）。どちらも、省ける。
- 設定のファイルが無いか、欄 `rules` が無ければ、流したフォルダ（設定があれば、そのフォルダ）の `.claude/rules` に、`paths:` 無しで写す。
- 名前を改める前の古い写し（`robustive-d-typescript.md`）は、読まないし、消さない（プロダクトの側で消して、`rules sync` し直す）。

## 3. 作りで決めた細かい所（案）

- `robustive rules sync [--config <ファイル>]`: パッケージの中の `rules/typescript.md` を、写し先のフォルダの `robustive-typescript.md` に写す。フォルダが無ければ、作る。中身が同じなら、書かない。書いた（か、もう同じだった）ファイルを、1 行で言う。
- `robustive rules check [--config <ファイル>]`: 写しが、`rules sync` の作るものと、1 バイトも違わないかを見る。違うか、写しが無ければ、1。直し方（`robustive rules sync` を流す）を、1 行で添える。書き換えない。
- **`check` も、写しを見る**: 設定に欄 `rules` があるか、既定の写し先に写しのファイルがあるとき、`check` は、`rules check` と同じことを見て、違えば 1 で終わる（図の検査の結果も、全部出す）。どちらでもなければ、見ない（写しをまだ持たないプロダクトを、落とさない）。Scenes のファイルを渡して絞ったときも、見る。`visualize` は、写しを見ないし、書かない。
- パッケージに、`rules/` を入れる（`package.json` の `files`）。
- 言う文:
  - 標準出力: `[gen]:`、`[exists]:`、`[ok]:`。
  - 標準エラー: `[ERROR]: <道>: no rules copy`／`[ERROR]: <道>: the rules copy differs from the current rules text` と `[HINT]: run robustive rules sync`。
- `paths.typescript` が空の並びなら、渡さないのと同じ。
- `rules` の後が `sync` でも `check` でもなければ、使い方の誤り（2）。
- `rules sync`／`rules check` でも、設定のファイルの全部を確かめる（`usecases` や `out` の欠けた設定は 2）。
- 書けなければ、1。
- `check` は、図の読み込みに失敗して 1 になるときも、写しを見る。
- robustive-harness-ts を上げて規約の文が変わったときも、`rules check` は 1 になる。
- **言語**（SPEC の 8.10 節）: 設定の `language` が `"en"` でも、実装の書き方の 2 つの規約（`robustive-typescript.md`、`robustive-java.md`）は、日本語のまま写す（訳すのは、別のタスク）。`rules sync` は、終わりに `[INFO]: the implementation rules (<写しのファイルの名前>, …) are available in Japanese only for now` を 1 行言う（ファイルの名前は、その 2 つだけを、言語の順。定義のための規約とスキルは、英語の版があるので、言わない。`init` も、同じ行を言う）。`rules check` は、言わない。`CLAUDE.md` の節は、`language` で、日本語か英語の版を作る（項目は同じ。印も同じ）。
- **`CLAUDE.md` の節**（[init.md](init.md) の 8 節）: 設定のファイルがあるときだけ、そのフォルダの `CLAUDE.md` に印があれば、`rules sync` は、規約の写しのあとに、印の間を作り直す（変われば `[rewrite]: <道>`、同じなら `[exists]: <道>`）。`rules check` は、古さを見る（`[ERROR]: <道>: the robustive section differs from what rules sync would write` と `[HINT]: run robustive rules sync` で 1。合えば `[ok]: <道>`）。印が無い（か、`CLAUDE.md` が無い）ときは、どちらも、何もしない。印が壊れていれば、書かずに 1（誤りの文は、`init` と同じ）。

## 4. 合格の条件（申し送り）

- 空のフォルダで `rules sync` → 写しができる。
- 写しを、手で 1 文字変える → `rules check` が 1。
- 規約の文が変わる → `rules check` が 1 → `rules sync` で 0。

## 5. Java の規約の文（SPEC の 4.11 節、8.3 節）

### 5.1 文と、例と試験

- 置き場は `rules/java.md`（日本語）。節の形は、`rules/typescript.md` と同じ（決まりの一覧、決まりごとに、理由／よい例／悪い例／見る検査）。決まりは 12（一覧は [reading-java.md](reading-java.md) の 9 節）。
- 例の印は、TypeScript と同じ形（1 節）。試験は `test/rules-java.test.ts`。`common` の Scenes の定義（TypeScript）を読み、例ごとの `.java` を、Java の読み手（`readJavaBehaviors`）に、そのまま流す（命令は通さない）。
  - よい例: 読めなかった式と警告が 0。読んだ線が、表の線と、ちょうど同じ。
  - 悪い例: 表の理由の読めなかった式が、出る順に出る。読めなかった式のシーンへの線は無い。
  - 「まだ書いていない」の印: `check` と同じ数え方（`javaNotImplementedMarks` と `pendingMarks`。ドメインは、定義のファイルのあるフォルダの名前）で、表の望む数（`pending`。書かなければ 0）と比べる。
  - 例の名前と、試験の表の名前が、過不足なく合うことも見る。例のファイルは `.java`。
- 作りで決めた細かい所（案）:
  - 例の題材は、会議室の予約（`facility.bookRoom`。このリポジトリのために書いた。見本のアプリの図書館とも、TypeScript の規約の図書館とも、別にした）。
  - 決まり 1 のよい例（`scene-methods`）が、決まり 2、3、4、6、7 のよい例を兼ねる。決まり 5（文だけ）の悪い形は、印の無いブロックで見せる。決まり 1 は、名前を変えるとコンパイルが通らないので、悪い例を持たない。
  - 例のファイルの道は、手で書く層のフォルダからのもの（プロダクトの道を、決め打ちしない）。

### 5.2 写し方

- 設定の `code.backend` が `"java"` のときだけ、`rules sync` が、`rules/java.md` を、写し先のフォルダ（`rules.out`。TypeScript の写しと同じフォルダ）の `robustive-java.md` に写す。写しの形は 2 節と同じ（`paths:` は `rules.paths.java`）。
- `rules check` と `check` も、そのときだけ、Java の写しを見る。見る条件（設定に欄 `rules` があるか、写しのファイルがあるか）は、TypeScript の写しと同じに、言語ごとに見る。
- `"typescript"`（既定）のときは、Java の写しを、写さないし、見ない（置いてあっても、見ない。`rules.paths.java` も、使わない）。
- `rules.paths` の鍵は `typescript` と `java`。ほかの鍵は、使い方の誤り（2）。
- 言う文は、言語ごとに 1 行（TypeScript、Java の順）。終わりの符号は、全部を流してから、いちばん重いもの。
- 試験が規約の文を差し替える口（`Io.rulesSource`）は、言語を引数に取る。

## 6. 定義のための規約（ドメイン `src/domain` の規約。SPEC の 8.10 節）

### 6.1 文と、例と試験

- 置き場は `rules/definitions.md`（日本語）と `rules/definitions.en.md`（英語）。節の形は、`rules/typescript.md` と同じ（頭、決まりの一覧、例の題材、決まりごとに、理由／よい例／悪い例／見る検査）。決まりは 15。
- 範囲は、`src/domain` に書くもの: 定義（決まり 1〜10）と、証拠の型（11。`typescript.md` の決まり 14 と、SPEC の 8.7.1 節）、エンティティの型の `@entity`（12。SPEC の 4.5 節と、`typescript.md` の決まり 10）、画面の一覧 `Boundaries`（13。SPEC の 4.6 節と、`typescript.md` の決まり 8 のうち、ドメインの分。`Views` は、画面の側なので、実装の規約に残す）、DB の事実から作る証拠（14。`*.attester.ts`、Policy、リポジトリの口。SPEC の 8.10 節の「証拠を作る所は、2 つの形」）、名義と入口のシーンの値（15。段 9 で、外から始められるシーンと、入口のシーンに絞った）。決まり 9 と 11 は、段 8 で本文を直した（9: 入口の関数が、宣言で絞ったアクターも受ける。11: 証拠を作る所は 2 つの形）。決まり 14 のよい例のファイルは、決まり 11 の例と同じ名前（`note-evidence`）の印で、1 つの例として流す（持ち主の証拠が、決まり 11 の `NoteWriteAccess` を使うため）。リポジトリの実装の置き場は、`init` の土台に無いので、例の道（`src/dependencies/`）で見せる。中身は、SPEC と `typescript.md` にあることだけ。ファイルの名前、写しの名前（`robustive-definitions.md`）、設定の鍵（`rules.paths.definitions`）は、変えない。
- 決まり 11〜13 のよい例（`src/domain/models/noteEvidence.ts`、`src/domain/models/storedNote.ts`、`src/domain/boundaries.ts`）も、印つきで、型の検査と `check` に流す。悪い例は、印の無いブロック（バックエンドが TypeScript の土台では止まらないもの、ドメインの外を読み込むもの）。
- 例の印は、1 節と同じ形。試験は `test/rules-definitions.test.ts`。言語ごとに、`init --lang <言語> --example` を流したプロダクト（`node_modules` は、このリポジトリのものへのリンク。本物の `@robustive/robustive-ts`）を作り、例ごとに写して、例のファイル（と `common`）を書き、`scaffold`（登録の表を作り直す）、型の検査（`tsc -p tsconfig.json`）、`check` を流す。
  - よい例: `scaffold`、型の検査、`check` が、どれも 0（`check` の出力に `[ERROR]` が無い）。
  - 悪い例: 表の「止まる所」で止まる。`type` は型の検査が 0 でなく、出力に表の文字がある。`check` は `check` が 0 でなく、出力に表の文字がある。
  - 例の名前と、試験の表の名前が、過不足なく合うことも見る。
  - 例の題材（`common` の定義と、決まり 9 のよい例の behavior）は、`init --example` の見本と、1 バイトも同じ（試験が見る。規約と見本が、同じ形を見せる）。
  - 印の無いブロック（略した形、`robustive.config.ts` の一部、文だけの悪い形）は、試験は読まない。
  - 決まり 9 の「見る検査」（入口の表の抜けと、`unauthorized` の鍵の不足は、型で止まる）は、よい例の behavior から項目を外して、型の検査が止まることを確かめる（規約には、例として載せない）。
  - 決まり 10 の落とし穴（`keys` などを `JSON.stringify`、`await`、`Promise.resolve`、`toEqual` に渡すと例外。予約されたドメインの名前）は、本物の Robustive-ts で、そうなることを確かめる。
- **2 つの言葉の版が、ずれないこと**を、試験が見る: 見出しの数と並び（`#` の数と、決まりの番号）、表の行の数、コードの例の数、例の印（名前、種類、道）が同じ。
- 作りで決めた細かい所（案）:
  - 悪い例の題材は、メモを消すユースケース `notes.deleteNote`（見本の `notes.addNote` の隣に置く、小さなもの）。悪い例ごとに、ファイルの全部を載せる。
  - 文の長さを抑えるため、`check` が止める悪い例のうち、主語（`システムは…`）と同じ名前のシーンは、印の無いブロック（Scenes の部分だけ）で見せる（道具の試験が、別に確かめている）。
  - 今の `rules/typescript.md` の決まり 8、10、11、13、14 と重なる所（画面の一覧、注記、主語と名前、`static authorizations`、証拠の型）は、定義の規約に全文を書き（8 は、ドメインの分だけ）、`typescript.md` は変えない（番号が、ほかの文書から引かれているため。重なりは、今ある規約を英語にするときに整理する）。

### 6.2 写し方

- `rules sync` が、いつも（バックエンドが Java でも）、写し先のフォルダ（`rules.out`）の `robustive-definitions.md` に写す。写しの形は 2 節と同じ。設定の `language` が `"en"` なら `rules/definitions.en.md` を写し、生成物のコメントも英語にする（`` <!-- A copy of the rules from <パッケージ> <版> (generated). Do not edit it by hand. To change it, change the rules text in <パッケージ> and run `robustive rules sync` --> ``）。
- `paths:` は `rules.paths.definitions`。書かなければ（案）: 設定の `usecases` がフォルダなら `<usecases>/**/*.ts`（終わりの `/` は除く）。ファイルの並びなら、その並び。設定のファイルが無ければ、`paths:` 無し。`init` は、設定に `definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"]` を書き（リポジトリの実装 `src/dependencies` も、証拠、Policy、リポジトリの決まりのため、ドメインの規約に当てる。SPEC 8.10 節）、実装の規約の `typescript` は `["src/implementation/**/*.ts", "src/presentation/**/*.ts", "src/**/*.tsx", "src/**/*.vue"]` に絞る（触る層ごとに、1 つの規約だけが読まれる。バックエンドが Java でも同じ。[init.md](init.md) の 5 節）。`rules.paths.typescript` を書かないときの既定（`paths:` 無し）は、変えない。
- `rules check` と `check` が見る条件は、TypeScript の写しと同じ（設定に欄 `rules` があるか、写しのファイルがあるとき）。言う文も同じ。
- 言う順は、TypeScript、Java（Java のときだけ）、定義のための規約。
- 試験が規約の文を差し替える口（`Io.rulesSource`）は、種類と、文の言語を引数に取る。
- 設定の欄 `rules.paths` の鍵は `typescript`、`java`、`definitions`。ほかの鍵は、使い方の誤り（2。`unknown kind of rules: rules.paths.<鍵> (typescript, java or definitions)`）。

## 7. スキル（SPEC の 8.10 節）

### 7.1 文と、試験

- 置き場は `skills/robustive/ja/` と `skills/robustive/en/`。ファイルは、どちらも同じ 5 つ: `SKILL.md`（入口）、`add-usecase.md`、`change-usecase.md`、`fix-check.md`、`diagram.md`（手順）。パッケージに入れる（`package.json` の `files` の `skills`）。
- `SKILL.md` は、初めの行から前書き（`name: robustive`、`description:`）。本文は、短い入口（バックエンドが TypeScript の手順であることの断り、考え方、作業ごとの手順のファイル、流す命令、規約の写しへの案内）。
- **手順は、バックエンドが TypeScript の形だけ**（SPEC の 8.10 節）。`SKILL.md` の頭で、バックエンドが Java（設定の `code.backend` が `"java"`）のときは、Java の規約の写し（`robustive-java.md`）の「すすめる流れ」に従う、と断る。`add-usecase.md` と `change-usecase.md` の頭にも、短く。
- 規約の写しへの案内は、役目で分ける: ドメイン（`src/domain`。定義、アクター、入口、証拠の型、`@entity`、`Boundaries`）と、リポジトリの実装（`src/dependencies`）は `robustive-definitions.md`、実装（behavior、画面、`Views`、入口のデータ）は `robustive-typescript.md`。
- ユースケースを足す手順は、`scaffold` の今の雛形に合わせる（[scaffold-typescript.md](scaffold-typescript.md)、[behavior-spec.md](behavior-spec.md)）: フロントからバックエンドへ渡す口は、雛形が済ませているので、手順は、注釈の形（`frontend.handOverToBackend(…)`）で入口へ渡し、引数の `_dependencies` などを使う形に直す、だけ。試験のアクターの置き物は、道筋ごとに流せる種別を言うので、その種別のアクターに置き換え、「…では nobody として断られる」道筋は `backendActor` で流す。手順のファイルは、どれも「手順」（番号つき）と「確かめること」。書き方の決まりは、書かずに、規約の写しを案内する。
- **図の運び**（段 8。SPEC の 8.10 節）: 作り直すきっかけ（定義と behavior のほか、画面の `trigger`、`Boundaries`、画面の外の入口）と、同じ PR に入れること、PR どうしがぶつかったら main を取り込んで作り直すことは `change-usecase.md`、PR への図の貼り方（コミットの番号の URL、パーセントの形、主なものだけ）は `add-usecase.md`、赤を増やしたときの理由は `fix-check.md`、エディタで位置を直してよいことは `diagram.md`。
- 命令は `robustive <命令>` と書き、頭の `npx`／`yarn`／`pnpm` は、`CLAUDE.md` の節の形に合わせる、と 1 行で案内する（パッケージマネージャで、スキルの中身が変わらないように）。
- 試験は `test/skills.test.ts`: ファイルの組（言語ごとに、余りも無い）、前書きの形、2 つの言葉の版のずれ（ファイルごとに、見出しの数と並び、番号つきの手順の数、表の行の数、コードのかたまりの数、手順のファイルへの案内）、書いた命令と引数が本当にあること（`robustive <命令>` の名前と、`--` の引数が、使い方の文にあり、`--help` が 0）、ユースケースを足す手順（`add-usecase.md`）が名指しする土台の名前（`createHandOverToBackend`、`ScenarioOptions` など）が、`init` の置くファイル（見本つき）に本当にあること、写しの形。

### 7.2 写し方

- 置き場（案）: 設定のファイルのあるフォルダ（無ければ、流したフォルダ）の `.claude/skills/robustive/`。決まった置き場（Claude Code が読むのは `.claude/skills/` の下なので、規約の写し先 `rules.out` には寄らない）。
- 設定の `language` の版を写す。写しの形: 生成物であることを言うコメント 1 行（言語は、文の言語。`` <!-- <パッケージ> <版> のスキルの写し（生成物）。手で直さない。直すときは、<パッケージ> のスキルの文を直し、`robustive rules sync` を流す --> ``）を、`SKILL.md` は前書きの下（前書きと本文の間。前書きが初めの行のまま）に、ほかのファイルは頭に置く。時刻は入れない。
- `rules sync` と `init` が、ファイルごとに書く（中身が同じなら書かない）。言う文は、ファイルごとに 1 行（`rules sync` は `[gen]`／`[exists]`、`init` は `[gen]`／`[rewrite]`／`[exists]`）。言う順は、規約の写しのあと、`CLAUDE.md` の節の前。写し先にある、道具の知らないファイルは、消さない。
- `rules check` と `check`: ファイルごとに、`rules sync` の作るものと 1 バイトも違わないかを見る。無ければ `[ERROR]: <道>: no skill copy`、違えば `[ERROR]: <道>: the skill copy differs from the current skill text`（標準エラー。ファイルごと）のあとに `[HINT]: run robustive rules sync` を 1 行、で 1。全部が合えば `[ok]: <スキルのフォルダ>/`（標準出力。1 行）。書き換えない。
- `check` が見る条件は、規約の写しと同じ考え方（設定に欄 `rules` があるか、スキルのフォルダがあるとき）。言う順は、規約の写しのあと、`CLAUDE.md` の節の前。
- 試験がスキルの文を差し替える口は `Io.skillSource`（文の言語を引数に取る）。
- `CLAUDE.md` の節は、スキルの行（触らないファイルと、手順の案内）を、いつも出す（[init.md](init.md) の 8 節の「スキルのフォルダがあるときだけ」は、やめた）。

## 8. `projects` を書いた形

`projects` を書いた形では、規約の写し、スキル、`CLAUDE.md` の節の置き場と中身は、[projects.md](projects.md) の 9 節（役目ごとの根に配る）。
