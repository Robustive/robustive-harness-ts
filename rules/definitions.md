# ドメイン（`src/domain`）の書き方の決まり（robustive 駆動開発のユースケースの定義と、ドメインの型）

この文は、`src/domain` に書くもの（ユースケースの定義 = Robustive-ts の Scenes と `Scenario` を継ぐクラス、アクター、証拠の型、エンティティの型、画面の一覧）の決まり。読み手は、それを書く人と、エージェント。書く前に読む。リポジトリの実装（`src/dependencies`）を触るときにも読む（証拠、Policy、リポジトリの決まりが、ここにある）。

- **定義が正。** robustive-harness-ts は、定義から、コードの雛形（`scaffold`）とロバストネス図（`visualize`、`update`）を作り、`check` で、定義とコードが合っているかを確かめる。分岐も、だれが始められるかも、定義に書く。
- behavior、画面、入口のデータの書き方は、実装の規約（`robustive-typescript.md`）。作業の手順は、スキル `robustive`。
- 道具は、定義を実行せず、構文だけを読む。決まりの外の書き方は、誤りか、警告になる。警告も、落ちなくても、直す。

## 決まりの一覧

| # | 決まり | 見る検査 |
| --- | --- | --- |
| 1 | 定義は `<usecases>/<ドメイン>/<ユースケース>.ts` に置く。1 ファイルに、`Scenario` を継ぐクラスを 1 つ。Scenes は値で書く | 型で書く形の誤り（どの命令も止まる） |
| 2 | コースの意味: `basics` は書いた順に進む。`alternatives` と分岐は `@next`。`goals` は終わり | 入る線の無いシーン（図の赤） |
| 3 | シーンの名前の主語は、一覧から。条件は `〜の場合_`。名前は、シナリオ全体で 1 つ | 一覧に無い主語の警告。`architecture` と合わない主語、同じ名前のシーン（`check` が落とす） |
| 4 | 分岐は、元のシーンに `@next` で書く。条件の無い行き先を 2 つ出さない | `@next` の誤り、次のシーンの食い違い（`check` が落とす）。条件の無い線の警告 |
| 5 | `static scenes` と `static authorizations` を、物の書き方で、じかに書く。並べるのは、始められるシーン | 型。`static authorizations` の無い Scenario、だれも始められないシーン（`check` が落とす） |
| 6 | アクターを足すときは、種別、クラス、`Actor`、設定の `subjects.actors` の 4 か所 | 型 |
| 7 | 定義を足したら、すすめる流れで進める。登録の表（`*.generated.ts`）は、手で直さない | 登録の表が古い（`check` が落とす） |
| 8 | delegate を、`Scenario` のクラスのコンストラクタに書かない。処理は behavior の表に書く | 文だけ |
| 9 | バックエンドの入口（`endpoints`）は、来た値の形だけを確かめる。形が悪ければ投げる。アクターは受けるが、権限は確かめない。バックエンドの中で動くアクターが主語のシーンも入口にでき、その入口は手で足す | 型（入口の表の抜けと余り、`unauthorized` の鍵、入口の `actor` の種別）。中身は文だけ |
| 10 | シナリオのファクトリと `keys` を、`await`、`JSON.stringify`、`toEqual` に渡さない。ドメインの名前に `keys`、`typeGuards`、`usecaseFrom` を使わない | 実行時の例外 |
| 11 | 権限を確かめた証拠の型は、道具の `Evidence<…>` で、名前つきの型に書く。作る所は 2 つ（絞った型のアクターを受ける関数と、`*.attester.ts`） | バックエンドが Java の `scaffold` と `check` |
| 12 | 図に出すエンティティの型に、`@entity` を付ける | 文だけ |
| 13 | 画面の一覧 `Boundaries` は、`src/domain` に、id と名前だけで持つ。`Views` は、画面の側 | 文だけ |
| 14 | DB の事実から作る証拠は、`*.attester.ts` で作り、リポジトリの読む関数が、Policy を通して返す。リポジトリの関数は、生の id でなく、証拠を受ける | 型（証拠を求める関数に、生の値を渡せない）。ほかは文だけ |
| 15 | 名義を、要求の本文から受けず、外から始められるシーンの値に載せない。入口のシーンの値は、外から来た値だけ | 文だけ |

## 例の題材

例は、メモを足すユースケース `notes.addNote`（`robustive init --example` が置く見本と、同じ文）。サインインした人だけが書け、長すぎるメモは、バックエンドが切り詰めてから記録する。悪い例は、メモを消すユースケース `notes.deleteNote` で見せる。

例の前の `<!-- example: … -->` の行は、robustive-harness-ts の試験が、例を取り出して、型の検査と `check` に流すための印。例を写すときは、要らない。例のファイルの道は、プロダクトの根からのもの。

<!-- example: shared common src/domain/usecases/notes/addNote.ts -->
```ts
import {
  type Authorizations,
  empty,
  Scenario,
  type Scenes,
  withValues
} from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** メモ（`authorId` は、書いた人のアカウントの id） */
export type Note = { readonly text: string; readonly authorId: string }

/**
 * usecase: メモを足す（`notes.addNote`）。サインインした人だけが書ける。長すぎるメモは、バックエンドが切り詰めてから記録する
 */
export const AddNoteScenes = {
  basics: {
    /** @next サインインしていない場合_フロントエンドはサインインを求める */
    ユーザはメモを書く: withValues<{ text: string }>(),
    /**
     * @next 長すぎる場合_バックエンドはメモを切り詰める
     * @next フロントエンドは足したメモを表示する
     * @next サインインしていない場合_フロントエンドはサインインを求める
     */
    バックエンドはメモを記録する: withValues<{ text: string }>()
  },
  alternatives: {
    /** @next フロントエンドは足したメモを表示する */
    長すぎる場合_バックエンドはメモを切り詰める: withValues<{ note: Note }>()
  },
  goals: {
    フロントエンドは足したメモを表示する: withValues<{ note: Note }>(),
    サインインしていない場合_フロントエンドはサインインを求める: empty
  }
} satisfies Scenes
export type AddNoteScenes = typeof AddNoteScenes

export class AddNoteScenario extends Scenario<AddNoteScenes, ResponseDirective> {
  static readonly scenes = AddNoteScenes
  /** サインインした人だけが、画面から始め、バックエンドが受ける */
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを記録する"] }
  } satisfies Authorizations<AddNoteScenes, ActorKind>
}
```

