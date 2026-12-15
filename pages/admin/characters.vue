<script setup lang="ts">
// Administration : les plateaux Personnage (pistes d'énergie, de santé, de terreur) et les personnages
// (plateau, caractéristiques et ressources de départ). Les valeurs d'origine sont dans utils/games.ts ;
// ce qu'on enregistre ici les remplace partout (utils/roster.ts).
import { GAMES, RESOURCE_KEYS, TG_SUPPORTS, TRAITS, type ResourceKey, type TraitKey } from '~/utils/games'
import { SUPPORT_FIELDS, allCharacters, applyRoster, type Roster, type SupportField } from '~/utils/roster'

const RESOURCE_LABELS: Record<ResourceKey, string> = {
  food: 'Nourriture', wealth: 'Richesse', reputation: 'Réputation', magic: 'Magie', experience: 'Expérience', prosperity: 'Prospérité'
}

interface SupportRow { id: string; label: string; letter: string; values: Record<SupportField, number> }
interface CharacterRow {
  name: string
  tainted: boolean // personnage de Tainted Grail : il a un plateau et des caractéristiques
  anySupport: boolean // pas de plateau à lui : choisi à chaque campagne
  support: string  // '' = aucun plateau
  energy: number | null
  health: number | null
  traits: Record<TraitKey, number>
  start: Record<ResourceKey, number>
}

const supports = ref<SupportRow[]>([])
const characters = ref<CharacterRow[]>([])
const loading = ref(true)
const saving = ref(false)
const message = ref('')
const error = ref('')
const { $reloadRoster } = useNuxtApp()

// Remplit les formulaires avec les valeurs en vigueur (origine + administration)
function fill() {
  supports.value = TG_SUPPORTS.map(s => ({
    id: s.id, label: s.label, letter: s.letter,
    values: Object.fromEntries(SUPPORT_FIELDS.map(f => [f.key, s[f.key]])) as Record<SupportField, number>
  }))
  const taintedNames = new Set(GAMES.filter(g => g.hasTraits).flatMap(g => g.characters.map(c => c.name)))
  characters.value = allCharacters().map(c => ({
    name: c.name,
    tainted: taintedNames.has(c.name),
    anySupport: !!c.anySupport,
    support: c.support ?? '',
    energy: c.energy,
    health: c.health,
    traits: Object.fromEntries(TRAITS.map(t => [t.key, c.traits?.[t.key] ?? 0])) as Record<TraitKey, number>,
    start: Object.fromEntries(RESOURCE_KEYS.map(k => [k, c.start?.[k] ?? 0])) as Record<ResourceKey, number>
  }))
}

onMounted(async () => {
  try {
    applyRoster(await $fetch<Roster>('/api/roster'))
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? 'Chargement impossible'
  }
  fill()
  loading.value = false
})

const groups = computed(() => [
  { title: 'Tainted Grail', rows: characters.value.filter(c => c.tainted) },
  { title: 'Kings of Ruin', rows: characters.value.filter(c => !c.tainted) }
])
function supportOf(c: CharacterRow) {
  return supports.value.find(s => s.id === c.support) ?? null
}

// Tout est envoyé : la base garde l'état complet des formulaires
function payload(): Roster {
  return {
    supports: Object.fromEntries(supports.value.map(s => [s.id, { ...s.values }])),
    characters: Object.fromEntries(characters.value.map(c => [c.name, {
      support: c.tainted && !c.anySupport ? (c.support || null) : undefined,
      energy: c.support || c.anySupport ? undefined : c.energy,
      health: c.support || c.anySupport ? undefined : c.health,
      traits: c.tainted ? { ...c.traits } : undefined,
      start: Object.fromEntries(RESOURCE_KEYS.filter(k => c.start[k] > 0).map(k => [k, c.start[k]]))
    }]))
  }
}

