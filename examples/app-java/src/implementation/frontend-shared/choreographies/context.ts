import type { BackendPort } from "@shared/handOverToBackend"

/** フロントの choreography が受ける、画面の側の道具 */
export type FrontendChoreographyContext = {
  readonly notify: (message: string) => void
  /** バックエンドへ届ける口（雛形の choreography が、createHandOverToBackend に渡す） */
  readonly backend: BackendPort
}
