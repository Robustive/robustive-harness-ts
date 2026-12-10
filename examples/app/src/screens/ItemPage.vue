<template>
  <article>
    <h1>品物</h1>
    <StockNotice />
  </article>
</template>

<script setup lang="ts">
// 品物の画面。入荷の知らせの部品（StockNotice）を、カートの画面と分け合う
import StockNotice from "@/components/StockNotice.vue"
</script>
