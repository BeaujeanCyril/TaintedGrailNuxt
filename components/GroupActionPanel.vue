<script setup lang="ts">
// Action d'un personnage ou d'un groupe, et dons entre personnages (livret p. 8 à 11).
// Tout ce qui touche aux ressources passe par ici quand les joueurs ne tiennent plus de fiche papier :
// explorer, voyager, payer une action de lieu ou de personnage, payer pour un autre, donner.
import { COST_KEYS, COST_LABELS, GIFT_KEYS, defaultExplorePayer, planCharacterAction, planExploreOnce, planGroupAction, planSharedAction, type CostKey, type GiftKey } from '~/utils/rules/group'
import { DIRECTIONS } from '~/utils/directions'
import { resolveLocation } from '~/utils/games'

interface Char {
  id: number; characterType: string; locationNumber: number | null; passed?: boolean
  energy: number; health: number; food: number; wealth: number; magic: number; terror: number
}
const props = defineProps<{
  campaignId: number
  characters: Char[]
  tiles?: { number: number; x: number; y: number }[]           // plateau : destinations de voyage
  replacements?: { fromNumber: number; toNumber: number }[]
  locationNames?: Record<number, { name: string }>
  initial?: { members: number[]; cost: Partial<Record<CostKey, number>> } | null // action préparée ailleurs (coût d'un menhir)
  blockPassed?: boolean // levier « Actions » : celui qui a passé n'agit plus
  energyCap?: boolean   // levier : l'énergie suit la santé quand elle baisse
  exploreOnce?: boolean // règle maison : explorer en groupe coûte 1 énergie en tout
}>()
const emit = defineEmits<{ changed: []; close: [] }>()

const tab = ref<'action' | 'gift'>('action')
const error = ref('')
const done = ref('')
const busy = ref(false)
const place = (c: Char) => (c.locationNumber === null ? null : resolveLocation(c.locationNumber, props.replacements ?? []))
const placeName = (n: number | null) => (n === null ? 'hors du plateau' : `lieu ${n}${props.locationNames?.[n] ? ` · ${props.locationNames[n].name}` : ''}`)

