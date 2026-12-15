import { R } from "@domain/usecases"
import type { SignInScenes } from "@domain/usecases/account/signIn"
import type { Helpers, Mutation } from "@lib/robustive"
import { Boundaries } from "./boundaries"

/** The frontend: what each goal does on the screen */
export function signInMutation(helpers: Helpers): Mutation<SignInScenes> {
  const { goals: G } = R.account.signIn.keys
  return {
    [G.frontendShowsHomeScreen]: () => helpers.navigateTo(Boundaries.home, { replace: true }),
    // Stays on the screen (drawn as "(same screen)")
    [G.frontendShowsReason]: () => helpers.notify("Could not sign in")
  }
}
