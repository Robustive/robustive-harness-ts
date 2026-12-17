import { empty, withValues, type Scenes } from "@lib/robustive"
import type { AccountRecord } from "@domain/models/records"

/** 見本のアプリ: サインインする */
export const SignInScenes = {
  basics: {
    ユーザはサインインボタンを押す: withValues<{ email: string }>(),
    /** @next 資格が正しくない場合_システムは理由を伝える */
    システムは資格を確かめる: withValues<{ email: string }>(),
    /** @next システムはホーム画面を表示する */
    資格が正しい場合_システムはセッションを開始する: withValues<{ account: AccountRecord }>()
  },
  alternatives: {
    /** @next システムは理由を表示する */
    資格が正しくない場合_システムは理由を伝える: withValues<{ reason: string }>(),
    /** @next システムは資格を確かめる */
    ユーザは保存した資格で入り直す: withValues<{ email: string }>()
  },
  goals: {
    システムはホーム画面を表示する: empty,
    システムは理由を表示する: withValues<{ reason: string }>()
  }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes
