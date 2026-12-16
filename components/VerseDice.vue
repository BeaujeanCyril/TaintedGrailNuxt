<script setup lang="ts">
// Aide au jet de dé d'un verset : le texte demande « Lancez un dé en ajoutant votre @Caution@ » (ou un cadran).
// Ce bloc propose le lancer (l'appli tire le dé et ajoute la caractéristique du personnage qui lance), ou la saisie
// d'un vrai dé lancé à la main, puis dit quelle issue correspond. Il s'ajoute sous la consigne, qui reste affichée
// telle quelle ; aucune issue n'est masquée ni bloquée (l'issue qui correspond est seulement mise en avant ailleurs).
// Le jet est inscrit dans l'historique de la campagne (qui, dé, ajout, total, issue) et s'y annule.
import { bandOf, diceBonus, traitLabel, type DiceResult, type DiceRoll } from '~/utils/dice'
import type { PartyMember } from '~/utils/requirements'

const props = defineProps<{
  roll: DiceRoll
  campaignId: number
  members: PartyMember[] // ceux qui lancent : les personnages présents sur le lieu, sinon tout le groupe
  noneHere: boolean // aucun personnage n'est placé sur ce lieu : le calcul porte sur tout le groupe
  location: number
  verse: number
  result: DiceResult | null
}>()
const emit = defineEmits<{ 'update:result': [value: DiceResult | null] }>()

const usesTraits = computed(() => props.roll.kind === 'd6' && props.roll.traits.length > 0)
const chosenTrait = ref<string>(props.roll.traits[0] ?? '')
const bonusOf = (m: PartyMember) => diceBonus(props.roll, m.stats, chosenTrait.value).value
// Le meilleur ajout par défaut : c'est presque toujours lui qui lance
const best = computed(() => props.members.reduce<PartyMember | null>((a, m) => (!a || bonusOf(m) > bonusOf(a) ? m : a), null))
const who = ref<number | null>(null)
const roller = computed(() => props.members.find(m => m.id === who.value) ?? best.value)
watch(() => props.members.map(m => m.id).join(','), () => { who.value = null }, { immediate: true })
const extra = ref(0)
const extraOpen = ref(props.roll.extra)
const realOpen = ref(false)
const busy = ref(false)
const error = ref('')

async function send(fixed?: number | 'grail' | 'skull') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const r = roller.value
    const body: Record<string, unknown> = {
      kind: props.roll.kind,
      context: { location: props.location, verse: props.verse, bands: props.roll.bands.map(b => ({ label: b.label, min: b.min, max: b.max, face: b.face, rest: b.rest })) }
    }
    if (props.roll.kind === 'd6') {
      if (usesTraits.value) {
        if (!r?.id) throw new Error('Aucun personnage pour lancer')
        Object.assign(body, { traits: props.roll.either ? [chosenTrait.value] : props.roll.traits, who: r.id, mult: props.roll.mult, half: props.roll.half })
      }
      if (extra.value) body.extra = extra.value
    }
    if (fixed !== undefined) body.fixed = fixed
    const got = await $fetch<{ kind: string; result: number | 'grail' | 'skull'; bonus?: { value: number; label: string; name: string }; total?: number }>(`/api/campaigns/${props.campaignId}/roll`, { method: 'POST', body })
    const d6 = props.roll.kind === 'd6'
    emit('update:result', {
      kind: props.roll.kind,
      die: d6 ? got.result as number : null,
      face: d6 ? null : got.result as 'grail' | 'skull',
      bonus: got.bonus?.value ?? 0,
      bonusLabel: got.bonus?.label ?? '',
      total: d6 ? (got.total ?? got.result as number) : null,
      roller: got.bonus && got.bonus.name !== 'Table' ? got.bonus.name : null
    })
  } catch (e) {
    error.value = (e as { statusMessage?: string; message?: string }).statusMessage || (e as Error).message || 'Le jet a échoué'
  } finally {
    busy.value = false
  }
}

const band = computed(() => (props.result ? bandOf(props.roll, props.result) : null))
const faceLabel = (f: string | null) => (f === 'skull' ? 'Crâne' : 'Graal')
const line = computed(() => {
  const r = props.result
  if (!r) return ''
  if (r.kind === 'token') return `Cadran : ${faceLabel(r.face)}`
  const add = r.bonus ? ` ${r.bonus > 0 ? '+' : '−'} ${Math.abs(r.bonus)} (${[r.bonusLabel, r.roller].filter(Boolean).join(', ')})` : ''
  return `Dé ${r.die}${add} = ${r.total}`
})
const verdict = computed(() => {
  const r = props.result
  if (!r) return ''
  if (!props.roll.bands.length) return 'Le texte n\'écrit pas de tranche pour ce jet : il dit lui-même ce que ce résultat donne.'
  if (band.value) return `✓ Issue correspondante : « ${band.value.label} » (marquée plus bas). Les autres issues restent disponibles.`
  return `Aucune tranche écrite ne couvre ce résultat : choisissez l'issue à la main.`
})
const btn = 'min-h-[44px] px-4 rounded-lg font-semibold border'
</script>

