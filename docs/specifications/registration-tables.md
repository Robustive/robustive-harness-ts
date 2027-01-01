# 登録の表を、道具が作る

最終更新: 2026-12-26（1 節: サインインの対の表 signIn.generated.ts）

正は [`docs/SPEC.md`](../SPEC.md) の 8.8 節。ここは、作るファイルの形、言う文、止まる条件。根拠は [decisions/036](../decisions/036-registration-tables.md)。

登録の表とは、雛形を、プロダクトが使えるようにするための一覧。ユースケースの表（`requirements`）、choreography の表（フロント、バックエンド）、Java の振る舞いの表（`R.Delegates` の組み立て）。権限の表（`USECASE_AUTHORIZATION`）には、もう行を足さない（5 節）。`scaffold` が作り、`check` が古さを見る。

## 1. 作るもの

| 表 | ファイル | 扱い | いつ |
| --- | --- | --- | --- |
| ユースケースの表 | `<usecases>/requirements.generated.ts` | 毎回、作り直す | いつも |
| サインインの対の表 | `<usecases>/signIn.generated.ts`（[authorizations.md](authorizations.md) の 7 節。標準出力では、ユースケースの表のすぐあと） | 毎回、作り直す | いつも |
| フロントの choreography の表 | `<code.frontendChoreographies の親>/choreographies.generated.ts` | 毎回、作り直す | いつも |
| バックエンドの choreography の表 | `<code.backendChoreographies の親>/choreographies.generated.ts` | 毎回、作り直す | `code.backend` が `"typescript"` |
| Java の振る舞いの表 | `<code.java.implementationGenerated>/<basePackage>/implementation/behaviors/BehaviorDelegates.java` | 毎回、作り直す（道具が持つ層） | `code.backend` が `"java"` |

- 置き場と名前は、決まり（ユーザーの決定）。設定の欄は、足さない。
- 載せるのは、ドメインのあるユースケースの全部（設定の `usecases` のフォルダの、直下のフォルダの中の定義）。`scaffold` に Scenes のファイルを渡しても、表は、全部のユースケースで作り直す。
- 並びは、ドメインも、ユースケースも、名前の順（ユーザーの決定。符号の順。D-5）。
- 設定の `usecases` がフォルダでなければ、表は作らない（ドメインが無いので）。
- **定義が 1 つも無いとき**（ユーザーの決定。2026-12-17）: `scaffold` は、設定の誤りにせず、空の表（`export const requirements = {}`、引数なしの作り手の表）を作って、0 で終わる（見本のユースケースを全部消した直後のプロダクトが、コンパイルできるように）。標準出力の頭に `[INFO]: no use case definitions yet (<usecases の道>)` を 1 行言い（2026-12-24。`visualize`、`update`、`check` と同じ文）、TypeScript の節は、見出しと、数の行（全部 0）だけ。バックエンドが Java なら、Java の側も、ユースケースが 0 のまま流す。**指示の型は、0 件のときだけ、指示の型のファイル（`code.definitions.directive`）が書き出す型から読む**（ユーザーの決定。2026-12-17。ふだんは、ユースケースの `Scenario<シーンの型, 指示の型>` から読むので、0 件だと手がかりが無い）。書き出す型が 1 つなら、それを指示の型として、`R.java`（ユースケースなし）、指示の型、`BehaviorDelegates.java`（空）を作る。1 つでなければ（無い、2 つ以上）、今までどおり、作らない（`[INFO]: 指示の型が決まらないので、R を作らない（<道> が書き出す型が、1 つでない）` と言う）。`visualize` と `update` も、止めずに同じ 1 行を言い、図を作らずに 0（ユーザーの決定。2026-12-24。前は、誤り（2））。`check` は、止めずに言い、空の表と比べる（[check.md](check.md) の 4 節。2026-12-24）。
- **2 つの choreography の表が、同じファイルになる設定**（`code.frontendChoreographies` と `code.backendChoreographies` の親が同じ。バックエンドが TypeScript のとき）は、設定の誤り（ユーザーの決定。2026-12-17）: `[ERROR]: the frontend and backend choreography tables would be the same file (<道>); put code.frontendChoreographies and code.backendChoreographies under different parent folders` と言って、何も書かずに 2。`scaffold` と `check`。
- 定義の読み手は、`*.generated.ts` を、定義として読まない。
- **`init` も、表を置く**（SPEC 8.10 節。[init.md](init.md) の 6 節）: 無いときだけ。文は、`scaffold` と同じ所（`src/core/registry.ts`）で作る（文を 2 か所に持たない）。見本のユースケースを置かないなら、0 個のときの表（上の箇条）。置くなら、見本（`notes.addNote`）を載せた表（`init` のあとに `scaffold` を流すと、全部 `[exists]`。1 バイトも同じ）。もうある表は、`init` は書き換えない（作り直すのは、`scaffold`）。

