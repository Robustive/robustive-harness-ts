// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json（$defs.Loan）
package example.library.domain.models;

import io.github.robustive.Omittable;

/**
 * 貸し出し
 *
 * @param dueDate 返す日（ISO 8601）
 * @param note 窓口の書き添え
 */
public record Loan(BookId bookId, MemberId memberId, String dueDate, @Omittable String note) {}
