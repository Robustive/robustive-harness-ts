# だれが始められるか（`static authorizations`）の細かい所

最終更新: 2026-12-26（7 節: サインインする前とあと（signsInAs）を、設定のアクターの表に書く）

正は [SPEC](../SPEC.md) の 4.12 節と 4.12.1 節（細かい所は、案）。ここは、その読み方、言う文、場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/040](../decisions/040-authorizations-in-scenario.md)、[decisions/043](../decisions/043-actors-from-authorizations.md)。`check` の終わりの行の並びは [check.md](check.md)、アクターの位置の引き継ぎは [layout.md](layout.md) の 2.5 節、設定の `subjects.actors` の誤りは [config-file.md](config-file.md) の subjects の節。

作りの置き場: 言う文と、アクターの組み立ては `src/core/diagram.ts`、終わりの行は `src/command.ts`。

## 1. 見るクラス（SPEC の 4.12 節）

- 定義のファイルの中の、`static`（`readonly` は、あっても無くても）`scenes = <その Scenes の名前>` を持つクラス。
- `static` の get で書いた `authorizations` も、ある、と見る。`static` でないもの、メソッドは、無い、と見る。
- `export` していないクラスも見る。`extends Scenario` かどうかは、見ない。
- クラスの無い定義（Scenes の表だけのファイル）は、見ない。

## 2. 無いときの言い方

- どの命令でも、定義を読んだら、標準エラーに、無いクラスを 1 つずつ、全部言う: `[WARN]: <定義のファイル>: <クラスの名前>: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)`
- `check` は、`--strict` でなくても 1。終わりの行: `[ERROR]: some Scenario classes have no static authorizations (<数>; see the warnings above)`（`[HINT]:` の行は、足さない）。
- `scaffold` の終わりの符号は、変えない。

## 3. 中身の読み方

- 値が、物の書き方（`as const`、`satisfies …`、括弧は、剥がす）なら、種別の鍵（識別子か、文字）ごとに、`basics` と `alternatives` の並びの、シーンの名前を読む。名前は、文字のリテラルか、`<識別子>.<名前>`、`<識別子>["<名前>"]`。
- 読めない形: 広げる書き方（`...`）、計算した鍵、識別子で渡した値、関数の呼び出しなど。どれか 1 か所でも読めない形があれば、そのクラスの全部を、読めないとする（一部だけは、読まない）。get で書いたもの、値の無い宣言は、ある、と見るが、読めない。
  - 文: `[WARN]: <定義のファイル>: <クラスの名前>: cannot read static authorizations (write them directly as an object literal)`
  - 中身は、無いものとして扱う。`check` は、落とさない（終わりの数にも入れない）。
- その Scenes に無いシーンの名前は、型の検査が止めるので、道具は言わない（読み飛ばす）。

## 4. 図のアクター（SPEC の 4.12.1 節）

### 4.1 始められる人と、その順

- そのシーンを始められる人: `authorizations` の鍵のうち、そのシーンのコースの並びに、そのシーンの名前があるもの。
- 順は、`authorizations` に書いた順。その Scenes を指すクラスが 2 つ以上あれば、クラスの順に、初めて出た順で足す。

### 4.2 記号の名前と id

- 名前: 鍵ごとの名前（設定の `subjects.actors` の表。無ければ、鍵のまま）を、` / `（前後に空白 1 つ）でつなぐ。`nobody / 会員 / 司書`。
- id: `actor:<鍵>+<鍵>…`（鍵を `+` でつなぐ。名前でなく、鍵から。設定で名前を変えても、位置を引き継ぐため）。
- 同じ組は、図に 1 つ（今のアクターと同じに、共有する）。行ごとに分けた形の `#<n>` も、同じ仕組み（[layout.md](layout.md) の 3 節）。

### 4.3 使わないもの

- 入口（`entries`）のアクターの名前と、注記 `@actor` は、使わない。入口のバウンダリは、使う。
- `@actor` が書いてあれば、`[WARN]: <ファイル>: <定義>: <コース>/<シーン>: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)` と言う（`check` は、落とさない）。
- 主語の言葉と、始められる人が合わなくても、何も言わない（`エージェントは…` を `agent` と `pmo` が始める、`サービスは…` を `authenticatedUser` が始める、という定義が、ある）。

### 4.4 だれも始められないシーン

図でアクターを出すシーン（画面から操作するシーン、入口のあるシーン、アクターの主語のシーン）が、どの鍵の並びにも無いもの。入口を見るので、コード（`--source`）と入口（`entries`）を読んだあとに、シーンの順に言う（組と environment をまたいで、同じ行は 1 度だけ）。