## 1. 定義は、ドメインのフォルダに、1 ファイル 1 ユースケースで、値で書く

### 理由

道具は、設定の `usecases` のフォルダの、直下のフォルダをドメイン、その中のファイルをユースケースとして読む（ファイルの名前が、ユースケースの名前）。ドメインの無い所の定義には、雛形を作らない。読むのは、値で書く形（`export const XxxScenes = { … } satisfies Scenes`）だけ。型だけで書く古い形（`type XxxScenes = { basics: … }`。Robustive-ts 1.2.0 まで）は、読まずに止める。

- 定義の名前は `<ユースケース>Scenes`（頭は大文字）、クラスは `<ユースケース>Scenario`。型は `export type XxxScenes = typeof XxxScenes` で導く。
- シーンの値は、値のあるシーンは `withValues<{ … }>()`、値の無いシーンは `empty`。シーンの無いコースは `alternatives: empty`。
- 1 ファイルに、Scenes を 1 つ、クラスを 1 つ。シーンの値に使う型（`Note`）は、同じファイルに置いてよい。

### よい例

例の題材の `src/domain/usecases/notes/addNote.ts`。

### 悪い例

型だけで書いている。Robustive-ts 1.3.0 からの形でなく、道具は読まずに止まる。

<!-- example: scenes-as-type bad src/domain/usecases/notes/deleteNote.ts -->
```ts
export type DeleteNoteScenes = {
  basics: {
    ユーザはメモを消す: { noteId: string }
    バックエンドはメモを消す: { noteId: string }
  }
  alternatives: Record<never, never>
  goals: {
    フロントエンドは消したことを伝える: Record<never, never>
  }
}
```

### 見る検査

型で書く形しか無いファイルは、どの命令も、誤りで止まる（値で書き直す、と言う）。

## 2. コースの意味

### 理由

図と雛形は、コースの意味から、線と、次のシーンを作る。

- `basics`（基本コース）: 書いた順に進む。前のシーンから次のシーンへの線は、書かなくても引かれる（図の緑の線）。basics の終わりから先（ゴールへ）は、`@next` で書く。
- `alternatives`（代替コース）: 書いた順には進まない。入る所も、出る先も、`@next` で書く（決まり 4）。basics のシーンへ戻ってよい（合流）。
- `goals`: 終わり。結果を出す場面。ゴールに着くと、シナリオは止まる。ゴールには `@next` を書かない。

### 見る検査

どこからも入らないシーン（`@next` も、コードの return も無い）は、図で赤くなる（入る線の無いシーン）。

## 3. シーンの名前の主語は、一覧から。条件は `〜の場合_`。名前は、シナリオ全体で 1 つ

### 理由

道具は、シーンの名前から、だれがするか（主語）と、そのシーンへ入る条件を読む。

- 主語は、名前の頭の `<主語>は`（条件を除いたあと）。一覧は、既定のアクター（`ユーザ`、`サービス`）、`フロントエンド`、`バックエンド`、`システム` と、設定の `subjects` で足したもの。
- フロントエンドとバックエンドに分かれたプロダクト（設定の `architecture: "client-server"`）では、システムのシーンを `フロントエンドは…`／`バックエンドは…` と書き分ける（雛形を出す側が、ここで決まる）。`システムは…` は誤り。分かれていないプロダクト（`"standalone"`。書かなければ、これ）では `システムは…`。
- 画面から操作するシーンは `ユーザは…`。タイマーなどから始まるシーンは `サービスは…`。
- goals の主語は、システムの側（画面が受ける結果は `フロントエンドは…`）。アクターを、goals の主語にしない。
- 条件は、頭に `〜の場合_` と書く（`長すぎる場合_バックエンドはメモを切り詰める`）。そのシーンへ入る線の文字になる。
- 同じ名前のシーンは、同じ処理、という意味。`basics`、`alternatives`、`goals` を通して、同じ名前を 2 つ置かない。処理が違えば、名前を書き分ける。

### よい例

例の題材。`ユーザはメモを書く`（画面から操作する）、`バックエンドはメモを記録する`、`長すぎる場合_バックエンドはメモを切り詰める`（条件つき）、`フロントエンドは足したメモを表示する`（ゴール）。

### 悪い例

フロントエンドとバックエンドに分かれたプロダクトで、`システムは…` と書いている。雛形を、どちらの側に出すかが決まらない。

```ts
export const DeleteNoteScenes = {
  basics: {
    ユーザはメモを消す: withValues<{ noteId: string }>(),
    /** @next フロントエンドは消したことを伝える */
    システムはメモを消す: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは消したことを伝える: empty
  }
} satisfies Scenes
```

同じ名前のシーンを、2 つのコースに置いている。`@next` が、どちらを指すかが決まらない。

```ts
export const DeleteNoteScenes = {
  basics: {
    ユーザはメモを消す: withValues<{ noteId: string }>(),
    /** @next フロントエンドは消したことを伝える */
    バックエンドはメモを消す: withValues<{ noteId: string }>()
  },
  alternatives: {
    /** @next フロントエンドは消したことを伝える */
    バックエンドはメモを消す: withValues<{ noteId: string }>()
  },
  goals: {
    フロントエンドは消したことを伝える: withValues<{ noteId: string }>()
  }
} satisfies Scenes
```

### 見る検査

一覧に無い主語は、警告（設定の `subjects` に足す、と言う）。goals の主語がアクターなら、警告。設定の `architecture` と合わない主語と、同じ名前のシーンは、定義の誤り（どの命令も言い、`check` は `--strict` でなくても落とす）。

