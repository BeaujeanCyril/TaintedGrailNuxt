<script setup lang="ts">
// Fiche d'un lieu : création, lecture ou modification
import type { Entry, Location } from '~/types/campaign'
import type { GameDef } from '~/utils/games'

const props = defineProps<{
  open: boolean
  campaignId: number
  game: GameDef
  locationNames: Record<string, string>
  mode: 'create' | 'edit' | 'view'
  location: Location | null // null pour un nouveau lieu
}>()
const emit = defineEmits<{ close: []; changed: [] }>()

const editingLocation = ref<Location | null>(null)
const modalMode = ref<'create' | 'edit' | 'view'>('create')
const isReadOnly = computed(() => modalMode.value === 'view')

// Form data
const form = ref({
  number: 0,
  name: '',
  dream: '',
  nightmare: '',
  hasMenhir: false,
  menhirNote: '',
  entries: [] as Entry[],
  notes: ''
})

const formError = ref('')

const labels = computed(() => props.game.labels)
// Le champ Cauchemar n'existe que dans Tainted Grail ; on le garde visible s'il contient déjà du texte
const showNightmare = computed(() => !!labels.value.nightmare || !!form.value.nightmare)

// Nouveau lieu : le numéro saisi préremplit le nom depuis le référentiel
function prefillLocationName() {
  if (modalMode.value === 'create' && !form.value.name.trim() && form.value.number) {
    form.value.name = props.locationNames[form.value.number] ?? ''
  }
}

function fillFormFromLocation(location: Location) {
  editingLocation.value = location
  form.value = {
    number: location.number,
    name: location.name,
    dream: location.dream || '',
    nightmare: location.nightmare || '',
    hasMenhir: location.hasMenhir,
    menhirNote: location.menhirNote || '',
    entries: location.entries.map(e => ({
      id: e.id,
      number: e.number,
      info: e.info || '',
      status: e.status
    })),
    notes: location.notes || ''
  }
  formError.value = ''
}

// Basculer du mode "view" vers "edit" depuis l'intérieur du modal
function switchToEditMode() {
  if (editingLocation.value) modalMode.value = 'edit'
}

// Ajouter une entree au formulaire
function addEntry() {
  form.value.entries.push({
    number: 0,
    info: '',
    status: null
  })
}

// Supprimer une entree du formulaire
function removeEntry(index: number) {
  form.value.entries.splice(index, 1)
}

// Sauvegarder (creer ou modifier)
async function saveLocation() {
  formError.value = ''

  if (!form.value.number || !form.value.name.trim()) {
    formError.value = 'Le numéro et le nom sont requis'
    return
  }

  // Verifier que toutes les entrees ont un numero
  const invalidEntry = form.value.entries.find(e => !e.number)
  if (invalidEntry) {
    formError.value = 'Toutes les entrées doivent avoir un numéro'
    return
  }

  try {
    const data = {
      number: form.value.number,
      name: form.value.name.trim(),
      dream: form.value.dream.trim() || null,
      nightmare: form.value.nightmare.trim() || null,
      hasMenhir: form.value.hasMenhir,
      menhirNote: form.value.hasMenhir ? (form.value.menhirNote.trim() || null) : null,
      entries: form.value.entries.map(e => ({
        number: e.number,
        info: e.info?.trim() || null,
        status: e.status
      })),
      notes: form.value.notes.trim() || null
    }

    if (editingLocation.value) {
      await $fetch(`/api/campaigns/${props.campaignId}/locations/${editingLocation.value.id}`, {
        method: 'PUT',
        body: data
      })
    } else {
      await $fetch(`/api/campaigns/${props.campaignId}/locations`, {
        method: 'POST',
        body: data
      })
    }

    emit('close')
    emit('changed')
  } catch (e: any) {
    formError.value = e.data?.statusMessage || 'Erreur lors de la sauvegarde'
  }
}

