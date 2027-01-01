# TypeScript の書き方の決まり（robustive-harness-ts で図を作るコード）

この文は、robustive-harness-ts が、Robustive-ts のコードから、ロバストネス図を作るときに、何を手がかりにするかを書いたもの。読み手は、コードを書く人と、エージェント。書く前に読む。

- robustive-harness-ts は、コードを実行せず、構文だけを読む。決まりの外の書き方は、図の線が欠けるか、警告になる。
- 読めない書き方に、読み手を合わせない。コードを、シナリオに合う形に直す。効率や共通化より、シナリオのとおりに読めることを取る。
- **警告は、`check` が落とさなくても、直す。**

## すすめる流れ

使い方の想定は、Boilerplate を元に、機能（≒ ユースケース）を 1 つずつ足しながら作っていくこと。機能を 1 つ足すときは、次の順で進める。

1. 人が、こんな機能が欲しい、と言う。
2. エージェントが、シナリオ（基本コース、代替コース）を書く。
3. エージェントが、シナリオを Scenes に落とす。分岐（あるシーンの次が、どのシーンか）は、定義の注記 `@next` で補う（決まり 10）。分岐の正は、この注記。だれが始められるかは、Scenario のクラスの `static authorizations` に書く（決まり 13）。
4. エージェントが `visualize` する。図（SVG）ができる。画面がまだ無いことによる赤（呼び出し箇所なし）は、許す（未実装なので）。
5. エージェントが、ドラフトで PR を書く（ロバストネス図を貼って、人が確かめられるようにする）。人が、ロバストネス図を確かめる（コードは、まだ 1 行も無い）。
6. エージェントが `scaffold` する。behavior、choreography、試験（spec）ができる。
7. エージェントが、behavior を実装する。次のシーンへの return の行き先は、定義の `@next` に合わせる（決まり 12）。
8. エージェントが、試験を書く。
9. エージェントが、PR をひらく（ドラフトを外す）。`check` で、定義と、図と、実装を、比べておく。警告が無いことを目指す。ふつうでない入口は、人を交えて、設定のファイルで解く。
10. 人が、PR で、ロバストネス図とコードを見る。
11. 人が、マージする。

## 決まりの一覧

| # | 決まり | 見る検査 |
| --- | --- | --- |
| 1 | シーンを作るのは、その振る舞いの処理の中か、そこから呼ぶ、同じファイルの関数の中だけ | 読めなかった式 |
| 2 | 処理の鍵は、`keys` の別名（`[B.X]`）で書く | 読めなかった式 |
| 3 | 処理の外でシーンを作ってよいのは、入口として渡したファイルの中だけ | 読めなかった式 |
| 4 | シーンを作るのは、次へ進むためだけ | 文だけ |
| 5 | 出た警告は、落ちなくても、直す | 文だけ |
| 6 | 画面は、`trigger(R.<領域>.<ユースケース>.<コース>.<シーン>(…))` で始める | 画面の読み手の警告 |
| 7 | goals で画面を移るときは、`navigateTo(Boundaries.X)` | 文だけ |
| 8 | 画面の一覧は、`Boundaries` と `Views` の形で持つ | 文だけ |
| 9 | 画面の外の入口は、入るシーンを、データ（`{ usecase, course, scene }`）で書き、入口として渡す | 入口の警告 |
| 10 | 注記（`@next`、`@boundary`、`@actor`、`@entity`）の使い方。分岐は、定義の `@next` で書く。`@next` は、読めない書き方の逃げ道にしない | 一部 |
| 11 | シーンの名前の主語は、主語の一覧（既定と、設定の `subjects`）にあるものを書く。システムのシーンは、フロントエンドとバックエンドに分かれたプロダクト（設定の `architecture: "client-server"`）では、`フロントエンドは…`／`バックエンドは…` と書き分け、分かれていないプロダクト（`"standalone"`。書かなければ、これ）では、`システムは…` と書く。goals の主語は、システムの側。英語の名前は、キャメルケースと `_` で書く。シーンの名前は、シナリオ全体（basics、alternatives、goals を通して）で 1 つだけ | 一覧に無い主語の警告、goals の主語の警告、`check` が落とす、`architecture` と合わない主語、同じ名前のシーン（定義の誤り。`check` が落とす） |
| 12 | 雛形のガワ（`throw new Error("NotImplementedYet: …")`）は、次のシーンへの return に書き換える。return の行き先は、定義の `@next` に合わせる。印の文字は、書き換えるまで、形を変えない | `check` が数える印、`check` が落とす、次のシーンの食い違い |
| 13 | 全部の Scenario（`Scenario` を継ぐクラス）に、だれが始められるか（`static authorizations`）を、物の書き方で、じかに書く（Robustive-ts 1.5.0） | 定義の誤り（`check` が落とす） |
| 14 | 権限を確かめた証拠の型は、道具の `Evidence<…>` で、名前つきの型に書く（自前の `unique symbol` で書かない）。作る所は 2 つ（絞った型のアクターを受け、`null` を返さない関数と、`*.attester.ts`）。証拠は、入口の値、入口のあるシーンの値、フロントエンドのシーンと goals の値に置かない（バックエンドが Java のとき）。TypeScript に書く証拠は、Scenes が運ぶものだけ | バックエンドが Java の `scaffold` と `check`（Java に直せない型、置けない所の誤り） |
| 15 | 名義は、アクターから取る（`entrypointsOf(…).canBeInteractedBy(actor)` で絞ってから）。通す・断るは、宣言（`static authorizations`）だけで決める。認証の違いは、口の手前でアクターに揃える | 入口の `actor` の種別は型。ほかは文だけ |
| 16 | 外から来た値を、信じない。入口は `as` で見立てず、形だけを確かめる。バックエンドの口は、印の鍵を捨て、`basics` と `alternatives` だけを受ける | 文だけ |
| 17 | 委譲は `ScenarioDelegateWrapper` を継いで足す。次は `scenario.just(…)` で返し、バックエンドへは `handOverToBackend` で渡す。choreography どうしを呼ばない。層の依存の向きを守る。`implementation/shared` に、一方の側だけの都合を持ち込まない | `handOverToBackend` が受けるシーンは型。ほかは文だけ |
| 18 | 言葉（ユースケース、シーン、シナリオ、始めるシーン、入口、Behavior、Mutation、Choreography）をそろえる。土台の `Scenes` と Robustive-ts の `Scenes` を取り違えない。シナリオと `keys` を、Vue の `ref`／`reactive` に渡さない | 実行時の例外。ほかは文だけ |

「読めなかった式」は、`visualize`、`update`、`check` の終わりに出る、読めなかった、シーンを作る式の一覧（`unread scene expressions (<数>):`）。1 件に、ファイルと行、作っているシーン、理由、直し方が出る。理由は、次の 3 つ。

| 理由 | 意味 |
| --- | --- |
| `this file has no handler table for <ユースケース>`（目次では、処理の表が無い） | そのファイルに、そのユースケースの処理の表（`[B.X]: …`）が無い。振る舞いのファイルの外で、作っている |
| `inside a function that no handler reaches (the file has a handler table)`（目次では、どの処理からも、たどれない関数の中） | 処理の表はあるが、どの処理からも、たどれない所で作っている |
| `inside a handler whose key cannot be read (…)`（目次では、鍵が読めない処理の中） | 処理の鍵を、`keys` の別名でなく、文字で直に書いている |

## 例の題材

例は、図書館で本を借りるアプリ。ユースケースは 2 つ。

- `lendBook`: 利用者が、本を借りる。
- `remindOverdue`: 定期のジョブが、延滞の知らせを送る。

例の中の `R` は、Robustive-ts で作る、ユースケースの一覧（`R.<領域>.<ユースケース>`）。`scenario` は、そのユースケースのシナリオ。例のファイルの道は、プロダクトの根からのもの。

決まり 14〜18 の例は、メモを足すユースケース `notes.addNote`（`robustive init --example` の見本。ドメインの規約 `robustive-definitions.md` の例と同じ）。印 `<!-- example-init: … -->` の例は、robustive-harness-ts の試験が、`init --example` の土台に写して、型の検査と `check` に流す。

例の前の `<!-- example: … -->` の行は、robustive-harness-ts の試験が、例を取り出して、読み手に流すための印。例を写すときは、要らない。

<!-- example: shared common src/domain/usecases/library/lendBook.ts -->
```ts
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** 本を借りる */
export const LendBookScenes = {
  basics: {
    ユーザは貸出ボタンを押す: withValues<{ bookId: string }>(),
    システムは貸出の上限を確かめる: withValues<{ bookId: string }>(),
    上限に達していない場合_システムは貸出を記録する: withValues<{ bookId: string }>()
  },
  alternatives: {
    上限に達している場合_システムは返却を促す: empty
  },
  goals: {
    システムは貸出の完了を表示する: empty,
    システムは返却のお願いを表示する: empty
  }
} satisfies Scenes
export type LendBookScenes = typeof LendBookScenes
```

