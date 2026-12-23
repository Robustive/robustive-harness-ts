import type { Scenes } from "@lib/robustive"
import type { BackendPort, HandOverToBackend } from "@shared/handOverToBackend"

/** 口の実装（init の土台と同じ名前。見本のための最小の形: 型の検査が通るだけで、動かない） */
export function createHandOverToBackend<Z extends Scenes, E>(
  _backend: BackendPort
): HandOverToBackend<Z, E> {
  return () => {
    throw new Error("見本: バックエンドへは、届けない")
  }
}
