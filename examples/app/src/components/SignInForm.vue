<template>
  <button @click="signIn">サインイン</button>
</template>

<script setup lang="ts">
// 部品。読み込む画面（SignIn.vue）までたどり、バウンダリの名前は「サインイン」になる
import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"

declare const helpers: Helpers

const signIn = () =>
  helpers.trigger(R.account.signIn.basics.ユーザはサインインボタンを押す({ email: "" }))
</script>
