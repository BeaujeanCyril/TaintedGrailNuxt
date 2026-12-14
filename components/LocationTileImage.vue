<script setup lang="ts">
// Illustration d'une carte Lieu rognée de sa marge d'impression, pour que deux cartes posées
// bord à bord se raccordent. Remplit son parent, qui doit être positionné.
const props = defineProps<{ image: string; bleed: number; thumb?: boolean }>()

const W = 1015
const H = 1488
const box = computed(() => {
  const b = Math.round(W * props.bleed)
  return {
    left: `${(-b / (W - 2 * b)) * 100}%`,
    top: `${(-b / (H - 2 * b)) * 100}%`,
    width: `${(W / (W - 2 * b)) * 100}%`,
    height: `${(H / (H - 2 * b)) * 100}%`
  }
})
</script>

<template>
  <span class="absolute inset-0 overflow-hidden">
    <img :src="`/content/${image}${thumb ? '.thumb' : ''}.jpg`" alt="" draggable="false" loading="lazy" class="absolute max-w-none object-fill" :style="box" />
  </span>
</template>
