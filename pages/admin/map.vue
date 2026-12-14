<script setup lang="ts">
// Administration : la carte complète d'un jeu, reconstruite à partir des côtés des cartes Lieu.
// Côtés confirmés (saisis) et côtés proposés par l'analyse des illustrations y sont posés ensemble ;
// toucher une carte ouvre le volet de vérification de ses quatre côtés.
import { GAMES, getGame } from '~/utils/games'
import { DIRECTIONS } from '~/utils/directions'
import { buildMap, sideOf, type Links, type Suggestions } from '~/utils/gameMap'

interface Info { number: number; name: string; image: string | null }
const BOOK = 999

const route = useRoute()
const router = useRouter()
const game = ref(getGame(typeof route.query.game === 'string' ? route.query.game : null).id)
const locations = ref<Record<number, Info>>({})
const links = ref<Links>({})
const suggestions = ref<Suggestions>({})
const loading = ref(true)
const maxScore = ref(12)      // écart maximal d'une proposition retenue
const useProposals = ref(true)
const cellWidth = ref(110)
const showNumbers = ref(true)
const selected = ref<number | null>(null)
const bleedPercent = ref(2)   // marge des illustrations, en %
const savedBleed = ref(2)
const defaultBleed = ref(2)
const message = ref('')
const busy = ref(false)

const numbers = computed(() => Object.keys(locations.value).map(Number).filter(n => n !== BOOK))
const threshold = computed(() => (useProposals.value ? maxScore.value : -1))
const map = computed(() => buildMap(numbers.value, links.value, suggestions.value, threshold.value))
const bleed = computed(() => bleedPercent.value / 100)
const cellHeight = computed(() => {
  const b = Math.round(1015 * bleed.value)
  return Math.round(cellWidth.value * (1488 - 2 * b) / (1015 - 2 * b))
})

// Chaque voisinage proposé, une seule fois (de la carte au plus petit numéro)
const proposals = computed(() => {
  const list: { number: number; side: string; neighbor: number }[] = []
  for (const n of numbers.value) {
    for (const d of DIRECTIONS) {
      const s = sideOf(n, d.key, links.value, suggestions.value, threshold.value)
      if (s.status === 'proposed' && n < s.number) list.push({ number: n, side: d.key, neighbor: s.number })
    }
  }
  return list
})
const confirmedCount = computed(() => numbers.value.reduce((sum, n) => sum + Object.keys(links.value[n] ?? {}).length, 0))

async function loadLinks() {
  links.value = await $fetch<Links>('/api/game-links', { query: { game: game.value } })
}

async function load() {
  loading.value = true
  selected.value = null
  message.value = ''
  try {
    const query = { game: game.value }
    const [rows, sug, settings] = await Promise.all([
      $fetch<Info[]>('/api/game-locations', { query }),
      $fetch<Suggestions>('/api/game-link-suggestions', { query }),
      $fetch<{ cardBleed: number; defaultCardBleed: number }>('/api/game-settings', { query })
    ])
    locations.value = Object.fromEntries(rows.map(r => [r.number, r]))
    suggestions.value = sug
    bleedPercent.value = savedBleed.value = Math.round(settings.cardBleed * 1000) / 10
    defaultBleed.value = Math.round(settings.defaultCardBleed * 1000) / 10
    await loadLinks()
  } catch (e) {
    console.error('Erreur chargement de la carte:', e)
  } finally {
    loading.value = false
  }
}

async function saveBleed(value: number | null) {
  message.value = ''
  try {
    await $fetch('/api/game-settings', { method: 'PUT', body: { game: game.value, cardBleed: value === null ? null : value / 100 } })
    if (value === null) bleedPercent.value = defaultBleed.value
    savedBleed.value = bleedPercent.value
    message.value = 'Coupe enregistrée : elle vaut pour le plateau de toutes les campagnes de ce jeu.'
  } catch (e: any) {
    message.value = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  }
}

