<script setup lang="ts">
// Message bref posé par-dessus la page : ne décale rien, disparaît seul, se ferme au toucher du ✕.
// Le mot « Refusé » et le picto disent l'erreur : la couleur ne porte jamais seule l'information.
const props = withDefaults(defineProps<{ message: string; kind?: 'error' | 'info'; duration?: number }>(), { kind: 'error', duration: 4000 })
const emit = defineEmits<{ (e: 'close'): void }>()

let timer: ReturnType<typeof setTimeout> | undefined
watch(() => props.message, (v) => {
  if (timer) clearTimeout(timer)
  if (v) timer = setTimeout(() => emit('close'), props.duration)
}, { immediate: true })
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
</script>

<template>
  <div
    v-if="message"
    class="fixed top-3 left-1/2 -translate-x-1/2 z-[80] max-w-[90vw] flex items-center gap-2 pl-3 pr-1 py-1 rounded-lg shadow-lg text-white text-sm border-2"
    :class="kind === 'error' ? 'bg-red-900 border-red-300' : 'bg-stone-700 border-stone-400'"
    :role="kind === 'error' ? 'alert' : 'status'"
  >
    <svg v-if="kind === 'error'" viewBox="0 0 24 24" class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></svg>
    <span><strong v-if="kind === 'error'">Refusé : </strong>{{ message }}</span>
    <button type="button" class="min-h-[44px] min-w-[44px] px-2 rounded-lg bg-black/30 hover:bg-black/50 text-white" aria-label="Fermer ce message" @click="emit('close')">✕</button>
  </div>
</template>
