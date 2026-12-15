<!-- robustive: この目次は、visualize と update が作る。手で直さない -->
# ロバストネス図

## 誤り（3）

- **呼び出し箇所の無い操作**: borrowBook: basics/ユーザは本を借りる — [borrowBook](borrowBook.robustive.svg)
- **呼び出し箇所の無い操作**: returnBook: basics/ユーザは本を返す — [returnBook](returnBook.robustive.svg)
- **入る線の無いシーン**: returnBook: goals/フロントエンドは返却を表示する — [returnBook](returnBook.robustive.svg)

## borrowBook

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [borrowBook](borrowBook.robustive.svg) | NG: 呼び出し箇所の無い操作: basics/ユーザは本を借りる | 2026-12-15 21:53 +09:00 | main | 0988581+ |

## remindOverdueLoans

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [remindOverdueLoans](remindOverdueLoans.robustive.svg) | | 2026-12-15 21:53 +09:00 | main | 0988581+ |

## returnBook

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [returnBook](returnBook.robustive.svg) | NG: 呼び出し箇所の無い操作: basics/ユーザは本を返す。入る線の無いシーン: goals/フロントエンドは返却を表示する | 2026-12-15 21:53 +09:00 | main | 0988581+ |