<template>
  <div class="my-3 rounded-lg border border-sky-700 bg-sky-950/40 p-3 text-stone-100">
    <p class="text-sm font-semibold">🎲 Jet demandé par le texte</p>

    <!-- Une seule rangée : qui lance, le lancer, et les deux réglages repliables (boutons à cadre) -->
    <div class="mt-2 flex flex-wrap items-end gap-2">
      <label v-if="usesTraits" class="text-sm">
        <span class="block text-stone-300">Qui lance ?</span>
        <select :value="roller?.id" class="min-h-[44px] max-w-[18rem] px-2 bg-stone-800 border border-stone-600 rounded-lg text-sm text-stone-100" @change="who = Number(($event.target as HTMLSelectElement).value)">
          <option v-for="m in members" :key="m.id" :value="m.id">{{ m.name }} (+{{ bonusOf(m) }})</option>
        </select>
      </label>
      <label v-if="usesTraits && roll.either" class="text-sm">
        <span class="block text-stone-300">Caractéristique</span>
        <select v-model="chosenTrait" class="min-h-[44px] px-2 bg-stone-800 border border-stone-600 rounded-lg text-sm text-stone-100">
          <option v-for="t in roll.traits" :key="t" :value="t">{{ traitLabel(t) }}</option>
        </select>
      </label>
      <button type="button" :class="[btn, 'bg-sky-700 hover:bg-sky-600 border-sky-400 text-white disabled:opacity-50']" :disabled="busy" @click="send()">
        {{ roll.kind === 'd6' ? (result ? '🎲 Relancer le dé' : '🎲 Lancer le dé') : (result ? '🎲 Relancer le cadran' : '🎲 Lancer le cadran (Graal ou Crâne)') }}
      </button>
      <button v-if="result" type="button" :class="[btn, 'bg-stone-700 hover:bg-stone-600 border-stone-500']" title="Efface l'aide à l'écran ; le jet reste dans l'historique, où on peut l'annuler" @click="emit('update:result', null)">Effacer le jet</button>
      <button v-if="roll.kind === 'd6'" type="button" :class="[btn, 'bg-stone-800 hover:bg-stone-700 border-stone-500 text-sm font-normal']" :aria-expanded="extraOpen" @click="extraOpen = !extraOpen">
        {{ extraOpen ? '▾' : '▸' }} Autre bonus ou malus{{ roll.extra ? ' (le texte en ajoute un)' : '' }}
      </button>
      <button type="button" :class="[btn, 'bg-stone-800 hover:bg-stone-700 border-stone-500 text-sm font-normal']" :aria-expanded="realOpen" @click="realOpen = !realOpen">
        {{ realOpen ? '▾' : '▸' }} J'ai lancé un vrai {{ roll.kind === 'd6' ? 'dé' : 'jeton' }}
      </button>
    </div>
    <p v-if="usesTraits && noneHere" class="mt-1 text-xs text-stone-300">Aucun personnage n'est placé sur ce lieu : le calcul porte sur tout le groupe.</p>
    <p v-if="usesTraits && roll.half" class="mt-1 text-xs text-stone-300">Le texte demande la moitié de la caractéristique (arrondie à l'inférieur).</p>
    <p v-if="usesTraits && roll.mult > 1" class="mt-1 text-xs text-stone-300">Le texte demande {{ roll.mult }} pour chaque point de la caractéristique.</p>

    <div v-if="roll.kind === 'd6' && extraOpen" class="mt-2">
      <p v-if="roll.extra" class="text-xs text-stone-300 mb-1">Le texte ajoute encore quelque chose que l'appli ne calcule pas : lisez-le et réglez l'ajustement ici.</p>
      <div class="flex items-center gap-2">
        <button type="button" :class="[btn, 'w-11 !px-0 bg-stone-700 border-stone-500']" aria-label="Retirer 1" @click="extra = Math.max(-20, extra - 1)">−</button>
        <span class="min-w-[3rem] text-center text-lg" aria-live="polite">{{ extra > 0 ? '+' : extra < 0 ? '−' : '' }}{{ Math.abs(extra) }}</span>
        <button type="button" :class="[btn, 'w-11 !px-0 bg-stone-700 border-stone-500']" aria-label="Ajouter 1" @click="extra = Math.min(20, extra + 1)">+</button>
      </div>
    </div>

    <div v-if="realOpen" class="mt-2">
      <p class="text-xs text-stone-300 mb-1">Saisir le résultat du vrai {{ roll.kind === 'd6' ? 'dé' : 'jeton' }} :</p>
      <div class="flex flex-wrap gap-2">
        <template v-if="roll.kind === 'd6'">
          <button v-for="n in 6" :key="n" type="button" :class="[btn, 'w-11 !px-0 bg-stone-700 hover:bg-stone-600 border-stone-500 text-lg disabled:opacity-50']" :disabled="busy" :aria-label="`Le dé a donné ${n}`" @click="send(n)">{{ n }}</button>
        </template>
        <template v-else>
          <button type="button" :class="[btn, 'bg-stone-700 hover:bg-stone-600 border-stone-500 disabled:opacity-50']" :disabled="busy" @click="send('grail')">Graal</button>
          <button type="button" :class="[btn, 'bg-stone-700 hover:bg-stone-600 border-stone-500 disabled:opacity-50']" :disabled="busy" @click="send('skull')">Crâne</button>
        </template>
      </div>
    </div>

    <div role="status" aria-live="polite">
      <p v-if="result" class="mt-2 text-lg font-bold">{{ line }}</p>
      <p v-if="result" class="mt-1 text-sm" :class="band ? 'font-semibold text-emerald-200' : 'text-stone-200'">{{ verdict }}</p>
    </div>
    <p v-if="error" class="mt-2 p-2 bg-red-900/50 border border-red-700 rounded text-red-200 text-sm">{{ error }}</p>
  </div>
</template>
