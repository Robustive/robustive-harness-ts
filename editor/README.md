# robustive-d の図のエディタ（VS Code の拡張）

robustive-d が作った図（`*.robustive.svg`）を開き、記号を掴んで、升から升へ動かす独自のエディタです。

- 動かせるのは、記号（アクター、バウンダリ、コントロール、エンティティ）と、見えない記号だけです。見えない記号は、画面から呼ばれていない操作の、赤い矢印の行き先です。ファイルには絵がありませんが、エディタでは、掴めるように、うすい赤の点線の枠で出します（枠は、ファイルには書きません）。線の文字の位置（`t`）と名前の側は、初めの版では動かせません。
- 動かしている間は、つながる線、線の文字、名前が付いてきます。行き先の升は、置けるときは青、置けないときは赤の枠で出ます。
- 置けないのは、次の升です。放すと、元の升へ戻ります。
  - ほかの記号、名前、線の文字と重なる升
  - 図の左か上にはみ出す升（右と下へは、図が広がります）
- 放すと、文書を、CLI と同じ書き出しの結果に置き換えます。元に戻す、やり直す、保存は、VS Code のふつうの操作です。
  - 保存したファイルは、`robustive-d check` を通ります。
  - 同じ引数で `robustive-d generate` を流しても、1 バイトも変わりません。
- 記号を動かしたせいで、つながる線の文字が重なるときは、その文字の位置だけを、CLI と同じ決まりで選び直します。
- 外の資源は読みません（CSP で閉じています）。図は、ファイルの文をそのまま出さず、データの行から描き直したものを出します。
- 形の版（`format`）が今の版でない図は、開けません。先に `robustive-d generate` で作り直してください。

## 束を作る

リポジトリの根で、次を流します。

```bash
yarn install
yarn editor:build   # editor/dist/extension.cjs（拡張の側）と editor/dist/webview.js（画面の側）
```

## 開発のモードで試す

1. 束を作ります（上の節）。
2. 拡張を読み込んだ VS Code を開きます。

   ```bash
   code --extensionDevelopmentPath="$PWD/editor" examples/diagrams
   ```

3. `*.robustive.svg` を右クリックし、「Open With…（エディタを選んで開く）」から「robustive-d の図」を選びます。既定のエディタにはしていないので、ふつうに開くと、SVG の文として開きます。
4. 記号を掴んで動かします。元に戻す（Cmd+Z / Ctrl+Z）、保存（Cmd+S / Ctrl+S）を試します。
5. 保存したあと、同じ引数で `node dist/cli.js check …` を流して、通ることを確かめます。

コードを直したら、`yarn editor:build` を流し直してから、開発のモードの VS Code で「Developer: Reload Window」を選びます。

## 手元の VS Code に入れる

`.vsix` を作るには `@vscode/vsce` が要りますが、このリポジトリの依存には入れていません。手元で使うだけなら、束を作ったあとで、このフォルダを VS Code の拡張のフォルダへつなげば使えます。

```bash
yarn editor:build
ln -s "$PWD/editor" ~/.vscode/extensions/robustive-d.robustive-d-editor-0.0.0
```

VS Code を開き直すと、使えます。外すときは、つないだリンクを消します。
