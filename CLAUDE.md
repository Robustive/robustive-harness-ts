# robustive-harness-ts

Robustive-ts の Scenes の定義から、ロバストネス図を作る CLI。図は、画像として見られ、差分が文で読め、人が位置を直せる。

## ドキュメント運用

- `docs/SPEC.md` — 決定と、その理由。What と Why。決定と理由は、SPEC が正。細かい所は書かず、節ごとに `docs/specifications/` を案内する。
- `docs/decisions/` — 決定ごとの根拠（比べた案と選んだ理由）。
- `docs/specifications/` — 細かい所（言う文の全文、文の形、場合分け、並びの順、手順、止まったときの結果、欄や引数ごとの説明）。細かい所は、ここが正。決定と食い違ったら、SPEC が正。
- `docs/TASK-TREE.md` — 現在地。階層タスクとステータス。
- `docs/deploy/` — 配置の手順書（0 から作る手順）。
- `docs/init.md` — `robustive init` がやることの一覧（読むための説明。正は SPEC の 8.10 節と `docs/specifications/init.md`。`init` の動きを変えたら、ここも直す）。
- `docs/manual/` — 導入マニュアル（構成ごとに、Vite のスケルトンから CI まで。手元で通した手順を書く。`init`、`scaffold`、`check` の動きや出る文を変えたら、当たる所を直す）。
- `docs/LESSONS.md` — 作業の仕方の学び（追記のみ。同じ穴を踏みかけたときに引く）。`docs/UNRESOLVED.md` — 直ったが、説明できていないこと（追記のみ）。学びを、TASK-TREE に溜めない。
- `README.md`（英語）と `README.ja.md`（日本語）— 概要と、使い方。同じ中身を、2 つの言葉で持つ。
- `CLAUDE.md`（このファイル）— ルールのみ。

守ること:

1. 実装に着手する前に、`docs/SPEC.md` の該当節と、そこが案内する `docs/specifications/` の文書を読む。
2. 仕様が変わったら、コードより先に、文書を直す。決定と理由は `docs/SPEC.md`、細かい所は `docs/specifications/`。細かい所を、SPEC に書き足さない。
3. タスクの状態が変わったら、そのターンのうちに `docs/TASK-TREE.md` を更新する。
4. `docs/SPEC.md` に無い判断を迫られたら、実装せずに、ユーザーに確かめる。「未確定」と書いた所は、確かめるまで作らない。
5. README を直すときは、`README.md`（英語）と `README.ja.md`（日本語）の両方を、同じ変更で直す。片方だけを直さない。

文書の頭の `最終更新:` の行は、日付と、その改訂の 1 文だけにする。直すときは、行を置き換える。

## ユーザーへの問い合わせ

ユーザーに決めてもらうことは、次の形で訊く。

- 溜まってきたら、依存の深いほうから訊く（A が決まれば B が決まるなら、A から）。
- 質問は、テーマごとに 1 つずつ片付ける。
- まず「決定のための概要」を手短に伝え、そのあと、入力形式（AskUserQuestion）で尋ねる。同じテーマの確認なら、複数の質問を続けてよい。
- 複数の選択肢から選んでもらうときは、コードで具体例を示して、メリットとデメリットを比べる。

## 実装の進め方

実装（コードと試験を書くこと）は、サブエージェント（Opus 5.5）に任せる。メインのセッションは、自分では書かない。

1. メインのセッションが、段に分け、仕様の判断と、ユーザーへの確認を行う（サブエージェントに、仕様を決めさせない）。
2. サブエージェントに渡す: 目的、`docs/SPEC.md` の該当節、触るファイル、守る規約、流す試験と検査。
3. 書き終えたら、メインのセッションが、差分を読み、試験と検査を自分で流して確かめる。図は、自分の目で見る。
4. 確かめてから、コミットする。

仕様書と TASK-TREE の更新、調べものは、メインのセッションが行ってよい。

## コマンド

yarn 4（`nodeLinker: node-modules`）。Node は 20 以上。

