<script setup lang="ts">
import { GUARDIAN_FACE_LABELS } from '~/utils/rules/day'
import { renderGameText } from '~/utils/gameText'
import { planMeals } from '~/utils/rules/meals'
// Fin de journée : le crépuscule (repos, énergie, rêves) puis l'aube (menhirs, Wyrd), dans l'ordre
// du livret. Chaque étape montre d'abord ce qui va changer ; rien n'est écrit avant « Valider ».
// Les règles sont dans utils/rules/day.ts, appliquées par le serveur (server/utils/day.ts).
// Affiché seulement dans les jeux dont dayCycle est renseigné (utils/games.ts).
interface Change { from: number; to: number }
interface DuskReport {
  characters: { id: number; name: string; ate: boolean; payer: { id: number; name: string } | null; eatUseful: boolean; exhausted: boolean; energy: Change; health: Change; terror: Change; food: Change }[]
  dreams: { number: number; name: string; dream: { text: string | null; readers: string[] } | null; nightmare: { text: string | null; readers: string[] } | null }[]
  reminders: string[]
}
interface DawnReport {
  menhirs: { id: number; location: number | null; from: number; to: number | null; extinguished: boolean }[]
  characters: { id: number; name: string; health: Change; terror: Change; energy?: Change; from: number; movedTo: number | null }[]
  timeDials?: { id: number; label: string; from: number; to: number | null }[]
  freedActions?: number
  guardians?: { id: number; name: string | null; pending?: boolean; from: number; face?: string; to?: number | null; encounter?: string[] }[]
  noMenhirLeft: boolean
  reminders: string[]
}
const FACES: Record<string, string> = Object.fromEntries(Object.entries(GUARDIAN_FACE_LABELS).map(([k, f]) => [k, `${f.mark}, ${f.meaning}`]))

// phase : 'dusk' quand le crépuscule de cette journée est déjà validé (il reste l'aube)
const props = defineProps<{ campaignId: number; phase?: string }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const step = ref<'dusk' | 'dawn' | 'done'>(props.phase === 'dusk' ? 'dawn' : 'dusk')
// Cochés d'office : ceux à qui manger rapporte quelque chose (le serveur le dit au premier aperçu)
const eaters = ref<number[]>([])
// Qui paie la nourriture de qui : mangeur -> payeur ; absent = il paie lui-même (choix stratégique de la table)
const payers = ref<Record<number, number>>({})
const dusk = ref<DuskReport | null>(null)
const dawn = ref<DawnReport | null>(null)
const busy = ref(false)
const error = ref('')

async function call<T>(path: string, body: Record<string, unknown>): Promise<T | null> {
  busy.value = true
  error.value = ''
  try {
    return await $fetch<T>(`/api/campaigns/${props.campaignId}/day/${path}`, { method: 'POST', body })
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? e?.statusMessage ?? "L'opération a échoué"
    return null
  } finally {
    busy.value = false
  }
}
async function previewDusk() {
  // Répartition impossible : inutile d'interroger le serveur, qui la refuserait. On garde le dernier aperçu valide
  // (la liste ne doit jamais disparaître) et l'écran explique le blocage.
  if (mealBlock.value.length) return
  const next = await call<DuskReport>('dusk', { eaters: eaters.value, payers: payers.value, dryRun: true })
  if (next) dusk.value = next
}
async function applyDusk() {
  if (mealBlock.value.length) return
  const done = await call<DuskReport>('dusk', { eaters: eaters.value, payers: payers.value })
  if (!done) return
  dusk.value = done
  emit('changed')
  step.value = 'dawn'
  dawn.value = await call<DawnReport>('dawn', { dryRun: true })
}
async function applyDawn() {
  const done = await call<DawnReport>('dawn', {})
  if (!done) return
  dawn.value = done
  emit('changed')
  step.value = 'done'
}
// L'aperçu suit les cases « mange », une fois le premier aperçu fait
const ready = ref(false)
watch([eaters, payers], () => { if (ready.value && step.value === 'dusk') previewDusk() }, { deep: true })

