<script setup lang="ts">
// Fin d'une partie de chapitre, en un seul geste : la partie que l'on jouait est terminée (sa part s'allume
// sur le suivi des chapitres) et l'on dit quelle partie on débute. Ce choix est obligatoire, et libre : la
// suivante est proposée d'abord, mais le livre n'envoie pas toujours à la suivante. Une partie absente de la
// liste se saisit dans « Autre partie ». Changer de chapitre passe par la fin de chapitre (sa sauvegarde).
// Campagne sans partie en cours : la fenêtre sert seulement à dire où l'on en est, rien ne s'allume.
// Rien n'est enregistré avant la confirmation ; l'action entre dans l'historique et s'annule de là.
import { getGame, chapterParts, chapterPlace, ordinalPart, parseChapterPlayed, MAX_CHAPTER_PART } from '~/utils/games'
import type { ChapterTarget } from '~/composables/useChapterMove'

const props = defineProps<{
  campaign: { id: number; game: string; currentChapter: string | null; chapterPart?: number | null; chapterSlices?: string | null }
  // Partie annoncée par le texte qu'on lit (« résolvez la carte Chapitre 6 : 3e Partie »)
  target?: ChapterTarget | null
}>()
const emit = defineEmits<{ close: []; done: []; chapter: [] }>()
useEscape(() => emit('close'))

const game = computed(() => getGame(props.campaign.game))
const current = computed(() => props.campaign.currentChapter)
const part = computed(() => props.campaign.chapterPart ?? null)
// Le texte parle d'un autre chapitre que celui de la campagne : on le dit, on ne choisit rien à sa place
const otherChapter = computed(() => !!props.target && props.target.chapter !== current.value)
const cited = computed(() => props.target && !otherChapter.value ? props.target.part : null)
const parts = computed(() => chapterParts(game.value.chapters, current.value, Math.max(cited.value ?? 0, part.value ?? 0)))
const chapterIndex = computed(() => game.value.chapters.findIndex(c => c.label === current.value))
const known = computed(() => chapterIndex.value < 0 ? 0 : game.value.chapters[chapterIndex.value].parts)
// Parties déjà jouées de ce chapitre (parts allumées, par numéro), et ce qu'il en sera après cette fin de partie
const played = computed<number[]>(() => chapterIndex.value < 0 ? [] : parseChapterPlayed(props.campaign.chapterSlices, game.value.chapters)[chapterIndex.value])
const playedAfter = computed<number[]>(() => part.value === null || played.value.includes(part.value) ? played.value : [...played.value, part.value].sort((a, b) => a - b))
const list = (l: number[]) => (l.length ? l.join(', ') : 'aucune')
const next = computed(() => part.value && part.value < parts.value.length ? part.value + 1 : null)
// Toutes les parties connues du chapitre auront été jouées après celle-ci
const allPlayed = computed(() => known.value > 0 && Array.from({ length: known.value }, (_, i) => i + 1).every(n => playedAfter.value.includes(n)))
// Dernière partie connue, ou toutes les parties jouées après celle-ci : le chapitre est sans doute fini
const chapterOver = computed(() => part.value !== null && known.value > 0 && (!next.value || allPlayed.value))

const chosen = ref<number | null>(cited.value && cited.value !== part.value ? cited.value : chapterOver.value ? null : next.value)
// « Autre partie » : une partie que la liste ne propose pas
const showOther = ref(false)
const otherRaw = ref('')
const other = computed(() => {
  const n = Number(otherRaw.value)
  return otherRaw.value !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_CHAPTER_PART && n !== part.value ? n : null
})
function pick(p: number) { chosen.value = p; showOther.value = false; otherRaw.value = '' }
watch(other, (n) => { if (showOther.value) chosen.value = n })
const submitting = ref(false)
const error = ref('')

function note(p: number): string {
  const notes: string[] = []
  if (p === part.value) notes.push('vous la terminez')
  if (p === next.value) notes.push('partie suivante')
  if (p === cited.value) notes.push('annoncée par le texte')
  if (played.value.includes(p)) notes.push('✓ déjà jouée')
  if (p > known.value) notes.push('absente du suivi de l\'appli')
  return notes.join(' · ')
}

