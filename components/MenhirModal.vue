<script setup lang="ts">
// Fenêtre d'un menhir de Tainted Grail, ouverte depuis son symbole sur la carte : on y lit le coût
// d'activation, puis on indique qu'on le paie. Le menhir s'active alors pour la durée prévue
// (voir utils/rules/menhirs.ts). Kings of Ruin aura sa propre fenêtre.
import { gameLinkFromClick, renderGameText } from '~/utils/gameText'
import type { VerseTarget } from '~/utils/journal'
import { isMenhirActive, menhirCostFromText, menhirDialFromText, menhirStartDial, parseMenhirDial, type MenhirDial } from '~/utils/rules/menhirs'

const props = defineProps<{
  campaignId: number
  game: string
  number: number
  name: string
  label: string                                     // nom du menhir dans ce jeu
  menhir: { id: number; intensity: MenhirDial } | null  // menhir déjà posé sur ce lieu
  characters: number
  canPay?: boolean // la fenêtre « Actions et dons » est en service
  storyCost?: boolean     // mode Histoire : un type de ressource en moins dans le coût, au choix
  challengeDial?: boolean // mode Défi : le menhir dure 1 jour de moins
}>()
const emit = defineEmits<{ changed: []; close: []; pay: [cost: Record<string, number>] }>()
// Les noms des personnages de la campagne ressortent dans le texte
const characterNames = useNameHighlights()
// Un statut ou une carte Secret cités portent un repère : détenu par la campagne, ou non
const holdings = useHoldings()
const rich = (text: string | null | undefined) => renderGameText(text, characterNames.value, { links: true, holdings: holdings.value })
// Un renvoi du texte (« allez à l'entrée 734 du Livre des Secrets ») ouvre l'entrée dans une fenêtre
const entry = ref<VerseTarget | null>(null)
function openLink(event: Event) {
  const target = gameLinkFromClick(event)
  if (target) entry.value = target
}

const cost = ref<string | null>(null)
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const active = computed(() => isMenhirActive(props.menhir?.intensity))
// Mode Défi : 1 jour de moins, sans passer sous 0
const shorter = (n: number) => (props.challengeDial ? Math.max(n - 1, 0) : n)
// Toujours la durée prévue : réactiver un menhir actif le ramène à cette valeur, sans cumul
const dial = ref(String(shorter(menhirStartDial(props.characters))))
// Valeur écrite dans le texte du lieu, quand il en donne une : elle remplace la valeur générale
// Coût par joueur lu dans le même texte : il préremplit la fenêtre « Actions et dons »
const parsedCost = computed(() => menhirCostFromText(cost.value))
const fromText = computed(() => menhirDialFromText(cost.value, props.characters))
// Mode Histoire : la ressource que le groupe choisit de ne pas payer
const dropped = ref<string | null>(null)
const costKeys = computed(() => Object.entries(parsedCost.value ?? {}).filter(([, v]) => v > 0).map(([k]) => k))
const COST_NAMES: Record<string, string> = { energy: 'Énergie', health: 'Santé', food: 'Nourriture', wealth: 'Richesse', magic: 'Magie' }
const payable = computed(() => {
  if (!parsedCost.value) return null
  const c: Record<string, number> = { ...parsedCost.value }
  if (props.storyCost && dropped.value) c[dropped.value] = 0
  return c
})

async function save(intensity: MenhirDial) {
  saving.value = true
  error.value = ''
  try {
    if (props.menhir) {
      await $fetch(`/api/campaigns/${props.campaignId}/menhirs/${props.menhir.id}`, { method: 'PUT', body: { intensity } })
    } else {
      await $fetch(`/api/campaigns/${props.campaignId}/menhirs`, { method: 'POST', body: { intensity, locationNumber: props.number } })
    }
    emit('changed')
    emit('close')
  } catch (e: any) {
    error.value = e.data?.statusMessage || "Impossible d'enregistrer le menhir"
  } finally {
    saving.value = false
  }
}

function activate() {
  const value = parseMenhirDial(dial.value)
  if (value === undefined || value === null) {
    error.value = 'Indiquez la durée : un nombre de 0 à 9'
    return
  }
  save(value)
}

useEscape(() => emit('close'))

