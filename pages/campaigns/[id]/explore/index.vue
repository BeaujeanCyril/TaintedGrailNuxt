<script setup lang="ts">
// Espace Exploration : on part d'un lieu (celui d'un personnage, un lieu connu, ou un numéro)
import { getGame, resolveLocation } from '~/utils/games'

interface Character { id: number; characterType: string; locationNumber: number | null }
interface Campaign {
  id: number
  name: string
  game: string
  characters: Character[]
  locations: { id: number; number: number; name: string }[]
  replacements: { fromNumber: number; toNumber: number }[]
}
interface GameLocation { number: number; name: string; image: string | null }

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))
const campaign = ref<Campaign | null>(null)
const gameLocations = ref<Record<number, GameLocation>>({})
const loading = ref(true)
const openNumber = ref('')
const openError = ref('')

const game = computed(() => getGame(campaign.value?.game))
const BOOK_OF_SECRETS = 999

// Un lieu retiré est toujours remplacé par son successeur
function effective(number: number) {
  return resolveLocation(number, campaign.value?.replacements ?? [])
}

function card(number: number) {
  const g = gameLocations.value[number]
  return {
    number,
    name: g?.name ?? campaign.value?.locations.find(l => l.number === number)?.name ?? `Lieu ${number}`,
    image: g?.image ?? null
  }
}

// Lieux où se trouvent les personnages, avec qui s'y trouve
const partyLocations = computed(() => {
  const byNumber = new Map<number, string[]>()
  for (const c of campaign.value?.characters ?? []) {
    if (!c.locationNumber) continue
    const n = effective(c.locationNumber)
    byNumber.set(n, [...(byNumber.get(n) ?? []), c.characterType])
  }
  return [...byNumber.entries()].map(([number, who]) => ({ ...card(number), who }))
})

const knownLocations = computed(() =>
  (campaign.value?.locations ?? [])
    .map(l => card(effective(l.number)))
    .filter((l, i, all) => all.findIndex(x => x.number === l.number) === i)
    .sort((a, b) => a.number - b.number))

async function open() {
  openError.value = ''
  const number = parseInt(openNumber.value.trim())
  if (!Number.isInteger(number) || number < 1) {
    openError.value = 'Indiquez un numéro de lieu'
    return
  }
  await navigateTo(`/campaigns/${campaignId.value}/explore/${effective(number)}`)
}

onMounted(async () => {
  try {
    campaign.value = await $fetch<Campaign>(`/api/campaigns/${campaignId.value}`)
    const rows = await $fetch<GameLocation[]>('/api/game-locations', { query: { game: campaign.value.game } })
    gameLocations.value = Object.fromEntries(rows.map(r => [r.number, r]))
  } catch (e: any) {
    if (e.statusCode === 404) await navigateTo('/')
    console.error('Erreur chargement exploration:', e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <header class="bg-stone-800/50 border-b border-stone-700 py-6">
      <div class="container mx-auto px-4">
        <NuxtLink to="/" class="text-stone-400 hover:text-amber-400 text-sm">← Campagnes</NuxtLink>
        <h1 class="text-3xl font-bold text-amber-400 mt-2">{{ campaign?.name || 'Chargement…' }}</h1>
        <p class="text-stone-400 mt-1">{{ game.title }}</p>
        <CampaignTabs :campaign-id="campaignId" active="explore" />
      </div>
    </header>

    <main class="container mx-auto px-4 py-8">
      <p v-if="loading" class="text-stone-400">Chargement…</p>
      <template v-else-if="campaign">
        <form class="mb-8 flex flex-wrap items-center gap-2" @submit.prevent="open">
          <label for="open-number" class="text-stone-300">Ouvrir le lieu</label>
          <input
              id="open-number"
              v-model="openNumber"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
              class="w-24 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
          />
          <button type="submit" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Explorer</button>
          <NuxtLink
              v-if="gameLocations[BOOK_OF_SECRETS]"
              :to="`/campaigns/${campaignId}/explore/${BOOK_OF_SECRETS}`"
              class="min-h-[44px] px-4 flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg"
          >{{ gameLocations[BOOK_OF_SECRETS].name }}</NuxtLink>
          <p v-if="openError" class="w-full text-red-300 text-sm">{{ openError }}</p>
        </form>

        <template v-for="section in [
          { title: 'Où sont les personnages', items: partyLocations, empty: 'Aucun personnage n\'a de lieu : indiquez-le dans la fiche de sauvegarde.' },
          { title: 'Lieux connus', items: knownLocations, empty: 'Aucun lieu enregistré dans cette campagne.' }
        ]" :key="section.title">
          <h2 class="text-xl font-bold text-amber-400 mb-3">{{ section.title }}</h2>
          <p v-if="!section.items.length" class="text-stone-500 mb-8">{{ section.empty }}</p>
          <div v-else class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-8">
            <NuxtLink
                v-for="l in section.items"
                :key="l.number"
                :to="`/campaigns/${campaignId}/explore/${l.number}`"
                class="relative block rounded-xl overflow-hidden border border-stone-700 hover:border-amber-500 bg-stone-800 aspect-[2/3]"
            >
              <img v-if="l.image" :src="`/content/${l.image}.thumb.jpg`" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover" />
              <div class="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 to-transparent">
                <p class="text-amber-400 font-bold text-sm">{{ l.number }}</p>
                <p class="text-white text-sm font-semibold leading-tight">{{ l.name }}</p>
                <p v-if="'who' in l" class="text-stone-300 text-xs mt-1">{{ (l as any).who.join(', ') }}</p>
              </div>
            </NuxtLink>
          </div>
        </template>
      </template>
    </main>
  </div>
</template>