## 4. 分岐は、元のシーンに `@next` で書く

### 理由

あるシーンの次がどのシーンかは、定義の注記 `@next` が正。人は、コードを書く前に、定義から作った図で流れを確かめる。`check` は、behavior の return の行き先が、定義と食い違えば落とす。

- シーンの項目の上の JSDoc に、`/** @next <次のシーンの名前> */`。行き先が 2 つ以上なら、1 つの JSDoc に、1 行ずつ。名前だけで書く（コースは書かない）。
- 書くのは、basics の並びの次でない行き先: 分岐（alternatives と goals へ）、basics の終わり、alternatives のシーンの行き先。basics の並びの次は、書かない。
- goals のシーンに `@next` を書かない。行き先の側に元を書く `@from` は、使えない。
- 1 つのシーンから、条件の無い行き先を 2 つ出さない。場合によって違うシーンへ進むなら、基本の道の 1 つを除いて、行き先の名前に条件（`〜の場合_`）を付ける。
- ほかの注記は、自動で読めない所を補うだけ: `@boundary <画面>`（操作を受ける画面、goals で移る先の画面。コードから読めないとき）、`@entity`（エンティティの印。型の宣言か、`withValues` の型引数の項目の上）。`@actor` は、`static authorizations` のある定義では使わない（図のアクターは、その鍵から作る）。

### よい例

例の題材。`バックエンドはメモを記録する` から、条件つきの 2 つ（`長すぎる場合_…`、`サインインしていない場合_…`）と、条件の無い 1 つ（`フロントエンドは足したメモを表示する`）へ。代替コースは、ゴールへ戻る。小さい形は、次のとおり（basics の終わりから、ゴールへ）。

<!-- example: delete-note good src/domain/usecases/notes/deleteNote.ts -->
```ts
import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** usecase: メモを消す（`notes.deleteNote`） */
export const DeleteNoteScenes = {
  basics: {
    ユーザはメモを消す: withValues<{ noteId: string }>(),
    /** @next フロントエンドは消したことを伝える */
    バックエンドはメモを消す: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは消したことを伝える: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを消す", "バックエンドはメモを消す"] }
  } satisfies Authorizations<DeleteNoteScenes, ActorKind>
}
```

### 悪い例

`@next` が、無いシーンを指している（書き間違い）。線にならず、図が変わらないので、図だけでは気づけない。

<!-- example: next-not-found bad src/domain/usecases/notes/deleteNote.ts -->
```ts
import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** usecase: メモを消す（`notes.deleteNote`） */
export const DeleteNoteScenes = {
  basics: {
    ユーザはメモを消す: withValues<{ noteId: string }>(),
    /** @next フロントエンドは消したと伝える */
    バックエンドはメモを消す: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは消したことを伝える: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを消す", "バックエンドはメモを消す"] }
  } satisfies Authorizations<DeleteNoteScenes, ActorKind>
}
```

### 見る検査

`@next` の誤り（無いシーンを指す、goals に書く、`@from`）は、定義の誤り（`check` が落とす）。定義とコードの、次のシーンの食い違いも、`check` が落とす。1 つのシーンから条件の無い線が 2 本以上出れば、図の警告。

## 5. `static scenes` と `static authorizations` を、物の書き方で、じかに書く

### 理由

Robustive-ts 1.5.0 は、だれが、どのシーンから始められるかを、`Scenario` のクラスの `static authorizations` で決める（無ければ、型と実行の両方で断る）。道具は、この表を構文で読み、図のアクター、雛形の入口と、権限で断られたときの行き先を作る。

- 鍵は、アクターの種別（`ActorKind`）。値は、コースごとの、その種別が始められるシーンの名前の並び。
- 並べるのは、始められるシーンの全部: 画面が始めるシーン（`ユーザは…`）、バックエンドの入口（外から受けるシーン。バックエンドの中で動くアクターが主語のシーンも。決まり 9）、サーバーの中から、バックエンドの口を通らずに始めるシーン（`サービスは…`）。流れの途中で着くだけのシーンと、goals は、書かない。
- どの種別も並べていないシーンからは、だれも始められない。`nobody: {}` は、書かないのと同じ。
- 物をそのまま書き、`satisfies Authorizations<XxxScenes, ActorKind>` を付ける。展開、計算、別のファイルの値にしない（道具が読めない）。
- `static readonly scenes = XxxScenes` も、同じクラスに書く（無ければ、作るときに例外）。

### よい例

例の題材。サインインした人（`authenticatedUser`）が、画面から `ユーザはメモを書く` を始め、バックエンドが `バックエンドはメモを記録する` を受ける。

### 悪い例

ゴールを並べている。ゴールからは始められない。型で止まる。

<!-- example: goal-in-authorizations bad src/domain/usecases/notes/deleteNote.ts -->
```ts
import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** usecase: メモを消す（`notes.deleteNote`） */
export const DeleteNoteScenes = {
  basics: {
    ユーザはメモを消す: withValues<{ noteId: string }>(),
    /** @next フロントエンドは消したことを伝える */
    バックエンドはメモを消す: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは消したことを伝える: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを消す", "フロントエンドは消したことを伝える"] }
  } satisfies Authorizations<DeleteNoteScenes, ActorKind>
}
```

`static authorizations` が無い。ユースケースの一覧（`new Robustive(requirements)`）で、型で止まる。

<!-- example: authorizations-missing bad src/domain/usecases/notes/deleteNote.ts -->
```ts
import { empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ResponseDirective } from "../directive"

/** usecase: メモを消す（`notes.deleteNote`） */
export const DeleteNoteScenes = {
  basics: {
    ユーザはメモを消す: withValues<{ noteId: string }>(),
    /** @next フロントエンドは消したことを伝える */
    バックエンドはメモを消す: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは消したことを伝える: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
}
```

### 見る検査

