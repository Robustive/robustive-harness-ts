# `robustive check --project` の言ったことを直す（バックエンド）

バックエンドが直すのは、手で書く層の Java のコードと試験（定義に合わせる）。`check --project` は、このフォルダの分だけを言う。ほかの側のものと、定義、図、生成物、写しの側のものは、コーディネーターに頼む。

## 手順

1. `robustive check --project <バックエンドの名前>` を流し、標準出力と標準エラーを、全部読む。言うのは、このフォルダの `[pending]`、このフォルダの持ち物（約束の根の `scenes.json` から作った Java の層と骨組み、規約の写し、`CLAUDE.md` の節、スキル）の検査、定義の誤り、元のシーンがバックエンドで動く次のシーンの食い違い。終わりの番号は、これだけで決まる。
2. 下の「このフォルダで直すもの」を直す。
3. 下の「コーディネーターに頼むもの」は、言われた文を添えて頼む。
4. 終わりに `[INFO]: problems outside this project do not fail it (…); …` が出たら、このフォルダの外の問題（括弧の中が、どこのものか: 約束の根、図、フロント、親）。番号には入らないので、このフォルダの PR は、それで止めない。全体は、コーディネーターが、親で `robustive check` を流して確かめる（緑でも、全体が合っているとは限らない）。
5. もう一度流し、0 になるまで、2 から繰り返す。

## このフォルダで直すもの

| 言われること | 直し方 |
| --- | --- |
| `[pending]: entry of …`、`[pending]: …` | 印のメソッドを、次のシーンへの `return` に書き換える（[implement.md](implement.md) の手順 3、4） |
| 読めなかった式（`the scene is made without the use case and course names`、`outside the behavior class`、`inside a field (a lambda, for example) of the behavior class`、`inside the behavior class, but in a method that no scene method reaches`） | `robustive-java.md` の決まり 3、4、6 のとおりに書き直す（シーンは `new <Usecase>.<コース>.<シーン>(…)` と書き、振る舞いのクラスの、シーンのメソッドか、そこから呼ぶメソッドの中で作る） |
| `the code does not go to the next scene "…" in the definition`、`the code goes to the next scene "…", which is not in the definition` | `return` の行き先を、定義に合わせる。シナリオのほうを変えたいなら、コーディネーターに頼む |

## コーディネーターに頼むもの

| 言われること | 頼むこと |
| --- | --- |
| `no neutral contract`、`the Java layer owned by the tool differs from the current definitions`、`missing skeletons` | `robustive scaffold`（道具が持つ層を、手で直さない。親の枝の `scaffold` が書いたものが、このフォルダの同じ名前の枝に入っているかも確かめる） |
| このフォルダの `the rules copy differs …`、`the skill copy differs …`、`the robustive section differs …` | `robustive rules sync`（手で直さない） |

## 確かめること

- `robustive check --project <バックエンドの名前>` が 0 で終わり、`[pending]` の行が無い。
- 道具が持つ層、中立の形、写しを、手で書き換えていない。