onMounted(async () => {
  // Pas de clavier numérique qui s'ouvre tout seul et cache la fenêtre : le champ ne prend le focus qu'au toucher
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  try {
    const l = await $fetch<{ menhirCost: string | null }>(`/api/game-locations/${props.number}`, { query: { game: props.game } })
    cost.value = l.menhirCost
    if (fromText.value) dial.value = String(shorter(fromText.value.value))
  } catch {
    cost.value = null
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <Teleport to="body">
    <div
        class="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 pt-[4dvh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="menhir-title"
       
    >
      <form class="w-full max-w-md max-h-full overflow-y-auto p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl" @submit.prevent="activate">
        <p class="text-sm uppercase tracking-wide text-stone-400">Lieu {{ number }} · {{ name }}</p>
        <h2 id="menhir-title" class="text-lg font-bold text-amber-400">{{ label }}</h2>
        <p class="mb-3 text-sm" :class="active ? 'text-emerald-400' : 'text-stone-400'">
          {{ active ? `Actif, cadran ${menhir!.intensity}` : 'Inactif' }}
        </p>

        <h3 class="text-xs uppercase tracking-wide text-stone-400 mb-1">Coût d'activation</h3>
        <p v-if="loading" class="text-stone-400 text-sm">Chargement…</p>
        <div v-else-if="cost" class="game-text text-stone-100 leading-relaxed" @click="openLink" v-html="rich(cost)" />
        <p v-else class="text-stone-400 text-sm">Pas de coût connu pour ce lieu. Il se note dans l'administration des cartes Lieu.</p>

        <div v-if="storyCost && costKeys.length" class="mt-2" role="radiogroup" aria-label="Ressource retirée du coût (mode Histoire)">
          <p class="text-sm text-stone-300 mb-1">Mode Histoire : un type de ressource en moins, au choix.</p>
          <div class="flex flex-wrap gap-2">
            <button
                v-for="k in costKeys" :key="k" type="button" role="radio" :aria-checked="dropped === k"
                class="min-h-[44px] px-3 rounded-lg border-2 text-sm text-white"
                :class="dropped === k ? 'bg-stone-600 border-white underline' : 'bg-stone-700 border-transparent'"
                @click="dropped = dropped === k ? null : k"
            >{{ dropped === k ? '☑' : '☐' }} Sans <StatIcon :name="k" :label="COST_NAMES[k] ?? k" :size="24" /></button>
          </div>
        </div>
        <button v-if="canPay && payable" type="button" class="mt-2 w-full min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="emit('pay', payable)">Payer ce coût dans « Actions et dons »</button>
        <p v-if="canPay && parsedCost" class="mt-1 text-xs text-stone-400">Le coût est par joueur : si tous ne sont pas dans ce lieu, ceux qui y sont paient aussi la part des absents. Revenez ensuite activer le menhir.</p>

        <label for="menhir-dial" class="block mt-4 text-sm text-stone-300">Durée : valeur du cadran</label>
        <input
            id="menhir-dial"
            v-model="dial"
            type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off"
            class="w-24 min-h-[44px] px-3 text-center text-xl bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
        />
        <p class="mt-1 text-xs text-stone-400">
          <template v-if="fromText">Lu dans le texte de ce lieu pour {{ characters }} personnage(s) : <strong>{{ fromText.value }}</strong><template v-if="fromText.base !== null"> ({{ fromText.base }} moins {{ Math.min(characters, 4) }})</template>.</template>
          <template v-else>Le texte de ce lieu ne donne pas de valeur. Valeur générale pour {{ characters }} personnage(s) : {{ menhirStartDial(characters) }}.</template>
          <template v-if="challengeDial">Mode Défi : 1 jour de moins, déjà retiré de la valeur proposée.</template>
          Le cadran descend jusqu'à 0, sa dernière journée d'effet.
          <template v-if="active">Réactiver ce menhir le ramène à cette valeur : les durées ne se cumulent pas.</template>
        </p>

        <p v-if="error" class="mt-2 text-sm text-red-400" role="alert">{{ error }}</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="submit" :disabled="saving" class="flex-1 min-h-[44px] px-4 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 rounded-lg font-semibold text-white">
            {{ active ? 'Coût payé : réactiver' : 'Coût payé : activer' }}
          </button>
          <button v-if="active" type="button" :disabled="saving" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 disabled:opacity-50 rounded-lg text-white" @click="save(null)">Rendre inactif</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="emit('close')">Annuler</button>
        </div>
      </form>
    </div>
    <VerseModal v-if="entry" :game="game" :location="number" :start="entry" @close="entry = null" @end="entry = null" />
  </Teleport>
</template>