// ----- Action -----
const members = ref<number[]>([])
const kind = ref<'explore' | 'travel' | 'other' | 'character'>('explore')
// Action du plateau Personnage : à qui elle appartient (il paie lui-même au moins 1 énergie)
const actor = ref<number | null>(null)
const typed = computed(() => kind.value === 'other' || kind.value === 'character') // coût à saisir
const to = ref<number | null>(null)
const cost = reactive<Record<CostKey, number>>({ energy: 0, health: 0, food: 0, wealth: 0, magic: 0, terror: 0 })
const payers = reactive<Record<number, number>>({})
// Coût saisi à plusieurs : payé une seule fois et réparti (action de lieu, livret p. 9), ou payé par chacun
const split = ref<'once' | 'each'>(props.initial ? 'each' : 'once')
const shares = reactive<Record<number, Record<CostKey, number>>>({})
const once = computed(() => group.value.length > 1 && (kind.value === 'character' || (kind.value === 'other' && split.value === 'once')))
// Règle maison : un groupe qui explore paie 1 énergie en tout, par un seul membre (le plus fourni par défaut)
const exploreShared = computed(() => !!props.exploreOnce && kind.value === 'explore' && group.value.length > 1)
const explorePick = ref<number | null>(null)
const explorePayer = computed(() => (group.value.some(c => c.id === explorePick.value) ? explorePick.value : defaultExplorePayer(group.value)))
const explorePayerName = computed(() => group.value.find(c => c.id === explorePayer.value)?.characterType ?? '')
const owner = computed(() => (group.value.some(c => c.id === actor.value) ? actor.value : group.value[0]?.id ?? null))
const usedKeys = computed(() => COST_KEYS.filter(k => num(cost[k]) > 0))
const noShare = () => ({ energy: 0, health: 0, food: 0, wealth: 0, magic: 0, terror: 0 })
const shareOf = (id: number) => shares[id] ?? noShare()
// Un champ vidé vaut 0
const num = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : 0)
const clean = (c: Record<CostKey, number>) => Object.fromEntries(COST_KEYS.map(k => [k, num(c[k])])) as Record<CostKey, number>
const group = computed(() => props.characters.filter(c => members.value.includes(c.id)))
// On ne peut joindre que des personnages du même lieu que le premier choisi
if (props.initial) {
  members.value = [...props.initial.members]
  kind.value = 'other'
  Object.assign(cost, props.initial.cost)
  for (const id of members.value) shares[id] = noShare()
}
const groupPlace = computed(() => (group.value.length ? place(group.value[0]) : undefined))
const canJoin = (c: Char) => groupPlace.value === undefined || place(c) === groupPlace.value
function toggle(c: Char) {
  members.value = members.value.includes(c.id) ? members.value.filter(id => id !== c.id) : [...members.value, c.id]
  shares[c.id] ??= noShare()
  for (const id of Object.keys(payers)) if (!members.value.includes(Number(id)) || !members.value.includes(payers[Number(id)])) delete payers[Number(id)]
  to.value = null
}
// Lieux voisins (sans diagonale) du lieu du groupe ; le serveur vérifie la clé de direction
const destinations = computed(() => {
  const here = props.tiles?.find(t => t.number === groupPlace.value)
  // Pions pas encore sur le plateau : on les pose où l'on veut, sans coût
  if (!here) return group.value.length ? (props.tiles ?? []).map(t => ({ number: t.number, side: 'Poser' })) : []
  return DIRECTIONS.flatMap((d) => {
    const t = props.tiles!.find(n => n.x === here.x + d.dx && n.y === here.y + d.dy)
    return t ? [{ number: t.number, side: d.label }] : []
  })
})
const actualCost = computed<Partial<Record<CostKey, number>>>(() => (typed.value ? clean(cost) : { energy: 1 }))
// Part de chacun, limitée aux ressources qui ont encore un coût
const cleanShares = computed(() => Object.fromEntries(group.value.map((c) => {
  const own = clean(shareOf(c.id))
  for (const k of COST_KEYS) if (!actualCost.value[k]) own[k] = 0
  return [c.id, own]
})))
const sheet = computed(() => group.value.map(c => ({ id: c.id, name: c.characterType, energy: c.energy, health: c.health, food: c.food, wealth: c.wealth, magic: c.magic, terror: c.terror })))
const plan = computed(() => (exploreShared.value
  ? planExploreOnce(sheet.value, explorePayer.value)
  : kind.value === 'character'
  ? planCharacterAction(sheet.value, actualCost.value, cleanShares.value, owner.value ?? -1)
  : once.value
    ? planSharedAction(sheet.value, actualCost.value, cleanShares.value)
    : planGroupAction(sheet.value, actualCost.value, payers)))
const summary = computed(() => COST_KEYS.filter(k => actualCost.value[k]).map(k => `${actualCost.value[k]} ${COST_LABELS[k]}`).join(', ') || 'rien')
// Mêmes grandeurs, montrées par leur pictogramme (le texte `summary` sert aux messages)
const summaryParts = computed(() => COST_KEYS.filter(k => actualCost.value[k]).map(k => ({ k, n: actualCost.value[k] })))
// Nom d'une grandeur dans un état (et non un coût) : la terreur y est « Terreur », pas « Terreur gagnée »
const STAT_NAMES: Record<CostKey, string> = { ...COST_LABELS, terror: 'Terreur' }
const MEMBER_STAT_KEYS = ['energy', 'health', 'food', 'wealth', 'magic'] as const
const ready = computed(() => plan.value.ok && (kind.value !== 'travel' || to.value !== null))

