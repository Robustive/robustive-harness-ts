// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/actors/usecaseAuthorization.ts
package example.library.domain.actors;

/**
 * アクターの種別（TypeScript の {@code ActorKind}）。定数の名前は、定義の文字のまま。手書きのアクター（{@code Actor}）が、
 * どれか 1 つを持つ
 */
public enum ActorKind {
  nobody,
  /** 図書館の会員 */
  member,
  /** 司書 */
  librarian,
  /** 毎朝のタイマー（画面を持たない） */
  scheduler
}