並びの名前と種別は、型（`satisfies Authorizations`）。`static authorizations` の無い Scenario は、型（ユースケースの一覧）と、定義の誤り（`check` が落とす）。画面から操作するシーンなどで、どの並びにも無いもの（だれも始められない）は、定義の誤り（呼び出す所も無いうちは、警告）。

## 6. アクターを足すときは、4 か所

### 理由

アクターの種別は、`static authorizations` の鍵になる。道具は、図のアクターを、その鍵から作る。

1. 種別（`src/domain/actors/index.ts` の `ActorKind`）に、名前を足す。
2. その種別のクラス（`AbstractActor` を継ぎ、`readonly kind` を持つ）を足す。
3. `Actor`（ユースケースを始めるものの型）に、クラスを足す。
4. 設定（`robustive.config.ts`）の `subjects.actors` に、鍵と、図に出す名前を足す（`{ admin: "管理者" }`）。書かなければ、図には鍵のまま出る。サインインしていない人の種別（断られたら 401 で、サインインのゴールへ行く人）なら、値を物で書き、`signsInAs` に、サインインするとなる種別を書く（`{ guest: { name: "客", signsInAs: "member" } }`。2 つ以上なら並び）。`robustive scaffold` が、サインインの対の表（`signIn.generated.ts`）を作り直し、土台の `isUnauthenticated` と、行き先の表の型（`UnauthorizedGoals`）が、それを読む。どの値にも `signsInAs` を書かなければ、`nobody` が `authenticatedUser` になる、と読む。

アクターは、プロダクトのコードだけが作る（要求の本文から作らない。Robustive-ts は `kind` の文字だけを見る）。

### よい例

管理者（`admin`）を足した。

<!-- example: actor-kind-added good src/domain/actors/index.ts -->
```ts
import { AbstractActor } from "@robustive/robustive-ts"
import { signIn } from "../usecases/signIn.generated"

/**
 * アクターの種別（Scenario のクラスの `static authorizations` の鍵）。種別を足すときは、ここと、下のクラスと
 * `Actor` に足す
 */
export const ActorKind = {
  nobody: "nobody",
  authenticatedUser: "authenticatedUser",
  admin: "admin"
} as const

export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]

/** サインインしていない人 */
export class Nobody extends AbstractActor<null, ActorKind> {
  readonly kind = ActorKind.nobody

  constructor() {
    super(null)
  }
}

/** サインインした人が持つもの（中身は、プロダクトが決める） */
export type Account = { readonly id: string }

/** サインインした人 */
export class AuthenticatedUser extends AbstractActor<Account, ActorKind> {
  readonly kind = ActorKind.authenticatedUser
  readonly account: Account

  constructor(account: Account) {
    super(account)
    this.account = account
  }
}

/** 管理者 */
export class Admin extends AbstractActor<Account, ActorKind> {
  readonly kind = ActorKind.admin
  readonly account: Account

  constructor(account: Account) {
    super(account)
    this.account = account
  }
}

/** ユースケースを始めるもの */
export type Actor = Nobody | AuthenticatedUser | Admin

export const isNobody = (actor: Actor): actor is Nobody => actor.kind === ActorKind.nobody

export const isAuthenticatedUser = (actor: Actor): actor is AuthenticatedUser =>
  actor.kind === ActorKind.authenticatedUser

/**
 * サインインしていない人か（種別が、サインインの対の表 `signIn` の鍵にある。表は、設定の `subjects.actors` の
 * `signsInAs` から道具が作る）。断られたら 401 で、行き先のゴールへ
 */
export const isUnauthenticated = (actor: Actor): boolean =>
  Object.prototype.hasOwnProperty.call(signIn, actor.kind)
```

```ts
subjects: {
  actors: {
    nobody: { name: "ゲスト", signsInAs: "authenticatedUser" },
    authenticatedUser: "ユーザ",
    admin: "管理者"
  }
}
```

### 見る検査

型（種別に無い鍵を `static authorizations` に書くと、止まる）。

## 7. 定義を足したら、すすめる流れで進める

### 理由

雛形、登録の表、図は、定義から作る。定義を足した・変えたあとに、道具を流さずに手で合わせると、定義とずれる。

1. 定義を書く（この規約）。
2. `robustive visualize` で図を作り、人に、図で流れを確かめてもらう（画面がまだ無いことによる赤は、許す）。
3. `robustive scaffold` で、雛形と、登録の表を作る。
4. 型の検査が教える所を埋める（behavior の依存に項目を足したら、`dependencies.ts`）。
5. 入口（`endpoints`）のガワ、シーンのガワを、次のシーンへの return に書き換える。画面から `trigger` で始める。
6. 振る舞いの試験を埋める。
7. `robustive update` で図を作り直し、`robustive check` を通す。

- 登録の表（`requirements.generated.ts`、`choreographies.generated.ts`）は、`scaffold` が毎回作り直す。手で直さない。
- 雛形は、無いときだけ作る。もうある behavior には、足りないガワを言う（書き換えない）。

### 見る検査

定義を足して `scaffold` を流していなければ、`check` が、登録の表が古い、で落とす。

## 8. delegate を、`Scenario` のクラスのコンストラクタに書かない

### 理由

Robustive-ts の README の例は、`Scenario` のクラスのコンストラクタで `this.delegate = { next: … }` を書く。robustive 駆動開発では、そう書かない。定義は、シーンと、だれが始められるかだけを持ち、処理は、behavior の表（`[B.<シーン>]: …`）に書く。道具が読むのは、behavior の表だけで、コンストラクタの中の `switch` は読めない（図の線が欠け、雛形とも合わない）。behavior を Robustive-ts の delegate につなぐのは、土台の `scenarioDelegate.ts`。

### 悪い例

```ts
export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  constructor(domain: string, usecase: string, id: string) {
    super(domain, usecase, id)
    this.delegate = { next: (to) => /* switch (to.scene) { … } */ this.just(to) }
  }
}
```

### 見る検査

文だけ。

## 9. バックエンドの入口（`endpoints`）は、来た値の形だけを確かめる

### 理由