// Nourriture que chacun a au crépuscule (avant tout repas), pour proposer les payeurs possibles
const stock = (id: number) => dusk.value?.characters.find(x => x.id === id)?.food.from ?? 0
const payerOf = (id: number) => payers.value[id] ?? id
// Même règle que le serveur (utils/rules/meals.ts) : un payeur ne peut pas payer plus de repas qu'il n'a de nourriture
const mealBlock = computed(() => {
  const chars = (dusk.value?.characters ?? []).map(c => ({ id: c.id, name: c.name, food: c.food.from }))
  const plan = planMeals(chars, eaters.value, payers.value)
  return plan.ok ? [] : plan.problems
})
const sentence = (q: { payerName: string; owed: number; food: number; eaterNames: string[] }) =>
  `${q.payerName} doit payer ${q.owed} nourriture${q.owed > 1 ? 's' : ''} pour ${q.eaterNames.join(', ')} mais ${q.food < 1 ? "n'en a plus" : `n'en a que ${q.food}`} (il en manque ${q.owed - q.food}). Choisissez un autre payeur ou décochez un mangeur.`
// Nourriture déjà promise par un payeur, hors le mangeur `except`
function promised(payerId: number, except: number) {
  return eaters.value.filter(e => e !== except && payerOf(e) === payerId).length
}
function setPayer(eaterId: number, payerId: number) {
  const next = { ...payers.value }
  if (payerId === eaterId) delete next[eaterId]
  else next[eaterId] = payerId
  payers.value = next
}
// Un mangeur sans nourriture propre : on propose d'office un autre qui en a assez
function proposePayer(eaterId: number) {
  if (stock(eaterId) >= 1 || payers.value[eaterId] !== undefined) return
  const other = dusk.value?.characters.find(x => x.id !== eaterId && stock(x.id) - promised(x.id, eaterId) >= 1)
  if (other) setPayer(eaterId, other.id)
}
function onEat(eaterId: number, checked: boolean) {
  if (checked) proposePayer(eaterId)
}
onMounted(async () => {
  if (step.value === 'dawn') {
    dawn.value = await call<DawnReport>('dawn', { dryRun: true })
    return
  }
  await previewDusk()
  const useful = (dusk.value?.characters ?? []).filter(c => c.eatUseful && c.food.from >= 1).map(c => c.id)
  if (useful.length) {
    eaters.value = useful
    await previewDusk()
  }
  ready.value = true
})

