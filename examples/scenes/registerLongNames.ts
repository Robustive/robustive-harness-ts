/**
 * 見本 3: 名前が長いもの。会員を登録し、管理者が承認する。英字の混じる名前、2 人のアクター、2 つの @next を持つシーンを含む。
 * `@robustive/robustive-ts` には寄らないので、`empty`、`withValues`、`Scenes` は、ここで宣言する。
 */
type Empty = Record<string, never>
const empty: Empty = {}
const withValues = <T extends object>(): T => ({}) as T
type Scenes = { basics: object; alternatives: object; goals: object }

export const RegisterMemberScenes = {
  basics: {
    /** @boundary 会員登録の入力フォームと利用規約への同意の画面 */
    ユーザは氏名とメールアドレスと所属する組織の名前を入力して登録ボタンを押下する: withValues<{
      name: string
      email: string
    }>(),
    /**
     * @next すでに同じメールアドレスで登録されている場合_システムはパスワードの再設定の案内を表示する
     */
    システムは入力されたメールアドレスがすでに登録されていないかを確かめる: withValues<{
      /** @entity 会員のアカウント */
      account: { email: string } | null
    }>(),
    /** @next メールの送信に失敗した場合_システムは時間をおいて送信をやり直す予定を登録する */
    登録されていない場合_システムは確認のためのメールをSMTPServerから送信する: withValues<{
      email: string
    }>(),
    /**
     * @actor 組織の管理者
     * @boundary 承認待ちの会員の一覧と承認の操作の画面
     */
    ユーザは承認待ちの会員の申し込みの内容を確かめて承認する: withValues<{ memberId: string }>(),
    /**
     * @next メールの送信に失敗した場合_システムは時間をおいて送信をやり直す予定を登録する
     * @next システムは登録の完了を知らせる
     */
    システムは会員のアカウントを有効にしてWelcomeMailを送る: withValues<{
      /** @entity 会員のアカウント */
      account: { email: string }
    }>()
  },
  alternatives: {
    すでに同じメールアドレスで登録されている場合_システムはパスワードの再設定の案内を表示する:
      empty,
    メールの送信に失敗した場合_システムは時間をおいて送信をやり直す予定を登録する: empty
  },
  goals: {
    /** @boundary 登録が完了したことと次にすることを知らせる画面 */
    システムは登録の完了を知らせる: empty
  }
} satisfies Scenes
export type RegisterMemberScenes = typeof RegisterMemberScenes
