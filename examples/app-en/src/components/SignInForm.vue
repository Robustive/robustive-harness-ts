<template>
  <button @click="signIn">Sign in</button>
</template>

<script setup lang="ts">
// A component. The reader follows the imports up to the screen (SignIn.vue), so the boundary is "Sign in"
import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"

declare const helpers: Helpers

const signIn = () => helpers.trigger(R.account.signIn.basics.userClicksSignInButton({ email: "" }))
</script>