<!-- example: shared common src/domain/usecases/library/remindOverdue.ts -->
```ts
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** 延滞の知らせを送る */
export const RemindOverdueScenes = {
  basics: {
    サービスは延滞を確かめる: empty,
    延滞がある場合_システムは知らせを送る: withValues<{ loanIds: string[] }>()
  },
  alternatives: {
    システムは届かなかった知らせを記録する: withValues<{ loanId: string }>()
  },
  goals: {
    システムは送った数を記録する: withValues<{ count: number }>()
  }
} satisfies Scenes
export type RemindOverdueScenes = typeof RemindOverdueScenes
```

画面の一覧（決まり 8）。

<!-- example: shared common src/domain/boundaries.ts -->
```ts
/** 画面の一覧。id と、人が読む名前だけを持つ（道は、持たない） */
export const Boundaries = {
  book: { id: "book", name: "本の詳細" },
  loanDone: { id: "loanDone", name: "貸出の完了" },
  myLoans: { id: "myLoans", name: "借りている本" }
} as const
```

例を流すための、`tsconfig.json`（`Boundaries` の値を、型からたどるのに使う）。

<!-- example: shared common tsconfig.json -->
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "preserve",
    "strict": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

## 1. シーンを作るのは、処理の中か、そこから呼ぶ、同じファイルの関数の中だけ

### 理由

読み手は、処理の表の鍵（`[B.X]`）ごとに、その処理の中で作るシーン（`scenario.<コース>.Y(…)`）を拾い、「X から Y へ」の線にする。処理が、同じファイルの関数の名前を出していれば（呼ぶ、値として置く、引数として渡す）、その関数の中も、たどる。

次の所で作るシーンは、どの処理から来るかが、決まらない。線が欠ける。

- 別のファイルの関数の中（共通の手伝いのファイルなど）
- 関数の引数の既定値の中
- 呼び出しの結果を入れた変数を作る式の中（`const g = create({ … () => scenario.goals.X() … })`）

共通化は、捨てる。同じ形が、いくつかの処理に出てよい。

### よい例

<!-- example: handler-makes-scene good src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"

export interface LoanStore {
  countLoans(bookId: string): Promise<number>
  record(bookId: string): Promise<void>
}

const LIMIT = 5

export const lendBookBehavior = (scenario: Scenario<LendBookScenes>, store: LoanStore) => {
  const { basics: B, alternatives: A } = R.library.lendBook.keys

  /** 処理から呼ぶ、同じファイルの関数。この中で作るシーンも、線になる */
  const judge = (count: number, bookId: string) =>
    count < LIMIT
      ? scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ bookId }))
      : scenario.just(scenario.alternatives.上限に達している場合_システムは返却を促す())

  return {
    [B.ユーザは貸出ボタンを押す]: ({ bookId }: { bookId: string }) =>
      scenario.just(scenario.basics.システムは貸出の上限を確かめる({ bookId })),
    [B.システムは貸出の上限を確かめる]: async ({ bookId }: { bookId: string }) =>
      judge(await store.countLoans(bookId), bookId),
    [B.上限に達していない場合_システムは貸出を記録する]: async ({ bookId }: { bookId: string }) => {
      await store.record(bookId)
      return scenario.just(scenario.goals.システムは貸出の完了を表示する())
    },
    [A.上限に達している場合_システムは返却を促す]: () =>
      scenario.just(scenario.goals.システムは返却のお願いを表示する())
  }
}
```

### 悪い例

別のファイルの関数の中で、作る（理由: 処理の表が無い）。

<!-- example: scene-in-other-file bad src/behaviors/loanRules.ts -->
```ts
import { R } from "../domain/usecases"

/** 上限を超えたときの次のシーン（共通の手伝い） */
export const overLimit = () =>
  R.library.lendBook.alternatives.上限に達している場合_システムは返却を促す()
```

<!-- example: scene-in-other-file bad src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"
import { overLimit } from "./loanRules"

export const lendBookBehavior = (
  scenario: Scenario<LendBookScenes>,
  countLoans: (bookId: string) => Promise<number>
) => {
  const { basics: B } = R.library.lendBook.keys
  return {
    [B.システムは貸出の上限を確かめる]: async ({ bookId }: { bookId: string }) =>
      (await countLoans(bookId)) < 5
        ? scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ bookId }))
        : scenario.just(overLimit())
  }
}
```

引数の既定値の中で、作る（理由: たどれない関数の中）。

<!-- example: scene-in-default-argument bad src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"

export const lendBookBehavior = (
  scenario: Scenario<LendBookScenes>,
  countLoans: (bookId: string) => Promise<number>
) => {
  const { basics: B } = R.library.lendBook.keys

  const judge = (
    count: number,
    bookId: string,
    over = () => scenario.alternatives.上限に達している場合_システムは返却を促す()
  ) =>
    count < 5
      ? scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ bookId }))
      : scenario.just(over())

  return {
    [B.システムは貸出の上限を確かめる]: async ({ bookId }: { bookId: string }) =>
      judge(await countLoans(bookId), bookId)
  }
}
```

呼び出しの結果を入れた変数を作る式の中で、作る（理由: たどれない関数の中）。

<!-- example: scene-in-call-result bad src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"
import { createLimitGuard } from "./limitGuard"

export const lendBookBehavior = (
  scenario: Scenario<LendBookScenes>,
  countLoans: (bookId: string) => Promise<number>
) => {
  const { basics: B } = R.library.lendBook.keys

  const guard = createLimitGuard({
    limit: 5,
    onOver: () => scenario.alternatives.上限に達している場合_システムは返却を促す()
  })

  return {
    [B.システムは貸出の上限を確かめる]: async ({ bookId }: { bookId: string }) =>
      scenario.just(
        guard.check(await countLoans(bookId), () =>
          scenario.basics.上限に達していない場合_システムは貸出を記録する({ bookId })
        )
      )
  }
}
```

### 見る検査

読めなかった式（警告）。

## 2. 処理の鍵は、`keys` の別名で書く

### 理由

読み手は、`const { basics: B } = R.<領域>.<ユースケース>.keys` の別名を通した鍵（`[B.X]`）だけを、処理の鍵として読む。鍵の別名から、どのユースケースの、どのコースの処理かが決まる。文字で直に書いた鍵（`X: …`、`["X"]: …`）は、どのユースケースの処理か、決まらない。その処理の中で作るシーンは、線にならない。

### よい例

<!-- example: key-alias good src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"

export const lendBookBehavior = (scenario: Scenario<LendBookScenes>) => {
  const { alternatives: A } = R.library.lendBook.keys
  return {
    [A.上限に達している場合_システムは返却を促す]: () =>
      scenario.just(scenario.goals.システムは返却のお願いを表示する())
  }
}
```

### 悪い例

鍵を、文字で直に書く（理由: 鍵が読めない処理の中）。

<!-- example: key-as-text bad src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"

export const lendBookBehavior = (scenario: Scenario<LendBookScenes>) => {
  const { basics: B } = R.library.lendBook.keys
  return {
    [B.ユーザは貸出ボタンを押す]: ({ bookId }: { bookId: string }) =>
      scenario.just(scenario.basics.システムは貸出の上限を確かめる({ bookId })),
    上限に達している場合_システムは返却を促す: () =>
      scenario.just(scenario.goals.システムは返却のお願いを表示する())
  }
}
```

### 見る検査

読めなかった式（警告）。

## 3. 処理の外でシーンを作ってよいのは、入口として渡したファイルの中だけ

### 理由

画面の外から始まるユースケースには、ふつうの口を通らず、自分でシーンを作って始める所がある（外のサービスからの呼び返しなど）。読み手は、入口として渡したファイルの中の、シーンを作る式（`R.<領域>.<ユースケース>.<コース>.<シーン>(…)`）を、そのシーンに入る入口と読む。入口として渡していないファイルで、処理の外で作る式は、決まり 1 と同じく、読めなかった式になる。

入口は、設定のファイル（`robustive.config.ts`）の `entries` で渡す。なぜ例外かを、コメントで書く。

### よい例

<!-- example: entry-file-makes-scene good src/webhooks/mailBounced.ts -->
```ts
import { R } from "../domain/usecases"
import { usecases } from "../app/usecases"

/** メールのサービスが、届かなかった知らせを送ってくる口 */
export async function onMailBounced(body: { loanId: string }): Promise<void> {
  await usecases.run(
    R.library.remindOverdue.alternatives.システムは届かなかった知らせを記録する({
      loanId: body.loanId
    })
  )
}
```

<!-- example: entry-file-makes-scene good robustive.config.ts -->
```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: ["src/domain/usecases/library/remindOverdue.ts"],
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  entries: [
    // メールのサービスの呼び返しは、ふつうの口を通らず、ここでシーンを作って始める
    { boundary: "Mail", actor: "メールのサービス", files: ["src/webhooks"] }
  ]
})
```

### 悪い例

入口として渡していないファイルで、作る（理由: 処理の表が無い）。

<!-- example: scene-outside-entry bad src/services/mailer.ts -->
```ts
import { R } from "../domain/usecases"
import { usecases } from "../app/usecases"

export async function sendReminder(loanId: string, send: () => Promise<boolean>): Promise<void> {
  if (!(await send())) {
    await usecases.run(
      R.library.remindOverdue.alternatives.システムは届かなかった知らせを記録する({ loanId })
    )
  }
}
```

### 見る検査

読めなかった式（警告）。入口として渡したファイルの中の式は、数えない。

