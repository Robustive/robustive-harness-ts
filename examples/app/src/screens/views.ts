import { Boundaries } from "@frontend/boundaries"
import SignIn from "./SignIn.vue"
import CartPage from "./CartPage"

/** 画面のファイル（`.vue` の既定の書き出し、`.tsx` の書き出し、遅れて読む形） */
type ViewSpec = { readonly component: unknown }

/** `Boundaries` の鍵ごとに、画面のファイルを決める（SPEC 4.4 節の画面の一覧） */
function defineViews<B extends Record<string, { readonly name: string }>>(
  boundaries: B,
  specs: { readonly [K in keyof B]?: ViewSpec }
): { readonly [K in keyof B]?: ViewSpec & { readonly name: B[K]["name"] } } {
  return Object.fromEntries(
    Object.entries(specs).map(([key, spec]) => [key, { name: boundaries[key]?.name, ...spec }])
  ) as { readonly [K in keyof B]?: ViewSpec & { readonly name: B[K]["name"] } }
}

/** 画面の一覧。図の、操作を受けるバウンダリの名前は、ここから `Boundaries` の名前にそろう */
export const Views = defineViews(Boundaries, {
  signIn: { component: SignIn },
  cart: { component: CartPage },
  item: { component: () => import("./ItemPage.vue") }
})
