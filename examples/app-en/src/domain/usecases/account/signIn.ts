import { empty, withValues, type Scenes } from "@lib/robustive"
import type { AccountRecord } from "@domain/models/records"

/** Sample app: sign in */
export const SignInScenes = {
  basics: {
    userClicksSignInButton: withValues<{ email: string }>(),
    /** @next credentialsAreInvalid_backendReturnsReason */
    backendVerifiesCredentials: withValues<{ email: string }>(),
    /** @next frontendShowsHomeScreen */
    credentialsAreValid_backendStartsSession: withValues<{ account: AccountRecord }>()
  },
  alternatives: {
    /** @next frontendShowsReason */
    credentialsAreInvalid_backendReturnsReason: withValues<{ reason: string }>(),
    /** @next backendVerifiesCredentials */
    userSignsInWithSavedCredentials: withValues<{ email: string }>()
  },
  goals: {
    frontendShowsHomeScreen: empty,
    frontendShowsReason: withValues<{ reason: string }>()
  }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes
