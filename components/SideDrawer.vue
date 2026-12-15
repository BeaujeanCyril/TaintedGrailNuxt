<script setup lang="ts">
// Volet latéral : reste ouvert à droite pendant qu'on continue d'utiliser la page derrière.
// Se ferme avec son bouton ou Échap.
import { useTabletMode } from '~/composables/useTabletMode'

defineProps<{ title: string }>()
const { tablet } = useTabletMode()
const emit = defineEmits<{ close: [] }>()

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <aside
        class="fixed top-0 right-0 z-40 w-full max-w-sm flex flex-col bg-stone-900 border-l border-stone-600 shadow-2xl text-white"
        :class="tablet ? 'above-bar' : 'bottom-0'"
        :aria-label="title"
    >
      <header class="flex items-center justify-between gap-2 px-4 py-3 border-b border-stone-700">
        <h2 class="text-lg font-bold text-amber-400">{{ title }}</h2>
        <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="emit('close')">Fermer</button>
      </header>
      <div class="flex-1 overflow-y-auto p-4 space-y-4">
        <slot />
      </div>
    </aside>
  </Teleport>
</template>

<style scoped>
/* Mode tablette : le volet s'arrête au-dessus de la barre du bas */
.above-bar { bottom: calc(3.5rem + 2px + env(safe-area-inset-bottom)); }
</style>
