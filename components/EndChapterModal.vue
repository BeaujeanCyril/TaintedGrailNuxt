<script setup lang="ts">
// Fin de chapitre en deux temps : les joueurs vérifient l'état de chaque personnage,
// puis choisissent le chapitre suivant. La sauvegarde est faite par le serveur.
import {
  getGame, TRAITS, parseHistory, discardedChapters, suggestNextChapter, type ChapterState
} from '~/utils/games'

interface CharacterSnapshot {
  id: number
  characterType: string
  playerName: string
  energy: number
  health: number
  terror: number
  locationNumber: number | null
  [stat: string]: unknown
}

const props = defineProps<{
  campaign: ChapterState & {
    id: number
    game: string
    characters: CharacterSnapshot[]
  }
}>()

const emit = defineEmits<{ close: []; done: [] }>()

const game = computed(() => getGame(props.campaign.game))
const chapters = computed(() => game.value.chapters)
const current = computed(() => props.campaign.currentChapter)

const step = ref<'check' | 'next'>('check')
const confirmed = ref(false)
const submitting = ref(false)
const error = ref('')

// Chapitres proposés : ni terminés, ni en cours, ni écartés une fois le chapitre en cours terminé
const afterEnd = computed<ChapterState>(() => {
  const history = parseHistory(props.campaign.chapterHistory)
  if (current.value && !history.includes(current.value)) history.push(current.value)
  return { ...props.campaign, currentChapter: null, chapterHistory: history.join(',') }
})
const available = computed(() => {
  const done = new Set(parseHistory(afterEnd.value.chapterHistory))
  const discarded = discardedChapters(chapters.value, afterEnd.value)
  return chapters.value.filter(c => !done.has(c.label) && !discarded.has(c.label))
})
const suggested = computed(() => suggestNextChapter(chapters.value, props.campaign))

// '' = fin de la campagne
const nextChapter = ref<string>(suggested.value ?? '')

function stat(c: CharacterSnapshot, key: string): number {
  return (c[key] as number) ?? 0
}

