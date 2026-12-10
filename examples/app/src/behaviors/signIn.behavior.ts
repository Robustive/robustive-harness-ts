import { R } from "@domain/usecases"
import type { SignInScenes } from "@domain/usecases/account/signIn"
import type { Behavior, Scenario } from "@lib/robustive"

export interface SignInPort {
  verify(email: string): Promise<{ id: string; email: string } | null>
}

export function createSignInBehavior(port: SignInPort) {
  // 鍵の別名は、自由に付けてよい
  const { basics: Basic, alternatives: Alt } = R.account.signIn.keys

  return (scenario: Scenario<SignInScenes>): Behavior<SignInScenes> => ({
    [Basic.ユーザはサインインボタンを押す]: () =>
      scenario.just(scenario.basics.システムは資格を確かめる({ email: "" })),
    [Basic.システムは資格を確かめる]: async () => {
      const account = await port.verify("")
      if (account === null) {
        return scenario.just(
          scenario.alternatives.資格が正しくない場合_システムは理由を伝える({ reason: "" })
        )
      }
      return scenario.just(
        scenario.basics.資格が正しい場合_システムはセッションを開始する({ account })
      )
    },
    [Basic.資格が正しい場合_システムはセッションを開始する]: () =>
      scenario.just(scenario.goals.システムはホーム画面を表示する()),
    [Alt.資格が正しくない場合_システムは理由を伝える]: () =>
      scenario.just(scenario.goals.システムは理由を表示する({ reason: "" })),
    [Alt.ユーザは保存した資格で入り直す]: () =>
      scenario.just(scenario.basics.システムは資格を確かめる({ email: "" }))
  })
}
