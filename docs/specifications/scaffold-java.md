# `scaffold`（バックエンドが Java の雛形）の細かい所

最終更新: 2026-12-26（actors.kinds に signsInAs。ActorKind に unauthenticated()）

正は [`docs/SPEC.md`](../SPEC.md) の 8.7 節（と 1.2 節、8.4 節）。ここは、流れ、読むもの、中立の形の書式、止まる条件、Java に作るもの、言う文。根拠は [decisions/031](../decisions/031-scaffold-java.md) と [decisions/033](../decisions/033-java-runtime-shape.md)。見本は [examples/app-java](../../examples/app-java/)（設定、中立の形、作った Java をコミットしてある。試験が、作り直した結果と 1 バイトずつ比べる）。

## 1. 流れ

設定の `code.backend` が `"java"` のとき、`robustive scaffold` は、次の順に流す。

1. **TypeScript の側**: behavior、フロントの choreography、フロントの試験だけを、[scaffold-typescript.md](scaffold-typescript.md) のとおりに作る（もうあるファイルは書き換えない）。バックエンドの choreography と、バックエンドの試験（TypeScript）は、作らない。
2. **定義を読む** → **中立の形**（既定は `contract/scenes.json`）を書く（中身が同じなら、書かない）。
3. **中立の形を、ファイルから読み直して**、Java を作る。Java を作る所は、中立の形だけを見る（定義を読む所の値を、直に受け取らない。ほかの言語の書き手を、あとで足せるように）。
4. **道具が持つ層を上書き**し、生成のフォルダの要らないファイルを消す（生成のフォルダの外は、消さない）。
5. **手で書く層（骨組み）は、無いものだけ作る**。

```
TypeScript の定義 ──(読む)──▶ contract/scenes.json ──(読み直して、書く)──▶ Java の道具が持つ層（毎回）と、骨組み（無いときだけ）
```

- Scenes のファイルを名指ししても、Java の側は、全部のユースケースで作る（中立の形は 1 つなので）。TypeScript の側は、名指ししたユースケースだけ。名指ししたときは、その旨を 1 行で言う。
- `check` は、同じ読み方で作り直したものと、置いてあるものを比べる（5 節）。ファイルは書き換えない。

作りの置き場: 読む所は `src/read/contract/read.ts`（TypeScript のコンパイラ API）、中立の形の型・検証・書き出しは `src/core/contract/format.ts`、Java の文は `src/core/contract/javaWrite.ts`（と `javaText.ts`、`names.ts`）、Java の印を数える所は `src/core/contract/javaMarks.ts`、手書きの Java の宣言を読む字句の道具は `src/core/contract/javaTokens.ts`、ファイルの読み書きは `src/read/contract/files.ts` と `src/command.ts`。道具が出す型 `Evidence<…>` は `src/evidence.ts`（`src/index.ts` から書き出す）。`src/core/contract/` は、`node:` と `typescript` を読み込まない。

## 2. 読むもの

置き場は、設定の `code.definitions`（既定は、prototype-boilerplate の道）と `code.behaviors`。型は、設定の `project`（`tsconfig.json`。`code.backend` が `"java"` なら必須）で辿る。

| もの | 在りか（設定の欄と、既定） | 読み方 |
| --- | --- | --- |
| ドメインと、ユースケースの一覧 | `definitions.requirements`（`src/domain/usecases/index.ts`）の `requirements` | 項目の値は、`Scenario<シーンの型, 指示の型>` を継ぐクラスの名前（`postMessage: PostMessageScenario`。Robustive-ts 1.3.0 の形）。そのクラスの `extends Scenario<シーンの型, 指示の型>` の、型の引数から読む。クラスは、`static readonly scenes = <定義の値>` を持つ（無いか、シーンの型と違う定義を指していれば、止まる）。前の形（項目の値に `Scenario<シーンの型, 指示の型>` を直に書く。1.2.0 まで）は、読まない（止めて、直し方を言う） |
| コース、シーンの名前、引数の型 | 各ユースケースの `…Scenes` | 型の検査器と、構文（別名の名前は、構文から取る） |
| 入口（バックエンドへ渡る値の型） | `behaviors`（`src/implementation/shared/behaviors`）`/<ドメイン>/<ユースケース>.behavior.ts` の `<Usecase>Endpoints` | 名前の決まりと、`create…Behavior` の返り値の型（`WithEndpoints<B, Z, E>` の E）の、2 つで辿る。食い違えば、止まる。`projects` を書いた形では、定義の隣（[projects.md](projects.md) の 7 節） |
| 指示 | `requirements` の `Scenario` の 2 つめの型の引数（判別つきの共用体）。`definitions.directive`（`src/domain/usecases/directive.ts`）は、読むファイルに足す | 判別つきの共用体（`case`） |
| アクターの種別と、だれが始められるか | 全部の Scenario のクラス（`requirements` から辿る）の `static authorizations`（SPEC 4.12 節） | 物の書き方で、じかに書いた形だけ（4.12 節の読める形）。種別は、鍵を、定義の順に、初めて出た順で集める。無いか、読めない Scenario が 1 つでもあれば、名指しで全部言って、止まる。権限の表のファイル（`definitions.authorization`）は、読まない（設定に書いてあれば、読まなくなったと 1 行で知らせる） |
| 名前つきの型 | どこでも（シーンの引数から辿れるもの） | 言語をまたぐ所と、指示から辿れるものだけ |
| 証拠の型（SPEC 8.7.1 節） | 名前つきの型のうち、道具の `Evidence<…>` の印を持つもの | 2.2 節 |
| 手書きの証拠の子（SPEC 8.7.1 節） | `code.java.domainMain`（`java/domain/src/main/java`）の下の `<base>/domain/models` の、じかの `.java`（下のフォルダは読まない） | Java の文を字句に分けて読む（6.7）。中立の形には載せない（Java を書く所が、読む所から受け取る） |

- 定義のファイル（3 つ）が無い、`tsconfig.json` が読めないときは、1（何も書かない）。
- 試作の、アクターの呼び名の表（`ACTOR_SCENE_NAMES`）は、読まない。注記 `@frontend` も、読まない。

### 2.1 シーンが動く側（SPEC 8.7 節）

basics と alternatives のシーンの動く側を、**名前の主語**で決める。主語は、主語の一覧（SPEC 4.10 節。既定と、設定の `subjects`）で引く（日本語は `<主語>は`、英語はキャメルケースの頭の語。条件 `〜場合_` は外して見る）。

| 主語の種類 | 動く側 |
| --- | --- |
| バックエンド（`バックエンド`、`backend`、設定で足したもの） | `backend`（Java の枠に出す） |
| フロントエンド（`フロントエンド`、`frontend`、設定で足したもの） | `frontend` |
| 画面から操作するアクター（`ユーザ`、`user`） | `frontend` |
| ほかのアクター（`サービス`、`service`、設定で足したもの） | **入口があれば `backend`**（そのシーン自身が、入口になる。タイマーなどから始まる `サービスは…`）、無ければ `frontend` |
| システム（`システム`、`system`） | **誤り**（`フロントエンドは`／`バックエンドは` に直す） |
| 一覧に無い主語、主語の読めない名前 | **誤り** |

- 側を決めるのは、入口の型（4 節の辿り方）を探したあと。**バックエンドのシーンが 1 つでもあるユースケースが、言語をまたぐユースケース**（アクターのシーンの側を決めたあとで見る）。無ければ、フロントの中だけ（Java に、何も作らない。`R` にも載せない（6 節）。中立の形と `UsecaseCatalog` には、名前だけを載せる）。
- goals は、側を持たない。**主語は見る**: 主語がシステムのシーンと、一覧に無い主語、主語の読めない名前は、goals でも誤り。フロントの中だけのユースケースのシーンも、同じに見る（Java のプロダクトの、全部の定義）。
- **入口を書けるのは、主語がバックエンドのシーンと、`ユーザ`／`user` のほかのアクターのシーン**。フロントエンドのシーンと、`ユーザ`／`user` のシーンに入口があれば、誤り（フロントの中だけのユースケースでも）。
- **入口がまだ無い**（入口の型が無いか、空の）言語をまたぐユースケースは、誤りにせず、知らせる（4 節）。中立の形の `endpoints` は null（型が無いとき）か、`entries` が空。そのときも、シーンの型、`FACTORY`、振る舞いをつなぐクラス、骨組みの、そのユースケースの分は作る。`Endpoints` と `Unauthorized`（入口の値の読み手、入口のメソッド、権限の行き先のメソッド）は、無い。

### 2.2 証拠の型（`Evidence<…>`。SPEC 8.7.1 節）

