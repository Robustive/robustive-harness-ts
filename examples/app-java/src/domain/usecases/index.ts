import { robustive, Scenario } from "@lib/robustive"
import type { SearchBooksScenes } from "./catalog/searchBooks"
import type { ResponseDirective } from "./directive"
import type { BorrowBookScenes } from "./lending/borrowBook"
import type { ReturnBookScenes } from "./lending/returnBook"

/** ドメインごとのユースケースの一覧 */
export const requirements = {
  catalog: {
    searchBooks: Scenario<SearchBooksScenes, ResponseDirective>
  },
  lending: {
    borrowBook: Scenario<BorrowBookScenes, ResponseDirective>,
    returnBook: Scenario<ReturnBookScenes, ResponseDirective>
  }
}

export const R = robustive(requirements)
