<script setup lang="ts">
// Notes du groupe sur un lieu : les entrées relevées et des notes libres.
// Le contenu de la carte (nom, rêve, menhir…) vient du référentiel du jeu, tenu dans l'administration :
// ici on ne saisit que le numéro. Le nom n'est demandé que si le référentiel ne connaît pas le lieu.
import type { Entry, Location } from '~/types/campaign'
import type { GameDef } from '~/utils/games'

const props = defineProps<{
  open: boolean
  campaignId: number
  game: GameDef
  locationNames: Record<string, string>
  mode: 'create' | 'edit' | 'view'
  location: Location | null // null pour une nouvelle note
  presetNumber?: number | null // nouvelle note sur un lieu déjà choisi (ex. touché sur la Carte)
}>()
const emit = defineEmits<{ close: []; changed: [] }>()

const editingLocation = ref<Location | null>(null)
const modalMode = ref<'create' | 'edit' | 'view'>('create')
const isReadOnly = computed(() => modalMode.value === 'view')

const form = ref({ number: 0, name: '', entries: [] as Entry[], notes: '' })
const formError = ref('')

// Nom tenu par le référentiel du jeu, s'il connaît ce numéro
const knownName = computed(() => (form.value.number ? props.locationNames[form.value.number] : '') || '')
const title = computed(() => knownName.value || form.value.name)

// Ce qui avait été saisi à la main avant le référentiel : montré tel quel, jamais effacé
const legacy = computed(() => {
  const l = editingLocation.value
  if (!l) return []
  const labels = props.game.labels
  return [
    { label: labels.dream, text: l.dream },
    { label: labels.nightmare || 'Cauchemar', text: l.nightmare },
    { label: labels.menhir, text: l.hasMenhir ? (l.menhirNote || 'présent') : null }
  ].filter(x => x.text)
})

function addEntry() {
  form.value.entries.push({ number: 0, info: '', status: null })
}
function removeEntry(index: number) {
  form.value.entries.splice(index, 1)
}

async function saveLocation() {
  formError.value = ''
  const name = (knownName.value || form.value.name).trim()
  if (!form.value.number) {
    formError.value = 'Indiquez le numéro du lieu'
    return
  }
  if (!name) {
    formError.value = 'Ce numéro est inconnu du référentiel : donnez un nom au lieu'
    return
  }
  if (form.value.entries.find(e => !e.number)) {
    formError.value = 'Chaque entrée doit avoir un numéro'
    return
  }

  try {
    const old = editingLocation.value
    const data = {
      number: form.value.number,
      name,
      // Anciennes saisies conservées à l'identique
      dream: old?.dream ?? null,
      nightmare: old?.nightmare ?? null,
      hasMenhir: old?.hasMenhir ?? false,
      menhirNote: old?.menhirNote ?? null,
      entries: form.value.entries.map(e => ({ number: e.number, info: e.info?.trim() || null, status: e.status })),
      notes: form.value.notes.trim() || null
    }
    if (old) {
      await $fetch(`/api/campaigns/${props.campaignId}/locations/${old.id}`, { method: 'PUT', body: data })
    } else {
      await $fetch(`/api/campaigns/${props.campaignId}/locations`, { method: 'POST', body: data })
    }
    emit('close')
    emit('changed')
  } catch (e: any) {
    formError.value = e.data?.statusMessage || "Les notes n'ont pas été enregistrées"
  }
}

