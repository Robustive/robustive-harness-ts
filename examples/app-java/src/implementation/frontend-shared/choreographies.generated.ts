// robustive scaffold が作る。手で直さない（作り直すと、消える）
import { createFrontendSearchBooksChoreography } from "./choreographies/catalog/searchBooks.choreography"
import { createFrontendBorrowBookChoreography } from "./choreographies/lending/borrowBook.choreography"
import { createFrontendRemindOverdueLoansChoreography } from "./choreographies/lending/remindOverdueLoans.choreography"
import { createFrontendReturnBookChoreography } from "./choreographies/lending/returnBook.choreography"

/** choreography の作り手に渡す値（作り手の引数の型） */
export type FrontendChoreographyContext = Parameters<typeof createFrontendSearchBooksChoreography>[0]

/** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */
export function createFrontendChoreographies(context: FrontendChoreographyContext) {
  return {
    catalog: {
      searchBooks: createFrontendSearchBooksChoreography(context)
    },
    lending: {
      borrowBook: createFrontendBorrowBookChoreography(context),
      remindOverdueLoans: createFrontendRemindOverdueLoansChoreography(context),
      returnBook: createFrontendReturnBookChoreography(context)
    }
  }
}
