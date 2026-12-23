package example.library.domain.models;

import example.library.domain.actors.LibraryActor;
import io.github.robustive.Actor;
import java.util.Objects;
import java.util.Optional;

/**
 * 証拠の型（src/domain/models/memberEvidence.ts）の、実装と、作る関数（手で書く所。骨組みから書き始める）。
 *
 * <p>作る関数の引数と中身は、プロダクトが書く。証拠を作れるのは、このファイルの中だけ（証拠の interface は
 * {@code permits} で、実装は private のコンストラクタで、絞る）。作る関数は、生の id を受けず、アクターを受けて、自分で確かめる
 * （だれでも、好きな id で作れる形にしない）。証拠は、権限を確かめた所で作り、入口では作らない。
 */
public final class MemberEvidence {

  private MemberEvidence() {}

  /**
   * {@link MemberReadAccess} を作る。アクターが会員か司書のときだけ、その会員の id で作る。ほかのアクター（だれでもない人、
   * タイマー、知らないアクター）には、空を返す
   *
   * @param actor ユースケースを始めたアクター
   */
  public static Optional<MemberReadAccess> memberReadAccessOf(Actor actor) {
    return switch (actor) {
      case LibraryActor.Member m -> Optional.of(new MemberReadAccessValue(m.memberId()));
      case LibraryActor.Librarian l -> Optional.of(new MemberReadAccessValue(l.memberId()));
      case null, default -> Optional.empty();
    };
  }

  /** {@link MemberReadAccess} の実装（作れるのは、このファイルの中だけ。コンストラクタは private のまま） */
  static final class MemberReadAccessValue implements MemberReadAccess {
    private final MemberId memberId;

    private MemberReadAccessValue(MemberId memberId) {
      this.memberId = memberId;
    }

    @Override
    public MemberId memberId() {
      return memberId;
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof MemberReadAccessValue that
          && Objects.equals(this.memberId, that.memberId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(memberId);
    }

    @Override
    public String toString() {
      return "MemberReadAccess[memberId=" + memberId + "]";
    }
  }

  /**
   * 会員の情報を書き換えてよい証拠（書ける証拠は、読める証拠でもある）。シーンに出ない証拠なので、TypeScript には書かず、
   * ここに interface ごと手で書く。道具の作る {@link MemberReadAccess} を extends に書いたので、{@code robustive scaffold}
   * が、生成物の {@code permits} に、これをつなぐ
   */
  public sealed interface MemberWriteAccess extends MemberReadAccess
      permits MemberWriteAccessValue {}

  /**
   * {@link MemberWriteAccess} を作る。アクターが司書のときだけ、その会員の id で作る。ほかのアクターには、空を返す
   *
   * @param actor ユースケースを始めたアクター
   */
  public static Optional<MemberWriteAccess> memberWriteAccessOf(Actor actor) {
    return switch (actor) {
      case LibraryActor.Librarian l -> Optional.of(new MemberWriteAccessValue(l.memberId()));
      case null, default -> Optional.empty();
    };
  }

  /** {@link MemberWriteAccess} の実装（作れるのは、このファイルの中だけ。コンストラクタは private のまま） */
  static final class MemberWriteAccessValue implements MemberWriteAccess {
    private final MemberId memberId;

    private MemberWriteAccessValue(MemberId memberId) {
      this.memberId = memberId;
    }

    @Override
    public MemberId memberId() {
      return memberId;
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof MemberWriteAccessValue that
          && Objects.equals(this.memberId, that.memberId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(memberId);
    }

    @Override
    public String toString() {
      return "MemberWriteAccess[memberId=" + memberId + "]";
    }
  }
}
