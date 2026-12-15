<!-- robustive: この目次は、visualize と update が作る。手で直さない -->
# ロバストネス図

## 誤り（1）

- **呼び出し箇所の無い操作**: placeOrder: alternatives/ユーザは注文を取り消す — [ユーザは注文を取り消す](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E6%B3%A8%E6%96%87%E3%82%92%E5%8F%96%E3%82%8A%E6%B6%88%E3%81%99.robustive.svg)

## placeOrder

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [ユーザは入荷の知らせを申し込む](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E5%85%A5%E8%8D%B7%E3%81%AE%E7%9F%A5%E3%82%89%E3%81%9B%E3%82%92%E7%94%B3%E3%81%97%E8%BE%BC%E3%82%80.robustive.svg) | | — | — | — |
| [ユーザは注文を取り消す](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E6%B3%A8%E6%96%87%E3%82%92%E5%8F%96%E3%82%8A%E6%B6%88%E3%81%99.robustive.svg) | NG: 呼び出し箇所の無い操作: alternatives/ユーザは注文を取り消す | — | — | — |
| [ユーザは注文ボタンを押す](placeOrder.%E3%83%A6%E3%83%BC%E3%82%B6%E3%81%AF%E6%B3%A8%E6%96%87%E3%83%9C%E3%82%BF%E3%83%B3%E3%82%92%E6%8A%BC%E3%81%99.robustive.svg) | | — | — | — |

## restock

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [エージェントは在庫の数を直す](restock.%E3%82%A8%E3%83%BC%E3%82%B8%E3%82%A7%E3%83%B3%E3%83%88%E3%81%AF%E5%9C%A8%E5%BA%AB%E3%81%AE%E6%95%B0%E3%82%92%E7%9B%B4%E3%81%99.robustive.svg) | | 2026-12-11 14:04 +09:00 | main | 3580cee+ |
| [サービスは入荷の予定を確かめる](restock.%E3%82%B5%E3%83%BC%E3%83%93%E3%82%B9%E3%81%AF%E5%85%A5%E8%8D%B7%E3%81%AE%E4%BA%88%E5%AE%9A%E3%82%92%E7%A2%BA%E3%81%8B%E3%82%81%E3%82%8B.robustive.svg) | | 2026-12-11 14:04 +09:00 | main | 3580cee+ |
| [システムは在庫の一覧を読む](restock.%E3%82%B7%E3%82%B9%E3%83%86%E3%83%A0%E3%81%AF%E5%9C%A8%E5%BA%AB%E3%81%AE%E4%B8%80%E8%A6%A7%E3%82%92%E8%AA%AD%E3%82%80.robustive.svg) | | 2026-12-11 14:04 +09:00 | main | 3580cee+ |
| [倉庫係は在庫を数え直す](restock.%E5%80%89%E5%BA%AB%E4%BF%82%E3%81%AF%E5%9C%A8%E5%BA%AB%E3%82%92%E6%95%B0%E3%81%88%E7%9B%B4%E3%81%99.robustive.svg) | | 2026-12-11 14:04 +09:00 | main | 3580cee+ |

## signIn

| 図 | 誤り | 作成 | ブランチ | コミット |
| --- | --- | --- | --- | --- |
| [signIn](signIn.robustive.svg) | | — | — | — |
