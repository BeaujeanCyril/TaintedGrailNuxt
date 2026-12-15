<script setup lang="ts">
// Journal d'exploration d'un lieu : on lit un verset, on choisit, on suit le renvoi.
// Le verset en cours vit dans l'adresse (?v=<id>) : le retour arrière du navigateur
// remonte donc le fil de la lecture, et un lien se partage tel quel.
import { renderGameText } from '~/utils/gameText'
import { BOOK_OF_SECRETS } from '~/utils/journal'

interface Outcome {
  req: string | null
  res: string | null
  verse: number | null
  location: number | null
}
interface Element {
  type: number
  text: string | null
  outcomes: Outcome[]
}
interface Verse {
  id: number
  game: string
  locationNumber: number
  locationName: string | null
  number: number
  entryNumber: number
  elements: Element[]
  image: string | null
  imageLang: string | null
}

const props = defineProps<{ campaignId: number; game: string; location: number }>()

const route = useRoute()
const verse = ref<Verse | null>(null)
const loading = ref(true)
const missing = ref(false)
const picked = ref<string | null>(null) // issue choisie dans ce verset : "élément-issue"
const jump = ref('')
const jumpError = ref('')
const top = ref<HTMLElement | null>(null)

const body = computed(() => verse.value?.elements.filter(e => e.type === 0 && e.text) ?? [])
const conditions = computed(() => verse.value?.elements.filter(e => e.type === -1 || e.type === 1) ?? [])
const choices = computed(() => verse.value?.elements.filter(e => e.type === 2) ?? [])
// Une « condition » à une seule issue et sans exigence n'en est pas une : c'est une simple suite
// (souvent « Continuer. »). On l'affiche comme un bouton, sans l'intitulé « vérifiez ».
function isPlainStep(e: { outcomes: { req: string | null }[] }) {
  return e.outcomes.length === 1 && !e.outcomes[0].req
}
const hasRealConditions = computed(() => conditions.value.some(e => !isPlainStep(e)))
// Verset du Livre des Secrets lu depuis un autre lieu
const inBook = computed(() => !!verse.value && verse.value.locationNumber !== props.location)
// Le Livre des Secrets ouvert pour lui-même : il n'a pas de début, on y va lire le verset que le jeu demande
const isBook = computed(() => props.location === BOOK_OF_SECRETS)
const isEntry = computed(() => !isBook.value && !inBook.value && verse.value?.number === verse.value?.entryNumber)

function exploreLink(location: number, verseId?: number) {
  return { path: `/campaigns/${props.campaignId}/explore/${location}`, query: verseId ? { v: String(verseId) } : {} }
}

async function load() {
  loading.value = true
  missing.value = false
  picked.value = null
  jumpError.value = ''
  const v = typeof route.query.v === 'string' && /^\d+$/.test(route.query.v) ? route.query.v : null
  if (isBook.value && !v) {
    // Pas de verset demandé : on attend son numéro, au lieu d'afficher le premier du livre
    verse.value = null
    loading.value = false
    publish(null)
    return
  }
  try {
    const found = await $fetch<Verse>('/api/game-verses', {
      query: v ? { id: v } : { game: props.game, location: props.location }
    })
    // Un renvoi peut viser un verset d'un autre lieu : on change alors de page.
    // Sauf pour le Livre des Secrets, où le journal envoie souvent lire un verset : ce n'est pas
    // un lieu, on le lit donc sans quitter celui qu'on explore.
    if (found.locationNumber !== props.location && found.locationNumber !== BOOK_OF_SECRETS) {
      await navigateTo(exploreLink(found.locationNumber, found.id), { replace: true })
      return
    }
    verse.value = found
    publish(found.id)
  } catch {
    verse.value = null
    missing.value = true
    publish(null)
  } finally {
    loading.value = false
  }
}

// L'écran du groupe suit la lecture : on lui dit quel lieu et quel verset sont ouverts
function publish(verseId: number | null) {
  $fetch(`/api/campaigns/${props.campaignId}/reading`, {
    method: 'PUT',
    body: { location: props.location, verse: verseId }
  }).catch(e => console.error('Erreur synchro de la lecture:', e))
}

