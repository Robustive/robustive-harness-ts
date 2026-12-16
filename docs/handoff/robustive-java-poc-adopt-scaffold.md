# 指示書: 試作（robustive-java-poc）で、robustive-harness-ts の `scaffold` と `check` を使う

最終更新: 2026-12-17（置き換えの結果を受けて、設定の例の `source` に画面のフォルダを足し、`rules.paths` と、手順 7 の注意を書いた）

- 宛先: robustive-java-poc（フロントが TypeScript、バックエンドが Java の試作）のセッション
- 出どころ: robustive-harness-ts（ユーザーの手元では、試作の隣の `robustive-d/`。`git@github.com:Robustive/robustive-harness-ts.git` の main）
- 前提: 試作は、実行の仕組みを robustive-java に差し替えてある（試作の `8b29a36`。SPEC 6.13 節、D-46）。この文書は、その状態から、**自分の生成の道具（`tools/scene-contract`）と、手で書いた `R`・コースの型を、この道具の生成物に置き換える**手順
- 正: 命令と設定は、この道具の `README.ja.md`（「scaffold（バックエンドが Java）」「設定のファイル」「シーンの名前の書き方」の節）。雛形の細かい所は `docs/specifications/scaffold-java.md`。Java の読み方は `docs/specifications/reading-java.md`。雛形の実物は `examples/app-java/`。この文書と食い違ったら、そちらが正
- **この道具は、試作そのものに、今の版を流したことが無い**（6 節）。止まった所、合わない所は、試作の側で回避せずに、ユーザーを通して知らせてほしい（7 節）

## 1. 何が変わるか

| もの | 今（試作） | 置き換えたあと |
| --- | --- | --- |
| 定義 → 中立の形 → Java | `yarn contract:generate`（`tools/scene-contract`） | `robustive scaffold` |
| 生成物が古くないか | `yarn contract:check` | `robustive check`（図の比べも、一緒に行う） |
| まだ書いていない印 | `yarn contract:unwritten` | `robustive check` の一覧（落とすのは `--strict` だけ） |
| `R`、コースの型、`Delegates` | 手で書く（`application`） | **道具が作る**（`domain` の生成物） |
| 図 | 無い | `robustive visualize`（初めて）／`update`（作り直す）。TypeScript の線と、Java の振る舞いから読んだ線を、足し合わせる |
| 書き方の決まり | 試作の `.claude/rules/java.md` の「振る舞いの書き方」 | `robustive rules sync` が写す `.claude/rules/robustive-java.md` と `robustive-typescript.md` |

## 2. 入れ方

まだ npm に出していない。隣のフォルダで作って、直に流す。

```bash
cd ../robustive-d && yarn install && yarn build      # dist/cli.js ができる
cd ../robustive-java-poc
node ../robustive-d/dist/cli.js <命令>                # 以下、これを robustive <命令> と書く
```

- 設定のファイル（`robustive.config.ts`）の `import { defineConfig } from "robustive-harness-ts"` は、パッケージが入っていなくても、道具が読める（読み込む前に、差し込みに置き換える）。ただし、試作の型の検査（`tsc`）と lint は、この import を解けない。設定のファイルを、検査の対象から外すか、`package.json` に、隣のフォルダを指す依存（yarn の `portal:` か `link:`）を足す。**どちらも、試作では試していない。**
- `package.json` のスクリプトは、決まった名前にする（この道具の SPEC 1.1 節）: `"gen:code": "robustive scaffold"`、`"gen:diagram": "robustive visualize"`。

## 3. 設定のファイル

試作の根に `robustive.config.ts` を置く。Java の道の既定は、試作の作りに合わせてあるので、書くのは少ない。

