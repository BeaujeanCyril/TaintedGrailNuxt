<script setup lang="ts">
// Administration : toutes les cartes Lieu d'un jeu. Tout s'y corrige au fil des parties :
// le nom, les symboles, les textes (fiche de la carte) et le numéro imprimé sur chaque côté.
// Ces données valent pour toutes les campagnes du jeu.
import { GAMES, getGame } from '~/utils/games'
import { DIRECTIONS, NO_NEIGHBOR, type Direction } from '~/utils/directions'

import { locationSymbolsFor, type LocationSymbol } from '~/utils/locationSymbols'

interface GameLocation { number: number; name: string; image: string | null; symbols: LocationSymbol[]; isRule?: boolean; apart?: boolean }
type Links = Record<number, Partial<Record<Direction, number>>>
type Row = Record<Direction, string>

// Ordre de saisie demandé : gauche, droite, haut, bas
const COLUMNS: Direction[] = ['W', 'E', 'N', 'S']
const NONE = '—'

const route = useRoute()
const router = useRouter()
const game = ref(getGame(typeof route.query.game === 'string' ? route.query.game : null).id)
const locations = ref<GameLocation[]>([])
const links = ref<Links>({})
const rows = ref<Record<number, Row>>({})
const loading = ref(true)
const filter = ref('')
const onlyIncomplete = ref(false)
const saving = ref<number | null>(null)
const saved = ref<number | null>(null)
const errors = ref<Record<number, string>>({})
const editing = ref<number | null>(null) // carte dont la fiche est ouverte
const symbolLabels = computed(() => locationSymbolsFor(getGame(game.value)))
const adding = ref({ number: '', name: '' })
const addError = ref('')

function onSaved(saved: { number: number; name: string; symbols: LocationSymbol[]; isRule?: boolean; apart?: boolean }) {
  const row = locations.value.find(l => l.number === saved.number)
  if (row) { row.name = saved.name; row.symbols = saved.symbols; row.isRule = saved.isRule; row.apart = saved.apart }
  editing.value = null
  flash(saved.number)
}

function flash(number: number) {
  saved.value = number
  setTimeout(() => { if (saved.value === number) saved.value = null }, 2000)
}

// Ajoute une carte absente du contenu importé, puis ouvre sa fiche
async function addLocation() {
  addError.value = ''
  const number = parseInt(adding.value.number.trim())
  if (!Number.isInteger(number) || number < 1 || !adding.value.name.trim()) {
    addError.value = 'Indiquez un numéro et un nom'
    return
  }
  try {
    await $fetch('/api/game-locations', { method: 'POST', body: { game: game.value, number, name: adding.value.name } })
    adding.value = { number: '', name: '' }
    filter.value = ''
    await load()
    editing.value = number
  } catch (e: any) {
    addError.value = e.data?.statusMessage || "Impossible d'ajouter la carte"
  }
}

function label(key: Direction) {
  return DIRECTIONS.find(d => d.key === key)!.label
}

// Ce qui est en base, sous la forme affichée : un numéro, « — » (aucune carte) ou vide (inconnu)
function stored(number: number): Row {
  const known = links.value[number] ?? {}
  return Object.fromEntries(COLUMNS.map(k => {
    const v = known[k]
    return [k, v === undefined ? '' : v === NO_NEIGHBOR ? NONE : String(v)]
  })) as Row
}

function isDirty(number: number) {
  const now = rows.value[number]
  const before = stored(number)
  return COLUMNS.some(k => normalize(now[k]) !== before[k])
}

// « 0 », « - », « x » ou « aucune » veulent dire : pas de carte de ce côté
function normalize(raw: string) {
  const v = raw.trim().toLowerCase()
  return ['0', '-', '—', 'x', 'aucune', 'aucun'].includes(v) ? NONE : v
}

function isComplete(number: number) {
  const known = links.value[number] ?? {}
  return COLUMNS.every(k => known[k] !== undefined)
}

