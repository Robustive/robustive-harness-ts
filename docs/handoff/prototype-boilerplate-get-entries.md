# 指示書: 読むだけの入口を GET で呼べるようにする（prototype-boilerplate 向け）

最終更新: 2026-12-15（初めて書いた）

- 宛先: prototype-boilerplate（以下 pb）のリポジトリで作業するエージェント
- 出した所: robustive-harness-ts のセッション（`gen:code` の設計の途中で出た話）
- 読んだ pb のコード: 2026-12-15 の時点の作業フォルダ。道と行は、その時点のもの。始める前に、今のコードで確かめ直す

## 1. 頼むこと

Usecase API は、今、すべて POST。**読むだけの入口を、GET で呼べるようにする。** ねらいは、HTTP のキャッシュ（ブラウザ、CDN）を使えるようにすること。

進め方は、pb の `CLAUDE.md` に従う（仕様が先、実装は後。SPEC に無い判断は、ユーザーに確かめる）。この文書は、仕様の案と、決める点の一覧。**4 節の「決める点」を、ユーザーに確かめてから、SPEC に書き、実装に入る。** 3 節は案であり、決定ではない。

## 2. 背景

### 2.1 今の形（読んで確かめたこと）

| 所 | 今の形 |
| --- | --- |
| フロントの口 `src/implementation/frontend-shared/handOverToBackend.ts` | `method: "POST"` に決め打ち。本文は、入口の値と `meta: { id }`（シナリオの id。毎回違う） |
| 差し込み口の型 `frontend-shared/platform.ts` の `BackendRequest` | `method: "POST"`、`body: string` |
| 入口のガード `backend/usecaseApi/usecaseGuard.ts` | POST でなければ 405（`Allow: POST`）。そのあと、同じ出どころ（`Origin` が無ければ通す）、`Content-Type` が JSON、本文の大きさ、名前の確かめ |
| 応答 `usecaseGuard.ts` の `jsonResponse` | いつも `Cache-Control: no-store`、`X-Content-Type-Options: nosniff` |
| 入口の定義 `shared/endpoints.ts` | 型（`Endpoints<Z, E>`）と、`entryFactory`（Proxy。実行時には、シーンの一覧を持たない）。メソッドの考えは無い |
| 呼ぶ側 | `frontend.handOverToBackend(actor, endpoints.basics.<入口>(値), scenario)`。引数は 3 つ |
| CSRF の守り（SPEC の 3.8 の辺り） | クッキーの `SameSite=Lax` と、入口での出どころの確かめ（Usecase API は POST だけ） |

### 2.2 全部 POST にしてある理由

CSRF の守り。`SameSite=Lax` は、よそのサイトからの GET の遷移には、クッキーを付ける。GET で呼べるシーンが状態を変えると、穴になる。Inspector では、脆弱性の診断の指摘（状態を変えるシーンを POST に限る）を受けて、全部を POST にした。pb は、その形を引き継いでいる。

Inspector の前の形は、呼ぶ側が、呼ぶたびに `{ method: HttpMethod.GET }` を選べた。「GET で呼べるのは、読むだけのシーン」を、型も検査も確かめていなかった。**今回は、この形に戻さない。**

### 2.3 GET にするだけでは、キャッシュは効かない

- シナリオの id（`meta.id`）を URL に載せると、URL が毎回変わる。
- サインインした人ごとの応答は、共有のキャッシュ（CDN）に載せられない。
- 今の応答は、いつも `no-store`。
- 値を URL に載せると、アクセスログ、取り次ぎ、履歴に残る。

なので、「GET で受ける」だけでなく、**URL の形、id の運び方、キャッシュの印、読むだけの保証**を、合わせて決める。

## 3. 仕様の案

### 3.1 守ること（案の芯。変えるなら、理由をユーザーに伝える）

1. **メソッドは、入口の定義で決める。呼ぶ側の引数にしない。** 呼ぶ側（`handOverToBackend` の 3 つの引数）は、変えない。フロントの口と、バックエンドのガードが、同じ 1 つの定義から、メソッドを決める。食い違いは、型か試験で止まる。
2. **既定は POST。** 何も書かなければ、今までどおり。今ある入口は、変わらない。
3. **入口 1 つに、メソッドは 1 つ。** GET と言った入口は、GET だけを受ける（POST は 405、`Allow: GET`）。POST の入口は、今までどおり、POST だけ。
4. **GET の入口は、読むだけ。** これを、約束の文だけでなく、機械で確かめる（3.4）。
5. **GET の応答も、既定は `no-store`。** キャッシュは、入口ごとに、はっきり言ったときだけ（3.5）。`Cache-Control` の無い GET の応答は、ブラウザや取り次ぎが、勝手に持つことがあるので、付け忘れを作らない。
6. **人によらない応答だけを、共有のキャッシュ（`public`）に載せる。** これも、機械で保証する（3.5）。
7. **定義は、コードを実行せずに読める形で書く。** 入口の定義のそば（behavior のファイル）に、リテラルで書く。計算で作らない。robustive-harness-ts（図と、雛形の生成）が、同じ定義を、構文から読むため（6 節）。