## 2. ユースケースの表

```ts
// robustive scaffold が作る。手で直さない（作り直すと、消える）
import { SearchBooksScenario } from "./catalog/searchBooks"
import { BorrowBookScenario } from "./lending/borrowBook"
import { ReturnBookScenario } from "./lending/returnBook"

/** ドメインごとのユースケースの一覧（項目の値は、Scenario を継ぐクラス） */
export const requirements = {
  catalog: {
    searchBooks: SearchBooksScenario
  },
  lending: {
    borrowBook: BorrowBookScenario,
    returnBook: ReturnBookScenario
  }
}
```

- クラスの名前は、定義のファイルが書き出す、`Scenario` を継ぐクラスの名前（1 つ）。無いか、2 つ以上なら、`[ERROR]: <道>: not exactly one class extends Scenario` と言って、そのユースケースを載せず、終わりの符号を 1 にする。
- import は、ユースケース 1 つに 1 行（長くても、折らない）。並びは、表と同じ。
- プロダクトは、これを読み込む: `import { requirements } from "./requirements.generated"`。`new Robustive(requirements)` と、型の書き出しは、プロダクトのファイル（`index.ts`）に残る。
- バックエンドが Java のとき、中立の形の読み手が読む、ユースケースの一覧のファイル（`code.definitions.requirements`）の既定を、このファイルにする（前は `src/domain/usecases/index.ts`）。`scaffold` は、表を書いてから、読む。欄を書けば、そのファイルを読む（今までどおり）。Java の `R`、`UsecaseCatalog` の並びも、名前の順になる。

## 3. choreography の表

フロント（`createFrontendChoreographies`）:

```ts
// robustive scaffold が作る。手で直さない（作り直すと、消える）
import { createFrontendSearchBooksChoreography } from "./choreographies/catalog/searchBooks.choreography"
import { createFrontendBorrowBookChoreography } from "./choreographies/lending/borrowBook.choreography"
import { createFrontendRemindOverdueLoansChoreography } from "./choreographies/lending/remindOverdueLoans.choreography"

/** choreography の作り手に渡す値（作り手の引数の型） */
export type FrontendChoreographyContext = Parameters<typeof createFrontendSearchBooksChoreography>[0]

/** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */
export function createFrontendChoreographies(context: FrontendChoreographyContext) {
  return {
    catalog: {
      searchBooks: createFrontendSearchBooksChoreography(context)
    },
    lending: {
      borrowBook: createFrontendBorrowBookChoreography(context),
      remindOverdueLoans: createFrontendRemindOverdueLoansChoreography()
    }
  }
}
```

バックエンド（`createBackendChoreographies`。`code.backend` が `"typescript"` のときだけ）:

```ts
// robustive scaffold が作る。手で直さない（作り直すと、消える）
import { createBackendBorrowBookChoreography } from "./choreographies/lending/borrowBook.choreography"
import { createBackendReceiveMessageChoreography } from "./choreographies/messaging/receiveMessage.choreography"

/** ユースケースごとの、choreography の作り手に渡す依存（作り手の引数の型） */
export type BackendChoreographyDependencies = {
  lending: {
    borrowBook: Parameters<typeof createBackendBorrowBookChoreography>[0]
  }
}

/** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */
export function createBackendChoreographies(deps: BackendChoreographyDependencies) {
  return {
    lending: {
      borrowBook: createBackendBorrowBookChoreography(deps.lending.borrowBook)
    },
    messaging: {
      receiveMessage: createBackendReceiveMessageChoreography()
    }
  }
}
```

