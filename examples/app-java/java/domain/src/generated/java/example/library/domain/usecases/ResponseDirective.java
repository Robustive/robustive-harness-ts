// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/directive.ts
package example.library.domain.usecases;

import example.library.domain.models.MemberId;

/** シーンの結果に添える指示（添えると、シナリオは、そこで止まる） */
public sealed interface ResponseDirective {
  record responseWith(long statusCode) implements ResponseDirective {}

  record startSession(MemberId memberId) implements ResponseDirective {}
}
