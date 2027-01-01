// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.domain.actors;

/**
 * アクターの種別（定義の {@code static authorizations} の鍵を、定義の順に集め、設定の {@code subjects.actors} の表の鍵のうち
 * 無いものを足したもの）。定数の名前は、定義の文字のまま。プロダクトのアクター（実行の仕組みの {@code Actor}）が、
 * {@code kind()} で、どれか 1 つを返す
 */
public enum ActorKind {
  nobody,
  member,
  librarian,
  scheduler;

  /** サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401） */
  public boolean unauthenticated() {
    return false;
  }
}