### 3.2 入口の定義の書き方（案）

Robustive-ts 1.2.0 は、実行時にシーンの一覧を持たない。型の印だけでは、フロントの口もガードも、実行時にメソッドを知れない。**実行時の値が、1 つ要る。**

案 A（すすめ）: 入口の取り決めの隣に、読むだけの入口の表を、値で書く。型が、取り決め `E` と突き合わせる。

```ts
export type ViewPublicProfileEndpoints = Endpoints<ViewPublicProfileScenes, {
  [EB.システムは公開のプロフィールを取得する]: { accountId: string }
}>

/** 読むだけの入口（GET）。書いていない入口は POST */
export const viewPublicProfileReads = {
  basics: {
    [EB.システムは公開のプロフィールを取得する]: { cache: { scope: "public", maxAgeSeconds: 60 } }
  }
} as const satisfies ReadEntries<ViewPublicProfileScenes, ViewPublicProfileEndpoints>

const endpoints = entryFactory<ViewPublicProfileScenes, ViewPublicProfileEndpoints>(viewPublicProfileReads)
```

- `entryFactory` に渡すと、作った入口（`EntryContext`）が、メソッドを持つ（値の中に混ぜない。本文や URL に漏れない持ち方にする）。フロントの口は、そこから読む。
- バックエンドは、同じ表を、behavior の返り値（`endpoints` の隣）か、choreography の表から引く。
- GET の入口の値の型を、URL に載せられる形に絞る（3.3）。型で止める。

案 B: 入口の関数を包む（`endpoints: { basics: { [EB.x]: readable({ cache: … }, async (raw) => …) } }`）。バックエンドは、実行時に分かる。フロントは、behavior を作ってから `endpoints` を見る要があり、`entryFactory` の作りと、順が合いにくい。

案 C: `Endpoints` の型だけに印を付け（`Readable<{…}>`）、実行時の表は、型から生成する。生成の段が要る。

どれにするかは、4 節の 1。

### 3.3 URL と、値の運び方

- 道は、今のまま（`/api/domain/:domain/usecase/:usecase/course/:course/scene/:scene`）。値は、クエリに載せる。
- **URL が、同じ値なら、いつも同じ文字になること**（鍵の順を決める。空の値の扱いを決める）。キャッシュの鍵になるため。
- **シナリオの id は、URL に載せない。** ヘッダ（例: `X-Scenario-Id`）で運ぶ。無ければ、今と同じく、サーバが作る。
- 値の載せ方は、2 つの案:
  - (a) 値ごとのクエリ（`?accountId=…`）。読みやすい。値は、全部、文字で届く（入口の関数が、文字から確かめる。`RawOf` は `unknown` なので、型は変わらない）。入れ子の値は、載せない（型で、平らな文字・数・真偽に絞る）。
  - (b) 1 つのクエリに、JSON（`?q=<符号にした JSON>`）。型が、POST の本文と同じに届く。URL が読みにくく、鍵の順を、必ず揃える要がある。
- URL の長さに、上限を置く（超えたら 414）。長い値を取る入口は、POST のままにする。
- **URL に載せてはいけない値**（トークン、パスワード、nonce、メールアドレスなどの、人の情報）を取る入口は、GET にしない。決まりとして規約に書き、できれば型か試験で止める（例: 値の名前の一覧、ブランドの型）。
- GET には、本文が無い。ガードの、`Content-Type` と本文の確かめは、POST の入口だけに掛ける。

### 3.4 読むだけの保証と、CSRF

GET の入口には、今の守り（出どころの確かめ）が、そのままは効かない。ブラウザは、同じ出どころの GET に、`Origin` を付けないことがあり、よそのサイトからの遷移や `<img>` にも、付けない。だから、**GET の入口は、呼ばれても何も変わらない**ことを、守りの中心にする。

確かめ方の案（重ねて使う）:

