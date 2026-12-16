<script setup lang="ts">
// Statuts de la campagne : recherche, lettres de l'alphabet et cases à cocher
import type { StatusItem } from '~/types/campaign'
import { useCampaignSync } from '~/composables/useCampaignSync'

// inline : posé dans une page (pas de voile ni de bouton Fermer), au lieu d'une fenêtre
const props = defineProps<{ open: boolean; campaignId: number; inline?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const statuses = ref<StatusItem[]>([])
const statusLoading = ref(false)
const statusSearchQuery = ref('')

// Normalisation : supprime accents + lowercase
const normalizeString = (str: string) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Statuts filtres par recherche intelligente
const filteredStatuses = computed(() => {
  if (!statusSearchQuery.value.trim()) {
    return statuses.value
  }
  const query = statusSearchQuery.value.trim().toLowerCase()
  const normalizedQuery = normalizeString(query)

  return statuses.value.filter((status: StatusItem) => {
    const normalizedName = normalizeString(status.name)
    return normalizedName.includes(normalizedQuery) || status.name.toLowerCase().includes(query)
  })
})

// Alphabet pour navigation rapide dans la liste des statuts
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

function firstLetterNormalized(name: string): string {
  return normalizeString(name).charAt(0).toUpperCase()
}

const availableStatusLetters = computed<Set<string>>(() => {
  const set = new Set<string>()
  for (const s of statuses.value) set.add(firstLetterNormalized(s.name))
  return set
})

function scrollToStatusLetter(letter: string) {
  if (!availableStatusLetters.value.has(letter)) return
  // Si une recherche est active, on l'efface pour que la liste compl\u00e8te soit visible
  if (statusSearchQuery.value) statusSearchQuery.value = ''
  nextTick(() => {
    const target = statuses.value.find((s: StatusItem) => firstLetterNormalized(s.name) === letter)
    if (!target) return
    const el = document.querySelector(`[data-status-id="${target.id}"]`)
    if (el && typeof (el as HTMLElement).scrollIntoView === 'function') {
      (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  })
}

// Date où chaque case a été cochée, quand l'historique la connaît (rien pour les cases cochées avant)
const boxDates = ref<Record<number, Record<number, string>>>({})
async function loadDates() {
  try {
    boxDates.value = await $fetch<Record<number, Record<number, string>>>(`/api/campaigns/${props.campaignId}/history/dates`)
  } catch (e) {
    console.error('Erreur chargement dates des statuts:', e)
  }
}
const when = (iso: string) => new Date(iso).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const boxDate = (status: StatusItem, n: number) => (isBoxChecked(status, n) ? boxDates.value[status.id]?.[n] ?? null : null)
// Les cases cochées dont la date est connue, pour la ligne écrite sous le statut
function datedBoxes(status: StatusItem) {
  const out: { n: number; date: string }[] = []
  for (let n = 1; n <= status.checkboxCount; n++) {
    const d = boxDate(status, n)
    if (d) out.push({ n, date: when(d) })
  }
  return out
}
// L'historique s'écrit juste après la réponse du serveur : on relit les dates quand il prévient
const sync = useCampaignSync(props.campaignId)
onMounted(() => {
  sync.on('history.updated', loadDates)
  sync.on('reconnected', loadDates)
  sync.connect()
})
onBeforeUnmount(() => sync.disconnect())

async function loadStatuses() {
  statusLoading.value = true
  try {
    statuses.value = await $fetch<StatusItem[]>(`/api/campaigns/${props.campaignId}/statuses`)
  } catch (e) {
    console.error('Erreur chargement statuts:', e)
  } finally {
    statusLoading.value = false
  }
}

function isBoxChecked(status: StatusItem, boxNumber: number): boolean {
  if (!status.checkedBoxes) return false
  const checked = status.checkedBoxes.split(',').map(Number)
  return checked.includes(boxNumber)
}

function checkedCount(status: StatusItem): number {
  return status.checkedBoxes ? status.checkedBoxes.split(',').filter(n => Number(n) > 0).length : 0
}

// La consigne d'un statut devient active quand ses cases précises sont toutes cochées,
// ou quand assez de cases quelconques le sont
function isNoteActive(status: StatusItem): boolean {
  if (!status.note) return false
  if (status.noteBoxes) {
    return status.noteBoxes.split(',').map(Number).every(n => isBoxChecked(status, n))
  }
  return status.noteAt !== null && checkedCount(status) >= status.noteAt
}

async function toggleStatusBox(status: StatusItem, boxNumber: number) {
  const checked = status.checkedBoxes ? status.checkedBoxes.split(',').map(Number).filter(n => n > 0) : []

  let newChecked: number[]
  if (checked.includes(boxNumber)) {
    newChecked = checked.filter(n => n !== boxNumber)
  } else {
    newChecked = [...checked, boxNumber].sort((a, b) => a - b)
  }

  try {
    await $fetch(`/api/campaigns/${props.campaignId}/statuses/${status.id}`, {
      method: 'PUT',
      body: { checkedBoxes: newChecked.join(',') }
    })
    // Mettre a jour localement
    status.checkedBoxes = newChecked.join(',')
  } catch (e) {
    console.error('Erreur mise a jour statut:', e)
  }
}

// À l'ouverture : la recherche est vidée et la liste rechargée
watch(() => props.open, (open) => {
  if (!open) return
  statusSearchQuery.value = ''
  loadStatuses()
  loadDates()
}, { immediate: true })
</script>

<template>
  <Teleport to="body" :disabled="inline">
    <div
        v-if="open"
        :class="inline ? '' : 'fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4'"
        @click.self="emit('close')"
    >
      <div class="bg-stone-800 rounded-2xl w-full flex flex-col" :class="inline ? '' : 'max-w-2xl max-h-[90vh]'">
        <!-- Header fixe -->
        <div class="bg-stone-800 rounded-t-2xl border-b border-stone-700 z-10" :class="inline ? '' : 'sticky top-0'">
          <div class="p-6 flex items-center justify-between">
            <h2 class="text-xl font-bold text-purple-400 flex items-center gap-2">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              Statuts de la campagne
            </h2>
            <button
                v-if="!inline"
                @click="emit('close')"
                class="p-2 text-stone-400 hover:text-white hover:bg-stone-700 rounded-lg transition-colors min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Barre alphabet (navigation rapide) -->
          <div class="px-6 pb-2">
            <div class="flex flex-wrap gap-1">
              <button
                v-for="letter in ALPHABET"
                :key="letter"
                type="button"
                :disabled="!availableStatusLetters.has(letter)"
                class="w-11 h-11 rounded text-xs font-semibold transition-colors inline-flex items-center justify-center"
                :class="availableStatusLetters.has(letter)
                  ? 'bg-stone-700 hover:bg-purple-600 text-white cursor-pointer'
                  : 'bg-stone-800 text-stone-400 cursor-not-allowed'"
                @click="scrollToStatusLetter(letter)"
              >{{ letter }}</button>
            </div>
          </div>

          <!-- Champ de recherche -->
          <div class="px-6 pb-4">
            <div class="relative">
              <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                  v-model="statusSearchQuery"
                  type="text"
                  placeholder="Rechercher un statut..."
                  class="w-full pl-12 pr-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-purple-500 focus:outline-none"
              />
              <button
                  v-if="statusSearchQuery"
                  @click="statusSearchQuery = ''"
                  class="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-white min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Contenu scrollable -->
        <div class="flex-1 overflow-y-auto p-6">
          <!-- Loading -->
          <div v-if="statusLoading" class="flex justify-center py-8">
            <svg class="animate-spin h-8 w-8 text-purple-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          </div>

          <!-- Empty state -->
          <div v-else-if="statuses.length === 0" class="text-center py-8 text-stone-400">
            Aucun statut disponible
          </div>

          <!-- No results -->
          <div v-else-if="filteredStatuses.length === 0" class="text-center py-8 text-stone-400">
            Aucun statut trouvé pour "{{ statusSearchQuery }}"
          </div>

          <!-- Status table -->
          <table v-else class="w-full">
            <thead>
              <tr class="border-b border-stone-700">
                <th class="text-left py-3 px-4 text-stone-400 font-medium">Nom du statut</th>
                <th class="text-left py-3 px-4 text-stone-400 font-medium">Progression</th>
              </tr>
            </thead>
            <tbody>
              <tr
                  v-for="status in filteredStatuses"
                  :key="status.id"
                  :data-status-id="status.id"
                  class="border-b border-stone-700/50 hover:bg-stone-700/30 scroll-mt-4"
              >
                <td class="py-4 px-4">
                  <span class="font-medium text-white">{{ status.name }}</span>
                  <p
                      v-if="status.note"
                      class="mt-1 text-xs rounded px-2 py-1"
                      :class="isNoteActive(status) ? 'bg-amber-500/20 text-amber-200 font-semibold' : 'text-stone-400'"
                  >
                    <span v-if="isNoteActive(status)">⚠ </span>{{ status.note }}
                  </p>
                  <!-- Date d'obtention : écrite, pour la tablette où il n'y a pas de survol -->
                  <p v-if="datedBoxes(status).length" class="mt-1 text-xs text-stone-300">
                    <template v-for="(d, i) in datedBoxes(status)" :key="d.n"><template v-if="i"> · </template>{{ status.checkboxCount === 1 ? 'Obtenu' : `Case ${d.n}` }} le {{ d.date }}</template>
                  </p>
                </td>
                <td class="py-4 px-4">
                  <div class="flex items-center gap-2 flex-wrap">
                    <button
                        v-for="n in status.checkboxCount"
                        :key="n"
                        @click="toggleStatusBox(status, n)"
                        :title="boxDate(status, n) ? `Case ${n} cochée le ${when(boxDate(status, n)!)}` : undefined"
                        class="w-11 h-11 rounded border-2 flex items-center justify-center transition-all"
                        :class="isBoxChecked(status, n)
                          ? 'bg-purple-600 border-purple-500 text-white'
                          : 'bg-stone-700 border-stone-600 text-stone-400 hover:border-purple-500'"
                    >
                      <span v-if="isBoxChecked(status, n)">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                      <span v-else class="text-xs">{{ n }}</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <!-- Compteur de resultats -->
          <div v-if="!statusLoading && statuses.length > 0" class="mt-4 text-sm text-stone-400 text-center">
            {{ filteredStatuses.length }} / {{ statuses.length }} statut(s)
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
