<script setup lang="ts">
// Vérification des côtés d'une carte Lieu : la carte au centre, ses voisines autour, bord à bord,
// pour juger à l'œil si les dessins se prolongent. Pour chaque côté : la voisine (clé de direction,
// accroche sans passage, ou proposition), les candidates de l'analyse d'image, et de quoi corriger.
import { DIRECTIONS, NO_NEIGHBOR, type Direction } from '~/utils/directions'
import { sideOf, type MapData } from '~/utils/gameMap'

interface Info { number: number; name: string; image: string | null }

const props = defineProps<{
  game: string
  number: number
  locations: Record<number, Info>
  data: MapData
  maxScore: number
  bleed: number
}>()
const emit = defineEmits<{ changed: []; open: [number: number] }>()

const CELLS: (Direction | 'card' | null)[] = [null, 'N', null, 'W', 'card', 'E', null, 'S', null]
const manual = ref<Record<Direction, string>>({ N: '', E: '', S: '', W: '' })
const saving = ref(false)
const error = ref('')

const sides = computed(() => Object.fromEntries(DIRECTIONS.map(d =>
  [d.key, sideOf(props.number, d.key, props.data, props.maxScore)])) as Record<Direction, ReturnType<typeof sideOf>>)
const proposedCount = computed(() => DIRECTIONS.filter(d => sides.value[d.key].status === 'proposed').length)

function label(d: Direction) {
  return DIRECTIONS.find(x => x.key === d)!.label
}
function shownNumber(d: Direction) {
  const s = sides.value[d]
  return s.status === 'confirmed' || s.status === 'proposed' || s.status === 'attached' ? s.number : null
}
// Écart entre deux bords : plus il est petit, plus les dessins se prolongent
function confidence(score: number) {
  return score < 10 ? 'quasi sûr' : score < 15 ? 'probable' : 'douteux'
}

async function save(links: Partial<Record<Direction, number | null>>) {
  saving.value = true
  error.value = ''
  try {
    await $fetch('/api/game-links', { method: 'PUT', body: { game: props.game, number: props.number, links } })
    emit('changed')
  } catch (e: any) {
    error.value = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  } finally {
    saving.value = false
  }
}

// Accroche (ou décroche, avec null) une carte par le dessin, sans clé de direction
async function attach(d: Direction, neighbor: number | null, quiet = false) {
  saving.value = true
  error.value = ''
  try {
    await $fetch('/api/game-map/attach', { method: 'PUT', body: { game: props.game, number: props.number, direction: d, neighbor } })
    if (!quiet) emit('changed')
  } catch (e: any) {
    error.value = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  } finally {
    saving.value = false
  }
}

function manualNumber(d: Direction) {
  const raw = manual.value[d].trim()
  if (!/^[0-9]+$/.test(raw) || parseInt(raw) < 1) {
    error.value = `Indiquez un numéro (${label(d).toLowerCase()})`
    return null
  }
  manual.value[d] = ''
  return parseInt(raw)
}

// « Passage » : clé de direction. « Accrocher » : les cartes se touchent, sans passage.
async function saveManual(d: Direction, withKey: boolean) {
  const n = manualNumber(d)
  if (n === null) return
  if (withKey) {
    await attach(d, null, true)
    await save({ [d]: n })
  } else {
    await attach(d, n)
  }
}

// Efface tout ce qui est fixé de ce côté : la clé et l'accroche
async function clearSide(d: Direction) {
  await attach(d, null, true)
  await save({ [d]: null })
}

// Une proposition devient une clé, sauf si un des deux côtés est noté sans passage : alors une accroche
async function confirmProposed() {
  const links: Partial<Record<Direction, number>> = {}
  for (const d of DIRECTIONS) {
    const s = sides.value[d.key]
    if (s.status !== 'proposed') continue
    if (s.noKey) await attach(d.key, s.number, true)
    else links[d.key] = s.number
  }
  if (Object.keys(links).length) await save(links)
  else emit('changed')
}

watch(() => props.number, () => { manual.value = { N: '', E: '', S: '', W: '' }; error.value = '' })
</script>