```ts
import { defineConfig } from "robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases", // 直下のフォルダが、ドメイン
  source: ["src/implementation", "src/presentation"], // 図のために読む TypeScript（振る舞いと、画面）。画面のフォルダが無いと、「呼び出し箇所の無い操作」になる
  rules: { paths: { typescript: ["src/**/*.ts", "src/**/*.tsx"], java: ["java/**/*.java"] } }, // 規約の写しの頭の paths:（触ったときだけ読み込まれる。書かなければ、いつも読み込まれる）
  project: "tsconfig.test.json", // 引数の型を、型の検査器で辿る（code.backend が "java" なら必須）。定義と behavior を含む tsconfig を指す
  out: "diagrams", // 図と目次の置き場
  subjects: { actors: ["ChatMaster"] }, // 既定の主語（ユーザ、サービス、フロントエンド、バックエンド）に足すもの
  code: {
    backend: "java",
    tests: { frontend: false }, // フロントの試験の骨組み（it.todo だけ）を、作らない（試験を、主題ごとのファイルに書いているので）
    java: { actorType: "prototype.domain.actors.Actor" } // 枠が、アクターをこの型に狭めて、手書きのメソッドに渡す
    // basePackage: "prototype"、runtimePackage: "io.github.robustive" などは、既定のまま
  }
})
```

- 試作の `tsconfig.json` は、参照の束（`files: []`）なので、型を辿れない。`project` には、`src/domain` と `src/implementation/shared/behaviors` を、型まで辿れる tsconfig を指す。試作の写しでは、`tsconfig.test.json` で辿れた（2026-12-17 に確かめた）。
- 定義の置き場の既定: `src/domain/usecases/index.ts`（`requirements`）、`src/domain/usecases/directive.ts`、`src/domain/actors/usecaseAuthorization.ts`（`ActorKind`、`USECASE_AUTHORIZATION`）、`src/implementation/shared/behaviors/<ドメイン>/<ユースケース>.behavior.ts`（入口の型）。試作と同じ。
- 欄の一覧は `README.ja.md` の「設定のファイル」。

## 4. 先に直すこと（直さないと、`scaffold` が止まる）

### 4.0 Robustive-ts は 1.3.0 以上で、定義は値で書く形

この道具は、**値で書く定義だけを読む**（Robustive-ts 1.3.0 からの形。2026-12-17 のユーザーの決定。この道具の SPEC 4.1 節）。型で書く形（`type XxxScenes = { basics: … }`）のファイルは、直し方を言って、1 で止まる。

```ts
export const PostMessageScenes = {
  basics: { ユーザは発言を送る: withValues<{ body: string }>(), … },
  alternatives: empty,
  goals: { … }
} satisfies Scenes
export type PostMessageScenes = typeof PostMessageScenes

export class PostMessageScenario extends Scenario<PostMessageScenes, ResponseDirective> {
  static readonly scenes = PostMessageScenes
}
```

- ユースケースの一覧（`src/domain/usecases/index.ts` の `requirements`）は、`postMessage: PostMessageScenario`（`Scenario` を継ぐクラス）の形だけを読む。前の形（`Scenario<PostMessageScenes, ResponseDirective>` を直に書く）は、止まる。
- 試作は、Robustive-ts を 1.4.0 に上げている途中（2026-12-17 に見た、作業中の状態）。その状態の写しで `scaffold` を流すと、定義と一覧を読めて、4.1 節の誤り（主語が `システム` の 61 件と、その続きの「入口が、動く側を決められないシーンにある」の 14 件）で止まった。ここまでは、見込みどおり。

### 4.1 `システムは` を、`バックエンドは`／`フロントエンドは` に直す

この道具は、**シーンが動く側を、名前の主語で決める**（ユーザーの決定）。`システムは…` のシーンは、goals を含めて、どのコースでも誤りで、`scaffold` は、全部を集めて言って、何も書かずに 1 で終わる。試作の定義には、`システムは` の行が、約 60 ある。

