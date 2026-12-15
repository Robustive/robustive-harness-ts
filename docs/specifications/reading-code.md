# コードの読み方の細かい所（behavior、画面、入口）

正は [SPEC](../SPEC.md) の 4.3 節（behavior）、4.4 節（画面）、4.4.1 節（画面の外の入口）。ここは、その場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/](../decisions/README.md) の 017、019、021。

コードは、読むだけで、実行しない（D-7）。書き手が守る書き方の決まりは、[`rules/typescript.md`](../../rules/typescript.md)。

## 1. behavior の、たどり方（SPEC の 4.3 節）

- 関数でない名前（ただの値）と、`a.f` の `f` は、たどらない。
- 同じ関数は、1 つの処理の中で 2 度たどらない（輪でも止まる）。
- goals の処理の移る先（`navigateTo`。SPEC の 4.6 節）も、同じたどり方で読む。
- 条件式の片方の枝に、関数の名前そのものが出る形（`flag ? f : () => …`）も、たどる。

## 2. 操作を受けるバウンダリの名前（SPEC の 4.4 節）

バウンダリの名前は、`Boundaries` の名前にそろえる（SPEC の 4.6 節の goals の行き先と、同じ名前になる）。`--project` があるとき、次の順でたどる。

1. **画面の一覧を読む**: `Boundaries` の項目と、画面のファイルの対応（Inspector の `Views = defineViews(Boundaries, { SignIn: { path, component: SignIn }, … })`。`component` に書いた名前の import をたどって、画面のファイルを得る。`component: () => import("…")` の形も読む）。対応を持つ値の名前は、既定で `Views`。`--views <名前>` で変えられる。古い形（`{ name: Boundaries.SignIn.id, component: SignIn }` や、`[PageId.SignIn]: { … }`）も、`Boundaries` の鍵が分かれば読む。
2. **始める呼び出しのあるファイルが、画面のファイルなら**、その画面の `Boundaries` の名前（`サインイン`）。
3. **部品のファイルなら**（`components/…/Xxx.vue` など）、そのファイルを読み込んでいるファイルを、import を逆にたどって、画面のファイルまで上る（`.vue` の `<script>` の import と、`.ts`、`.tsx` の import。`--source` の中だけ。tsconfig の `paths` の別名も読む）。たどり着いた画面の名前を使う。2 つ以上の画面にたどり着けば、バウンダリを、それぞれ出す。全部の画面が使う枠（`Boundaries` の項目のうち、ほかの画面を子に持つもの。Inspector の `Main`）にしかたどり着かなければ、その枠の名前。
4. **どの画面にもたどり着かない**（一覧が無い、`--project` が無い、どこからも読み込まれていない）ときは、ファイルの名前（拡張子を除く。`SignIn`）。

注記 `@boundary` があれば、上のどれよりも、そちらを使う。

同じ操作を 2 つ以上の画面が始めて、1 つのバウンダリにまとめるとき（SPEC の 5.1 節）の名前の順は、`Boundaries` の鍵の並びで、たどれずファイルの名前になった画面は、後ろに名前の順で並べる。

## 3. 画面のコードの、読む書き方（SPEC の 4.4 節）

Inspector の全部のユースケースで試して、拾い漏れていた形も読む。

- `const S = R.organization.subscribe` のような、同じファイルの中の別名は、たどる。
- `const G = { personal: R.x.y, … }` のような、オブジェクトの値の別名も、たどる（プロパティの値が `R.<domain>.<usecase>` か、ユースケースの別名。`G.personal.basics.X(…)` は、そのユースケース）。
- `trigger(f(…))` の `f` が同じファイルの関数なら、`f` が返す、シーンを作る呼び出し（`return` の全部。`switch` の枝、条件式、同じファイルの関数を返すもの。入れ子の関数の `return` は除く）を、全部、そのファイルが始める操作とする。
- 囲む関数の引数を、そのまま渡すだけの呼び出し（中継。`(usecase) => helpers.trigger(usecase)`）は、読まずに飛ばす（警告しない）。中継を通した呼び出し（`trigger(R.….basics.X(…))`）は、その呼び出しの所で読む。
- シーンを作る形なのに、ユースケースが分からないものは、**黙って捨てずに、警告する**。ただし `X.<名前>` の `X` が領域の別名か、このファイルの外の名前なら、ほかのユースケースとして、黙って飛ばす。

## 4. 画面の外の入口のデータ（SPEC の 4.4.1 節）

入口のコードは、入るシーンを、データで持つ。

- `{ usecase: "<名前>", course: "<コース>", scene: "<シーンの鍵>" }` の形のオブジェクト。`domain` は、あっても無くてもよい。
- `scene` は、文字か、`R.<domain>.<usecase>.keys.<コース>.<鍵>`（別名を通したものを含む）。
- 同じファイルの関数が、引数から組み立てる形 — `const BRIEF = (scene, course) => ({ usecase: "brief", course, scene })` と、その呼び出し `BRIEF("…", "basics")` — も読む。呼び出しごとに、1 つの入口。

```ts
// 定数
const FIX_STOCK = { domain: "shop", usecase: "restock", course: "alternatives", scene: "エージェントは在庫の数を直す" }
// 同じファイルの関数が、引数から組み立てる形。呼び出しごとに、1 つの入口
const RESTOCK = (scene: string, course: Course) => ({ domain: "shop", usecase: "restock", course, scene })
RESTOCK("システムは在庫の一覧を読む", "alternatives")
// scene は、鍵の表から取ってもよい（`R.shop.restock.keys.basics.X` と、その別名）
const { basics: B } = R.shop.restock.keys
const RESTOCK_JOB = { usecase: "restock", course: "basics", scene: B.サービスは入荷の予定を確かめる }
```

### 4.1 場合分け

- 入るシーンが、主語つきのシーン（`ユーザは…`、`サービスは…`、`エージェントは…`）なら、その名前を、アクターからバウンダリへの線の文字にする（画面からの操作と同じ形）。そのシーンは、コントロールにしない。
- システムのシーンに直に入るなら、バウンダリからそのシーンへ線を引く（アクターからバウンダリへの線に、文字は無い）。
- 入口のデータに無い `サービスは…` は、コントロール（SPEC の 4.1 節）。入口のデータにあれば、アクターからの線の文字。
- 入口は、渡したファイルとフォルダの中だけを読む（import の先は、たどらない。データのあるフォルダを渡す）。
- `--entry` のデータが、定義にあるユースケースの、無いシーン（か、違うコース）を指していれば、警告する。今回渡していないユースケースのデータは、黙って飛ばす。
- データの `scene` が、文字でも、鍵の表の値でもなければ、警告する（「入口（…）の、シーンが読めない」）。

### 4.2 例外の入口

- 入口のファイルの中の、シーンを作る式（`R.<domain>.<usecase>.<コース>.<シーン>(…)`。ユースケースが、式から、はっきり分かるもの。別名を通したものを含む）も、入口のデータと同じに読む（そのシーンに入る入口）。
- そこで作る式は、読めなかった式（SPEC の 4.8 節）に数えない。渡していないファイルでは、今までどおり、言う。
- 入口は、設定のファイルの `entries`（SPEC の 8.2 節）か、`--entry` で渡す。

## 5. 見本

- 画面の外の入口: `examples/app/diagrams/` の `restock.*.robustive.svg`（コードは [examples/app/src/agent/tools.ts](../../examples/app/src/agent/tools.ts) と [examples/app/src/jobs/restockJob.ts](../../examples/app/src/jobs/restockJob.ts)）。
