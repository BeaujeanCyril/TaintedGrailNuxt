<script setup lang="ts">
// Boutons de l'écran du groupe : quelle vue afficher, et le plein écran.
// Placés dans la barre du plateau quand il est visible, pour ne prendre qu'une ligne.
defineProps<{ views: { key: string; label: string }[]; view: string; fullscreen: boolean; hideFullscreen?: boolean }>()
const emit = defineEmits<{ view: [key: string]; fullscreen: [] }>()
</script>

<template>
  <button
      v-for="v in views"
      :key="v.key"
      type="button"
      class="min-h-[44px] px-3 rounded-lg font-semibold text-sm"
      :class="view === v.key ? 'bg-amber-600' : 'bg-stone-700 hover:bg-stone-600'"
      :aria-pressed="view === v.key"
      @click="emit('view', v.key)"
  >{{ v.label }}</button>
  <button v-if="!hideFullscreen" type="button" class="min-h-[44px] px-3 rounded-lg bg-stone-700 hover:bg-stone-600 text-sm" @click="emit('fullscreen')">
    {{ fullscreen ? 'Quitter le plein écran' : 'Plein écran' }}
  </button>
</template>
