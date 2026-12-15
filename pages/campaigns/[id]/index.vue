<script setup lang="ts">
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame, MIN_CHARACTERS, MAX_CHARACTERS } from '~/utils/games'
import type { Campaign, Character } from '~/types/campaign'

const route = useRoute()
const { tablet } = useTabletMode()
const campaignId = computed(() => parseInt(route.params.id as string))

const campaign = ref<Campaign | null>(null)
const loading = ref(true)
// Character management
const showCharacterModal = ref(false)
const deleteCharacterConfirm = ref<Character | null>(null)

// Tout ce qui dépend du jeu (personnages, libellés, ressources) vient d'ici
const game = computed(() => getGame(campaign.value?.game))
const canDeleteCharacter = computed(() => (campaign.value?.characters.length ?? 0) > MIN_CHARACTERS)

// Détail montré sur toutes les fiches sous les trois jauges
const PANELS = [{ key: 'resources', label: 'Ressources' }, { key: 'traits', label: 'Caractéristiques et cartes' }] as const
const panel = ref<'resources' | 'traits'>('resources')

const locationNotice = ref('')
// Charger la campagne et ses lieux
async function loadCampaign() {
  // L'écran de chargement seulement la première fois : recharger ne doit ni démonter la fiche ni perdre une saisie
  if (!campaign.value) loading.value = true
  try {
    campaign.value = await $fetch<Campaign>(`/api/campaigns/${campaignId.value}`)
  } catch (e: any) {
    if (e.statusCode === 404) {
      navigateTo('/')
    }
    console.error('Erreur chargement:', e)
  } finally {
    loading.value = false
  }
}

// Refus d'une action d'un personnage (énergie, expérience insuffisante…), affiché au-dessus des fiches
const actionError = ref('')
// Une seule saisie ouverte à la fois, toutes fiches confondues : le prénom du joueur, et le formulaire de carte
const editingPlayer = ref<number | null>(null)
const cardFormFor = ref<number | null>(null) // personnage dont le formulaire est ouvert