```bash
yarn install
yarn test          # vitest（test/**/*.test.ts）
yarn lint          # eslint と prettier の検査（src/core が node: と typescript を読み込むと落ちる）
yarn typecheck     # tsc --noEmit（本体と、examples/app、examples/app-en、examples/app-java の見本のアプリと、editor/）
yarn build         # tsc で dist/ に出す（bin: dist/cli.js）
yarn editor:build  # esbuild で、エディタ（VS Code の拡張。editor/）の 2 つの束を editor/dist/ に出す
yarn format        # prettier で整形
yarn examples      # build のあと。examples/diagrams と examples/app/diagrams の図を、update --relayout で作り直す。examples/app-java の中立の形と Java を、scaffold で作り直す
node dist/cli.js visualize <Scenes のファイル…> [--source <フォルダかファイル…>] [--project <tsconfig>] [--trigger <名前>] [--navigate <名前>] [--views <名前>] [--entry "<バウンダリ>=<アクター>:<ファイルかフォルダ>"…] [--max-width <数>] --out <フォルダ> [--root <根のフォルダ>]   # 図の無いシナリオ（Scenes のファイル 1 つ）の図を、初めて作る。図がもうあれば断る（docs/SPEC.md の 8.5 節）。1 つの画面から 2 つ以上の操作が始まれば、操作ごとに分ける
node dist/cli.js update <visualize と同じ引数> [--relayout] [--accept-regressed]   # 今ある図と比べ、違いを言ってから、作り直す（位置は引き継ぐ。線の文字の置き場が無ければ、間をあける。--relayout で置き直す）。regressed のシナリオは、--accept-regressed が無ければ書き換えずに 1。重なりが残る図は、書かずに 1。端末では、書く前に訊く
node dist/cli.js visualize|update|check [<Scenes のファイル…>] [--config <ファイル>] [--env <名前>]   # 流したフォルダに robustive.config.ts があれば（か、--config で渡せば）、引数の代わりに、設定から読む（docs/SPEC.md の 8.2 節。見本は examples/app/robustive.config.ts）。Scenes のファイルを渡せば、そのユースケースだけ。設定の code.backend が "java" なら、Java の振る舞い（code.java.implementationMain の下）の線も読み、足し合わせる（docs/SPEC.md の 4.11 節）
node dist/cli.js scaffold [<Scenes のファイル…>] [--config <ファイル>]   # ドメインのあるユースケースの、TypeScript の雛形（behavior、choreography 2 つ、振る舞いの試験の骨組み <ユースケース>.behavior.spec.ts）を作る（docs/SPEC.md の 8.6 節、8.9 節）。もうある振る舞いの試験には、試験の無い道筋を言う。設定のファイルが要る（置き場は、設定の code）。もうあるファイルは書き換えず、足りないシーンのガワを言う。登録の表（requirements.generated.ts、choreographies.generated.ts）を毎回作り直す（権限の表は、書き換えない。docs/SPEC.md の 8.8 節）。設定の code.backend が "java" なら、バックエンドは、中立の形と Java（道具が持つ層は毎回。BehaviorDelegates を含む。骨組みは無いときだけ）を作る（docs/SPEC.md の 8.7 節）
node dist/cli.js init [--lang ja|en] [--backend typescript|java] [--base-package <Java のパッケージ>] [--example|--no-example]   # 流したフォルダ（package.json が要る）を、robustive 駆動開発を始められる形にする（docs/SPEC.md の 8.10 節、docs/specifications/init.md）。package.json に依存を足し（入れない）、tsconfig.json、robustive.config.ts、src/domain/usecases を無ければ作り、規約を写し、CLAUDE.md の印の間の節を書く。何度流しても同じ結果。端末では、引数に無いもの（言語、分けるか、バックエンド、見本）を訊く。言語（--lang。設定の language）は、設定のアクターの名前と CLAUDE.md の節の言葉を決める。rules sync も、CLAUDE.md に印があれば節を作り直し、rules check と check は、その古さを見る
node dist/cli.js init --projects [--frontend <名前>[,<名前>…]] [--backend-dir <名前>] [--contract <名前>] [--lang ja|en] --base-package <Java のパッケージ>   # 親で流し、プロジェクトを分けた形で始める（docs/specifications/projects.md の 13 節）。親に依存・projects つきの設定・ドメインの規約・コーディネーターの節とスキル、約束の根に src/domain の土台と endpoints.ts、フロントごとに tsconfig.json・src/implementation の土台・規約・節・スキル、バックエンドにフォルダ・規約・節・スキル。git init はしない。--example とは、まだ書けない。projects のある設定がもうあれば、--projects が無くても、この形
node dist/cli.js rules sync|check [--config <ファイル>]   # 設定に projects があれば、規約の写し、スキル、CLAUDE.md の節を、役目ごとの根（親、フロント、バックエンド）に配る・見る（docs/specifications/projects.md の 9 節）。規約の文（rules/typescript.md）を、プロダクトの .claude/rules/robustive-typescript.md に写す／写しが古くないかを見る（docs/SPEC.md の 8.3 節。写し先と paths: は、設定の rules の欄）。check も、写しがあれば見る。設定の code.backend が "java" なら、rules/java.md も robustive-java.md に写す・見る。ドメイン（src/domain。定義、証拠の型、@entity、画面の一覧）の規約（rules/definitions.md。設定の language が en なら definitions.en.md）を robustive-definitions.md に（paths: は rules.paths.definitions）、スキル（skills/robustive/<言語>/）を .claude/skills/robustive/ に、いつも写す・見る（docs/SPEC.md の 8.10 節）
node dist/cli.js check <visualize と同じ引数> [--project <名前>]   # --project（設定に projects があるときだけ）は、そのフロントかバックエンドの書く所（[pending]）だけを言う（docs/specifications/projects.md の 10 節）。基準（今の図と目次）と、今の定義とコードを比べ、違いを resolved／deviated／regressed／unchanged に分けて言う（docs/SPEC.md の 8.4 節）。1 にするのは、regressed（新しい赤、新しい読めなかった式）、重なり、規約の写しの古さ、登録の表の古さ（ファイルがあるときだけ。docs/SPEC.md の 8.8 節）、定義の @next の誤り（図に違いが無くても。docs/SPEC.md の 4.7 節）、static authorizations の無い Scenario のクラス（docs/SPEC.md の 4.12 節）、だれも始められないシーン（docs/SPEC.md の 4.12.1 節）、定義とコードの、次のシーンの食い違い（docs/SPEC.md の 4.7 節）、主語が、設定の architecture と合わないシーン（設定のファイルを使うときだけ。docs/SPEC.md の 4.10 節）。端末では、作り直すかを訊く。--strict（CI 用）は、unchanged でないものがあれば 1。書き換えない
node dist/cli.js show <図のファイル…> [--json]   # 図の中身と警告（直し方の手がかりつき）。図のファイルだけを読む
node dist/cli.js move <図> <記号の id> <列>,<行>   # エディタと同じ直し方。ほかに label <図> <線の id> <t>、name <図> <記号の id> below|above|left|right、split|merge <図> <記号の id>。置けなければ書き換えずに 1。id は単引用符で囲む
```

