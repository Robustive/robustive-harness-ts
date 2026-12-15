import { Boundaries } from "@frontend/boundaries"
import SignIn from "./SignIn.vue"

/** A screen file */
type ViewSpec = { readonly component: unknown }

/** Maps each key of `Boundaries` to its screen file */
function defineViews<B extends Record<string, { readonly name: string }>>(
  boundaries: B,
  specs: { readonly [K in keyof B]?: ViewSpec }
): { readonly [K in keyof B]?: ViewSpec & { readonly name: B[K]["name"] } } {
  return Object.fromEntries(
    Object.entries(specs).map(([key, spec]) => [key, { name: boundaries[key]?.name, ...spec }])
  ) as { readonly [K in keyof B]?: ViewSpec & { readonly name: B[K]["name"] } }
}

/** The screens. Boundary names in the diagram come from `Boundaries` through this list */
export const Views = defineViews(Boundaries, {
  signIn: { component: SignIn }
})