async function send(body: Partial<Roster>, done: string) {
  saving.value = true
  message.value = ''
  error.value = ''
  try {
    applyRoster(await $fetch<Roster>('/api/roster', { method: 'PUT', body }))
    await $reloadRoster()
    fill()
    message.value = done
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? "L'enregistrement a échoué"
  } finally {
    saving.value = false
  }
}
const save = () => send(payload(), 'Enregistré.')
function reset() {
  if (confirm("Revenir aux valeurs d'origine pour tous les plateaux et tous les personnages ?")) send({}, "Valeurs d'origine rétablies.")
}
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <header class="bg-stone-800/50 border-b border-stone-700 py-4">
      <div class="container mx-auto px-4">
        <NuxtLink to="/admin" class="text-stone-400 hover:text-amber-400 text-sm">← Administration</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-1">Personnages</h1>
        <p class="text-stone-400 text-sm">
          Ces valeurs servent à créer un personnage et à la « Fin de journée ». Un personnage déjà en campagne garde ses compteurs.
        </p>
      </div>
    </header>

    <main class="container mx-auto px-4 py-6 pb-28">
      <p v-if="loading" class="text-stone-400">Chargement…</p>
      <template v-else>
        <!-- Plateaux -->
        <h2 class="text-xl font-bold text-amber-400 mb-1">Plateaux Personnage</h2>
        <p class="text-stone-400 text-sm mb-3">Un personnage posé sur un plateau en prend l'énergie, la santé et les seuils.</p>
        <div class="grid gap-4 md:grid-cols-2 mb-8">
          <fieldset v-for="s in supports" :key="s.id" class="p-4 bg-stone-800/60 border border-stone-700 rounded-xl">
            <legend class="px-2 font-bold">
              <span class="inline-flex items-center justify-center w-8 h-8 mr-1 rounded-full bg-stone-600 border border-white/70">{{ s.letter }}</span>
              {{ s.label }}
            </legend>
            <div class="grid grid-cols-2 gap-3">
              <label v-for="f in SUPPORT_FIELDS" :key="f.key" class="text-sm text-stone-300">
                {{ f.label }}
                <input v-model.number="s.values[f.key]" type="number" min="0" max="20" inputmode="numeric" class="field" />
              </label>
            </div>
            <p class="mt-3 text-sm text-stone-400">
              Énergie jusqu'à {{ s.values.energy + s.values.energyBonus }} avec les bonus · épuisé de 0 à {{ Math.max(s.values.exhaustedBelow - 1, 0) }} ·
              folie de {{ s.values.madFrom }} à {{ s.values.terrorMax }}
            </p>
          </fieldset>
        </div>

        <!-- Personnages -->
        <template v-for="g in groups" :key="g.title">
          <h2 class="text-xl font-bold text-amber-400 mb-3">{{ g.title }}</h2>
          <div class="grid gap-4 lg:grid-cols-2 mb-8">
            <fieldset v-for="c in g.rows" :key="c.name" class="p-4 bg-stone-800/60 border border-stone-700 rounded-xl">
              <legend class="px-2 font-bold text-lg">{{ c.name }}</legend>

              <p v-if="c.anySupport" class="text-sm text-stone-300">
                Pas de plateau à elle : on lui en choisit un libre à chaque campagne, et elle en prend l'énergie, la santé et la terreur.
              </p>
              <div v-else class="grid grid-cols-3 gap-3">
                <label v-if="c.tainted" class="text-sm text-stone-300">
                  Plateau
                  <select v-model="c.support" class="field">
                    <option value="">Aucun</option>
                    <option v-for="s in supports" :key="s.id" :value="s.id">{{ s.letter }} · {{ s.label.replace('Support ', '') }}</option>
                  </select>
                </label>
                <template v-if="supportOf(c)">
                  <p class="text-sm text-stone-300">Énergie<span class="block min-h-[44px] pt-2 text-lg text-white">{{ supportOf(c)!.values.energy }}</span></p>
                  <p class="text-sm text-stone-300">Santé<span class="block min-h-[44px] pt-2 text-lg text-white">{{ supportOf(c)!.values.health }}</span></p>
                </template>
                <template v-else>
                  <label class="text-sm text-stone-300">Énergie<input v-model.number="c.energy" type="number" min="0" max="20" inputmode="numeric" class="field" /></label>
                  <label class="text-sm text-stone-300">Santé<input v-model.number="c.health" type="number" min="0" max="20" inputmode="numeric" class="field" /></label>
                </template>
              </div>
              <p v-if="supportOf(c)" class="text-sm text-stone-400">L'énergie, la santé et la terreur viennent du plateau.</p>

              <template v-if="c.tainted">
                <h3 class="mt-4 mb-1 text-sm font-semibold uppercase tracking-wide text-stone-400">Caractéristiques de départ</h3>
                <div class="grid grid-cols-3 gap-3">
                  <label v-for="t in TRAITS" :key="t.key" class="text-sm text-stone-300">
                    {{ t.label }}
                    <input v-model.number="c.traits[t.key]" type="number" min="0" max="20" inputmode="numeric" class="field" />
                  </label>
                </div>
              </template>

              <h3 class="mt-4 mb-1 text-sm font-semibold uppercase tracking-wide text-stone-400">Ressources de départ</h3>
              <div class="grid grid-cols-3 gap-3">
                <label v-for="k in RESOURCE_KEYS" :key="k" class="text-sm text-stone-300">
                  {{ RESOURCE_LABELS[k] }}
                  <input v-model.number="c.start[k]" type="number" min="0" max="20" inputmode="numeric" class="field" />
                </label>
              </div>
            </fieldset>
          </div>
        </template>
      </template>
    </main>

    <!-- Barre d'enregistrement, toujours visible -->
    <footer v-if="!loading" class="fixed bottom-0 inset-x-0 z-20 bg-stone-900/95 border-t border-stone-600">
      <div class="container mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
        <button type="button" class="min-h-[44px] px-6 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold disabled:opacity-50" :disabled="saving" @click="save">Enregistrer</button>
        <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg disabled:opacity-50" :disabled="saving" @click="reset">Valeurs d'origine</button>
        <p v-if="message" class="font-semibold" role="status">✓ {{ message }}</p>
        <p v-if="error" class="px-2 py-1 rounded border border-red-400 bg-red-900/40" role="alert">Erreur : {{ error }}</p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 0.25rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  border: 1px solid rgb(87 83 78);
  background: rgb(0 0 0 / 0.3);
  color: white;
  font-size: 1rem;
}
.field:focus { outline: none; border-color: rgb(245 158 11); }
</style>