| 主語 | 動く側 |
| --- | --- |
| `バックエンドは` | バックエンド（Java の枠に出す） |
| `フロントエンドは` | フロント |
| `ユーザは` | フロント（入口を書くと、誤り） |
| ほかのアクター（`サービスは`、`ChatMasterは` など。設定の `subjects.actors`） | **入口があればバックエンド**（そのシーン自身が入口）、無ければフロント |
| `システムは`、一覧に無い主語 | 誤り |

- basics と alternatives のシーンは、今の中立の形（`contract/scenes.json`。版 3）の `side` が、そのまま答えになる（`backend` → `バックエンドは`、`frontend` で主語が `システム` → `フロントエンドは`）。
- goals は、側を持たないが、主語は見る。画面に出すものは `フロントエンドは…`、バックエンドが返して終わるもの（タイマーなどから始まる流れ）は `バックエンドは…を返す` のように書く。
- 名前を変えると、TypeScript の Scenes、behavior、choreography、画面の呼び出し、試験、Java のシーンの record の名前、手で書いた Java の振る舞いと試験、URL の道（シーンの名前を含む）が、全部変わる。**外から見える答えの `scene` の文字も変わる**（試作の「答えは、変えない」の決まりに触れる。比べる試験の期待を、どう扱うかは、試作の側で、ユーザーに確かめる）。
- 入口を書けるのは、`バックエンドは` のシーンと、`ユーザ` のほかのアクターのシーンだけ。
- 試作の `未認証ユーザ` を、シーンの主語に使っているなら、`subjects.actors` に足す（今の定義には、見当たらなかった）。

### 4.2 道具が読まなくなるもの

- アクターの呼び名の表（`ACTOR_SCENE_NAMES`）は、読まない。主語は、設定の `subjects` で足す。
- 注記 `@frontend` は、読まない。
- 中立の形の版は 4（`sceneName` が無い。`frontendOnly` は「バックエンドのシーンが無い」の意味。`endpoints` に null を許す）。版 3 のファイルは、`scaffold` が書き直す。

## 5. 手順

段ごとに、試作の検査（`yarn typecheck`、`yarn test`、`yarn java:check`、`yarn compare:test`）を流す。

1. **名前を直す**（4.1 節）。まだ、試作の道具（`yarn contract:generate`）で作り直して、全部の検査が通る状態にする（道具を替える前に、名前の変更だけを片付ける）。
2. **設定のファイルを置く**（3 節）。
3. **手で書いた `R` と、コースの型を、消す**（`java/application/src/main/java/prototype/application/R.java`、`…/behaviors/<ドメイン>/<Usecase>Courses.java`）。道具は、`prototype.domain.usecases.R` と `prototype.domain.usecases.<ドメイン>.<Usecase>Courses` を、`java/domain/src/generated/java` に作る。 → **直した**（2026-12-17。ユーザーの決定）。設定の `code.java.actorType` を書けば、枠が狭めて渡す（違う型なら `IllegalStateException`）。そちらの写しで、作った枠と、手書きの振る舞い 15 個が、合わせてコンパイルできた。
4. **`robustive scaffold` を流す。** → **直した**（2026-12-17。ユーザーの決定）。枠の `authorize` は final。
   - 止まったら（Java に直せない型、名前の問題、主語）、言われた所を直す。
   - 道具が持つ層（生成のフォルダ）は、毎回、上書きされ、道具が作らないファイルは、消える。手で書く層（`<Usecase>Behavior`、`<Usecase>BehaviorTest`）は、**もうあれば、変えない**。
   - TypeScript の側は、無いファイル（behavior、フロントの choreography、フロントの試験）だけを作る。試作に、もう全部あれば、何も作らない。置き場が違えば、設定の `code` の欄（`behaviors`、`frontendChoreographies`、`tests`）で合わせる。**思わぬ所にファイルができたら、消して、欄を直す。**
