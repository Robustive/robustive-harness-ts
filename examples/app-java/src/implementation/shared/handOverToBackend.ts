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
