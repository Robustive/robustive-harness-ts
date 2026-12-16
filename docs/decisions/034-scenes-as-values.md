# 034 定義は、値で書く形（Robustive-ts 1.3.0 から）だけを読む

- 日付: 2026-12-17
- SPEC: 4.1 節（4.5 節、4.7 節の例）

## 経緯

Robustive-ts が、1.3.0 で、Scenes を値で書く形に変えた（`const XxxScenes = { … } satisfies Scenes`、`type XxxScenes = typeof XxxScenes`。型だけの宣言は、コンパイルできない）。1.4.0 は、`ScenarioDelegateWrapper` を足しただけで、この道具には響かない。

この道具は、型で書く形（1.2.0）だけを読んでいた（決定 030 の 6）。prototype-boilerplate は、もう 1.4.0 に上がっていて、その写しで流すと、定義を 1 つも読めずに止まった（`Scenes の型（type XxxScenes = { basics: … }）が無い`）。Inspector と robustive-java-poc は、1.2.0 のまま。

prototype-boilerplate が版を上げたときに変えたのは、定義のファイルと、HTTP の入口だけ（behavior、choreography、試験は、変わっていない）。響くのは、定義を読む所だけ。

## 決めたこと（ユーザー）

1. **読むのは、値で書く形だけ。** 型で書く形は、読まない。
2. **文書と見本（README、規約の文の例、`examples/` の定義）は、値の形に書き直す。**

## 比べた案

- **両方読む**: 入口の読み方だけが 2 つになり（数十行の差）、読んだあとは同じ。今の試験の見本（型の形で 26 ファイル、54 個の定義）は、そのまま使える。Inspector と試作は、今のまま使える。
- **値の形だけ**: 読み手が持つ形は 1 つ。試験の見本を、全部、値の形に書き直す。Inspector と試作は、Robustive-ts を上げて定義を書き直すまで、この道具の新しい版を使えない。

今の作業の量は、両方読むほうが少ない、と伝えたうえで、値の形だけ、に決まった。

## 案として決めた所

- 見分け方は、名前（`withValues`、`empty`）。読み込み元は、見ない（見本は、`@robustive/robustive-ts` に寄らずに、自分で宣言する）。
- `withValues<T>()` と `empty` のほかの式は、警告して、引数の無いシーン（シーンの無いコース）として読む。シーンは、落とさない。
- 型で書く形しか無いファイルは、誤りで止め、直し方を言う。
- 中立の形（Java 向け）の中身は、変わらない（版は 4 のまま）。
- Java 向けの読み手が読む、ユースケースの一覧（`requirements`）も、1.3.0 の形だけにする: 項目の値は、`Scenario<シーンの型, 指示の型>` を継ぐクラス（`static readonly scenes` を持つ）。前の形（`Scenario<…>` を直に書く）は、1.3.0 では型の検査で断られるので、読まない。実物（prototype-boilerplate と、版を上げている途中の robustive-java-poc）が、この形。

## 響く所（このリポジトリの外）

- Inspector と robustive-java-poc は、Robustive-ts を 1.3.0 以上にして、定義を書き直してから、この道具の新しい版を使う。試作向けの指示書（`docs/handoff/robustive-java-poc-adopt-scaffold.md`）に、段を足す。
- 規約の文（`rules/typescript.md`）の例が変わるので、プロダクトの写しは、`rules sync` で写し直す。
