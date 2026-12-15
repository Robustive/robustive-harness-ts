import type { ActorKind } from "./usecaseAuthorization"

/** ユースケースを始めるもの */
export type Actor = { readonly kind: ActorKind }
