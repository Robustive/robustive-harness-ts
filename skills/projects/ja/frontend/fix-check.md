# `robustive check --project` の言ったことを直す（フロント）

フロントが直すのは、このフォルダの TypeScript のコードと試験（定義に合わせる）。定義、図、生成物、写しの側のものは、コーディネーターに頼む（1 人なら、親のフォルダへ移り、親のスキル `robustive` の手順で直す）。

## 手順

1. `robustive check --project <このフロントの名前>` を流し、標準出力と標準エラー（`[ERROR]:`、`[WARN]:`、`[HINT]:`）を、全部読む。
2. 行の道が、このフォルダの下のものを、下の表のとおりに直す。
3. ほかのもの（定義の誤り、図の違い、古い写しや生成物、ほかの側のファイルの行）は、言われた文を添えて、コーディネーターに頼む。
4. もう一度流し、このフォルダの分が無くなるまで、2 から繰り返す。

## このフォルダで直すもの

| 言われること | 直し方 |
| --- | --- |
| `[pending]: …` | 印のガワを、次のシーンへの `return` に書き換える（バックエンドのシーンと入口に残った `NotImplementedYet` は、`RunsInBackend: …` の形に置き換える。[implement.md](implement.md) の手順 5） |
| `[regressed]: operation with no call site: …` | 画面から、そのシーンでユースケースを始める（`trigger(R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…))`） |
| `the code does not go to the next scene "…" in the definition`、`the code goes to the next scene "…", which is not in the definition` | behavior の `return` の行き先を、定義に合わせる。シナリオのほうを変えたいなら、コーディネーターに頼む |
| `unread scene expressions` の一覧、`[regressed]: unread scene expression: …` | シーンを作る式を、behavior の処理の中か、そこから呼ぶ同じファイルの関数の中へ動かす。処理の鍵は `keys` の別名で書く |
| `the entry point types disagree` | behavior の `WithEndpoints` の 3 つめの型引数を、定義の隣のファイルから読み込んだ `<Usecase>Endpoints` にする |
| `the entry point type … is declared in the behavior` | behavior の `<Usecase>Endpoints` の宣言を消し、定義の隣のファイルから読み込む |
| このフォルダの `the rules copy differs …`、`the skill copy differs …`、`the robustive section differs …` | コーディネーターに `robustive rules sync` を頼む（手で直さない） |

## 確かめること

- `robustive check --project <このフロントの名前>` が 0 で終わり、`[pending]` の行が無い。
- 定義、図、写し、生成物を、手で書き換えていない。