## 4. シーンを作るのは、次へ進むためだけ

### 理由

読み手は、処理の中で作るシーンを、全部、次へ進む先と読む。進まないのに作ると（ログに書く、比べる、など）、嘘の線が、図に出る。

次の形は、書かない（線「システムは貸出の上限を確かめる → システムは返却のお願いを表示する」が、嘘で出る）。

```ts
[B.システムは貸出の上限を確かめる]: async ({ bookId }) => {
  log.info(scenario.goals.システムは返却のお願いを表示する())
  return scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ bookId }))
}
```

### 見る検査

文だけ。機械では、見分けない。

## 5. 出た警告は、落ちなくても、直す

### 理由

`check` が落とすのは、基準（コミットした目次）に無い、新しい読めなかった式（`regressed`）だけ。目次に入っている読めなかった式や、ほかの警告（画面の読み手、入口の読み手、図の見た目）では、落ちない。それでも、警告は、図と、コードと、シナリオが、ずれている印。出たら、コードを直す。直せないとき（読み手の足りない所など）は、黙って残さず、人に知らせる。

### 見る検査

文だけ。

## 6. 画面は、`trigger(R.<領域>.<ユースケース>.<コース>.<シーン>(…))` で始める

### 理由

読み手は、画面のファイル（`.vue`、`.tsx`）の中の `trigger(…)` の引数から、どのユースケースの、どのシーンを始めるかを読む。その画面が、アクターの操作を受けるバウンダリになる。ユースケースは、式から分かる形で書く（`R.<領域>.<ユースケース>`、または、同じファイルの別名 `const L = R.library.lendBook`）。引数で受けたユースケースから作ると、どのユースケースか分からない。

### よい例

画面のファイル。決まり 8 の `Views` に載せる。

<!-- example: book-page good src/screens/BookPage.tsx -->
```tsx
import { R } from "../domain/usecases"
import { trigger } from "../app/usecases"

export function BookPage({ bookId }: { bookId: string }) {
  return (
    <button onClick={() => trigger(R.library.lendBook.basics.ユーザは貸出ボタンを押す({ bookId }))}>
      借りる
    </button>
  )
}
```

### 悪い例

ユースケースを、引数で受けて作る（`[WARN]: …: cannot tell the use case from the trigger argument`）。

<!-- example: trigger-without-usecase bad src/screens/StartButton.tsx -->
```tsx
import type { LendBookScenes } from "../domain/usecases/library/lendBook"
import type { Usecase } from "../app/usecases"
import { trigger } from "../app/usecases"

export function StartButton(props: { usecase: Usecase<LendBookScenes>; bookId: string }) {
  const { usecase, bookId } = props
  return (
    <button onClick={() => trigger(usecase.basics.ユーザは貸出ボタンを押す({ bookId }))}>
      借りる
    </button>
  )
}
```

### 見る検査

画面の読み手の警告（`trigger の引数から、ユースケースが分からない` など）。

## 7. goals で画面を移るときは、`navigateTo(Boundaries.X)`

### 理由

読み手は、goals の処理（鍵 `[G.X]`）の中の `navigateTo(…)` を見て、そのシーンの先に、移る先のバウンダリを置く。引数が `Boundaries` の項目なら、型をたどって、その `name` をバウンダリの名前にする（設定の `project` が要る）。道の文字を渡すと、その文字が、そのまま名前になる。呼ばなければ、「（元の画面）」になる。

### よい例

<!-- example: navigate-to-boundary good src/frontend/lendBook.mutation.ts -->
```ts
import { R } from "../domain/usecases"
import { Boundaries } from "../domain/boundaries"
import { navigateTo } from "../app/navigation"

const { goals: G } = R.library.lendBook.keys

export const lendBookMutation = {
  [G.システムは貸出の完了を表示する]: () => navigateTo(Boundaries.loanDone),
  [G.システムは返却のお願いを表示する]: () => navigateTo(Boundaries.myLoans)
}
```

### 悪い例

道の文字を渡す（バウンダリの名前が「/loans/done」になる）。

```ts
[G.システムは貸出の完了を表示する]: () => navigateTo("/loans/done")
```

### 見る検査

文だけ。よい例が、`Boundaries` の名前のバウンダリになることは、robustive-harness-ts の試験が見る。

## 8. 画面の一覧は、`Boundaries` と `Views` の形で持つ

### 理由

画面を始めるバウンダリ（決まり 6）と、goals の移る先（決まり 7）を、同じ名前にそろえるため。

- `Boundaries`: 画面の一覧。id と、人が読む名前（`name`）だけを持つ。`as const` を付ける（名前を、型から読むため）。
- `Views`: 道と、画面のファイルとの対応。`Boundaries` と、同じ鍵でそろえる。`name` に `Boundaries.X.id` を書き、`component` に、画面のファイルを読み込んだ名前を書く。

読み手は、`Views` の `component` の import をたどって、画面のファイルを得る。`trigger(…)` のある画面のファイルは、`Boundaries` の名前のバウンダリになる。部品のファイルなら、import を逆にたどって、画面まで上る。`Views` が無いと、ファイルの名前（`BookPage`）がバウンダリの名前になる（設定に `project` があれば、警告も出る）。

### よい例

`Boundaries` は、例の題材の `src/domain/boundaries.ts`。`BookPage` は、決まり 6 のよい例の画面。`BookPage` の操作を受けるバウンダリは、「本の詳細」になる。

<!-- example: book-page good src/screens/views.ts -->
```ts
import { Boundaries } from "../domain/boundaries"
import { BookPage } from "./BookPage"

export const Views = {
  book: { name: Boundaries.book.id, path: "/books/:bookId", component: BookPage }
}
```

### 悪い例

道を、`Boundaries` の外の文字で持つ（バウンダリの名前が、ファイルの名前と、道の文字になり、そろわない）。

```ts
export const routes = [{ path: "/books/:bookId", component: BookPage }]
```

### 見る検査

文だけ。よい例が、`Boundaries` の名前のバウンダリになることは、robustive-harness-ts の試験が見る。

## 9. 画面の外の入口は、入るシーンを、データで書き、入口として渡す

### 理由

画面の外から始まるユースケース（定期のジョブ、エージェントの道具など）は、画面のコードに `trigger(…)` が無い。そのままでは、図に、アクターが出ない。読み手は、入口のファイルの中の、`{ usecase, course, scene }` の形のオブジェクトを、入るシーンと読む。

- `usecase` と `course` は、文字で書く。
- `scene` は、文字か、`keys` の別名（`B.X`）で書く。
- 同じファイルの関数が、引数から組み立てる形（`const job = (scene, course) => ({ usecase: "…", course, scene })`）も読む。
- 入口は、設定のファイルの `entries` で渡す（バウンダリの名前、アクターの名前、ファイルかフォルダ）。

### よい例

<!-- example: entry-data good src/jobs/overdueJob.ts -->
```ts
import { R } from "../domain/usecases"

const { basics: B } = R.library.remindOverdue.keys

/** 毎朝、延滞を確かめる */
export const overdueJob = {
  usecase: "remindOverdue",
  course: "basics",
  scene: B.サービスは延滞を確かめる,
  cron: "0 8 * * *"
} as const
```

<!-- example: entry-data good robustive.config.ts -->
```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: ["src/domain/usecases/library/remindOverdue.ts"],
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  entries: [{ boundary: "Timer", actor: "サービス", files: ["src/jobs"] }]
})
```

### 悪い例

`scene` を、ほかの値から引く（`[WARN]: …: cannot read the scene of the entry (…) of …`）。

<!-- example: entry-scene-lookup bad src/jobs/overdueJob.ts -->
```ts
const SCENES = { overdue: "サービスは延滞を確かめる" } as const

export const overdueJob = {
  usecase: "remindOverdue",
  course: "basics",
  scene: SCENES.overdue,
  cron: "0 8 * * *"
} as const
```

<!-- example: entry-scene-lookup bad robustive.config.ts -->
```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: ["src/domain/usecases/library/remindOverdue.ts"],
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  entries: [{ boundary: "Timer", actor: "サービス", files: ["src/jobs"] }]
})
```

### 見る検査

入口の警告（`… cannot read the scene of the entry (Timer) of …`、`… no scene "…" in … (entry Timer)`）。

## 10. 注記の使い方。分岐は、定義の `@next` で書く

### 理由

注記は、Scenes の定義の JSDoc（シーンの項目の上。`@entity` は、型の宣言か、`withValues` の型引数の中の項目の上）に書く。`@next` のほかは、コードから読めない所を補う。`@next` は、分岐（あるシーンの次が、どのシーンか）の正。コードを書く前に、定義だけで、図が全部描けるようにする。

| タグ | 付ける所 | 意味 |
| --- | --- | --- |
| `@actor <名前>` | `ユーザは` のシーンと、設定の `subjects` で足したアクターの主語のシーン | この操作を行うアクター。無ければ、主語の名前（「ユーザ」）。`static authorizations` のある定義では、使わない（アクターは、その鍵から作る。決まり 13。書けば、警告） |
| `@boundary <名前>` | `ユーザは` のシーン、goals のシーン | 操作を受けるバウンダリ。goals では、移る先の画面。コードから読んだ名前より、優先する |
| `@next <シーン>` | basics と代替コースのシーン | このシーンの次の、シーン（いくつでも書ける。書いた順）。basics の中は、書かなくても、書いた順に次へ進む。`@next` には、それに足す行き先（分岐）と、決まった次の無いシーン（basics の終わり、代替コース）の行き先を書く |
| `@entity [名前]` | 型の宣言、シーンの引数 | エンティティである印 |