async function submit() {
  error.value = ''
  submitting.value = true
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/chapters/end`, {
      method: 'POST',
      body: { nextChapter: nextChapter.value || null }
    })
    emit('done')
  } catch (e: any) {
    error.value = e.data?.statusMessage || 'Erreur lors de la fin de chapitre'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" @click.self="emit('close')">
      <div class="bg-stone-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div class="p-5 border-b border-stone-700 flex items-center justify-between gap-3">
          <h2 class="text-xl font-bold text-amber-400">
            {{ current ? `Fin du chapitre ${current}` : 'Choisir le chapitre à jouer' }}
          </h2>
          <button
              class="w-11 h-11 shrink-0 flex items-center justify-center text-stone-400 hover:text-white hover:bg-stone-700 rounded-lg"
              title="Fermer"
              @click="emit('close')"
          >✕</button>
        </div>

        <div class="flex-1 overflow-y-auto p-5 space-y-4">
          <div v-if="error" class="p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">{{ error }}</div>

          <!-- Étape 1 : vérification -->
          <template v-if="step === 'check'">
            <p class="text-stone-300">
              Vérifiez ensemble l'état de chaque personnage : c'est ce qui sera sauvegardé.
              Si une valeur est fausse, fermez cette fenêtre et corrigez-la sur la fiche.
            </p>

            <div
                v-for="c in campaign.characters"
                :key="c.id"
                class="bg-stone-700/50 border border-stone-600 rounded-xl p-3"
            >
              <div class="flex items-baseline justify-between gap-2 mb-2">
                <span class="font-bold text-white">{{ c.characterType }}</span>
                <span class="text-sm text-stone-400">{{ c.playerName }}</span>
              </div>
              <dl class="grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-1 text-sm">
                <div class="flex justify-between"><dt class="text-stone-400"><StatIcon name="energy" label="Énergie" :size="22" /></dt><dd class="text-yellow-300 font-semibold">{{ c.energy }}</dd></div>
                <div class="flex justify-between"><dt class="text-stone-400"><StatIcon name="health" label="Santé" :size="22" /></dt><dd class="text-red-300 font-semibold">{{ c.health }}</dd></div>
                <div class="flex justify-between"><dt class="text-stone-400"><StatIcon name="terror" label="Terreur" :size="22" /></dt><dd class="text-purple-300 font-semibold">{{ c.terror }}</dd></div>
                <div v-for="r in game.resources" :key="r.key" class="flex justify-between">
                  <dt class="text-stone-400"><StatIcon :name="r.key" :label="r.label" :size="22" /></dt><dd class="text-white">{{ stat(c, r.key) }}</dd>
                </div>
                <template v-if="game.hasTraits">
                  <div v-for="t in TRAITS" :key="t.key" class="flex justify-between" :title="t.label">
                    <dt class="text-stone-400"><StatIcon :name="t.key" :label="t.label" :size="22" /></dt><dd class="text-white">{{ stat(c, t.key) }}</dd>
                  </div>
                </template>
                <div class="flex justify-between"><dt class="text-stone-400">Lieu</dt><dd class="text-amber-300">{{ c.locationNumber ?? '—' }}</dd></div>
              </dl>
            </div>

            <label class="flex items-center gap-3 min-h-[44px] cursor-pointer">
              <input v-model="confirmed" type="checkbox" class="w-6 h-6 rounded" />
              <span class="font-semibold">Tout est juste, on peut sauvegarder</span>
            </label>
          </template>

          <!-- Étape 2 : chapitre suivant -->
          <template v-else>
            <p class="text-stone-300">
              Quel chapitre jouez-vous ensuite ? Le suivant n'est pas toujours le numéro d'après :
              suivez ce que dit le livre.
            </p>
            <div class="grid grid-cols-3 sm:grid-cols-5 gap-2">
              <button
                  v-for="c in available"
                  :key="c.label"
                  type="button"
                  class="min-h-[44px] rounded-lg border-2 font-semibold transition-colors"
                  :class="nextChapter === c.label
                    ? 'border-amber-500 bg-amber-500/20 text-white'
                    : 'border-stone-600 bg-stone-700/50 text-stone-300 hover:border-stone-500'"
                  @click="nextChapter = c.label"
              >
                {{ c.label }}
                <span v-if="c.label === suggested" class="block text-[12px] font-normal text-amber-300">proposé</span>
              </button>
            </div>
            <button
                type="button"
                class="w-full min-h-[44px] rounded-lg border-2 transition-colors"
                :class="nextChapter === ''
                  ? 'border-red-500 bg-red-500/20 text-white'
                  : 'border-stone-600 bg-stone-700/50 text-stone-300 hover:border-stone-500'"
                @click="nextChapter = ''"
            >Fin de la campagne</button>
            <p v-if="chapters.some(c => /[A-Z]$/.test(c.label))" class="text-xs text-stone-400">
              Les chapitres A et B sont exclusifs : en commencer un écarte l'autre.
            </p>
          </template>
        </div>

        <div class="p-5 border-t border-stone-700 flex gap-3">
          <template v-if="step === 'check'">
            <button
                class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold"
                @click="emit('close')"
            >Corriger d'abord</button>
            <button
                :disabled="!confirmed"
                class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 disabled:bg-stone-600 disabled:cursor-not-allowed rounded-lg font-semibold"
                @click="step = 'next'"
            >Continuer</button>
          </template>
          <template v-else>
            <button
                class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold"
                @click="step = 'check'"
            >Retour</button>
            <button
                :disabled="submitting"
                class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 disabled:bg-stone-600 rounded-lg font-semibold"
                @click="submit"
            >
              {{ submitting ? 'Sauvegarde…' : nextChapter ? `Sauvegarder et jouer le ${nextChapter}` : 'Sauvegarder et terminer' }}
            </button>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