バックエンドの口は、behavior が入口（`endpoints`）に書いたシーンだけを、外から受ける（入口に無いシーンは、だれが送っても 404）。入口にできるのは、バックエンドが外から受けるシーン。`scaffold` が、入口の型とガワを出すのは、主語がバックエンドで、だれかの `static authorizations` の並びにある、basics か alternatives のシーン。

- 入口は、主語がバックエンドのシーンに限らない。**バックエンドの中で動くアクター**（エージェントなど。画面を持たず、サーバーの中から、バックエンドの口を呼ぶ）**が主語のシーンも、入口にできる。** そのシーンは、そのアクターの種別の `static authorizations` に並べる。手前に、要らない `バックエンドは…` のシーンをはさまない。
- 見分けるのは、「画面が無いか」ではなく、「どちらの側で動くか」。フロントで動くアクター（画面の側のタイマーが始める `サービスは…` など）のシーンは、入口にしない。フロントのシーンとして書き、渡す口（`handOverToBackend`）で、入口へ渡す。
- アクターが主語の入口は、`scaffold` が出さないので、手で足す: (a) 入口の型（`Pick<…>`）に、そのシーンを足す（alternatives のシーンなら、alternatives の `Pick` を `&` でつなぐ）。(b) `endpoints` の、そのコースの表に、入口の関数（`(raw, actor)`。形のチェックだけ）を書く。(c) シーンの本体は、アクターを宣言で絞り（`entrypointsOf(…)…canBeInteractedBy(actor)`）、バックエンドの中で、そのまま次へ進む（`scenario.just(…)`）。雛形の「次のシーン」の注釈に `frontend.handOverToBackend(…)` と出ても、使わない（渡す口は、フロントからバックエンドへ渡すためのもの）。
- 設定の `entries`（画面の外の入口。実装の規約の決まり 9）は、図のためのもの（どのコードが、画面の外からユースケースを始めるかを言い、図にバウンダリを出す）。behavior の `endpoints`（バックエンドが受けるシーン）とは、別の軸。

- 入口の関数は、確かめる前の値と、アクターを受ける（`(raw, actor) => …`。使わない引数は書かない）。`actor` の型は、`WithEndpoints` の 4 つめの型引数（`typeof XxxScenario.authorizations`）で、そのシーンを始められる種別に絞られる（断られたアクターは、入口まで来ない）。
- 入口の責務は、来た値の形のチェックだけ（型、長さ、id の形など、送られた値だけで決まること）。データを読まない、書かない、権限を確かめない（種別の分岐を書かない）。通れば、同じ名前のシーンへ進む。名義と権限、データに依る確かめは、そのシーンの処理が行う。
- 形が悪ければ、`InvalidEntryValues` を投げる（口は 400）。定義に、入口ごとのゴールが要らない。画面に誤りを見せたい入口だけ、定義にゴールと `@next` を書き、ゴールで返す。
- 入口の型は、シーンの値の型から導く（`Pick<XxxScenes["basics"], typeof EB.<シーン>>`）。`endpoints` は、コースごとに分けて書く（`endpoints: { basics: {…}, alternatives: {…} }`）。
- 権限で断られたときの行き先 `unauthorized` は、ゴールを返すだけの関数の表（`[B.<シーン>]: () => scenario.goals.<ゴール>()`）。鍵は、サインインしたあとの種別（設定の `signsInAs` の先）が始められるシーンの、ちょうど全部。使うのは、サインインしていない人（設定の `signsInAs` を持つ種別）が断られたときだけ（書く場合と、断られたときの応答は、実装の規約の決まり 15）。定義には、その始めるシーンから、そのゴールへの `@next` を書く。

### よい例

<!-- example: add-note-behavior good src/implementation/shared/behaviors/notes/addNote.behavior.ts -->
```ts
import type { Actor } from "../../../../domain/actors"
import { R } from "../../../../domain/usecases"
import { AddNoteScenario, type AddNoteScenes } from "../../../../domain/usecases/notes/addNote"
import {
  type Endpoints,
  entrypointsOf,
  entryRefusalOf,
  InvalidEntryValues,
  type WithEndpoints
} from "../../endpoints"
import type { HandOverToBackend } from "../../handOverToBackend"
import type { Behavior, Scenario, UnauthorizedGoals } from "../../scenarioDelegate"

/** メモの長さの上限（文字） */
export const MAX_NOTE_LENGTH = 140

const { basics: EB } = R.notes.addNote.keys

/** 始めるシーンの宣言（シーンの本体で、アクターの型を絞る） */
const entrypoints = entrypointsOf(AddNoteScenario)

/** 入口: バックエンドが外から受けるシーンと、来る値の形 */
export type AddNoteEndpoints = Endpoints<
  AddNoteScenes,
  Pick<AddNoteScenes["basics"], typeof EB.バックエンドはメモを記録する>
>

export type AddNoteDependencies = {
  frontend: { handOverToBackend: HandOverToBackend<AddNoteScenes, AddNoteEndpoints> }
  backend: Record<never, never>
}

export function createAddNoteBehavior({
  frontend
}: AddNoteDependencies): (
  actor: Actor,
  scenario: Scenario<AddNoteScenes>
) => WithEndpoints<
  Behavior<AddNoteScenes>,
  AddNoteScenes,
  AddNoteEndpoints,
  typeof AddNoteScenario.authorizations
> {
  const { basics: B, alternatives: A } = R.notes.addNote.keys

  return (actor: Actor, scenario: Scenario<AddNoteScenes>) => ({
    endpoints: {
      basics: {
        // 来た値の形だけを確かめて、同じ名前のシーンへ進む
        [EB.バックエンドはメモを記録する]: async ({ text }) => {
          if (typeof text !== "string") throw new InvalidEntryValues("text")
          return scenario.just(scenario.basics.バックエンドはメモを記録する({ text }))
        }
      }
    },
    unauthorized: {
      basics: {
        [B.ユーザはメモを書く]: () => scenario.goals.サインインしていない場合_フロントエンドはサインインを求める(),
        [B.バックエンドはメモを記録する]: () => scenario.goals.サインインしていない場合_フロントエンドはサインインを求める()
      }
    } satisfies UnauthorizedGoals<typeof AddNoteScenario.authorizations, AddNoteScenes>,
    [B.ユーザはメモを書く]: ({ text }) =>
      frontend.handOverToBackend(scenario.basics.バックエンドはメモを記録する({ text }), scenario),
    [B.バックエンドはメモを記録する]: ({ text }) => {
      // 名義は、アクターから取る（宣言で型を絞る。絞れなければ断る）
      if (!entrypoints.basics[B.バックエンドはメモを記録する].canBeInteractedBy(actor)) {
        return Promise.reject(entryRefusalOf(actor, B.バックエンドはメモを記録する))
      }
      const note = { text, authorId: actor.account.id }
      if (text.length > MAX_NOTE_LENGTH) {
        return scenario.just(scenario.alternatives.長すぎる場合_バックエンドはメモを切り詰める({ note }))
      }
      return scenario.just(scenario.goals.フロントエンドは足したメモを表示する({ note }))
    },
    [A.長すぎる場合_バックエンドはメモを切り詰める]: ({ note }) =>
      scenario.just(
        scenario.goals.フロントエンドは足したメモを表示する({
          note: { ...note, text: note.text.slice(0, MAX_NOTE_LENGTH) }
        })
      )
  })
}
```

