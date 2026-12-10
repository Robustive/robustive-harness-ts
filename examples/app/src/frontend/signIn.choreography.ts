import { R } from "@domain/usecases"
import type { SignInScenes } from "@domain/usecases/account/signIn"
import type { Helpers, Mutation } from "@lib/robustive"
import { Boundaries } from "./boundaries"

/** ホームへ移る（goals の処理から呼ぶ。読む所は、この関数の中もたどる） */
function goHome(helpers: Helpers): void {
  helpers.navigateTo(Boundaries.home, { replace: true })
}

export function signInMutation(helpers: Helpers): Mutation<SignInScenes> {
  const { goals: G } = R.account.signIn.keys
  return {
    [G.システムはホーム画面を表示する]: () => goHome(helpers),
    // 画面を移らない（「（元の画面）」になる）
    [G.システムは理由を表示する]: () => helpers.notify("サインインできません")
  }
}