- **見分け方**: 名前つきの型（`export type X = …`）の型が、計算された鍵の項目を持ち、その鍵（`unique symbol`）の宣言が、道具の `Evidence` の宣言の中の鍵（`src/evidence.ts` の `evidenceMark`）であるもの。道具の宣言は、ユースケースの一覧のファイルから、道具のパッケージの名前（`robustive-harness-ts`）を、プロダクトの tsconfig で解いて引く（プロダクトは、`import type { Evidence } from "@robustive/robustive-harness-ts"`。見本は、tsconfig の `paths` で、このリポジトリの `src/index.ts` に向ける。試験は、写した先の tsconfig の `paths` を、`src/index.ts` の絶対の道に直す）。道具の型を読み込んでいなければ、どの型も、証拠の型でない。
- **読むもの**: 型の名前、印の名前（印の項目の値の物の鍵。文字の順）、項目（印の項目を除く、全部。交わりで重なった親の項目を含む。読み方は、物の型と同じ）、定義のファイル。交わり（`A & Evidence<…>`）に書いた、ほかの証拠の型（親）も、名前つきの型として読む（使う所が無くても、中立の形に載る）。
- **TypeScript の型の意味**: `Evidence<N, T>` は、`T` に、道具の印（`unique symbol` の鍵。値は、名前 `N` を鍵に持つ物）を足した型（`import type { Evidence } from "@robustive/robustive-harness-ts"`。型だけで、実行時には残らない）。ふつうの物の文字からは作れない（作る関数が、`as` で作る）。印は、交わり（`&`）で重なる（`AccountWriteAccess = AccountReadAccess & Evidence<"AccountWrite">` は、`AccountRead` と `AccountWrite` の 2 つの印を持ち、`AccountReadAccess` を求める所に渡せる。逆は、渡せない）。証拠の型は、名前つきの型（`export type X = …`）で書く。項目は、Java に直せる型（ほかの証拠の型を、項目に持てる）。
- **項目の無い証拠の型**も、その場に置かず、`$defs` に置いて、名前で指す（ふつうの、中身の空の名前つきの型は、その場に置く）。
- **じかの親**: 印の集まりを真に含む、ほかの証拠の型のうち、それを真に含む、ほかの候補が無いもの（名前の順）。
- **手書きのクラスの名前**: 定義のファイルの名前（拡張子を除く）を、`-`、`_`、`.` で区切り、それぞれの頭を大文字にして、つなぐ（`accountEvidence.ts` → `AccountEvidence`）。
- **止まる**（4.1 の表の「証拠の型」）: 自前の `unique symbol` の印（ほか、記号の鍵の項目）、名前を付けずに書いた `Evidence<…>`、interface で書いた証拠の型、同じ印の集まりの証拠の型が 2 つ、親と型の違う同じ名前の項目、手書きのクラスの名前が、名前つきの型と同じ、ファイルの名前が同じ別のファイル、置けない所の証拠の型。
- **置けない所**: 入口の値（`<Usecase>Endpoints` の値）、入口のあるシーンの値、フロントエンドのシーンの値、goals の値。項目の奥（入れ子の物、配列、`null` を許す型、名前つきの型の中）も辿る。置ける所: 入口の無いバックエンドのシーンの値と、指示。フロントの中だけのユースケースは、シーンの値を読まないので、見ない。
- 使う所の無い証拠の型（言語をまたぐ所と、指示から辿れないもの）は、ほかの名前つきの型と同じく、載らない（Java も作らない）。

## 3. 中立の形の書式

根の鍵（この順）: `formatVersion`（**1**。リリースまで 1。形を変えても上げない。リリースのあとは、変えるたびに 1 つ上げる。SPEC 8.7 節）、`domains`、`directive`、`actors`、`evidences`、`$defs`。

- `formatVersion` は、中立の形の書き方の決まりの版（プロダクトの版ではない。道具のコードの、決まった数）。古い形のファイルは、`check` が中身の違いとして言い（5 節）、`scaffold` が作り直す。
- **`evidences`**（証拠の型。SPEC 8.7.1 節）: 名前（名前の順）→ `{ "holder": 手書きのクラスの名前, "definedAt": { "file" }, "marks": [印の名前…（文字の順）], "extends": [じかの親…（名前の順）] }`。項目は、同じ名前の `$defs` の物（親の項目も含めた全部）。読む所は、`$defs` に同じ名前の物が無いこと、印が文字の順でないこと、親が証拠の型でないか、その印を真に含まないことを、問題として止まる。

- 試作（robustive-java-poc）との違い: アクターの種別の `sceneName`（呼び名）を外した。言語をまたぐユースケースの `endpoints` に、null（入口の型が無い）を許した。`frontendOnly` は、「入口の型が無い」でなく「バックエンドのシーンが無い」の意味になった。
- だれが始められるかは、ユースケースごとの `authorizations`（定義の `static authorizations`。SPEC 4.12 節）が持つ（2026-12-21 に、権限の表 `actors.authorization`（ユースケース × 種別の真偽）から替えた）。`actors` は `{ "kinds": [{ "name", "signsInAs"? }] }` だけ（`signsInAs` は、サインインしていない人の種別にだけ載る、先の種別の並び。2026-12-26。Java を作る所が、中立の形だけを見るため。[authorizations.md](authorizations.md) の 7 節）（`definedAt` と、種別の `description` を外した）。
- 同じ定義からは、いつも、1 バイトも違わない中身になる。生成した時刻、手元の道、道具の版は、載せない。場所（`definedAt`）は、**設定のファイルのあるフォルダからの道**（`file`）だけ。**行の番号は、持たない**（ユーザーの決定。2026-12-17。定義のファイルの、関わりの無い所を直すだけで、行がずれて、`check` が落ち、中身の変わらない差分が出ていた。行を読むものは、無かった）。シーンは、`definedAt` を持たない（ユースケースと同じファイルにあるので）。入口の項目（`endpoints.entries[]`）の `definedAt` は、`file` だけで残る。説明（`description`。JSDoc）が無いものは、鍵ごと出さない。字下げは空白 2 つ、終わりに改行 1 つ。
- ドメイン、ユースケース、シーンは、定義の順。`$defs` は、名前の順。
- ユースケースの鍵の順は `name`、`frontendOnly`、`definedAt`、`description`、`courses`、`authorizations`、`endpoints`（言語をまたぐものだけ）。シーンの鍵の順は `name`、`side`（言語をまたぐユースケースの basics と alternatives だけ）、`description`、`params`。フロントの中だけのユースケースのシーンは、`name` だけ。
- `params`（シーンの引数）と `request`（入口の値）は、物か、物を指す `$ref`。
- **`authorizations`**（ユースケースごと。フロントの中だけのユースケースにも載せる）: 種別の名前 → `{ "basics"?: [シーンの名前…], "alternatives"?: [シーンの名前…] }`。種別も、シーンの名前も、定義に書いた順。中身の無いコースは、鍵ごと出さない（並びが空の種別は `{}`）。その Scenes のそのコースに無い名前は、読み飛ばす（型の検査が止める。SPEC 4.12 節）。
- **`actors.kinds`**: 全部のユースケースの `authorizations` の鍵を、定義の順（ドメイン → ユースケース → 鍵の書かれた順）に、初めて出た順で集めたもの。**そのあとに、設定の `subjects.actors` の表（鍵 → 名前）の鍵のうち、まだ無いものを、設定に書いた順で足す**（2026-12-25。`subjects.actors` が表でなければ、足さない。[java-usecase-api.md](java-usecase-api.md) の 3 節）。空でもよい。
- 中立の形を読む所（`parseContract`）は、知らない鍵、知らない版、入口が `side` の `backend` でないシーンにあること、言語をまたぐのに `backend` のシーンが無いこと、`authorizations` の種別が `actors.kinds` に無いこと、シーンの名前がそのコースに無いことなどを、問題の一覧にして止まる（道具の誤り。1）。

例（[examples/app-java/contract/scenes.json](../../examples/app-java/contract/scenes.json) の抜き書き）:

```json
{
  "formatVersion": 1,
  "domains": [
    {
      "name": "lending",
      "usecases": [
        {
          "name": "borrowBook",
          "frontendOnly": false,
          "definedAt": { "file": "src/domain/usecases/lending/borrowBook.ts" },
          "description": "usecase: 本を借りる（…）",
          "courses": {
            "basics": [
              { "name": "ユーザは本を借りる", "side": "frontend", "params": { "…": "…" } },
              { "name": "バックエンドは貸し出しを記録する", "side": "backend", "params": { "…": "…" } }
            ],
            "alternatives": ["…"],
            "goals": ["…"]
          },
          "authorizations": {
            "member": { "basics": ["ユーザは本を借りる", "バックエンドは貸し出しを記録する"] },
            "librarian": { "basics": ["ユーザは本を借りる", "バックエンドは貸し出しを記録する"] }
          },
          "endpoints": { "typeName": "BorrowBookEndpoints", "definedAt": { "file": "…" }, "entries": ["…"] }
        },
        { "name": "returnBook", "frontendOnly": false, "…": "…", "endpoints": null }
      ]
    }
  ],
  "directive": { "name": "ResponseDirective", "definedAt": { "file": "…" }, "schema": { "oneOf": ["…"], "x-discriminator": "case" } },
  "actors": { "kinds": [{ "name": "nobody" }, { "name": "member" }, { "name": "librarian" }, { "name": "scheduler" }] },
  "evidences": {
    "MemberReadAccess": {
      "holder": "MemberEvidence",
      "definedAt": { "file": "src/domain/models/memberEvidence.ts" },
      "marks": ["MemberRead"],
      "extends": []
    }
  },
  "$defs": { "BookId": { "type": "string", "description": "本の id" } }
}
```

### 3.1 型の所（JSON Schema 2020-12 の部分集合）

使ってよい鍵は、次だけ。ほかの鍵は、検証で止まる（鍵の一覧の正は、`src/core/contract/format.ts` の `SCHEMA_KEYS`）。