バックエンドの中で動くアクター（種別 `agent`）が主語の入口を、手で足す形（抜き書き。ユースケースは、メモをまとめる `notes.summarizeNotes`）。

```ts
// 定義: エージェントのシーンを、そのまま入口にする（手前に `バックエンドは…` をはさまない）
basics: {
  /** @next バックエンドはまとめを記録する */
  エージェントはメモをまとめる: withValues<{ summary: string }>(),
  バックエンドはまとめを記録する: withValues<{ summary: string }>()
},
static readonly authorizations = {
  agent: { basics: ["エージェントはメモをまとめる"] }
} satisfies Authorizations<SummarizeNotesScenes, ActorKind>

// behavior: (a) 入口の型に足す
export type SummarizeNotesEndpoints = Endpoints<
  SummarizeNotesScenes,
  Pick<SummarizeNotesScenes["basics"], typeof EB.エージェントはメモをまとめる>
>
// (b) 入口の関数は、形のチェックだけ
endpoints: {
  basics: {
    [EB.エージェントはメモをまとめる]: async ({ summary }) => {
      if (typeof summary !== "string") throw new InvalidEntryValues("summary")
      return scenario.just(scenario.basics.エージェントはメモをまとめる({ summary }))
    }
  }
},
// (c) 本体は、アクターを宣言で絞り、バックエンドの中で、そのまま次へ進む（渡す口は使わない）
[B.エージェントはメモをまとめる]: ({ summary }) => {
  if (!entrypoints.basics[B.エージェントはメモをまとめる].canBeInteractedBy(actor)) {
    return Promise.reject(entryRefusalOf(actor, B.エージェントはメモをまとめる))
  }
  return scenario.just(scenario.basics.バックエンドはまとめを記録する({ summary }))
},
```

### 悪い例

入口で、種別を確かめ直し、データを読んでいる。種別は、宣言が絞っている。データに依る確かめは、シーンの処理に書く（役割を 1 つにする。入口を通らずにシーンを始める道でも、権限とデータの確かめが飛ばない。形の確かめは、その道では飛ぶので、その道は、入口と同じ形の確かめの関数を呼ぶ。実装の規約の決まり 16）。

```ts
[EB.バックエンドはメモを記録する]: async ({ text }, actor) => {
  if (!isAuthenticatedUser(actor)) throw new InvalidEntryValues("actor")
  const count = await notes.countBy(actor.account.id)
  // …
}
```

### 見る検査

入口の表の抜けと余り、`unauthorized` の鍵の過不足は、型で止まる。入口の `actor` を、そのシーンを始められない種別として扱うと、型で止まる。入口の中身は、文だけ。

## 10. 落とし穴

### 理由

Robustive-ts の、シーンを作る口と `keys` は、名前を確かめる仕組み（Proxy）で、宣言に無い名前を引くと、例外（`UnknownScene`）を投げる。

- シナリオのファクトリ（`R.<ドメイン>.<ユースケース>.basics`）、シナリオの `scenario.basics`、`keys`（`R.notes.addNote.keys.basics`）を、`await`、`Promise.resolve`、`JSON.stringify`、試験の `toEqual` に渡さない。`then`、`toJSON` などを引いて、例外になる。比べるのは、そこから取り出した名前の文字（`keys.basics.ユーザはメモを書く`）。
- 名前が実行時に決まる所（要求の道から来た名前）は、引く前に、宣言にあるかを確かめる（バックエンドの口は、`R.usecaseFrom` で作る）。
- ドメインの名前に `keys`、`typeGuards`、`usecaseFrom` を使わない（`new Robustive(…)` が `ReservedDomainName` を投げる）。

### 悪い例

```ts
const basics = await R.notes.addNote.keys.basics
expect(R.notes.addNote.keys.basics).toEqual({ ユーザはメモを書く: "ユーザはメモを書く" })
```

### 見る検査

実行時の例外（`UnknownScene`、`ReservedDomainName`）。

## 11. 権限を確かめた証拠の型は、`Evidence<…>` で、名前つきの型に書く

### 理由

権限を確かめた証拠の値（「このメモを書ける」）を、型の印で、ふつうの値と分ける。印のある型は、ふつうの物の文字から作れないので、確かめずに、証拠を求める関数を呼べない。

