<script setup lang="ts">
// Lieux retirés : chaque lieu retiré est remplacé par un autre
import type { Campaign, Replacement } from '~/types/campaign'
import { resolveLocation } from '~/utils/games'

const props = defineProps<{ open: boolean; campaignId: number; campaign: Campaign | null; locationNames: Record<string, string> }>()
const emit = defineEmits<{ close: []; changed: [] }>()
const { ask } = useConfirm()

const replacementForm = ref({ fromNumber: null as number | null, toNumber: null as number | null })
const replacementError = ref('')
const replacements = computed<Replacement[]>(() => props.campaign?.replacements ?? [])

function effectiveLocation(number: number) {
  return resolveLocation(number, replacements.value)
}

// Nom d'un lieu : celui saisi dans la campagne, sinon celui du référentiel
function locationName(number: number) {
  return props.campaign?.locations.find(l => l.number === number)?.name || props.locationNames[number]
}

async function saveReplacement() {
  replacementError.value = ''
  const { fromNumber, toNumber } = replacementForm.value
  if (!fromNumber || !toNumber) {
    replacementError.value = 'Indiquez le lieu retiré et son remplaçant'
    return
  }
  try {
    await $fetch(`/api/campaigns/${props.campaignId}/replacements`, {
      method: 'POST',
      body: { fromNumber, toNumber }
    })
    replacementForm.value = { fromNumber: null, toNumber: null }
    emit('changed')
  } catch (e: any) {
    replacementError.value = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  }
}

async function deleteReplacement(replacement: Replacement) {
  if (!await ask({ title: 'Remettre ce lieu en jeu ?', text: "Le lieu retiré redevient le lieu utilisé, à la place de son remplaçant.", confirm: 'Remettre en jeu' })) return
  try {
    await $fetch(`/api/campaigns/${props.campaignId}/replacements/${replacement.id}`, { method: 'DELETE' })
    emit('changed')
  } catch (e) {
    console.error('Erreur suppression lieu retiré:', e)
  }
}

// À l'ouverture : le formulaire repart de zéro
watch(() => props.open, (open) => {
  if (!open) return
  replacementForm.value = { fromNumber: null, toNumber: null }
  replacementError.value = ''
})
</script>

<template>
  <Teleport to="body">
    <div
        v-if="open"
        class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
        @click.self="emit('close')"
    >
      <div class="bg-stone-800 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div class="p-6 border-b border-stone-700 flex items-center justify-between">
          <h2 class="text-xl font-bold text-red-400">Lieux retirés</h2>
          <button
              class="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-white hover:bg-stone-700 rounded-lg"
              title="Fermer"
              @click="emit('close')"
          >✕</button>
        </div>

        <div class="p-6 space-y-5">
          <p class="text-sm text-stone-400">
            Quand un lieu est retiré, chaque fois qu'il est demandé on prend son remplaçant à la place.
          </p>

          <form class="space-y-3" @submit.prevent="saveReplacement">
            <div v-if="replacementError" class="p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
              {{ replacementError }}
            </div>
            <div class="flex items-end gap-2">
              <div class="flex-1">
                <label class="block text-xs text-stone-400 mb-1">Lieu retiré</label>
                <input
                    v-model.number="replacementForm.fromNumber"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    class="w-full min-h-[44px] px-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-red-500 focus:outline-none"
                />
              </div>
              <span class="pb-3 text-stone-400">→</span>
              <div class="flex-1">
                <label class="block text-xs text-stone-400 mb-1">Remplacé par</label>
                <input
                    v-model.number="replacementForm.toNumber"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    class="w-full min-h-[44px] px-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>
            <button
                type="submit"
                class="w-full min-h-[44px] px-4 py-2 bg-red-700 hover:bg-red-600 rounded-lg font-semibold transition-colors"
            >Retirer ce lieu</button>
            <p class="text-xs text-stone-400">Retirer un lieu déjà retiré change son remplaçant.</p>
          </form>

          <div v-if="replacements.length === 0" class="text-center py-4 text-stone-400 text-sm">
            Aucun lieu retiré
          </div>
          <ul v-else class="divide-y divide-stone-700">
            <li v-for="r in replacements" :key="r.id" class="flex items-center justify-between gap-3 py-2">
              <span>
                <span class="line-through text-stone-400">{{ r.fromNumber }}</span>
                <span class="text-stone-400"> → </span>
                <span class="font-bold text-amber-400">{{ r.toNumber }}</span>
                <span v-if="effectiveLocation(r.fromNumber) !== r.toNumber" class="text-stone-400">
                  → {{ effectiveLocation(r.fromNumber) }}
                </span>
                <span v-if="locationName(effectiveLocation(r.fromNumber))" class="text-stone-400 text-sm">
                  ({{ locationName(effectiveLocation(r.fromNumber)) }})
                </span>
              </span>
              <button
                  class="w-11 h-11 shrink-0 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
                  title="Remettre ce lieu en jeu"
                  @click="deleteReplacement(r)"
              >✕</button>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </Teleport>
</template>
