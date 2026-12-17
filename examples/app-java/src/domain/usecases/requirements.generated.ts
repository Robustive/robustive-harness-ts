// robustive scaffold が作る。手で直さない（作り直すと、消える）
import { SearchBooksScenario } from "./catalog/searchBooks"
import { BorrowBookScenario } from "./lending/borrowBook"
import { RemindOverdueLoansScenario } from "./lending/remindOverdueLoans"
import { ReturnBookScenario } from "./lending/returnBook"

/** ドメインごとのユースケースの一覧（項目の値は、Scenario を継ぐクラス） */
export const requirements = {
  catalog: {
    searchBooks: SearchBooksScenario
  },
  lending: {
    borrowBook: BorrowBookScenario,
    remindOverdueLoans: RemindOverdueLoansScenario,
    returnBook: ReturnBookScenario
  }
}
