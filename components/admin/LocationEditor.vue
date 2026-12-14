<script setup lang="ts">
// Fiche d'une carte Lieu dans l'administration : nom, symboles et textes, tous modifiables.
// Les côtés (cartes voisines) se saisissent dans le tableau, pas ici.
import { getGame } from '~/utils/games'
import { locationSymbolsFor, type LocationSymbol } from '~/utils/locationSymbols'

interface FullLocation {
  number: number; name: string; symbols: LocationSymbol[]; isRule: boolean; apart: boolean
  dream: string | null; nightmare: string | null; menhirCost: string | null; image: string | null
}

const props = defineProps<{ game: string; number: number }>()
const emit = defineEmits<{ saved: [location: FullLocation]; close: [] }>()

const def = computed(() => getGame(props.game))
const symbols = computed(() => locationSymbolsFor(def.value))
// Textes de la carte, avec le nom que le jeu leur donne ; un jeu sans cauchemar n'a pas ce champ
const texts = computed(() => ([
  { key: 'menhirCost' as const, label: `Activation : ${def.value.labels.menhir}` },
  { key: 'dream' as const, label: def.value.labels.dream },
  { key: 'nightmare' as const, label: def.value.labels.nightmare }
]).filter(t => t.label))

const form = ref<{ name: string; symbols: LocationSymbol[]; isRule: boolean; apart: boolean; dream: string; nightmare: string; menhirCost: string } | null>(null)
const image = ref<string | null>(null)
const loading = ref(true)
const saving = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const l = await $fetch<FullLocation>(`/api/game-locations/${props.number}`, { query: { game: props.game } })
    image.value = l.image
    form.value = {
      name: l.name,
      symbols: [...(l.symbols ?? [])],
      isRule: !!l.isRule,
      apart: !!l.apart,
      dream: l.dream ?? '',
      nightmare: l.nightmare ?? '',
      menhirCost: l.menhirCost ?? ''
    }
  } catch (e: any) {
    error.value = e.data?.statusMessage || 'Impossible de charger la carte'
  } finally {
    loading.value = false
  }
}

function toggle(key: LocationSymbol) {
  if (!form.value) return
  const list = form.value.symbols
  form.value.symbols = list.includes(key) ? list.filter(k => k !== key) : [...list, key]
}

async function save() {
  if (!form.value) return
  saving.value = true
  error.value = ''
  try {
    const saved = await $fetch<FullLocation>(`/api/game-locations/${props.number}`, {
      method: 'PUT',
      body: { game: props.game, ...form.value }
    })
    emit('saved', saved)
  } catch (e: any) {
    error.value = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="p-4 bg-black/30 border-y border-amber-700/50">
    <p v-if="loading" class="text-stone-400">Chargement…</p>
    <form v-else-if="form" class="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)]" @submit.prevent="save">
      <img v-if="image" :src="`/content/${image}.thumb.jpg`" alt="" class="w-32 rounded-lg" />
      <div class="space-y-3 min-w-0" :class="image ? '' : 'md:col-span-2'">
        <label class="block text-sm text-stone-300">
          Nom du lieu {{ number }}
          <input v-model="form.name" type="text" required class="block w-full max-w-md min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded-lg text-white" />
        </label>

        <fieldset>
          <legend class="text-sm text-stone-300 mb-1">Symboles de la carte</legend>
          <div class="flex flex-wrap gap-2">
            <button
                v-for="s in symbols"
                :key="s.key"
                type="button"
                class="min-h-[44px] px-3 inline-flex items-center gap-2 rounded-lg border"
                :class="form.symbols.includes(s.key) ? 'bg-amber-600 border-amber-400 text-white font-semibold' : 'bg-stone-800 border-stone-600 text-stone-300'"
                :aria-pressed="form.symbols.includes(s.key)"
                @click="toggle(s.key)"
            >
              <LocationSymbolIcon :symbol="s.key" />
              {{ s.label }}
            </button>
          </div>
        </fieldset>

        <label class="min-h-[44px] flex items-center gap-2 text-sm text-stone-300">
          <input v-model="form.isRule" type="checkbox" class="w-5 h-5" />
          Ce n'est pas un lieu mais une carte de règle (elle n'apparaît pas sur la carte du jeu)
        </label>

        <label class="min-h-[44px] flex items-center gap-2 text-sm text-stone-300">
          <input v-model="form.apart" type="checkbox" class="w-5 h-5" />
          Lieu à part : il ne touche pas la carte principale (présenté séparément, avec les autres lieux à part qui lui sont liés)
        </label>

        <label v-for="t in texts" :key="t.key" class="block text-sm text-stone-300">
          {{ t.label }}
          <textarea v-model="form[t.key]" rows="4" class="block w-full px-3 py-2 bg-black/30 border border-stone-600 rounded-lg text-white text-sm" />
        </label>

        <p v-if="error" class="text-red-300" role="alert">{{ error }}</p>
        <div class="flex gap-2">
          <button type="submit" :disabled="saving" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg font-semibold">Enregistrer la carte</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="emit('close')">Fermer</button>
        </div>
      </div>
    </form>
    <p v-else class="text-red-300" role="alert">{{ error }}</p>
  </div>
</template>