見本の図（`examples/diagrams/*.robustive.svg`、`examples/app/diagrams/*.robustive.svg`）は、文の見本。試験が、作り直した結果と 1 バイトずつ比べる。出力を変えたら、`yarn build && yarn examples` で作り直し、差分を読んでから持つ。

作業の完了を報告する前に、変えた所に最も近い試験、`yarn lint`、`yarn typecheck` を通す。

## このプロジェクト固有の注意

- **同じ入力からは、1 バイトも違わない出力を作る。** 時刻、乱数、環境で変わる値、順序の決まっていない列挙を、出力に入れない。差分が文で読める、という要件の土台。
- **記号（アクター、バウンダリ、コントロール、エンティティ）と、その名前の文字は、重ねない。** これは必須。線の重なりは、減らす努力をするもの（`docs/SPEC.md` の 2 節）。
- **人が直した位置を、消さない。** 作り直しでは、今のファイルの位置を引き継ぐ（`docs/SPEC.md` の 6 節）。
- 図の中身（何があり、何につながるか）の正は、Scenes の定義と behavior。図のファイルを、中身の正にしない。
- 実行時の依存は、`typescript`（定義を読むため）だけ。足すときは、ユーザーに確かめる。
- 読む所（`src/read/`。Node とコンパイラに寄る）と、置く・描く所（`src/core/`。何にも寄らない純粋な関数）を、分ける。`src/core/` に、`node:` の機能と、`typescript` を、読み込まない（あとで、エディタの画面が、そのまま使う）。
- 試験の見本（fixture）は、このリポジトリのために書く。ほかのリポジトリ（Inspector など）のコードを、写して入れない。手元で試すのは、よい。
- `@robustive/robustive-ts` と Inspector のリポジトリは、このリポジトリからは直さない。
- 生成物（`dist/`）は、編集・コミットしない。
- コードの整形は Prettier（セミコロン無し、ダブルクォート、末尾カンマ無し、100 桁）。
