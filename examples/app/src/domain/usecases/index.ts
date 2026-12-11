import type { Course, Usecase } from "@lib/robustive"
import type { SignInScenes } from "./account/signIn"
import type { PlaceOrderScenes } from "./shop/placeOrder"
import type { RestockScenes } from "./shop/restock"

declare function usecase<S extends Record<Course, object>>(): Usecase<S>

/** ユースケースの一覧（`R.<domain>.<usecase>`） */
export const R = {
  account: { signIn: usecase<SignInScenes>() },
  shop: { placeOrder: usecase<PlaceOrderScenes>(), restock: usecase<RestockScenes>() }
}
