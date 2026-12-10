import type { Course, Usecase } from "@lib/robustive"
import type { SignInScenes } from "./account/signIn"
import type { PlaceOrderScenes } from "./shop/placeOrder"

declare function usecase<S extends Record<Course, object>>(): Usecase<S>

/** ユースケースの一覧（`R.<domain>.<usecase>`） */
export const R = {
  account: { signIn: usecase<SignInScenes>() },
  shop: { placeOrder: usecase<PlaceOrderScenes>() }
}
