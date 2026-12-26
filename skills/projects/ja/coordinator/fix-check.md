# `robustive check` の言ったことを直す（コーディネーター）

直す向きは、いつも、コードを定義に合わせる。読めない書き方に合わせて、定義や図を曲げない。警告も、落ちなくても直す。コーディネーターが直すのは、定義と図の側と、道具が作るものの古さ。フロントとバックエンドのコードの側のものは、その側へ渡す（1 人なら、その側のフォルダへ移り、そこのスキルの手順で直す）。

## 手順

1. 親で `robustive check` を流し、標準出力（見出しごとの木と、数の行）と、標準エラー（`[ERROR]:`、`[WARN]:`、`[HINT]:`）を、全部読む。
2. 定義の誤りから直す（下の「定義の誤り」）。定義が変わると、ほかの結果も変わる。
3. 古いと言われた生成物と写しを、命令で作り直す（下の「生成物と写しの古さ」）。手で直さない。
4. 図の違い（`regressed`、`deviated`、`resolved`）を読み、直す（下の「図の違い」）。
5. コードの側のもの（下の「その側へ渡すもの」）を、その側へ渡す。
6. もう一度 `robustive check` を流し、0 になるまで、2 から繰り返す。

## 定義の誤り

どれも、`--strict` でなくても落ちる。

| 言われること | 直し方 |
| --- | --- |
| `the @next scene "…" is not found`、`@next cannot be written on a goals scene`、`@from is no longer supported` | 元のシーンに、行き先のシーンの名前で `@next` を書く |
| `a scene with the same name is also in …` | 処理が違えば、名前を書き分ける。同じ処理なら 1 つにして、`@next` でつなぐ |
| `no static authorizations` | `Scenario` のクラスに `static authorizations` を書く |
| `… (nobody can start it)` | 始められる種別の並びに、そのシーンを足す |
| `the subject "…" cannot be used in a product whose architecture is …` | シーンの名前の主語を直す（`フロントエンドは…`／`バックエンドは…`） |
| `the actor kind … is in no static authorizations of the definitions` | 設定の `projects.frontend` の種別か、定義の `static authorizations` を直す |
| `a file of entry point types that matches no use case` | 入口の型のファイルの名前を、`<ドメイン>/<ユースケース>.endpoints.ts` に合わせる |

## 生成物と写しの古さ

| 言われること | 直し方 |
| --- | --- |
| `no rules copy`、`the rules copy differs from the current rules text`、`no skill copy`、`the skill copy differs from the current skill text` | `robustive rules sync` |
| `the robustive section differs from what rules sync would write` | `robustive rules sync`（どのフォルダの `CLAUDE.md` でも、印の間を、手で直さない） |
| `a rules copy from before projects remains` | 親の `.claude/rules/` に残った、前の形の実装の規約の写し（`robustive-typescript.md`、`robustive-java.md`）を消す（道具は、消さない。`robustive-definitions.md` は、親が正しい置き場なので、消さない） |
| `the registry table is out of date`、`the neutral contract differs from the current definitions`、`the Java layer owned by the tool differs from the current definitions`、`missing skeletons` | `robustive scaffold` |
| `the project "…" is not found` | プロジェクトのフォルダを、設定のとおりに、親の下に並べる（道具は、フォルダを作らない） |

## 図の違い

| 言われること | 直し方 |
| --- | --- |
| `[regressed]: scene with no incoming edge: …` | 定義の `@next` で、そのシーンへ入る。コードの `return` が足りないなら、その側へ渡す |
| `[deviated]: …` | 変えたとおりなら、`robustive update` で図を作り直す。違えば、定義を直すか、コードの側へ渡す |
| `[resolved]: …` | `robustive update` で図を作り直す |
| `overlaps (…): …` | `robustive update` を流す。残れば、[diagram.md](diagram.md) の手順で直す |

誤り（赤）を増やしたら、直すか、PR の説明に理由を書く（画面をあとの段で作る、など）。`robustive update --accept-regressed` を使ってよいのは、`regressed` が、分かっていて残す赤（画面をまだ作っていない「呼び出し箇所なし」など）で、人が認めたときだけ。読めなかった式を残すためには使わない。

## その側へ渡すもの

行のファイルの道で、どの側のものかが分かる。

| 言われること | 渡す先 |
| --- | --- |
| `[pending]: …` | 行のファイルのある側（その側は、`robustive check --project <名前>` で、自分の分だけを見る） |
| `[regressed]: operation with no call site: …` | そのユースケースを始めるフロント（画面から始める） |
| `the code does not go to the next scene "…" in the definition`、`the code goes to the next scene "…", which is not in the definition` | 行のファイルのある側。シナリオのほうを変えるなら、先に定義の `@next` を直し、図を人に確かめてもらう |
| `unread scene expressions` の一覧、`[regressed]: unread scene expression: …` | 行のファイルのある側 |
| `the entry point types disagree`、`the entry point type … is declared in the behavior` | 行のファイルのあるフロント |

## 確かめること

- 親で流した `robustive check` が 0 で終わる。
- 写し、生成物、図のファイルを、手で書き換えていない。
- 定義を変えたときは、図を人に確かめてもらった。