- `@boundary` は、コードから読めない画面に使う（HTTP の道から入るもの、外のサイトへ送り出すもの、など）。
- `@next` のシーンの名前は、コースをまたいで、名前で引く。goals のシーンには、書けない（警告になり、読まない）。見つからない名前も、警告になる。
- 図の線は、basics の並び、`@next`、behavior の return から読んだ線の、足し合わせ。behavior の return の行き先は、`@next` に合わせる（決まり 12）。合わなければ、`check` が落とす（図には出さない）。
- `@next` は、読めない書き方の逃げ道にしない。先に、コードを決まり 1〜3 の形に直す。`@next` を書いても、読めなかった式の警告は、消えない。
- `@from`（行き先の側に、元を書く注記）は、やめた。書くと、警告になり、線を引かない。元のシーンに `@next` を書く。
- `@entity` は、型の宣言に付ける（その型を引数に持つ、全部のシーンに効く）。その場かぎりの型には、シーンの引数に付ける。

### よい例

<!-- example: annotations good src/domain/usecases/library/returnBook.ts -->
```ts
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** @entity 本 */
export type Book = { id: string; title: string }

/** 返された本を受け付ける */
export const ReturnBookScenes = {
  basics: {
    /**
     * @actor 司書
     * @boundary 返却カウンター
     */
    ユーザは返却を受け付ける: withValues<{ bookId: string }>(),
    /** @next システムは返却の完了を表示する */
    システムは返却を記録する: withValues<{ book: Book }>()
  },
  alternatives: empty,
  goals: {
    システムは返却の完了を表示する: empty
  }
} satisfies Scenes
export type ReturnBookScenes = typeof ReturnBookScenes
```

<!-- example: annotations good src/behaviors/returnBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { Book, ReturnBookScenes } from "../domain/usecases/library/returnBook"

export const returnBookBehavior = (
  scenario: Scenario<ReturnBookScenes>,
  findBook: (bookId: string) => Promise<Book>
) => {
  const { basics: B } = R.library.returnBook.keys
  return {
    [B.ユーザは返却を受け付ける]: async ({ bookId }: { bookId: string }) =>
      scenario.just(scenario.basics.システムは返却を記録する({ book: await findBook(bookId) })),
    [B.システムは返却を記録する]: () =>
      scenario.just(scenario.goals.システムは返却の完了を表示する())
  }
}
```

### 悪い例

`@next` で線を補って、別のファイルでシーンを作ったままにする（理由: 処理の表が無い。`@next` があっても、出る）。

<!-- example: next-as-escape bad src/domain/usecases/library/renewLoan.ts -->
```ts
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** 貸出を延ばす */
export const RenewLoanScenes = {
  basics: {
    ユーザは延長ボタンを押す: withValues<{ loanId: string }>(),
    /** @next システムは予約があることを表示する */
    システムは予約を確かめる: withValues<{ loanId: string }>()
  },
  alternatives: empty,
  goals: {
    システムは延長の完了を表示する: empty,
    システムは予約があることを表示する: empty
  }
} satisfies Scenes
export type RenewLoanScenes = typeof RenewLoanScenes
```

<!-- example: next-as-escape bad src/behaviors/renewRules.ts -->
```ts
import { R } from "../domain/usecases"

/** 予約があるときの次のシーン（共通の手伝い） */
export const reserved = () => R.library.renewLoan.goals.システムは予約があることを表示する()
```

### 見る検査

一部。`@next` があっても、読めなかった式は出る（決まり 1 の検査）。見つからない `@next` のシーン、goals に書いた `@next`、`@from` は、定義の誤り。`visualize`、`update`、`check`、`scaffold` のどれも、警告になり（図が変わらなくても）、`check` は、`--strict` でなくても落ちる。`@next` と behavior の return の食い違いも、`check` が落とす（決まり 12）。ほかの注記の使い方は、文だけ。

## 11. 主語は、一覧にあるものを書く。システムの主語は、設定の `architecture` に合わせる。英語の名前は、キャメルケースと `_` で書く

### 理由

読み手は、シーンの名前の主語（だれがするか）を、**主語の一覧**で引いて、図の記号を決める。一覧は、既定のものがあり、設定のファイル（`robustive.config.ts`）の `subjects` で、足せる。

| 種類 | 既定の主語 | 設定の欄 | 図 |
| --- | --- | --- | --- |
| アクター | `ユーザ`、`user`、`サービス`、`service` | `subjects.actors` | アクターの操作。`ユーザ`、`user` は、画面から操作する（アクター → 画面 → シーン）。ほかの主語（`サービス` と、足した主語）は、入口のデータにあれば、アクター → 入口 → シーン。無ければ、アクターから、そのシーンのコントロールへ、直に線 |
| フロントエンド | `フロントエンド`、`frontend` | `subjects.frontend` | コントロール |
| バックエンド | `バックエンド`、`backend` | `subjects.backend` | コントロール |
| システム（動く側を言わない） | `システム`、`system` | `subjects.system` | コントロール |

- **シーンの名前は、シナリオ（1 つの Scenes の定義）全体で、1 つだけ**（basics と alternatives と goals を通して）。同じ名前のシーンは、同じ処理。処理が違えば、名前を書き分ける（「バックエンドはデータを保存する」を共通にせず、「バックエンドは売上データを保存する」「バックエンドは仕入れデータを保存する」）。代替コースのシーンが、基本コースのシーンへ合流するのは、`@next` で書く（同じ名前のシーンを、もう 1 つ置かない）。同じ名前を 2 つのコースに置くと、道具が、定義の誤りとして言う（どの命令も `[WARN]: <ファイル>: <定義>: <あとのコース>/<シーン>: a scene with the same name is also in <先のコース> (…)`。`check` は、`--strict` でなくても落とす）。
- 日本語の名前: 条件（`〜場合_`）を除いた名前を、`<主語>は` で始める。
- 英語の名前: ASCII の英数字と `_` だけで書く。キャメルケースの頭の語が、主語（大文字と小文字は、区別しない）。条件は、初めの `_` の前（`accountExists_backendStartsSession`）。図には、語に分けて、空白でつないで出す（`Account exists`、`Backend starts session`）。全部が大文字の語（`ID`、`MCP`）は、そのまま。
- アクターの名前は、一覧に書いた文字（英語は、頭を大文字に。`user` → `User`）。`@actor` があれば、そちら（決まり 10）。`static authorizations` のある定義では、図のアクターは、その鍵から作る（決まり 13）。主語は、画面からの操作か、システムの処理かを見分ける印のまま。`subjects.actors` を鍵 → 名前の表（`{ member: "会員" }`）で書けば、名前は、主語の一覧にも足される（`会員は…` と書ける）。
- シナリオのシーンの名前が、全部、英語の形なら、道具が図に書く文字も、英語になる（`No call site`、`(same screen)`）。1 つのシナリオの中で、日本語と英語を混ぜない（混ぜると、日本語のまま）。
- goals のシーンの主語は、システムの側（`フロントエンドは`／`バックエンドは`／`システムは`。英語は `frontend…`／`backend…`／`system…`）。goals は、結果を出す場面なので、アクター（`ユーザは`、`サービスは`、足した主語）を書かない。サービスは、Timer などから始めるアクター。システムの中の処理は、`バックエンドは` と書く（standalone のプロダクトでは、`システムは`）。goals の主語がアクターなら、警告になる（図は、今までどおり、コントロール。直す先は、設定の `architecture` に合わせて言う）。
- システムのシーン（コントロールになるシーン）の主語は、設定の `architecture`（プロダクトの作り）に合わせる。
  - `"client-server"`（フロントエンドとバックエンドに分かれたプロダクト）: 動く側で書き分ける。`フロントエンドは…`／`バックエンドは…`（英語は `frontend…`／`backend…`）。`システムは…` と、`subjects.system` で足した主語は、書かない。
  - `"standalone"`（分かれていないプロダクト。書かなければ、これ）: `システムは…`（英語は `system…`。`subjects.system` で、`アプリ` などを足せる）。`フロントエンドは…`／`バックエンドは…` と、`subjects.frontend`／`backend` で足した主語は、書かない。
  - アクターの主語（`ユーザは…`、`サービスは…`、足したアクター）は、どちらでも書ける。
  - バックエンドが Java（設定の `code.backend: "java"`）なら、`architecture: "client-server"` と書く（書かないと、設定の誤り）。
- 一覧に無い主語は、警告になる。書き間違い（`ユーザーは`、`システムが`）も、ここで見つかる。プロダクトのアクター（エージェントなど）は、`subjects` に足す（定期のジョブなどの `サービス` は、既定の一覧にある）。同じ主語を、2 つの種類に書かない（設定の誤りになる）。

### よい例

プロダクトのアクター（司書）を、設定の `subjects` に足す。

<!-- example: subjects-in-config good src/domain/usecases/library/shelveBook.ts -->
```ts
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** 返された本を、棚に戻す */
export const ShelveBookScenes = {
  basics: {
    司書は本を棚に戻す: withValues<{ bookId: string }>(),
    システムは本の場所を記録する: withValues<{ bookId: string }>()
  },
  alternatives: empty,
  goals: {
    システムは棚に戻したことを表示する: empty
  }
} satisfies Scenes
export type ShelveBookScenes = typeof ShelveBookScenes
```

<!-- example: subjects-in-config good src/behaviors/shelveBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { ShelveBookScenes } from "../domain/usecases/library/shelveBook"

export const shelveBookBehavior = (scenario: Scenario<ShelveBookScenes>) => {
  const { basics: B } = R.library.shelveBook.keys
  return {
    [B.司書は本を棚に戻す]: ({ bookId }: { bookId: string }) =>
      scenario.just(scenario.basics.システムは本の場所を記録する({ bookId })),
    [B.システムは本の場所を記録する]: () =>
      scenario.just(scenario.goals.システムは棚に戻したことを表示する())
  }
}
```

