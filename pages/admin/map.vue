<script setup lang="ts">
// Administration : la carte complète d'un jeu, reconstruite à partir des côtés des cartes Lieu.
// Côtés confirmés (saisis) et côtés proposés par l'analyse des illustrations y sont posés ensemble ;
// toucher une carte ouvre le volet de vérification de ses quatre côtés. Les cartes se déplacent :
// glisser une carte sur une case libre la relie aux cartes qui touchent cette case.
import { GAMES, getGame } from '~/utils/games'
import { DIRECTIONS, type Direction } from '~/utils/directions'
import { buildMap, mergeSpots, sideOf, withoutCrossing, type Links, type Suggestions } from '~/utils/gameMap'
import { cropFor, type Overlaps } from '~/utils/cardCrop'
import { saveGameSettings } from '~/composables/useGameSettings'

interface Info { number: number; name: string; image: string | null; spot: number | null; isRule?: boolean; apart?: boolean }
const BOOK = 999

const route = useRoute()
const { ask } = useConfirm()
const router = useRouter()
const game = ref(getGame(typeof route.query.game === 'string' ? route.query.game : null).id)
const locations = ref<Record<number, Info>>({})
const rawLinks = ref<Links>({})
const rawAttach = ref<Links>({}) // cartes accrochées : voisines par le dessin, sans passage
const rawSuggestions = ref<Suggestions>({})
const overlaps = ref<Overlaps>({}) // bande commune mesurée entre cartes voisines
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
// Déplacement verrouillé par défaut : un glissement involontaire défait des liens saisis à la main
const unlocked = ref(false)
const moving = ref<number | null>(null) // carte en cours de déplacement (glissée, ou choisie puis une case touchée)

// Le Livre des Secrets et les cartes de règle ne sont pas des lieux : ils restent hors de la carte
const allNumbers = computed(() => Object.keys(locations.value).map(Number).filter(n => n !== BOOK && !locations.value[n].isRule))
// Lieux à part : aucune proposition ne les accroche à la carte principale
const apart = computed(() => new Set(allNumbers.value.filter(n => locations.value[n].apart)))
// Les cartes d'un même emplacement (une carte et celles qui la remplacent) n'en font qu'une sur la carte
const merged = computed(() => mergeSpots(
  allNumbers.value,
  Object.fromEntries(allNumbers.value.map(n => [n, locations.value[n].spot])),
  { links: rawLinks.value, attach: rawAttach.value, suggestions: withoutCrossing(rawSuggestions.value, apart.value) }))
const numbers = computed(() => merged.value.reps)
const data = computed(() => merged.value.data)
const threshold = computed(() => (useProposals.value ? maxScore.value : -1))
const map = computed(() => buildMap(numbers.value, data.value, threshold.value))
const sharedCount = computed(() => Object.values(merged.value.variants).filter(g => g.length > 1).length)
const joinNumber = ref('')

function tileLabel(n: number) {
  return (merged.value.variants[n] ?? [n]).join(' / ')
}

// Rattache une carte à l'emplacement d'une autre, ou l'en sépare (spot null)
async function setSpot(number: number, spot: number | null) {
  message.value = ''
  try {
    await $fetch(`/api/game-locations/${number}`, { method: 'PUT', body: { game: game.value, spot } })
    joinNumber.value = ''
    const rows = await $fetch<Info[]>('/api/game-locations', { query: { game: game.value } })
    locations.value = Object.fromEntries(rows.map(r => [r.number, r]))
    if (selected.value !== null && !merged.value.variants[selected.value]) selected.value = null
  } catch (e: any) {
    message.value = e.data?.statusMessage || "Impossible de changer l'emplacement"
  }
}