async function send(run: () => Promise<unknown>, message: string) {
  error.value = ''
  done.value = ''
  busy.value = true
  try {
    await run()
    done.value = message
    // Formulaire remis à zéro : un second tap ne repaie pas
    members.value = []
    to.value = null
    for (const k of COST_KEYS) cost[k] = 0
    for (const id of Object.keys(shares)) delete shares[Number(id)]
    for (const id of Object.keys(payers)) delete payers[Number(id)]
    gift.amount = 1
    explorePick.value = null
    emit('changed')
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? "L'opération a échoué"
  } finally {
    busy.value = false
  }
}
function act() {
  const names = group.value.map(c => c.characterType).join(', ')
  return send(() => $fetch(`/api/campaigns/${props.campaignId}/group-action`, {
    method: 'POST',
    body: {
      members: members.value, kind: kind.value, to: to.value, cost: actualCost.value, payers: { ...payers },
      ...(kind.value === 'character' ? { actor: owner.value } : {}),
      ...(exploreShared.value ? { payer: explorePayer.value } : {}),
      ...(once.value ? { shares: cleanShares.value } : {})
    }
  }), exploreShared.value ? `Exploration de ${names} : 1 Énergie en tout, payée par ${explorePayerName.value} (règle maison).` : once.value ? `Action payée une fois par ${names} : ${summary.value} en tout.` : `Action payée par ${names} : ${summary.value} chacun.`)
}

// ----- Don -----
const gift = reactive<{ from: number | null; to: number | null; resource: GiftKey; amount: number }>({ from: null, to: null, resource: 'food', amount: 1 })
const giver = computed(() => props.characters.find(c => c.id === gift.from))
const takers = computed(() => (giver.value ? props.characters.filter(c => c.id !== giver.value!.id && place(c) === place(giver.value!)) : []))
const giftReady = computed(() => !!giver.value && takers.value.some(c => c.id === gift.to) && gift.amount >= 1 && giver.value[gift.resource] >= gift.amount)
function give() {
  const taker = takers.value.find(c => c.id === gift.to)!
  return send(() => $fetch(`/api/campaigns/${props.campaignId}/give`, { method: 'POST', body: { ...gift } }),
    `${giver.value!.characterType} a donné ${gift.amount} ${COST_LABELS[gift.resource]} à ${taker.characterType}.`)
}

