package example.library.domain.actors;

import example.library.domain.models.MemberId;
import io.github.robustive.Actor;
import java.util.Objects;

/**
 * 図書館のアクター（手で書く所。プロダクトのアクター）。実行の仕組みの {@link Actor} を実装し、{@code kind()} で、道具が作る
 * {@link ActorKind} を返す。
 *
 * <p>会員と司書は、会員の id（会員の札）を持つ。証拠を作る関数（{@code MemberEvidence}）は、このアクターを受けて、自分で
 * 確かめる（会員か司書のときだけ、その id で証拠を作る）。
 */
public sealed interface LibraryActor extends Actor {

  /** だれでもない人（サインインしていない人） */
  record Nobody() implements LibraryActor {
    @Override
    public ActorKind kind() {
      return ActorKind.nobody;
    }
  }

  /** 図書館の会員 */
  record Member(MemberId memberId) implements LibraryActor {
    public Member {
      Objects.requireNonNull(memberId, "memberId");
    }

    @Override
    public ActorKind kind() {
      return ActorKind.member;
    }
  }

  /** 司書（司書も、会員の札を持つ） */
  record Librarian(MemberId memberId) implements LibraryActor {
    public Librarian {
      Objects.requireNonNull(memberId, "memberId");
    }

    @Override
    public ActorKind kind() {
      return ActorKind.librarian;
    }
  }

  /** 毎朝のタイマー（画面を持たない） */
  record Scheduler() implements LibraryActor {
    @Override
    public ActorKind kind() {
      return ActorKind.scheduler;
    }
  }
}