- 道具の型 `Evidence<名前, 項目>` で書く（`import type { Evidence } from "@robustive/robustive-harness-ts"`。型だけ）。名前つきの型（`export type X = Evidence<…>`）にし、`src/domain` のファイルに置く。項目は、Java に直せる型。
- 印は、交わりで重なる（`NoteWriteAccess & Evidence<"NoteDelete">` は、`NoteWriteAccess` を求める所に渡せる。逆は、渡せない）。
- **作る所は、2 つの形。** アクターだけで確かめられる証拠（下の例）は、作る関数を型と同じファイルに置き、宣言で絞った型のアクターを受け、`null` を返さない（生の id を受けない）。絞り方は、決まり 9 の例の、記録のシーン（`entrypointsOf(…)`。絞れなければ reject）。DB の事実から作る証拠（持ち主である、など）は、作る口を `*.attester.ts` に置く（決まり 14）。`as` で証拠を作ってよいのは、この 2 か所だけ。
- バックエンドが Java なら、TypeScript に書く証拠は、Scenes が運ぶもの（バックエンドのシーンの値と、指示）だけ。`scaffold` が、証拠の型ごとに sealed な interface と、ファイルの名前のクラス（`noteEvidence.ts` → `NoteEvidence`）の骨組みを作る。シーンに出ない証拠は、Java に手で書く。バックエンドも TypeScript なら、全部 `Evidence<…>` で書く。
- 置けない所（バックエンドが Java のとき）: 入口の値、入口のあるシーンの値、フロントエンドのシーンと goals の値。

### よい例

<!-- example: note-evidence good src/domain/models/noteEvidence.ts -->
```ts
import type { Evidence } from "@robustive/robustive-harness-ts"
import type { AuthenticatedUser } from "../actors"

/** サインインした人が、自分のメモを書ける証拠 */
export type NoteWriteAccess = Evidence<"NoteWrite", { readonly accountId: string }>

/** 宣言で絞ったアクター（サインインした人）を受け、本人のアカウントで作る */
export const noteWriteAccessOf = (actor: AuthenticatedUser): NoteWriteAccess =>
  ({ accountId: actor.account.id }) as NoteWriteAccess
```

### 悪い例

自前の `unique symbol` で印を書く（バックエンドが Java なら、`scaffold` が止まる）。名前を付けずに `Evidence<…>` を書く、goals の値に置く（`フロントエンドはメモを表示する: withValues<{ access: NoteWriteAccess }>()`）も、同じく止まる。

```ts
declare const noteWriteMark: unique symbol
export type NoteWriteAccess = { readonly accountId: string } & { readonly [noteWriteMark]: true }
```

### 見る検査

バックエンドが Java の `scaffold` と `check`（Java に直せない型、名前の無い証拠の型、置けない所の誤り）。バックエンドが TypeScript なら、型の検査だけ。作る関数の引数と中身は、文だけ。

## 12. 図に出すエンティティの型に、`@entity` を付ける

### 理由

道具は、`@entity` の印が付いた型だけを、エンティティとして図に出し、その値を受けるコントロールと線でつなぐ。印の無い値（文字列、数、その場かぎりの入れ物）は、出さない。

- 型の宣言の JSDoc に `/** @entity <名前> */` と書く（その型を値に持つ、全部のシーンに効く）。
- その場かぎりの型は、`withValues` の型引数の項目の上に `/** @entity */` と書く。
- 型の宣言の印は、設定の `project`（`tsconfig.json`）で、ファイルをまたいで読む。

### よい例

型の宣言に付ける。この型を値に持つシーン（`バックエンドはメモを消す: withValues<{ note: StoredNote }>()`）のコントロールと、エンティティ「メモ」が、線でつながる。

<!-- example: entity-type good src/domain/models/storedNote.ts -->
```ts
/** @entity メモ */
export type StoredNote = { readonly id: string; readonly text: string }
```

### 見る検査

文だけ（印が無いと、図に、エンティティが出ないだけ）。

## 13. 画面の一覧（`Boundaries`）は、`src/domain` に、id と名前だけで持つ

### 理由

画面を始めるバウンダリと、goals の移る先を、同じ名前にそろえるため。名前の正は `Boundaries`（ドメイン）。道と、画面のファイルとの対応 `Views` は、画面のファイルを読み込むので、ドメインに置けず、画面の側（`src/presentation` など）が持つ（書き方は、実装の規約の決まり 8）。

- `Boundaries` は、画面ごとに、id と、人が読む名前（`name`。図のバウンダリの名前になる）だけを持つ。道は、持たない。`as const` を付ける（名前を、型から読むため）。
- 画面を足すときは、`Boundaries` に足し、`Views` に、同じ鍵で載せる。

### よい例

<!-- example: boundaries good src/domain/boundaries.ts -->
```ts
/** 画面の一覧。id と、人が読む名前だけを持つ（道は、持たない） */
export const Boundaries = {
  notes: { id: "notes", name: "メモの一覧" },
  signIn: { id: "signIn", name: "サインイン" }
} as const
```

### 悪い例

道や画面の部品を、`Boundaries` に持つ（ドメインが、画面のファイルを読み込む）。

```ts
export const Boundaries = {
  notes: { id: "notes", name: "メモの一覧", path: "/notes", component: NotesPage }
} as const
```

### 見る検査

文だけ。

## 14. DB の事実から作る証拠は、`*.attester.ts` で作り、リポジトリが返す

### 理由

「持ち主である」は、アクターだけでは確かめられない。確かめる所を 1 か所に絞り、確かめずに証拠を作る道を塞ぐ。

