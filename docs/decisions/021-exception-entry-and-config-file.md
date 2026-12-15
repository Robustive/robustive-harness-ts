# 021 例外の入口と、設定のファイル

日付: 2026-12-15

## 決めたこと

- 例外の入口（ユーザーの決定）: 入口のファイルの中の、シーンを作る式（`R.<domain>.<usecase>.<コース>.<シーン>(…)`）も、入口のデータと同じに読む。処理の外でシーンを作ってよいのは、入口として渡したファイルの中だけ。
- 設定のファイル（ユーザーの決定。細かい所は、案）: プロダクトの根に、`robustive.config.ts` を置き、今の引数の全部と、入口（例外を含む）を書く。命令を、引数なしで流せる。

## 比べた案

- バックエンドの入口が、自分でシーンを作る所も、読めなかった式として言い続ける（コードを直してもらう）。
- 入口を、引数（`--entry`）だけで渡し続ける。プロダクトが、引数を組み立てるスクリプト（Inspector の `scripts/diagrams.sh`）を持つ。

## 選んだ理由

- バックエンドの入口が、ふつうの口（Inspector の `robustiveHandler`）を通らず、自分でシーンを作って始める所がある（Inspector の `signInHandler`。Google の OAuth の戻りだけが、こう書かれている）。
- 設定のファイルなら、例外の理由を、コメントで書ける。
- プロダクトの `package.json` は、`"gen:diagram": "robustive generate"`、`"check": "robustive check"` と書くだけで済む。
- 設定のファイルは、実行して読む（プロダクトのコードは、読むだけで実行しない — D-7 — が、設定は別）。依存している `typescript` で、JavaScript に直してから、読み込む（依存は、足さない）。

## 経緯

- Inspector の写しで、`signInHandler` を入口に渡すと、読めなかった式は 1 件（`withOwner`）になり、signIn の図に「Google → OAuthコールバック → アカウントを確かめる」が出る（TASK-TREE の T-7.1）。
- 設定のファイルで、引数を組み立てるスクリプトを置き換えるのは、プロダクトの側の仕事（T-7.5）。

## SPEC の該当の節

[SPEC](../SPEC.md) の 4.4.1 節、8.2 節。細かい所は [specifications/config-file.md](../specifications/config-file.md)、[specifications/reading-code.md](../specifications/reading-code.md)。
