# 022 規約の文の正を持ち、プロダクトに「写す」

日付: 2026-12-15

## 決めたこと

- 読み手が、何を手がかりにするかを、書き手（人と、エージェント）が、書く前に読める文にする。書き方の決まりの正は、robustive-harness-ts に置く（`rules/typescript.md`。申し送りの段 2。ユーザーの決定）。
- 載せるのは、読み手が手がかりにする全部（ユーザーの決定）。
- 規約の文の中のコード（例）と、試験を、1 つの源にする（ユーザーの決定）。
- 規約の文を、プロダクトの `.claude/rules/` に「写す」（`robustive rules sync`）。写しが古くないかを、`robustive rules check` と `check` が見る（申し送りの段 3。ユーザーの決定）。写し先と `paths:` は、設定のファイルだけから渡す（ユーザーの決定）。

## 比べた案

- 決まりの正を、プロダクトの側（`.claude/rules/` の手書きの文）に置く。
- 規約の文を、写さずに、プロダクトの `CLAUDE.md` から、`node_modules` の中の文を「指す」。
- プラグインとして配る。
- 写し先と `paths:` を、引数で渡す。

## 選んだ理由

- 正を robustive-harness-ts に置くのは、読み手と、決まりが、別々に直されて、ずれないように。
- 例と試験を 1 つの源にする: 規約の文の中のコードを、試験が取り出して、読み手に流す。規約の文にある例の名前と、試験の表の名前が、過不足なく合うことも、試験が見る（例を足して、試験を足し忘れると、落ちる）。
- 「写す」を選ぶ理由（申し送り — robustive-java-poc の `docs/handoff/robustive-d-rules.md` の段 3 — の比べ）:
  - レビューで、差分が見える。
  - 依存を入れる前でも、読める。
  - 入れ方（PnP など）で、道が変わらない。
  - `paths:` の指定が、そのまま使える。
  - robustive-java-poc の「生成物は、リポジトリに持ち、流し忘れは、検査で落とす」（`contract:generate` / `contract:check`）と、同じ型。
- 申し送りが挙げた、確かめていない所: Claude Code が、`CLAUDE.md` から、`node_modules` の中のファイルを読み込めるか。`.claude/rules/` に、リンクを置けるか。プラグインとして配る道（npm の依存の版と、プラグインの版が、別々に動くので、合いにくい見込み）。「指す」形や、プラグインを選ぶなら、先に、公式の文書で確かめる。
- `check` も写しを見るのは、1.3 節の「1 つの口」。

## 経緯

- 申し送りの案では、命令は `robustive-d rules sync [--out .claude/rules] [--lang typescript,java]` で、引数で写し先と言語を渡す形だった。写し先と `paths:` は、設定のファイルだけから渡す形に決めた。
- 名前を改めたので、写しのファイルの名前も `robustive-d-typescript.md` から `robustive-typescript.md` に変わった（[027](027-name-and-distribution.md)）。

## SPEC の該当の節

[SPEC](../SPEC.md) の 4.9 節、8.3 節。細かい所は [specifications/rules.md](../specifications/rules.md)。