| 鍵 | 使う所 |
| --- | --- |
| `$ref` | 名前つきの型（`#/$defs/<名前>`） |
| `type` | `string`、`integer`、`boolean`、`array`、`object`、`null`（1 つだけ。配列にしない） |
| `enum` | 文字の決まった値の共用体（文字だけ） |
| `const` | 判別つきの共用体の、枝の、判別の項目（文字だけ） |
| `items` | 配列の中身 |
| `properties`、`required`、`additionalProperties` | 物。`additionalProperties` は、いつも `false`。`required` は、`properties` の順 |
| `oneOf`、`x-discriminator` | 判別つきの共用体。枝は、どれも、その場に置いた物。判別の項目は、先頭で、省けない |
| `anyOf` | `null` を許す型。`[<型>, {"type":"null"}]` の形だけ |
| `description` | 説明（JSDoc） |

| TypeScript | 中立の形 | Java |
| --- | --- | --- |
| `string` | `{"type":"string"}` | `String` |
| `number` | `{"type":"integer"}`（数は、全部、整数） | `long`（省ける、`null` を許すときは `Long`） |
| `boolean` | `{"type":"boolean"}` | `boolean`（同じく `Boolean`） |
| `T[]`、`readonly T[]` | `{"type":"array","items":…}` | `List<T>` |
| `type BookId = string`（素の型への別名） | `$defs` に `{"type":"string"}`。使う所は `$ref` | `record BookId(String value)`（null を止める） |
| `"counter" \| "online"` | `{"enum":[…]}` | `enum`（値は、定義の文字のまま） |
| 名前つきの物 | `$defs` に `{"type":"object",…}` | `record` |
| 名前の無い、入れ子の物 | その場に置いた物 | 持ち主の型の中の、入れ子の `record`（名前は、項目の名前の頭を大文字に。配列の中身は `<項目>Item`） |
| 引数の無いシーン（`empty`）。型の中の `Empty`、`Record<string, never>` | 項目の無い物 | 部品の無い `record` |
| 省ける項目（`?`） | `required` に入れない | 箱の型か、参照の型の null。部品に `@Omittable` |
| `T \| null` | `{"anyOf":[T,{"type":"null"}]}` | 同上（Java では、無いことと `null` を、見分けない） |
| 判別つきの共用体、`SwiftEnumCases` | `oneOf` と `x-discriminator` | sealed interface（`@Discriminator("<項目>")`）と、枝ごとの `record`（名前は、判別の値のまま） |

## 4. 止まる条件と、言う文

### 4.1 止まる（1。全部を集めてから言う。中立の形も Java も書かない）

標準エラーに、`[ERROR]: types that cannot be turned into Java, or name problems (<数>):` のあと、1 件 1 行で:

```
  <ファイル>:<行>: <理由> — <ドメイン.ユースケース.コース.シーン> (field <道>) [used by: …]
```

| 種類 | 中身 |
| --- | --- |
| 動く側 | 主語がシステム。一覧に無い主語。主語の読めない名前（どのコースも。goals も） |
| 入口 | フロントエンドのシーンか、`ユーザ`／`user` のシーンにある。basics にも alternatives にも無い名前。2 つの辿り方が食い違う。`create…Behavior` が 2 つある。どのユースケースにも当たらない `*.behavior.ts` が、入口の型を持つ |
| 線の外の型 | `Date`、タプル、中身のある `Record`、判別できない共用体、判別の値が重なる共用体、数や真偽の決まった値、ほどけないジェネリクス、`unknown`、`any`、`object`、`bigint`、`symbol`、`never`、`void`、関数、クラス、TypeScript の `enum`、`T \| undefined`、`null` だけの型、素の型と物の交差（ブランドの型） |
| 名前 | NFC でない。Java の識別子にならない。Java の予約の語と重なる。ドメイン、ユースケース、名前つきの型、指示の名前が、ASCII でない（言語をまたぐものだけ）。1 つのユースケースの中で、コースをまたいで、同じ名前のシーン（`scenes with the same name are in the courses <先> and <あと> (a scene name is unique in the whole scenario; if the processing differs, give them different names)`。言語をまたぐユースケースだけ。シーンの名前は、シナリオ全体で 1 つで、手で書く振る舞いの欄が、名前だけでシーンを引くため。定義の誤りとしても、どの命令でも言う（SPEC 4.7 節）。二重に言うが、両方を残す。SPEC 8.7 節）。項目の名前が、record の持つメソッド（`hashCode`、`toString`、`equals` など）と重なる。種別（`static authorizations` の鍵）が、Java の識別子にならない、予約の語と重なる |
| だれが始められるか | `requirements` から辿る Scenario のクラスに、`static authorizations` が無い（`<クラス>: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)`）。あるが、読めない形（`<クラス>: cannot read static authorizations (write them directly as an object literal)`。SPEC 4.12 節の読める形）。どちらも、全部のクラスを名指しで言う |
| 証拠の型（2.2） | 自前の印: `the field [<印>] has a symbol key, which cannot be turned into Java; write evidence types with Evidence<…> from @robustive/robustive-harness-ts (import type { Evidence } from "@robustive/robustive-harness-ts"; export type X = Evidence<"<mark name>", { <fields> }>; SPEC 8.7.1)`（場所は、印の項目の宣言）。名前を付けない `Evidence<…>`: `an evidence type (Evidence<…>) is written without a name (field [evidenceMark]); …`（場所は、使う所）。置けない所: `evidence types cannot be placed where values cross the language boundary (<型>; <どこ>); put evidence in the values of backend scenes with no entry point, or in the directive (make it where permissions are checked; SPEC 8.7.1)`（どこは `entry point values (values from outside)`、`values of scenes with an entry point (…)`、`values of frontend scenes`、`goals values go to the frontend`。項目の道は、奥まで）。ほかに、interface で書いた証拠の型、同じ印の集まり、親と型の違う項目、手書きのクラスの名前のぶつかり |
| 応答の本文 | ゴールの、いちばん上の項目の名前が、`scene`、`course`、`directive`、`meta`、`deviceCredentials`、`error` と重なる |
| 形 | シーンの引数か、入口の値が、物でない。指示の型が、ユースケースで違う。同じ名前の、別の型がある |

Java を書く所でも、書けない所を集めて、`[ERROR]: parts that cannot be written in Java (<数>):` と言って 1（1 件 1 行。`<ドメイン>.<ユースケース>.<コース>.<シーン>: <理由>` など）。

- シーンの名前が、シーンの型のファイル（`<Usecase>Usecase`）の名前と重なる: `FACTORY`、`Basics`、`Alternatives`、`Goals`、ユースケースの型、入れ物、そのファイルが読み込む型（`Scenes`、`Usecase`、`UsecaseFactory`、指示の型、始めてよいかを確かめる関数、名前つきの型、`List` など）（6.1）。
- バックエンドのシーン（入口のシーンを含む）の名前が、`Object` のメソッドの名前（`toString`、`equals`、`hashCode`、`getClass`、`notify`、`notifyAll`、`wait`、`clone`、`finalize`）と重なる（振る舞いの欄のメソッドにできない。6.4）。
- `R` のドメインの interface の名前（ドメインの名前の頭を大文字に）が、ほかのドメインの interface、`R`、`FACTORIES`、`R` が読み込む型（`UsecaseFactoryMap`、指示の型、入れ物 `<Usecase>Usecase`）、`String`、`Object`、そのドメインのユースケースの型と重なる（6.3）。
- 入れ子の型の名前が、囲む型（入れ物、ユースケースの型、コースの型、シーンの record）と重なる。入口の値の読み手のメソッドの名前が重なる。
- 大文字と小文字だけが違うファイル。名前つきの型が、配列、`null` を許す型、ほかの名前への別名。
- 入口が、バックエンドのシーン（`side` が `backend`）でない（中立の形を手で直したとき）。
- 証拠の型の手書きのクラスの名前が、名前つきの型と同じ。実装のクラスの名前（`<型>Value`）が、名前つきの型か、手書きのクラスと同じ（6.7）。
- 1 つのユースケースの中で、コースをまたいで、同じ名前のシーン（中立の形を手で直したとき。欄のメソッドが、ぶつかる。文は 4.1 の表と同じ）。

ドメインをまたいで、同じ名前のユースケースがあっても、止めない（ファイルは、ドメインのパッケージごと。`R.<ドメイン>.<Usecase>` でたどれる。`R` は、2 つめの入れ物を、パッケージつきの名前で書く）。前の形の検査（`plain`、`Requirements`、`Delegates`、振る舞いの枠のメソッド `next`／`entry` などと重なるシーンの名前）は、無くした。手書きのクラスの中で、シーンのメソッドの引数（record の部品の名前）が、外の欄 `deps`／`actor` を隠すのは、Java では誤りでないので、止めない。

### 4.2 知らせる（止めない）

設定に `code.definitions.authorization`（前の、権限の表のファイル）が書いてあれば、標準エラーに 1 行（止めない。`scaffold` と `check`）:

```
[WARN]: code.definitions.authorization in the config (the authorization table file) is no longer read (who can start a scene is read from static authorizations on the Scenario class; remove the field)
```

入口がまだ無い、言語をまたぐユースケースごとに、標準出力に 1 行:

