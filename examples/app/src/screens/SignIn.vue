<template>
  <button @click="signIn">サインイン</button>
</template>

<script setup lang="ts">
import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"

declare const helpers: Helpers

const signIn = () =>
  helpers.trigger(R.account.signIn.basics.ユーザはサインインボタンを押す({ email: "" }))
</script>
