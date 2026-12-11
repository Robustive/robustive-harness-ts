<template>
  <button @click="signIn">サインイン</button>
</template>

<script setup lang="ts">
// 部品。読み込む画面（SignIn.vue）までたどり、バウンダリの名前は「サインイン」になる
import { R } from "@domain/usecases"
import type { Context, Helpers } from "@lib/robustive"

declare const helpers: Helpers

// ユースケースを、オブジェクトの値に入れて使う（`U.account` は `R.account.signIn` と読む）
const U = { account: R.account.signIn }
// 包む関数。中の `helpers.trigger(usecase)` は、引数を渡すだけの中継なので、読む所は飛ばす
const trigger = <S,>(usecase: Context<S>) => helpers.trigger(usecase)

const signIn = () => trigger(U.account.basics.ユーザはサインインボタンを押す({ email: "" }))
</script>
