// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json（evidences.MemberReadAccess）
package example.library.domain.models;

/** 会員を確かめた証拠（バックエンドが、アクターから会員を引いて確かめた所だけが作る）。項目は、確かめた会員の id */
public sealed interface MemberReadAccess
    permits MemberEvidence.MemberWriteAccess, MemberEvidence.MemberReadAccessValue {
  MemberId memberId();
}
