// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/remindOverdueLoans.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.BookId;
import example.library.domain.models.MemberId;
import io.github.robustive.Scene;
import java.util.List;

/** usecase: 延滞を知らせる（毎朝のタイマーから、サービスが始める。画面は無い。アクターのシーン自身が、入口） */
public sealed interface RemindOverdueLoans extends Scene {

  /** basics のシーン */
  sealed interface Basics extends RemindOverdueLoans, Scene.Basic {}

  /** alternatives のシーン */
  sealed interface Alternatives extends RemindOverdueLoans, Scene.Alternative {}

  /** goals のシーン */
  sealed interface Goals extends RemindOverdueLoans, Scene.Goal {}

  /** 毎朝のタイマーが、サービスを起こす（入口があるので、バックエンドで動く） */
  record サービスは延滞を確かめる(String checkedOn) implements Basics {}

  record バックエンドは督促を送る(List<バックエンドは督促を送る.OverdueItem> overdue) implements Basics {

    /** @param dueDate 返す日（ISO 8601） */
    public record OverdueItem(BookId bookId, MemberId memberId, String dueDate) {}
  }

  record 延滞が無い場合_バックエンドは確かめた日を記録する(String checkedOn) implements Alternatives {}

  record バックエンドは送った督促の数を返す(long sent) implements Goals {}

  record 延滞が無い場合_バックエンドは確かめた日を返す(String checkedOn) implements Goals {}
}
