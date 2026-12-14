<script setup lang="ts">
// Vérification des côtés d'une carte Lieu : la carte au centre, ses voisines autour, bord à bord,
// pour juger à l'œil si les dessins se prolongent. Pour chaque côté : la voisine confirmée ou
// proposée, les candidates de l'analyse d'image, et de quoi corriger.
import { DIRECTIONS, NO_NEIGHBOR, type Direction } from '~/utils/directions'
import { sideOf, type Links, type Suggestions } from '~/utils/gameMap'

interface Info { number: number; name: string; image: string | null }

const props = defineProps<{
  game: string
  number: number
  locations: Record<number, Info>
  links: Links
  suggestions: Suggestions
  maxScore: number
  bleed: number
}>()
const emit = defineEmits<{ changed: []; open: [number: number] }>()

const CELLS: (Direction | 'card' | null)[] = [null, 'N', null, 'W', 'card', 'E', null, 'S', null]
const manual = ref<Record<Direction, string>>({ N: '', E: '', S: '', W: '' })
const saving = ref(false)
const error = ref('')

const sides = computed(() => Object.fromEntries(DIRECTIONS.map(d =>
  [d.key, sideOf(props.number, d.key, props.links, props.suggestions, props.maxScore)])) as Record<Direction, ReturnType<typeof sideOf>>)
const proposedCount = computed(() => DIRECTIONS.filter(d => sides.value[d.key].status === 'proposed').length)

function label(d: Direction) {
  return DIRECTIONS.find(x => x.key === d)!.label
}
function shownNumber(d: Direction) {
  const s = sides.value[d]
  return s.status === 'confirmed' || s.status === 'proposed' ? s.number : null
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

function saveManual(d: Direction) {
  const raw = manual.value[d].trim()
  if (!/^[0-9]+$/.test(raw) || parseInt(raw) < 1) {
    error.value = `Numéro invalide (${label(d).toLowerCase()})`
    return
  }
  manual.value[d] = ''
  save({ [d]: parseInt(raw) })
}

function confirmProposed() {
  const links: Partial<Record<Direction, number>> = {}
  for (const d of DIRECTIONS) {
    const s = sides.value[d.key]
    if (s.status === 'proposed') links[d.key] = s.number
  }
  save(links)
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
            <span class="absolute top-0.5 left-0.5 px-1 rounded font-bold text-xs" :class="sides[key].status === 'proposed' ? 'bg-amber-500 text-black' : 'bg-black/70 text-amber-300'">
              {{ shownNumber(key) }}{{ sides[key].status === 'proposed' ? ' ?' : '' }}
            </span>
          </button>
          <span v-else-if="key" class="absolute inset-0 flex items-center justify-center text-xs text-stone-500">
            {{ sides[key].status === 'none' ? 'aucune' : '?' }}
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
        <span v-if="sides[d.key].status === 'confirmed'" class="text-emerald-400">{{ (sides[d.key] as any).number }} {{ locations[(sides[d.key] as any).number]?.name }} (confirmé)</span>
        <span v-else-if="sides[d.key].status === 'none'" class="text-emerald-400">aucune carte (confirmé)</span>
        <span v-else-if="sides[d.key].status === 'proposed'" class="text-amber-300">{{ (sides[d.key] as any).number }} {{ locations[(sides[d.key] as any).number]?.name }} (proposé)</span>
        <span v-else class="text-stone-400">inconnu</span>
      </h3>

      <!-- Candidates de l'analyse d'image -->
      <div class="mt-2 flex flex-wrap gap-2">
        <button
            v-for="c in suggestions[number]?.[d.key] ?? []"
            :key="c.number"
            type="button"
            :disabled="saving"
            class="min-h-[44px] px-2 rounded-lg border border-stone-600 bg-stone-800 hover:bg-stone-700 text-left text-xs disabled:opacity-50"
            :title="`Mettre ${c.number} de ce côté`"
            @click="save({ [d.key]: c.number })"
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
            @keyup.enter="saveManual(d.key)"
        />
        <button type="button" :disabled="saving" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50" @click="saveManual(d.key)">Mettre</button>
        <button type="button" :disabled="saving" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50" @click="save({ [d.key]: NO_NEIGHBOR })">Aucune</button>
        <button
            v-if="links[number]?.[d.key] !== undefined"
            type="button"
            :disabled="saving"
            class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50"
            @click="save({ [d.key]: null })"
        >Effacer</button>
      </div>
    </section>
  </div>
</template>
