import type { Empty } from "@lib/robustive"
import type { AccountRecord } from "@domain/models/records"

/** Sample app: sign in */
export type SignInScenes = {
  basics: {
    userClicksSignInButton: { email: string }
    backendVerifiesCredentials: { email: string }
    credentialsAreValid_backendStartsSession: { account: AccountRecord }
  }
  alternatives: {
    credentialsAreInvalid_backendReturnsReason: { reason: string }
    userSignsInWithSavedCredentials: { email: string }
  }
  goals: {
    frontendShowsHomeScreen: Empty
    frontendShowsReason: { reason: string }
  }
}