function join() {
  const n = parseInt(joinNumber.value.trim())
  if (selected.value === null || !Number.isInteger(n) || n < 1) {
    message.value = 'Indiquez le numéro de la carte à rattacher'
    return
  }
  setSpot(n, selected.value)
}
const bleed = computed(() => bleedPercent.value / 100)
// Rognage d'une carte d'après ses voisines sur la carte : la bande commune mesurée, sinon la marge du jeu
function tileCrop(tiles: { number: number; x: number; y: number }[], t: { number: number; x: number; y: number }) {
  const neighbors: Partial<Record<Direction, number>> = {}
  for (const d of DIRECTIONS) {
    const other = tiles.find(o => o.x === t.x + d.dx && o.y === t.y + d.dy)
    if (other) neighbors[d.key] = other.number
  }
  return cropFor(t.number, neighbors, overlaps.value, bleed.value)
}
const cellHeight = computed(() => {
  const b = Math.round(1015 * bleed.value)
  return Math.round(cellWidth.value * (1488 - 2 * b) / (1015 - 2 * b))
})

// Chaque voisinage proposé, une seule fois (de la carte au plus petit numéro)
const proposals = computed(() => {
  const list: { number: number; side: string; neighbor: number; noKey: boolean }[] = []
  for (const n of numbers.value) {
    for (const d of DIRECTIONS) {
      const s = sideOf(n, d.key, data.value, threshold.value)
      if (s.status === 'proposed' && n < s.number) list.push({ number: n, side: d.key, neighbor: s.number, noKey: s.noKey })
    }
  }
  return list
})
const confirmedCount = computed(() => numbers.value.reduce((sum, n) => sum + Object.keys(data.value.links[n] ?? {}).length, 0))
const attachedCount = computed(() => numbers.value.reduce((sum, n) => sum + Object.keys(data.value.attach[n] ?? {}).length, 0) / 2)

// Cases libres où déposer une carte : celles qui touchent au moins une carte de l'île
function freeCells(island: { tiles: { number: number; x: number; y: number }[] }) {
  const at = new Map(island.tiles.map(t => [`${t.x},${t.y}`, t.number]))
  const cells = new Map<string, { x: number; y: number }>()
  for (const t of island.tiles) {
    for (const d of DIRECTIONS) {
      const x = t.x + d.dx
      const y = t.y + d.dy
      if (!at.has(`${x},${y}`)) cells.set(`${x},${y}`, { x, y })
    }
  }
  return [...cells.values()]
}
// Chaque île est affichée avec une marge d'une case, pour pouvoir déposer sur ses bords
const islands = computed(() => map.value.islands.map(island => ({
  ...island,
  free: freeCells(island),
  minX: island.minX - 1,
  minY: island.minY - 1,
  cols: island.cols + 2
})))