1. **応答の指示を絞る。** GET の入口から始めたシナリオが、状態を変える指示（`startSession`、`endSession`、`startDeviceSession`、`continueDeviceSession`）を返したら、応答にせず、500 にする（試験で見つかる）。`DEVICE_ONLY_USECASES` のユースケースは、GET にできない。
2. **書けない口で流す。** GET の入口から始めたシナリオは、読むだけのトランザクション（PostgreSQL の `READ ONLY`）で流す。書き込みは、DB が断る。DB の外への書き込み（通知、外のサービス、リアルタイムの配り）の口は、GET の流れでは、呼べない口（今の `notImplemented` と同じ考え）に差し替えられるかを、調べる。
3. **`Sec-Fetch-Site` を見る。** ブラウザが付けていて、`same-origin`（と、決めるなら `none`）でなければ、断る。付けていない要求（スマホのアプリ、古いブラウザ）は、通す。
4. **要求を受けたことで起きる、ほかの書き込みを洗う。** アクターを決める所（`resolveActor`）が、セッションの期限を延ばす、クッキーを置き直す、などをしていないか。回数の制限の数え上げは、書き込みだが、害が無いので、そのままでよいか。
5. 応答は、今までどおり、JSON の物（配列を、いちばん外に出さない）と `nosniff`。

どこまで入れるかは、4 節の 3。

### 3.5 キャッシュの印

入口ごとに、次のどれかを言う（言わなければ、`no-store`）。

| 言い方（案） | 応答のヘッダ | 条件 |
| --- | --- | --- |
| 言わない | `Cache-Control: no-store` | — |
| `scope: "private"` | `Cache-Control: private, max-age=<秒>`、`Vary: Cookie, Authorization` | その人のブラウザだけが持つ |
| `scope: "public"` | `Cache-Control: public, max-age=<秒>`（CDN 向けに `s-maxage` を分けるかは、決める） | **だれでもない人（`Nobody`）として流す** |

- **`public` の入口は、クッキーもトークンも見ずに、だれでもない人として流す。** こうすると、応答が、人によって変わることが、作りの上で、起きない。権限の表（`USECASE_AUTHORIZATION`）で、`nobody: true` のユースケースだけが、`public` を言える（型か試験で止める）。
- `public` の応答には、`Set-Cookie` を付けない（今の「照らせないクッキーは、どの応答でも消す」の処理を、`public` では通さない）。
- **成功（200 のゴール）だけに、キャッシュの印を付ける。** 断った応答（401、403、404、405、414、500）と、`responseWith` で 200 以外にした応答は、`no-store`。ゴールごとに、持ってよいかを分けたいか（「無かった」を持つか）は、決める。
- `ETag` と、条件つきの要求（`If-None-Match` → 304）は、次の段にしてよい。入れるなら、本文から作る弱い `ETag` で足りるかを調べる。
- POST の応答は、今までどおり、`no-store`。

### 3.6 フロントの側

- `BackendRequest` を、`method: "GET" | "POST"` に広げる。GET には、`body` が無い。**3 つの差し込み口（Web の SPA、スマホ、SSR の bff）の実装を、全部直す。**
- `createHandOverToBackend` は、入口からメソッドを読み、GET なら、3.3 の決まりで URL を作る。呼ぶ側の行は、変えない。
- 応答の読み方（ゴールで戻す、`goalsByStatus`、`UsecaseApiError`）は、今のまま。304 を、差し込み口の `fetch` が、中で 200 に直して返すか（ブラウザの `fetch` は、そうする）を、スマホと SSR でも確かめる。
- **SSR（bff）の、サーバの中の `fetch` に注意。** Next は、GET の `fetch` を、サーバの中で持つことがある。`private` の応答を、人をまたいで持たないこと（`cache: "no-store"` を付ける、など）を、試験で確かめる。`public` だけ、持ってよい。
- 画面の状態の置き場（`state`）との関係: HTTP のキャッシュから戻った応答でも、ゴールの `mutation` は、今までどおり動く。古い応答で、新しい状態を上書きしないかを、見る。

### 3.7 ログと、配置

- アクセスログ（バックエンド、bff、前に立つもの）に、クエリが残る。3.3 の「URL に載せてはいけない値」の決まりと、合わせて確かめる。完了のログ（値を含まない要約）は、今のまま。
- 配置の文書（`docs/deploy/`）に、前に立つもの（CDN、取り次ぎ）が、クエリを鍵に含め、`Cache-Control` に従い、`private` を持たないことを、書き足す。設定が要るなら、手順に入れる。
- 回数の制限は、GET にも、今と同じに掛ける。キャッシュに当たった要求は、バックエンドに届かない（数えない）ことを、決まりとして書く。

## 4. 決める点（ユーザーに確かめる。依存の深い順）

