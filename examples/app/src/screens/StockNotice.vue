<template>
  <section>
    <p>入荷待ちの品物</p>
    <button @click="subscribe">入荷したら知らせる</button>
  </section>
</template>

<script lang="ts">
export default { name: "StockNotice" }
</script>

<script setup lang="ts">
import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"

declare const helpers: Helpers

const subscribe = () =>
  helpers.trigger(R.shop.placeOrder.alternatives.ユーザは入荷の知らせを申し込む({ itemId: "" }))
// 図にしていないユースケース（読む所は、黙って飛ばす）
const other = () => helpers.trigger(R.profile.configureLanguage.basics.ユーザは言語を確認する())
</script>
