import { empty, withValues, type Scenes } from "@lib/robustive"
import type { AccountRecord } from "@domain/models/records"

/** Sample app: sign in */
export const SignInScenes = {
  basics: {
    userClicksSignInButton: withValues<{ email: string }>(),
    backendVerifiesCredentials: withValues<{ email: string }>(),
    credentialsAreValid_backendStartsSession: withValues<{ account: AccountRecord }>()
  },
  alternatives: {
    credentialsAreInvalid_backendReturnsReason: withValues<{ reason: string }>(),
    userSignsInWithSavedCredentials: withValues<{ email: string }>()
  },
  goals: {
    frontendShowsHomeScreen: empty,
    frontendShowsReason: withValues<{ reason: string }>()
  }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes
