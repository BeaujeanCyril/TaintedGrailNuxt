<script setup lang="ts">
// Illustration d'une carte Lieu rognée de sa marge d'impression, pour que deux cartes posées
// bord à bord se raccordent. Remplit son parent, qui doit être positionné.
// crop : rognage propre à cette carte (mesuré avec ses voisines) ; à défaut, la marge bleed.
import { cropStyle, defaultCrop, type Crop } from '~/utils/cardCrop'

const props = defineProps<{ image: string; bleed: number; crop?: Crop; thumb?: boolean }>()
const box = computed(() => cropStyle(props.crop ?? defaultCrop(props.bleed)))
</script>

<template>
  <span class="absolute inset-0 overflow-hidden">
    <img :src="`/content/${image}${thumb ? '.thumb' : ''}.jpg`" alt="" draggable="false" loading="lazy" class="absolute max-w-none object-fill" :style="box" />
  </span>
</template>
