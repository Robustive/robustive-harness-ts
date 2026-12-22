package example.library.domain.models;

import java.util.Objects;

/**
 * 証拠の型（src/domain/models/memberEvidence.ts）の、実装と、作る関数（手で書く所。骨組みから書き始める）。
 *
 * <p>作る関数の引数と中身は、プロダクトが書く。証拠を作れるのは、このファイルの中だけ（証拠の interface は
 * {@code permits} で、実装は private のコンストラクタで、絞る）。証拠は、権限を確かめた所で作り、入口では作らない。
 */
public final class MemberEvidence {

  private MemberEvidence() {}

  /**
   * {@link MemberReadAccess} を作る。会員を確かめた所（アクターから会員の id を引いた所）だけが呼ぶ
   *
   * @param memberId 確かめた会員の id
   */
  public static MemberReadAccess memberReadAccessOf(MemberId memberId) {
    return new MemberReadAccessValue(Objects.requireNonNull(memberId, "memberId"));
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
  }
}