function delta(c: Change) {
  return c.from === c.to ? String(c.to) : `${c.from} → ${c.to}`
}
useEscape(() => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="day-title">
      <div class="w-full max-w-lg max-h-full overflow-y-auto p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl text-white">
        <p class="text-sm uppercase tracking-wide text-stone-300">Fin de journée<template v-if="step !== 'done'"> · étape {{ step === 'dusk' ? '1 sur 2' : '2 sur 2' }}</template></p>
        <h2 id="day-title" class="text-lg font-bold text-amber-400 mb-3">{{ step === 'dusk' ? 'Crépuscule' : step === 'dawn' ? 'Aube' : 'Journée terminée' }}</h2>
        <p v-if="step === 'done'" class="mb-3 p-2 rounded-lg border border-stone-400 bg-stone-700 text-sm" role="status">Aube validée : une nouvelle journée commence.</p>
        <p v-if="step === 'dawn' && phase === 'dusk' && !dusk" class="mb-3 text-sm text-stone-300">Le crépuscule de cette journée est déjà validé.</p>

        <!-- Crépuscule : qui mange, et ce que le repos change -->
        <template v-if="step === 'dusk'">
          <!-- Répartition impossible : le bouton est grisé et on dit pourquoi, tant que ça dure (pas un toast). En tête de liste : visible sans défiler. -->
          <div v-if="mealBlock.length" id="meal-block" class="sticky top-0 z-10 mb-3 p-3 rounded-lg border-2 border-white bg-stone-900 text-sm space-y-2" role="alert">
            <p class="inline-flex items-center gap-1 font-bold"><StatIcon name="food" label="Nourriture" />Validation impossible : pas assez de nourriture</p>
            <p v-for="q in mealBlock" :key="q.payerId">{{ sentence(q) }}</p>
          </div>
          <ul v-if="dusk" class="space-y-2 mb-3">
            <li v-for="c in dusk.characters" :key="c.id" class="p-2 rounded-lg bg-stone-900/60 border border-stone-700">
              <label class="flex items-center gap-3 min-h-[44px]">
                <input v-model="eaters" type="checkbox" :value="c.id" class="w-6 h-6" @change="onEat(c.id, ($event.target as HTMLInputElement).checked)" />
                <span class="font-semibold">{{ c.name }}</span>
                <span class="text-sm text-stone-300">{{ c.food.from < 1 && payerOf(c.id) === c.id ? 'pas de nourriture : choisissez qui paie' : c.eatUseful ? 'mange 1 nourriture' : "mange 1 nourriture (n'y gagnerait rien)" }}</span>
              </label>
              <!-- Qui paie cette nourriture : soi-même par défaut, ou un autre personnage (répartition stratégique) -->
              <div v-if="eaters.includes(c.id)" class="mb-1 flex flex-wrap items-center gap-2" role="radiogroup" :aria-label="`Qui paie la nourriture de ${c.name}`">
                <span class="inline-flex items-center gap-1 text-sm text-stone-300"><StatIcon name="food" label="Nourriture" />payée par</span>
                <button
                    v-for="p in dusk.characters" :key="p.id" type="button" role="radio"
                    :aria-checked="payerOf(c.id) === p.id"
                    :disabled="stock(p.id) < 1"
                    class="min-h-[44px] px-3 rounded-lg border-2 text-sm text-white disabled:opacity-40"
                    :class="payerOf(c.id) === p.id ? 'bg-stone-600 border-white font-bold' : 'bg-stone-700 border-transparent hover:bg-stone-600'"
                    :title="p.id === c.id ? `${c.name} mange sa propre nourriture` : `${p.name} paie la nourriture de ${c.name}`"
                    @click="setPayer(c.id, p.id)"
                >{{ payerOf(c.id) === p.id ? '✓ ' : '' }}{{ p.id === c.id ? 'Lui-même' : p.name }} <span class="inline-flex items-center gap-0.5 align-middle"><StatIcon name="food" label="Nourriture disponible" />{{ stock(p.id) }}</span></button>
              </div>
              <p class="text-sm text-stone-200">
                <span class="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span class="inline-flex items-center gap-1"><StatIcon name="energy" label="Énergie" />{{ delta(c.energy) }}<template v-if="c.exhausted"> (épuisé)</template></span>
                  <span class="inline-flex items-center gap-1"><StatIcon name="health" label="Santé" />{{ delta(c.health) }}</span>
                  <span class="inline-flex items-center gap-1"><StatIcon name="terror" label="Terreur" />{{ delta(c.terror) }}</span>
                  <span class="inline-flex items-center gap-1"><StatIcon name="food" label="Nourriture" />{{ delta(c.food) }}</span>
                  <span v-if="c.payer && c.payer.id !== c.id" class="text-stone-300">(nourriture payée par {{ c.payer.name }})</span>
                </span>
              </p>
            </li>
          </ul>
          <div v-for="d in dusk?.dreams ?? []" :key="d.number" class="mb-3 p-2 rounded-lg border border-stone-600">
            <p class="font-semibold text-amber-300">Lieu {{ d.number }} · {{ d.name }}</p>
            <template v-if="d.dream">
              <p class="text-sm text-stone-300">Rêve, pour {{ d.dream.readers.join(', ') }}</p>
              <!-- eslint-disable-next-line vue/no-v-html : renderGameText échappe tout sauf son propre balisage -->
              <p class="text-sm" v-html="renderGameText(d.dream.text) || 'Texte absent : lisez-le dans le journal.'" />
            </template>
            <template v-if="d.nightmare">
              <p class="mt-2 text-sm text-stone-300">Cauchemar, pour {{ d.nightmare.readers.join(', ') }}</p>
              <!-- eslint-disable-next-line vue/no-v-html : renderGameText échappe tout sauf son propre balisage -->
              <p class="text-sm" v-html="renderGameText(d.nightmare.text) || 'Texte absent : lisez-le dans le journal.'" />
            </template>
          </div>
          <ul class="mb-3 list-disc pl-5 text-sm text-stone-300">
            <li v-for="r in dusk?.reminders ?? []" :key="r">{{ r }}</li>
          </ul>
          <ToastNote :message="error" @close="error = ''" />
          <p v-if="mealBlock.length" class="mb-2 text-sm font-semibold">Validation impossible : voir le message en haut de la fenêtre.</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed" :disabled="busy || !dusk || mealBlock.length > 0" :aria-disabled="mealBlock.length > 0" :aria-describedby="mealBlock.length ? 'meal-block' : undefined" @click="applyDusk">Valider le crépuscule</button>
            <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="emit('close')">Annuler</button>
          </div>
        </template>

        <!-- Aube : menhirs et Wyrd -->
        <template v-else>
          <template v-if="dawn">
            <p v-if="!dawn.menhirs.length" class="mb-2 text-sm text-stone-300">Aucun menhir actif.</p>
            <ul class="mb-3 space-y-1 text-sm">
              <li v-for="m in dawn.menhirs" :key="m.id">
                <StatIcon name="menhir" label="Menhir" />{{ m.location ? ` lieu ${m.location}` : '' }} :
                <strong v-if="m.extinguished">il s'éteint, le Wyrd recouvre les lieux qu'il éclairait</strong>
                <template v-else>cadran {{ m.from }} → {{ m.to }}<template v-if="m.to === 0"> (dernière journée)</template></template>
              </li>
            </ul>
            <ul class="mb-3 space-y-1 text-sm">
              <li v-for="c in dawn.characters" :key="c.id" class="p-2 rounded-lg border-2 border-stone-300 bg-stone-700">
                <strong>{{ c.name }} est sous le Wyrd</strong> (lieu {{ c.from }}) :
                <span class="inline-flex flex-wrap items-center gap-x-3 gap-y-1 align-middle">
                  <span class="inline-flex items-center gap-1"><StatIcon name="health" label="Santé" />{{ delta(c.health) }}</span>
                  <span class="inline-flex items-center gap-1"><StatIcon name="terror" label="Terreur" />{{ delta(c.terror) }}</span>
                  <span v-if="c.energy && c.energy.from !== c.energy.to" class="inline-flex items-center gap-1"><StatIcon name="energy" label="Énergie" />{{ delta(c.energy) }} (elle suit la santé)</span>
                </span>.
                <template v-if="c.movedTo !== null"> Déplacé vers le lieu {{ c.movedTo }}.</template>
                <template v-else> Plus aucun menhir actif : il reste sur place.</template>
              </li>
            </ul>
            <ul v-if="dawn.timeDials?.length || dawn.freedActions" class="mb-3 space-y-1 text-sm">
              <li v-for="d in dawn.timeDials ?? []" :key="d.id">
                Cadran Temps « {{ d.label }} » : <strong v-if="d.to === null">retiré du jeu</strong><template v-else>{{ d.from }} → {{ d.to }}</template>
              </li>
              <li v-if="dawn.freedActions">Actions de lieu de nouveau disponibles : {{ dawn.freedActions }}</li>
            </ul>
            <p v-for="g in dawn.guardians ?? []" :key="g.id" class="mb-3 p-2 rounded-lg border border-stone-500 text-sm">
              <template v-if="g.pending">{{ g.name || 'Gardien' }} (lieu {{ g.from }}) : le dé sera lancé à la validation.</template>
              <template v-else>
                <strong>{{ g.name || 'Gardien' }}, dé Gardien : {{ FACES[g.face ?? ''] }}.</strong>
                <template v-if="g.to === null"> Il quitte le plateau : remettez sa carte sous son paquet.</template>
                <template v-else-if="g.to === g.from"> Il reste au lieu {{ g.from }}.</template>
                <template v-else> Il va du lieu {{ g.from }} au lieu {{ g.to }}.</template>
                <strong v-if="g.encounter?.length"> Rencontre avec {{ g.encounter.join(', ') }} !</strong>
              </template>
            </p>
            <ul class="mb-3 list-disc pl-5 text-sm text-stone-300">
              <li v-for="r in dawn.reminders" :key="r">{{ r }}</li>
            </ul>
          </template>
          <ToastNote :message="error" @close="error = ''" />
          <div class="flex flex-wrap gap-2">
            <button v-if="step === 'dawn'" type="button" class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold disabled:opacity-50" :disabled="busy || !dawn" @click="applyDawn">Valider l'aube</button>
            <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" :class="step === 'done' ? 'flex-1' : ''" @click="emit('close')">{{ step === 'done' ? 'Fermer' : "Plus tard (l'aube restera à faire)" }}</button>
          </div>
        </template>
      </div>
    </div>
  </Teleport>
</template>
