<script setup lang="ts">
// Illustration d'un lieu en grand, avec son numéro et son nom au-dessus.
// Se ferme avec Échap, le bouton, ou un toucher en dehors de l'image.
const props = defineProps<{ number: number; name: string; image: string }>()
const emit = defineEmits<{ close: [] }>()
const closeButton = ref<HTMLButtonElement | null>(null)

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('keydown', onKey)
  closeButton.value?.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
        class="fixed inset-0 z-50 bg-black/90 flex flex-col items-center p-4"
        role="dialog"
        aria-modal="true"
        :aria-label="`Lieu ${props.number} : ${props.name}`"
        @click.self="emit('close')"
    >
      <div class="w-full max-w-3xl flex items-start justify-between gap-3 mb-3">
        <div>
          <p class="text-sm uppercase tracking-wide text-stone-400">Lieu {{ props.number }}</p>
          <h2 class="text-2xl font-bold text-amber-400">{{ props.name }}</h2>
        </div>
        <button
            ref="closeButton"
            type="button"
            class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white font-semibold"
            @click="emit('close')"
        >Fermer</button>
      </div>
      <img
          :src="`/content/${props.image}.jpg`"
          :alt="`Illustration du lieu ${props.number}, ${props.name}`"
          class="min-h-0 flex-1 max-w-full object-contain rounded-xl"
          @click.self="emit('close')"
      />
    </div>
  </Teleport>
</template>
