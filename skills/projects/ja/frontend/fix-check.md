# `robustive check --project` の言ったことを直す（フロント）

フロントが直すのは、このフォルダの TypeScript のコードと試験（定義に合わせる）。定義、図、生成物、写しの側のものは、コーディネーターに頼む（1 人なら、親のフォルダへ移り、親のスキル `robustive` の手順で直す）。

## 手順

1. `robustive check --project <このフロントの名前>` を流し、標準出力と標準エラー（`[ERROR]:`、`[WARN]:`、`[HINT]:`）を、全部読む。
2. 行の道が、このフォルダの下のものを、下の表のとおりに直す。
3. ほかのもの（定義の誤り、古い写しや生成物）は、言われた文を添えて、コーディネーターに頼む。
4. 終わりの番号は、このフロントの検査だけで決まる。ほかの側の問題（約束の根、図、バックエンド、ほかのフロント、親）は、行を出さず、終わりの `[INFO]: problems outside this project do not fail it (…); …` の 1 行で言うだけ（括弧の中が、どこのものか）。それを理由に、このフロントの PR を止めない。ここが緑でも、全体が合っているとは限らないので、全体は、親で `robustive check` を流すコーディネーターに任せる。
5. もう一度流し、このフォルダの分が無くなるまで、2 から繰り返す。`check` は、behavior や choreography が丸ごと無いこと（種別を並べたフロントの、choreography のファイルが無いことは言う）、choreography の鍵の過不足を見ないので、型の検査（`tsc --noEmit` など）も流す。

## このフォルダで直すもの

| 言われること | 直し方 |
| --- | --- |
| `[pending]: …` | 印のガワを、次のシーンへの `return` に書き換える（バックエンドのシーンと入口に残った `NotImplementedYet` は、`RunsInBackend: …` の形に置き換える。[implement.md](implement.md) の手順 5） |
| `[regressed]: operation with no call site: …` | 画面から、そのシーンでユースケースを始める（`trigger(R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…))`） |
| `the code does not go to the next scene "…" in the definition`、`the code goes to the next scene "…", which is not in the definition` | behavior の `return` の行き先を、定義に合わせる。シナリオのほうを変えたいなら、コーディネーターに頼む |
| `unread scene expressions` の一覧、`[regressed]: unread scene expression: …` | シーンを作る式を、behavior の処理の中か、そこから呼ぶ同じファイルの関数の中へ動かす。処理の鍵は `keys` の別名で書く |
| `the entry point types disagree` | behavior の `WithEndpoints` の 3 つめの型引数を、定義の隣のファイルから読み込んだ `<Usecase>Endpoints` にする |
| `the entry point type … is declared in the behavior` | behavior の `<Usecase>Endpoints` の宣言を消し、定義の隣のファイルから読み込む |
| `the frontend choreography of <ドメイン>.<ユースケース> is missing` | コーディネーターに、親で `robustive scaffold` を流してもらう（雛形と、このフロントの登録の表を作る。手で作らない） |
| このフォルダの `the rules copy differs …`、`the skill copy differs …`、`the robustive section differs …` | コーディネーターに `robustive rules sync` を頼む（手で直さない） |

## 確かめること

- `robustive check --project <このフロントの名前>` が 0 で終わり、`[pending]` の行が無い。型の検査も通る。
- 定義、図、写し、生成物を、手で書き換えていない。