```
[INFO]: Endpoint Not Defined: write the endpoint definitions (ReturnBookEndpoints) in the behavior, and WithEndpoints in the return type of create…Behavior, then run `robustive scaffold` again.
        Until then, the classes that check the argument types at the entry points and the entry point methods are not generated.
```

雛形を流した直後は、どの言語をまたぐユースケースも、この状態（TypeScript の雛形は、入口を出さない。SPEC 1.2 節）。エージェントが、入口と return を書いてから、もう一度流す。

### 4.3 標準出力（scaffold）

TypeScript の側の出力（[scaffold-typescript.md](scaffold-typescript.md) の 5 節。見出しは `# frontend: TypeScript`。バックエンドの 2 つのファイルの行は無い）のあとに、2 つの見出し（形は、ユーザーの決定。2026-12-17）:

```

# Usecase API Contract

[INFO]: Java は、全部のユースケースで作る（中立の形は 1 つなので、名指ししたユースケースに絞らない）   ← 名指ししたときだけ
[gen]: contract/scenes.json                          ← 書き直したときは [rewrite]、同じなら [exists]

lending
  └─ returnBook
        [INFO]: Endpoint Not Defined: write the endpoint definitions (ReturnBookEndpoints) in the behavior, and WithEndpoints in the return type of create…Behavior, then run `robustive scaffold` again.
                Until then, the classes that check the argument types at the entry points and the entry point methods are not generated.

# backend: Java

(shared)
      [gen]: java/domain/src/generated/java/…/R.java
      [exists]: java/domain/src/generated/java/…/UsecaseCatalog.java

lending
  ├─ borrowBook
  │     [exists]: java/domain/src/generated/java/…/BorrowBookUsecase.java
  │     [exists]: java/domain/src/generated/java/…/BorrowBookAuthorizer.java
  │     [exists]: java/implementation/src/generated/java/…/BorrowBookDelegate.java
  │     [exists]: java/implementation/src/main/java/…/BorrowBookBehavior.java
  └─ returnBook
        [gen]: java/implementation/src/generated/java/…/ReturnBookDelegate.java
        [scaffold]: java/implementation/src/main/java/…/ReturnBookBehavior.java

(deleted)
      [delete]: java/domain/src/generated/java/…/Old.java

[gen] 2, [exists] 5, [delete] 1, [scaffold] 1
```

- **`# Usecase API Contract`**: 見出し、空行、中立の形のファイルの行。そのあとに、知らせのあるユースケースだけの木（TypeScript の側と同じ字下げ）。知らせが無ければ、木は出さない。
  - **入口がまだ無い、の知らせ**（文は、ユーザーの決定）: 2 行。2 行めは、1 行めの `[INFO]: ` のあとの文字の位置に揃える（空白 8 つ）。型の名前は、`<ユースケース（頭を大文字）>Endpoints`。
- **`# backend: Java`**: 見出し、空行、木、空行、数の行。
  - ユースケースに属するファイル（シーンの型、始めてよいかを確かめる関数、振る舞いをつなぐクラス、骨組み、試験の骨組み。道具がそのユースケースのために作るもの）は、ドメインとユースケースの木に出す。並びは、TypeScript の側と同じ（名前の順）。ユースケースの中は、作る順。
  - ユースケースに属さないファイル（`R`、`UsecaseCatalog`、`BehaviorDelegates`、モデル、アクターの種別、directive など）は、初めの `(shared)` に、字下げ 6 つで出す。
  - 消したファイルは、終わりの `(deleted)` に出す（無ければ、この見出しも出さない）。
  - **変わらなかったファイルも、`[exists]` で、全部出す**（ユーザーの決定）。生成物の変わらなかったものと、もうあった骨組みの、両方。
  - Java のファイルが 1 つも無いユースケース（フロントの中だけのもの）は、木に出さない。`(shared)` も、空なら出さない。`(shared)` の中は、作る順。
  - **数の行**: `[gen] <書いた数>, [exists] <[exists] の行の数>, [delete] <消した数>, [scaffold] <作った骨組みの数>`。数えるのは、Java のファイルだけ（中立の形は、数えない）。出した行の数と、合う。
- ラベルと色（色の決まりは、[scaffold-typescript.md](scaffold-typescript.md) の 5 節）: `[gen]`（緑）、`[rewrite]`（黄色。中立の形を書き直した）、`[exists]`（グレー）、`[INFO]`（グレー）、`[delete]`（黄色）、`[scaffold]`（シアン。骨組みを作った）。数の行のラベルにも、同じ色を付ける。
- 見出しの前と後ろ、木と数の行の間に、空行を 1 つ。

- 道は、流したフォルダから見たもの。並びは、作る順（道具が持つ層、骨組み）。
- **足りない証拠の実装**（6.7）: もうある、証拠の型の手書きのクラスに、`<型>Value` のクラスの宣言が無ければ（注釈と文字の中は読まない）、そのファイルの行の下に、`[missing]: missing evidence implementations (add them to this class, with their factory functions):` と、足す形（注釈、クラスの全部）を出す（字下げは、振る舞いの、足りないガワと同じ）。ファイルは書き換えない。終わりの符号は変えない（0）。数の行の終わりに `, [missing] <足りない実装の数>` を足す（無ければ、足さない）。
- 余りの骨組み（定義に無いユースケースの `<…>Behavior.java`、`<…>BehaviorTest.java`）と、生成物と同じ名前の手書きのファイル（domain と implementation の生成物と、それぞれの手で書くフォルダ（`domainMain`、`implementationMain`）の同じ道）は、標準エラーに `  extra: …`、`  hand-written: …` と言って、1（消さない）。

## 5. `check`（SPEC 8.7 節、8.4 節）

設定の `code.backend` が `"java"` なら、`check` は、図の比べ（今までどおり）に加えて:

- **中立の形**を、今の定義から作り直し、置いてあるものと 1 バイトずつ比べる。違えば、標準エラーに、違う所の名前（`added: <ドメイン.ユースケース.コース.シーン>`、`changed: …`、`removed: …`。言語をまたぐものからフロントの中だけに変わったユースケースは、先頭に `leaves the backend: …`）と、違う行（`differs from line <行>` と、前と後ろの行）を言って、1。無ければ、`[ERROR]: <道>: no neutral contract` で 1。
- **道具が持つ層**を作り直し（手書きの証拠の子も読む。6.7）、生成のフォルダのファイルと比べる。違う（無いを含む）ものは `  differs: <道>` と違う行、道具が作らないファイルは `  not generated by the tool: <道>` で、1。
- **無い骨組み**（`  missing: <道>`。証拠の型の手書きのクラスも）、**余りの骨組み**、**生成物と同じ名前の手書き**も、1。手書きのクラスの中の、足りない実装（6.7）は、見ない（Java のコンパイルが止める）。
- 直せるもの（中立の形、道具が持つ層、無い骨組み）があれば、`[HINT]: run robustive scaffold` を 1 行。
- 落とすのは、`--strict` でなくても（規約の写しの古さと同じ強さ）。全部が合っていれば、標準出力に `[ok]: contract/scenes.json, the Java layer owned by the tool, and the skeletons`。
- 読めない定義、止まる条件（4.1）は、そのまま言って 1。
- **まだ書いていない印**: Java の手で書くフォルダ（`code.java.implementationMain`）の全部の `.java` の、`throw new NotImplementedYet("<ドメイン>.<ユースケース>.<コース>.<シーン>")`（シーンのメソッド）と `throw new NotImplementedYet("<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>")`（入口のメソッド）を数え、TypeScript の印（[check.md](check.md) の 6 節）と同じ一覧に入れる。ドメイン、ユースケース、コース、シーンが定義に合うもの（そのコースに、そのシーンがある）だけ。前の形（`<ドメイン>.<ユースケース>/<シーン>`）は、読まない（案。まだ配っていないので）。入口の印は、`[pending]: entry of <コース>/<シーン> (<ファイル>)` と言う（並びは、同じシーンなら、入口が先）。落とすのは `--strict` だけ。
  - 構文木は作らず、文字の並びとして読む: 注釈（`//`、`/* … */`）と、文字のリテラル（`"…"`、`'…'`、`"""…"""`）の中の見かけは、数えない。クラスの名前は、パッケージを付けた形（`io.github.robustive.NotImplementedYet`）でもよい。引数は、文字のリテラル 1 つだけ（2 つ以上、テキストブロック、式は、数えない）。折り返した行でも読む。

## 6. Java に作るもの

道は、設定の `code.java`（既定は、robustive-java-poc の作り）。パッケージは、`<basePackage>.domain.…` と `<basePackage>.implementation.behaviors`。実行の仕組みの型（`Scenes`、`Usecase`、`UsecaseFactory`、`UsecaseFactoryMap`、`DelegateMap`、`ScenarioDelegate`、`Authorizer`、`Actor`、`Context`、`Course`、`RawValue`、`RawValues`、`ShouldNotRunHere`、`SceneNotFound`、`NotImplementedYet`、`Omittable`、`Discriminator`）は、`<runtimePackage>.…`（既定は `io.github.robustive`。robustive-java が配る。SPEC 8.7 節）。型の名前と形は、robustive-java の、組み直しの版（そちらの `docs/handoff/to-robustive-harness-ts-restructure.md`、`docs/specifications/robustive-flow.md`）に合わせる。手で書く振る舞いの形の根拠は [decisions/041](../decisions/041-java-behavior-nested-by-course.md)。

