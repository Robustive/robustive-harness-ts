import { randomBytes } from "node:crypto"
import * as vscode from "vscode"
import { isToExtension, type ToWebview } from "./messages.js"

/**
 * robustive-d の図（*.robustive.svg）を開く、独自のエディタ（SPEC 9.1 節）。
 * 文書は、文のまま VS Code が持つ（元に戻す、やり直す、保存は、VS Code に任せる）。
 * 画面（webview）が、記号を動かした結果の文を送ってきたら、文書の全体を、その文に置き換える
 */
export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      DiagramEditorProvider.viewType,
      new DiagramEditorProvider(context.extensionUri)
    )
  )
}

export function deactivate(): void {}

class DiagramEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = "robustiveD.diagram"

  constructor(private readonly extensionUri: vscode.Uri) {}

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const dist = vscode.Uri.joinPath(this.extensionUri, "dist")
    panel.webview.options = { enableScripts: true, localResourceRoots: [dist] }
    panel.webview.html = pageHtml(panel.webview, vscode.Uri.joinPath(dist, "webview.js"))

    const post = (message: ToWebview): void => {
      void panel.webview.postMessage(message)
    }
    const update = (): void => post({ type: "update", text: document.getText() })

    // 外から文書が変わったとき（git の切り替え、CLI の作り直し、元に戻す）も、描き直す
    const changed = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString() && e.contentChanges.length > 0) {
        update()
      }
    })
    panel.onDidDispose(() => changed.dispose())

    panel.webview.onDidReceiveMessage(async (message: unknown) => {
      if (!isToExtension(message)) return
      if (message.type === "ready") {
        update()
        return
      }
      if (message.type === "error") {
        void vscode.window.showWarningMessage(message.text)
        return
      }
      if (message.text === document.getText()) return
      const edit = new vscode.WorkspaceEdit()
      const all = new vscode.Range(
        document.positionAt(0),
        document.positionAt(document.getText().length)
      )
      edit.replace(document.uri, all, message.text)
      await vscode.workspace.applyEdit(edit)
    })
  }
}

/** 画面の HTML。外の資源は読まない（CSP で閉じる。nonce 付きのスクリプトと、スタイルだけ） */
function pageHtml(webview: vscode.Webview, script: vscode.Uri): string {
  const nonce = randomBytes(16).toString("base64")
  const csp = [
    "default-src 'none'",
    `img-src ${webview.cspSource} data:`,
    `style-src ${webview.cspSource} 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`
  ].join("; ")
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style nonce="${nonce}">
  body { margin: 0; padding: 12px; background: var(--vscode-editor-background); }
  #status { font: 12px var(--vscode-font-family); color: var(--vscode-descriptionForeground); min-height: 18px; margin-bottom: 8px; }
  #status.error { color: var(--vscode-errorForeground); }
  #diagram { display: inline-block; touch-action: none; user-select: none; }
  #diagram svg { display: block; background: #ffffff; }
  #diagram g[data-kind="actor"], #diagram g[data-kind="boundary"],
  #diagram g[data-kind="control"], #diagram g[data-kind="entity"] { cursor: grab; }
  #diagram g[data-kind] text { cursor: move; }
  #diagram g[data-kind="edge"] rect, #diagram g[data-kind="edge"] text { cursor: ew-resize; }
  #diagram.dragging, #diagram.dragging g, #diagram.dragging text, #diagram.dragging rect { cursor: grabbing; }
  #diagram g.editing text { fill: #1565c0; }
  #diagram g.refused text { fill: #d32f2f; }
  #diagram g.moving { opacity: 0.75; }
  #diagram g.merging circle, #diagram g.merging line, #diagram g.merging path { stroke: #1565c0; stroke-width: 3; }
  #diagram g.merging text { fill: #1565c0; }
  #diagram rect.target { fill: none; stroke-width: 2; stroke-dasharray: 4 3; pointer-events: none; }
  #diagram rect.target.ok { stroke: #1565c0; }
  #diagram rect.target.ng { stroke: #d32f2f; fill: rgba(211, 47, 47, 0.08); }
</style>
</head>
<body>
<div id="status"></div>
<div id="diagram"></div>
<script nonce="${nonce}" src="${webview.asWebviewUri(script).toString()}"></script>
</body>
</html>`
}
