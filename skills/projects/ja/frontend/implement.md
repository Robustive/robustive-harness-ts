# 渡されたユースケースを埋める（フロント）

フロントの手順。書き方は、規約の写し（このフォルダの `robustive-typescript.md`）に従う。この文は、順番と、確かめることだけ。

## 手順

1. `robustive check --project <このフロントの名前>` を流す。渡されたユースケースの下の `[pending]` の行が、書く所（シーンと、ファイル）。`entry of …` は入口のガワ、ほかはシーンのガワ。
2. behavior か choreography のファイルが無ければ、コーディネーターに `robustive scaffold` を頼む（このフォルダでは流さない）。
3. このプロジェクトの型の検査（`tsc --noEmit` など）を流し、止まった所を埋める。型の検査は、書き足したあとにも、もう一度流す。
4. behavior の、フロントのシーン（主語がアクターかフロントエンドのシーン）のガワ（`throw new Error("NotImplementedYet: …")`）を、注釈にある次のシーンへの `return` に書き換える。行き先は、定義の `@next` に合わせる。入口のシーンへ進む所は、雛形の注釈の形（`frontend.handOverToBackend(…)`）で、バックエンドへ渡す。渡す口（依存の `handOverToBackend` と、フロントの choreography の `createHandOverToBackend(context.backend)`）は、雛形が済ませている。引数の `_dependencies` などは、使う形（`{ frontend }`）に直す。
5. behavior の、バックエンドのシーンと入口（`endpoints`）のガワは、Java で動く（バックエンドの持ち場）。雛形は、初めから `throw new Error("RunsInBackend: …")` で出るので、触らない（`check` は数えない）。前の雛形で、`NotImplementedYet` が残っている behavior のバックエンドのシーンと入口は、`RunsInBackend: …` の形（印の頭の語だけを替える）に置き換え、中身は書かない。入口の型（`WithEndpoints` の 3 つめの型引数）は、定義の隣の `<Usecase>Endpoints` を読み込んだまま、変えない。
6. フロントの choreography の goals のガワ（`mutation`）を、画面の状態を変える処理に書き換える（変えるものが無ければ、空の関数）。
7. 画面から、`trigger(R.<ドメイン>.<ユースケース>.basics.<シーン>(…))` でユースケースを始める。バックエンドへは、`init` が置いた届け口（`src/implementation/frontend-shared/httpBackendPort.ts`）で届ける（`createFrontendService({ backend: httpBackendPort(<バックエンドの URL>, { credentials: "include" }) })` など。認証の載せ方は、2 つめの引数で渡す）。アクターの作り方は、プロダクトが書く。
8. フロントの試験の骨組み（`it.todo` の並び）を埋めて、流す。
9. `robustive check --project <このフロントの名前>` を、もう一度流す。残った行は、[fix-check.md](fix-check.md) の表で直す。
10. 終わったら、渡した人（コーディネーターか、ほかのエージェント）に知らせる。図を作り直すのは、コーディネーター。

## 確かめること

- `robustive check --project <このフロントの名前>` が 0 で終わり、`[pending]` の行が無い。
- 定義と入口の型、生成物（`*.generated.ts`）、規約の写し、このスキル、`CLAUDE.md` の節を、書き換えていない。
- 型の検査と、フロントの試験が通る。
