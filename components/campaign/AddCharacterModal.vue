<script setup lang="ts">
// Ajout d'un personnage à la campagne
import type { Campaign } from '~/types/campaign'
import { describeCharacter, selectableCharacters, type GameDef } from '~/utils/games'

const props = defineProps<{ open: boolean; campaignId: number; campaign: Campaign | null; game: GameDef }>()
const emit = defineEmits<{ close: []; changed: [] }>()

// Personnages disponibles (non encore dans la campagne)
const availableCharacterTypes = computed(() => {
  return selectableCharacters(props.game, props.campaign?.characters ?? [])
})

const characterForm = ref<{ characterType: string; playerName: string; support: string | null }>({
  characterType: '',
  playerName: '',
  support: null // plateau choisi, pour un personnage qui n'en a pas à lui
})
const characterFormError = ref('')

async function createCharacter() {
  characterFormError.value = ''

  if (!characterForm.value.characterType) {
    characterFormError.value = 'Choisissez un personnage'
    return
  }

  if (!characterForm.value.playerName.trim()) {
    characterFormError.value = 'Entrez votre prénom'
    return
  }

  try {
    await $fetch(`/api/campaigns/${props.campaignId}/characters`, {
      method: 'POST',
      body: {
        characterType: characterForm.value.characterType,
        playerName: characterForm.value.playerName.trim(),
        support: characterForm.value.support
      }
    })
    emit('close')
    emit('changed')
  } catch (e: any) {
    characterFormError.value = e.data?.statusMessage || 'Erreur lors de la creation'
  }
}

// À l'ouverture : le formulaire repart de zéro, sur le premier personnage disponible
watch(() => props.open, (open) => {
  if (!open) return
  characterForm.value = {
    characterType: availableCharacterTypes.value[0]?.name || '',
    playerName: '',
    support: null
  }
  characterFormError.value = ''
})
</script>

<template>
  <Teleport to="body">
    <div
        v-if="open"
        class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
        @click.self="emit('close')"
    >
      <div class="bg-stone-800 rounded-2xl w-full max-w-md">
        <div class="p-6 border-b border-stone-700">
          <h2 class="text-xl font-bold text-amber-400">Ajouter un personnage</h2>
        </div>

        <form @submit.prevent="createCharacter" class="p-6 space-y-5">
          <div v-if="characterFormError" class="p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
            {{ characterFormError }}
          </div>

          <!-- Character type selection -->
          <div>
            <label class="block text-sm font-medium text-stone-400 mb-3">Personnage *</label>
            <div class="grid grid-cols-2 gap-3">
              <button
                  v-for="charDef in availableCharacterTypes"
                  :key="charDef.name"
                  type="button"
                  @click="characterForm.characterType = charDef.name; characterForm.support = null"
                  class="p-4 rounded-xl border-2 transition-all text-left"
                  :class="characterForm.characterType === charDef.name
                    ? 'border-amber-500 bg-amber-500/20'
                    : 'border-stone-600 hover:border-stone-500 bg-stone-700/50'"
              >
                <div class="font-bold text-white">{{ charDef.name }}</div>
                <div class="text-xs text-stone-400 mt-1">
                  {{ describeCharacter(charDef) }}
                </div>
              </button>
            </div>
            <SupportChoice v-model="characterForm.support" class="mt-3" :game="game" :character-type="characterForm.characterType" :team="campaign?.characters ?? []" />
            <p v-if="availableCharacterTypes.length === 0" class="text-stone-400 text-sm mt-2">
              Tous les personnages sont déjà dans la campagne
            </p>
          </div>

          <!-- Player name -->
          <div>
            <label class="block text-sm font-medium text-stone-400 mb-2">Votre prénom *</label>
            <input
                v-model="characterForm.playerName"
                type="text"
                class="w-full px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none"
                placeholder="Ex: Cyril"
                required
            />
          </div>

          <!-- Actions -->
          <div class="flex gap-3 pt-2">
            <button
                type="button"
                @click="emit('close')"
                class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold transition-colors"
            >
              Annuler
            </button>
            <button
                type="submit"
                :disabled="!characterForm.characterType"
                class="flex-1 px-6 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-stone-600 disabled:cursor-not-allowed rounded-lg font-semibold transition-colors"
            >
              Ajouter
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
