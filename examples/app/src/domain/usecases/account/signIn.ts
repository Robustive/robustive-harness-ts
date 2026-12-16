import { empty, withValues, type Scenes } from "@lib/robustive"
import type { AccountRecord } from "@domain/models/records"

/** 見本のアプリ: サインインする */
export const SignInScenes = {
  basics: {
    ユーザはサインインボタンを押す: withValues<{ email: string }>(),
    システムは資格を確かめる: withValues<{ email: string }>(),
    資格が正しい場合_システムはセッションを開始する: withValues<{ account: AccountRecord }>()
  },
  alternatives: {
    資格が正しくない場合_システムは理由を伝える: withValues<{ reason: string }>(),
    ユーザは保存した資格で入り直す: withValues<{ email: string }>()
  },
  goals: {
    システムはホーム画面を表示する: empty,
    システムは理由を表示する: withValues<{ reason: string }>()
  }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes
