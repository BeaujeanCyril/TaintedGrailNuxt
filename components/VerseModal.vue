<script setup lang="ts">
// Fenêtre de lecture d'une entrée : un renvoi (« allez à l'entrée 734 du Livre des Secrets ») s'ouvre ici,
// par-dessus ce qu'on regardait, au lieu de changer d'onglet. La lecture se poursuit dans la fenêtre,
// avec ← et → pour remonter le fil ; rien n'est gardé une fois la fenêtre fermée.
import type { VerseTarget } from '~/utils/journal'

// location : le lieu d'où l'on vient (« de ce lieu » s'y rapporte). syncLocation : lieu annoncé à l'écran du groupe.
// endLabel : libellé d'une issue « Fin de l'exploration » ; la page qui ouvre la fenêtre décide de la suite (end).
// restartLabel : s'il est donné, la même issue propose aussi de revenir à l'entrée du lieu (restart).
defineProps<{ game: string; location: number; start: VerseTarget; syncLocation?: number | null; endLabel?: string; restartLabel?: string }>()
const emit = defineEmits<{ close: []; end: []; restart: [] }>()

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))

useEscape(() => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div
        class="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-2 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="verse-modal-title"
        @click.self="emit('close')"
    >
      <div class="w-full max-w-3xl max-h-full overflow-y-auto p-4 md:p-6 bg-stone-800 border-2 border-amber-600 rounded-xl shadow-xl text-white">
        <JournalReader
            modal
            :campaign-id="campaignId"
            :game="game"
            :location="location"
            :start="start"
            :sync-location="syncLocation"
            :end-label="endLabel"
            :restart-label="restartLabel"
            @close="emit('close')"
            @end="emit('end')"
            @restart="emit('restart')"
        />
      </div>
    </div>
  </Teleport>
</template>
