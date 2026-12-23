# `robustive check` の言ったことを直す

直す向きは、いつも、コードを定義に合わせる。読めない書き方に合わせて、定義や図を曲げない。警告も、落ちなくても直す。書き方は、規約の写し（ドメイン（`src/domain`）の `robustive-definitions.md`、実装の `robustive-typescript.md`）に従う。

## 手順

1. `robustive check` を流し、標準出力（ユースケースごとの木と、数の行）と、標準エラー（`[ERROR]:`、`[WARN]:`、`[HINT]:`）を、全部読む。
2. 定義の誤りから直す（下の「定義の誤り」）。定義が変わると、ほかの結果も変わる。
3. 古いと言われた写しと表を、命令で作り直す（下の「写しと表の古さ」）。手で直さない。
4. 定義とコードの食い違いと、読めなかった式を、コードの側で直す（下の「定義とコードの食い違い」）。
5. 図の違い（`regressed`、`deviated`、`resolved`）を読み、直す（下の「図の違い」）。変えたとおりの違いなら、`robustive update` で図を作り直す。
6. もう一度 `robustive check` を流し、0 になるまで、2 から繰り返す。

## 定義の誤り

どれも、`--strict` でなくても落ちる。

| 言われること | 直し方 |
| --- | --- |
| `the @next scene "…" is not found`、`@next cannot be written on a goals scene`、`@from is no longer supported` | 元のシーンに、行き先のシーンの名前で `@next` を書く |
| `a scene with the same name is also in …` | 処理が違えば、名前を書き分ける。同じ処理なら 1 つにして、`@next` でつなぐ |
| `no static authorizations` | `Scenario` のクラスに `static authorizations` を書く |
| `… (nobody can start it)` | 始められる種別の並びに、そのシーンを足す |
| `the subject "…" cannot be used in a product whose architecture is …` | シーンの名前の主語を直す（`client-server` では `フロントエンドは…`／`バックエンドは…`） |
| `definitions in the type form … are not read` | 値で書く形（`export const XxxScenes = { … } satisfies Scenes`）に書き直す |

## 定義とコードの食い違い

| 言われること | 直し方 |
| --- | --- |
| `the code does not go to the next scene "…" in the definition`、`the code goes to the next scene "…", which is not in the definition` | behavior の `return` の行き先を、定義に合わせる。シナリオのほうを変えるなら、先に定義の `@next` を直し、図を人に確かめてもらう |
| `unread scene expressions` の一覧、`[regressed]: unread scene expression: …` | シーンを作る式を、behavior の処理の中か、そこから呼ぶ同じファイルの関数の中へ動かす。処理の鍵は `keys` の別名で書く |

## 図の違い

| 言われること | 直し方 |
| --- | --- |
| `[regressed]: operation with no call site: …` | 画面から `trigger(R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…))` で始める |
| `[regressed]: scene with no incoming edge: …` | `@next` か、behavior の `return` で、そのシーンへ入る |
| `[deviated]: …` | 変えたとおりなら、`robustive update` で図を作り直す。違えば、コードか定義を直す |
| `[resolved]: …` | `robustive update` で図を作り直す |
| `[pending]: …` | `NotImplementedYet` の印のガワを、次のシーンへの `return` に書き換える（`--strict` で落ちる） |
| `overlaps (…): …` | `robustive update` を流す。残れば、[diagram.md](diagram.md) の手順で直す |

誤り（赤）を増やしたら、直すか、PR の説明に理由を書く（画面をあとの段で作る、など）。`robustive update --accept-regressed` を使ってよいのは、`regressed` が、分かっていて残す赤（画面をまだ作っていない「呼び出し箇所なし」など）で、人が認めたときだけ。読めなかった式を残すためには使わない。

## 写しと表の古さ

| 言われること | 直し方 |
| --- | --- |
| `no rules copy`、`the rules copy differs from the current rules text` | `robustive rules sync` |
| `no skill copy`、`the skill copy differs from the current skill text` | `robustive rules sync` |
| `the robustive section differs from what rules sync would write` | `robustive rules sync`（`CLAUDE.md` の印の間を、手で直さない） |
| `the registry table is out of date` | `robustive scaffold` |

## 確かめること

- `robustive check` が 0 で終わる。
- 写し、登録の表、図のファイルを、手で書き換えていない。
- 定義を変えたときは、図を人に確かめてもらった。