<!-- example: subjects-in-config good robustive.config.ts -->
```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: ["src/domain/usecases/library/shelveBook.ts"],
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  // 既定の一覧（ユーザ、サービス、フロントエンド、バックエンド、システム）に足す
  subjects: { actors: ["司書"] }
})
```

英語の名前のシナリオ（既定の一覧の `user`、`frontend`、`backend` を使う。フロントエンドとバックエンドに分かれたプロダクトのものなので、設定のファイルには `architecture: "client-server"` と書く）。

<!-- example: english-scene-names good src/domain/usecases/library/reserveBook.ts -->
```ts
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** Reserve a book */
export const ReserveBookScenes = {
  basics: {
    userClicksReserveButton: withValues<{ bookId: string }>(),
    backendChecksQueue: withValues<{ bookId: string }>(),
    queueIsOpen_backendAddsReservation: withValues<{ bookId: string }>()
  },
  alternatives: {
    queueIsFull_backendRejectsReservation: empty
  },
  goals: {
    frontendShowsReservation: empty,
    frontendShowsQueueIsFull: empty
  }
} satisfies Scenes
export type ReserveBookScenes = typeof ReserveBookScenes
```

<!-- example: english-scene-names good src/behaviors/reserveBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { ReserveBookScenes } from "../domain/usecases/library/reserveBook"

export const reserveBookBehavior = (
  scenario: Scenario<ReserveBookScenes>,
  isOpen: (bookId: string) => Promise<boolean>
) => {
  const { basics: B, alternatives: A } = R.library.reserveBook.keys
  return {
    [B.userClicksReserveButton]: ({ bookId }: { bookId: string }) =>
      scenario.just(scenario.basics.backendChecksQueue({ bookId })),
    [B.backendChecksQueue]: async ({ bookId }: { bookId: string }) =>
      (await isOpen(bookId))
        ? scenario.just(scenario.basics.queueIsOpen_backendAddsReservation({ bookId }))
        : scenario.just(scenario.alternatives.queueIsFull_backendRejectsReservation()),
    [B.queueIsOpen_backendAddsReservation]: () =>
      scenario.just(scenario.goals.frontendShowsReservation()),
    [A.queueIsFull_backendRejectsReservation]: () =>
      scenario.just(scenario.goals.frontendShowsQueueIsFull())
  }
}
```

<!-- example: english-scene-names good src/screens/ReservePage.tsx -->
```tsx
import { R } from "../domain/usecases"
import { trigger } from "../app/usecases"

export function ReservePage({ bookId }: { bookId: string }) {
  return (
    <button onClick={() => trigger(R.library.reserveBook.basics.userClicksReserveButton({ bookId }))}>
      Reserve
    </button>
  )
}
```

### 悪い例

主語を、一覧と違う字で書く（`[WARN]: …: the subject "ユーザー" is not in the list; add it to subjects in the config`）。図では、主語をアクターとして、直に線を引く（画面からの操作にならない）。

<!-- example: subject-not-listed bad src/domain/usecases/library/renewCard.ts -->
```ts
import { empty, type Scenes } from "@robustive/robustive-ts"

/** 利用者カードを更新する */
export const RenewCardScenes = {
  basics: {
    ユーザーは更新ボタンを押す: empty,
    システムはカードの期限を延ばす: empty
  },
  alternatives: empty,
  goals: {
    システムは新しい期限を表示する: empty
  }
} satisfies Scenes
export type RenewCardScenes = typeof RenewCardScenes
```

goals のシーンの主語を、アクターにする（`[WARN]: …: the subject of a goals scene is an actor (サービス); change it to "バックエンドは" or "フロントエンドは"`）。夜間の取り置きの取り消しを、Timer から始めるのは、アクターのサービス。取り消す処理は、システムの中なので、`バックエンドは取り置きを取り消す` と書く。

<!-- example: goal-subject-actor bad src/domain/usecases/library/expireHold.ts -->
```ts
import { empty, type Scenes } from "@robustive/robustive-ts"

/** 期限の過ぎた取り置きを、取り消す */
export const ExpireHoldScenes = {
  basics: {
    サービスは期限の過ぎた取り置きを探す: empty
  },
  alternatives: empty,
  goals: {
    サービスは取り置きを取り消す: empty
  }
} satisfies Scenes
export type ExpireHoldScenes = typeof ExpireHoldScenes
```

### 見る検査

一覧に無い主語の警告（`the subject "…" is not in the list; add it to subjects in the config`）。主語ごとに 1 度、初めて出たシーンを添えて出る。goals の主語の警告（`the subject of a goals scene is an actor (…); change it to "バックエンドは" or "フロントエンドは"`。設定の `architecture` が `"standalone"`（書かないときも）なら、`… change it to "システムは"`）。シーンごとに出る。どちらも、`check` は落とさない（決まり 5 のとおり、直す）。設定の `subjects` の誤り（知らない欄、型の違い、2 つの種類に書いた主語）は、使い方の誤り。

主語が、設定の `architecture` と合わないシーン（`the subject "…" cannot be used in a product whose architecture is client-server (change it to "フロントエンドは…" or "バックエンドは…")`、`the subject "…" cannot be used in a product whose architecture is standalone (write architecture: "client-server" in the config, or change it to "システムは…")`）。シーンごとに、`visualize`、`update`、`check`、`scaffold` のどれも出す。`check` は、`--strict` でなくても落とす（`[ERROR]: some scenes have a subject that does not match the architecture in the config (<数>; see the warnings above)`）。設定のファイルを使わない流し方（引数だけ）では、見ない。`architecture` に知らない値を書くこと、バックエンドが Java なのに `architecture: "client-server"` が無いことは、使い方の誤り。

## 12. 雛形のガワは、次のシーンへの return に書き換える

### 理由

`robustive scaffold` が作る behavior は、シーンごとの関数の、ガワだけ。ガワは、決まった文字の `Error` を投げる: `throw new Error("NotImplementedYet: <ドメイン>.<ユースケース>.<コース>.<シーン>")`（コースは `basics`／`alternatives`／`goals`）。フロントの choreography の、goals ごとの `mutation` のガワも、同じ印（`….goals.<シーン>`）。

- ガワの `throw` を、次のシーンへの return（決まり 1 と 4 の形）に書き換える。
- ガワには、`scaffold` が、印の行の前に、そのシーンから進む先を、コードの形の注釈で書いておく（定義の、基本コースの並びの次と `@next` から。アクターの主語のシーンへ入る、基本コースの並びの次は、書かない）。見出しは、進む先が 1 つなら `// 次のシーン:`、2 つ以上なら `// 次のシーン（条件を書いて、どれかへ進む）:`。その下に、`//   return scenario.just(scenario.<コース>.<シーン>(…))` の行。進む先の無いシーン（ゴール、次の決まらないシーン）には、注釈が無い。
- 書き換え方: 注釈を外し、条件と値を書いて、印の行を消す。行き先は、注釈にある（定義から書き写さなくてよい）。注釈を残したまま、印の行だけを消さない。

  ```ts
  // scaffold が作ったガワ（定義に @next 上限に達している場合_システムは返却を促す を書いたとき）
  [B.システムは貸出の上限を確かめる]: () => {
    // 次のシーン（条件を書いて、どれかへ進む）:
    //   return scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ … }))
    //   return scenario.just(scenario.alternatives.上限に達している場合_システムは返却を促す())
    throw new Error("NotImplementedYet: library.lendBook.basics.システムは貸出の上限を確かめる")
  },

  // 書き換えたもの（注釈を外し、条件と値を書いて、印の行を消した）
  [B.システムは貸出の上限を確かめる]: async ({ bookId }: { bookId: string }) =>
    (await store.countLoans(bookId)) < 5
      ? scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ bookId }))
      : scenario.just(scenario.alternatives.上限に達している場合_システムは返却を促す()),
  ```

- 分岐（代替コースへ行く所、goals へ行く所）は、定義の `@next` で書く（決まり 10）。return の行き先は、`@next` に合わせる。読み手は、return からも、線を引く（`@next` の線と、足し合わせる）。
- 印の文字は、書き換えるまで、形を変えない。文を言い換えない。別の例外に包まない。関数に切り出さない。`check` は、この形のものだけを数える。形を変えると、書き忘れが、見えなくなる。
- 書き終えたシーンには、印を残さない。

