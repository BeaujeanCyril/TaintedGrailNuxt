<script setup lang="ts">
// Fiche complète d'un personnage, en volet latéral : la même carte que la page « Joueurs » (CampaignCharacterCard),
// ouverte depuis les fiches réduites d'Exploration. Rien n'est refait : mêmes modifications, même suppression
// (avec la même confirmation), et la page qui l'ouvre recharge la campagne à chaque changement.
import { getGame, MIN_CHARACTERS } from '~/utils/games'
import type { Campaign, Character } from '~/types/campaign'

const props = withDefaults(defineProps<{ campaign: Campaign; characterId: number; aboveBar?: boolean }>(), { aboveBar: true })
const emit = defineEmits<{ close: []; changed: [] }>()

const game = computed(() => getGame(props.campaign.game))
const character = computed(() => props.campaign.characters.find(c => c.id === props.characterId) ?? null)
const canDelete = computed(() => props.campaign.characters.length > MIN_CHARACTERS)

// Une seule saisie ouverte à la fois (le prénom du joueur, le formulaire de carte), comme sur la page Joueurs
const editingPlayer = ref<number | null>(null)
const cardFormFor = ref<number | null>(null)
const actionError = ref('')
const notice = ref('')
const confirmDelete = ref(false)

// Le personnage a disparu (supprimé ici ou ailleurs) : le volet n'a plus rien à montrer
watch(character, (c) => { if (!c) emit('close') })

async function deleteCharacter() {
  const c = character.value
  confirmDelete.value = false
  if (!c || !canDelete.value) return
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/characters/${c.id}`, { method: 'DELETE' })
    emit('changed')
    emit('close')
  } catch (e) {
    console.error('Erreur suppression:', e)
    actionError.value = 'La suppression a échoué'
  }
}
</script>

<template>
  <SideDrawer v-if="character" :title="`Fiche de ${character.characterType}`" :above-bar="aboveBar" @close="emit('close')">
    <p v-if="notice" class="p-2 rounded-lg border border-red-700 bg-red-900/30 text-red-200 text-sm flex items-start justify-between gap-2" role="status">
      <span>{{ notice }}</span>
      <button type="button" class="min-w-[44px] min-h-[44px] -my-2 text-red-200 hover:text-white" title="Fermer ce message" @click="notice = ''">✕</button>
    </p>
    <p v-if="actionError" class="p-2 rounded-lg border border-red-400 bg-red-900/40 text-sm text-white flex items-start justify-between gap-2" role="alert">
      <span>{{ actionError }}</span>
      <button type="button" class="min-w-[44px] min-h-[44px] -my-2 hover:text-amber-300" title="Fermer ce message" @click="actionError = ''">✕</button>
    </p>
    <CampaignCharacterCard
        v-model:editing-player="editingPlayer"
        v-model:card-form-for="cardFormFor"
        :campaign="campaign"
        :game="game"
        :character="character"
        :can-delete="canDelete"
        @changed="emit('changed')"
        @delete="confirmDelete = true"
        @error="actionError = $event"
        @notice="notice = $event"
    />

    <!-- Même confirmation que sur la page Joueurs -->
    <Teleport to="body">
      <div v-if="confirmDelete" class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-labelledby="sheet-delete-title" @click.self="confirmDelete = false">
        <div class="bg-stone-800 rounded-2xl w-full max-w-md p-6">
          <h2 id="sheet-delete-title" class="text-xl font-bold text-red-400 mb-4">Supprimer ce personnage ?</h2>
          <p class="text-stone-300 mb-6">
            Êtes-vous sûr de vouloir supprimer
            <span class="font-semibold text-amber-400">{{ character.characterType }}</span>
            ({{ character.playerName }}) ?
          </p>
          <div class="flex gap-3">
            <button type="button" class="flex-1 min-h-[44px] px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="confirmDelete = false">Annuler</button>
            <button type="button" class="flex-1 min-h-[44px] px-6 py-3 bg-red-600 hover:bg-red-500 rounded-lg font-semibold" @click="deleteCharacter">Supprimer</button>
          </div>
        </div>
      </div>
    </Teleport>
  </SideDrawer>
</template>
