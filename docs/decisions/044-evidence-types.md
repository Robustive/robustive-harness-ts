# 044 証拠の型（`Evidence<…>`）を、道具が持つ。Java は、sealed な interface と、手書きの 1 ファイル

- 日付: 2026-12-22
- SPEC: 8.7.1 節

## きっかけ

prototype-boilerplate が、「権限を確かめた証拠の値」を、型の印で表すようになった（先方の D-55、D-56。Inspector の決定 839 と同じ考え）。

```ts
declare const accountReadMark: unique symbol
export type AccountReadAccess = { readonly accountId: AccountId } & { readonly [accountReadMark]: true }
```

これを取り込んだ robustive-java-poc で、`scaffold` が止まった（印の項目を、Java に直せない。「Java の識別子にならない名前」「文字でない決まった値」）。Java が 1 つも作れない。

## 比べた案

Java への出し方:

- ア: 印の項目を読み飛ばして、ただの record を出す（Java では、だれでも作れる。証拠の意味が無くなる）。
- イ: 道具が、作る口を絞った型を出す。
- ウ: 道具は作らず、プロダクトが手で書いた型を、設定で結ぶ。

→ イ（ユーザー: Robustive の範囲の外だが、守りは大事）。

見分け方:

- 形（物 ＆ `{ readonly [unique symbol]: true }`）で見分ける（今の定義を、書き直さずに読める）。
- 道具が出す型 `Evidence<…>` で書いたものだけ（書き方が 1 つに揃う。プロダクトは、道具を依存に入れる。今の定義は、書き直す）。

→ 道具の型だけ（ユーザー）。

Java で、作る口を絞る形:

- 同じパッケージ（コンストラクタを、パッケージの中だけに。型は、道具が毎回作り直せる。守りは、TypeScript と同じくらい）。
- 手書きの 1 ファイル（private のコンストラクタと、作る関数を、同じクラスに。TypeScript と同じ形で、守りは強い。型を、道具が直せない）。
- **sealed な interface（道具が毎回作る）と、手書きの 1 ファイル（実装と、作る関数）**（ユーザーの案: 型を外に置いて、道具が直せるように）。
- Generics の `Evidence<M, T>`（手書きは少ない。使う所が長い。印を含む関係を表しにくい。キャストで破れる）。

→ sealed な interface と、手書きの 1 ファイル（ユーザー）。

## 確かめたこと（小さな写し。JDK 25）

- ふつうに作って使う: コンパイルが通り、動く（`-Xlint:all` で警告なし）。
- 外のパッケージ、同じパッケージで interface を実装する: コンパイルの誤り（`permits` に無い）。
- 同じパッケージから、実装を `new` する: コンパイルの誤り（private）。
- 生成物の interface に項目を足す（手書きが古いまま）: コンパイルの誤り。
- 実装を record にして、コンストラクタを private にする: Java が断る（record のコンストラクタは、record 自身より狭くできない）。実装は、ふつうの final のクラスにする。

## 案として決めた所（メイン）

- 手書きのクラスの名前は、TypeScript のファイルの名前から（`accountEvidence.ts` → `AccountEvidence`）。置き場は `<base>.domain.models`、設定の `code.java.domainMain`。
- 作る関数のガワは、証拠の型ごとに 1 つ（`<型の名前の頭を小文字に>Of()`。引数は、プロダクトが書く）。
- 置けない所: 入口の型、入口のあるシーンの値、フロントエンドのシーンと goals の値。置ける所: 入口の無いバックエンドのシーンの値と、指示。
