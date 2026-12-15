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

// D'abord le jeu : les plateaux n'existent que dans Tainted Grail. Puis, pour Tainted Grail, un onglet
// par plateau (plus un pour qui n'en a pas), et enfin un onglet par personnage.
const NONE = ''
const family = ref<'tainted' | 'kor'>('tainted')
const tab = ref<string>(TG_SUPPORTS[0].id)
const person = ref<string>('')
const tabs = computed(() => [
  ...supports.value.map(s => ({ id: s.id, label: `${s.letter} · ${s.label.replace('Support ', '')}` })),
  { id: NONE, label: 'Sans plateau' }
])
const board = computed(() => (family.value === 'tainted' ? supports.value.find(s => s.id === tab.value) ?? null : null))
const people = computed(() => (family.value === 'tainted'
  ? characters.value.filter(c => c.tainted && c.support === tab.value)
  : characters.value.filter(c => !c.tainted)))
const current = computed(() => people.value.find(c => c.name === person.value) ?? people.value[0] ?? null)
// Changer le plateau d'un personnage l'emmène dans l'autre onglet : on le suit
function moved(c: CharacterRow) {
  person.value = c.name
  tab.value = c.support
}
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
    <header class="bg-stone-800/50 border-b border-stone-700 py-2">
      <div class="container mx-auto px-4">
        <NuxtLink to="/admin" class="text-stone-400 hover:text-amber-400 text-sm">← Administration</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-1">Personnages</h1>
        <p class="text-stone-400 text-xs">Servent à créer un personnage et à la « Fin de journée ». Un personnage déjà en campagne garde ses compteurs.</p>
      </div>
    </header>

    <main class="container mx-auto px-4 py-4 pb-24">
      <p v-if="loading" class="text-stone-400">Chargement…</p>
      <template v-else>
        <!-- Onglets : le jeu -->
        <div class="flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Jeu">
          <button type="button" role="tab" class="tab" :class="family === 'tainted' ? 'tab-on' : ''" :aria-selected="family === 'tainted'" @click="family = 'tainted'; person = ''">Tainted Grail</button>
          <button type="button" role="tab" class="tab" :class="family === 'kor' ? 'tab-on' : ''" :aria-selected="family === 'kor'" @click="family = 'kor'; person = ''">Kings of Ruin</button>
        </div>

        <!-- Onglets : un plateau, ou les personnages sans plateau (Tainted Grail seulement) -->
        <div v-if="family === 'tainted'" class="flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Plateaux">
          <button
              v-for="t in tabs" :key="t.id" type="button" role="tab" class="tab"
              :class="tab === t.id ? 'tab-on' : ''" :aria-selected="tab === t.id"
              @click="tab = t.id; person = ''"
          >{{ t.label }}</button>
        </div>

        <!-- Le plateau : ses sept valeurs sur une ligne -->
        <section v-if="board" class="panel mb-3">
          <div class="grid grid-cols-4 md:grid-cols-7 gap-2">
            <label v-for="f in SUPPORT_FIELDS" :key="f.key" class="cell">
              {{ f.label }}
              <input v-model.number="board.values[f.key]" type="number" min="0" max="20" inputmode="numeric" class="field" />
            </label>
          </div>
          <p class="mt-2 text-xs text-stone-400">
            Énergie jusqu'à {{ board.values.energy + board.values.energyBonus }} avec les bonus · épuisé de 0 à {{ Math.max(board.values.exhaustedBelow - 1, 0) }} ·
            folie de {{ board.values.madFrom }} à {{ board.values.terrorMax }}
          </p>
        </section>

        <!-- Onglets : les personnages de ce plateau -->
        <p v-if="!people.length" class="text-stone-400 text-sm">Aucun personnage ici.</p>
        <div v-else class="flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Personnages">
          <button
              v-for="c in people" :key="c.name" type="button" role="tab" class="tab"
              :class="current?.name === c.name ? 'tab-on' : ''" :aria-selected="current?.name === c.name"
              @click="person = c.name"
          >{{ c.name }}</button>
        </div>

        <section v-if="current" class="panel">
          <p v-if="current.anySupport" class="mb-2 text-sm text-stone-300">
            Pas de plateau à elle : on lui en choisit un libre à chaque campagne, et elle en prend l'énergie, la santé et la terreur.
          </p>
          <div v-else class="grid grid-cols-4 md:grid-cols-7 gap-2 mb-2">
            <label v-if="current.tainted" class="cell col-span-2">
              Plateau
              <select v-model="current.support" class="field" @change="moved(current)">
                <option value="">Aucun</option>
                <option v-for="s in supports" :key="s.id" :value="s.id">{{ s.letter }} · {{ s.label.replace('Support ', '') }}</option>
              </select>
            </label>
            <template v-if="!supportOf(current)">
              <label class="cell">Énergie<input v-model.number="current.energy" type="number" min="0" max="20" inputmode="numeric" class="field" /></label>
              <label class="cell">Santé<input v-model.number="current.health" type="number" min="0" max="20" inputmode="numeric" class="field" /></label>
            </template>
          </div>

          <template v-if="current.tainted">
            <h3 class="heading">Caractéristiques de départ</h3>
            <div class="grid grid-cols-3 md:grid-cols-6 gap-2 mb-2">
              <label v-for="t in TRAITS" :key="t.key" class="cell">
                {{ t.label }}
                <input v-model.number="current.traits[t.key]" type="number" min="0" max="20" inputmode="numeric" class="field" />
              </label>
            </div>
          </template>

          <h3 class="heading">Ressources de départ</h3>
          <div class="grid grid-cols-3 md:grid-cols-6 gap-2">
            <label v-for="k in RESOURCE_KEYS" :key="k" class="cell">
              {{ RESOURCE_LABELS[k] }}
              <input v-model.number="current.start[k]" type="number" min="0" max="20" inputmode="numeric" class="field" />
            </label>
          </div>
        </section>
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
.tab {
  min-height: 44px;
  padding: 0 1rem;
  border-radius: 0.5rem;
  border: 2px solid transparent;
  background: rgb(68 64 60);
  font-weight: 600;
}
.tab:hover { background: rgb(87 83 78); }
/* Onglet choisi : fond, bordure claire et soulignement, pour ne pas dépendre de la couleur */
.tab-on { background: rgb(217 119 6); border-color: white; text-decoration: underline; }
.panel { padding: 0.75rem; border: 1px solid rgb(68 64 60); border-radius: 0.75rem; background: rgb(41 37 36 / 0.6); }
.heading { margin: 0.25rem 0; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: rgb(168 162 158); }
.cell { display: block; font-size: 0.75rem; line-height: 1.1; color: rgb(214 211 209); }
.field {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 0.2rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  border: 1px solid rgb(87 83 78);
  background: rgb(0 0 0 / 0.3);
  color: white;
  font-size: 1rem;
}
.field:focus { outline: none; border-color: rgb(245 158 11); }
</style>
