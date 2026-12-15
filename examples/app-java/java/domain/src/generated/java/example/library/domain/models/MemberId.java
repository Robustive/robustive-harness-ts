// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json（$defs.MemberId）
package example.library.domain.models;

import java.util.Objects;

/** 会員の id */
public record MemberId(String value) {

  public MemberId {
    Objects.requireNonNull(value, "value");
  }
}
