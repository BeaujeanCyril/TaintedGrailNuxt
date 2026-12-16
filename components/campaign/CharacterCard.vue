<script setup lang="ts">
// Fiche d'un personnage : compteurs, actions de la journée, caractéristiques et leurs cartes, ressources, lieu
import type { Campaign, Character, Replacement, TraitCard } from '~/types/campaign'
import type { TraitKey } from '~/utils/games'
import { readTracks, trackLimit } from '~/utils/rules/day'
import { characterStates } from '~/utils/rules/states'
import { DECK_CARD_COST, traitCost } from '~/utils/rules/progression'
import { gameIcon } from '~/utils/gameIcons'
import { automationOn, type AutomationKey } from '~/utils/automation'
import { findCharacter, resolveLocation, TRAITS, type GameDef } from '~/utils/games'

const props = defineProps<{
  campaign: Campaign
  game: GameDef
  character: Character
  canDelete: boolean
}>()
const showTraits = computed(() => props.game.hasTraits)
// error : refus d'une action (vide pour l'effacer) ; notice : lieu retiré remplacé (vide pour l'effacer)
const emit = defineEmits<{ changed: []; delete: []; error: [message: string]; notice: [message: string] }>()
// Une seule saisie ouverte à la fois, toutes fiches confondues : la page garde laquelle
const editingPlayer = defineModel<number | null>('editingPlayer', { required: true })
const cardFormFor = defineModel<number | null>('cardFormFor', { required: true }) // personnage dont le formulaire est ouvert

const campaignId = computed(() => props.campaign.id)
const char = computed(() => props.character)
const replacements = computed<Replacement[]>(() => props.campaign?.replacements ?? [])

function effectiveLocation(number: number) {
  return resolveLocation(number, replacements.value)
}

// Un automatisme est-il en service dans cette campagne ? (utils/automation.ts)
function auto(key: AutomationKey) {
  return automationOn(props.campaign as any, key)
}

// Actions de la journée : explorer (1 énergie), passer, revenir sur un « passé » donné par erreur
const { ask } = useConfirm()
async function act(character: Character, action: 'explore' | 'pass' | 'unpass') {
  emit('error', '')
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}/action`, { method: 'POST', body: { action } })
    emit('changed')
  } catch (e: any) {
    emit('error', e?.data?.statusMessage ?? "L'action a échoué")
  }
}
// Une carte Combat ou Diplomatie ajoutée au paquet
async function buyDeckCard(character: Character) {
  if (character.experience < DECK_CARD_COST) return
  // Comme pour un point de caractéristique : on dit ce qui se passe et ce que ça coûte avant de débiter
  if (!await ask({
    title: `${character.characterType} : une carte pour son paquet`,
    text: `Piochez 3 cartes Combat ou Diplomatie dans la réserve de progression, gardez-en une et remélangez les deux autres. Coût : ${DECK_CARD_COST} points d'expérience. ${character.characterType} en a ${character.experience} : il lui en restera ${character.experience - DECK_CARD_COST}.`,
    confirm: `Payer ${DECK_CARD_COST} Exp et prendre la carte`
  })) return
  await updateCharacterStat(character, 'experience', -DECK_CARD_COST)
}

// Énergie de base d'un personnage qui a une piste (au-dessus, ce sont des cases bonus) ; null sinon
function energyBase(character: Character): number | null {
  return readTracks((character as any).tracks)?.energy ?? null
}

async function updateCharacterStat(character: Character, stat: string, delta: number) {
  const newValue = (character as any)[stat] + delta
  if (newValue < 0) return
  // Une piste s'arrête à sa dernière case (énergie avec ses bonus, santé de base, fin de la terreur)
  const limit = trackLimit((character as any).tracks, stat)
  if (delta > 0 && limit !== null && newValue > limit) return
  // L'énergie ne dépasse jamais la santé
  if (stat === 'energy' && delta > 0 && limit !== null && auto('energyCap') && newValue > character.health) return
  // Un point de caractéristique : toujours une fenêtre qui dit ce qui va se passer avant de l'accepter
  if (delta > 0 && TRAITS.some(t => t.key === stat)) return openPoint(character, stat as TraitKey)
  const body: Record<string, number> = { [stat]: newValue }
  emit('error', '')

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}`, {
      method: 'PUT',
      body
    })
    emit('changed')
  } catch (e) {
    console.error('Erreur mise a jour:', e)
  }
}

async function updateCharacterLocation(character: Character, event: Event) {
  const input = event.target as HTMLInputElement
  const asked = input.value ? parseInt(input.value) : null
  // Un lieu retiré mène à son remplaçant (le serveur fait la même chose)
  const value = asked !== null ? effectiveLocation(asked) : null
  emit('notice', asked !== null && value !== asked
    ? `${character.characterType} : le lieu ${asked} est retiré, il va au lieu ${value}.`
    : '')
  if (asked !== null && value !== asked) input.value = String(value)

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}`, {
      method: 'PUT',
      body: { locationNumber: value }
    })
    emit('changed')
  } catch (e) {
    console.error('Erreur mise a jour lieu:', e)
  }
}

