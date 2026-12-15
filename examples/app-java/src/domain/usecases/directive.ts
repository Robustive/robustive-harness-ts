import type { SwiftEnumCases } from "@lib/robustive"
import type { MemberId } from "@domain/models/book"

/** シーンの結果に添える指示（添えると、シナリオは、そこで止まる） */
type ResponseDirectiveContext = {
  /** 応答の状態の番号を変える */
  responseWith: { statusCode: number }
  /** 会員のセッションを始める */
  startSession: { memberId: MemberId }
}

export type ResponseDirective = SwiftEnumCases<ResponseDirectiveContext>
