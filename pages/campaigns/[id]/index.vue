<script setup lang="ts">
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame, MIN_CHARACTERS, MAX_CHARACTERS } from '~/utils/games'
import type { Campaign, Character, Location, Replacement } from '~/types/campaign'

const route = useRoute()
const { tablet } = useTabletMode()
const campaignId = computed(() => parseInt(route.params.id as string))

const campaign = ref<Campaign | null>(null)
const loading = ref(true)
const showModal = ref(false)
const editingLocation = ref<Location | null>(null)
const modalMode = ref<'create' | 'edit' | 'view'>('create')

// Character management
const showCharacterModal = ref(false)
const deleteCharacterConfirm = ref<Character | null>(null)
const charactersExpanded = ref(true)

// Tout ce qui dépend du jeu (personnages, libellés, ressources) vient d'ici
const game = computed(() => getGame(campaign.value?.game))
const canDeleteCharacter = computed(() => (campaign.value?.characters.length ?? 0) > MIN_CHARACTERS)

const showEndChapter = ref(false)

// Lieux retirés
const showReplacementModal = ref(false)
const locationNotice = ref('')
const replacements = computed<Replacement[]>(() => campaign.value?.replacements ?? [])

// Référentiel commun des noms de lieux, chargé une fois
const locationNames = ref<Record<string, string>>({})
// Illustration de chaque lieu du jeu (chemin sous /content), quand le contenu est importé
const locationImages = ref<Record<string, string>>({})
const secretNames = ref<Record<string, string>>({})

// Status management
const showStatusModal = ref(false)

// Save management
const showSaveModal = ref(false)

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

// Ouvrir le modal pour creer
function openCreateModal() {
  editingLocation.value = null
  modalMode.value = 'create'
  showModal.value = true
}

// Ouvrir le modal en lecture
function openViewModal(location: Location) {
  modalMode.value = 'view'
  editingLocation.value = location
  showModal.value = true
}

// Ouvrir le modal pour editer
function openEditModal(location: Location) {
  modalMode.value = 'edit'
  editingLocation.value = location
  showModal.value = true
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
  // Le référentiel dépend du jeu : Kings of Ruin a sa propre numérotation
  $fetch<Record<string, string>>('/api/references', { query: { kind: 'location', game: campaign.value?.game } })
    .then(names => { locationNames.value = { ...names, ...locationNames.value } })
    .catch(e => console.error('Erreur chargement noms de lieux:', e))
  // Les lieux du jeu priment sur le référentiel saisi à la main
  $fetch<{ number: number; name: string; image: string | null }[]>('/api/game-locations', { query: { game: campaign.value?.game } })
    .then(rows => {
      locationNames.value = { ...locationNames.value, ...Object.fromEntries(rows.map(r => [r.number, r.name])) }
      locationImages.value = Object.fromEntries(rows.filter(r => r.image).map(r => [r.number, r.image as string]))
    })
    .catch(e => console.error('Erreur chargement lieux du jeu:', e))
  $fetch<Record<string, string>>('/api/references', { query: { kind: 'secret', game: campaign.value?.game } })
    .then(names => { secretNames.value = names })
    .catch(e => console.error('Erreur chargement noms de secrets:', e))
  wsEvents.forEach(t => sync.on(t, () => loadCampaign()))
  sync.connect()
})

onUnmounted(() => {
  sync.disconnect()
})
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <!-- Header -->
    <header class="bg-stone-800/50 border-b border-stone-700" :class="tablet ? 'py-2' : 'py-6'">
      <div class="container mx-auto px-4">
        <div class="flex items-center justify-between">
          <div v-if="!tablet">
            <NuxtLink
                to="/"
                class="text-stone-400 hover:text-amber-400 text-sm flex items-center gap-1 mb-2 transition-colors"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              Campagnes
            </NuxtLink>
            <h1 class="text-3xl font-bold text-amber-400">{{ campaign?.name || 'Chargement…' }}</h1>
            <p class="text-stone-400 mt-1">
              {{ game.title }}
              <template v-if="game.chapters.length">
                · Chapitre en cours :
                <span class="font-semibold text-amber-400">{{ campaign?.currentChapter ?? 'aucun' }}</span>
              </template>
            </p>
            <CampaignTabs :campaign-id="campaignId" active="save" />
          </div>
          <div class="flex gap-3" :class="tablet ? 'flex-wrap' : ''">
            <button
                @click="showSaveModal = true"
                class="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-semibold transition-colors flex items-center gap-2"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
              </svg>
              Sauvegardes
            </button>
            <button
                @click="showStatusModal = true"
                class="px-4 py-3 bg-purple-600 hover:bg-purple-500 rounded-lg font-semibold transition-colors flex items-center gap-2"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              Statuts
            </button>
            <button
                v-if="game.hasReplacements"
                @click="showReplacementModal = true"
                class="px-4 py-3 bg-red-800 hover:bg-red-700 rounded-lg font-semibold transition-colors flex items-center gap-2"
            >
              Lieux retirés
              <span v-if="replacements.length" class="px-2 py-0.5 bg-black/30 rounded text-sm">{{ replacements.length }}</span>
            </button>
            <button
                v-if="campaign && game.chapters.length"
                @click="showEndChapter = true"
                class="px-4 py-3 bg-amber-700 hover:bg-amber-600 rounded-lg font-semibold transition-colors"
            >{{ campaign.currentChapter ? 'Fin de chapitre' : 'Choisir le chapitre' }}</button>
            <NuxtLink
                :to="`/campaigns/${campaignId}/chapters`"
                class="px-4 py-3 bg-yellow-700 hover:bg-yellow-600 rounded-lg font-semibold transition-colors flex items-center gap-2"
            >
              <span class="text-lg">🧀</span>
              Chapitres
            </NuxtLink>
            <button
                @click="openCreateModal"
                class="px-6 py-3 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold transition-colors flex items-center gap-2"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
              Nouveau lieu
            </button>
          </div>
        </div>
      </div>
    </header>

    <!-- Content -->
    <main class="container mx-auto px-4 py-8">
      <!-- Loading -->
      <div v-if="loading" class="flex justify-center py-12">
        <svg class="animate-spin h-10 w-10 text-amber-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>

      <template v-else-if="campaign">
        <!-- Characters Section (Accordion) -->
        <div class="mb-8 bg-stone-800/40 rounded-xl border border-stone-700 overflow-hidden">
          <!-- Accordion Header -->
          <button
              @click="charactersExpanded = !charactersExpanded"
              class="w-full flex items-center justify-between p-4 hover:bg-stone-700/30 transition-colors"
          >
            <h2 class="text-xl font-bold text-amber-400 flex items-center gap-2">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              Personnages ({{ campaign.characters.length }}/{{ MAX_CHARACTERS }})
            </h2>
            <div class="flex items-center gap-3">
              <button
                  v-if="campaign.characters.length < MAX_CHARACTERS"
                  @click.stop="showCharacterModal = true"
                  class="px-4 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold transition-colors flex items-center gap-2 text-sm min-h-[44px]"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                </svg>
                Ajouter
              </button>
              <svg
                  class="w-5 h-5 text-stone-400 transition-transform duration-200"
                  :class="{ 'rotate-180': charactersExpanded }"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </button>

          <!-- Accordion Content -->
          <div
              v-show="charactersExpanded"
              class="p-4 pt-0"
          >
            <p v-if="campaign.characters.length < MIN_CHARACTERS" class="mb-3 p-3 bg-amber-900/30 border border-amber-700 rounded-lg text-amber-200 text-sm">
              Une équipe compte au moins {{ MIN_CHARACTERS }} personnages, même menés par un seul joueur : ajoutez-en un.
            </p>
            <p v-if="locationNotice" class="mb-3 p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-200 text-sm flex items-start justify-between gap-3">
              <span>{{ locationNotice }}</span>
              <button class="text-red-300 hover:text-white" title="Fermer" @click="locationNotice = ''">✕</button>
            </p>

            <!-- No characters -->
            <div v-if="campaign.characters.length === 0" class="text-center py-8">
              <p class="text-stone-400">Aucun personnage dans cette campagne</p>
              <p class="text-stone-400 text-sm mt-1">Ajoutez de {{ MIN_CHARACTERS }} à {{ MAX_CHARACTERS }} personnages</p>
            </div>

            <!-- Automatismes de la campagne, et refus d'une action (énergie, expérience insuffisante…) -->
            <CampaignTools class="mb-3" :campaign="(campaign as any)" @changed="loadCampaign" />
            <p v-if="actionError" class="mb-3 p-2 rounded-lg border border-red-400 bg-red-900/40 text-sm text-white" role="alert">{{ actionError }}</p>

            <!-- Characters grid -->
            <div v-if="campaign.characters.length" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <CampaignCharacterCard
                  v-for="char in campaign.characters"
                  :key="char.id"
                  v-model:editing-player="editingPlayer"
                  v-model:card-form-for="cardFormFor"
                  :campaign="campaign"
                  :game="game"
                  :character="char"
                  :can-delete="canDeleteCharacter"
                  @changed="loadCampaign"
                  @delete="deleteCharacterConfirm = char"
                  @error="actionError = $event"
                  @notice="locationNotice = $event"
              />
          </div>
        </div>
        </div>

        <!-- Précurseur, gardien et menhirs : hors du cadre des personnages -->
        <CampaignMarkers v-if="game.hasGuardians" :campaign="campaign" :location-names="locationNames" @changed="loadCampaign" @notice="locationNotice = $event" />

        <!-- Secrets : du groupe ou d'un personnage -->
        <CampaignSecrets :campaign="campaign" :secret-names="secretNames" @changed="loadCampaign" />

        <CampaignLocationsList :campaign="campaign" :game="game" :location-names="locationNames" :location-images="locationImages" @view="openViewModal" @edit="openEditModal" @changed="loadCampaign" />
      </template>
    </main>

    <!-- Create/Edit Modal -->
    <CampaignLocationModal :open="showModal" :campaign-id="campaignId" :game="game" :location-names="locationNames" :mode="modalMode" :location="editingLocation" @close="showModal = false" @changed="loadCampaign" />

    <!-- Add Character Modal -->
    <CampaignAddCharacterModal :open="showCharacterModal" :campaign-id="campaignId" :campaign="campaign" :game="game" @close="showCharacterModal = false" @changed="loadCampaign" />

    <!-- Delete Character Confirmation Modal -->
    <Teleport to="body">
      <div
          v-if="deleteCharacterConfirm"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="deleteCharacterConfirm = null"
      >
        <div class="bg-stone-800 rounded-2xl w-full max-w-md p-6">
          <h2 class="text-xl font-bold text-red-400 mb-4">Supprimer ce personnage ?</h2>
          <p class="text-stone-300 mb-6">
            Êtes-vous sûr de vouloir supprimer
            <span class="font-semibold text-amber-400">{{ deleteCharacterConfirm.characterType }}</span>
            ({{ deleteCharacterConfirm.playerName }}) ?
          </p>
          <div class="flex gap-3">
            <button
                @click="deleteCharacterConfirm = null"
                class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold transition-colors"
            >
              Annuler
            </button>
            <button
                @click="deleteCharacter"
                class="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 rounded-lg font-semibold transition-colors"
            >
              Supprimer
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Status Modal -->
    <CampaignStatusesModal :open="showStatusModal" :campaign-id="campaignId" @close="showStatusModal = false" />

    <EndChapterModal
        v-if="showEndChapter && campaign"
        :campaign="campaign"
        @close="showEndChapter = false"
        @done="showEndChapter = false; loadCampaign()"
    />

    <!-- Lieux retirés -->
    <CampaignReplacementsModal :open="showReplacementModal" :campaign-id="campaignId" :campaign="campaign" :location-names="locationNames" @close="showReplacementModal = false" @changed="loadCampaign" />

    <!-- Save Modal -->
    <CampaignSavesModal :open="showSaveModal" :campaign-id="campaignId" :campaign="campaign" @close="showSaveModal = false" @changed="loadCampaign" />
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="save" />
  </div>
</template>
