<script setup lang="ts">
// Petite fenêtre ouverte en touchant une carte du plateau : on y demande seulement à l'explorer
// (ou à la dévoiler si elle est face cachée). La gestion de la carte est dans le volet « Gestion ».
const props = defineProps<{ campaignId: number; number: number; name: string; revealed: boolean }>()
const emit = defineEmits<{ reveal: []; close: [] }>()

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
        class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-tile-title"
        @click.self="emit('close')"
    >
      <div class="w-full max-w-xs p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl">
        <p class="text-sm uppercase tracking-wide text-stone-400">Lieu {{ props.number }}</p>
        <h2 id="board-tile-title" class="text-lg font-bold text-amber-400 mb-3">{{ props.revealed ? props.name : 'Carte face cachée' }}</h2>
        <div class="flex gap-2">
          <NuxtLink
              v-if="props.revealed"
              :to="`/campaigns/${props.campaignId}/explore/${props.number}`"
              class="flex-1 min-h-[44px] px-4 flex items-center justify-center bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-white"
          >Explorer</NuxtLink>
          <button
              v-else
              type="button"
              class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-white"
              @click="emit('reveal')"
          >Dévoiler</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="emit('close')">Annuler</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