5. **手で書いた Java を、新しい枠に合わせる**（下の表）。
6. **配線と、HTTP の層を直す**: `R` の import、`R.Delegates` の作り方（入れ子）。
7. **`tools/scene-contract` と、`contract:*` のスクリプトを外す。** CI の `contract:check` と `contract:unwritten` を、`robustive check --strict` に替える。**`check --strict` は、図が無いと 1 になる**ので、CI に入れるのは、手順 9 で図を作ってコミットするのと、同じ段にする。
8. **規約を写す**: `robustive rules sync`。試作の `.claude/rules/java.md` の「振る舞いの書き方」は、`robustive-java.md` に任せて、外す（重ねて持たない）。
9. **図を作る**: `robustive visualize`。読めなかった式、呼び出し箇所の無い操作が出たら、規約（`robustive-java.md`、`robustive-typescript.md`）に沿って、コードを直す（読み手を広げない）。図と目次（`diagrams/`）と、中立の形（`contract/scenes.json`）は、コミットする。
10. **`robustive check`** が 0 になるのを確かめる。

### 5.1 道具の生成物と、今の試作の違い

| 所 | 今の試作 | 道具の生成物 | 直す所 |
| --- | --- | --- | --- |
| `R`、コースの型の置き場 | `prototype.application`（手書き） | `prototype.domain.usecases`（生成） | import |
| `R.Requirements`、`R.Delegates` | 平ら（`messaging_postMessage`） | **ドメインごとに入れ子**: `new R.Delegates(new R.Delegates.Messaging(() -> …, …), …)`、`R.Requirements.plain().withMessaging(m -> m.withPostMessage(…))` | 配線 |
| `usecaseFrom`（名前と生の値から） | 実行の仕組みの口（`Optional<Usecase<?, ?>>`。指示を `instanceof ResponseDirective` で確かめる） | **`R` の、型の付いた口**: `r.usecaseFrom(domain, usecase, course, sceneName, raw, delegates)` が `Optional<Usecase<?, ResponseDirective>>` を返す（`R.Delegates` を渡すと、こちらが選ばれる）。`R.Delegates` は、ただの record（実行の仕組みの `DelegateProvider` と、型の無い口は、robustive-java の `819981d` で消えた） | HTTP の層（`instanceof` を外せる） |
| `R` に載るユースケース | 全部（フロントの中だけのものも。手書きの `FrontendOnlyDelegate`） | **全部**（2026-12-17 から）。フロントの中だけのユースケースは、道具が作る `FrontendOnlyDelegate`（`R` と同じパッケージ。権限だけを確かめ、入口を持たない）を、`usecaseFrom` が渡す。`R.Delegates` と `R.Requirements` に欄は無く、コースの型も無い | 手書きの `FrontendOnlyDelegate` を消す |
| `R` のコンストラクタ | 歩数の上限と、時計を渡している | `R()` と `R(Requirements)` だけ（上限 1,000、系の時計） | 7 節の 2 |
| コースの型のメソッド | シーンを、引数で受ける | **値を受けて、中でシーンを作る**（robustive-java の見本と同じ） | 呼んでいる所があれば |
| 枠のシーンのメソッドの `Actor` | プロダクトの `prototype.domain.actors.Actor`（枠が `productActor(…)` で狭める） | **実行の仕組みの `io.github.robustive.Actor`**（手で書く側が、`instanceof` で狭める） | 全部の振る舞い。7 節の 3 |
| 枠の `authorize` | final | final でない（中身は同じ: `actor.isAuthorizedTo(domain, usecase)`） | 7 節の 4 |
| 枠の `entry` の引き方 | コース → シーンの、入れ子の `switch` | `course + "/" + sceneName` の `switch`（動きは同じ） | — |
| 印の文字 | 試作の形 | シーンは `<ドメイン>.<ユースケース>.<コース>.<シーン>`、入口は `<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>`（`Usecase.pathOf`／`entryPathOf` と同じ）。TypeScript は `throw new Error("NotImplementedYet: <ドメイン>.<ユースケース>.<コース>.<シーン>")` | 残っている骨組みがあれば |
| `UsecaseCatalog` | 文字の `domain`、`usecase` | 同じ考え（`Item(String domain, String usecase, boolean frontendOnly, List<Entry> entries)`）。項目の名前と順は、作り直したもので確かめる | 使っている所 |
| `UsecaseAuthorization` | — | `isAllowed(ActorKind kind, String domain, String usecase)` | 使っている所 |
| 骨組みのコンストラクタ | — | 口の束（`Deps`）だけ（もうある振る舞いは、変えない） | — |
| 生成物の頭の注釈 | 試作の文 | `// 生成物。手で直さない（robustive scaffold で作り直す）。定義: …` | — |