const shown = computed(() => {
  const q = filter.value.trim().toLowerCase()
  return locations.value.filter(l =>
    (!q || String(l.number).includes(q) || l.name.toLowerCase().includes(q))
    && (!onlyIncomplete.value || !isComplete(l.number)))
})
const completeCount = computed(() => locations.value.filter(l => isComplete(l.number)).length)

async function loadLinks() {
  links.value = await $fetch<Links>('/api/game-links', { query: { game: game.value } })
}

async function load() {
  loading.value = true
  errors.value = {}
  editing.value = null
  try {
    locations.value = await $fetch<GameLocation[]>('/api/game-locations', { query: { game: game.value } })
    await loadLinks()
    rows.value = Object.fromEntries(locations.value.map(l => [l.number, stored(l.number)]))
  } catch (e) {
    console.error('Erreur chargement des cartes:', e)
  } finally {
    loading.value = false
  }
}

async function save(number: number) {
  const body: Record<string, number | null> = {}
  for (const k of COLUMNS) {
    const v = normalize(rows.value[number][k])
    if (v === '') body[k] = null
    else if (v === NONE) body[k] = NO_NEIGHBOR
    else if (/^[0-9]+$/.test(v) && parseInt(v) > 0) body[k] = parseInt(v)
    else {
      errors.value[number] = `« ${rows.value[number][k]} » n'est pas un numéro (${label(k).toLowerCase()})`
      return
    }
  }
  saving.value = number
  delete errors.value[number]
  try {
    await $fetch('/api/game-links', { method: 'PUT', body: { game: game.value, number, links: body } })
    await loadLinks()
    // La carte voisine a reçu le côté inverse : on rafraîchit les lignes qui n'ont pas de saisie en cours
    for (const l of locations.value) {
      if (l.number === number || !isDirty(l.number)) rows.value[l.number] = stored(l.number)
    }
    flash(number)
  } catch (e: any) {
    errors.value[number] = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  } finally {
    saving.value = null
  }
}

