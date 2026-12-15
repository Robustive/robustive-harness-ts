import { R } from "@domain/usecases"
import type { SignInScenes } from "@domain/usecases/account/signIn"
import type { Behavior, Scenario } from "@lib/robustive"

export interface SignInPort {
  verify(email: string): Promise<{ id: string; email: string } | null>
}

/** The backend: what each scene does, and which scene comes next */
export function createSignInBehavior(port: SignInPort) {
  const { basics: B, alternatives: A } = R.account.signIn.keys

  return (scenario: Scenario<SignInScenes>): Behavior<SignInScenes> => ({
    [B.userClicksSignInButton]: () =>
      scenario.just(scenario.basics.backendVerifiesCredentials({ email: "" })),
    [B.backendVerifiesCredentials]: async () => {
      const account = await port.verify("")
      if (account === null) {
        return scenario.just(
          scenario.alternatives.credentialsAreInvalid_backendReturnsReason({ reason: "" })
        )
      }
      return scenario.just(scenario.basics.credentialsAreValid_backendStartsSession({ account }))
    },
    [B.credentialsAreValid_backendStartsSession]: () =>
      scenario.just(scenario.goals.frontendShowsHomeScreen()),
    [A.credentialsAreInvalid_backendReturnsReason]: () =>
      scenario.just(scenario.goals.frontendShowsReason({ reason: "" })),
    [A.userSignsInWithSavedCredentials]: () =>
      scenario.just(scenario.basics.backendVerifiesCredentials({ email: "" }))
  })
}