- 載せるのは、choreography のファイルが（`scaffold` が雛形を作ったあとに）あるユースケース。無いものは、載せない（プロダクトの表の型で、抜けが分かる）。
- 作り手の関数の名前は、雛形と同じ決まり（`createFrontend<Usecase>Choreography`、`createBackend<Usecase>Choreography`）。import の道は、表のファイルから choreography のフォルダへの `./<フォルダの名前>/<ドメイン>/<ユースケース>.choreography`（親へ上がらない）。
- **引数の数を、道具が読んで、書き分ける**（ユーザーの決定）: 雛形の作り手は、いつも引数を 1 つ受ける（依存があるかは、雛形を作るときには分からない）。人が、あとから引数を消したら、表は古くなる（コンパイルの誤りと、`check` で分かる）。`scaffold` を流し直すと、今のコードに合わせて作り直す。読むのは、Scenes の定義でなく、今ある choreography のファイル。choreography のファイルの、その名前の、書き出した関数（`export function` か、`export const` に入れた矢印の関数・関数の式）の、引数の数を読む。0 なら、引数なしで呼ぶ。1 なら、フロントは `context`、バックエンドは `deps.<ドメイン>.<ユースケース>` を渡す。関数が見つからないか、引数が 2 つ以上なら、`[ERROR]: <道>: cannot read <関数の名前> (it must be an exported function taking 0 or 1 arguments)` と言って、そのユースケースを載せず、終わりの符号を 1 にする。
- フロントの `FrontendChoreographyContext` は、引数を取る作り手のうち、並びの初めのものの、引数の型。引数を取る作り手が 1 つも無ければ、型を出さず、`createFrontendChoreographies()` は引数なし。
- バックエンドの `BackendChoreographyDependencies` に載るのは、引数を取る作り手だけ。1 つも無いドメインは、型に出さない。全部に無ければ、型を出さず、`createBackendChoreographies()` は引数なし。
- **依存の中身は、表に持たない**（ユーザーの確かめ。2026-12-17）。表が持つのは、作り手の引数の型への参照（`Parameters<typeof …>[0]`）だけ。依存の値は、人が書く組み立ての所（`dependencies.ts` など）が渡す。実装で依存が増えたり減ったりしても、表は変わらない（変わるのは、ユースケースの増減と、引数が 0 と 1 の間で変わったときだけ）。だから、無ければ作る、でなく、毎回作り直す。
- 返り値の型は、書かない。プロダクトが、自分の表の型で受ける（`const map: FrontendChoreographiesMap = createFrontendChoreographies(context)`）。プロダクトの型を、道具は読み込まない。
- 表は、ふつうの物の書き方（プロトタイプを持たない作りや、`Map` にしない）。

## 4. 生成のファイルの形

- 決まった 1 つの形で出す（字下げは空白 2 つ、ダブルクォート、セミコロン無し、末尾カンマ無し。行は、長くても折らない）。同じ定義からは、1 バイトも違わない（D-5）。
- プロダクトは、`*.generated.ts` を、整形の検査から外す（道具は、プロダクトの整形の決まりを真似ない）。
- 1 行めは、`// robustive scaffold が作る。手で直さない（作り直すと、消える）`。
- **言葉**（ユーザーの決定。2026-12-24。SPEC 8.10 節）: 1 行めと、表の注釈（`/** … */`）は、設定の `language` の言葉で出す。既定（`ja`）は、上の例のまま。`en` なら、1 行めは `// Generated by robustive scaffold. Do not edit by hand (it is overwritten when generated again)`、注釈は `/** The use cases by domain (each value is the class that extends Scenario) */`、`/** What the choreography creators receive (the type of the creators' argument) */`、`/** The dependencies passed to each use case's choreography creator (the type of the creator's argument) */`、`/** The use case choreographies by domain (made anew on every call) */`。コードの行は、言葉で変わらない。`init` が置く表も、同じ言葉（[init.md](init.md) の 6 節）。
- 言葉を途中で変えると（日本語の表があるまま、`en` にした）、`check` は、表が古いと言う（作り直したものと 1 バイトずつ比べるので。正しい動き）。`scaffold` を流せば、作り直る。生成物かどうかは、置き場と名前で決まり、1 行めの文では見分けない（どちらの言葉の 1 行めでも、同じ扱い）。

## 5. 権限の表（やめた）

`scaffold` は、プロダクトの権限の表（`USECASE_AUTHORIZATION`）に、もう、行を足さない（ユーザーの決定。2026-12-18。SPEC 8.8 節、4.12 節。[decisions/040](../decisions/040-authorizations-in-scenario.md)）。Robustive-ts 1.5.0 で、だれが始められるかの正が、Scenario のクラスの `static authorizations` に移ったため。

- 道具は、このファイルを、書き換えない。`# Registry` の節に、権限の表の行は、出さない（足した行の `[config required]`、定義に無い行の `[INFO]`、ファイルが無いときの `[config required]` も、やめる）。
- `check` は、権限の表の行の足りなさを、見ない。
- バックエンドが Java のときも、この表は読まない（2026-12-21 から。中立の形の読み手は、Scenario のクラスの `static authorizations` を読む。[scaffold-java.md](scaffold-java.md) の 2 節）。設定に `code.definitions.authorization` が書いてあれば、読まなくなったことを 1 行で知らせる（`[WARN]: code.definitions.authorization in the config (the authorization table file) is no longer read (who can start a scene is read from static authorizations on the Scenario class; remove the field)`）。
- 代わりに、`static authorizations` の無い Scenario を、定義の誤りとして言う（SPEC 4.12 節）。

## 6. Java の振る舞いの表

`code.backend` が `"java"` のとき、道具が持つ層に作る（毎回、上書き）。前の決定（decisions/033 の 2: 登録の生成物は、作らない）を、改めた。返すのは、実行の仕組みの `DelegateMap`（前は `R.Delegates`。robustive-java の組み直しの形に合わせた。2026-12-21）。

