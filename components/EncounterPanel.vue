<script setup lang="ts">
// Aide de rencontre (livret p. 14 à 21) : ce qu'on suit pendant un combat ou une diplomatie sans
// connaître les cartes. Rien n'est enregistré : c'est un bloc-notes le temps de la rencontre.
import { characterStates } from '~/utils/rules/states'

const props = defineProps<{ characters: { id: number; characterType: string; energy: number; health: number; terror: number; tracks?: unknown }[] }>()
const emit = defineEmits<{ close: [] }>()

const mode = ref<'combat' | 'diplomacy'>('combat')
const potential = ref(0) // marqueurs de potentiel de combat
const target = ref(0)    // valeur de l'ennemi
const affinity = ref(0)  // position sur la piste d'affinité, 0 = case grise de départ
const tiers = ref(0)     // paliers gagnés (3 au plus)
const activated = ref<number[]>([]) // personnages déjà activés ce tour
const coin = ref('')
// Main de départ : 3 cartes de 1 à 3 personnages, 2 à quatre
const hand = computed(() => (props.characters.length >= 4 ? 2 : 3))
const panicking = computed(() => props.characters.filter(c => characterStates(c).some(s => s.key === 'panic')))

const TRAITS = [
  ['Défensif', 'La première carte jouée contre lui donne 1 marqueur de moins.'],
  ['Destructeur', 'Les armes utilisées sont défaussées.'],
  ['Détrousseur', 'Si tous tombent à 1 ou moins, perte de toute la Richesse et des objets.'],
  ['Embuscade', 'Le premier personnage activé ne garde que 1 carte.'],
  ['Enragé', "Son attaque est résolue 2 fois."],
  ['Feinteur', 'Ses dégâts ne peuvent pas être annulés.'],
  ['Fonceur', 'Le premier personnage activé subit 2.'],
  ['Horde', 'Défaussez 2 cartes du paquet à chaque attaque.'],
  ['Lent', '+1 carte au début et à chaque fin de tour.'],
  ['Opportuniste', "Moins de 2 cartes jouées : attaque d'opportunité."],
  ['Rapide', '2 cartes au plus par activation.']
]
function flip() {
  coin.value = Math.random() < 0.5 ? 'Graal' : 'Crâne'
}
function toggle(id: number) {
  activated.value = activated.value.includes(id) ? activated.value.filter(x => x !== id) : [...activated.value, id]
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="encounter-title" @click.self="emit('close')">
      <div class="w-full max-w-lg max-h-full overflow-y-auto p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl text-white">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 id="encounter-title" class="text-lg font-bold text-amber-400">Rencontre</h2>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="emit('close')">Fermer</button>
        </div>
        <div class="flex gap-2 mb-3" role="tablist">
          <button type="button" role="tab" class="flex-1 min-h-[44px] rounded-lg border-2" :class="mode === 'combat' ? 'bg-amber-600 border-white underline' : 'bg-stone-700 border-transparent'" :aria-selected="mode === 'combat'" @click="mode = 'combat'">Combat</button>
          <button type="button" role="tab" class="flex-1 min-h-[44px] rounded-lg border-2" :class="mode === 'diplomacy' ? 'bg-amber-600 border-white underline' : 'bg-stone-700 border-transparent'" :aria-selected="mode === 'diplomacy'" @click="mode = 'diplomacy'">Diplomatie</button>
        </div>

        <p class="mb-2 text-sm">Main de départ : <strong>{{ hand }} cartes</strong> par personnage. Fin de tour : défausse jusqu'à 3, puis pioche 1.</p>
        <p v-if="panicking.length" class="mb-3 p-2 rounded-lg border-2 border-stone-300 bg-stone-700 text-sm">
          <strong>Panique : {{ panicking.map(c => c.characterType).join(', ') }}.</strong>
          Première carte du tour jouée du dessus du paquet, et pas de pioche en fin de tour.
        </p>

        <!-- Combat : potentiel contre la valeur de l'ennemi -->
        <div v-if="mode === 'combat'" class="grid grid-cols-2 gap-3 mb-3">
          <div class="p-2 bg-stone-900/60 border border-stone-700 rounded-lg text-center">
            <p class="text-sm text-stone-300">Potentiel de combat</p>
            <div class="flex items-center justify-center gap-2">
              <button type="button" class="w-11 h-11 bg-stone-700 rounded-lg text-lg" aria-label="Baisser le potentiel" @click="potential = Math.max(potential - 1, 0)">−</button>
              <strong class="w-10 text-2xl">{{ potential }}</strong>
              <button type="button" class="w-11 h-11 bg-stone-700 rounded-lg text-lg" aria-label="Monter le potentiel" @click="potential++">+</button>
            </div>
          </div>
          <div class="p-2 bg-stone-900/60 border border-stone-700 rounded-lg text-center">
            <p class="text-sm text-stone-300">Valeur de l'ennemi</p>
            <div class="flex items-center justify-center gap-2">
              <button type="button" class="w-11 h-11 bg-stone-700 rounded-lg text-lg" aria-label="Baisser la valeur" @click="target = Math.max(target - 1, 0)">−</button>
              <strong class="w-10 text-2xl">{{ target }}</strong>
              <button type="button" class="w-11 h-11 bg-stone-700 rounded-lg text-lg" aria-label="Monter la valeur" @click="target++">+</button>
            </div>
          </div>
          <p class="col-span-2 text-sm font-semibold">{{ target > 0 && potential >= target ? 'Victoire : le potentiel atteint la valeur.' : `Il manque ${Math.max(target - potential, 0)} pour vaincre.` }}</p>
        </div>

        <!-- Diplomatie : piste d'affinité et paliers -->
        <div v-else class="mb-3 p-2 bg-stone-900/60 border border-stone-700 rounded-lg">
          <p class="text-sm text-stone-300">Affinité (0 = case grise de départ)</p>
          <div class="flex items-center gap-2">
            <button type="button" class="w-11 h-11 bg-stone-700 rounded-lg text-lg" aria-label="Baisser l'affinité" @click="affinity--">−</button>
            <strong class="w-12 text-center text-2xl">{{ affinity > 0 ? `+${affinity}` : affinity }}</strong>
            <button type="button" class="w-11 h-11 bg-stone-700 rounded-lg text-lg" aria-label="Monter l'affinité" @click="affinity++">+</button>
            <button type="button" class="ml-auto min-h-[44px] px-3 bg-stone-700 rounded-lg text-sm" :disabled="tiers >= 3" @click="tiers = Math.min(tiers + 1, 3); affinity = 0">Palier gagné</button>
          </div>
          <p class="mt-1 text-sm">Paliers : <strong>{{ tiers }} sur 3</strong>. Case du bas : échec. Case du haut : palier gagné, le marqueur revient au départ.</p>
        </div>

        <p class="text-sm text-stone-300 mb-1">Activés ce tour</p>
        <div class="flex flex-wrap gap-2 mb-3">
          <button v-for="c in characters" :key="c.id" type="button" class="min-h-[44px] px-3 rounded-lg border-2 text-sm" :class="activated.includes(c.id) ? 'bg-stone-600 border-white line-through' : 'bg-stone-700 border-transparent'" :aria-pressed="activated.includes(c.id)" @click="toggle(c.id)">{{ c.characterType }}</button>
          <button type="button" class="min-h-[44px] px-3 bg-stone-700 rounded-lg text-sm" @click="activated = []">Nouveau tour</button>
        </div>

        <div class="flex items-center gap-3 mb-3">
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="flip">Pile ou face</button>
          <strong v-if="coin" class="text-lg" role="status">{{ coin }}</strong>
        </div>

        <details>
          <summary class="min-h-[44px] flex items-center cursor-pointer text-sm text-stone-300">Traits des ennemis</summary>
          <dl class="text-sm">
            <template v-for="[name, text] in TRAITS" :key="name">
              <dt class="mt-1 font-semibold">{{ name }}</dt>
              <dd class="text-stone-300">{{ text }}</dd>
            </template>
          </dl>
        </details>
        <p class="mt-2 text-xs text-stone-400">Fuir : 1 énergie et une attaque d'opportunité. Paquet vide : fuite forcée en combat, échec en diplomatie.</p>
      </div>
    </div>
  </Teleport>
</template>
