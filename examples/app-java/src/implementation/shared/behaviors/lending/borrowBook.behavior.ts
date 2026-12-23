import type { Actor } from "@domain/actors"
import { R } from "@domain/usecases"
import type { BorrowBookScenario, BorrowBookScenes } from "@domain/usecases/lending/borrowBook"
import type { Endpoints, WithEndpoints } from "@shared/endpoints"
import type { Behavior, Scenario } from "@shared/scenarioDelegate"

const { basics: EB } = R.lending.borrowBook.keys

/** 入口（フロントからバックエンドへ渡す所）。バックエンドのシーンにだけ書く */
export type BorrowBookEndpoints = Endpoints<
  BorrowBookScenes,
  {
    [EB.バックエンドは貸し出しを記録する]: {
      bookId: string
      /** 窓口か、ウェブか */
      channel: "counter" | "online"
      /** 窓口の書き添え */
      note?: string
    }
  }
>

export type BorrowBookDependencies = {
  frontend: Record<never, never>
  backend: Record<never, never>
}

/** バックエンドのシーン（Java で書く） */
const onBackend = (): never => {
  throw new Error("バックエンド（Java）で動くシーン")
}

export function createBorrowBookBehavior(
  _dependencies: BorrowBookDependencies
): (
  actor: Actor,
  scenario: Scenario<BorrowBookScenes>
) => WithEndpoints<
  Behavior<BorrowBookScenes>,
  BorrowBookScenes,
  BorrowBookEndpoints,
  typeof BorrowBookScenario.authorizations
> {
  const { basics: B, alternatives: A } = R.lending.borrowBook.keys

  return (_actor: Actor, scenario: Scenario<BorrowBookScenes>) => ({
    [B.ユーザは本を借りる]: () =>
      scenario.just(scenario.basics.バックエンドは貸し出しを記録する({ bookId: "" })),
    [B.バックエンドは貸し出しを記録する]: onBackend,
    [A.貸し出し中の場合_バックエンドは予約を受け付ける]: onBackend,
    endpoints: {
      basics: {
        [EB.バックエンドは貸し出しを記録する]: async () => onBackend()
      }
    }
  })
}