設定の欄（案）:

```ts
code: {
  backend: "java",
  definitions: {
    requirements: "src/domain/usecases/requirements.generated.ts", // 既定は、道具が作る表（SPEC 8.8 節）
    directive: "src/domain/usecases/directive.ts"
  },
  java: {
    contract: "contract/scenes.json",
    basePackage: "prototype",
    runtimePackage: "io.github.robustive",
    actorType: "example.library.domain.actors.Actor", // 書けば、振る舞いをつなぐクラスが、アクターをこの型に狭めて渡す（6.4）。既定は、無し
    domainGenerated: "java/domain/src/generated/java",
    domainMain: "java/domain/src/main/java", // 証拠の型の、手で書くクラス（6.7）
    implementationGenerated: "java/implementation/src/generated/java",
    implementationMain: "java/implementation/src/main/java",
    implementationTest: "java/implementation/src/test/java"
  }
}
```

**層の名前**（ユーザーの決定。SPEC 8.7 節）。Java の生成物と骨組みの、フォルダとパッケージは、層を次の名前で呼ぶ。

| 層 | 名前 | 道具が作るもの |
| --- | --- | --- |
| Domain | `domain` | 型、アクターの種別、ユースケース（`<base>.domain.…`。`java/domain/…`） |
| Infrastructure | `dependencies` | 作らない（プロダクトが書く） |
| Application | `implementation` | 道具の作るクラスと、手で書く振る舞い、試験（`<base>.implementation.behaviors.…`。`java/implementation/…`） |
| Presentation | `presentation` | 作らない（プロダクトが書く） |

設定の欄も、`implementationGenerated`、`implementationMain`、`implementationTest`。`application` の名前の欄（`applicationGenerated`、`applicationMain`、`applicationTest`）を書いた設定は、新しい名前を言って、誤り（`src/read/config.ts` の `CODE_JAVA_RENAMED`）。

| 種類 | 置き場 | 作り直し |
| --- | --- | --- |
| シーンの型と `FACTORY`（入れ物 `<Usecase>Usecase`。言語をまたぐユースケースごと） | `domainGenerated/<base>/domain/usecases/<ドメイン>/<Usecase>Usecase.java` | 毎回、上書き |
| 始めてよいかを確かめる関数（`<Usecase>Authorizer`。同じ） | `domainGenerated/<base>/domain/usecases/<ドメイン>/<Usecase>Authorizer.java` | 同上 |
| `R`（名前の入れ物と、`FACTORIES`） | `domainGenerated/<base>/domain/usecases/R.java` | 同上 |
| 指示、ユースケースの一覧（`UsecaseCatalog`） | `domainGenerated/<base>/domain/usecases/` | 同上 |
| 名前つきの型 | `domainGenerated/<base>/domain/models/` | 同上 |
| 証拠の型の sealed な interface（6.7） | `domainGenerated/<base>/domain/models/<型>.java` | 同上 |
| 証拠の型の手書きのクラス（6.7。定義のファイルごと） | `domainMain/<base>/domain/models/<手書きのクラス>.java` | **無いものだけを作る。あるものは、変えない** |
| アクターの種別（`ActorKind`） | `domainGenerated/<base>/domain/actors/` | 同上 |
| 振る舞いをつなぐクラス（`<Usecase>Delegate`） | `implementationGenerated/<base>/implementation/behaviors/<ドメイン>/` | 同上 |
| 振る舞いの表（`BehaviorDelegates`） | `implementationGenerated/<base>/implementation/behaviors/` | 同上 |
| 振る舞いを書く場所（`<Usecase>Behavior`） | `implementationMain/<base>/implementation/behaviors/<ドメイン>/` | **無いものだけを作る。あるものは、変えない** |
| 試験の骨組み（`<Usecase>BehaviorTest`） | `implementationTest/<base>/implementation/behaviors/<ドメイン>/` | 同上 |

- 道具が持つ層は、頭に `// 生成物。手で直さない（robustive scaffold で作り直す）。定義: <定義のファイル>` を書く。整形の検査（Spotless など）の対象から外す前提で、道具が決まった形で出す。骨組みは、google-java-format の形に寄せて出す（行の幅 100。UTF-16 の単位で数える）。
- **注釈の言葉**（ユーザーの決定。2026-12-24。SPEC 8.10 節）: 道具が持つ層と骨組みの注釈（頭の 1 行、javadoc、骨組みの注釈）、生成物が投げる例外の文（`このプロダクトのアクターでない: `、`goals は流さない: `）、試験の骨組みのメソッドの名前は、設定の `language` の言葉で出す。既定（`ja`）は、この文書の例のまま。`en` なら、頭の 1 行は `// Generated. Do not edit by hand (robustive scaffold makes it again). Definitions: <定義のファイル>`、試験の骨組みのメソッドは `void notImplementedYet()`（例外の文は `not an actor of this product: `、`goals do not run: `）。文は `src/core/contract/javaWords.ts` に、言葉ごとの表で持つ（2 つの言葉の鍵の組が同じことを、型で保つ）。説明の 1 行目から取る題（`<題>（<d>.<u>）`）は、`en` なら `<題> (<d>.<u>)`（題は、`usecase: ` のあとの、` (` か `. ` の前まで）。
  - **言葉で変えないもの**: 印の文字（`NotImplementedYet("<ドメイン>.<ユースケース>.…")`。`check` が数える）、シーンの名前、型とメソッドの名前（入口の値の読み手 `入口の値_<シーン>` も。手で書く振る舞いが、この名前で読み込むので、言葉で変えると、言葉を途中で変えたプロダクトの、もうある骨組みが、コンパイルできなくなる）、中立の形（注釈を持たない）。
  - 言葉を途中で変えると、道具が持つ層は、`check` が古いと言い（作り直したものと比べるので。正しい動き）、`scaffold` で作り直る。骨組みは、書き換えない。
- 生成のフォルダの中の、道具が作らないファイルは、`scaffold` が消す（前の形の `<Usecase>.java`、`<Usecase>Courses.java`、`<Usecase>BehaviorBase.java`、`FrontendOnlyDelegate.java`、`UsecaseAuthorization.java` も、これで消える）。生成のフォルダの外は、消さない。
- **作るのは、言語をまたぐユースケースの分だけ**。フロントの中だけのユースケースは、`UsecaseCatalog` に載るだけ（`R` にも、`FACTORIES` にも、載せない）。`FrontendOnlyDelegate` は、作らない。フロントの中だけのユースケースが叩かれたら、定義に無い名前と同じ（`R.FACTORIES` が、見つけない）。

### 6.1 シーンの型と `FACTORY`（`<Usecase>Usecase`）

```java
public interface BorrowBookUsecase {
  /** usecase: 本を借りる（lending.borrowBook） */
  sealed interface BorrowBook extends Scenes {
    UsecaseFactory<BorrowBook, ResponseDirective> FACTORY =
        UsecaseFactory.of("lending", "borrowBook", BorrowBookAuthorizer::canAuthorize);

    sealed interface Basics extends BorrowBook, Scenes.Basic {
      record ユーザは本を借りる(BookId bookId) implements Basics {}
      record バックエンドは貸し出しを記録する(BookId bookId, MemberId memberId) implements Basics {}

      static Usecase<BorrowBook, ResponseDirective> ユーザは本を借りる(BookId bookId) {
        return FACTORY.create(new ユーザは本を借りる(bookId));
      }
      …
    }

    sealed interface Alternatives extends BorrowBook, Scenes.Alternative { … }
    sealed interface Goals extends BorrowBook, Scenes.Goal { … }
  }
}
```

- 外側の interface（`<Usecase>Usecase`）は、名前を運ぶだけの入れ物（`R` のドメインの interface が継ぐ）。中に、ユースケースの sealed interface（`<Usecase>`。実行の仕組みの `Scenes` を継ぐ）。
- コースの sealed interface（`Basics`／`Alternatives`／`Goals`。印は `Scenes.Basic`／`Scenes.Alternative`／`Scenes.Goal`。シーンの無いコースは出さない）の中に、シーンの record（名前は、定義の日本語のまま。record の中身の作りは、今までどおり）を全部並べ、そのあとに、シーンと同じ名前の static な口（引数は record の部品、返り値は `Usecase<シーンの型, 指示>`、中身は `FACTORY.create(new <シーン>(…))`）を、同じ順で並べる。全部のシーン（フロントのシーンも、goals も）に、口を置く。
- 名前のぶつかり（止まる。4.1 節）: シーンの名前が、`FACTORY`、`Basics`、`Alternatives`、`Goals`、ユースケースの型の名前、そのファイルが読み込む型の名前と同じ。

### 6.2 始めてよいかを確かめる関数（`<Usecase>Authorizer`）と、アクターの種別（`ActorKind`）

```java
public final class BorrowBookAuthorizer {
  private BorrowBookAuthorizer() {}

  public static boolean canAuthorize(Actor actor, String course, String sceneName) {
    if (!(actor.kind() instanceof ActorKind kind)) {
      return false;
    }
    return switch (kind) {
      case member ->
          switch (course + "." + sceneName) {
            case "basics.ユーザは本を借りる", "basics.バックエンドは貸し出しを記録する" -> true;
            default -> false;
          };
      case nobody -> false;
    };
  }
}
```