function startDrag(number: number, event: DragEvent) {
  if (!unlocked.value) return event.preventDefault()
  moving.value = number
  event.dataTransfer?.setData('text/plain', String(number))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

// Pose la carte en déplacement sur une case libre : elle est reliée aux cartes qui touchent la case
async function dropOn(island: { tiles: { number: number; x: number; y: number }[] }, x: number, y: number) {
  const number = moving.value
  if (number === null) return
  moving.value = null
  const neighbors: Record<string, number> = {}
  for (const d of DIRECTIONS) {
    const t = island.tiles.find(t => t.x === x + d.dx && t.y === y + d.dy)
    if (t && t.number !== number) neighbors[d.key] = t.number
  }
  if (!Object.keys(neighbors).length) {
    message.value = 'Cette case ne touche aucune autre carte.'
    return
  }
  await move(number, neighbors)
}

async function move(number: number, neighbors: Record<string, number>) {
  message.value = ''
  // Les voisinages proposés que ce déplacement contredit sont écartés, sinon ils ramèneraient la carte
  const reject = DIRECTIONS.flatMap((d) => {
    const s = sideOf(number, d.key, data.value, threshold.value)
    if (s.status !== 'proposed' || neighbors[d.key] === s.number) return []
    // pour toutes les cartes des deux emplacements, sinon une variante referait la proposition
    const mine = merged.value.variants[number] ?? [number]
    const theirs = merged.value.variants[s.number] ?? [s.number]
    return mine.flatMap(a => theirs.map(b => ({ number: a, direction: d.key, neighbor: b })))
  })
  try {
    await $fetch('/api/game-map/move', { method: 'POST', body: { game: game.value, number, neighbors, reject } })
    if (reject.length) rawSuggestions.value = await $fetch<Suggestions>('/api/game-link-suggestions', { query: { game: game.value } })
    await loadLinks()
  } catch (e: any) {
    message.value = e.data?.statusMessage || 'Impossible de déplacer la carte'
  }
}

async function loadLinks() {
  const query = { game: game.value }
  ;[rawLinks.value, rawAttach.value] = await Promise.all([
    $fetch<Links>('/api/game-links', { query }),
    $fetch<Links>('/api/game-map/attach', { query })
  ])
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
      $fetch<{ cardBleed: number; defaultCardBleed: number; overlaps?: Overlaps }>('/api/game-settings', { query })
    ])
    locations.value = Object.fromEntries(rows.map(r => [r.number, r]))
    rawSuggestions.value = sug
    bleedPercent.value = savedBleed.value = Math.round(settings.cardBleed * 1000) / 10
    overlaps.value = settings.overlaps ?? {}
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
    await saveGameSettings(game.value, { cardBleed: value === null ? null : value / 100 })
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
  const keys = list.filter(p => !p.noKey).length
  const text = `${keys} deviendront des clés de direction, ${list.length - keys} de simples accroches (pas de passage noté). Chacun reste modifiable ensuite.`
  if (!list.length || !await ask({ title: `Confirmer les ${list.length} voisinages proposés ?`, text, confirm: 'Tout confirmer' })) return
  busy.value = true
  let failed = 0
  for (const p of list) {
    try {
      if (p.noKey) {
        await $fetch('/api/game-map/attach', { method: 'PUT', body: { game: game.value, number: p.number, direction: p.side, neighbor: p.neighbor } })
      } else {
        await $fetch('/api/game-links', { method: 'PUT', body: { game: game.value, number: p.number, links: { [p.side]: p.neighbor } } })
      }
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
        <label class="min-h-[44px] px-2 flex items-center gap-2 text-sm rounded-lg" :class="unlocked ? 'bg-amber-700 text-white' : 'text-stone-300'">
          <input v-model="unlocked" type="checkbox" class="w-5 h-5" @change="moving = null" />
          Autoriser le déplacement des cartes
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
            {{ allNumbers.length }} cartes · {{ sharedCount }} emplacement(s) partagé(s) · {{ confirmedCount }} côté(s) saisi(s) · {{ attachedCount }} accroche(s) sans passage · {{ proposals.length }} voisinage(s) proposé(s)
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
          Touchez une carte pour vérifier ses quatre côtés. Pour la déplacer, cochez d'abord « Autoriser le déplacement des cartes », puis glissez-la sur une case libre en pointillés
          (ou « Déplacer » dans son volet, puis touchez la case) : ses voisines sont recalculées d'après sa nouvelle place.
          Deux cartes peuvent se toucher sans qu'on passe de l'une à l'autre : elles sont alors « accrochées », et le côté reste noté sans passage.
        </p>
        <p v-if="moving !== null" class="mb-3 p-2 bg-amber-900/40 border border-amber-600 rounded text-amber-200 text-sm flex flex-wrap items-center gap-2">
          Touchez une case libre pour y poser la carte {{ moving }}.
          <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="moving = null">Annuler</button>
        </p>

        <p v-if="!Object.keys(rawSuggestions).length" class="mb-3 p-2 bg-amber-900/30 border border-amber-700 rounded text-amber-200 text-sm">
          Aucune proposition n'est importée pour ce jeu : seule la carte des côtés confirmés s'affiche.
        </p>

        <!-- Un groupe par ensemble de cartes reliées -->
        <section v-for="(island, i) in islands" :key="i" class="mb-6">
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
                  :draggable="unlocked"
                  @dragstart="startDrag(t.number, $event)"
                  @dragend="moving = null"
                  @click="selected = t.number"
              >
                <LocationTileImage v-if="locations[t.number]?.image" :image="locations[t.number].image!" :bleed="bleed" :crop="tileCrop(island.tiles, t)" :thumb="cellWidth <= 240" />
                <span
                    v-if="showNumbers || !locations[t.number]?.image"
                    class="absolute top-0.5 left-0.5 px-1 rounded font-bold text-xs"
                    :class="t.proposed ? 'bg-amber-500 text-black' : 'bg-black/70 text-amber-300'"
                >{{ tileLabel(t.number) }}{{ t.proposed ? ' ?' : '' }}</span>
                <span v-if="selected === t.number || moving === t.number" class="absolute inset-0 ring-4 ring-inset ring-amber-400 pointer-events-none" />
              </button>
              <!-- Cases libres au contact d'une carte : on y dépose une carte -->
              <button
                  v-for="c in (unlocked ? island.free : [])"
                  :key="`f${c.x},${c.y}`"
                  type="button"
                  class="border-2 border-dashed"
                  :class="moving !== null ? 'border-amber-500 bg-amber-900/20' : 'border-stone-700/60'"
                  :style="{ gridColumn: c.x - island.minX + 1, gridRow: c.y - island.minY + 1 }"
                  :aria-label="`Case libre : y poser la carte en déplacement`"
                  @click="dropOn(island, c.x, c.y)"
                  @dragover.prevent
                  @drop.prevent="dropOn(island, c.x, c.y)"
              />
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
                :class="selected === n || moving === n ? 'bg-amber-600 border-amber-400' : 'bg-stone-700 border-stone-600 hover:bg-stone-600'"
                :draggable="unlocked"
                @dragstart="startDrag(n, $event)"
                @dragend="moving = null"
                @click="selected = n"
            ><span class="font-bold text-amber-300">{{ tileLabel(n) }}</span> {{ locations[n]?.name }}</button>
          </div>
        </section>
      </template>
    </main>

    <SideDrawer v-if="selected !== null" :above-bar="false" :title="`${selected} · ${locations[selected]?.name ?? ''}`" @close="selected = null">
      <div class="flex flex-wrap gap-2">
        <template v-if="unlocked">
          <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="moving = selected; selected = null">Déplacer</button>
          <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="move(selected, {})">Détacher de ses voisines</button>
        </template>
        <p v-else class="text-sm text-stone-400">Déplacement verrouillé : cochez « Autoriser le déplacement des cartes » pour déplacer ou détacher.</p>
      </div>

      <!-- Cartes qui partagent cet emplacement : une carte et celles qui la remplacent en cours de partie -->
      <section class="p-3 bg-black/20 rounded-lg">
        <h3 class="font-semibold text-white mb-2">Cartes de cet emplacement</h3>
        <ul class="space-y-1">
          <li v-for="n in merged.variants[selected] ?? [selected]" :key="n" class="flex items-center gap-2">
            <img v-if="locations[n]?.image" :src="`/content/${locations[n].image}.thumb.jpg`" alt="" class="w-10 rounded" />
            <span class="flex-1 text-sm"><span class="font-bold text-amber-300">{{ n }}</span> {{ locations[n]?.name }}</span>
            <button
                v-if="(merged.variants[selected] ?? []).length > 1"
                type="button"
                class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm"
                @click="setSpot(n, null)"
            >Séparer</button>
          </li>
        </ul>
        <form class="mt-2 flex items-center gap-2" @submit.prevent="join">
          <label for="join-number" class="text-sm text-stone-300">Ajouter la carte n°</label>
          <input id="join-number" v-model="joinNumber" type="text" inputmode="numeric" class="w-20 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300" />
          <button type="submit" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm">Ajouter</button>
        </form>
      </section>
      <AdminLinkChecker
          :game="game"
          :number="selected"
          :locations="locations"
          :data="data"
          :max-score="threshold"
          :bleed="bleed"
          @changed="loadLinks"
          @open="n => selected = n"
      />
    </SideDrawer>
  </div>
</template>