<template>
  <div class="space-y-4">
    <!-- La carte et ses voisines, bord à bord -->
    <div class="grid grid-cols-3 w-full max-w-xs mx-auto">
      <template v-for="(key, i) in CELLS" :key="i">
        <div class="relative bg-black/40" :style="{ aspectRatio: '1015 / 1488' }">
          <template v-if="key === 'card'">
            <LocationTileImage v-if="locations[number]?.image" :image="locations[number].image!" :bleed="bleed" thumb />
            <span class="absolute top-0.5 left-0.5 px-1 rounded bg-black/70 text-amber-300 font-bold text-xs">{{ number }}</span>
          </template>
          <button
              v-else-if="key && shownNumber(key)"
              type="button"
              class="absolute inset-0"
              :title="`Ouvrir la carte ${shownNumber(key)}`"
              @click="emit('open', shownNumber(key)!)"
          >
            <LocationTileImage v-if="locations[shownNumber(key)!]?.image" :image="locations[shownNumber(key)!].image!" :bleed="bleed" thumb />
            <span class="absolute top-0.5 left-0.5 px-1 rounded font-bold text-xs" :class="sides[key].status === 'proposed' ? 'bg-amber-500 text-black' : sides[key].status === 'attached' ? 'bg-sky-700 text-white' : 'bg-black/70 text-amber-300'">
              {{ shownNumber(key) }}{{ sides[key].status === 'proposed' ? ' ?' : '' }}
            </span>
          </button>
          <span v-else-if="key" class="absolute inset-0 flex items-center justify-center text-xs text-stone-500">
            {{ sides[key].status === 'none' ? 'pas de passage' : '?' }}
          </span>
        </div>
      </template>
    </div>

    <p v-if="error" class="p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm" role="alert">{{ error }}</p>
    <button
        v-if="proposedCount"
        type="button"
        :disabled="saving"
        class="w-full min-h-[44px] px-4 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 rounded-lg font-semibold"
        @click="confirmProposed"
    >Confirmer les {{ proposedCount }} côté(s) proposé(s)</button>

    <section v-for="d in DIRECTIONS" :key="d.key" class="p-3 bg-black/20 rounded-lg">
      <h3 class="font-semibold text-white">
        {{ d.label }} :
        <span v-if="sides[d.key].status === 'confirmed'" class="text-emerald-400">{{ (sides[d.key] as any).number }} {{ locations[(sides[d.key] as any).number]?.name }} (passage)</span>
        <span v-else-if="sides[d.key].status === 'attached'" class="text-sky-300">{{ (sides[d.key] as any).number }} {{ locations[(sides[d.key] as any).number]?.name }} (accrochée, sans passage)</span>
        <span v-else-if="sides[d.key].status === 'none'" class="text-emerald-400">pas de passage, rien d'accroché</span>
        <span v-else-if="sides[d.key].status === 'proposed'" class="text-amber-300">{{ (sides[d.key] as any).number }} {{ locations[(sides[d.key] as any).number]?.name }} (proposé{{ (sides[d.key] as any).noKey ? ', en accroche' : '' }})</span>
        <span v-else class="text-stone-400">inconnu</span>
      </h3>

      <!-- Candidates de l'analyse d'image -->
      <div class="mt-2 flex flex-wrap gap-2">
        <button
            v-for="c in data.suggestions[number]?.[d.key] ?? []"
            :key="c.number"
            type="button"
            :disabled="saving"
            class="min-h-[44px] px-2 rounded-lg border border-stone-600 bg-stone-800 hover:bg-stone-700 text-left text-xs disabled:opacity-50"
            :title="`Reprendre ${c.number} dans le champ ci-dessous`"
            @click="manual[d.key] = String(c.number)"
        >
          <span class="font-bold text-amber-300 text-sm">{{ c.number }}</span>
          <span class="block text-stone-400">{{ confidence(c.score) }} · {{ c.score }}</span>
        </button>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-2">
        <label class="sr-only" :for="`check-${d.key}`">Numéro de la carte, {{ d.label.toLowerCase() }}</label>
        <input
            :id="`check-${d.key}`"
            v-model="manual[d.key]"
            type="text" inputmode="numeric" placeholder="N°"
            class="w-20 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300"
        />
        <button type="button" :disabled="saving" class="min-h-[44px] px-3 bg-emerald-800 hover:bg-emerald-700 rounded-lg text-sm disabled:opacity-50" title="Clé de direction : on passe de l'une à l'autre" @click="saveManual(d.key, true)">Passage</button>
        <button type="button" :disabled="saving" class="min-h-[44px] px-3 bg-sky-800 hover:bg-sky-700 rounded-lg text-sm disabled:opacity-50" title="Les cartes se touchent, sans passage entre elles" @click="saveManual(d.key, false)">Accrocher</button>
        <button type="button" :disabled="saving" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50" title="Aucune clé de direction de ce côté" @click="save({ [d.key]: NO_NEIGHBOR })">Pas de passage</button>
        <button
            v-if="data.links[number]?.[d.key] !== undefined || data.attach[number]?.[d.key] !== undefined"
            type="button"
            :disabled="saving"
            class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50"
            @click="clearSide(d.key)"
        >Effacer</button>
      </div>
    </section>
  </div>
</template>
