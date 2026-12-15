<script setup lang="ts">
// Compteur à − et + de la fiche : cibles de 44 px, et un nom lisible par un lecteur d'écran.
defineProps<{ label: string; who: string; atMax?: boolean }>()
defineEmits<{ step: [delta: number] }>()
</script>

<template>
  <div class="flex items-center justify-between gap-1 bg-black/20 rounded pl-2">
    <span class="text-sm text-white/80">{{ label }}</span>
    <div class="flex items-center gap-1">
      <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded" :aria-label="`Moins de ${label} pour ${who}`" @click="$emit('step', -1)">−</button>
      <span class="min-w-[2.5rem] text-center text-base font-bold text-white"><slot /></span>
      <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded disabled:opacity-40" :disabled="atMax" :aria-label="`Plus de ${label} pour ${who}`" :title="atMax ? 'Dernière case de la piste' : undefined" @click="$emit('step', 1)">+</button>
    </div>
  </div>
</template>