| 場合 | 文 | 重さ |
| --- | --- | --- |
| 呼び出す所があるのに並びに無いシーン、入口のあるシーン、アクターの主語のシーン（`サービスは…`） | `[WARN]: <ファイル>: <定義>: <コース>/<シーン>: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)` | 定義の誤り。どの命令も言い、`check` は 1 |
| 画面から操作するシーンで、始める呼び出しが 1 つも読めず（図で、バウンダリが赤い「呼び出し箇所なし」になるもの。SPEC の 5.2 節）、入口にも無いもの | `[WARN]: <ファイル>: <定義>: <コース>/<シーン>: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)` | 警告。`check` は、落とさない（`--strict` でも） |

- `check` の終わりの行: `[ERROR]: the definitions have scenes nobody can start (<数>; see the warnings above)`（`static authorizations` の無い Scenario の行のあと。`[HINT]:` の行は、足さない）。警告のほうは、数に入れない。
- 誤りのとき、図では、アクターを、主語と入口の名前から作って出す。警告のとき、図は、赤い「呼び出し箇所なし」のまま（新しい赤は、足さない）。
- 呼び出す所が無いかの判定は、図の組み立てと同じもの（`isUncalledOperation`）。コード（`--source`）を読まない流し方では、図が「呼び出し箇所なし」を出さないので、誤りのまま。

### 4.5 今ある図の位置を、引き継ぐ（案）

- 作り直すとき、新しいアクターの id が今の図に無ければ、前の決め方（主語、`@actor`、入口の名前）で付くはずだった id の記号の位置を、引き継ぐ。同じ前の id を、2 つ以上の新しい記号が指すなら、初めの 1 つだけ（残りは、置き直す）。手順は [layout.md](layout.md) の 2.5 節。
- `check` は、アクターの記号と線の違い（`deviated`）として言う（プロダクトは、1 度 `update` を流す）。

## 5. 設定で、鍵に名前を付ける

設定の `subjects.actors` を、文字の並びのほかに、鍵 → 名前の表でも書ける。

```ts
subjects: {
  actors: { member: "会員", librarian: "司書", scheduler: "タイマー", agent: "エージェント", pmo: "PMO" }
}
```

- 図の名前: 鍵 `member` のアクターは、図に `会員` と出る。表に無い鍵は、鍵のまま（`nobody`）。
- 主語の言葉: 表の名前は、文字の並びで書いたときと同じに、アクターの主語の一覧に足される（`会員は…`、`エージェントは…` と書ける。[subjects.md](subjects.md)）。
- 文字の並び（`actors: ["エージェント", "PMO"]`）も、読む（鍵と結び付かない、主語の言葉）。
- 既定の主語（`ユーザ`、`サービス`）は、どの鍵とも結び付けない。名前に、既定の主語と同じ文字を書いてもよい（`authenticatedUser: "ユーザ"`）。
- 誤り（設定の誤り。2）: 鍵が識別子の形でない、名前が空、同じ名前を 2 つの鍵に書いた、ほかの種類の主語（`frontend` など）と重なる。文は [config-file.md](config-file.md) の subjects の節。

## 6. 中身を使う所

- behavior の雛形の、権限で断られたときの行き先の注釈（[scaffold-typescript.md](scaffold-typescript.md) の 1 節）。
- 図のアクター（4 節）。
- 振る舞いの試験の骨組みの、アクターの置き物（[behavior-spec.md](behavior-spec.md)）。
- バックエンドが Java の、中立の形の `authorizations`（[scaffold-java.md](scaffold-java.md)）。

## 7. サインインする前と、あと（`signsInAs`）

ユーザーの決定（2026-12-26。SPEC の 4.12 節）。前は、`init` が置く土台が、「サインインしていない人」を、種別の名前 `nobody` で、「サインインした人」を `authenticatedUser` で、決め打ちにしていた（フロントが 2 つで、種別の名前が違うと、断られたときに 403 になり、サインインのゴールに行かなかった）。

### 7.1 設定の書き方

`subjects.actors` の表の値を、名前（文字）のほかに、物でも書ける。

```ts
subjects: {
  actors: {
    nobody: { name: "だれでもない人", signsInAs: "authenticatedUser" },
    authenticatedUser: "サインインした人",
    signedOutUser: { name: "B のサインインしていない人", signsInAs: "signedInUser" },
    signedInUser: "B のサインインした人",
    service: "サービス",
    agent: "エージェント"
  }
}
```