useEscape(() => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="group-title">
      <div class="w-full max-w-xl max-h-full overflow-y-auto p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl text-white">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 id="group-title" class="text-lg font-bold text-amber-400">Actions et dons</h2>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="emit('close')">Fermer</button>
        </div>
        <div class="flex gap-2 mb-3" role="tablist">
          <button type="button" role="tab" class="flex-1 min-h-[44px] rounded-lg border-2" :class="tab === 'action' ? 'bg-amber-600 border-white underline' : 'bg-stone-700 border-transparent'" :aria-selected="tab === 'action'" @click="tab = 'action'; error = ''; done = ''">Action</button>
          <button type="button" role="tab" class="flex-1 min-h-[44px] rounded-lg border-2" :class="tab === 'gift' ? 'bg-amber-600 border-white underline' : 'bg-stone-700 border-transparent'" :aria-selected="tab === 'gift'" @click="tab = 'gift'; error = ''; done = ''">Don</button>
        </div>

        <!-- ===== Action, seul ou en groupe ===== -->
        <form v-if="tab === 'action'" @submit.prevent="act">
          <p class="text-sm text-stone-300 mb-1">Qui agit ? Un groupe, c'est un même lieu.</p>
          <div class="flex flex-col gap-2 mb-3">
            <button
                v-for="c in characters" :key="c.id" type="button"
                class="min-h-[44px] px-3 py-1 rounded-lg border-2 text-left text-sm disabled:opacity-40"
                :class="members.includes(c.id) ? 'bg-stone-600 border-white' : 'bg-stone-700 border-transparent'"
                :aria-pressed="members.includes(c.id)" :disabled="!members.includes(c.id) && (!canJoin(c) || (blockPassed && c.passed))"
                @click="toggle(c)"
            >
              <strong>{{ members.includes(c.id) ? '☑' : '☐' }} {{ c.characterType }}</strong>
              <span class="text-stone-300"> · {{ placeName(place(c)) }}</span>
              <span v-if="c.passed"> · a passé</span>
              <span v-if="!canJoin(c)"> · autre lieu que le groupe</span>
              <span class="flex flex-wrap items-center gap-x-2 text-xs text-stone-300"><span v-for="s in MEMBER_STAT_KEYS" :key="s" class="inline-flex items-center gap-0.5"><StatIcon :name="s" :label="STAT_NAMES[s]" :size="20" />{{ c[s] }}</span></span>
            </button>
          </div>

          <label for="group-kind" class="block text-sm text-stone-300 mb-1">Action</label>
          <select id="group-kind" v-model="kind" class="w-full min-h-[44px] px-2 mb-3 bg-stone-700 border border-stone-600 rounded-lg">
            <option value="explore">{{ exploreOnce ? 'Explorer : 1 énergie pour le groupe (règle maison)' : 'Explorer : 1 énergie par membre' }}</option>
            <option value="travel">Voyager : 1 énergie par membre</option>
            <option value="other">Action de lieu, menhir… : coût à saisir</option>
            <option value="character">Action du plateau Personnage : coût à saisir, au moins 1 énergie</option>
          </select>

          <div v-if="kind === 'travel'" class="mb-3">
            <p class="text-sm text-stone-300 mb-1">Destination</p>
            <p v-if="!destinations.length" class="text-sm text-stone-300">Aucun lieu voisin sur le plateau pour ce groupe.</p>
            <p v-else-if="destinations[0].side === 'Poser'" class="mb-1 text-sm text-stone-300">Ces personnages ne sont pas encore sur le plateau : les poser est gratuit.</p>
            <div class="flex flex-wrap gap-2">
              <button
                  v-for="d in destinations" :key="d.number" type="button"
                  class="min-h-[44px] px-3 rounded-lg border-2 text-sm"
                  :class="to === d.number ? 'bg-stone-600 border-white' : 'bg-stone-700 border-transparent'"
                  :aria-pressed="to === d.number" @click="to = d.number"
              >{{ d.side }} : {{ placeName(d.number) }}</button>
            </div>
          </div>

          <div v-if="typed" class="mb-3">
            <label v-if="kind === 'character' && group.length > 1" class="mb-2 flex flex-col text-sm text-stone-300">À qui est cette action ?
              <select :value="owner" class="min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg text-white" @change="actor = Number(($event.target as HTMLSelectElement).value)">
                <option v-for="c in group" :key="c.id" :value="c.id">{{ c.characterType }}</option>
              </select>
            </label>
            <div v-if="kind === 'other' && group.length > 1" class="mb-2 flex flex-col gap-1" role="radiogroup" aria-label="Façon de payer">
              <label class="min-h-[44px] flex items-center gap-2 text-sm"><input v-model="split" type="radio" value="once" class="w-5 h-5" /> Payé une seule fois, réparti entre les membres (action de lieu)</label>
              <label class="min-h-[44px] flex items-center gap-2 text-sm"><input v-model="split" type="radio" value="each" class="w-5 h-5" /> Payé par chaque membre (coût « par joueur », menhir)</label>
            </div>
            <p class="text-sm text-stone-300 mb-1">{{ once ? 'Coût total' : 'Coût par membre' }}</p>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <label v-for="k in COST_KEYS" :key="k" class="flex flex-col text-sm">
                <span class="inline-flex items-center gap-1"><StatIcon :name="k" :label="COST_LABELS[k]" :size="26" /><span v-if="k === 'terror'" class="text-xs text-stone-300">gagnée</span></span>
                <input v-model.number="cost[k]" type="number" min="0" max="20" inputmode="numeric" class="min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-white" />
              </label>
            </div>
            <p v-if="kind === 'character'" class="mt-1 text-xs text-stone-400">Le coût est payé une seule fois. Les autres membres du groupe peuvent aider, mais le propriétaire de l'action paie lui-même au moins 1 énergie.</p>
          </div>

          <!-- Payer pour un autre : énergie, magie, nourriture et richesse seulement -->
          <!-- Coût payé une fois : la part de chacun, ressource par ressource -->
          <div v-if="once && usedKeys.length" class="mb-3">
            <p class="text-sm text-stone-300 mb-1">Part de chacun (le total doit faire le coût)</p>
            <div v-for="k in usedKeys" :key="k" class="mb-2">
              <p class="text-sm font-semibold inline-flex items-center gap-1"><StatIcon :name="k" :label="COST_LABELS[k]" :size="24" /> : {{ cost[k] }} à répartir</p>
              <label v-for="c in group" :key="c.id" class="flex items-center gap-2 mb-1 text-sm">
                <span class="flex-1">{{ c.characterType }}</span>
                <input v-model.number="shares[c.id][k]" type="number" min="0" :max="cost[k]" inputmode="numeric" class="w-20 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-white" :aria-label="`Part de ${c.characterType} en ${COST_LABELS[k]}`" />
              </label>
            </div>
          </div>

          <!-- Règle maison : un seul membre paie l'exploration du groupe -->
          <div v-if="exploreShared" class="mb-3" role="radiogroup" aria-label="Qui paie l'exploration">
            <p class="text-sm text-stone-300 mb-1">Qui paie l'énergie de l'exploration ? (règle maison : 1 pour tout le groupe)</p>
            <label v-for="c in group" :key="c.id" class="min-h-[44px] px-2 mb-1 flex items-center gap-2 rounded-lg border-2 text-sm" :class="explorePayer === c.id ? 'bg-stone-600 border-white' : 'bg-stone-700 border-transparent'">
              <input type="radio" name="explore-payer" class="w-5 h-5" :value="c.id" :checked="explorePayer === c.id" @change="explorePick = c.id" />
              <span class="flex-1"><strong>{{ explorePayer === c.id ? '● ' : '' }}{{ c.characterType }}</strong> · énergie {{ c.energy }}{{ c.energy < 1 ? ' : ne peut pas payer' : '' }}</span>
            </label>
          </div>

          <div v-if="group.length > 1 && !once && !exploreShared" class="mb-3">
            <p class="text-sm text-stone-300 mb-1">Qui paie ? (la santé et la terreur restent à chacun)</p>
            <label v-for="c in group" :key="c.id" class="flex items-center gap-2 mb-1 text-sm">
              <span class="w-28 shrink-0">{{ c.characterType }}</span>
              <select :value="payers[c.id] ?? c.id" class="flex-1 min-h-[44px] px-2 bg-stone-700 border border-stone-600 rounded-lg" :aria-label="`Qui paie pour ${c.characterType}`" @change="payers[c.id] = Number(($event.target as HTMLSelectElement).value)">
                <option v-for="p in group" :key="p.id" :value="p.id">{{ p.id === c.id ? 'paie lui-même' : `payé par ${p.characterType}` }}</option>
              </select>
            </label>
          </div>

          <p v-if="group.length" class="mb-2 text-sm">Coût : <strong class="inline-flex flex-wrap items-center gap-x-2 align-middle"><template v-if="summaryParts.length"><span v-for="p in summaryParts" :key="p.k" class="inline-flex items-center gap-0.5">{{ p.n }}<StatIcon :name="p.k" :label="COST_LABELS[p.k]" :size="22" /></span></template><template v-else>rien</template></strong> {{ exploreShared ? `en tout, payé par ${explorePayerName} (règle maison)` : once ? 'en tout, une seule fois' : 'par membre' }}.</p>
          <p v-if="group.length && !plan.ok" class="mb-2 text-sm text-red-300" role="alert">{{ plan.error }}</p>
          <ul v-else-if="group.length && plan.ok" class="mb-2 text-sm text-stone-300">
            <li v-for="a in plan.after" :key="a.id">{{ a.name }} : <span v-for="s in COST_KEYS" :key="s" class="inline-flex items-center gap-0.5 mr-2 align-middle"><StatIcon :name="s" :label="STAT_NAMES[s]" :size="20" />{{ s === 'energy' && energyCap ? Math.min(a.energy, Math.max(a.health, 0)) : a[s] }}</span></li>
          </ul>
          <button type="submit" class="w-full min-h-[44px] px-4 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 rounded-lg font-semibold" :disabled="!ready || busy">Payer et faire l'action</button>
        </form>

        <!-- ===== Don ===== -->
        <form v-else @submit.prevent="give">
          <p class="text-sm text-stone-300 mb-2">Entre personnages d'un même lieu, hors rencontre : <StatIcon name="food" label="Nourriture" :size="20" /> <StatIcon name="wealth" label="Richesse" :size="20" />. Les cartes Objet et Secret s'échangent aussi, à la main.</p>
          <label for="gift-from" class="block text-sm text-stone-300">Qui donne</label>
          <select id="gift-from" v-model="gift.from" class="w-full min-h-[44px] px-2 mb-2 bg-stone-700 border border-stone-600 rounded-lg" @change="gift.to = null">
            <option :value="null" disabled>Choisir</option>
            <option v-for="c in characters" :key="c.id" :value="c.id">{{ c.characterType }} ({{ placeName(place(c)) }}) : {{ c.food }} nourriture, {{ c.wealth }} richesse</option>
          </select>
          <label for="gift-to" class="block text-sm text-stone-300">À qui</label>
          <select id="gift-to" v-model="gift.to" class="w-full min-h-[44px] px-2 mb-2 bg-stone-700 border border-stone-600 rounded-lg" :disabled="!giver">
            <option :value="null" disabled>{{ giver && !takers.length ? 'Personne dans le même lieu' : 'Choisir' }}</option>
            <option v-for="c in takers" :key="c.id" :value="c.id">{{ c.characterType }}</option>
          </select>
          <div class="flex gap-2 mb-3">
            <div class="flex-1 flex flex-col text-sm text-stone-300" role="radiogroup" aria-label="Quoi">Quoi
              <div class="flex gap-2">
                <button v-for="k in GIFT_KEYS" :key="k" type="button" role="radio" :aria-checked="gift.resource === k" class="flex-1 min-h-[44px] px-2 inline-flex items-center justify-center rounded-lg border-2" :class="gift.resource === k ? 'bg-stone-600 border-white' : 'bg-stone-700 border-transparent'" @click="gift.resource = k"><StatIcon :name="k" :label="COST_LABELS[k]" :size="28" /></button>
              </div>
            </div>
            <label class="w-24 flex flex-col text-sm text-stone-300">Combien
              <input v-model.number="gift.amount" type="number" min="1" :max="giver ? giver[gift.resource] : 20" inputmode="numeric" class="min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-white" />
            </label>
          </div>
          <p v-if="giver && giver[gift.resource] < gift.amount" class="mb-2 text-sm text-red-300" role="alert">{{ giver.characterType }} n'en a que {{ giver[gift.resource] }}.</p>
          <button type="submit" class="w-full min-h-[44px] px-4 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 rounded-lg font-semibold" :disabled="!giftReady || busy">Donner</button>
        </form>

        <p v-if="error" class="mt-2 p-2 rounded-lg border border-red-400 bg-red-900/40 text-sm" role="alert">Refusé : {{ error }}</p>
        <p v-if="done" class="mt-2 p-2 rounded-lg border border-stone-400 bg-stone-700 text-sm" role="status">Fait : {{ done }}</p>
      </div>
    </div>
  </Teleport>
</template>