流れ: 定義（`@next`）から図を作り、人が、図でレビューする。そのあとで、雛形を作り、ガワに return を書き入れる（すすめる流れ）。

### よい例

ガワだった behavior に、return を書き入れた。基本コースの次のシーンへ、条件で代替コースへ、goals へ、の線が読める。

<!-- example: shell-to-return good src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"

export interface LoanStore {
  countLoans(bookId: string): Promise<number>
  record(bookId: string): Promise<void>
}

export const lendBookBehavior = (scenario: Scenario<LendBookScenes>, store: LoanStore) => {
  const { basics: B, alternatives: A } = R.library.lendBook.keys
  return {
    [B.ユーザは貸出ボタンを押す]: ({ bookId }: { bookId: string }) =>
      scenario.just(scenario.basics.システムは貸出の上限を確かめる({ bookId })),
    [B.システムは貸出の上限を確かめる]: async ({ bookId }: { bookId: string }) =>
      (await store.countLoans(bookId)) < 5
        ? scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ bookId }))
        : scenario.just(scenario.alternatives.上限に達している場合_システムは返却を促す()),
    [B.上限に達していない場合_システムは貸出を記録する]: async ({ bookId }: { bookId: string }) => {
      await store.record(bookId)
      return scenario.just(scenario.goals.システムは貸出の完了を表示する())
    },
    [A.上限に達している場合_システムは返却を促す]: () =>
      scenario.just(scenario.goals.システムは返却のお願いを表示する())
  }
}
```

### 悪い例

ガワのまま（印が残る。`check` が、まだ書いていない所として数える。注釈の中の return は、読まないので、シーンの間の線は、出ない）。

<!-- example: shell-left bad src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"

export const lendBookBehavior = (_scenario: Scenario<LendBookScenes>) => {
  const { basics: B, alternatives: A } = R.library.lendBook.keys
  return {
    [B.ユーザは貸出ボタンを押す]: () => {
      // 次のシーン:
      //   return scenario.just(scenario.basics.システムは貸出の上限を確かめる({ … }))
      throw new Error("NotImplementedYet: library.lendBook.basics.ユーザは貸出ボタンを押す")
    },
    [B.システムは貸出の上限を確かめる]: () => {
      // 次のシーン:
      //   return scenario.just(scenario.basics.上限に達していない場合_システムは貸出を記録する({ … }))
      throw new Error("NotImplementedYet: library.lendBook.basics.システムは貸出の上限を確かめる")
    },
    [B.上限に達していない場合_システムは貸出を記録する]: () => {
      throw new Error("NotImplementedYet: library.lendBook.basics.上限に達していない場合_システムは貸出を記録する")
    },
    [A.上限に達している場合_システムは返却を促す]: () => {
      throw new Error("NotImplementedYet: library.lendBook.alternatives.上限に達している場合_システムは返却を促す")
    }
  }
}
```

印の形を変える（`check` が数えない。書き忘れが、見えなくなる）。上から、文を言い換えたもの、別の例外に包んだもの、関数に切り出したもの（2 つ）。

<!-- example: shell-mark-changed bad src/behaviors/lendBook.behavior.ts -->
```ts
import type { Scenario } from "@robustive/robustive-ts"
import { R } from "../domain/usecases"
import type { LendBookScenes } from "../domain/usecases/library/lendBook"
import { TodoError } from "../app/errors"

export const lendBookBehavior = (_scenario: Scenario<LendBookScenes>) => {
  const { basics: B, alternatives: A } = R.library.lendBook.keys

  const notYet = (scene: string) => new Error(`NotImplementedYet: library.lendBook.basics.${scene}`)

  return {
    [B.ユーザは貸出ボタンを押す]: () => {
      throw new Error("まだ: ユーザは貸出ボタンを押す")
    },
    [B.システムは貸出の上限を確かめる]: () => {
      throw new TodoError("NotImplementedYet: library.lendBook.basics.システムは貸出の上限を確かめる")
    },
    [B.上限に達していない場合_システムは貸出を記録する]: () => {
      throw notYet(B.上限に達していない場合_システムは貸出を記録する)
    },
    [A.上限に達している場合_システムは返却を促す]: () => {
      throw notYet(A.上限に達している場合_システムは返却を促す)
    }
  }
}
```

### 見る検査

`check` が数える印。`check` は、残っている印を、ユースケースごとに、一覧で言う（`[pending]: <コース>/<シーン> (<ファイル>)`）。落とすのは、`check --strict` のときだけ。数えるのは、上の形のまま、ドメイン、ユースケース、コース、シーンが、定義に合うもの（そのコースに、そのシーンがある）だけ。 return の行き先と、定義の次のシーン（basics の並びの次と `@next`）の食い違いは、`check` が、`--strict` でなくても落とす（`[ERROR]: <ユースケース>: <コース>/<シーン>: the code does not go to the next scene "<名前>" in the definition` と、`[ERROR]: <ユースケース>: <コース>/<シーン>: the code goes to the next scene "<名前>", which is not in the definition (write @next in the definition, or fix the code)`）。比べないのは、処理の無いシーン、まだガワのシーン（印が 1 つでもあれば）、読めなかった式のあるユースケースの「コードが進まない」のほう、`ユーザは` のシーン（アクターの主語のシーン）へ入る basics の並びの次。

## 13. 全部の Scenario に、`static authorizations` を、物の書き方で、じかに書く

### 理由

Robustive-ts 1.5.0 から、だれが、どのシーンから始められるかの正は、`Scenario` を継ぐクラスの `static authorizations`。鍵がアクターの種別、値が、コースごとの、その種別が始められるシーンの名前の並び。全部の Scenario に要る（無ければ、ライブラリが、型と実行の両方で断る）。始められる種別を鍵に書き、その種別が始められるシーンを、全部書く: 画面が始めるシーン（`ユーザは…`）、バックエンドが外から受けるシーン（入口のシーン。バックエンドの中で動くアクターが主語のシーンも。ドメインの規約の決まり 9）、サーバーの中から、バックエンドの口を通らずに始めるシーン。並びに無いシーンからは、その種別は、始められない（鍵だけの `{}` は、何も始められない）。流れの途中で着くだけのシーンは、書かない。

- 物の書き方で、クラスに、じかに書く（`{ member: { basics: [ … ] } }`）。関数や、広げる書き方（`...`）で組み立てない。道具が、コードを実行せずに読むため（種別ごとの、`basics` と `alternatives` の並びのシーンの名前を読む。名前は、文字か、`<識別子>.<名前>`、`<識別子>["<名前>"]`。`behavior` の雛形の、権限で断られたときの行き先の注釈に使う）。
- 型は、`satisfies Authorizations<<シーンの型>, <アクターの種別>>` で付ける（シーンの名前の書き間違いを、型の検査が止める）。
- **図のアクターは、この鍵から作る。** アクターを出すシーン（画面から操作するシーン、入口のあるシーン、アクターの主語のシーン）の記号は、そのシーンを始められる種別の組（`nobody / 会員 / 司書`。記号の id は `actor:nobody+member+librarian`）。鍵に付ける名前は、設定の `subjects.actors` に、鍵 → 名前の表で書く（`{ member: "会員" }`。表に無い鍵は、鍵のまま出る）。主語（`ユーザは`）、`@actor`、入口のアクターの名前は、図のアクターに使わない。
- **アクターが始めるシーンは、全部、並びに書く**（書き忘れは、定義の誤り。実行すると、だれも始められない）。ただし、画面をまだ作っていないシーン（始める呼び出しも入口も無く、図で、赤い「呼び出し箇所なし」になるもの）は、警告にとどまる。画面を作るときに、並びに足す。
- 道具は、定義を書き換えない。`scaffold` も、足さない。書くのは、人とエージェント。
- 前の、権限の表（`USECASE_AUTHORIZATION`）に、道具が行を足す仕組みは、やめた。

### よい例

<!-- example: authorizations-in-scenario good src/domain/usecases/library/holdBook.ts -->
```ts
import {
  empty,
  Scenario,
  withValues,
  type Authorizations,
  type Scenes
} from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** 本を取り置く */
export const HoldBookScenes = {
  basics: {
    ユーザは取り置きボタンを押す: withValues<{ bookId: string }>(),
    システムは取り置きを記録する: withValues<{ bookId: string }>()
  },
  alternatives: empty,
  goals: {
    システムは取り置きの完了を表示する: empty
  }
} satisfies Scenes
export type HoldBookScenes = typeof HoldBookScenes

export class HoldBookScenario extends Scenario<HoldBookScenes, ResponseDirective> {
  static readonly scenes = HoldBookScenes
  // 利用者だけが、画面から始められる（鍵に無い種別と、並びに無いシーンからは、始められない）
  static readonly authorizations = {
    member: { basics: ["ユーザは取り置きボタンを押す"] }
  } satisfies Authorizations<HoldBookScenes, ActorKind>
}
```

### 悪い例

`static authorizations` が無い（ライブラリが断る。道具も、定義の誤りとして言う）。

