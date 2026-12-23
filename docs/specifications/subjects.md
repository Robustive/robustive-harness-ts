# 主語の一覧と、英語のシーンの名前の細かい所

最終更新: 2026-12-23（初版。SPEC から、細かい所を受け取った）

正は [SPEC](../SPEC.md) の 4.10 節（細かい所は、案）。ここは、その場合分けと、言う文の詳しい説明。食い違ったら SPEC が正。根拠は [decisions/028](../decisions/028-english-scene-names.md)、[decisions/029](../decisions/029-subjects-in-config.md)、[decisions/039](../decisions/039-architecture.md)。設定の欄 `subjects` の書き方と誤りは [config-file.md](config-file.md) の subjects の節。`static authorizations` の鍵に付ける名前は [authorizations.md](authorizations.md)。

作りの置き場: 主語の一覧と名前の読み方は `src/core/sceneName.ts`、言う所は `src/command.ts`。

## 1. 名前からの、主語の取り方

- 日本語: 条件（初めの `場合_` まで）を除いた名前が、`<主語>は` で始まる。
- 英語: キャメルケース。条件は、`_` の前（日本語の `〜場合_` と、同じ仕組み）。主語は、条件を除いた名前の、頭の語（大文字と小文字は、区別しない）。`userClicksSignInButton`、`accountExists_backendStartsSession`。
  - 英語の主語は、頭の 1 語だけで比べる（2 語の主語は、書けない）。
  - 語の分け方では、数字は、前の語につける。
- 英語か、日本語かは、シーンの名前ごとに見分ける（案）: 名前が、ASCII の文字（英数字と `_`）だけなら、英語の形として読む。
- アクターの名前: 一覧に書いた文字（`エージェント`）。英語は、頭を大文字にしたもの（`user` → `User`）。注記 `@actor` があれば、そちら（SPEC の 4.7 節）。`static authorizations` のある定義では、鍵から作る（[authorizations.md](authorizations.md)）。

## 2. 主語の警告

どの命令も、定義を読んだら、標準エラーに言う。図は、変えない（警告だけ）。`check` は、落とさない。

- **一覧に無い主語**: 主語ごとに 1 度、初めて出たシーンを添えて言う: `[WARN]: <ファイル>: <定義>: <コース>/<シーン>: the subject "<主語>" is not in the list; add it to subjects in the config`。図では、入口のデータにあれば、アクター。無ければ、主語をアクターとして、直に線を引く（SPEC の 4.1 節、4.4.1 節）。
- **goals のシーンの主語が、アクター**（`サービスは…`、`ユーザは…`、設定で足したアクター。英語も）: シーンごとに言う: `[WARN]: <ファイル>: <定義>: <コース>/<シーン>: the subject of a goals scene is an actor (<主語>); <直す先>`。
  - 直す先は、設定の `architecture` に合わせる（案）: `standalone` なら `change it to "システムは"`。`client-server` と、設定のファイルを使わない流し方では、`change it to "バックエンドは" or "フロントエンドは"`。
  - 図は、コントロール（goals のシーンは、主語にかかわらず、コントロール）。

## 3. 設定の `architecture` と合わない主語

- **誤りの文**（標準エラー。`[WARN]: <ファイル>: <定義>: <コース>/<シーン>: …`。`"…"` の中は、名前に書かれた主語の文字）:
  - `client-server` で、システムの主語: `the subject "システム" cannot be used in a product whose architecture is client-server (change it to "フロントエンドは…" or "バックエンドは…")`
  - `standalone` で、フロントエンドかバックエンドの主語: `the subject "フロントエンド" cannot be used in a product whose architecture is standalone (write architecture: "client-server" in the config, or change it to "システムは…")`
- `visualize`、`update`、`check`、`scaffold` のどれも、定義を読んだら言う（同じ警告は、1 度だけ）。
- `check` は、1 つでもあれば、`--strict` でなくても、1。違いの数には、入れない。終わりに `[ERROR]: some scenes have a subject that does not match the architecture in the config (<数>; see the warnings above)` と、`[HINT]: fix the subject in the scene name (or fix the architecture in the config)` を言う。
- 図と雛形は、作る（主語の読み方は、変えない）。
- バックエンドが Java（`code.backend: "java"`）で、`architecture` が無いか `"standalone"` なら、設定の誤り（終わりの符号 2。文に、`architecture: "client-server"` と書くことを言う）。
- 設定のファイルを使わない流し方（引数だけ）では、この検査をしない。
- 設定の欄 `subjects.system`（文字の並び）は、既定の `システム`、`system` に、足される。ほかの種類の主語と重なれば、設定の誤り（`subjects` のほかの欄の決まりと同じ）。

## 4. 英語の名前を、図に出す文字（案）

- 語に分け、空白でつなぐ。文の頭の語は、頭を大文字に、ほかは、小文字に（全部が大文字の語 — `ID`、`MCP` — は、そのまま）。
- 語の切れ目は、小文字から大文字へ変わる所と、大文字の並びのあとに小文字が来る所の、手前。
- `userClicksSignInButton` → `User clicks sign in button`。条件 `accountExists` → `Account exists`。
- 行の終わりに来た空白は、幅に数えず、描かない。
- 道具が書く、図の中の決まった文字（「呼び出し箇所なし」→ `No call site`、「（元の画面）」→ `(same screen)`）は、そのシナリオのシーンの名前が、全部、英語の形なら、英語で出す（設定の欄は、足さない）。記号の id の形は、変えない（位置の引き継ぎと、基準との比べを、変えないため）。

## 5. 見本

- `examples/app-en/`: 英語の見本（サインインのシナリオ 1 つと、その behavior、画面、図）。`README.md`（英語）の頭の図は、これ。