// Corriger le prénom du joueur d'un personnage
const playerDraft = ref('')

function startEditPlayer(character: Character) {
  editingPlayer.value = character.id
  playerDraft.value = character.playerName
}

async function savePlayerName(character: Character) {
  const name = playerDraft.value.trim()
  editingPlayer.value = null
  if (!name || name === character.playerName) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}`, {
      method: 'PUT',
      body: { playerName: name }
    })
    emit('changed')
  } catch (e) {
    console.error('Erreur mise a jour joueur:', e)
  }
}

// ===== Achat d'un point de caractéristique (règles de Tainted Grail : utils/rules/progression.ts) =====
// La fenêtre annonce le passage, le coût en expérience, et demande le numéro de la carte Compétence
// quand le point mène la caractéristique à 3 ou plus.
const point = ref<{ trait: TraitKey; label: string; from: number; to: number; cost: number | null } | null>(null)
const pointCard = ref('')
const pointError = ref('')
const pointBusy = ref(false)
const SKILL_FROM = 3 // valeur à partir de laquelle chaque point donne une carte Compétence

function openPoint(character: Character, trait: TraitKey) {
  const from = character[trait]
  point.value = {
    trait, from, to: from + 1,
    label: TRAITS.find(t => t.key === trait)?.label ?? trait,
    cost: auto('exp') ? traitCost(character as any, trait) : null
  }
  pointCard.value = ''
  pointError.value = ''
}
const pointNeedsCard = computed(() => !!point.value && point.value.to >= SKILL_FROM)
const pointShort = computed(() => !!point.value && point.value.cost !== null && char.value.experience < point.value.cost)

async function confirmPoint() {
  const p = point.value
  const character = char.value
  if (!p || pointShort.value || pointBusy.value) return
  pointError.value = ''
  let cardNumber: number | null = null
  if (pointNeedsCard.value) {
    cardNumber = /^\d+$/.test(pointCard.value.trim()) ? parseInt(pointCard.value.trim()) : NaN
    if (!Number.isInteger(cardNumber) || cardNumber < 1) { pointError.value = 'Indiquez le numéro de la carte Compétence acquise'; return }
    if (character.traitCards.some(c => c.number === cardNumber)) { pointError.value = `${character.characterType} a déjà la carte ${cardNumber}`; return }
  }
  pointBusy.value = true
  try {
    const body: Record<string, number> = { [p.trait]: p.to }
    if (p.cost !== null) body.experience = character.experience - p.cost
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}`, { method: 'PUT', body })
    if (cardNumber !== null) {
      try {
        await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}/cards`, { method: 'POST', body: { trait: p.trait, number: cardNumber } })
      } catch (e: any) {
        emit('error', `${character.characterType} : le point est acquis, mais la carte ${cardNumber} n'a pas été notée (${e.data?.statusMessage || 'erreur'}). Ajoutez-la avec « + Carte ».`)
      }
    }
    point.value = null
    emit('changed')
  } catch (e: any) {
    pointError.value = e.data?.statusMessage || "Le point n'a pas été enregistré"
  } finally {
    pointBusy.value = false
  }
}

// ===== Cartes de caractéristique (achetables dès 2 dans la caractéristique) =====
const MIN_TRAIT_FOR_CARD = 2
const cardForm = ref({ trait: '' as TraitKey | '', number: '' })
const cardError = ref('')

function traitShort(key: string) {
  return TRAITS.find(t => t.key === key)?.short ?? key
}
function traitName(key: string) {
  return TRAITS.find(t => t.key === key)?.label ?? key
}

function buyableTraits(character: Character) {
  return TRAITS.filter(t => character[t.key] >= MIN_TRAIT_FOR_CARD)
}

function openCardForm(character: Character) {
  cardFormFor.value = character.id
  cardForm.value = { trait: buyableTraits(character)[0]?.key ?? '', number: '' }
  cardError.value = ''
}

