import type { Scenes } from "@lib/robustive"
import type { Context, Scenario } from "@shared/scenarioDelegate"

/** 使わない側の依存を埋める（呼ばれたら止まる） */
export function notImplemented<T>(): T {
  return new Proxy(
    {},
    {
      get: () => {
        throw new Error("この側では使わない")
      }
    }
  ) as T
}

/** フロントからバックエンドへ届ける口（見本のための最小の形。届け方は、プロダクトが書く） */
export type BackendPort = (request: {
  readonly domain: string
  readonly usecase: string
  readonly course: string
  readonly scene: string
  readonly values: Record<string, unknown>
}) => Promise<{ readonly status: number; readonly body: unknown }>

/**
 * 入口のシーンを、バックエンドへ渡し、返ってきたゴールで続ける口（init の土台と同じ名前と形。E は、入口の型。見本では、
 * 渡すシーンを、入口の型で絞らない）
 */
export type HandOverToBackend<Z extends Scenes, E> = (
  entry: Context<Z> & { readonly endpoints?: E },
  scenario: Scenario<Z>
) => Promise<Context<Z>>
