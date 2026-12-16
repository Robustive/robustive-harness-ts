// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/remindOverdueLoans.ts、src/implementation/shared/behaviors/lending/remindOverdueLoans.behavior.ts
package example.library.application.behaviors.lending;

import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.RemindOverdueLoans;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.RawValues;
import io.github.robustive.Scenario;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.SceneNotFound;
import io.github.robustive.ShouldNotRunHere;
import io.github.robustive.Usecase;
import java.util.Objects;
import java.util.Optional;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）の、バックエンドの振る舞いの枠。
 * 手書きの {@code RemindOverdueLoansBehavior} が継いで、abstract のメソッドを書く。
 * アクターは、{@link #next} と {@link #entry} の引数で受けて、シーンごとのメソッドに渡す。
 * 入口は、入口の型（{@code RemindOverdueLoansEndpoints}）にあるシーン。
 */
public abstract class RemindOverdueLoansBehaviorBase
    implements ScenarioDelegate<RemindOverdueLoans, ResponseDirective> {

  /**
   * 入口 basics.サービスは延滞を確かめる の値の読み手（入口の型 {@code RemindOverdueLoansEndpoints} の項目ごとのメソッド）。
   * どれも、まだ確かめていない値を返す: 文字、数、真偽の項目は、型が合わなければ空。そのほかの型の項目は、生の値のまま。
   * 形の確かめは、手書きの入口が行う。
   */
  public static final class 入口の値_サービスは延滞を確かめる {

    private final RawValues raw;

    private 入口の値_サービスは延滞を確かめる(RawValues raw) {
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

  /** 入口: basics.サービスは延滞を確かめる。本文は、まだ確かめていない値（読み手で、項目ごとに読む） */
  protected abstract Context<RemindOverdueLoans, ResponseDirective> 入口_サービスは延滞を確かめる(
      入口の値_サービスは延滞を確かめる raw, Actor actor) throws Exception;

  /** basics: サービスは延滞を確かめる */
  protected abstract Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(
      RemindOverdueLoans.サービスは延滞を確かめる scene, Actor actor) throws Exception;

  /** basics: バックエンドは督促を送る */
  protected abstract Context<RemindOverdueLoans, ResponseDirective> バックエンドは督促を送る(
      RemindOverdueLoans.バックエンドは督促を送る scene, Actor actor) throws Exception;

  /** alternatives: 延滞が無い場合_バックエンドは確かめた日を記録する */
  protected abstract Context<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を記録する(
      RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を記録する scene, Actor actor) throws Exception;

  /** アクターが、このユースケースを始めてよいか（アクターの {@code isAuthorizedTo} に問う） */
  @Override
  public final boolean authorize(Actor actor, String domain, String usecase) {
    return actor.isAuthorizedTo(domain, usecase);
  }

  /** バックエンドのシーンは、手書きのメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */
  @Override
  public final Context<RemindOverdueLoans, ResponseDirective> next(
      Context<RemindOverdueLoans, ResponseDirective> to,
      Actor actor,
      Scenario<RemindOverdueLoans, ResponseDirective> scenario) throws Exception {
    return switch (to.scene()) {
      case RemindOverdueLoans.サービスは延滞を確かめる s -> サービスは延滞を確かめる(s, actor);
      case RemindOverdueLoans.バックエンドは督促を送る s -> バックエンドは督促を送る(s, actor);
      case RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を記録する s -> 延滞が無い場合_バックエンドは確かめた日を記録する(s, actor);
      case RemindOverdueLoans.Goals g ->
          throw new IllegalStateException(
              "goals は流さない: " + Usecase.pathOf(scenario.domain(), scenario.usecase(), g));
    };
  }

  /**
   * 入口: 道のコースと、シーンの名前の、両方で引く。定義のコースと合わない組（goals、知らないコース、入口の無い
   * 名前）は、無いシーン。TypeScript の {@code backendScenarioDelegate} は、名前だけで引く（わざと違える）
   */
  @Override
  public final Context<RemindOverdueLoans, ResponseDirective> entry(
      String course,
      String sceneName,
      RawValues raw,
      Actor actor,
      Scenario<RemindOverdueLoans, ResponseDirective> scenario) throws Exception {
    return switch (course + "/" + sceneName) {
      case "basics/サービスは延滞を確かめる" -> 入口_サービスは延滞を確かめる(new 入口の値_サービスは延滞を確かめる(raw), actor);
      default ->
          throw new SceneNotFound(
              Usecase.entryPathOf(scenario.domain(), scenario.usecase(), course, sceneName));
    };
  }

  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */
  protected static Context<RemindOverdueLoans, ResponseDirective> just(RemindOverdueLoans scene) {
    return Context.just(scene);
  }

  /** 指示を添える（シナリオは、ここで止まる） */
  protected static Context<RemindOverdueLoans, ResponseDirective> withDirective(
      RemindOverdueLoans scene, ResponseDirective directive) {
    return Context.withDirective(scene, directive);
  }

  /** ゴールに、応答の状態の番号を添える（{@code ResponseDirective.responseWith}） */
  protected static Context<RemindOverdueLoans, ResponseDirective> withStatus(
      RemindOverdueLoans.Goals goal, long statusCode) {
    return Context.withDirective(goal, new ResponseDirective.responseWith(statusCode));
  }
}
