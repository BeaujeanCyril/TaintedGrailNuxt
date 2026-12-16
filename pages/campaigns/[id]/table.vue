<script setup lang="ts">
// Carte (ancien « Écran du groupe ») : ce que la table regarde pendant que le lecteur lit.
// En mode tablette c'est l'onglet « Carte », le carnet de la carte : tous les lieux posés depuis
// le début, sans tenir compte du Wyrd, et modifiables (l'onglet Exploration, lui, montre la partie en cours).
// On y voit le plateau et l'illustration du lieu en cours, jamais les textes du journal.
import { getGame, resolveLocation } from '~/utils/games'
import { BOOK_OF_SECRETS } from '~/utils/journal'
import { useBoardData } from '~/composables/useBoardData'
import { useFullscreen } from '~/composables/useFullscreen'
import { useTabletMode } from '~/composables/useTabletMode'

type View = 'board' | 'scene' | 'both'
const VIEWS: { key: View; label: string }[] = [
  { key: 'board', label: 'Plateau' },
  { key: 'scene', label: 'Lieu en cours' },
  { key: 'both', label: 'Les deux' }
]

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))
const { campaign, gameLocations, links, loading, reload, cardBleed, overlaps } = useBoardData(campaignId)
const game = computed(() => getGame(campaign.value?.game))

const view = ref<View>('both')
const { tablet } = useTabletMode()
const { fullscreen, toggleFullscreen } = useFullscreen()
// Sans en-tête : en plein écran, ou en mode tablette (la barre du bas le remplace)
const bare = computed(() => fullscreen.value || tablet.value)
const card = ref<{ image: string; lang: string | null } | null>(null) // carte du verset en cours

