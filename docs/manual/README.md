# 導入マニュアル

最終更新: 2026-12-26（道具の直しに合わせて、4 つを通し直した）

Vite（`vue-ts`）のスケルトンに `robustive-harness-ts` を入れ、アクターを決め、ユースケースを 1 つ足し、GitHub Actions の CI を置くまでの手順。構成ごとに 1 つ。

| マニュアル | フロント | バックエンド | リポジトリ |
| --- | --- | --- | --- |
| [1. フルスタック TypeScript](1-fullstack-typescript.md) | TypeScript | TypeScript | 1 つ |
| [2. TypeScript と Java のモノレポ](2-typescript-java-monorepo.md) | TypeScript | Java（`java/` の下） | 1 つ |
| [3. 親と、サブモジュール 2 つ](3-submodules.md) | TypeScript | Java | 3 つ（親、フロント、バックエンド） |
| [4. フロントが 2 つ](4-two-frontends.md) | TypeScript の A と B | Java | 4 つ（親、A、B、バックエンド） |

## 4 つに共通のこと

- **節の並び**は、どれも同じ: できあがる形 → 前提と確かめた範囲 → スケルトン → `init` → アクター → 確かめ → ユースケースを足す → GitHub に置く → CI → つまずいた所。
- **アクター**: `nobody`（だれでもない人）、`authenticatedUser`（サインインした人）、`service`（サービス）、`agent`（エージェント。バックエンドから始まる）。4 では、B のアクター `signedOutUser`、`signedInUser` が加わる。`service` と `agent` は、種別とクラスを用意する所まで。
- **足すユースケース**: `memo.addMemo`（サインインした人がメモを書く → バックエンドが保存する → 一覧に足す。サインインしていない人は、サインインを求めるゴールへ）。
- **道具の版**: 0.3.0 以上（`init --projects` と、Java の Usecase API を使う。確かめたのは、出す前の版）。

## 確かめた範囲

- **流した**: どのマニュアルも、スケルトンから CI の命令まで、手元で初めから通した。GitHub の代わりに、手元の bare リポジトリへ push し、新しく取り出したフォルダで、`ci.yml` の `run:` の命令を同じ順に流した。
- **流していない**: GitHub にリポジトリを作ること、GitHub への push、GitHub Actions の上での実行（`actions/checkout` で別のリポジトリを取り出す所、非公開のときのトークンを含む）。ブラウザで画面を押すこと。

## パターンごとの違い（読む前に）

- **型の検査は `vue-tsc -b`**。Vite の `tsconfig.json` は参照だけの形で、`tsc --noEmit` は、何も見ずに 0 で終わる。
- **1 だけ**: HTTP のサーバを作らない（道具もマニュアルも）。2〜4 は、`init` が Java の入口（Spring Boot）を置き、サーバを起こして往復を確かめる。
- **2〜4**: TypeScript の behavior の、バックエンドのシーンと入口は、雛形の `RunsInBackend` のまま（書くのは Java の側）。
- **3 と 4**: CI は、子のリポジトリごとに置く（親には置かない）。またがる変更は、定義を先に出す。行う順は、3→4→5→6→8→9→7（ユースケースを足す手順が、枝と子の CI を使うため）。
- **4**: `addMemo` を始められるのは、初めは A のサインインした人だけ。B には、書く所が無い。そのあと、B も始められるようにする手順を通す。B のサインインしていない人（`signedOutUser`）は、設定の `signsInAs` だけで、断られたときに 401 になる。
