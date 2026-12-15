<script setup lang="ts">
// Fenêtre de confirmation de toute l'appli (voir composables/useConfirm.ts)
const { current, answer } = useConfirm()
useEscape(() => answer(false), () => current.value !== null)
</script>

<template>
  <Teleport to="body">
    <div v-if="current" class="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
      <div class="w-full max-w-md p-4 bg-stone-800 border-2 border-stone-400 rounded-xl shadow-xl text-white">
        <h2 id="confirm-title" class="text-lg font-bold text-amber-400">{{ current.title }}</h2>
        <p v-if="current.text" class="mt-2 text-stone-200 whitespace-pre-line">{{ current.text }}</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="answer(true)">{{ current.confirm }}</button>
          <button type="button" class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="answer(false)">{{ current.cancel ?? 'Annuler' }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
