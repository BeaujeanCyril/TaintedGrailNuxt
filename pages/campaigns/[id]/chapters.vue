<script setup lang="ts">
import { useCampaignSync } from '~/composables/useCampaignSync'
import { getGame, parseChapterPlayed, parseHistory, discardedChapters, chapterPlace } from '~/utils/games'

interface CampaignDto {
  id: number
  name: string
  game: string
  chapterSlices: string
  currentChapter: string | null
  chapterPart?: number | null
  chapterHistory: string
  characters: any[]
}

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))

const campaign = ref<CampaignDto | null>(null)
const loading = ref(true)
const saving = ref<string | null>(null)

// Chapitres du jeu : libellé (1, 3A, 3B…) et nombre de parts, qui n'est pas régulier
const chapters = computed(() => getGame(campaign.value?.game).chapters)
const chapterSizes = computed<number[]>(() => chapters.value.map(c => c.parts))
// Parties jouées de chaque chapitre, par numéro (voir utils/games.ts pour le format)
const played = computed<number[][]>(() => parseChapterPlayed(campaign.value?.chapterSlices, chapters.value))
// État d'une partie : jouée, en cours, ou ni l'un ni l'autre. Le signe porte l'état, la teinte l'accompagne.
function isPlayed(i: number, part: number) { return played.value[i]?.includes(part) ?? false }
function isCurrent(i: number, part: number) { return campaign.value?.currentChapter === chapters.value[i].label && campaign.value?.chapterPart === part }
function sign(i: number, part: number) { return (isPlayed(i, part) ? '✓' : '') + (isCurrent(i, part) ? '▶' : '') }
function stateText(i: number, part: number) {
  const t = [isPlayed(i, part) ? 'jouée' : 'pas encore jouée']
  if (isCurrent(i, part)) t.push('en cours')
  return t.join(', ')
}
// Parties hors du fromage : jouées ou en cours, mais absentes de la définition du jeu (« Autre partie… »)
function extraParts(i: number): number[] {
  const extra = new Set(played.value[i].filter(n => n > chapterSizes.value[i]))
  const c = campaign.value
  if (c?.currentChapter === chapters.value[i].label && c.chapterPart && c.chapterPart > chapterSizes.value[i]) extra.add(c.chapterPart)
  return [...extra].sort((a, b) => a - b)
}
const done = computed(() => new Set(parseHistory(campaign.value?.chapterHistory)))
const discarded = computed(() => campaign.value ? discardedChapters(chapters.value, campaign.value) : new Set<string>())
const showEndChapter = ref(false)
const showChapterPart = ref(false)
const error = ref('')

async function loadCampaign() {
  if (!campaign.value) loading.value = true
  try {
    campaign.value = await $fetch<CampaignDto>(`/api/campaigns/${campaignId.value}`)
  } catch (e: any) {
    if (e.statusCode === 404) navigateTo('/')
  } finally {
    loading.value = false
  }
}

// Correction à la main : toucher une partie la marque jouée ou non jouée. La partie en cours ne change pas.
async function togglePart(i: number, part: number) {
  if (saving.value !== null) return
  saving.value = `${i}-${part}`
  try {
    error.value = ''
    await $fetch(`/api/campaigns/${campaignId.value}/chapters`, {
      method: 'PUT',
      body: { chapter: i + 1, part, played: !isPlayed(i, part) }
    })
    await loadCampaign()
  } catch (e: any) {
    error.value = e.data?.statusMessage || 'Erreur lors de la mise à jour'
  } finally {
    saving.value = null
  }
}

// === WebSocket synchro temps reel ===
const sync = useCampaignSync(campaignId.value)
onMounted(async () => {
  await loadCampaign()
  sync.on('chapter.updated', () => loadCampaign())
  sync.on('campaign.updated', () => loadCampaign())
  sync.on('character.updated', () => loadCampaign())
  sync.connect()
})
onUnmounted(() => sync.disconnect())