## 6. 確かめたこと、確かめていないこと

- **確かめた**（この道具の見本 `examples/app-java/` で）: 定義 → `scaffold` → Java に書き入れる → 図 → `check`。作った Java を、robustive-java のソースと合わせて、JDK 25 の `javac` でコンパイルして、誤り 0。見本の試験（JUnit。入口から `R.usecaseFrom(…, delegates)` で流す形と、`R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値).set(behavior)` で流す形）が通る。ドメインが 2 つの `R` も、コンパイルが通る。
- **前の版で確かめた**（実行の仕組みを差し替える前の形）: 試作の定義の写し（`システムは` を `バックエンドは` に直したもの）に流し、Java の 80 ファイルが、決めた違いのほかは、試作の道具の出力と同じ。試作の Java の振る舞いに、読み手を流すと、ユースケース 17 のうち 15 に線が出て、読めなかった式は 0。
- **確かめていない**: 今の版を、試作に流すこと。Gradle でのビルド（`javac` を直に流しただけ）。Spotless／google-java-format を、骨組みに流すこと。試作の `tsconfig` の作りで、`project` が辿れること。試作の TypeScript の置き場が、`code` の既定と合うこと。

## 7. 知らせてほしいこと（試作の側で回避しない）

この道具の今の形と、試作の決めが、食い違う所。困る・困らないを、ユーザーを通して知らせてほしい（この道具の側で、ユーザーと決める）。

1. **フロントの中だけのユースケースが、`R` に無い。** → **載せた**（2026-12-17。ユーザーの決定。そちらの知らせを受けて）。道具の `R` が登録し、`usecaseFrom` が、道具の作る `FrontendOnlyDelegate` を渡す。見本（`catalog.searchBooks`）で、権限の無いアクターは `NotAuthorized`、権限があれば `NoSuchScene`、`Scenario#complete` は、どちらでも 1 回呼ばれるのを、確かめた。完了のログを `Scenario` の作り方（`R.Requirements`）で差し込んでいるなら、フロントの中だけのユースケースには欄が無い（素の `Scenario::new`）ので、知らせてほしい。
2. **`R` に、歩数の上限と、時計を渡せない。** `Robustive(int stepLimit, InstantSource clock)` を呼ぶコンストラクタが、生成物に要るか。
3. **枠が、アクターを、プロダクトの型に狭めない。** 試作の枠は、`productActor(…)` で狭めて、シーンごとのメソッドに、プロダクトの `Actor`（sealed）を渡している。道具の枠は、実行の仕組みの `Actor` のまま渡す。設定で、プロダクトのアクターの型を指せる形が要るか。
4. **枠の `authorize` が、final でない。** 権限 → 入口 → 本体の順を、手書きの側で崩せないように、final にするほうがよいか。
5. **コースの型のメソッドが、値を受けて、シーンを作る。** 試作の決まり「シーンを作るのは、振る舞いのクラスの中だけ」は、手で書く層の決まりとして読み、生成物は別、と考えている（図の読み手は、生成のフォルダを読まない）。困る所があるか。
6. **主語の書き換え**（4.1 節）で、外から見える `scene` の文字が変わること。
7. `scaffold`、`check`、`visualize` が止まった所、読めなかった式、作った Java がコンパイルできなかった所（誤りの文と、定義の該当の所）。

返事は、試作の `docs/handoff/` に置いて、ユーザーに伝えてほしい。