async function submit() {
  if (chosen.value === null) return
  error.value = ''
  submitting.value = true
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/chapters/part`, { method: 'POST', body: { part: chosen.value } })
    emit('done')
  } catch (e: any) {
    error.value = e.data?.statusMessage || 'La partie n\'a pas pu être enregistrée'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] p-4" @click.self="emit('close')">
      <div class="bg-stone-800 border border-stone-600 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col text-white" role="dialog" aria-modal="true" :aria-label="part === null ? 'Partie de chapitre en cours' : 'Fin de partie de chapitre'">
        <div class="p-5 border-b border-stone-700 flex items-center justify-between gap-3">
          <h2 class="text-xl font-bold text-amber-400">{{ current && part === null ? 'Où en êtes-vous ?' : 'Fin de partie de chapitre' }}</h2>
          <button type="button" class="min-h-[44px] px-4 shrink-0 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="emit('close')">✕ Fermer</button>
        </div>

        <div class="flex-1 overflow-y-auto p-5 space-y-4">
          <p v-if="error" class="p-3 bg-red-900/50 border border-red-400 rounded-lg text-sm" role="alert">{{ error }}</p>

          <p class="text-stone-200">
            Vous jouez : <strong class="text-white text-lg">{{ chapterPlace(current, part) }}</strong>
            <span v-if="current && part === null" class="block text-sm text-stone-300">La partie en cours n'est pas encore précisée : indiquez-la. Rien ne s'allumera sur le suivi des chapitres.</span>
            <span v-else-if="current" class="block text-sm text-stone-300">Parties déjà jouées dans ce chapitre : {{ list(played) }}<template v-if="known"> ({{ played.filter(n => n <= known).length }} sur {{ known }})</template>.</span>
          </p>

          <p v-if="otherChapter && target" class="p-3 border-2 border-dashed border-stone-300 rounded-lg text-sm" role="note">
            <strong>⚠ À vérifier :</strong> le texte lu annonce le chapitre {{ target.chapter }}, {{ ordinalPart(target.part) }} partie,
            mais la campagne {{ current ? `joue le chapitre ${current}` : 'n\'a pas de chapitre en cours' }}.
            Si vous changez de chapitre, passez par « Changer de chapitre ».
          </p>

          <template v-if="current">
            <div v-if="chapterOver" class="p-3 border-2 border-white rounded-lg" role="note">
              <p class="font-semibold"><span aria-hidden="true">⚑ </span>Fin du chapitre ?</p>
              <p class="mt-1 text-sm text-stone-200">
                {{ allPlayed ? 'Avec cette partie, toutes les parties de ce chapitre auront été jouées.' : `La ${ordinalPart(part!)} partie est la dernière de ce chapitre.` }}
                Si le livre vous envoie à un autre chapitre, passez par le bouton ci-dessous. Sinon, choisissez plus bas la partie que vous débutez.
              </p>
              <button type="button" class="mt-2 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold" @click="emit('chapter')">⇢ Changer de chapitre…</button>
            </div>

            <fieldset>
              <legend class="font-semibold mb-2">
                {{ part === null ? 'Quelle partie jouez-vous ?' : 'Quelle partie débutez-vous ?' }}
                <span class="font-normal text-sm text-stone-300">{{ part === null ? 'Suivez ce que dit le livre.' : 'Obligatoire. Suivez ce que dit le livre : ce n\'est pas toujours la partie suivante.' }}</span>
              </legend>
              <p v-if="!parts.length" class="text-sm text-stone-300">L'appli ne connaît pas les parties de ce chapitre : utilisez « Autre partie ».</p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                    v-for="p in parts" :key="p" type="button" role="radio" :aria-checked="chosen === p && !showOther" :disabled="p === part"
                    class="min-h-[52px] px-3 py-2 rounded-lg text-left border-2 disabled:cursor-not-allowed"
                    :class="chosen === p && !showOther ? 'border-white bg-amber-700 font-bold' : p === part ? 'border-stone-600 bg-stone-900 text-stone-300' : 'border-stone-500 bg-stone-700 hover:bg-stone-600'"
                    @click="pick(p)"
                >
                  <span class="flex items-center gap-2">
                    <span aria-hidden="true" class="text-lg leading-none">{{ chosen === p && !showOther ? '●' : p === part ? '■' : '○' }}</span>
                    <span>{{ ordinalPart(p) }} partie</span>
                  </span>
                  <span v-if="note(p)" class="block pl-7 text-xs" :class="chosen === p && !showOther ? 'text-white' : 'text-stone-300'">{{ note(p) }}</span>
                </button>
                <button
                    type="button" role="radio" :aria-checked="showOther"
                    class="min-h-[52px] px-3 py-2 rounded-lg text-left border-2"
                    :class="showOther ? 'border-white bg-amber-700 font-bold' : 'border-stone-500 bg-stone-700 hover:bg-stone-600'"
                    @click="showOther = true; chosen = other"
                >
                  <span class="flex items-center gap-2">
                    <span aria-hidden="true" class="text-lg leading-none">{{ showOther ? '●' : '○' }}</span>
                    <span>Autre partie…</span>
                  </span>
                  <span class="block pl-7 text-xs" :class="showOther ? 'text-white' : 'text-stone-300'">une partie que la liste ne propose pas</span>
                </button>
              </div>
              <label v-if="showOther" class="mt-3 flex flex-wrap items-center gap-2">
                <span>Numéro de la partie (1 à {{ MAX_CHAPTER_PART }}) :</span>
                <input
                    v-model="otherRaw" type="number" inputmode="numeric" min="1" :max="MAX_CHAPTER_PART"
                    class="min-h-[44px] w-24 px-3 bg-stone-900 border-2 border-stone-400 rounded-lg text-white text-lg"
                >
                <span v-if="otherRaw !== '' && other === null" class="text-sm" role="alert">⚠ Numéro invalide, ou partie déjà en cours.</span>
              </label>
            </fieldset>

            <div class="p-3 bg-stone-900/60 border border-stone-600 rounded-lg" aria-live="polite">
              <p class="text-sm font-semibold text-stone-300">Ce qui va changer</p>
              <template v-if="chosen !== null">
                <p v-if="part !== null" class="mt-1 text-white">
                  <span aria-hidden="true">✓ </span>La <strong>{{ ordinalPart(part) }} partie</strong> est terminée : sa part s'allume sur le suivi.
                  Parties jouées du chapitre {{ current }} : {{ list(played) }} <span aria-hidden="true">→</span><span class="sr-only">devient</span> <strong>{{ list(playedAfter) }}</strong>.
                  <template v-if="part > known">La {{ ordinalPart(part) }} partie n'a pas de part sur le fromage : elle est notée à côté.</template>
                </p>
                <p class="mt-1 text-white">
                  <span aria-hidden="true">▶ </span>{{ part === null ? 'Vous jouez :' : 'Vous débutez :' }} <strong>{{ chapterPlace(current, chosen) }}</strong>
                </p>
              </template>
              <p v-else class="mt-1 text-stone-300">Rien pour l'instant : {{ part === null ? 'indiquez la partie que vous jouez' : 'indiquez la partie que vous débutez' }}.</p>
              <p class="mt-1 text-xs text-stone-300">Les personnages ne changent pas. L'action entre dans l'historique et peut y être annulée ; le suivi se corrige aussi à la main sur la page Chapitres.</p>
            </div>
          </template>
          <p v-else class="text-stone-300">Aucun chapitre n'est en cours : choisissez d'abord le chapitre à jouer.</p>
        </div>

        <div class="p-5 border-t border-stone-700 flex flex-wrap gap-2 justify-end">
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-400 rounded-lg font-semibold" @click="emit('chapter')">
            {{ current ? 'Changer de chapitre…' : 'Choisir le chapitre…' }}
          </button>
          <button
              v-if="current" type="button" :disabled="chosen === null || submitting"
              class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold disabled:opacity-40 disabled:cursor-not-allowed"
              @click="submit"
          >{{ submitting ? 'Enregistrement…' : chosen === null ? (part === null ? 'Indiquez la partie jouée' : 'Indiquez la partie débutée') : part === null ? `✓ Confirmer : vous jouez la ${ordinalPart(chosen)} partie` : `✓ Confirmer : fin de la ${ordinalPart(part)} partie, début de la ${ordinalPart(chosen)}` }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