<!-- example: authorizations-missing bad src/domain/usecases/library/holdBook.ts -->
```ts
import { empty, Scenario, withValues, type Scenes } from "@robustive/robustive-ts"
import type { ResponseDirective } from "../directive"

/** 本を取り置く */
export const HoldBookScenes = {
  basics: {
    ユーザは取り置きボタンを押す: withValues<{ bookId: string }>(),
    システムは取り置きを記録する: withValues<{ bookId: string }>()
  },
  alternatives: empty,
  goals: {
    システムは取り置きの完了を表示する: empty
  }
} satisfies Scenes
export type HoldBookScenes = typeof HoldBookScenes

export class HoldBookScenario extends Scenario<HoldBookScenes, ResponseDirective> {
  static readonly scenes = HoldBookScenes
}
```

### 見る検査

定義の誤り。定義のファイルの中の、`static scenes = <その Scenes の名前>`（`readonly` は、あっても無くても）を持つクラスに、`static` の `authorizations` が無ければ、`visualize`、`update`、`check`、`scaffold` のどれも、`[WARN]: <定義のファイル>: <クラスの名前>: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)` と言う。`check` は、`--strict` でなくても落とす（`[ERROR]: some Scenario classes have no static authorizations (<数>; see the warnings above)`）。中身は、物の書き方（`as const`、`satisfies …`、括弧は、剥がす）なら、種別ごとに、`basics` と `alternatives` の並びのシーンの名前を読む（その Scenes に無い名前は、言わずに読み飛ばす）。読めない形（広げる書き方、計算した鍵、識別子で渡した値、関数の呼び出し、get で書いたものなど）なら、`[WARN]: <定義のファイル>: <クラスの名前>: cannot read static authorizations (write them directly as an object literal)` と言い、中身は無いものとして扱う（`check` は、これでは落とさない）。

中身を読めた定義で、アクターを出すシーンが、どの種別の並びにも無ければ、どの命令も `[WARN]: <ファイル>: <定義>: <コース>/<シーン>: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)` と言い、`check` は、`--strict` でなくても落とす（`[ERROR]: the definitions have scenes nobody can start (<数>; see the warnings above)`）。図では、そのシーンだけ、前の決め方のアクター（主語、入口の名前）で出す。ただし、画面から操作するシーンで、始める呼び出しが 1 つも読めず（図で、バウンダリが赤い「呼び出し箇所なし」になるもの）、入口にも無いものは、`[WARN]: <ファイル>: <定義>: <コース>/<シーン>: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)` と言うだけで、`check` は落とさない（`--strict` でも）。コード（`--source`）を読まない流し方では、誤りのまま。呼び出す所があるのに並びに無いシーン、入口のあるシーン、アクターの主語のシーン（`サービスは…`）は、誤り。`@actor` が書いてあれば、`[WARN]: …: <コース>/<シーン>: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)` と言う（`check` は、落とさない）。

## 14. 権限を確かめた証拠の型は、`Evidence<…>` で書く

### 理由

権限を確かめた証拠の値（「この会員を確かめた」「このアカウントに書ける」）を、型の印で、ふつうの値と分ける。印のある型は、ふつうの物の文字から作れないので、確かめずに、証拠を求める関数を呼べない。

- **道具が出す型 `Evidence<名前, 項目>` で書く**（`import type { Evidence } from "@robustive/robustive-harness-ts"`。型だけ。実行時には残らない）。名前つきの型（`export type X = Evidence<…>`）にする。項目は、Java に直せる型（ほかの証拠の型を、項目に持ってよい）。
- 印は、交わり（`&`）で重なる。書ける証拠を `AccountReadAccess & Evidence<"AccountWrite">` と書けば、読める証拠を求める所に渡せる（逆は、渡せない）。
- **作る所は、2 つの形。** アクターだけで確かめられる証拠は、作る関数を、証拠の型と同じファイルに置き、`as` で作る。生の id を受けず、宣言で絞った型のアクター（`AuthenticatedUser` など）を受け、`null` を返さない（id を受けると、だれでも、好きな id で作れる。`Actor` を受けて `null` を返す形は、受けた側に、断るための分岐を書かせる。絞るのは、シーンの本体の `entrypointsOf(…)`。決まり 15）。DB の事実から作る証拠（持ち主である、参加している）は、作る口を `*.attester.ts` に置き、リポジトリの読む関数が、Policy を通して返す（読めるのは、リポジトリの実装と試験だけ。リポジトリの関数は、生の id でなく、証拠を受ける。細かい所は、ドメインの規約の決まり 14）。`as` で証拠を作ってよいのは、この 2 か所だけ。behavior は、返ってきた証拠だけを使う。
- バックエンドが Java なら、`scaffold` が、証拠の型ごとに sealed な interface と、手書きのクラス（ファイルの名前から。`accountEvidence.ts` → `AccountEvidence`）の骨組みを作る（`robustive-java.md` の決まり 12）。道具が証拠と見るのは、`Evidence<…>` で書いた型だけ。自前の `unique symbol` の印は、Java に直せない型として止まる。
- **TypeScript に書く証拠は、Scenes が運ぶもの（バックエンドのシーンの値と指示）だけ。** シーンに出ない証拠は、バックエンドが Java なら Java に手で書く（道具の作る証拠を含むなら、`extends` に書けば、`scaffold` が `permits` につなぐ。`robustive-java.md` の決まり 12）。バックエンドも TypeScript なら、全部 `Evidence<…>` で書く。道具は、定義の中を探して、シーンに出ない証拠を拾わない。
- **置けない所**（バックエンドが Java のとき）: 入口の値（`<Usecase>Endpoints`。外から来る値）、入口のあるシーンの値（入口は、来た値の形のチェックだけで、証拠を作れない）、フロントエンドのシーンと goals の値（フロントエンドへ渡る）。置ける所は、入口の無いバックエンドのシーンの値と、指示。

### よい例

<!-- example-init: account-evidence good src/domain/models/accountEvidence.ts -->
```ts
import type { Evidence } from "@robustive/robustive-harness-ts"
import type { AuthenticatedUser } from "../actors"

/** アクター本人のアカウントを読める証拠 */
export type AccountReadAccess = Evidence<"AccountRead", { readonly accountId: string }>
/** 書ける証拠は、読める証拠でもある */
export type AccountWriteAccess = AccountReadAccess & Evidence<"AccountWrite">

/** 宣言で絞ったアクター（サインインした人）を受け、本人のアカウントで作る */
export const accountWriteAccessOf = (actor: AuthenticatedUser): AccountWriteAccess =>
  ({ accountId: actor.account.id }) as AccountWriteAccess
```

### 悪い例

(a) 自前の `unique symbol` で印を書く（バックエンドが Java なら、`scaffold` が止まる）。

```ts
declare const accountReadMark: unique symbol
export type AccountReadAccess = { readonly accountId: AccountId } & {
  readonly [accountReadMark]: true
}
```

(b) 名前を付けずに書く（`{ readonly access: Evidence<"AccountRead", { … }> }`）。Java の interface の名前が決まらない。

(c) 入口のあるシーンや、goals の値に置く（`ユーザは…`、`フロントエンドは…`、入口の値も同じ）。

```ts
  goals: {
    フロントエンドはアカウントを表示する: withValues<{ access: AccountReadAccess }>()
  }
```

(d) 作る関数が、生の id を受ける（だれでも、好きな id で作れる。アクターを受けて、中で確かめる。DB の事実が要るなら、`*.attester.ts` で、リポジトリが作る）。

```ts
export const accountWriteAccessOf = (accountId: string): AccountWriteAccess =>
  ({ accountId }) as AccountWriteAccess
```

### 見る検査

バックエンドが Java の `scaffold` と `check`。自前の印は、`the field [<印>] has a symbol key, which cannot be turned into Java; write evidence types with Evidence<…> from @robustive/robustive-harness-ts (…)`。名前を付けない `Evidence<…>` は、`an evidence type (Evidence<…>) is written without a name`。置けない所は、`evidence types cannot be placed where values cross the language boundary (<型>; <どこ>)` と、シーンと項目を言って、1（何も書かない）。バックエンドが TypeScript のときは、型の検査だけ（道具は、見ない）。作る関数の引数と中身（d）は、文だけ（道具は、見ない）。

## 15. 名義は、アクターから取る。通す・断るは、宣言だけで決める

### 理由

だれとして動くかの正は、口の手前で決めたアクター。通す・断るの正は、宣言 `static authorizations`（ライブラリが、処理より先に確かめる）。

