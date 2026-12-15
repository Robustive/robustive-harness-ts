import type { Course, Usecase } from "@lib/robustive"
import type { SignInScenes } from "./account/signIn"

declare function usecase<S extends Record<Course, object>>(): Usecase<S>

/** The usecases (`R.<domain>.<usecase>`) */
export const R = {
  account: { signIn: usecase<SignInScenes>() }
}