- 元は、中立の形の、ユースケースの `authorizations`（定義の `static authorizations`。SPEC 4.12 節）。種別ごとに、並びに書いたコースとシーンの名前を、定義に書いた順で並べる。そのユースケースの並びに無い種別と、並びが空の種別は `false`。`switch (kind)` は、種別を全部並べ、`default` を書かない（種別が増えると、作り直しで枝が増える）。
- `actor.kind()` が `ActorKind` でなければ（知らない enum、null）、断る。
- **`ActorKind`**: enum。定数のあとに `public boolean unauthenticated()`（`signsInAs` を持つ種別なら `true`。`return this == a || this == b;`、無ければ `return false;`。2026-12-26）。（頭の注釈は「定義の `static authorizations` の鍵と、設定の `subjects.actors` の表の鍵を集めたもの」と言う。英語の版も、同じ中身）。定数は、中立の形の `actors.kinds`（全部のユースケースの `static authorizations` の鍵を、定義の順に、初めて出た順で集め、設定の `subjects.actors` の表の鍵のうち無いものを足したもの。3 節）。名前は、定義の鍵のまま。プロダクトのアクターは、`kind()` で、この enum を返す。

### 6.3 `R`

```java
public final class R {
  private R() {}

  /** ドメイン lending */
  public interface Lending extends BorrowBookUsecase, ReturnBookUsecase, RemindOverdueLoansUsecase {}

  public static final UsecaseFactoryMap<ResponseDirective> FACTORIES =
      UsecaseFactoryMap.of(
          Lending.BorrowBook.FACTORY, Lending.ReturnBook.FACTORY, Lending.RemindOverdueLoans.FACTORY);
}
```

- 使い方: `R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)` で、流せる `Usecase` を作る（`new` を付けると、シーンの値）。外から来た名前で引くのは、`R.FACTORIES`（実行の仕組みの `UsecaseFactoryMap`。6.6）。`R` はインスタンスを作らない。
- 言語をまたぐユースケースのあるドメインごとに、interface（名前は、ドメインの名前の頭を大文字に）。並びは、定義の順。言語をまたぐユースケースが 1 つも無ければ、interface は無く、`FACTORIES` は `UsecaseFactoryMap.of()`。
- 名前のぶつかり（止まる）: ドメインの interface の名前どうし、`FACTORIES`、`R` が読み込む型の名前。ドメインをまたいで、同じ名前のユースケースがあっても、`R.<ドメイン>.<Usecase>` でたどれる（ファイルは、ドメインのパッケージごと）。

### 6.4 振る舞いをつなぐクラス（`<Usecase>Delegate`）

```java
public final class BorrowBookDelegate implements ScenarioDelegate<BorrowBook, ResponseDirective> {
  private static final String DOMAIN = BorrowBook.FACTORY.domain();
  private static final String USECASE = BorrowBook.FACTORY.usecase();

  /** バックエンドのシーン（basics と alternatives。コースで分けない） */
  public interface Scenes {
    Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId, MemberId memberId)
        throws Exception;
  }

  /** 入口 */
  public interface Endpoints {
    Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(入口の値_バックエンドは貸し出しを記録する raw)
        throws Exception;

    final class 入口の値_バックエンドは貸し出しを記録する { … } // 読み手（今までどおりの中身）
  }

  /** 権限で断られたときの行き先。書かなければ、行き先なし（null） */
  public interface Unauthorized {
    default Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() throws Exception {
      return null;
    }
  }

  private record Held(Actor actor, BorrowBookBehavior behavior) {}

  private final Function<Actor, BorrowBookBehavior> create;
  private volatile Held held;

  public BorrowBookDelegate(Function<Actor, BorrowBookBehavior> create) {
    this.create = Objects.requireNonNull(create, "create");
  }

  private BorrowBookBehavior of(Actor actor) {
    Held current = held;
    if (current == null || current.actor() != actor) {
      current = new Held(actor, Objects.requireNonNull(create.apply(actor), "behavior"));
      held = current;
    }
    return current.behavior();
  }

  @Override
  public Context<BorrowBook, ResponseDirective> next(
      Context<BorrowBook, ResponseDirective> to, Actor actor) throws Exception {
    return switch (to.scene()) {
      case BorrowBook.Basics.ユーザは本を借りる s ->
          throw new ShouldNotRunHere(Usecase.pathOf(DOMAIN, USECASE, s));
      case BorrowBook.Basics.バックエンドは貸し出しを記録する s ->
          of(actor).scenes.バックエンドは貸し出しを記録する(s.bookId(), s.memberId());
      case BorrowBook.Goals g ->
          throw new IllegalStateException("goals は流さない: " + Usecase.pathOf(DOMAIN, USECASE, g));
    };
  }

  @Override
  public Context<BorrowBook, ResponseDirective> validateEntry(
      Actor actor, String course, String sceneName, RawValues raw) throws Exception {
    return switch (course + "." + sceneName) {
      case "basics.バックエンドは貸し出しを記録する" ->
          of(actor).endpoints.バックエンドは貸し出しを記録する(
              new Endpoints.入口の値_バックエンドは貸し出しを記録する(raw));
      default -> throw new SceneNotFound(Usecase.entryPathOf(DOMAIN, USECASE, course, sceneName));
    };
  }

  @Override
  public Context<BorrowBook, ResponseDirective> unauthorized(Actor actor, String course, String sceneName)
      throws Exception {
    return switch (course + "." + sceneName) {
      case "basics.バックエンドは貸し出しを記録する" -> of(actor).unauthorized.バックエンドは貸し出しを記録する();
      default -> null;
    };
  }

  public static Context<BorrowBook, ResponseDirective> just(BorrowBook scene) { … }
  public static Context<BorrowBook, ResponseDirective> withDirective(BorrowBook scene, ResponseDirective directive) { … }
  public static Context<BorrowBook, ResponseDirective> withStatus(BorrowBook.Goals goal, long statusCode) { … } // 指示に responseWith { statusCode } があれば（今までどおり、ゴールに添える）
}
```

- **3 つの欄の型**（どれも interface。**コースで分けない**。ユーザーの決定。2026-12-22。[decisions/042](../decisions/042-scene-name-unique-in-scenario.md)。シーンの名前は、シナリオ全体で 1 つなので、名前だけで、メソッドが 1 つに決まる）:
  - `Scenes`: basics と alternatives の、バックエンドのシーンごとに、メソッド 1 つ（並びは basics → alternatives、定義の順）。名前は、シーンの名前のまま。**引数は、シーンの record の部品**（型と名前と順は、record と同じ。部品が無ければ、引数なし）。返り値は `Context<シーンの型, 指示>`。`throws Exception`。バックエンドのシーンが無いユースケースには、無い。
  - `Endpoints`: 入口のあるシーンごとに、メソッド 1 つ（並びは basics → alternatives、それぞれ入口の順）。名前は、入口のシーンの名前のまま。引数は、入口の値の読み手 1 つ（`入口の値_<シーン>`。この interface の中の入れ子の final class。中身は、今までどおり: 項目ごとに `<項目>()`、`has_<項目>()`、`isNull_<項目>()`。コンストラクタは、`RawValues` を受け、パッケージの中に見える）。返り値は `Context<…>`（入口が、指示を添えたゴールを返せる）。
  - `Unauthorized`: `Endpoints` と同じ並び（入口のあるシーンごと）。メソッドは、引数なしの `default` で、`null` を返す。
  - 入口が 1 つも無いユースケースには、`Endpoints` と `Unauthorized` が無い（`validateEntry` と `unauthorized` は、書かない。実行の仕組みの既定が、無いシーン、行き先なしにする）。
  - 前の形（interface `Basics`／`Alternatives`、クラス `Endpoints`／`Unauthorized` の中の、コースごとの interface と欄。2026-12-21 の決定）は、やめた。
  - 生成の interface `Scenes` は、実行の仕組みの `Scenes`（`<runtimePackage>.Scenes`）と、単純な名前が同じ。`<Usecase>Delegate` のファイルは、`Scenes` を、自分の中で宣言する名前として扱い、実行の仕組みの `Scenes` を使うときは、パッケージつきの名前で書く（今は使わない）。手書きの `<Usecase>Behavior` は、`<Usecase>Delegate.Scenes` を読み込む（実行の仕組みの `Scenes` は使わない）。
- **手書きの持ち方**: コンストラクタが、手書きの作り方（`Function<Actor, <Usecase>Behavior>`）を受ける。`of(actor)` が、来たアクターが、持っているものと同じインスタンスでなければ、作り直す（持つのは、アクターと手書きの組 1 つ。欄は 1 回だけ読み、取り出したものを使う）。
- **`next`**: `to.scene()` への `switch`（`default` を書かない）。バックエンドのシーンは、手書きの欄 `scenes` のメソッドへ（部品を、アクセサで取り出して渡す。部品が無ければ、引数なし）。フロントのシーンは `ShouldNotRunHere`、goals は `IllegalStateException`（場所の文字は `Usecase.pathOf(DOMAIN, USECASE, s)`）。
- **`validateEntry`** と **`unauthorized`**: `course + "." + sceneName` で引き（シーンの名前は、シナリオ全体で 1 つなので、名前だけでも引けるが、読みやすさのために、コースを残す。区切りは、印の文字 `NotImplementedYet("….<コース>.<シーン>")` と同じ「.」。コースが合わなければ、無いシーン）、手書きの欄 `endpoints`（`of(actor).endpoints.<シーン>(new Endpoints.入口の値_<シーン>(raw))`）と `unauthorized`（`of(actor).unauthorized.<シーン>()`）のメソッドへ。`validateEntry` の無い組は `SceneNotFound(Usecase.entryPathOf(…))`、`unauthorized` の無い組は `null`。
- **`authorize` と `complete` は、書かない**（実行の仕組みの既定）。プロダクトが足したければ、実行の仕組みの `ScenarioDelegateWrapper` で包む。
- **設定の `code.java.actorType`** を書いたとき: 手書きの作り方の型が `Function<プロダクトのアクターの型, <Usecase>Behavior>` になり、持つ組のアクターも、その型。`of` が、`instanceof` で狭める。違う型なら `IllegalStateException("このプロダクトのアクターでない: " + actor.getClass().getName())`。フロントのシーンと goals の枝は、狭めない。型の、終わりの名前が、実行の仕組みの `Actor` と同じなら、プロダクトの型を読み込み、実行の仕組みのほうを、パッケージつきで書く。名前の形の検査と、もうある骨組みを書き換えないことは、今までどおり。
- `just`、`withDirective`、（指示に `responseWith { statusCode }` があれば）`withStatus` は、public static（手書きが、static に読み込む）。
- 名前のぶつかり（止まる）: シーンの名前（バックエンドのシーンと、入口のシーン）が、`Object` のメソッドの名前（`toString`、`equals`、`hashCode`、`getClass`、`notify`、`notifyAll`、`wait`、`clone`、`finalize`）と同じ（その場で書くクラスの中で、ぶつかる）。

### 6.5 振る舞いを書く場所（骨組み。`<Usecase>Behavior`）

```java
public final class BorrowBookBehavior {
  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public BorrowBookBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(入口の値_バックエンドは貸し出しを記録する raw) {
          // 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）
          // 次のシーン:
          //   return just(new BorrowBook.Basics.バックエンドは貸し出しを記録する(…));
          throw new NotImplementedYet("lending.borrowBook.endpoints.basics.バックエンドは貸し出しを記録する");
        }
      };

  // 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:
  //   // import example.library.domain.actors.ActorKind; を足す
  //   @Override
  //   public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() {
  //     if (actor.kind() == ActorKind.nobody) {
  //       return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));
  //     }
  //     return null;
  //   }
  public final Unauthorized unauthorized = new Unauthorized() {};

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
          // 次のシーン（条件を書いて、どれかへ進む）:
          //   return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));
          //   return just(new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(…));
          throw new NotImplementedYet("lending.borrowBook.basics.バックエンドは貸し出しを記録する");
        }
      };
}
```

- 何も継がない、final のクラス。空の口の束（`public record Deps() {}`）と、コンストラクタ `(Deps deps, Actor actor)`（`actorType` を書けば、その型）。
- クラスの javadoc に、注意を 1 つ書く: 欄の初期化は、コンストラクタの本体より先に走る。`deps` と `actor` は、メソッドの中で使う（欄の初期化の式の中で、じかに読むと null）。その場で書くクラスの中からは、外の `deps`、`actor`、クラスの助けのメソッドを使える。
- 欄は 3 つで、並びは、`endpoints`、`unauthorized`、`scenes`（コースで分けない）。入口の無いユースケースには、`endpoints` と `unauthorized` を、バックエンドのシーンの無いユースケースには、`scenes` を、書かない。どれも、その場で書くクラス（`new Endpoints() {…}`、`new Unauthorized() {}`、`new Scenes() {…}`）。`scenes` の中は、basics → alternatives、定義の順。欄の型（`Endpoints`、`Unauthorized`、`Scenes`）と、入口の値の読み手（`Endpoints.入口の値_<シーン>`）は、`<Usecase>Delegate` の入れ子の型を、読み込んで書く。`just` などは、static に読み込む。シーンの型は、いつも `<Usecase>.<コース>.<シーン>` と書く（コースの型を、読み込まない。シーンを作る式 `new <Usecase>.<コース>.<シーン>(…)` は、TypeScript の `scenario.<コース>.<シーン>(…)` と同じ形）。
- どのメソッドも `@Override` と、印（5 節）: シーンのメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.<コース>.<シーン>")`、入口のメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>")`（欄はコースで分けないが、印の文字は、コースつきのまま。実行の仕組みの `Usecase.pathOf`／`entryPathOf` の形で、TypeScript の印とも揃う）。権限の行き先には、印を置かない（書かなくてよいので）。
- **次のシーンを、注釈で書いておく**（ユーザーの決定。2026-12-17。TypeScript の雛形と同じ決まり。`scaffold-typescript.md` の 1 節）: シーンのメソッドの、印の行の前に、進む先を、コードの形の注釈で並べる（`// 次のシーン:` か `// 次のシーン（条件を書いて、どれかへ進む）:` のあとに、`//   return just(new <Usecase>.<コース>.<シーン>(…));`。行き先が値を受けなければ `()`）。進む先は、定義だけから。入口のメソッドは、入口のシーンそのものへ進むので、その 1 行。入口のメソッドには、その前に、入口の責務の注釈を 1 行書く: `// 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）`（`rules/java.md` の決まり 9）。
- **権限で断られたときの行き先の注釈**（TypeScript の雛形と同じ決まり。`scaffold-typescript.md` の 1 節）: `unauthorized` の欄の前に、入口のあるシーンのうち、定義の `static authorizations` の並びにあり、定義にゴールへの線があるものごとに、上書きの形を注釈で書く（候補は、そのシーンから進めるゴールの全部）。載せるものが無ければ、注釈は書かない（欄は、書く）。アクターの種別に `nobody` があれば、注釈を書くのは、入口のあるシーンのうち、`nobody` が始められないもの（中立の形の `authorizations.nobody` の並びに無いもの）が 1 つでもあるユースケースだけ（SPEC 8.7 節）。`nobody` が、どの入口も始められるユースケース（サインインなど）には、書かない（`new Unauthorized() {}` だけ。`nobody` が断られることが無い）。判定は、ユースケースごと（注釈に載せるシーンを、`nobody` が始められないものに絞りはしない）。注釈は、`rules/java.md` の決まり 11 の形: だれでもない人（`ActorKind.nobody`）が断られたときだけゴールを返し（`if (actor.kind() == ActorKind.nobody) { return just(…); }`）、ほかの種別は `return null;`。候補が 2 つ以上なら、`if` の中に `// 行き先のゴール（どれか）:` と並べる。`ActorKind` は注釈の中だけで使うので、読み込まない。見出しの次に `//   // import <basePackage>.domain.actors.ActorKind; を足す` の 1 行を置く。アクターの種別（中立の形の `actors.kinds`）に `nobody` が無いときは、だれでもない人の種別を決め打ちにせず、候補のゴールを返すだけの形に、`// ゴールを返すのは、だれでもない人が断られたときだけ。ほかは null（規約の決まり 11）` の 1 行を、メソッドの頭に添える（`import` の行は書かない）。道具は、メソッドの中身を見ない。
- **試験の骨組み**: 初めの入口のメソッドを直に呼ぶと `NotImplementedYet` になることを確かめる試験 1 つ（振る舞いを書くと落ちるので、そのときに本物の試験に書き換える）: `new <Usecase>Behavior(new <Usecase>Behavior.Deps(), null).endpoints.<シーン>(new Endpoints.入口の値_<シーン>(RawValues.empty()))`（アクターは null。骨組みは、アクターに触る前に投げる。`actorType` を書いても、同じ形）。入口がまだ無ければ、流せる所が無いことを注釈で言う。

### 6.6 振る舞いの表（`BehaviorDelegates`）と、ユースケースの一覧

- **`BehaviorDelegates`**（[registration-tables.md](registration-tables.md) の 6 節）: `Deps`（ドメインごとの入れ子の record。ユースケースごとに `<Usecase>Behavior.Deps`）は、今までどおり。`of(Deps deps)` が、実行の仕組みの `DelegateMap` を返す: `DelegateMap.builder().put(BorrowBook.FACTORY, () -> new BorrowBookDelegate(actor -> new BorrowBookBehavior(deps.lending().borrowBook(), actor))).….build()`。`Supplier` は、呼ばれるたびに、新しい `<Usecase>Delegate` を作る。ユースケースの依存の入れ忘れは、コンパイルで止まる（`Deps` の record の部品なので）。
- **ユースケースの一覧**（`UsecaseCatalog`）: 今までどおり（`Item(String domain, String usecase, boolean frontendOnly, List<Entry> entries)`、`Entry(Course course, String scene)`、`ALL`、`find(domain, usecase)`）。フロントの中だけのユースケースも載る。
- 書く所の形（プロダクトが、手で書く）: `DelegateMap delegateMap = BehaviorDelegates.of(deps); delegateMap.requireAll(R.FACTORIES);`、`usecase.set(delegateMap.get(usecase)).interactedBy(actor)`、外から来た名前は `R.FACTORIES.usecaseFrom(domain, usecase, course, sceneName, raw)`。