// Une issue sans texte de résultat mène tout droit à la suite ; sinon on montre d'abord le résultat
async function choose(key: string, outcome: Outcome) {
  if (!outcome.res && (outcome.verse || outcome.location)) {
    await follow(outcome)
    return
  }
  picked.value = picked.value === key ? null : key
}

// Une issue dont le résultat annonce « Fin de l'exploration » ramène au plateau, sauf si elle
// renvoie à un verset ou à un autre lieu. Dans les données, un renvoi au lieu en cours (ou au
// Livre des Secrets) accompagne souvent cette fin : il ne compte pas comme une suite.
function endsExploration(outcome: Outcome) {
  const stays = !outcome.location || outcome.location === props.location || outcome.location === BOOK_OF_SECRETS
  return !outcome.verse && stays && /fin de l[’']exploration/i.test(outcome.res ?? '')
}

async function follow(outcome: Outcome) {
  if (endsExploration(outcome)) {
    await navigateTo(`/campaigns/${props.campaignId}/explore`)
  } else if (outcome.verse) {
    await navigateTo(exploreLink(props.location, outcome.verse))
  } else if (outcome.location) {
    // Depuis un verset du Livre des Secrets, « retour au livre » veut dire : retour au lieu exploré
    await navigateTo(exploreLink(outcome.location === BOOK_OF_SECRETS ? props.location : outcome.location))
  }
}

// Les numéros de verset existants les plus proches d'un numéro qui n'existe pas : deux avant, deux après
async function nearestNumbers(wanted: number): Promise<number[]> {
  try {
    const all = await $fetch<number[]>('/api/game-verse-numbers', { query: { game: props.game, location: props.location } })
    return [...all.filter(n => n < wanted).slice(-2), ...all.filter(n => n > wanted).slice(0, 2)]
  } catch {
    return []
  }
}

async function goToNumber() {
  jumpError.value = ''
  const number = jump.value.trim()
  if (!/^\d+$/.test(number)) {
    jumpError.value = 'Indiquez un numéro de verset'
    return
  }
  try {
    const found = await $fetch<Verse>('/api/game-verses', {
      query: { game: props.game, location: props.location, number }
    })
    jump.value = ''
    await navigateTo(exploreLink(props.location, found.id))
  } catch {
    jumpError.value = isBook.value ? `Pas de verset ${number} dans le Livre des Secrets` : `Pas de verset ${number} dans ce lieu`
    // Les numéros ne se suivent pas : on indique ceux qui existent autour de celui demandé
    const near = await nearestNumbers(parseInt(number))
    if (near.length) jumpError.value += `. Les plus proches : ${near.join(', ')}.`
  }
}

function followLabel(outcome: Outcome) {
  if (endsExploration(outcome)) return 'Retour au plateau'
  if (outcome.verse) return 'Continuer'
  // Dans l'appli d'origine, la plupart de ces issues visent le lieu en cours : on repart de son entrée
  if (outcome.location === props.location || outcome.location === BOOK_OF_SECRETS) return 'Revenir au début du lieu'
  if (outcome.location) return `Aller au lieu ${outcome.location}`
  return ''
}

watch(() => [props.game, props.location, route.query.v], async () => {
  await load()
  if (route.query.v) top.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}, { immediate: true })
</script>

<template>
  <section ref="top" class="bg-stone-800/60 border border-stone-700 rounded-xl p-4 md:p-6 scroll-mt-4">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <h2 class="text-xl font-bold text-amber-400">
        {{ isBook ? 'Livre des Secrets' : 'Journal d\'exploration' }}
        <span v-if="verse" class="text-sm font-normal text-stone-400">· <template v-if="inBook">{{ verse.locationName || 'Livre des Secrets' }}, </template>verset {{ verse.number }}</span>
      </h2>
      <div class="flex items-center gap-2">
        <NuxtLink
            v-if="verse && !isEntry"
            :to="exploreLink(location)"
            class="min-h-[44px] px-3 flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg text-sm"
        >{{ isBook ? 'Autre verset' : inBook ? 'Revenir au lieu' : 'Début du lieu' }}</NuxtLink>
        <form class="flex items-center gap-1" @submit.prevent="goToNumber">
          <label class="sr-only" for="journal-jump">Aller au verset</label>
          <input
              id="journal-jump"
              v-model="jump"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="Verset n°"
              class="w-24 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
          />
          <button type="submit" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm">Aller</button>
        </form>
      </div>
    </div>
    <p v-if="jumpError" class="mb-3 p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">{{ jumpError }}</p>

    <p v-if="loading" class="text-stone-400">Chargement…</p>
    <p v-else-if="missing" class="text-stone-400">Ce lieu n'a pas de journal d'exploration dans le référentiel.</p>
    <p v-else-if="isBook && !verse" class="text-stone-300">Tapez le numéro du verset que le jeu vous demande de lire, puis « Aller ».</p>

    <template v-else-if="verse">
      <!-- eslint-disable vue/no-v-html : renderGameText échappe tout sauf son propre balisage -->
      <div v-for="(e, i) in body" :key="`t${i}`" class="game-text text-stone-100 text-base leading-relaxed mb-4" v-html="renderGameText(e.text)" />

      <figure v-if="verse.image" class="mb-4">
        <img :src="`/content/${verse.image}.jpg`" alt="Carte associée à ce verset" loading="lazy" class="max-w-full w-80 rounded-lg" />
        <figcaption v-if="verse.imageLang !== 'fr'" class="text-xs text-stone-500 mt-1">Carte disponible en anglais seulement.</figcaption>
      </figure>

      <div v-for="(group, g) in [conditions, choices]" :key="g" class="space-y-2" :class="g === 0 && conditions.length ? 'mb-4' : ''">
        <p v-if="g === 0 ? hasRealConditions : group.length" class="text-xs uppercase tracking-wide text-stone-400">
          {{ g === 0 ? 'Avant de choisir, vérifiez' : 'Vos choix' }}
        </p>
        <div
            v-for="(e, i) in group"
            :key="`${g}-${i}`"
            class="rounded-lg border p-3"
            :class="g === 0 && !isPlainStep(e) ? 'border-purple-800 bg-purple-900/20' : 'border-stone-600 bg-black/20'"
        >
          <div v-if="e.text && !(g === 0 && isPlainStep(e))" class="game-text text-stone-100 mb-2" v-html="renderGameText(e.text)" />
          <div v-for="(o, j) in e.outcomes" :key="j" class="mt-2">
            <button
                type="button"
                class="w-full min-h-[44px] px-3 py-2 text-left rounded-lg bg-amber-700/40 hover:bg-amber-600/50 border border-amber-700"
                :aria-expanded="o.res ? picked === `${g}-${i}-${j}` : undefined"
                @click="choose(`${g}-${i}-${j}`, o)"
            >
              <span v-if="o.req" class="game-text block" v-html="renderGameText(o.req)" />
              <span v-else-if="g === 0 && isPlainStep(e) && e.text" class="game-text block font-semibold" v-html="renderGameText(e.text)" />
              <span v-else class="font-semibold">{{ e.outcomes.length > 1 ? `Issue ${j + 1}` : (g === 0 ? 'C\'est le cas' : 'Choisir') }}</span>
            </button>
            <div v-if="picked === `${g}-${i}-${j}`" class="mt-2 pl-3 border-l-2 border-amber-600">
              <div v-if="o.res" class="game-text text-stone-100 leading-relaxed" v-html="renderGameText(o.res)" />
              <button
                  v-if="followLabel(o)"
                  type="button"
                  class="mt-2 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold"
                  @click="follow(o)"
              >{{ followLabel(o) }}</button>
            </div>
          </div>
        </div>
      </div>
      <p v-if="!conditions.length && !choices.length" class="text-stone-400 text-sm">Fin de ce verset.</p>
    </template>
  </section>
</template>

<style scoped>
.game-text :deep(.game-token) {
  font-weight: 600;
  color: rgb(252 211 77);
}
</style>
