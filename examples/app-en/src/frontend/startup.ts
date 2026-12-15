import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"

/**
 * App startup (not a screen file). A scene started here gets no boundary: the diagram draws a line
 * from the actor straight to the next scene
 */
export function onStart(helpers: Helpers, saved: string | null): void {
  if (saved !== null) {
    void helpers.trigger(
      R.account.signIn.alternatives.userSignsInWithSavedCredentials({ email: saved })
    )
  }
}