```java
package example.library.implementation.behaviors;

/** ユースケースごとの依存から、振る舞いの表（実行の仕組みの DelegateMap）を組み立てる。robustive scaffold が作る（手で直さない） */
public final class BehaviorDelegates {
  private BehaviorDelegates() {}

  /** ユースケースごとの、振る舞いに渡す依存（ドメインごとに入れ子） */
  public record Deps(Lending lending) {
    public record Lending(BorrowBookBehavior.Deps borrowBook, ReturnBookBehavior.Deps returnBook) {}
  }

  public static DelegateMap of(Deps deps) {
    return DelegateMap.builder()
        .put(
            R.Lending.BorrowBook.FACTORY,
            () ->
                new BorrowBookDelegate(
                    actor -> new BorrowBookBehavior(deps.lending().borrowBook(), actor)))
        .put(…)
        .build();
  }
}
```

- 載せるのは、`R.FACTORIES` に載るユースケース（言語をまたぐユースケース）。並びも同じ（定義の順）。ユースケースが 1 つも無ければ、`DelegateMap.builder().build()`。
- `Supplier`（`put` の 2 つめ）は、呼ばれるたびに、新しい `<Usecase>Delegate` を作る（`<Usecase>Delegate` が、アクターが同じあいだ、手書きのクラスを 1 つ使い回す。[scaffold-java.md](scaffold-java.md) の 6.4）。
- 中立の形だけから作る（Java のソースを、読まない）。
- **決まり**: 手で書く振る舞い `<Usecase>Behavior` は、入れ子の型 `Deps` と、`(Deps deps, <アクター> actor)` を受ける public のコンストラクタを持つ（骨組みの形のまま）。依存が無ければ、`Deps` は空の record。規約の文（`rules/java.md`）に書く。
- record の null の確かめ、import、整形は、`R` と同じ生成物の書き方に揃える。
- プロダクトの組み立ての所は、`DelegateMap delegateMap = BehaviorDelegates.of(new BehaviorDelegates.Deps(…)); delegateMap.requireAll(R.FACTORIES);` と書く。`DelegateMap.builder()` を手で組み立てても、よい（試験や、一部だけ入れるとき。表を使うかは、プロダクトが選ぶ）。

## 7. 標準出力

TypeScript の節（`# frontend: TypeScript` か `# TypeScript`）のあとに、見出し `# Registry` の節を置く。

```
# Registry

[rewrite]: src/domain/usecases/requirements.generated.ts
[exists]: src/implementation/frontend-shared/choreographies.generated.ts
[gen]: src/implementation/backend/choreographies.generated.ts
```

- ファイルの並びは、1 節の表の順。ラベルは、無かったファイルを作れば `[gen]`、中身が変われば `[rewrite]`、変わらなければ `[exists]`。
- 権限の表の行は、出さない（5 節）。
- Java の振る舞いの表は、`# backend: Java` の `(shared)` に、ほかの生成物と同じに出す。
- 数の行（`[gen] N、…`）には、数えない。
- **前の「登録が要る」の行（`[config required]: ユースケースの表、権限の表、<関数の名前…>`）は、やめる**（道具が登録するので）。
- 誤りは、標準エラー。

## 8. `check`

- **生成の表**（`requirements.generated.ts`、2 つの `choreographies.generated.ts`）は、**ファイルがあれば**、今の定義とコードから作り直したものと比べる（規約の写しと、同じ考え。`scaffold` を使わないプロダクトを、落とさない）。違えば、`[ERROR]: <道>: the registry table is out of date (robustive scaffold regenerates it)` で 1。
- **権限の表**は、見ない（5 節）。
- **Java の振る舞いの表**は、道具が持つ層として、今までの比べ（scaffold-java.md の 5 節）に入る。バックエンドが Java で、`code.definitions.requirements` を書かず、`requirements.generated.ts` が無ければ、`[ERROR]: <道>: no use case table (robustive scaffold creates it)` で 1。
- 書き換えない。

## 9. プロダクトの側の直し（1 度だけ）

1. `src/domain/usecases/index.ts` の `requirements` の定義を消し、`import { requirements } from "./requirements.generated"` に替える。
2. フロントの表（`service.ts` の `createChoreographies`）を、`createFrontendChoreographies(context)` を呼ぶ形に替える。
3. バックエンドの表（TypeScript なら `domainChoreographiesMap.ts`、Java なら `DelegateMap` の組み立て）を、`createBackendChoreographies(deps)`／`BehaviorDelegates.of(deps)` を呼ぶ形に替える。
4. `*.generated.ts` を、整形の検査（`.prettierignore`）から外す。
