<script setup lang="ts">
// Choix du plateau d'un personnage qui n'en a pas à lui (anySupport dans utils/games.ts) :
// on propose les plateaux encore libres dans l'équipe. Ne s'affiche pour aucun autre personnage.
import { findCharacter, freeSupports, type GameDef, type TeamSlot } from '~/utils/games'

const props = defineProps<{ game: GameDef | null; characterType: string; team: TeamSlot[] }>()
const support = defineModel<string | null | undefined>()

const def = computed(() => (props.game ? findCharacter(props.game, props.characterType) : undefined))
const choices = computed(() => (props.game && def.value?.anySupport ? freeSupports(props.game, props.team) : []))
const hard = computed(() => !!support.value && (def.value?.hardSupports ?? []).includes(support.value))
// Un plateau pris entre-temps par une autre ligne n'est plus un choix valable
watch(choices, (list) => {
  if (support.value && !list.some(s => s.id === support.value)) support.value = null
})
</script>

<template>
  <div v-if="def?.anySupport">
    <label class="block text-sm text-stone-300">
      Plateau de {{ def.name }} *
      <select v-model="support" class="block w-full min-h-[44px] mt-1 px-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none">
        <option :value="null" disabled>Choisir un plateau libre…</option>
        <option v-for="s in choices" :key="s.id" :value="s.id">
          {{ s.letter }} · {{ s.label.replace('Support ', '') }} (É {{ s.energy }} · S {{ s.health }}){{ (def.hardSupports ?? []).includes(s.id) ? ', déconseillé' : '' }}
        </option>
      </select>
    </label>
    <p class="mt-1 text-xs text-stone-400">{{ def.name }} n'a pas de plateau à elle : elle prend l'énergie, la santé et la terreur de celui-ci.</p>
    <p v-if="hard" class="mt-1 p-2 rounded-lg border border-stone-300 bg-stone-700 text-sm text-white" role="note">
      <strong>Attention :</strong> ce plateau est déconseillé pour {{ def.name }}, la partie sera plus difficile.
    </p>
  </div>
</template>