1. **定義の書き方**: 3.2 の案 A（値の表を、取り決めの隣に）、B（入口の関数を包む）、C（型の印と生成）。3.1 の 7（実行せずに読める）を満たすこと。
2. **値の運び方**: 3.3 の (a) 値ごとのクエリか、(b) JSON を 1 つのクエリか。URL の長さの上限。URL に載せてはいけない値を、どう止めるか（規約だけか、型や試験でも）。シナリオの id のヘッダの名前。
3. **読むだけの保証を、どこまで機械でするか**: 3.4 の 1〜4 の、どれを入れるか。読むだけのトランザクションは、今の DB の口（PGlite を含む）で、できるか。
4. **キャッシュの印**: 3.5 の言い方。`public` を「だれでもない人として流す」で保証する形でよいか。`s-maxage` を分けるか。成功だけに付けるか、ゴールごとに言えるようにするか。`ETag` を、今回入れるか。
5. **どの入口を、初めに GET にするか**: 手本として 1〜2 つ（候補: `account.viewPublicProfile` — 権限の表で `nobody: true`。`public` の手本になる。サインインした人の読み取りを 1 つ — `private` の手本）。ほかは、POST のまま残し、要るものから移す。
6. **`Sec-Fetch-Site` の `none`**（アドレス欄からの直の遷移）を、通すか。

## 5. 作るもの

- SPEC の節（決定の番号つき）と、`docs/decisions/` の根拠（比べた案: 全部 POST のまま、呼ぶ側の引数に戻す、入口の定義で決める）。TASK-TREE のタスク。
- `shared/endpoints.ts`（定義の型と値、`entryFactory`）、`shared/handOverToBackend.ts`、`frontend-shared/handOverToBackend.ts`、`frontend-shared/platform.ts`、3 つの差し込み口の実装、`backend/usecaseApi/usecaseGuard.ts`、`usecaseApiHandler.ts`、`backendScenarioDelegate.ts`（要れば）。
- 手本の入口（4 節の 5）の書き換え。
- 規約の文（`.claude/rules/robustive-ts.md`）: GET にしてよい入口の条件、書き方、URL に載せてはいけない値。
- 手本を消す手順（`docs/remove-sample.md`）と、README の、Usecase API の説明。
- 配置の文書（3.7）。

### 試験（少なくとも）

- POST の入口に GET → 405（`Allow: POST`）。GET の入口に POST → 405（`Allow: GET`）。無い入口は、今までどおり 404。
- GET の入口: 値が、クエリから、入口の関数に届く。同じ値なら、フロントの口が作る URL が、いつも同じ文字。シナリオの id が、URL に無く、ヘッダから読まれる。長すぎる URL は 414。
- 言わない入口の応答は `no-store`。`private`、`public` の応答のヘッダ。断った応答と、200 以外の応答は `no-store`。
- `public` の入口: クッキーやトークンを付けても、だれでもない人として流れる。応答に `Set-Cookie` が無い。`nobody: false` のユースケースに `public` を書くと、止まる。
- 読むだけの保証: GET の入口から、書き込みや、状態を変える指示に進むと、止まる（入れると決めた守りごとに）。
- よそのサイトからの GET（`Sec-Fetch-Site: cross-site`）を、断る。
- フロント: 呼ぶ側の行を変えずに、GET の入口が GET で、POST の入口が POST で送られる。3 つの差し込み口。bff が、`private` の応答を、人をまたいで持たない。
- 今ある試験が、全部通る（今ある入口は、POST のまま）。

## 6. robustive-harness-ts との約束

robustive-harness-ts は、pb の形の behavior の雛形を作る命令（`gen:code`）を、これから作る。雛形は、入口の定義の書き方を、そのまま写す。

- 今の予定: 雛形は、今の pb の形（POST、引数 3 つ）で出す。GET の入口の書き方が決まったら、合わせる。
- **決まったら、知らせてほしいもの**（pb の `docs/handoff/` に、robustive-harness-ts 向けの文書として置く）:
  - 入口の定義の、決まった書き方（実物のコードの例。GET の入口あり、なし、`private`、`public`）。
  - 構文から読むときの手がかり（どの名前の、どの形の値を見れば、GET の入口と分かるか）。
  - `shared/endpoints.ts` の、新しい型と関数の名前。
  - SPEC の決定の番号。
- 呼ぶ側（`handOverToBackend` の 3 つの引数）は、変えない前提で、雛形を作る。変える要が出たら、決める前に、知らせてほしい。

## 7. この指示書の範囲の外

- Inspector（`handOverToBackend` の 4 つめの引数 `method` が、名残として残っている。使われているのは POST だけ）。pb の形が固まってから、Inspector の側で決める。
- robustive-java-poc（Java のバックエンド。入口の扱いは `UsecaseApiEndpoint.java`）。同じ決まりを、Java の側に入れるかは、pb のあと。
- REST の動詞の使い分け（PUT、DELETE など）。入れない。メソッドは、「読むだけ（GET）」と「それ以外（POST）」の 2 つだけ。
