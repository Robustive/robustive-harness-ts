package example.library.application.behaviors.lending;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import example.library.domain.actors.Actor;
import org.junit.jupiter.api.Test;
import robustive.NotImplementedYet;
import robustive.RawValues;

/**
 * 本を借りる（lending.borrowBook）の振る舞いの試験（手で書く所。骨組みから書き始める）。
 * Spring なしで、偽物の口を渡して、入口から流す。
 *
 * <p>今は、振る舞いが、まだ書いていない（{@code NotImplementedYet}）ことだけを確かめる。振る舞いを書くと、この試験は落ちる。
 * そのときに、本物の試験に書き換える。
 */
class BorrowBookBehaviorTest {

  @Test
  void まだ書いていない() {
    var deps = new BorrowBookBehavior.Deps();
    var behavior = new BorrowBookBehavior(new Actor.Nobody(), deps);
    String course = "basics";
    String scene = "バックエンドは貸し出しを記録する";
    assertThatThrownBy(() -> behavior.entry(course, scene, RawValues.empty()))
        .isInstanceOf(NotImplementedYet.class);
  }
}
