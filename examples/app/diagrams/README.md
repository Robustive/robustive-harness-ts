<!-- robustive-d: この目次は、generate が作る。手で直さない -->
# ロバストネス図

## 誤り（1）

- **呼び出し箇所の無い操作**: placeOrder: alternatives/ユーザは注文を取り消す — [ユーザは注文を取り消す](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E6%B3%A8%E6%96%87%E3%82%92%E5%8F%96%E3%82%8A%E6%B6%88%E3%81%99.robustive.svg)

## placeOrder

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [ユーザは入荷の知らせを申し込む](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E5%85%A5%E8%8D%B7%E3%81%AE%E7%9F%A5%E3%82%89%E3%81%9B%E3%82%92%E7%94%B3%E3%81%97%E8%BE%BC%E3%82%80.robustive.svg) | | — | — | — |
| [ユーザは注文を取り消す](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E6%B3%A8%E6%96%87%E3%82%92%E5%8F%96%E3%82%8A%E6%B6%88%E3%81%99.robustive.svg) | NG: 呼び出し箇所の無い操作: alternatives/ユーザは注文を取り消す | — | — | — |
| [ユーザは注文ボタンを押す](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E6%B3%A8%E6%96%87%E3%83%9C%E3%82%BF%E3%83%B3%E3%82%92%E6%8A%BC%E3%81%99.robustive.svg) | | — | — | — |

## signIn

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [signIn](signIn.robustive.svg) | | — | — | — |
