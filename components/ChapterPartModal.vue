<script setup lang="ts">
// Fin d'une partie de chapitre : la fenêtre rappelle où en est la campagne et demande où elle va.
// La partie suivante est proposée d'abord, mais toutes les parties du chapitre restent au choix : le livre
// n'envoie pas toujours à la suivante. Changer de chapitre passe par la fin de chapitre (sa sauvegarde).
// Rien n'est enregistré avant la confirmation ; l'action entre dans l'historique et s'annule de là.
import { getGame, chapterParts, chapterPlace, ordinalPart } from '~/utils/games'
import type { ChapterTarget } from '~/composables/useChapterMove'

const props = defineProps<{
  campaign: { id: number; game: string; currentChapter: string | null; chapterPart?: number | null }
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
const known = computed(() => game.value.chapters.find(c => c.label === current.value)?.parts ?? 0)
const next = computed(() => part.value && part.value < parts.value.length ? part.value + 1 : null)

const chosen = ref<number | null>(cited.value && cited.value !== part.value ? cited.value : next.value)
const submitting = ref(false)
const error = ref('')

function note(p: number): string {
  const notes: string[] = []
  if (p === part.value) notes.push('en cours')
  if (p === next.value) notes.push('partie suivante')
  if (p === cited.value) notes.push('annoncée par le texte')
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
      <div class="bg-stone-800 border border-stone-600 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col text-white" role="dialog" aria-modal="true" aria-label="Fin de partie de chapitre">
        <div class="p-5 border-b border-stone-700 flex items-center justify-between gap-3">
          <h2 class="text-xl font-bold text-amber-400">Fin de partie de chapitre</h2>
          <button type="button" class="min-h-[44px] px-4 shrink-0 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="emit('close')">✕ Fermer</button>
        </div>

        <div class="flex-1 overflow-y-auto p-5 space-y-4">
          <p v-if="error" class="p-3 bg-red-900/50 border border-red-400 rounded-lg text-sm" role="alert">{{ error }}</p>

          <p class="text-stone-200">
            Vous jouez : <strong class="text-white text-lg">{{ chapterPlace(current, part) }}</strong>
            <span v-if="current && !part" class="block text-sm text-stone-300">La partie en cours n'est pas encore précisée.</span>
          </p>

          <p v-if="otherChapter && target" class="p-3 border-2 border-dashed border-stone-300 rounded-lg text-sm" role="note">
            <strong>⚠ À vérifier :</strong> le texte lu annonce le chapitre {{ target.chapter }}, {{ ordinalPart(target.part) }} partie,
            mais la campagne {{ current ? `joue le chapitre ${current}` : 'n\'a pas de chapitre en cours' }}.
            Si vous changez de chapitre, passez par « Changer de chapitre ».
          </p>

          <template v-if="current">
            <fieldset>
              <legend class="font-semibold mb-2">Où allez-vous ? <span class="font-normal text-sm text-stone-300">Suivez ce que dit le livre : ce n'est pas toujours la partie suivante.</span></legend>
              <p v-if="!parts.length" class="text-sm text-stone-300">L'appli ne connaît pas les parties de ce chapitre.</p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                    v-for="p in parts" :key="p" type="button" role="radio" :aria-checked="chosen === p" :disabled="p === part"
                    class="min-h-[52px] px-3 py-2 rounded-lg text-left border-2 disabled:cursor-not-allowed"
                    :class="chosen === p ? 'border-white bg-amber-700 font-bold' : p === part ? 'border-stone-600 bg-stone-900 text-stone-300' : 'border-stone-500 bg-stone-700 hover:bg-stone-600'"
                    @click="chosen = p"
                >
                  <span class="flex items-center gap-2">
                    <span aria-hidden="true" class="text-lg leading-none">{{ chosen === p ? '●' : p === part ? '■' : '○' }}</span>
                    <span>{{ ordinalPart(p) }} partie</span>
                  </span>
                  <span v-if="note(p)" class="block pl-7 text-xs" :class="chosen === p ? 'text-white' : 'text-stone-300'">{{ note(p) }}</span>
                </button>
              </div>
            </fieldset>

            <p v-if="part && !next" class="text-sm text-stone-300">
              La {{ ordinalPart(part) }} partie est la dernière que l'appli connaît pour ce chapitre : si le chapitre est fini, utilisez « Changer de chapitre ».
            </p>

            <div class="p-3 bg-stone-900/60 border border-stone-600 rounded-lg" aria-live="polite">
              <p class="text-sm font-semibold text-stone-300">Ce qui va changer</p>
              <p v-if="chosen !== null" class="mt-1 text-white">
                {{ chapterPlace(current, part) }} <span aria-hidden="true">→</span><span class="sr-only">devient</span>
                <strong>{{ chapterPlace(current, chosen) }}</strong>
              </p>
              <p v-else class="mt-1 text-stone-300">Rien pour l'instant : choisissez une partie.</p>
              <p class="mt-1 text-xs text-stone-300">Seule la partie en cours change : ni les personnages, ni le suivi des chapitres. L'action entre dans l'historique et peut y être annulée.</p>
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
          >{{ submitting ? 'Enregistrement…' : chosen === null ? 'Choisissez une partie' : `✓ Confirmer : passer à la ${ordinalPart(chosen)} partie` }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
