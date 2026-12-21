// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/remindOverdueLoans.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.BookId;
import example.library.domain.models.MemberId;
import example.library.domain.usecases.ResponseDirective;
import io.github.robustive.Scenes;
import io.github.robustive.Usecase;
import io.github.robustive.UsecaseFactory;
import java.util.List;

/** lending.remindOverdueLoans の入れ物（シーンの型と {@code FACTORY}）。{@code R} のドメインの interface が継ぐ */
public interface RemindOverdueLoansUsecase {

  /** usecase: 延滞を知らせる（毎朝のタイマーから、サービスが始める。画面は無い。アクターのシーン自身が、入口） */
  sealed interface RemindOverdueLoans extends Scenes {

    /** 名前と、始めてよいかを確かめる関数（定義の static authorizations） */
    UsecaseFactory<RemindOverdueLoans, ResponseDirective> FACTORY =
        UsecaseFactory.of(
            "lending", "remindOverdueLoans", RemindOverdueLoansAuthorizer::canAuthorize);

    /** basics のシーン */
    sealed interface Basics extends RemindOverdueLoans, Scenes.Basic {
      /** 毎朝のタイマーが、サービスを起こす（入口があるので、バックエンドで動く） */
      record サービスは延滞を確かめる(String checkedOn) implements Basics {}

      record バックエンドは督促を送る(List<バックエンドは督促を送る.OverdueItem> overdue) implements Basics {

        /** @param dueDate 返す日（ISO 8601） */
        public record OverdueItem(BookId bookId, MemberId memberId, String dueDate) {}
      }

      static Usecase<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(String checkedOn) {
        return FACTORY.create(new サービスは延滞を確かめる(checkedOn));
      }

      static Usecase<RemindOverdueLoans, ResponseDirective> バックエンドは督促を送る(
          List<バックエンドは督促を送る.OverdueItem> overdue) {
        return FACTORY.create(new バックエンドは督促を送る(overdue));
      }
    }

    /** alternatives のシーン */
    sealed interface Alternatives extends RemindOverdueLoans, Scenes.Alternative {
      record 延滞が無い場合_バックエンドは確かめた日を記録する(String checkedOn) implements Alternatives {}

      static Usecase<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を記録する(
          String checkedOn) {
        return FACTORY.create(new 延滞が無い場合_バックエンドは確かめた日を記録する(checkedOn));
      }
    }

    /** goals のシーン */
    sealed interface Goals extends RemindOverdueLoans, Scenes.Goal {
      record バックエンドは送った督促の数を返す(long sent) implements Goals {}

      record 延滞が無い場合_バックエンドは確かめた日を返す(String checkedOn) implements Goals {}

      static Usecase<RemindOverdueLoans, ResponseDirective> バックエンドは送った督促の数を返す(long sent) {
        return FACTORY.create(new バックエンドは送った督促の数を返す(sent));
      }

      static Usecase<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を返す(
          String checkedOn) {
        return FACTORY.create(new 延滞が無い場合_バックエンドは確かめた日を返す(checkedOn));
      }
    }
  }
}