- 物の欄: `name`（文字。要る。文字で書いたときの値と同じ意味）、`signsInAs`（任意。表の鍵 1 つか、鍵の並び）。ほかの欄は、誤り。
- **`signsInAs` を書いた種別が、サインインしていない人**。値は、その人がサインインすると、なる種別（2 つ以上なら、並びで）。
- 誤り（設定を読む所で、名指しで言って 1）: `signsInAs` の先が、表の鍵でない（`subjects.actors.<鍵>.signsInAs: "<先>" is not a key of subjects.actors`）。自分を指す。先の種別も `signsInAs` を持つ。空の並び。型の違い、知らない欄、空の `name` も誤り。
- **表のどの値にも `signsInAs` が無いとき**: 表の鍵に `nobody` と `authenticatedUser` の両方があれば、`nobody` が `authenticatedUser` になる、と読む（今までと同じ動き。今ある設定は、直さなくてよい）。どちらかが無ければ、サインインしていない人は、いない。
- `subjects.actors` が表でない（文字の並び、書かない）ときは、サインインしていない人は、いない。
- 名前を読む所（図の名前、主語の一覧、5 節）は、物なら `name` を使う。ほかは、今までどおり。
- `init` が置く設定は、`nobody: { name: "…", signsInAs: "authenticatedUser" }` の形で書く（`authenticatedUser` は、文字のまま）。

### 7.2 意味

- サインインしていない人が、種別で断られたら、**401**。断られたシーンに、行き先のゴールがあれば、そのゴールで終える（Java の Usecase API は、401 で、本文がゴール）。ほかの種別が断られたら、403。
- **行き先の表（behavior の `unauthorized`）の鍵**は、サインインしたあとの種別（`signsInAs` の先の全部）のどれかが始められるシーン。

### 7.3 配り方

- **Java**: 道具が毎回作り直す `ActorKind` に、`public boolean unauthenticated()` を足す（`signsInAs` を持つ種別なら `true`）。`init` が置く `ActorRefusal`（プロダクトのファイル）は、種別の名前でなく、これを読む。
- **TypeScript**: 生成のファイル `signIn.generated.ts` を、ユースケースの表（`requirements.generated.ts`）と同じフォルダに作る。作る・見るのは、登録の表と同じ（`scaffold` が毎回作り直す。`init` も置く。`check` は、ファイルがあるときだけ、古さを見て 1。[registration-tables.md](registration-tables.md)）。中身は、対の表だけ（鍵は、設定の表の順。先は、書いた順）:

  ```ts
  /** サインインしていない人の種別 → サインインしたあとの種別（設定の subjects.actors の signsInAs） */
  export const signIn = {
    nobody: ["authenticatedUser"],
    signedOutUser: ["signedInUser"]
  } as const
  ```

  サインインしていない人がいなければ、`export const signIn = {} as const`。
- **`init` が置く土台**（プロダクトのファイル。新しく置くものだけが、この形）は、この表を読む: アクターのファイルの `isUnauthenticated(actor)`（戻りは `boolean`。`isNobody` は残す）、`scenarioDelegate.ts` の `unauthorized`、`endpoints.ts` の `actorRefusalOf`、型 `UnauthorizedGoals`（鍵は、`signIn` の先の種別が始められるシーン）。
- **もう置かれた土台は、変わらない**（`nobody` と `authenticatedUser` の決め打ちのまま動く）。新しい形にするには、土台の 4 か所を、手で、表を読む形に直す（README に手順）。`scaffold` は、今あるプロダクトにも `signIn.generated.ts` を作り、`ActorKind` に `unauthenticated()` を足す（だれも読まなければ、動きは変わらない）。
- **Java の骨組みの注釈と、規約**（2026-12-26）: `scaffold` が Java の骨組みに書く、行き先の注釈（前は `if (actor.kind() == ActorKind.nobody)`）は、`if (actor.kind() instanceof ActorKind kind && kind.unauthenticated())` の形で、いつも出す（骨組みの受けるアクターの `kind()` の型は、道具から分からない。この形は、どちらの型でもコンパイルできる）。サインインしていない人の種別が 0 のとき（設定の表に `signsInAs` も、既定の対も無い）は、[scaffold-java.md](scaffold-java.md) の「`nobody` が無いとき」の決まりを、そのまま当てる（候補を返すだけの形に、決まり 11 の 1 行を添える）。scaffold-java.md と SPEC 8.7 節の例の `ActorKind.nobody` は、この形に読み替える。注釈を出すかの判定（SPEC 8.7 節の「`nobody` が始められない入口」）は、「サインインしていない人の種別のどれかが、始められない入口」に読み替える。`rules/java.md` の決まり 11 と例も、同じ形にする。もうある骨組みは、書き換えない。