async function addCard(character: Character) {
  cardError.value = ''
  const number = parseInt(cardForm.value.number.trim())
  if (!cardForm.value.trait || !Number.isInteger(number) || number < 1) {
    cardError.value = 'Choisissez la caractéristique et le numéro'
    return
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}/cards`, {
      method: 'POST',
      body: { trait: cardForm.value.trait, number }
    })
    cardFormFor.value = null
    emit('changed')
  } catch (e: any) {
    cardError.value = e.data?.statusMessage || "Erreur lors de l'ajout de la carte"
  }
}

async function deleteCard(character: Character, card: TraitCard) {
  if (!await ask({ title: `Retirer la carte ${card.number} (${traitShort(card.trait)}) de ${character.characterType} ?`, confirm: 'Retirer la carte' })) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}/cards/${card.id}`, { method: 'DELETE' })
    emit('changed')
  } catch (e) {
    console.error('Erreur suppression carte:', e)
  }
}

function getCharacterColor(type: string) {
  return findCharacter(props.game, type)?.color ?? 'from-stone-600 to-stone-800'
}
</script>

<template>
  <div
      class="relative bg-gradient-to-br rounded-xl p-4 border border-white/10"
      :class="getCharacterColor(char.characterType)"
  >
    <!-- Delete button -->
    <button
        v-if="canDelete"
        @click="emit('delete')"
        class="absolute top-2 right-2 p-1 text-white/70 hover:text-red-400 hover:bg-black/20 rounded transition-colors min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
        title="Supprimer"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </button>

    <!-- Character info -->
    <div class="mb-3 pr-6">
      <h3 class="font-bold text-white text-lg">{{ char.characterType }}</h3>
      <!-- États déduits des compteurs, et « a passé » -->
      <p v-if="auto('states') || auto('actions')" class="flex flex-wrap gap-1">
        <template v-if="auto('states')">
          <span v-for="s in characterStates(char as any)" :key="s.key" class="inline-flex items-center gap-1 px-1.5 rounded-full border border-white/70 bg-black/40 text-xs font-semibold text-white/90" :title="s.hint"><span aria-hidden="true">!</span>{{ s.label }}</span>
        </template>
        <span v-if="auto('actions') && (char as any).passed" class="px-1.5 rounded border border-white/70 bg-black/50 text-xs font-bold uppercase text-white" title="Plus d'action avant demain">A passé</span>
      </p>
      <input
          v-if="editingPlayer === char.id"
          v-model="playerDraft"
          type="text"
          class="w-full min-h-[44px] px-2 bg-black/30 border border-white/30 rounded text-white focus:outline-none focus:border-amber-400"
          @keyup.enter="savePlayerName(char)"
          @keyup.esc="editingPlayer = null"
          @blur="savePlayerName(char)"
      />
      <button
          v-else
          type="button"
          class="min-h-[44px] min-w-[44px] -my-2 flex items-center justify-start gap-1 text-white/70 hover:text-white text-sm"
          title="Modifier le nom du joueur"
          @click="startEditPlayer(char)"
      >
        {{ char.playerName }} <span class="text-white/70">✎</span>
      </button>
    </div>

    <!-- Stats -->
    <div class="space-y-2 mb-3">
      <div class="flex items-center justify-between bg-black/20 rounded pl-2">
        <span class="flex items-center gap-1.5"><StatIcon name="energy" label="Énergie" :size="28" /></span>
        <div class="flex items-center gap-1">
          <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded" :aria-label="`Moins de Énergie pour ${char.characterType}`" @click="updateCharacterStat(char, 'energy', -1)">−</button>
          <span v-if="energyBase(char) === null" class="min-w-6 text-center font-bold text-yellow-300">{{ char.energy }}</span>
          <!-- Avec une piste : la valeur sur la base, et à part ce qui est du bonus (les cases au-dessus de la base) -->
          <span v-else class="text-center font-bold text-yellow-300" :title="`Base ${energyBase(char)}, bonus possible jusqu'à +${trackLimit(char.tracks, 'energy')! - energyBase(char)!}`">{{ Math.min(char.energy, energyBase(char)!) }}<span class="text-xs font-normal text-white/60">/{{ energyBase(char) }}</span><span v-if="char.energy > energyBase(char)!" class="ml-1 px-1 rounded bg-black/40 text-xs font-semibold text-white">bonus +{{ char.energy - energyBase(char)! }}</span></span>
          <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded" :aria-label="`Plus de Énergie pour ${char.characterType}`" @click="updateCharacterStat(char, 'energy', 1)">+</button>
        </div>
      </div>
      <div class="flex items-center justify-between bg-black/20 rounded pl-2">
        <span class="flex items-center gap-1.5"><StatIcon name="health" label="Santé" :size="28" /></span>
        <div class="flex items-center gap-1">
          <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded" :aria-label="`Moins de Santé pour ${char.characterType}`" @click="updateCharacterStat(char, 'health', -1)">−</button>
          <span class="min-w-6 text-center font-bold text-red-300">{{ char.health }}<span v-if="trackLimit(char.tracks, 'health') !== null" class="text-xs font-normal text-white/60">/{{ trackLimit(char.tracks, 'health') }}</span></span>
          <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded" :aria-label="`Plus de Santé pour ${char.characterType}`" @click="updateCharacterStat(char, 'health', 1)">+</button>
        </div>
      </div>
      <div class="flex items-center justify-between bg-black/20 rounded pl-2">
        <span class="flex items-center gap-1.5"><StatIcon name="terror" label="Terreur" :size="28" /></span>
        <div class="flex items-center gap-1">
          <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded" :aria-label="`Moins de Terreur pour ${char.characterType}`" @click="updateCharacterStat(char, 'terror', -1)">−</button>
          <span class="min-w-6 text-center font-bold text-purple-300">{{ char.terror }}<span v-if="trackLimit(char.tracks, 'terror') !== null" class="text-xs font-normal text-white/60">/{{ trackLimit(char.tracks, 'terror') }}</span></span>
          <button type="button" class="w-11 h-11 flex items-center justify-center text-xl text-white bg-black/30 hover:bg-black/50 rounded" :aria-label="`Plus de Terreur pour ${char.characterType}`" @click="updateCharacterStat(char, 'terror', 1)">+</button>
        </div>
      </div>
    </div>

    <!-- Actions de la journée -->
    <div v-if="auto('actions')" class="flex gap-1 mb-3">
      <button type="button" class="flex-1 min-h-[44px] px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white disabled:opacity-40" :disabled="(char as any).passed || char.energy < 1" title="Action Exploration : 1 énergie" @click="act(char, 'explore')">Explorer : −1 énergie</button>
      <button v-if="!(char as any).passed" type="button" class="flex-1 min-h-[44px] px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white" title="Plus d'action avant demain" @click="act(char, 'pass')">Passer</button>
      <button v-else type="button" class="flex-1 min-h-[44px] px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white" title="Annuler le « passé »" @click="act(char, 'unpass')">Reprendre</button>
    </div>
    <button v-if="auto('exp')" type="button" class="w-full min-h-[44px] mb-3 px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white disabled:opacity-40" :disabled="char.experience < DECK_CARD_COST" title="Ajouter une carte Combat ou Diplomatie à un paquet" @click="buyDeckCard(char)">Nouvelle carte de paquet : −{{ DECK_CARD_COST }} Exp</button>

    <!-- Caractéristiques (Tainted Grail) -->
    <div v-if="showTraits" class="grid grid-cols-1 gap-1 mb-1">
      <CounterStepper v-for="t in TRAITS" :key="t.key" :icon="gameIcon(t.key)" :stat-key="t.key" :label="t.label" :who="char.characterType" @step="(d: number) => updateCharacterStat(char, t.key, d)">{{ char[t.key] }}</CounterStepper>
    </div>

    <!-- Cartes de caractéristique -->
    <div v-if="showTraits" class="mb-2 text-xs">
      <div class="flex flex-wrap items-center gap-1">
        <span class="text-white/70 mr-1">Cartes :</span>
        <span v-if="!char.traitCards.length" class="text-white/70">aucune</span>
        <button
            v-for="card in char.traitCards"
            :key="card.id"
            type="button"
            class="px-2 bg-black/30 rounded text-white hover:bg-red-900/60 min-h-[44px]"
            :title="`Retirer la carte ${card.number}`"
            @click="deleteCard(char, card)"
        ><span class="inline-flex items-center gap-1"><StatIcon :name="card.trait" :label="traitName(card.trait)" :size="22" />{{ card.number }}</span></button>
        <button
            v-if="cardFormFor !== char.id"
            type="button"
            class="px-2 border border-white/30 rounded text-white/80 hover:bg-black/30 min-h-[44px]"
            @click="openCardForm(char)"
        >+ Carte</button>
      </div>
      <div v-if="cardFormFor === char.id" class="mt-2 bg-black/30 rounded p-2 space-y-2">
        <p v-if="!buyableTraits(char).length" class="text-white/70">
          Il faut au moins {{ MIN_TRAIT_FOR_CARD }} dans une caractéristique pour acheter une carte.
        </p>
        <div v-else class="flex gap-1">
          <select
              v-model="cardForm.trait"
              class="flex-1 min-w-0 min-h-[44px] px-1 bg-black/40 border border-white/30 rounded text-white"
          >
            <option v-for="t in buyableTraits(char)" :key="t.key" :value="t.key">{{ t.label }}</option>
          </select>
          <input
              v-model="cardForm.number"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
              class="w-16 min-h-[44px] text-center bg-black/40 border border-white/30 rounded text-white"
              @keyup.enter="addCard(char)"
          />
          <button type="button" class="min-h-[44px] px-3 bg-amber-600 hover:bg-amber-500 rounded font-semibold" @click="addCard(char)">OK</button>
        </div>
        <p v-if="cardError" class="text-red-300">{{ cardError }}</p>
        <button type="button" class="text-white/60 hover:text-white" @click="cardFormFor = null">Fermer</button>
      </div>
    </div>

    <!-- Resources (selon le jeu) -->
    <div class="grid grid-cols-1 gap-1">
      <CounterStepper v-for="res in game.resources" :key="res.key" :stat-key="res.key" :label="res.label" :who="char.characterType" @step="(d: number) => updateCharacterStat(char, res.key, d)">{{ char[res.key] }}</CounterStepper>
    </div>

    <!-- Location -->
    <div class="mt-2 flex items-center justify-between bg-black/20 rounded px-2 py-1">
      <span class="text-xs text-white/70 flex items-center gap-1">
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        </svg>
        Lieu
      </span>
      <input
          :value="char.locationNumber || ''"
          type="number"
          min="1"
          placeholder="-"
          class="w-16 min-h-[44px] text-center text-base bg-black/30 border border-white/20 rounded px-1 text-amber-300 focus:outline-none focus:border-amber-500"
          :aria-label="`Lieu de ${char.characterType}`"
          @change="updateCharacterLocation(char, $event)"
      />
    </div>

    <!-- Achat d'un point de caractéristique : ce qui se passe, ce que ça coûte, la carte acquise -->
    <Teleport to="body">
      <div v-if="point" class="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="point-title" @click.self="point = null">
        <form class="w-full max-w-md p-5 bg-stone-800 border border-stone-600 rounded-2xl text-white" @submit.prevent="confirmPoint">
          <h2 id="point-title" class="text-xl font-bold text-amber-400">{{ char.characterType }} : +1 en {{ point.label }}</h2>
          <p class="mt-3 text-lg">{{ point.label }} passe de <strong>{{ point.from }}</strong> à <strong>{{ point.to }}</strong>.</p>
          <p v-if="point.cost !== null" class="mt-2">
            Coût : <strong>{{ point.cost }} points d'expérience</strong>.
            {{ char.characterType }} en a {{ char.experience }}<template v-if="!pointShort"> : il lui en restera {{ char.experience - point.cost }}.</template><template v-else>.</template>
          </p>
          <p v-else class="mt-2 text-stone-300">L'expérience n'est pas décomptée par l'appli pour cette campagne : payez le coût à la table.</p>
          <p v-if="pointShort" class="mt-2 p-2 rounded-lg border border-red-400 bg-red-900/40" role="alert">Expérience insuffisante : ce point ne peut pas être acheté.</p>
          <div v-if="pointNeedsCard && !pointShort" class="mt-3">
            <label for="point-card" class="block text-stone-200">Ce point donne une carte Compétence : numéro de la carte acquise</label>
            <input id="point-card" v-model="pointCard" type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°" class="mt-1 w-28 min-h-[44px] px-3 text-center text-xl bg-black/30 border border-stone-500 rounded-lg text-white focus:outline-none focus:border-amber-400" />
          </div>
          <p v-if="pointError" class="mt-2 text-red-300" role="alert">{{ pointError }}</p>
          <div class="mt-5 flex gap-3">
            <button type="button" class="flex-1 min-h-[48px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="point = null">Annuler</button>
            <button v-if="!pointShort" type="submit" class="flex-1 min-h-[48px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold disabled:opacity-50" :disabled="pointBusy">
              {{ point.cost !== null ? `Payer ${point.cost} Exp et gagner le point` : 'Gagner le point' }}
            </button>
          </div>
        </form>
      </div>
    </Teleport>
  </div>
</template>