// Confirme d'un coup toutes les propositions affichées ; la carte voisine reçoit le côté inverse
async function confirmAll() {
  const list = proposals.value
  if (!list.length || !confirm(`Confirmer les ${list.length} voisinages proposés ? Chacun reste modifiable ensuite.`)) return
  busy.value = true
  let failed = 0
  for (const p of list) {
    try {
      await $fetch('/api/game-links', { method: 'PUT', body: { game: game.value, number: p.number, links: { [p.side]: p.neighbor } } })
    } catch {
      failed++
    }
  }
  await loadLinks()
  busy.value = false
  message.value = `${list.length - failed} voisinage(s) confirmé(s)` + (failed ? `, ${failed} refusé(s).` : '.')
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
      <div class="px-4">
        <NuxtLink to="/admin" class="text-stone-400 hover:text-amber-400 text-sm">← Administration</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-1">Carte du jeu</h1>
        <p class="text-stone-400 text-sm">Attention : cette page montre toute la carte du jeu, y compris les lieux que vous n'avez pas encore découverts.</p>
      </div>
    </header>

    <main class="px-4 py-4">
      <div class="flex flex-wrap items-end gap-4 mb-3">
        <label class="text-sm text-stone-300">
          Jeu
          <select v-model="game" class="block min-h-[44px] px-2 bg-black/30 border border-stone-600 rounded-lg text-white">
            <option v-for="g in GAMES" :key="g.id" :value="g.id">{{ g.title }}</option>
          </select>
        </label>
        <label class="min-h-[44px] flex items-center gap-2 text-sm text-stone-300">
          <input v-model="useProposals" type="checkbox" class="w-5 h-5" />
          Poser aussi les voisines proposées
        </label>
        <label class="text-sm text-stone-300">
          Exigence : écart jusqu'à {{ maxScore }}
          <input v-model.number="maxScore" type="range" min="4" max="25" step="1" :disabled="!useProposals" class="block w-40 min-h-[44px]" />
        </label>
        <label class="text-sm text-stone-300">
          Taille des cartes
          <input v-model.number="cellWidth" type="range" min="50" max="260" step="10" class="block w-40 min-h-[44px]" />
        </label>
        <label class="min-h-[44px] flex items-center gap-2 text-sm text-stone-300">
          <input v-model="showNumbers" type="checkbox" class="w-5 h-5" />
          Numéros
        </label>
        <label class="text-sm text-stone-300">
          Coupe des illustrations : {{ bleedPercent.toFixed(1) }} %
          <input v-model.number="bleedPercent" type="range" min="0" max="6" step="0.1" class="block w-40 min-h-[44px]" />
        </label>
        <button v-if="bleedPercent !== savedBleed" type="button" class="min-h-[44px] px-3 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="saveBleed(bleedPercent)">Enregistrer la coupe</button>
        <button v-if="savedBleed !== defaultBleed" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm" @click="saveBleed(null)">Coupe par défaut ({{ defaultBleed }} %)</button>
      </div>

      <p v-if="loading" class="text-stone-400">Chargement…</p>
      <template v-else>
        <div class="flex flex-wrap items-center gap-3 mb-3 text-sm text-stone-300">
          <p>
            {{ numbers.length }} cartes · {{ confirmedCount }} côté(s) confirmé(s) · {{ proposals.length }} voisinage(s) proposé(s)
            · {{ map.islands.length }} groupe(s) · {{ map.alone.length }} carte(s) sans voisine
          </p>
          <button
              v-if="proposals.length"
              type="button"
              :disabled="busy"
              class="min-h-[44px] px-3 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 rounded-lg font-semibold"
              @click="confirmAll"
          >{{ busy ? 'Enregistrement…' : `Confirmer les ${proposals.length} propositions` }}</button>
        </div>
        <p v-if="message" class="mb-3 p-2 bg-stone-800 border border-stone-600 rounded text-stone-200 text-sm" role="status">{{ message }}</p>
        <p class="mb-3 text-sm text-stone-400">
          Une étiquette orange avec « ? » marque une carte posée d'après une proposition, pas encore confirmée.
          Touchez une carte pour vérifier ses quatre côtés.
        </p>

        <p v-if="!Object.keys(suggestions).length" class="mb-3 p-2 bg-amber-900/30 border border-amber-700 rounded text-amber-200 text-sm">
          Aucune proposition n'est importée pour ce jeu : seule la carte des côtés confirmés s'affiche.
        </p>

        <!-- Un groupe par ensemble de cartes reliées -->
        <section v-for="(island, i) in map.islands" :key="i" class="mb-6">
          <h2 class="text-sm uppercase tracking-wide text-stone-400 mb-1">Groupe {{ i + 1 }} · {{ island.tiles.length }} cartes</h2>
          <div class="overflow-auto rounded-xl border border-stone-700 bg-black/30 p-2">
            <div class="grid w-max" :style="{ gridTemplateColumns: `repeat(${island.cols}, ${cellWidth}px)`, gridAutoRows: `${cellHeight}px` }">
              <button
                  v-for="t in island.tiles"
                  :key="t.number"
                  type="button"
                  class="relative bg-stone-800"
                  :style="{ gridColumn: t.x - island.minX + 1, gridRow: t.y - island.minY + 1 }"
                  :title="`${t.number} ${locations[t.number]?.name ?? ''}`"
                  @click="selected = t.number"
              >
                <LocationTileImage v-if="locations[t.number]?.image" :image="locations[t.number].image!" :bleed="bleed" :thumb="cellWidth <= 240" />
                <span
                    v-if="showNumbers || !locations[t.number]?.image"
                    class="absolute top-0.5 left-0.5 px-1 rounded font-bold text-xs"
                    :class="t.proposed ? 'bg-amber-500 text-black' : 'bg-black/70 text-amber-300'"
                >{{ t.number }}{{ t.proposed ? ' ?' : '' }}</span>
                <span v-if="selected === t.number" class="absolute inset-0 ring-4 ring-inset ring-amber-400 pointer-events-none" />
              </button>
            </div>
          </div>
        </section>

        <section v-if="map.alone.length">
          <h2 class="text-sm uppercase tracking-wide text-stone-400 mb-1">Cartes sans voisine connue</h2>
          <div class="flex flex-wrap gap-2">
            <button
                v-for="n in map.alone"
                :key="n"
                type="button"
                class="min-h-[44px] px-3 rounded-lg border text-sm text-left"
                :class="selected === n ? 'bg-amber-600 border-amber-400' : 'bg-stone-700 border-stone-600 hover:bg-stone-600'"
                @click="selected = n"
            ><span class="font-bold text-amber-300">{{ n }}</span> {{ locations[n]?.name }}</button>
          </div>
        </section>
      </template>
    </main>

    <SideDrawer v-if="selected !== null" :title="`${selected} · ${locations[selected]?.name ?? ''}`" @close="selected = null">
      <AdminLinkChecker
          :game="game"
          :number="selected"
          :locations="locations"
          :links="links"
          :suggestions="suggestions"
          :max-score="threshold"
          :bleed="bleed"
          @changed="loadLinks"
          @open="n => selected = n"
      />
    </SideDrawer>
  </div>
</template>