// À l'ouverture : le formulaire est rempli depuis le lieu, ou vidé pour un nouveau lieu
watch(() => props.open, (open) => {
  if (!open) return
  modalMode.value = props.mode
  if (props.location) {
    fillFormFromLocation(props.location)
    return
  }
  editingLocation.value = null
  form.value = {
    number: 0,
    name: '',
    dream: '',
    nightmare: '',
    hasMenhir: false,
    menhirNote: '',
    entries: [],
    notes: ''
  }
  formError.value = ''
})
</script>

<template>
  <Teleport to="body">
    <div
        v-if="open"
        class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
        @click.self="emit('close')"
    >
      <div class="bg-stone-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div class="p-6 border-b border-stone-700 flex items-center justify-between gap-4">
          <h2 class="text-xl font-bold text-amber-400">
            {{ modalMode === 'view' ? 'Détails du lieu' : (modalMode === 'edit' ? 'Modifier le lieu' : 'Nouveau lieu') }}
          </h2>
          <div v-if="modalMode === 'view' && editingLocation" class="flex gap-2">
            <NuxtLink
              :to="`/campaigns/${campaignId}/locations/${editingLocation.id}`"
              class="px-3 py-2 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm transition-colors min-h-[44px] inline-flex items-center"
              title="Gérer les entrées de ce lieu"
            >📋 Entrées</NuxtLink>
            <button
              type="button"
              class="px-3 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg text-sm font-semibold transition-colors min-h-[44px]"
              @click="switchToEditMode"
            >✎ Modifier</button>
          </div>
        </div>

        <form @submit.prevent="saveLocation" class="p-6 space-y-5">
          <!-- Error -->
          <div v-if="formError" class="p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
            {{ formError }}
          </div>

          <!-- Number & Name -->
          <div class="grid grid-cols-4 gap-4">
            <div>
              <label class="block text-sm font-medium text-stone-400 mb-2">Numéro *</label>
              <input
                  v-model.number="form.number"
                  type="number"
                  min="1"
                  :disabled="isReadOnly"
                  @change="prefillLocationName"
                  class="w-full px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-70 disabled:cursor-default"
                  required
              />
            </div>
            <div class="col-span-3">
              <label class="block text-sm font-medium text-stone-400 mb-2">Nom *</label>
              <input
                  v-model="form.name"
                  type="text"
                  :disabled="isReadOnly"
                  class="w-full px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-70 disabled:cursor-default"
                  placeholder="Nom du lieu"
                  required
              />
            </div>
          </div>

          <!-- Dream / Nightmare -->
          <div class="grid gap-4" :class="showNightmare ? 'grid-cols-2' : 'grid-cols-1'">
            <div>
              <label class="block text-sm font-medium text-blue-400 mb-2">{{ labels.dream }}</label>
              <textarea
                  v-model="form.dream"
                  rows="2"
                  :disabled="isReadOnly"
                  class="w-full px-4 py-3 bg-blue-900/20 border border-blue-800 rounded-lg focus:border-blue-500 focus:outline-none resize-none disabled:opacity-70 disabled:cursor-default"
                  :placeholder="`Information : ${labels.dream}...`"
              ></textarea>
            </div>
            <div v-if="showNightmare">
              <label class="block text-sm font-medium text-purple-400 mb-2">{{ labels.nightmare || 'Cauchemar' }}</label>
              <textarea
                  v-model="form.nightmare"
                  rows="2"
                  :disabled="isReadOnly"
                  class="w-full px-4 py-3 bg-purple-900/20 border border-purple-800 rounded-lg focus:border-purple-500 focus:outline-none resize-none disabled:opacity-70 disabled:cursor-default"
                  placeholder="Information du cauchemar..."
              ></textarea>
            </div>
          </div>

          <!-- Menhir -->
          <div class="space-y-3">
            <label class="flex items-center gap-3 cursor-pointer">
              <input
                  v-model="form.hasMenhir"
                  type="checkbox"
                  :disabled="isReadOnly"
                  class="w-5 h-5 rounded text-emerald-600 bg-stone-700 border-stone-600 disabled:cursor-default"
              />
              <span>Présence : {{ labels.menhir }}</span>
            </label>
            <div v-if="form.hasMenhir">
              <input
                  v-model="form.menhirNote"
                  type="text"
                  :disabled="isReadOnly"
                  class="w-full px-4 py-3 bg-emerald-900/20 border border-emerald-800 rounded-lg focus:border-emerald-500 focus:outline-none disabled:opacity-70 disabled:cursor-default"
                  :placeholder="`Note : ${labels.menhir}...`"
              />
            </div>
          </div>

          <!-- Entries -->
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <label class="text-sm font-medium text-stone-400">Entrées</label>
              <button
                  v-if="!isReadOnly"
                  type="button"
                  @click="addEntry"
                  class="px-3 py-1 text-sm bg-stone-700 hover:bg-stone-600 rounded-lg transition-colors flex items-center gap-1 min-h-[44px]"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                </svg>
                Ajouter
              </button>
            </div>

            <div v-if="form.entries.length === 0" class="text-center py-4 text-stone-400 text-sm bg-stone-700/30 rounded-lg">
              Aucune entrée. Cliquez sur "Ajouter" pour en créer une.
            </div>

            <div v-for="(entry, index) in form.entries" :key="index" class="bg-stone-700/50 rounded-lg p-4 space-y-3">
              <div class="flex items-center gap-3">
                <div class="w-24">
                  <label class="block text-xs text-stone-400 mb-1">Numéro</label>
                  <input
                      v-model.number="entry.number"
                      type="number"
                      min="1"
                      :disabled="isReadOnly"
                      class="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none text-sm disabled:opacity-70 disabled:cursor-default min-h-[44px]"
                      placeholder="#"
                  />
                </div>
                <div class="flex-1">
                  <label class="block text-xs text-stone-400 mb-1">Statut</label>
                  <select
                      v-model="entry.status"
                      :disabled="isReadOnly"
                      class="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none text-sm disabled:opacity-70 disabled:cursor-default min-h-[44px]"
                  >
                    <option :value="null">Non défini</option>
                    <option value="explored">Exploré</option>
                    <option value="partial">Partiel</option>
                    <option value="unknown">Inconnu</option>
                  </select>
                </div>
                <button
                    v-if="!isReadOnly"
                    type="button"
                    @click="removeEntry(index)"
                    class="mt-5 p-2 text-red-400 hover:bg-red-900/30 rounded-lg transition-colors min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                    title="Supprimer"
                >
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div>
                <label class="block text-xs text-stone-400 mb-1">Information</label>
                <input
                    v-model="entry.info"
                    type="text"
                    :disabled="isReadOnly"
                    class="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none text-sm disabled:opacity-70 disabled:cursor-default min-h-[44px]"
                    placeholder="Description de l'entrée…"
                />
              </div>
            </div>
          </div>

          <!-- Notes -->
          <div>
            <label class="block text-sm font-medium text-stone-400 mb-2">Notes</label>
            <textarea
                v-model="form.notes"
                rows="3"
                :disabled="isReadOnly"
                class="w-full px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none resize-none disabled:opacity-70 disabled:cursor-default"
                placeholder="Notes sur ce lieu..."
            ></textarea>
          </div>

          <!-- Actions -->
          <div class="flex gap-3 pt-4">
            <button
                type="button"
                @click="emit('close')"
                class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold transition-colors"
            >
              {{ isReadOnly ? 'Fermer' : 'Annuler' }}
            </button>
            <button
                v-if="!isReadOnly"
                type="submit"
                class="flex-1 px-6 py-3 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold transition-colors"
            >
              {{ modalMode === 'edit' ? 'Modifier' : 'Creer' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
