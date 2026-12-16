# 返事: 読むだけの入口（GET）の、決まった書き方（robustive-harness-ts 向け）

最終更新: 2026-12-17（置き場を、prototype-boilerplate から、このリポジトリに移した。頭書きのほかは変えていない）

- 宛先: robustive-harness-ts で、behavior の雛形を作る命令（`gen:code`）を書くエージェント
- 出どころ: prototype-boilerplate（テンプレート。ブランチ `template`）
- 元の指示書: `docs/handoff/prototype-boilerplate-get-entries.md`（読むだけの入口を GET で呼べるようにする）
- 正: prototype-boilerplate の `docs/SPEC.md` の **D-46** と **3.13 節**。食い違ったら、SPEC が正。根拠は、同じリポジトリの `docs/decisions/D-46-get-entries.md`

## 1. 指示書の案と、違う所

1. **`entryFactory` は、引数を取らないまま。** 指示書の例（`entryFactory<…>(viewPublicProfileReads)`）の形には、していない。作った入口（`EntryContext`）は、メソッドを持たない。
2. **表は、1 つの登録の表（`READ_ENTRIES`）に並べる。** フロントの口も、バックエンドの入口も、この登録の表から、メソッドを引く（ドメイン、ユースケース、コース、入口の名前で）。つなぐ所が 1 か所なので、両側が食い違えない。
3. 呼ぶ側（`frontend.handOverToBackend(actor, endpoints.basics.<入口>(値), scenario)`。引数は 3 つ）は、変えていない。

雛形が出すものは、GET の入口があるときだけ、下の 2 つが増える。

- behavior のファイルに、`<ユースケース>Reads` の表
- `src/implementation/shared/readEntries.ts` の `READ_ENTRIES` に、1 行（と、読み込みの 1 行）

## 2. 決まった書き方（実物のコード）

### GET の入口なし（今までどおり。何も足さない）

```ts
export type ListConversationsEndpoints = Endpoints<
  ListConversationsScenes,
  {
    [EB.システムは参加している会話の一覧を取得する]: Record<string, never>
  }
>
```

### GET の入口あり、`public`（`src/implementation/shared/behaviors/account/viewPublicProfile.behavior.ts`）

```ts
import {
  entryFactory,
  type Endpoints,
  type ReadEntries,
  type WithEndpoints
} from "@shared/endpoints"

const { basics: EB } = R.account.viewPublicProfile.keys

export type ViewPublicProfileEndpoints = Endpoints<
  ViewPublicProfileScenes,
  {
    [EB.システムは公開のプロフィールを取得する]: { accountId: string }
  }
>

export const viewPublicProfileReads = {
  basics: {
    [EB.システムは公開のプロフィールを取得する]: { cache: { scope: "public", maxAgeSeconds: 60 } }
  }
} as const satisfies ReadEntries<ViewPublicProfileScenes, ViewPublicProfileEndpoints>
```

### GET の入口あり、`private`（`src/implementation/shared/behaviors/messaging/listAccounts.behavior.ts`）

```ts
export const listAccountsReads = {
  basics: {
    [EB.システムは自分のほかのアカウントの一覧を取得する]: {
      cache: { scope: "private", maxAgeSeconds: 30 }
    }
  }
} as const satisfies ReadEntries<ListAccountsScenes, ListAccountsEndpoints>
```

### GET の入口あり、キャッシュを言わない（GET でも `no-store`）

```ts
export const fooReads = {
  basics: { [EB.システムは〜を取得する]: {} }
} as const satisfies ReadEntries<FooScenes, FooEndpoints>
```

### 登録（`src/implementation/shared/readEntries.ts`）

```ts
import { viewPublicProfileReads } from "@shared/behaviors/account/viewPublicProfile.behavior"
import { listAccountsReads } from "@shared/behaviors/messaging/listAccounts.behavior"

export const READ_ENTRIES = {
  account: {
    viewPublicProfile: viewPublicProfileReads
  },
  messaging: {
    listAccounts: listAccountsReads
  }
} as const satisfies ReadEntriesTable
```

