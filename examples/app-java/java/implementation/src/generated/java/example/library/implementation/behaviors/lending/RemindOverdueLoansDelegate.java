// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/remindOverdueLoans.ts、src/implementation/shared/behaviors/lending/remindOverdueLoans.behavior.ts
package example.library.implementation.behaviors.lending;

import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.RemindOverdueLoansUsecase.RemindOverdueLoans;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.RawValues;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.SceneNotFound;
import io.github.robustive.ShouldNotRunHere;
import io.github.robustive.Usecase;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）の、バックエンドの振る舞いをつなぐ（実行の仕組みの {@code ScenarioDelegate}）。
 * 手で書く {@code RemindOverdueLoansBehavior} の欄を、名前でじかに読んで、シーンと入口と権限の行き先を振り分ける。
 * 手で書くクラスは、アクターが同じ（同じインスタンス）あいだ、1 つを使い回す。
 * 入口は、入口の型（{@code RemindOverdueLoansEndpoints}）にあるシーン。
 */
public final class RemindOverdueLoansDelegate
    implements ScenarioDelegate<RemindOverdueLoans, ResponseDirective> {
  private static final String DOMAIN = RemindOverdueLoans.FACTORY.domain();
  private static final String USECASE = RemindOverdueLoans.FACTORY.usecase();

  /** basics の、バックエンドのシーン（引数は、シーンの項目） */
  public interface Basics {
    /** basics: サービスは延滞を確かめる */
    Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(String checkedOn) throws Exception;

    /** basics: バックエンドは督促を送る */
    Context<RemindOverdueLoans, ResponseDirective> バックエンドは督促を送る(
        List<RemindOverdueLoans.Basics.バックエンドは督促を送る.OverdueItem> overdue) throws Exception;
  }

  /** alternatives の、バックエンドのシーン（引数は、シーンの項目） */
  public interface Alternatives {
    /** alternatives: 延滞が無い場合_バックエンドは確かめた日を記録する */
    Context<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を記録する(String checkedOn)
        throws Exception;
  }

  /**
   * 入口（外から来た、まだ確かめていない値から、始めのシーンを作る）。コースごと。
   * 入口は、来た値の形のチェックだけ（アクターも口の束も使わない。規約の決まり 9）。
   */
  public static final class Endpoints {

    /** basics の入口 */
    public interface Basics {
      /** 入口: basics.サービスは延滞を確かめる。本文は、まだ確かめていない値（読み手で、項目ごとに読む） */
      Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(入口の値_サービスは延滞を確かめる raw)
          throws Exception;

      /**
       * 入口 basics.サービスは延滞を確かめる の値の読み手（入口の型 {@code RemindOverdueLoansEndpoints} の項目ごとのメソッド）。
       * どれも、まだ確かめていない値を返す: 文字、数、真偽の項目は、型が合わなければ空。そのほかの型の項目は、生の値のまま。
       * 形の確かめは、手書きの入口が行う。
       */
      final class 入口の値_サービスは延滞を確かめる {

        private final RawValues raw;

        /** 同じパッケージ（振る舞いをつなぐクラスと、試験）から作る */
        入口の値_サービスは延滞を確かめる(RawValues raw) {
          this.raw = Objects.requireNonNull(raw, "raw");
        }

        /** checkedOn: 文字なら、その値 */
        public Optional<String> checkedOn() {
          return raw.string("checkedOn");
        }

        /** checkedOn があるか（値が null でも、ある） */
        public boolean has_checkedOn() {
          return raw.has("checkedOn");
        }

        /** checkedOn があって、値が null か */
        public boolean isNull_checkedOn() {
          return raw.isNull("checkedOn");
        }
      }
    }

    public final Basics basics;

    public Endpoints(Basics basics) {
      this.basics = Objects.requireNonNull(basics, "basics");
    }
  }

  /** 権限で断られたときの行き先（入口のあるシーンだけ）。コースごと。書かなければ {@code null}（行き先なし） */
  public static final class Unauthorized {

    /** basics の、権限で断られたときの行き先 */
    public interface Basics {
      /** 行き先: basics.サービスは延滞を確かめる。既定は {@code null}（行き先なし） */
      default Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる() throws Exception {
        return null;
      }
    }

    public final Basics basics;

    public Unauthorized(Basics basics) {
      this.basics = Objects.requireNonNull(basics, "basics");
    }
  }

  /** 手で書くクラスと、それを作ったアクター（1 つの欄で持ち、組を取り違えない） */
  private record Held(Actor actor, RemindOverdueLoansBehavior behavior) {}

  private final Function<Actor, RemindOverdueLoansBehavior> create;

  private volatile Held held;

  /**
   * @param create アクターから、手で書くクラスを作る（{@code actor -> new RemindOverdueLoansBehavior(deps, actor)}）
   */
  public RemindOverdueLoansDelegate(Function<Actor, RemindOverdueLoansBehavior> create) {
    this.create = Objects.requireNonNull(create, "create");
  }

  /** 来たアクターの、手で書くクラス。持っているものを作ったアクターと、同じインスタンスでなければ、作り直す */
  private RemindOverdueLoansBehavior of(Actor actor) {
    Held current = held;
    if (current == null || current.actor() != actor) {
      current = new Held(actor, Objects.requireNonNull(create.apply(actor), "behavior"));
      held = current;
    }
    return current.behavior();
  }

  /** バックエンドのシーンは、手書きの欄のメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */
  @Override
  public Context<RemindOverdueLoans, ResponseDirective> next(
      Context<RemindOverdueLoans, ResponseDirective> to, Actor actor) throws Exception {
    return switch (to.scene()) {
      case RemindOverdueLoans.Basics.サービスは延滞を確かめる s -> of(actor).basics.サービスは延滞を確かめる(s.checkedOn());
      case RemindOverdueLoans.Basics.バックエンドは督促を送る s -> of(actor).basics.バックエンドは督促を送る(s.overdue());
      case RemindOverdueLoans.Alternatives.延滞が無い場合_バックエンドは確かめた日を記録する s ->
          of(actor).alternatives.延滞が無い場合_バックエンドは確かめた日を記録する(s.checkedOn());
      case RemindOverdueLoans.Goals g ->
          throw new IllegalStateException("goals は流さない: " + Usecase.pathOf(DOMAIN, USECASE, g));
    };
  }

  /** 入口: 道のコースと、シーンの名前の、両方で引く。無い組（goals、知らないコース、入口の無い名前）は、無いシーン */
  @Override
  public Context<RemindOverdueLoans, ResponseDirective> validateEntry(
      Actor actor, String course, String sceneName, RawValues raw) throws Exception {
    return switch (course + "/" + sceneName) {
      case "basics/サービスは延滞を確かめる" ->
          of(actor).endpoints.basics.サービスは延滞を確かめる(new Endpoints.Basics.入口の値_サービスは延滞を確かめる(raw));
      default -> throw new SceneNotFound(Usecase.entryPathOf(DOMAIN, USECASE, course, sceneName));
    };
  }

  /** 権限で断られたとき: 入口のあるシーンは、{@code unauthorized} の欄へ。ほかは、行き先なし（{@code null}） */
  @Override
  public Context<RemindOverdueLoans, ResponseDirective> unauthorized(
      Actor actor, String course, String sceneName) throws Exception {
    return switch (course + "/" + sceneName) {
      case "basics/サービスは延滞を確かめる" -> of(actor).unauthorized.basics.サービスは延滞を確かめる();
      default -> null;
    };
  }

  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */
  public static Context<RemindOverdueLoans, ResponseDirective> just(RemindOverdueLoans scene) {
    return Context.just(scene);
  }

  /** 指示を添える（シナリオは、ここで止まる） */
  public static Context<RemindOverdueLoans, ResponseDirective> withDirective(
      RemindOverdueLoans scene, ResponseDirective directive) {
    return Context.withDirective(scene, directive);
  }

  /** ゴールに、応答の状態の番号を添える（{@code ResponseDirective.responseWith}） */
  public static Context<RemindOverdueLoans, ResponseDirective> withStatus(
      RemindOverdueLoans.Goals goal, long statusCode) {
    return Context.withDirective(goal, new ResponseDirective.responseWith(statusCode));
  }
}
