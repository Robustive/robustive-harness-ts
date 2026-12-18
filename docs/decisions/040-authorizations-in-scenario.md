# 040 権限の表への差し込みをやめ、`static authorizations` の無い Scenario を言う

- 決めた日: 2026-12-18（ユーザー）
- 正: `docs/SPEC.md` の 4.12 節、8.8 節

## きっかけ

Robustive-ts 1.5.0 で、だれが始められるかの正が、Scenario のクラスの `static authorizations`（全部の Scenario に要る）に移り、アクターの `isAuthorizedTo` が消えた。`scaffold` が、プロダクトの権限の表（`USECASE_AUTHORIZATION`）に、足りない行を全部 `false` で差し込む仕組み（036）は、役目が無くなった。

## 比べた案

| 案 | 道具がすること | 取らなかった理由 |
| --- | --- | --- |
| A（取った） | 差し込みをやめる。`authorizations` の無い Scenario を、名指しで全部言う | — |
| B | 差し込みをやめるだけ | 足りないことが、型の誤り（先頭の数件）でしか分からない |
| C | 定義のファイルに `static readonly authorizations = {}` を差し込む | 人が確かめる正（定義）を、道具が書き換える |

## 細かい決め

- 重さ: いつも誤り（`check` は 1）。まだ 1.4.0 のプロダクトは、気にしない（ユーザー）。
- バックエンドが Java のプロダクトでも、差し込みは、今、やめる（ユーザー）。Java の `UsecaseAuthorization` は、Java の層を 1.5.0 に合わせるまで、今の表の写しのまま。行は、人が足す。
- 中身（種別、入口）を読んで、図と試験に使うことは、まだ決めていない。