// Construit les paths SVG des 6 pointes pour un cercle au centre (cx,cy) rayon r.
// Retourne un tableau de strings "d" pour <path>.
function sliceSegments(cx: number, cy: number, r: number, count: number): string[] {
  // Une seule part : un arc de 360° ne se dessine pas, on trace un disque en deux moitiés
  if (count === 1) {
    return [`M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`]
  }
  const paths: string[] = []
  const step = (Math.PI * 2) / count
  for (let i = 0; i < count; i++) {
    const a0 = -Math.PI / 2 + i * step
    const a1 = a0 + step
    const x0 = cx + Math.cos(a0) * r
    const y0 = cy + Math.sin(a0) * r
    const x1 = cx + Math.cos(a1) * r
    const y1 = cy + Math.sin(a1) * r
    paths.push(`M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`)
  }
  return paths
}

// Un jeu de pointes par taille de chapitre rencontrée
const segmentsFor = (count: number) => sliceSegments(50, 50, 45, count)
// Où écrire le numéro de chaque part : au milieu de la pointe (au centre s'il n'y a qu'une part)
function labelPoints(count: number): { x: number; y: number }[] {
  if (count === 1) return [{ x: 50, y: 50 }]
  const step = (Math.PI * 2) / count
  return Array.from({ length: count }, (_, i) => {
    const a = -Math.PI / 2 + (i + 0.5) * step
    return { x: 50 + Math.cos(a) * 29, y: 50 + Math.sin(a) * 29 }
  })
}
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <div class="max-w-5xl mx-auto p-6">
      <!-- Header -->
      <header class="flex items-center justify-between mb-6">
        <NuxtLink :to="`/campaigns/${campaignId}`" class="min-h-[44px] text-amber-400 hover:text-amber-300 flex items-center gap-2">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Retour à la campagne
        </NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400">🧀 Chapitres</h1>
        <div class="w-32"></div>
      </header>

      <div v-if="campaign && chapters.length" class="mb-6 flex flex-wrap items-center justify-between gap-3 p-4 bg-stone-800/60 border border-stone-700 rounded-xl">
        <p class="text-stone-300">
          En cours :
          <span class="font-bold text-amber-400 text-lg">{{ campaign.currentChapter ? chapterPlace(campaign.currentChapter, campaign.chapterPart) : 'aucun chapitre' }}</span>
        </p>
        <div class="flex flex-wrap gap-2">
        <button
            v-if="campaign.currentChapter"
            class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-400 rounded-lg font-semibold"
            @click="showChapterPart = true"
        >Fin de partie de chapitre</button>
        <button
            class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold"
            @click="showEndChapter = true"
        >{{ campaign.currentChapter ? 'Fin de chapitre' : 'Choisir le chapitre' }}</button>
        </div>
      </div>
      <div v-if="error" class="mb-4 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">{{ error }}</div>

      <!-- Loading -->
      <div v-if="loading" class="flex justify-center py-16">
        <svg class="animate-spin h-10 w-10 text-amber-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
        </svg>
      </div>

      <div v-else-if="chapterSizes.length === 0" class="text-center py-16 text-stone-400">
        Les chapitres de {{ getGame(campaign?.game).short }} ne sont pas encore renseignés.
      </div>

      <!-- Fromages : une part par partie, numérotée. ✓ = jouée, ▶ = en cours, rien = pas encore jouée -->
      <template v-else>
      <p class="mb-4 text-sm text-stone-300">
        Chaque part porte le numéro de sa partie.
        <strong class="text-white">✓</strong> jouée · <strong class="text-white">▶</strong> en cours · sans signe : pas encore jouée.
        Touchez un bouton numéroté pour corriger ; la partie en cours ne change pas.
      </p>
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        <div
          v-for="(list, i) in played"
          :key="i"
          class="rounded-xl p-4 flex flex-col items-center border"
          :class="campaign?.currentChapter === chapters[i].label
            ? 'bg-amber-900/30 border-amber-500'
            : discarded.has(chapters[i].label) ? 'bg-stone-900/40 border-stone-800 opacity-40' : 'bg-stone-800/60 border-stone-700'"
        >
          <div class="text-sm font-semibold text-stone-300 mb-2">
            Chapitre {{ chapters[i].label }}
            <span v-if="campaign?.currentChapter === chapters[i].label" class="text-amber-400">· en cours</span>
            <span v-else-if="done.has(chapters[i].label)" class="text-emerald-400">✓ terminé</span>
            <span v-else-if="discarded.has(chapters[i].label)" class="text-stone-400">· écarté</span>
          </div>

          <!-- Fromage SVG : image de l'état, les boutons dessous portent la même information et se touchent -->
          <svg viewBox="0 0 100 100" class="w-36 h-36" role="img" :aria-label="`Chapitre ${chapters[i].label} : parties jouées ${list.length ? list.join(', ') : 'aucune'}`">
            <path
              v-for="(d, idx) in segmentsFor(chapterSizes[i])"
              :key="idx"
              :d="d"
              :fill="isPlayed(i, idx + 1) ? '#f59e0b' : '#44403c'"
              :stroke="isCurrent(i, idx + 1) ? '#ffffff' : '#1c1917'"
              :stroke-width="isCurrent(i, idx + 1) ? 3 : 1.5"
              class="transition-colors"
            />
            <text
              v-for="(pt, idx) in labelPoints(chapterSizes[i])"
              :key="`t${idx}`"
              :x="pt.x" :y="pt.y"
              text-anchor="middle" dominant-baseline="central"
              font-size="10" font-weight="700"
              :fill="isPlayed(i, idx + 1) ? '#1c1917' : '#ffffff'"
            >{{ sign(i, idx + 1) }}{{ idx + 1 }}</text>
          </svg>

          <div class="text-xs text-stone-300 mt-2 mb-3 text-center">
            Jouées : <strong class="text-white">{{ list.length ? list.join(', ') : 'aucune' }}</strong>
            ({{ list.filter(n => n <= chapterSizes[i]).length }} sur {{ chapterSizes[i] }})
          </div>

          <!-- Une partie = un bouton de 44 px : les parts du fromage sont trop petites pour le doigt -->
          <div class="flex flex-wrap justify-center gap-2">
            <button
              v-for="p in chapterSizes[i]"
              :key="p"
              type="button"
              :disabled="saving !== null || (!isPlayed(i, p) && discarded.has(chapters[i].label))"
              :aria-pressed="isPlayed(i, p)"
              :aria-label="`Chapitre ${chapters[i].label}, partie ${p} : ${stateText(i, p)}. Toucher pour la marquer ${isPlayed(i, p) ? 'non jouée' : 'jouée'}.`"
              :title="`Partie ${p} : ${stateText(i, p)}`"
              class="min-w-[44px] h-11 px-2 rounded-lg border-2 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed"
              :class="[
                isPlayed(i, p) ? 'bg-amber-500 text-stone-900 border-amber-300' : 'bg-stone-700 text-white border-stone-500 border-dashed hover:bg-stone-600',
                isCurrent(i, p) ? 'ring-2 ring-white' : ''
              ]"
              @click="togglePart(i, p)"
            >{{ sign(i, p) }}{{ sign(i, p) ? ' ' : '' }}{{ p }}</button>
          </div>

          <!-- Parties jouées ou en cours que le fromage ne connaît pas -->
          <div v-if="extraParts(i).length" class="mt-3 flex flex-col items-stretch gap-2 w-full">
            <button
              v-for="p in extraParts(i)"
              :key="`x${p}`"
              type="button"
              :disabled="saving !== null"
              :aria-pressed="isPlayed(i, p)"
              class="min-h-[44px] px-2 rounded-lg border-2 border-dashed border-stone-300 bg-stone-900 text-sm text-white disabled:opacity-40"
              :title="`Partie ${p}, absente du fromage : ${stateText(i, p)}. Toucher pour la marquer ${isPlayed(i, p) ? 'non jouée' : 'jouée'}.`"
              @click="togglePart(i, p)"
            >+ {{ sign(i, p) }} partie {{ p }} (hors carte){{ isPlayed(i, p) ? ' : jouée' : ' : en cours' }}</button>
          </div>
        </div>
      </div>
      </template>
    </div>

    <ChapterPartModal
        v-if="showChapterPart && campaign"
        :campaign="campaign"
        @close="showChapterPart = false"
        @done="showChapterPart = false; loadCampaign()"
        @chapter="showChapterPart = false; showEndChapter = true"
    />
    <EndChapterModal
        v-if="showEndChapter && campaign"
        :campaign="campaign"
        @close="showEndChapter = false"
        @done="showEndChapter = false; loadCampaign()"
    />
  </div>
</template>