// À l'ouverture : le formulaire est rempli depuis le lieu, ou vidé pour une nouvelle note
watch(() => props.open, (open) => {
  if (!open) return
  modalMode.value = props.mode
  formError.value = ''
  const l = props.location
  editingLocation.value = l
  form.value = l
    ? {
        number: l.number,
        name: l.name,
        entries: l.entries.map(e => ({ id: e.id, number: e.number, info: e.info || '', status: e.status })),
        notes: l.notes || ''
      }
    : { number: props.presetNumber || 0, name: '', entries: [], notes: '' }
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" @click.self="emit('close')">
      <div class="bg-stone-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div class="p-5 border-b border-stone-700 flex items-center justify-between gap-4">
          <h2 class="text-xl font-bold text-amber-400">
            <template v-if="modalMode === 'create'">Notes sur un lieu</template>
            <template v-else>Lieu {{ form.number }}<template v-if="title"> · {{ title }}</template></template>
          </h2>
          <button v-if="modalMode === 'view'" type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg text-sm font-semibold" @click="modalMode = 'edit'">Modifier</button>
        </div>

        <form class="p-5 space-y-5" @submit.prevent="saveLocation">
          <p v-if="formError" class="p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-200 text-sm" role="alert">{{ formError }}</p>

          <!-- Le numéro suffit : le reste de la carte est déjà connu -->
          <div v-if="modalMode === 'create'" class="flex flex-wrap items-end gap-3">
            <div>
              <label for="loc-number" class="block text-sm font-medium text-stone-300 mb-1">Numéro du lieu</label>
              <input
                  id="loc-number" v-model.number="form.number"
                  type="text" inputmode="numeric" pattern="[0-9]*" required
                  class="w-24 min-h-[44px] px-3 text-center bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none"
              />
            </div>
            <p v-if="knownName" class="min-h-[44px] flex items-center text-lg font-semibold text-white">{{ knownName }}</p>
            <div v-else-if="form.number" class="flex-1 min-w-[12rem]">
              <label for="loc-name" class="block text-sm font-medium text-stone-300 mb-1">Nom (lieu inconnu du référentiel)</label>
              <input id="loc-name" v-model="form.name" type="text" class="w-full min-h-[44px] px-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none" />
            </div>
          </div>

          <!-- Entrées relevées -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-semibold text-stone-200">Entrées</h3>
              <button v-if="!isReadOnly" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm font-semibold" @click="addEntry">+ Ajouter une entrée</button>
            </div>
            <p v-if="!form.entries.length" class="text-sm text-stone-300">Aucune entrée notée.</p>
            <div v-for="(entry, index) in form.entries" :key="index" class="flex flex-wrap items-center gap-2 p-2 bg-stone-700/50 rounded-lg">
              <input
                  v-model.number="entry.number"
                  type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°" :disabled="isReadOnly"
                  class="w-20 min-h-[44px] px-2 text-center bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-80"
                  :aria-label="`Numéro de l'entrée ${index + 1}`"
              />
              <select
                  v-model="entry.status" :disabled="isReadOnly"
                  class="min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-80"
                  :aria-label="`Statut de l'entrée ${index + 1}`"
              >
                <option :value="null">Statut non défini</option>
                <option value="explored">Explorée</option>
                <option value="partial">En partie</option>
                <option value="unknown">Inconnue</option>
              </select>
              <input
                  v-model="entry.info"
                  type="text" placeholder="Ce qu'il faut retenir…" :disabled="isReadOnly"
                  class="flex-1 min-w-[10rem] min-h-[44px] px-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-80"
                  :aria-label="`Note de l'entrée ${index + 1}`"
              />
              <button v-if="!isReadOnly" type="button" class="w-11 h-11 flex items-center justify-center text-stone-300 hover:text-red-400 hover:bg-stone-700 rounded-lg" title="Retirer cette entrée" @click="removeEntry(index)">✕</button>
            </div>
          </div>

          <!-- Notes libres sur le lieu -->
          <div>
            <label for="loc-notes" class="block font-semibold text-stone-200 mb-1">Notes sur le lieu</label>
            <textarea
                id="loc-notes" v-model="form.notes" rows="4" :disabled="isReadOnly"
                class="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-80"
                placeholder="Ce que le groupe veut garder en tête…"
            ></textarea>
          </div>

          <!-- Saisies d'avant le référentiel -->
          <div v-if="legacy.length" class="p-3 border border-stone-600 rounded-lg text-sm">
            <h3 class="font-semibold text-stone-200 mb-1">Anciennes saisies (conservées)</h3>
            <p v-for="x in legacy" :key="x.label" class="text-stone-300 whitespace-pre-wrap"><strong class="text-white">{{ x.label }} :</strong> {{ x.text }}</p>
          </div>

          <div class="flex gap-3 pt-2">
            <button type="button" class="flex-1 min-h-[48px] px-6 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="emit('close')">{{ isReadOnly ? 'Fermer' : 'Annuler' }}</button>
            <button v-if="!isReadOnly" type="submit" class="flex-1 min-h-[48px] px-6 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Enregistrer</button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