watch(game, (id) => {
  router.replace({ query: { game: id } })
  load()
})
onMounted(load)
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <header class="bg-stone-800/50 border-b border-stone-700 py-4">
      <div class="container mx-auto px-4">
        <NuxtLink to="/admin" class="text-stone-400 hover:text-amber-400 text-sm">← Administration</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-1">Cartes Lieu</h1>
        <p class="text-stone-400 text-sm">Attention : cette page montre toutes les cartes du jeu, y compris celles que vous n'avez pas encore découvertes.</p>
      </div>
    </header>

    <main class="container mx-auto px-4 py-6">
      <div class="flex flex-wrap items-end gap-3 mb-4">
        <label class="text-sm text-stone-300">
          Jeu
          <select v-model="game" class="block min-h-[44px] px-2 bg-black/30 border border-stone-600 rounded-lg text-white">
            <option v-for="g in GAMES" :key="g.id" :value="g.id">{{ g.title }}</option>
          </select>
        </label>
        <label class="text-sm text-stone-300">
          Chercher
          <input v-model="filter" type="search" placeholder="Numéro ou nom" class="block min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded-lg text-white" />
        </label>
        <label class="min-h-[44px] flex items-center gap-2 text-sm text-stone-300">
          <input v-model="onlyIncomplete" type="checkbox" class="w-5 h-5" />
          Seulement les cartes à compléter
        </label>
        <p class="text-sm text-stone-400 ml-auto">{{ completeCount }} carte(s) complète(s) sur {{ locations.length }}</p>
      </div>
      <p class="text-sm text-stone-400 mb-4">
        Pour chaque côté : le numéro imprimé sur la carte, ou <span class="text-amber-300 font-semibold">0</span> s'il n'y a pas de carte de ce côté.
        Laissez vide tant que vous ne savez pas. La carte voisine reçoit automatiquement le côté inverse.
        « Modifier » ouvre la fiche de la carte : nom, symboles et textes.
      </p>

      <form class="flex flex-wrap items-end gap-3 mb-4 p-3 bg-stone-800/40 border border-stone-700 rounded-xl" @submit.prevent="addLocation">
        <p class="w-full text-sm text-stone-300 font-semibold">Ajouter une carte qui manque</p>
        <label class="text-sm text-stone-300">
          Numéro
          <input v-model="adding.number" type="text" inputmode="numeric" class="block w-24 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300" />
        </label>
        <label class="text-sm text-stone-300">
          Nom
          <input v-model="adding.name" type="text" class="block min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded-lg text-white" />
        </label>
        <button type="submit" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold">Ajouter</button>
        <p v-if="addError" class="w-full text-red-300" role="alert">{{ addError }}</p>
      </form>

      <p v-if="loading" class="text-stone-400">Chargement…</p>
      <p v-else-if="!locations.length" class="text-stone-400">Aucune carte importée pour ce jeu.</p>
      <div v-else class="overflow-x-auto bg-stone-800/40 border border-stone-700 rounded-xl">
        <table class="w-full text-sm">
          <thead class="text-stone-400 text-left">
            <tr>
              <th class="py-2 px-3 w-16">N°</th>
              <th class="py-2 px-3">Nom</th>
              <th class="py-2 px-3">Symboles</th>
              <th v-for="k in COLUMNS" :key="k" class="py-2 px-2 w-24 text-center">{{ label(k) }}</th>
              <th class="py-2 px-3 w-56"></th>
            </tr>
          </thead>
          <tbody>
            <template v-for="l in shown" :key="l.number">
              <tr class="border-t border-stone-700/50">
                <td class="py-1 px-3 font-bold text-amber-400">{{ l.number }}</td>
                <td class="py-1 px-3 text-white">
                  {{ l.name }}
                  <span v-if="isComplete(l.number)" class="ml-1 text-emerald-400" title="Les quatre côtés sont renseignés">✓</span>
                </td>
                <td class="py-1 px-3">
                  <span class="flex flex-wrap gap-1">
                    <span v-if="l.isRule" class="px-2 py-0.5 rounded bg-stone-700 border border-stone-500 text-stone-200 text-xs whitespace-nowrap">Règle, pas un lieu</span>
                    <span v-if="l.apart" class="px-2 py-0.5 rounded bg-stone-700 border border-stone-500 text-stone-200 text-xs whitespace-nowrap">À part de la carte</span>
                    <span
                        v-for="s in symbolLabels.filter(x => l.symbols?.includes(x.key))"
                        :key="s.key"
                        class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/40 border border-stone-600 text-amber-300 text-xs whitespace-nowrap"
                    >
                      <LocationSymbolIcon :symbol="s.key" />{{ s.label }}
                    </span>
                  </span>
                </td>
                <td v-for="k in COLUMNS" :key="k" class="py-1 px-2">
                  <input
                      v-model="rows[l.number][k]"
                      type="text"
                      inputmode="numeric"
                      :aria-label="`${label(k)} du lieu ${l.number}`"
                      class="w-full min-h-[44px] px-1 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
                      @keyup.enter="save(l.number)"
                  />
                </td>
                <td class="py-1 px-3 whitespace-nowrap">
                  <button
                      type="button"
                      class="min-h-[44px] px-3 mr-2 bg-stone-700 hover:bg-stone-600 rounded-lg"
                      :aria-expanded="editing === l.number"
                      @click="editing = editing === l.number ? null : l.number"
                  >{{ editing === l.number ? 'Fermer' : 'Modifier' }}</button>
                  <button
                      v-if="isDirty(l.number)"
                      type="button"
                      :disabled="saving === l.number"
                      class="min-h-[44px] px-3 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg font-semibold"
                      @click="save(l.number)"
                  >Enregistrer</button>
                  <span v-else-if="saved === l.number" class="text-emerald-400">Enregistré</span>
                </td>
              </tr>
              <tr v-if="errors[l.number]">
                <td colspan="8" class="px-3 pb-2 text-red-300">{{ errors[l.number] }}</td>
              </tr>
              <tr v-if="editing === l.number">
                <td colspan="8" class="p-0">
                  <AdminLocationEditor :game="game" :number="l.number" @saved="onSaved" @close="editing = null" />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </main>
  </div>
</template>
