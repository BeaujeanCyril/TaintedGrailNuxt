<script setup lang="ts">
// Petite fenêtre ouverte en touchant un gardien ou un précurseur sur le plateau : le nommer (gardien),
// le déplacer vers un autre lieu, le déclarer vaincu ou le retirer.
const props = defineProps<{ kind: 'guardian' | 'precursor'; name: string | null; number: number | null }>()
const emit = defineEmits<{ rename: [name: string]; move: []; remove: []; close: [] }>()
const draft = ref(props.name ?? '')
const isGuardian = computed(() => props.kind === 'guardian')
useEscape(() => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="board-marker-title" @click.self="emit('close')">
      <div class="w-full max-w-xs p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl">
        <p v-if="number" class="text-sm uppercase tracking-wide text-stone-300">Lieu {{ number }}</p>
        <h2 id="board-marker-title" class="text-lg font-bold text-amber-400 mb-3">{{ isGuardian ? (name || 'Gardien') : 'Précurseur' }}</h2>
        <form v-if="isGuardian" class="mb-3 flex gap-2" @submit.prevent="emit('rename', draft)">
          <label class="sr-only" for="marker-name">Nom du gardien</label>
          <input id="marker-name" v-model="draft" type="text" maxlength="80" placeholder="Nom du gardien" class="flex-1 min-w-0 min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded-lg text-white focus:outline-none focus:border-amber-500" />
          <button type="submit" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-white">Nommer</button>
        </form>
        <div class="flex flex-col gap-2">
          <button type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-white" @click="emit('move')">Déplacer vers un autre lieu</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="emit('remove')">{{ isGuardian ? 'Gardien vaincu : le retirer' : 'Retirer du plateau' }}</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="emit('close')">Fermer</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
