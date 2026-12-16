/**
 * 見本 4: 同じアクターが、基本コースで 2 つの操作をするもの。席を予約する。
 * 操作ごとに行を分け、アクターは 1 つのまま、それぞれの行のバウンダリへ線を引く（まとめた形。SPEC 6.2 節）。
 * `@robustive/robustive-ts` には寄らないので、`empty`、`withValues`、`Scenes` は、ここで宣言する。
 */
type Empty = Record<string, never>
const empty: Empty = {}
const withValues = <T extends object>(): T => ({}) as T
type Scenes = { basics: object; alternatives: object; goals: object }

export const ReserveSeatScenes = {
  basics: {
    /** @boundary 席の一覧の画面 */
    ユーザは席を選んで仮押さえする: withValues<{ seatId: string }>(),
    システムは席の空きを確かめる: withValues<{
      /** @entity 席 */
      seat: { id: string }
    }>(),
    空いている場合_システムは席を仮押さえする: empty,
    /** @boundary 支払いの画面 */
    ユーザは支払いの情報を入れて確定する: withValues<{ card: string }>(),
    システムは支払いを行う: withValues<{ amount: number }>(),
    支払いができた場合_システムは予約を確定する: withValues<{
      /** @entity 席 */
      seat: { id: string }
    }>()
  },
  alternatives: {
    /** @from システムは席の空きを確かめる */
    空いていない場合_システムはほかの席を勧める: empty,
    /** @from システムは支払いを行う */
    支払いができない場合_システムは仮押さえを解く: empty
  },
  goals: {
    /**
     * @boundary 予約完了の画面
     * @from 支払いができた場合_システムは予約を確定する
     */
    システムは予約の完了を表示する: empty
  }
} satisfies Scenes
export type ReserveSeatScenes = typeof ReserveSeatScenes
