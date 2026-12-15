// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json（$defs.BookId）
package example.library.domain.models;

import java.util.Objects;

/** 本の id */
public record BookId(String value) {

  public BookId {
    Objects.requireNonNull(value, "value");
  }
}
