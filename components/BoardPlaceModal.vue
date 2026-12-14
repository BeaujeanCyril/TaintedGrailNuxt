<script setup lang="ts">
// Petite fenêtre ouverte en touchant une case libre du plateau : on y donne le numéro du lieu à poser,
// ou on indique qu'il n'y a aucun lieu à cet endroit (la case n'est alors plus proposée).
// Se ferme avec Échap, « Annuler », ou un toucher en dehors.
const props = defineProps<{
  suggestion?: number | null // voisine déjà connue pour cette case
  names: Record<number, { name: string }>
  error?: string
  closed?: boolean // la case est déjà notée « aucun lieu »
  canClose?: boolean // une carte visible touche la case : on peut y noter « aucun lieu »
}>()
const emit = defineEmits<{ place: [number: number]; none: []; reopen: []; close: [] }>()

const value = ref(props.suggestion ? String(props.suggestion) : '')
const input = ref<HTMLInputElement | null>(null)
const localError = ref('')
const number = computed(() => parseInt(value.value.trim()))
const name = computed(() => props.names[number.value]?.name ?? '')

function submit() {
  if (!Number.isInteger(number.value) || number.value < 1) {
    localError.value = 'Indiquez le numéro du lieu à poser'
    return
  }
  localError.value = ''
  emit('place', number.value)
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('keydown', onKey)
  input.value?.focus()
  input.value?.select()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
        class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-place-title"
        @click.self="emit('close')"
    >
      <form class="w-full max-w-xs p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl" @submit.prevent="submit">
        <h2 id="board-place-title" class="text-lg font-bold text-amber-400 mb-3">Poser un lieu ici</h2>
        <label for="board-place-number" class="block text-sm text-stone-300 mb-1">Numéro du lieu</label>
        <input
            id="board-place-number"
            ref="input"
            v-model="value"
            type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off"
            class="w-full min-h-[44px] px-3 text-center text-xl bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
        />
        <p class="mt-1 min-h-[1.25rem] text-sm text-stone-400">{{ name }}</p>
        <p v-if="closed" class="mt-1 text-sm text-stone-300">Cette case est notée « aucun lieu ».</p>
        <p v-if="localError || error" class="mt-1 text-sm text-red-400" role="alert">{{ localError || error }}</p>
        <div class="mt-3 flex gap-2">
          <button type="submit" class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-white">Poser</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="emit('close')">Annuler</button>
        </div>
        <button
            v-if="closed"
            type="button"
            class="mt-2 w-full min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white"
            @click="emit('reopen')"
        >Annuler « aucun lieu »</button>
        <button
            v-else-if="canClose"
            type="button"
            class="mt-2 w-full min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white"
            @click="emit('none')"
        >Aucun lieu ici</button>
      </form>
    </div>
  </Teleport>
</template>