### 6.7 証拠の型（SPEC 8.7.1 節）

```java
// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json（evidences.MemberReadAccess）
package example.library.domain.models;

/** 会員を確かめた証拠（…） */
public sealed interface MemberReadAccess permits MemberEvidence.MemberReadAccessValue {
  MemberId memberId();
}
```

```java
package example.library.domain.models;

import io.github.robustive.NotImplementedYet;
import java.util.Objects;

/** 証拠の型（src/domain/models/memberEvidence.ts）の、実装と、作る関数（手で書く所。骨組みから書き始める）。… */
public final class MemberEvidence {

  private MemberEvidence() {}

  /** {@link MemberReadAccess} を作る（引数と中身は、プロダクトが書く。権限を確かめた所から呼ぶ） */
  public static MemberReadAccess memberReadAccessOf() {
    throw new NotImplementedYet("MemberEvidence.memberReadAccessOf");
  }

  /** {@link MemberReadAccess} の実装（作れるのは、このファイルの中だけ。コンストラクタは private のまま） */
  static final class MemberReadAccessValue implements MemberReadAccess {
    private final MemberId memberId;

    private MemberReadAccessValue(MemberId memberId) {
      this.memberId = memberId;
    }

    @Override
    public MemberId memberId() {
      return memberId;
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof MemberReadAccessValue that
          && Objects.equals(this.memberId, that.memberId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(memberId);
    }

    @Override
    public String toString() {
      return "MemberReadAccess[memberId=" + memberId + "]";
    }
  }
}
```

- **interface**（道具が持つ層。毎回）: 証拠の型ごとに 1 つ。`public sealed interface <型> extends <じかの親…（名前の順）> permits <じかの子の interface…（名前の順）>, <手書きのクラス>.<型>Value`。じかの子の interface は、生成物の子（じかの親にこの型を持つ証拠の型）と、手書きの子（下）を合わせて、`permits` に書く名前の順（同じ名前は 1 度だけ）。`<型>Value` は、いつも終わり。1 行に収まらなければ、`extends` と `permits` の前で折る（字下げ 4）。メソッドは、親に無い項目ごと（項目の型の出し方は、record の部品と同じ。`null` を許すか省ける項目は、箱の型。`@Omittable` は付けない）。名前の無い入れ子の型は、interface の中の入れ子の型（`<型>.<項目の頭を大文字に>`）。中身が無ければ `{}`。説明は、`$defs` の説明。`$defs` の物から、record は作らない。
- **手書きの子**（シーンに出ない証拠。SPEC 8.7.1 節）: 手書きの `<base>.domain.models` のフォルダ（`domainMain` の下。じかのファイルだけ）の `.java` に宣言された interface のうち、ファイルの頭のものと、クラスか interface のじかの中のもの（1 段。record、enum の中と、2 段より深いものは、見ない）で、`extends` に、道具の作る証拠の名前（`<型>` か、`<base>.domain.models.<型>`）を書いたもの。`permits` に書く名前は、ファイルの頭のものは `<名前>`、クラスの中のものは `<外のクラス>.<名前>`。
  - 読み方: 構文木は作らず、5 節の「まだ書いていない印」と同じ字句の分け方で読む（注釈と文字のリテラルの中は、読まない）。波括弧の深さで、頭とじかの中を見分ける。`extends` は、型の引数（`<…>`）を除いて、`,` で区切った名前を、書いたとおりに比べる（別のパッケージの同じ名前 `other.<型>` は、拾わない）。注釈の型（`@interface`）は、数えない。
  - 形は見ない（`sealed` か、`non-sealed` か、`permits` があるかは、人が書く。Java のコンパイルが見る）。中立の形には、載せない（TypeScript だけから作る）。
  - 例（見本の `MemberEvidence.java` に、`MemberWriteAccess extends MemberReadAccess` を手で書いたとき）: `public sealed interface MemberReadAccess`（改行）`    permits MemberEvidence.MemberWriteAccess, MemberEvidence.MemberReadAccessValue {`。
  - 例（TypeScript に書かない `AccountWriteAccess` を、手書きの子にしたとき）:

    ```java
    // 手書き（AccountEvidence.java の中）。TypeScript には、書かない
    public sealed interface AccountWriteAccess extends AccountReadAccess
        permits AccountWriteAccessValue {}

    // 道具が作る（AccountReadAccess は、シーンに出るので、TypeScript にある）
    public sealed interface AccountReadAccess
        permits AccountEvidence.AccountWriteAccess, AccountEvidence.AccountReadAccessValue { … }
    ```

  - 親も子もシーンに出ない証拠は、道具と関わらない（TypeScript に書かず、Java に、interface ごと手で書く。sealed と、private のコンストラクタも、人が書く）。
  - 手書きの子を足したあと、`scaffold` を流す前は、`check` が、ほかの生成物と同じに `differs: <interface の道>` と言って、1（5 節）。
- **手書きのクラス**（骨組み。無いときだけ）: 定義のファイルごとに 1 つ（中立の形の `holder`）。中の並びは、証拠の型の名前の順。private のコンストラクタ。証拠の型ごとに、作る関数のガワ `public static <型> <型の名前の頭を小文字に>Of()`（印は `throw new NotImplementedYet("<手書きのクラス>.<作る関数>")`）と、実装 `static final class <型>Value implements <型>`（項目の private final のフィールド、private のコンストラクタ、項目ごとの `@Override` のメソッド、`equals`、`hashCode`、`toString`。項目は、親の項目も含めて全部。並びは `$defs` の物の順）。
  - `equals`、`hashCode`、`toString`（SPEC 8.7.1 節。record と同じ比べ方）: `equals` は `return other instanceof <型>Value that && Objects.equals(this.<項目>, that.<項目>) && …;`（実装は final なので、`instanceof` が「同じクラス」。自分の項目に `this.` を付けて、引数 `other` と同じ名前の項目でも取り違えない）。`hashCode` は `return Objects.hash(<項目>, …);`。`toString` は `return "<型>[<項目>=" + <項目> + ", <項目>=" + <項目> + "]";`（型の名前は、証拠の interface の名前）。項目の無い証拠は、`return other instanceof <型>Value;`、`return 0;`（record と同じ）、`return "<型>[]";`。1 行に収まらなければ、`&&` と `+` の前で折る（字下げ 4。google-java-format の形）。`Objects.hash` の並びは、呼び出しの折り返し（`wrapCall`）。`java.util.Objects` は、項目のある証拠があるときだけ読み込む。手書きの所なので、定義に項目を足したときは、人が直す（忘れても、Java のコンパイルは通る。道具は、見ない）。
  - 印の文字は、振る舞いの印（`<ドメイン>.<ユースケース>.<コース>.<シーン>`）と別の形にした。シーンの道でないので、`check` の「まだ書いていない」は、数えない（`check` が読むのは、`implementationMain` だけ）。
  - 作れるのは、このファイルの中だけ（`permits` と、private のコンストラクタ）。定義に項目を足すと、interface が変わり、古い手書きのクラスは、Java のコンパイルが止める。
- **足りない実装**: もうある手書きのクラスに、`<型>Value` の宣言が無ければ、`scaffold` が言う（4.3）。足す形は、骨組みの実装と同じ（`equals`、`hashCode`、`toString` を含む）。項目があれば、もうあるファイルに `import` が無いかもしれないので、形の頭に `// import java.util.Objects; が要る` の 1 行を添える。手書きのクラスのファイルが無ければ、`check` が言って 1（5 節）。
- シーンの値・指示の record の部品の型に、証拠の interface が出る（`<base>.domain.models.<型>` を読み込む）。

## 7. 試作（robustive-java-poc）から変えた所

[decisions/031](../decisions/031-scaffold-java.md) の「試作から変える所」のとおり。作りで決めた細かい所（案）:

- 中立の形の版は、リリースまで 1（3 節）。試作の版 3 からは、形を変えたが、版の数は 1 にした。
- 印の文字は、試作と同じ `<ドメイン>.<ユースケース>.<コース>.<シーン>`、入口は `….endpoints.<コース>.<シーン>`（実行の仕組みの道の形。TypeScript の印も、この形に揃えた。decisions/033）。一度、TypeScript の印に揃えて `<ドメイン>.<ユースケース>/<シーン>` にしたが、入口のメソッドとシーンのメソッドが同じ文字になるので、戻した。
- 実行の仕組みが、試作の `java/robustive` から robustive-java に変わった（decisions/033）。試作の `Choreography`、名前の組の `Usecase`、入口の登録（`BehaviorRegistry`）、口の束（`BehaviorDependencies`）、シーンの型の定数 `USECASE`、プロダクトのアクターの型（`<basePackage>.domain.actors.Actor`）は、使わない。`R`、コースの型を足した。
- 生成物の頭の注釈と、javadoc の中の、試作の決定の番号（`D-36` など）を外した。
- 試験の骨組みの読み込みは、使うものだけにした（入口が無いとき、使わない型を読み込まない）。
- 3 つの命令（`contract:generate`／`check`／`unwritten`）は、`scaffold` と `check` に入れた。`unwritten`（印があれば 1）は、`check` の一覧と `--strict` に置き換えた。
