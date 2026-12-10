import type { Empty } from "@lib/robustive"
import type { AccountRecord } from "@domain/models/records"

/** 見本のアプリ: サインインする */
export type SignInScenes = {
  basics: {
    ユーザはサインインボタンを押す: { email: string }
    システムは資格を確かめる: { email: string }
    資格が正しい場合_システムはセッションを開始する: { account: AccountRecord }
  }
  alternatives: {
    資格が正しくない場合_システムは理由を伝える: { reason: string }
    ユーザは保存した資格で入り直す: { email: string }
  }
  goals: {
    システムはホーム画面を表示する: Empty
    システムは理由を表示する: { reason: string }
  }
}
