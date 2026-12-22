package example.library.implementation.behaviors.lending;

import static example.library.implementation.behaviors.lending.BorrowBookDelegate.just;

import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberEvidence;
import example.library.domain.models.MemberId;
import example.library.domain.models.MemberReadAccess;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.BorrowBookUsecase.BorrowBook;
import example.library.implementation.behaviors.lending.BorrowBookDelegate.Endpoints;
import example.library.implementation.behaviors.lending.BorrowBookDelegate.Endpoints.入口の値_バックエンドは貸し出しを記録する;
import example.library.implementation.behaviors.lending.BorrowBookDelegate.Scenes;
import example.library.implementation.behaviors.lending.BorrowBookDelegate.Unauthorized;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.Objects;

/**
 * 本を借りる（lending.borrowBook）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * 口の束とアクターを受けて作る。欄（{@code endpoints}、{@code unauthorized}、{@code scenes}）の中に、シーンの処理を書く。
 *
 * <p>注意: 欄の初期化は、コンストラクタの本体より先に走る。{@code deps} と {@code actor} は、メソッドの中で使う
 * （欄の初期化の式の中で、じかに読むと null）。
 *
 * <p>入口は、来た値（本の id）の形を確かめて、入るシーンを作るだけ。会員は、シーンの本体で、アクターを証拠の作る関数
 * （{@link MemberEvidence#memberReadAccessOf}）に渡して確かめる。棚にあれば、貸し出しを記録して、貸し出しを返す。貸し出し中
 * なら、予約を受け付けて、予約の順番を返す。予約のシーンには、確かめた証拠（{@link MemberReadAccess}）を渡す。
 */
public final class BorrowBookBehavior {

  /** 棚の口（本が、今どこにあるか） */
  public interface Shelf {
    Availability availabilityOf(BookId bookId);
  }

  /** 貸し出しと予約の口 */
  public interface Loans {
    Loan lend(BookId bookId, MemberId memberId);

    /** 予約を足し、待っている人の中の順番（1 から）を返す */
    long reserve(BookId bookId, MemberId memberId);
  }

  /** この振る舞いが使う口 */
  public record Deps(Shelf shelf, Loans loans) {
    public Deps {
      Objects.requireNonNull(shelf, "shelf");
      Objects.requireNonNull(loans, "loans");
    }
  }

  private final Deps deps;
  private final Actor actor;

  public BorrowBookBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
            入口の値_バックエンドは貸し出しを記録する raw) {
          // 入口は、来た値の形のチェックだけ（アクターも deps も使わない。会員の id は、シーンの本体で取る）
          BookId bookId = new BookId(raw.bookId().orElseThrow());
          return just(new BorrowBook.Basics.バックエンドは貸し出しを記録する(bookId));
        }
      };

  public final Unauthorized unauthorized = new Unauthorized() {};

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
          // ここに来るのは、権限の並び（static authorizations）にある会員と司書だけ。証拠は、作る関数が、アクターを見て作る
          MemberReadAccess member = MemberEvidence.memberReadAccessOf(actor).orElseThrow();
          Availability availability = deps.shelf().availabilityOf(bookId);
          if (availability instanceof Availability.onShelf) {
            Loan loan = deps.loans().lend(bookId, member.memberId());
            return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(loan));
          }
          return just(
              new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(
                  bookId, member, availability));
        }

        @Override
        public Context<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
            BookId bookId, MemberReadAccess member, Availability availability) {
          return reserved(deps.loans().reserve(bookId, member.memberId()));
        }
      };

  /** 予約の順番を返す（取り置きの期限は、本が戻るまで決まらない） */
  private static Context<BorrowBook, ResponseDirective> reserved(long position) {
    return just(
        new BorrowBook.Goals.貸し出し中の場合_フロントエンドは予約の順番を表示する(
            new BorrowBook.Goals.貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation(
                position, null)));
  }
}