async function deleteCharacter() {
  if (!deleteCharacterConfirm.value) return
  if (!canDeleteCharacter.value) {
    deleteCharacterConfirm.value = null
    return
  }

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${deleteCharacterConfirm.value.id}`, {
      method: 'DELETE'
    })
    deleteCharacterConfirm.value = null
    await loadCampaign()
  } catch (e) {
    console.error('Erreur suppression:', e)
  }
}

// === Synchro WebSocket : refetch sur tout event entrant ===
const sync = useCampaignSync(campaignId.value)
const wsEvents = [
  'reconnected', 'campaign.updated',
  'location.created', 'location.updated', 'location.deleted',
  'entry.created', 'entry.updated', 'entry.deleted',
  'character.created', 'character.updated', 'character.deleted',
  'status.updated',
  'save.created', 'save.deleted', 'save.restored',
  'replacement.updated', 'replacement.deleted',
  'chapter.updated',
  'menhir.updated', 'menhir.deleted',
  'secret.updated', 'secret.deleted',
  'card.updated', 'card.deleted'
]

onMounted(async () => {
  await loadCampaign()
  wsEvents.forEach(t => sync.on(t, () => loadCampaign()))
  sync.connect()
})

onUnmounted(() => {
  sync.disconnect()
})
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <CampaignHeader :campaign-id="campaignId" :campaign="campaign" active="save" />

    <main class="container mx-auto px-4 py-6">
      <div v-if="loading" class="flex justify-center py-12">
        <svg class="animate-spin h-10 w-10 text-amber-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>

      <template v-else-if="campaign">
        <!-- Messages : valables quelle que soit la rubrique -->
        <p v-if="locationNotice" class="mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-200 text-sm flex items-start justify-between gap-3" role="status">
          <span>{{ locationNotice }}</span>
          <button type="button" class="min-w-[44px] min-h-[44px] -my-2 text-red-200 hover:text-white" title="Fermer" @click="locationNotice = ''">✕</button>
        </p>
        <p v-if="actionError" class="mb-4 p-3 rounded-lg border border-red-400 bg-red-900/40 text-sm text-white flex items-start justify-between gap-3" role="alert">
          <span>{{ actionError }}</span>
          <button type="button" class="min-w-[44px] min-h-[44px] -my-2 hover:text-amber-300" title="Fermer" @click="actionError = ''">✕</button>
        </p>

        <!-- ÉQUIPE : ce qu'on fait pendant la partie, puis les personnages -->
        <section aria-label="Équipe">
          <div v-if="campaign.characters.length" class="mb-5 p-3 bg-stone-800/60 border border-stone-700 rounded-xl">
            <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-300">Pendant la partie</h2>
            <CampaignTools play :campaign="(campaign as any)" @changed="loadCampaign" />
          </div>

          <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-xl font-bold text-amber-400">Personnages ({{ campaign.characters.length }}/{{ MAX_CHARACTERS }})</h2>
            <div class="flex flex-wrap items-center gap-2">
              <!-- Ce que montrent les fiches sous les trois jauges : le même choix pour toutes, pour comparer -->
              <div v-if="game.hasTraits && campaign.characters.length" class="flex rounded-lg border border-stone-600 overflow-hidden" role="group" aria-label="Détail affiché sur les fiches">
                <button
                    v-for="p in PANELS" :key="p.key" type="button"
                    class="min-h-[44px] px-4 text-sm font-semibold"
                    :class="panel === p.key ? 'bg-stone-200 text-stone-900 underline' : 'bg-stone-800 text-stone-300 hover:bg-stone-700'"
                    :aria-pressed="panel === p.key"
                    @click="panel = p.key"
                >{{ p.label }}</button>
              </div>
              <button
                  v-if="campaign.characters.length < MAX_CHARACTERS" type="button"
                  class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-sm"
                  @click="showCharacterModal = true"
              >+ Ajouter un personnage</button>
            </div>
          </div>

          <p v-if="campaign.characters.length < MIN_CHARACTERS" class="mb-3 p-3 bg-amber-900/30 border border-amber-700 rounded-lg text-amber-200 text-sm">
            Une équipe compte au moins {{ MIN_CHARACTERS }} personnages, même menés par un seul joueur : ajoutez-en un.
          </p>
          <p v-if="campaign.characters.length === 0" class="py-8 text-center text-stone-300">
            Aucun personnage dans cette campagne : ajoutez-en de {{ MIN_CHARACTERS }} à {{ MAX_CHARACTERS }}.
          </p>

          <div v-else class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <CampaignCharacterCard
                v-for="char in campaign.characters"
                :key="char.id"
                v-model:editing-player="editingPlayer"
                v-model:card-form-for="cardFormFor"
                :campaign="campaign"
                :game="game"
                :character="char"
                :panel="panel"
                :can-delete="canDeleteCharacter"
                @changed="loadCampaign"
                @delete="deleteCharacterConfirm = char"
                @error="actionError = $event"
                @notice="locationNotice = $event"
            />
          </div>
        </section>

      </template>
    </main>

    <CampaignAddCharacterModal :open="showCharacterModal" :campaign-id="campaignId" :campaign="campaign" :game="game" @close="showCharacterModal = false" @changed="loadCampaign" />

    <!-- Confirmation de suppression d'un personnage -->
    <Teleport to="body">
      <div v-if="deleteCharacterConfirm" class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" @click.self="deleteCharacterConfirm = null">
        <div class="bg-stone-800 rounded-2xl w-full max-w-md p-6">
          <h2 class="text-xl font-bold text-red-400 mb-4">Supprimer ce personnage ?</h2>
          <p class="text-stone-300 mb-6">
            Êtes-vous sûr de vouloir supprimer
            <span class="font-semibold text-amber-400">{{ deleteCharacterConfirm.characterType }}</span>
            ({{ deleteCharacterConfirm.playerName }}) ?
          </p>
          <div class="flex gap-3">
            <button class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="deleteCharacterConfirm = null">Annuler</button>
            <button class="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 rounded-lg font-semibold" @click="deleteCharacter">Supprimer</button>
          </div>
        </div>
      </div>
    </Teleport>

    <TabletBar v-if="tablet" :campaign-id="campaignId" active="save" />
  </div>
</template>
