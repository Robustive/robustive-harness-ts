# だれが始められるか（`static authorizations`）の細かい所

最終更新: 2026-12-23（初版。SPEC から、細かい所を受け取った）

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
