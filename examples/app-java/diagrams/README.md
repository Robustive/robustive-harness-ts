<!-- robustive: この目次は、visualize と update が作る。手で直さない -->
# ロバストネス図

## 誤り（5）

- **呼び出し箇所の無い操作**: catalog / searchBooks: basics/ユーザは本を探す — [searchBooks](catalog/searchBooks.robustive.svg)
- **呼び出し箇所の無い操作**: lending / borrowBook: basics/ユーザは本を借りる — [borrowBook](lending/borrowBook.robustive.svg)
- **呼び出し箇所の無い操作**: lending / returnBook: basics/ユーザは本を返す — [returnBook](lending/returnBook.robustive.svg)
- **入る線の無いシーン**: catalog / searchBooks: goals/見つからない場合_フロントエンドは何も無いことを伝える — [searchBooks](catalog/searchBooks.robustive.svg)
- **入る線の無いシーン**: lending / returnBook: goals/フロントエンドは返却を表示する — [returnBook](lending/returnBook.robustive.svg)

## フォルダ

| フォルダ | ユースケース | 図 | 誤り |
| --- | --- | --- | --- |
| [catalog](catalog/README.md) | 1 | 1 | 2 |
| [lending](lending/README.md) | 3 | 3 | 3 |