// Lieu où se trouve le groupe : celui qui réunit le plus de personnages
const partyLocation = computed(() => {
  const c = campaign.value
  if (!c) return null
  const counts = new Map<number, number>()
  for (const ch of c.characters) {
    if (!ch.locationNumber) continue
    const n = resolveLocation(ch.locationNumber, c.replacements)
    counts.set(n, (counts.get(n) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
})

// Lieu en cours : celui que le lecteur a ouvert dans le journal ; à défaut, ou quand il lit le
// Livre des Secrets (qui n'est pas un lieu), celui où se trouve le groupe.
const scene = computed(() => {
  const reading = campaign.value?.readingLocation
  const number = reading && reading !== BOOK_OF_SECRETS ? reading : partyLocation.value
  if (!number) return null
  const known = gameLocations.value[number]
  return { number, name: known?.name ?? `Lieu ${number}`, image: known?.image ?? null }
})

// Le plateau est à l'écran : ses boutons et ceux de la vue partagent alors une seule ligne
const boardShown = computed(() => !loading.value && !!campaign.value?.boardTiles.length && view.value !== 'scene')

function setView(v: View) {
  view.value = v
  try { localStorage.setItem('tg-table-view', v) } catch {}
}

// La carte de rencontre du verset en cours, s'il en a une (le texte du verset n'est pas gardé)
watch(() => campaign.value?.readingVerse, async (verseId) => {
  card.value = null
  if (!verseId) return
  try {
    const verse = await $fetch<{ image: string | null; imageLang: string | null }>('/api/game-verses', { query: { id: verseId } })
    if (verse.image && campaign.value?.readingVerse === verseId) card.value = { image: verse.image, lang: verse.imageLang }
  } catch {
    // verset inconnu : pas de carte
  }
}, { immediate: true })

onMounted(() => {
  try {
    const saved = localStorage.getItem('tg-table-view')
    if (saved && VIEWS.some(v => v.key === saved)) view.value = saved as View
  } catch {}
})
</script>

<template>
  <!-- Mode tablette : l'écran fait exactement la hauteur de la tablette, le plateau prend ce qui reste -->
  <div class="bg-stone-900 text-white flex flex-col" :class="tablet ? 'h-dvh overflow-hidden' : 'min-h-screen'">
    <!-- Jeton et dé lancés depuis un autre écran : le résultat s'affiche ici aussi -->
    <TableRolls :campaign-id="campaignId" display />
    <header v-if="!bare" class="bg-stone-800/50 border-b border-stone-700 py-4">
      <div class="container mx-auto px-4">
        <NuxtLink to="/" class="text-stone-400 hover:text-amber-400 text-sm">← Campagnes</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-1">{{ campaign?.name || 'Chargement…' }}</h1>
        <p class="text-stone-400">{{ game.title }}</p>
        <CampaignTabs :campaign-id="campaignId" active="table" />
      </div>
    </header>

    <!-- Sans plateau à l'écran, les boutons de vue ont leur propre ligne ; sinon ils sont dans sa barre -->
    <!-- En mode tablette, ils sont dans le volet Options -->
    <TabletOptionsDrawer v-if="tablet && !boardShown">
      <TableViewSwitch :views="VIEWS" :view="view" :fullscreen="fullscreen" hide-fullscreen @view="k => setView(k as View)" @fullscreen="toggleFullscreen" />
    </TabletOptionsDrawer>
    <div v-else-if="!boardShown" class="px-4 py-2 flex flex-wrap items-center gap-2">
      <TableViewSwitch :views="VIEWS" :view="view" :fullscreen="fullscreen" @view="k => setView(k as View)" @fullscreen="toggleFullscreen" />
    </div>

    <p v-if="loading" class="px-4 text-stone-400">Chargement…</p>
    <main
        v-else-if="campaign"
        class="flex-1 grid"
        :class="[
          tablet ? 'min-h-0 px-2 pb-2 gap-2 grid-rows-[minmax(0,1fr)]' : 'px-4 pb-4 gap-4',
          view === 'both' ? (tablet ? 'grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]') : ''
        ]"
    >
      <section v-if="view !== 'scene'" class="min-w-0 pt-2" :class="tablet ? 'min-h-0' : ''">
        <p v-if="!campaign.boardTiles.length" class="text-stone-400">Le plateau est vide : posez les cartes depuis l'onglet Exploration.</p>
        <BoardGrid
            v-else
            :campaign="campaign"
            :game-locations="gameLocations"
            :links="links"
            :card-bleed="cardBleed"
            :overlaps="overlaps"
            :editable="tablet"
            :fill="tablet"
            @changed="reload"
            :height-class="fullscreen ? 'h-[calc(100dvh-4.75rem)]' : 'h-[calc(100dvh-15.5rem)] min-h-[420px]'"
        >
          <template #toolbar>
            <TableViewSwitch :views="VIEWS" :view="view" :fullscreen="fullscreen" :hide-fullscreen="tablet" @view="k => setView(k as View)" @fullscreen="toggleFullscreen" />
          </template>
        </BoardGrid>
      </section>

      <section v-if="view !== 'board'" class="min-w-0 flex flex-col items-center" :class="tablet ? 'min-h-0 overflow-y-auto pt-11' : ''">
        <template v-if="scene">
          <p class="text-stone-400 text-sm uppercase tracking-wide">Lieu {{ scene.number }}</p>
          <h2 class="text-3xl font-bold text-amber-400 text-center mb-3">{{ scene.name }}</h2>
          <div class="flex flex-wrap justify-center gap-4 w-full">
            <img
                v-if="scene.image"
                :src="`/content/${scene.image}.jpg`"
                :alt="`Illustration : ${scene.name}`"
                class="rounded-xl object-contain max-w-full"
                :class="view === 'scene' ? 'max-h-[calc(100dvh-14rem)]' : 'max-h-[60dvh]'"
            />
            <img
                v-if="card"
                :src="`/content/${card.image}.jpg`"
                alt="Carte de rencontre en cours"
                class="rounded-xl object-contain max-w-full"
                :class="view === 'scene' ? 'max-h-[calc(100dvh-14rem)]' : 'max-h-[60dvh]'"
            />
          </div>
        </template>
        <template v-else>
          <p class="text-stone-400 mt-8 text-center">Aucun lieu en cours. L'illustration apparaîtra quand un personnage sera sur un lieu ou que le lecteur en ouvrira un.</p>
          <img v-if="card" :src="`/content/${card.image}.jpg`" alt="Carte de rencontre en cours" class="mt-4 rounded-xl object-contain max-w-full max-h-[60dvh]" />
        </template>
      </section>
    </main>
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="table" own-drawer />
  </div>
</template>