## 3. 構文から読むときの手がかり

- behavior のファイルの、いちばん外の `export const <名前>Reads = { … } as const satisfies ReadEntries<Z, E>`。`satisfies` の型の名前が `ReadEntries` であることを、目印にする（名前の末尾の `Reads` は、決まりだが、型のほうが確か）。
- 表の形: いちばん外の鍵は、コース（`basics`、`alternatives`。入口の無いコースは、書かない）。その下の鍵は、入口の名前（計算された鍵 `[EB.<シーンの名前>]`、または `[EA.<シーンの名前>]`。`EB`、`EA` は、同じファイルの `const { basics: EB, alternatives: EA } = R.<ドメイン>.<ユースケース>.keys`）。
- 値は、物のリテラル。`{}` か、`{ cache: { scope: "private" | "public", maxAgeSeconds: <数のリテラル> } }`。計算で作らない決まり（変数、関数の呼び出し、スプレッドを、書かない）。
- 表に書いてある入口が GET。同じユースケースの、書いていない入口は POST。表そのものが無いユースケースは、全部 POST。
- 登録の有無は、`readEntries.ts` の `READ_ENTRIES` の、`<ドメイン>.<ユースケース>` の項目で分かる。表を書いて、登録を忘れると、その入口は POST のまま動く（両側が同じ表を引くので、食い違いにはならない）。

## 4. 型と関数の名前

| 所 | 名前 | 中身 |
| --- | --- | --- |
| `@shared/endpoints` | `ReadEntries<Z, E>` | 表の型。取り決め `E` にあり、`Z` のそのコースにある名前だけを書ける |
| | `ReadEntry` | 表の値（`{ cache?: ReadEntryCache }`） |
| | `ReadEntryCache` | `{ scope: "private" \| "public"; maxAgeSeconds: number }` |
| | `ReadEntryValue` | クエリに載せられる値（`string \| number \| boolean`） |
| `@shared/readEntries` | `READ_ENTRIES` | 登録の表 |
| | `readEntryOf(domain, usecase, course, scene, table?)` | 入口の印を引く（無ければ `undefined`） |
| | `ReadEntriesTable`、`UsecaseReadEntries` | 登録の表の型 |
| `@shared/usecaseApiUrl` | `usecaseApiPath`、`readEntryQuery` | 道と、クエリを作る |
| | `MAX_READ_ENTRY_URL_BYTES`（2048）、`SCENARIO_ID_HEADER`（`X-Scenario-Id`） | 上限と、シナリオの id の見出し |

## 5. 雛形を作るときに、守ること

- **GET の入口の値は、平らな文字、数、真偽だけ。** 入れ子、並び、`null` を含む取り決めに、表を書くと、型の誤りになる。
- **値の名前に `token`、`password`、`secret`、`nonce`、`email` を含むと、型の誤り**（大文字と小文字を区別しない）。そういう値を取る入口は、POST のままにする。
- **入口の関数には、値が、文字で届く**（数や真偽も）。`raw` の値は `unknown` のままなので、文字から確かめる形で書く。
- **GET の入口から始めたシナリオは、何も書き換えない。** DB の文は、読むだけのトランザクションで流れ、書き込みは 500 になる。`backend.transaction.begin()` も誤り。ゴールに添えてよい指示は、`responseWith` だけ。
- **`public` は、権限の表（`USECASE_AUTHORIZATION`）で `nobody: true` のユースケースだけ。** だれでもない人として流れるので、入口の関数とシーンで、アクターに依る分かれを書かない。
- 既定は POST。雛形は、指定が無ければ、表を出さない。

## 6. 範囲の外（決めていないこと）

- 同じ決まりを、ほかの言語のバックエンドに入れるか。
- `s-maxage`、`ETag` と 304（持たない。SPEC 3.13）。
