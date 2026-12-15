import { robustive, Scenario } from "@lib/robustive"
import type { SearchBooksScenes } from "./catalog/searchBooks"
import type { ResponseDirective } from "./directive"
import type { BorrowBookScenes } from "./lending/borrowBook"
import type { RemindOverdueLoansScenes } from "./lending/remindOverdueLoans"
import type { ReturnBookScenes } from "./lending/returnBook"

/** ドメインごとのユースケースの一覧 */
export const requirements = {
  catalog: {
    searchBooks: Scenario<SearchBooksScenes, ResponseDirective>
  },
  lending: {
    borrowBook: Scenario<BorrowBookScenes, ResponseDirective>,
    returnBook: Scenario<ReturnBookScenes, ResponseDirective>,
    remindOverdueLoans: Scenario<RemindOverdueLoansScenes, ResponseDirective>
  }
}

export const R = robustive(requirements)