- **作る口は `*.attester.ts`。** 読んでよいのは、リポジトリの実装（`src/dependencies`）と試験だけ（lint の `no-restricted-imports` で止めるとよい）。behavior は、リポジトリが返した証拠だけを使う。
- **決まり（持ち主か、参加しているか）は、ドメインの Policy の 1 か所。** リポジトリの実装は、事実を読み、attester（Policy を通す）で証拠にして返す。
- **リポジトリの関数は、生の id でなく、証拠を受ける。** 生の id を受ける古い形を、並べて残さない。書く関数は、名義と対象の id を、証拠から取る（足す相手の id、作る物の新しい id は、生で受けてよい）。本人の名義で値を出す口（切符を出す、など）も、アカウントの id でなく、本人の証拠を受ける。
- `as` で証拠を作ってよいのは、2 か所だけ（決まり 11）。人の名義でない証拠（確かめた認証の材料、定期の仕事の名義など）は、確かめ終えた所だけが作る（置き場は、プロダクトが決める）。
- **無いものと、見られないものは、同じ答え**（どちらも `undefined`。在ることを漏らさない）。見えるが書けないものは、別の答え（口は 403。在ることを、もう知っている相手なので）。
- 名前: アクターの権利は `<対象><権利>Access`。Write は Read を含む（`NoteEditAccess & Evidence<"NoteDelete">` のように、交わりで重ねる）。「管理できる」より狭い権利は、権利ごとの証拠にする。アクターの権利でない、確かめた事実（期限が切れている、など）は `…Evidence`。
- **SQL の中の権限の条件は、残す**（証拠は、取った時点の事実で、古くなりうる。書く瞬間の守りは、文の条件）。同じ操作を、違う名義（本人と、定期の仕事など）が呼ぶなら、関数を分ける。
- 証拠の外に残すもの（だれでも見られる読み）は、関数の注釈に、理由を書く。根拠になる確かめの無い見回り（期限の来たものを拾う、古い行を消す）は、目的の分かる名前の関数に、生の値で書く（書く側の例）。

### よい例

<!-- example: note-evidence good src/domain/models/noteOwnership.ts -->
```ts
import type { Evidence } from "@robustive/robustive-harness-ts"

/** 持ち主の決まり（ここ 1 か所） */
export const NoteOwnershipPolicy = {
  isOwner: (accountId: string, ownerId: string): boolean => accountId === ownerId
} as const

/** 自分のメモを書き換えられる証拠（DB の事実から作る） */
export type NoteEditAccess = Evidence<
  "NoteEdit",
  { readonly accountId: string; readonly noteId: string }
>
```

<!-- example: note-evidence good src/domain/models/noteOwnership.attester.ts -->
```ts
import type { NoteWriteAccess } from "./noteEvidence"
import { type NoteEditAccess, NoteOwnershipPolicy } from "./noteOwnership"

/** 読んだ事実を、Policy に通して証拠にする。通らなければ null */
export function noteEditAccessFrom(
  account: NoteWriteAccess,
  noteId: string,
  ownerId: string
): NoteEditAccess | null {
  if (!NoteOwnershipPolicy.isOwner(account.accountId, ownerId)) return null
  return { accountId: account.accountId, noteId } as NoteEditAccess
}
```

<!-- example: note-evidence good src/domain/repositories/note.repository.ts -->
```ts
import type { NoteWriteAccess } from "../models/noteEvidence"
import type { NoteEditAccess } from "../models/noteOwnership"

export interface NoteRepository {
  /** 自分のメモの、書き換えられる証拠。無いメモと、ほかの人のメモは、どちらも undefined */
  findEditAccess(account: NoteWriteAccess, noteId: string): Promise<NoteEditAccess | undefined>
  /** 書き換える（名義と対象は、証拠から取る）。書けなければ false */
  rewrite(access: NoteEditAccess, text: string): Promise<boolean>
}
```

<!-- example: note-evidence good src/dependencies/memoryNoteRepository.ts -->
```ts
import { noteEditAccessFrom } from "../domain/models/noteOwnership.attester"
import type { NoteRepository } from "../domain/repositories/note.repository"

type Row = { readonly ownerId: string; readonly text: string }

/** メモリの中の実装（SQL なら、持ち主の条件を、文にも残す） */
export function memoryNoteRepository(rows: Map<string, Row>): NoteRepository {
  return {
    findEditAccess: async (account, noteId) => {
      const row = rows.get(noteId)
      if (row === undefined) return undefined
      return noteEditAccessFrom(account, noteId, row.ownerId) ?? undefined
    },
    rewrite: async (access, text) => {
      const row = rows.get(access.noteId)
      if (row === undefined || row.ownerId !== access.accountId) return false
      rows.set(access.noteId, { ...row, text })
      return true
    }
  }
}
```

### 悪い例

behavior が `as` で証拠を作る。リポジトリが生の id を受ける（どちらも、ほかの人のメモを書き換えられる）。

```ts
const access = { accountId: actor.account.id, noteId } as NoteEditAccess
rewriteById(noteId: string, text: string): Promise<boolean>
```

### 見る検査

証拠を求める関数に、生の物を渡すと、型で止まる。`as` で作る所、attester を読む所、SQL の条件、注釈は、文だけ。

## 15. 外から始められるシーンの値に、名義を載せない。入口のシーンの値は、外から来た値だけ

### 理由

外から始められるシーンの値は、要求の本文から作られる。名義を値に載せると、好きな名義を送れる。

- 名義（アカウントの id）は、本文から受けない。外から始められるシーン（宣言に並べたシーン）の値に、名義を載せない（載せても、名義として信じない）。処理が、アクターから取る（決まり 11）。goals の値で、アカウントを画面へ返すのは、よい。
- 入口（`endpoints`）のシーンの値は、外から来た値だけ。処理が読んだもの（証拠など）は、次のシーンの値で渡す。そのシーンは、入口にしない（宣言には、サーバーの中から、バックエンドの口を通らずに始めるシーンも並び、その値は、サーバーが作る。口を通して始めるシーンは、入口。決まり 9）。

### よい例

```ts
basics: {
  ユーザはメモを書き換える: withValues<{ noteId: string; text: string }>(),
  バックエンドは持ち主を確かめる: withValues<{ noteId: string; text: string }>(),
  バックエンドはメモを書き換える: withValues<{ access: NoteEditAccess; text: string }>()
},
```

### 悪い例

```ts
バックエンドはメモを記録する: withValues<{ text: string; accountId: string }>()
```

### 見る検査

文だけ（道具は、値の項目の名前を見ない）。バックエンドが Java なら、証拠を入口のシーンの値に置くと、`scaffold` が止める（決まり 11）。
