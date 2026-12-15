<script setup lang="ts">
// Report d'une récompense ou d'une perte lue sur la table (carte Rencontre, journal) : la rencontre
// se joue avec les cartes, seuls ses effets sur les compteurs sont saisis ici.
import { GAIN_KEYS, GAIN_LABELS, applyGains, type GainKey } from '~/utils/rules/reward'
import { resolveLocation } from '~/utils/games'

type Char = { id: number; characterType: string; locationNumber: number | null; tracks?: unknown } & Record<GainKey, number>
const props = defineProps<{ campaignId: number; characters: Char[]; energyCap: boolean; replacements?: { fromNumber: number; toNumber: number }[]; locationNames?: Record<number, { name: string }> }>()
const emit = defineEmits<{ changed: []; close: [] }>()

const members = ref<number[]>([])
const perCharacter = ref(false) // montants différents par personnage (butin à répartir)
const blank = () => Object.fromEntries(GAIN_KEYS.map(k => [k, 0])) as Record<GainKey, number>
const same = reactive(blank())
const own = reactive<Record<number, Record<GainKey, number>>>({})
const error = ref('')
const done = ref('')
const busy = ref(false)

const chosen = computed(() => props.characters.filter(c => members.value.includes(c.id)))
const place = (c: Char) => (c.locationNumber === null ? null : resolveLocation(c.locationNumber, props.replacements ?? []))
function toggle(c: Char) {
  members.value = members.value.includes(c.id) ? members.value.filter(id => id !== c.id) : [...members.value, c.id]
  own[c.id] ??= blank()
}
// Raccourci : tous ceux qui sont dans le même lieu que ce personnage
function sameplace(c: Char) {
  members.value = props.characters.filter(o => place(o) === place(c)).map(o => o.id)
  for (const id of members.value) own[id] ??= blank()
}
const gainsOf = (c: Char) => (perCharacter.value ? own[c.id] ?? blank() : same)
const preview = computed(() => chosen.value.map(c => ({ c, after: applyGains(c, gainsOf(c), c.tracks, props.energyCap) })))
const changed = (p: { c: Char; after: Record<GainKey, number> }) => GAIN_KEYS.filter(k => p.after[k] !== p.c[k])
const ready = computed(() => preview.value.some(p => changed(p).length))
const step = (target: Record<GainKey, number>, k: GainKey, d: number) => { target[k] = Math.max(-20, Math.min(20, (target[k] || 0) + d)) }

async function apply() {
  error.value = ''
  done.value = ''
  busy.value = true
  try {
    const gains = Object.fromEntries(chosen.value.map(c => [c.id, { ...gainsOf(c) }]))
    await $fetch(`/api/campaigns/${props.campaignId}/reward`, { method: 'POST', body: { gains } })
    done.value = `Appliqué pour ${chosen.value.map(c => c.characterType).join(', ')}.`
    Object.assign(same, blank())
    for (const id of Object.keys(own)) own[Number(id)] = blank()
    emit('changed')
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? 'Le report a échoué'
  } finally {
    busy.value = false
  }
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="reward-title">
      <form class="w-full max-w-xl max-h-full overflow-y-auto p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl text-white" @submit.prevent="apply">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 id="reward-title" class="text-lg font-bold text-amber-400">Gains et pertes</h2>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="emit('close')">Fermer</button>
        </div>

        <p class="text-sm text-stone-300 mb-1">Pour qui ?</p>
        <div class="flex flex-col gap-2 mb-3">
          <div v-for="c in characters" :key="c.id" class="flex gap-2">
            <button type="button" class="flex-1 min-h-[44px] px-3 rounded-lg border-2 text-left text-sm" :class="members.includes(c.id) ? 'bg-stone-600 border-white' : 'bg-stone-700 border-transparent'" :aria-pressed="members.includes(c.id)" @click="toggle(c)">
              <strong>{{ members.includes(c.id) ? '☑' : '☐' }} {{ c.characterType }}</strong>
              <span class="text-stone-300"> · {{ place(c) === null ? 'hors du plateau' : `lieu ${place(c)}${locationNames?.[place(c)!] ? ` · ${locationNames[place(c)!].name}` : ''}` }}</span>
            </button>
            <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm" :title="`Cocher tous ceux qui sont dans le même lieu que ${c.characterType}`" @click="sameplace(c)">+ même lieu</button>
          </div>
          <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm" @click="members = characters.map(c => c.id); characters.forEach(c => own[c.id] ??= blank())">Tout le monde</button>
        </div>

        <label class="mb-3 min-h-[44px] flex items-center gap-2 text-sm">
          <input v-model="perCharacter" type="checkbox" class="w-5 h-5" />
          Montants différents par personnage (butin à répartir)
        </label>

        <p class="text-xs text-stone-400 mb-2">« + » pour un gain, « − » pour une perte.</p>
        <template v-for="block in (perCharacter ? chosen.map(c => ({ title: c.characterType, target: own[c.id] })) : [{ title: 'Chacun reçoit', target: same }])" :key="block.title">
          <p class="text-sm font-semibold mb-1">{{ block.title }}</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
            <div v-for="k in GAIN_KEYS" :key="k" class="flex items-center gap-1 text-sm">
              <span class="flex-1">{{ GAIN_LABELS[k] }}</span>
              <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg" :aria-label="`Moins de ${GAIN_LABELS[k]} pour ${block.title}`" @click="step(block.target, k, -1)">−</button>
              <strong class="w-10 text-center text-lg">{{ block.target[k] > 0 ? `+${block.target[k]}` : block.target[k] }}</strong>
              <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg" :aria-label="`Plus de ${GAIN_LABELS[k]} pour ${block.title}`" @click="step(block.target, k, 1)">+</button>
            </div>
          </div>
        </template>

        <ul v-if="ready" class="mb-2 text-sm text-stone-200">
          <li v-for="p in preview" :key="p.c.id">
            <strong>{{ p.c.characterType }}</strong> :
            <template v-if="changed(p).length">{{ changed(p).map(k => `${GAIN_LABELS[k]} ${p.c[k]} → ${p.after[k]}`).join(', ') }}</template>
            <template v-else>rien ne change</template>
          </li>
        </ul>
        <p v-if="ready" class="mb-2 text-xs text-stone-400">Un compteur ne descend pas sous 0 et ne dépasse pas la dernière case de sa piste.</p>
        <button type="submit" class="w-full min-h-[44px] px-4 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 rounded-lg font-semibold" :disabled="!ready || busy">Appliquer</button>
        <p v-if="error" class="mt-2 p-2 rounded-lg border border-red-400 bg-red-900/40 text-sm" role="alert">Refusé : {{ error }}</p>
        <p v-if="done" class="mt-2 p-2 rounded-lg border border-stone-400 bg-stone-700 text-sm" role="status">Fait : {{ done }}</p>
      </form>
    </div>
  </Teleport>
</template>
