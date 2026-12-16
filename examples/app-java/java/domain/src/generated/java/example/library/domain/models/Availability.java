// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json（$defs.Availability）
package example.library.domain.models;

import io.github.robustive.Discriminator;

/** 本の、今の様子 */
@Discriminator("kind")
public sealed interface Availability {
  /** @param shelf 置いてある棚 */
  record onShelf(String shelf) implements Availability {}

  /** @param dueDate 返す日（ISO 8601） */
  record lent(String dueDate) implements Availability {}

  record lost() implements Availability {}
}
