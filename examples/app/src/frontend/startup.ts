import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"

/**
 * アプリの起動の処理（画面のファイルでない所）。ここから始めるシーンは、バウンダリにしない（SPEC 4.4 節）。
 * `ユーザは` のシーンは、アクターから、次のシーンのコントロールへ、直に線を引く
 */
export function onStart(helpers: Helpers, saved: string | null): void {
  if (saved !== null) {
    void helpers.trigger(
      R.account.signIn.alternatives.ユーザは保存した資格で入り直す({ email: saved })
    )
  }
}