- 名義（アカウントの id）は、本文から受けない。処理が、アクターから取る（ドメインの規約の決まり 15）。「自分のものか」は、読む条件（SQL の条件など）で確かめる。無いものと、見られないものは、同じ答え。見えるが書けないものは、別の答え（403。在ることを、もう知っている相手なので。ドメインの規約の決まり 14）。
- behavior に、断るための種別の判定（`if (!isAuthenticatedUser(actor)) …`）を書かない。宣言には、実際に通す種別だけを並べる。種別でデータの扱いが変わる所は、種別を見てよい。委譲に `authorize` を書かない。入口の `actor` は、宣言で絞った型。
- **シーンの本体で名義を取るときは、土台の `entrypointsOf(XxxScenario).<コース>[B.<シーン>].canBeInteractedBy(actor)` で型を絞ってから取る**。絞れなければ `Promise.reject(entryRefusalOf(actor, B.<シーン>))`（ゴールにしない）。
- 断られたときの応答（土台の `backend/usecaseApi.ts`）: 入口に無いシーンは、権限より先に、だれにも 404。サインインしていない人（設定の `subjects.actors` で `signsInAs` を持つ種別。土台の `isUnauthenticated`）の断りは 401（`unauthorized` の表にゴールがあれば、本文はそのゴール）。ほかの種別の取り違えは 403（ゴールにしない。図に載せない）。`entryRefusalOf` の断りも、同じ 401／403。
- `unauthorized` の表（ドメインの規約の決まり 9）は、サインインしたあとの種別（設定の `signsInAs` の先）が始めるシーンを、サインインしていない人が始められないユースケースだけに書く（無ければ、ゴールの無い 401）。
- 認証の違い（クッキーか、トークンか）は、口の手前の 1 か所で、アクターに揃える。behavior は、アクターだけを見る。

### よい例

シーンの本体で、宣言で絞ってから、名義を取る（`init --example` の見本。全文は、ドメインの規約の決まり 9 の例）。

```ts
[B.バックエンドはメモを記録する]: ({ text }) => {
  if (!entrypoints.basics[B.バックエンドはメモを記録する].canBeInteractedBy(actor)) {
    return Promise.reject(entryRefusalOf(actor, B.バックエンドはメモを記録する))
  }
  const note = { text, authorId: actor.account.id }
  // …
}
```

認証の違いを、口の手前の 1 か所で、アクターに揃える。

<!-- example-init: actor-of good src/implementation/backend/actorOf.ts -->
```ts
import { type Actor, AuthenticatedUser, Nobody } from "../../domain/actors"

/** 確かめた名義（クッキーのセッションか、トークンを照らした結果） */
export type VerifiedSession = { readonly accountId: string }

/** 要求から、アクターを決める所（1 か所） */
export const actorOf = (session: VerifiedSession | undefined): Actor =>
  session === undefined ? new Nobody() : new AuthenticatedUser({ id: session.accountId })
```

### 悪い例

本文の名義を信じ、宣言で通ったアクターを、確かめ直して断る。

```ts
[B.バックエンドはメモを記録する]: async ({ text, accountId }) => {
  if (!isAuthenticatedUser(actor)) throw new Error("forbidden")
  return notes.add(accountId, text)
}
```

### 見る検査

入口の `actor` を、そのシーンを始められない種別として扱うと、型で止まる。ほかは、文だけ（断られたときの応答は、土台の口が決める）。

## 16. 外から来た値を、信じない

### 理由

バックエンドの口には、外から、どのシーンにも、どんな値でも送れる。フロントの導線を前提にしない。

- 入口の関数は、本文を `as { … }` で見立てない。値は `unknown` のまま（入口の型 `RawOf`）、`typeof` などで確かめる。
- 入口が確かめるのは、送られた値だけで決まる形。読み込んだデータに依る確かめ（その種類のメモに付けられる印か、持ち主か、数の上限）は、同じ名前のシーンの処理に書く。
- 入口を通らずに始める道（サーバーの中から、バックエンドの口を通らずに始めるシーン）は、入口と同じ形の確かめの関数を呼ぶ（入口を通らない道では、形の確かめが抜ける。権限とデータの確かめは、シーンの処理にあるので抜けない）。
- バックエンドの口は、外から来た値から、印の鍵（`meta`、`scene`、`course`、`directive`）と `__proto__`、`constructor`、`prototype` を捨ててから、Robustive-ts に渡す（`directive` が残ると、シーンを動かさずに、送った値が結果になる）。外から始められるコースは `basics` と `alternatives` だけ。名前は `R.usecaseFrom` で作る。土台の口（`backend/usecaseApi.ts`、`DROPPED_KEYS`）は、こうしている。口を自分で書くプロダクトは、同じに守る。

### よい例

ドメインの規約の決まり 9 の例（`if (typeof text !== "string") throw new InvalidEntryValues("text")`）。

### 悪い例

```ts
[EB.バックエンドはメモを記録する]: async (raw) => {
  const { text } = raw as { text: string } // 数や物が来ても、通る
  return scenario.just(scenario.basics.バックエンドはメモを記録する({ text }))
}
```

### 見る検査

文だけ（土台の口の守りは、robustive-harness-ts の試験が、本物の Robustive-ts で確かめている）。

## 17. 委譲は継いで足し、側の境を越えない

### 理由

- 委譲に処理を足すときは、Robustive-ts の `ScenarioDelegateWrapper` を継ぎ、足すメソッドだけを上書きする。`{ ...inner, complete }` のように手で包まない: クラスのメソッド（`next`、`unauthorized`）は、広げる書き方で写らず、入口の絞りと断りの行き先が消える。
- 次のコンテキストは、`scenario.just(…)`（指示を添えるなら `scenario.withDirective(…)`）で返す。`{ scene, course, … }` を、じかに組み立てない。
- 画面からバックエンドへ渡すのは、`handOverToBackend` だけ（behavior の依存。入口の名前のシーンだけを受ける型）。画面や behavior に、任意の `fetch` を書かない。
- choreography どうしを、じかに呼ばない。
- 層の依存の向き: `src/domain` は、どこも読まない。リポジトリの実装（`src/dependencies`）と `src/implementation` は、`src/domain` を読む。画面は、`src/implementation` と `src/domain` を読む。
- `implementation/shared`（behavior）は、両方の側で動く。一方だけの都合（`node:` の機能、`window`）を持ち込まない。要るものは、依存として、各側の choreography から渡す。

### よい例

<!-- example-init: logged-delegate good src/implementation/backend/logged.ts -->
```ts
import {
  type DomainRequirements,
  type IActor,
  type InteractResult,
  type NOCARE,
  ScenarioDelegateWrapper,
  type Scenes
} from "@robustive/robustive-ts"

/** 終わるたびに、結果を 1 行残す（complete だけを上書きする） */
export class Logged<Z extends Scenes, V> extends ScenarioDelegateWrapper<Z, V> {
  override complete<
    A extends IActor<NOCARE>,
    R extends DomainRequirements,
    D extends keyof R,
    U extends keyof R[D]
  >(withResult: InteractResult<R, D, U, A, Z, V>): void {
    super.complete(withResult)
    console.info(`${String(withResult.domain)}.${String(withResult.usecase)}: ${withResult.type}`)
  }
}
```

### 悪い例

```ts
const provider: DelegateProvider<Requirements> = (domain, usecase) => {
  const inner = new BackendScenarioDelegate(choreographies[domain][usecase]())
  return { ...inner, complete: (result) => log(result) } // next も unauthorized も落ちる
}
```

### 見る検査

`handOverToBackend` に入口でないシーンを渡すと、型で止まる。ほかは、文だけ。

## 18. 言葉をそろえ、落とし穴を避ける

### 理由

| 言葉 | 意味 |
| --- | --- |
| ユースケース（Usecase） | アクターが、目的を達するまでの、一連の行為。定義のファイル 1 つ |
| シーン（Scene） | ユースケースの中の、1 つの場面（だれが、何をするか）。basics、alternatives、goals のどれかに属す |
| シナリオ（Scenario） | 2 つの意味で使う。分けて書く: **定義のクラス**（`XxxScenario`。シーンの並びと、`static authorizations` を持つ）と、**実行されたシナリオ**（流した結果の、シーンの連なり） |
| 始めるシーン（entrypoint） | 宣言 `static authorizations` に並べたシーン（画面が始めるシーン、入口、サーバーの中から、バックエンドの口を通らずに始めるシーン） |
| 入口（endpoint） | behavior の `endpoints` に書いた、バックエンドが外から受けるシーン。始めるシーンの一部。画面の外の入口（設定の `entries`。決まり 9）とは別 |
| Behavior | basics と alternatives のシーンの処理（`[B.X]: …`）。次のシーンを決めて返す |
| Mutation | goals の処理（フロント）。画面の状態を変える |
| Choreography | 1 つのユースケースの、その側（フロントか、バックエンド）の組み立て（behavior と mutation） |

- 土台の `Scenes<D, U>`（`<usecases>/index.ts`。ドメインとユースケースから引くシーンの型）と、Robustive-ts の `Scenes`（定義を確かめる型）は、別のもの。同じファイルで両方を読むときは、Robustive-ts の側に別名を付ける。
- シナリオ、ファクトリ、`keys` を、Vue の `ref`／`reactive` に渡さない（Vue が `__v_isRef` などを引き、`UnknownScene` になる）。画面の状態に持つのは、名前の文字か、シーンの値。ほかの落とし穴は、ドメインの規約の決まり 10。

### よい例

```ts
import type { Scenes as ScenesOrg } from "@robustive/robustive-ts"
import type { Scenes } from "../../domain/usecases"
```

### 悪い例

```ts
const current = ref(R.notes.addNote.keys.basics) // UnknownScene（__v_isRef）
```

### 見る検査

Vue に渡したときは、実行時の例外（`UnknownScene`）。ほかは、文だけ。
