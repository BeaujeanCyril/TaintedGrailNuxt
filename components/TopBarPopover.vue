<script setup lang="ts">
// Petit panneau ancré sous la barre du haut : un réglage s'y ouvre sans quitter la partie. Fenêtre (role dialog) téléportée
// dans le body, donc la barre du haut reste affichée tant qu'il est ouvert (voir TabletTopBar).
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
useEscape(() => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 bg-black/40 flex justify-center items-start pt-[72px] px-3" @click.self="emit('close')">
      <div role="dialog" aria-modal="true" :aria-label="title" class="w-full max-w-lg max-h-[calc(100dvh-88px)] flex flex-col bg-stone-900 border-2 border-amber-700 rounded-xl shadow-2xl text-white">
        <header class="flex items-center justify-between gap-2 px-4 py-2 border-b border-stone-700">
          <h2 class="text-lg font-bold text-amber-400">{{ title }}</h2>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="emit('close')">Fermer</button>
        </header>
        <div class="p-4 overflow-y-auto"><slot /></div>
      </div>
    </div>
  </Teleport>
</template>
