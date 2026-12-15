<script setup lang="ts">
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame, MIN_CHARACTERS, MAX_CHARACTERS } from '~/utils/games'
import { automationOn } from '~/utils/automation'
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

// Tout ce qui dépend du jeu (personnages, libellés, ressources) vient d'ici
const game = computed(() => getGame(campaign.value?.game))
const canDeleteCharacter = computed(() => (campaign.value?.characters.length ?? 0) > MIN_CHARACTERS)

const showEndChapter = ref(false)

// Rubriques de la fiche : une seule à l'écran, gardée dans l'adresse pour survivre à un rechargement
type SectionKey = 'team' | 'board' | 'locations' | 'secrets' | 'campaign'
const hasDials = computed(() => !!campaign.value && automationOn(campaign.value as any, 'dials'))
const sections = computed(() => {
  const c = campaign.value
  const list: { key: SectionKey; label: string; count?: number }[] = [{ key: 'team', label: 'Équipe' }]
  if (game.value.hasGuardians || hasDials.value) list.push({ key: 'board', label: 'Plateau' })
  list.push(
    { key: 'locations', label: 'Notes de lieux', count: c?.locations.length ?? 0 },
    { key: 'secrets', label: 'Secrets et statuts', count: c?.secrets.length ?? 0 },
    { key: 'campaign', label: 'Campagne' }
  )
  return list
})
const section = computed<SectionKey>(() => sections.value.find(s => s.key === route.query.rubrique)?.key ?? 'team')
const go = (key: SectionKey) => navigateTo({ query: key === 'team' ? {} : { rubrique: key } }, { replace: true })
// Détail montré sur toutes les fiches sous les trois jauges
const PANELS = [{ key: 'resources', label: 'Ressources' }, { key: 'traits', label: 'Caractéristiques et cartes' }] as const
const panel = ref<'resources' | 'traits'>('resources')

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
    <!-- En-tête : où l'on est, et les espaces de la campagne. Aucune action ici. -->
    <header class="bg-stone-800/50 border-b border-stone-700" :class="tablet ? 'py-2' : 'py-4'">
      <div class="container mx-auto px-4">
        <NuxtLink v-if="!tablet" to="/" class="min-h-[44px] inline-flex items-center gap-1 text-stone-300 hover:text-amber-400 text-sm">
          <span aria-hidden="true">←</span> Toutes les campagnes
        </NuxtLink>
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 class="font-bold text-amber-400" :class="tablet ? 'text-xl' : 'text-3xl'">{{ campaign?.name || 'Chargement…' }}</h1>
          <p class="text-stone-300">
            {{ game.title }}
            <template v-if="game.chapters.length"> · Chapitre <strong class="text-white">{{ campaign?.currentChapter ?? 'non choisi' }}</strong></template>
          </p>
        </div>
        <CampaignTabs v-if="!tablet" :campaign-id="campaignId" active="save" />
      </div>
    </header>

    <!-- Rubriques de la fiche : une seule à l'écran -->
    <nav v-if="campaign" class="sticky top-0 z-30 bg-stone-900 border-b border-stone-700" aria-label="Rubriques de la fiche">
      <div class="container mx-auto px-4 flex gap-1 overflow-x-auto">
        <button
            v-for="s in sections" :key="s.key" type="button"
            class="shrink-0 min-h-[48px] px-4 font-semibold border-b-4 whitespace-nowrap"
            :class="section === s.key ? 'border-white text-white underline bg-stone-800' : 'border-transparent text-stone-300 hover:bg-stone-800'"
            :aria-current="section === s.key ? 'page' : undefined"
            @click="go(s.key)"
        >{{ s.label }}<span v-if="s.count !== undefined" class="ml-2 px-2 py-0.5 rounded bg-black/40 text-sm font-normal">{{ s.count }}</span></button>
      </div>
    </nav>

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
        <section v-show="section === 'team'" aria-label="Équipe">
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

        <!-- PLATEAU : ce qui est posé sur la table -->
        <section v-show="section === 'board'" aria-label="Plateau" class="grid gap-6 lg:grid-cols-2 items-start">
          <div v-if="game.hasGuardians">
            <h2 class="mb-3 text-xl font-bold text-amber-400">Précurseurs, gardiens et menhirs</h2>
            <CampaignMarkers :campaign="campaign" :location-names="locationNames" @changed="loadCampaign" @notice="locationNotice = $event" />
          </div>
          <div v-if="hasDials">
            <h2 class="mb-3 text-xl font-bold text-amber-400">Cadrans</h2>
            <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
              <CampaignDials :campaign-id="campaignId" :dials="(campaign as any).dials ?? []" @changed="loadCampaign" />
            </div>
          </div>
        </section>

        <!-- NOTES DE LIEUX : entrées et notes du groupe (le contenu des cartes est dans l'administration), lieux retirés -->
        <section v-show="section === 'locations'" aria-label="Lieux">
          <div class="mb-4 flex flex-wrap gap-2">
            <button type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="openCreateModal">+ Noter un lieu</button>
            <button v-if="game.hasReplacements" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="showReplacementModal = true">
              Lieux retirés<span class="ml-2 px-2 py-0.5 rounded bg-black/40 text-sm font-normal">{{ replacements.length }}</span>
            </button>
          </div>
          <CampaignLocationsList :campaign="campaign" :game="game" :location-names="locationNames" :location-images="locationImages" @view="openViewModal" @edit="openEditModal" @changed="loadCampaign" />
        </section>

        <!-- SECRETS ET STATUTS : ce que le journal fait noter -->
        <section v-show="section === 'secrets'" aria-label="Secrets et statuts">
          <div class="mb-6 p-4 bg-stone-800/40 border border-stone-700 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-xl font-bold text-amber-400">Statuts</h2>
              <p class="text-sm text-stone-300">Les statuts de la fiche de sauvegarde, cochés au fil du journal.</p>
            </div>
            <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="showStatusModal = true">Ouvrir les statuts</button>
          </div>
          <CampaignSecrets :campaign="campaign" :secret-names="secretNames" @changed="loadCampaign" />
        </section>

        <!-- CAMPAGNE : chapitre, sauvegardes, réglages -->
        <section v-show="section === 'campaign'" aria-label="Campagne" class="grid gap-4 lg:grid-cols-2 items-start">
          <div v-if="game.chapters.length" class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
            <h2 class="text-xl font-bold text-amber-400">Chapitre</h2>
            <p class="mt-1 text-stone-300">En cours : <strong class="text-white">{{ campaign.currentChapter ?? 'aucun' }}</strong></p>
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="showEndChapter = true">{{ campaign.currentChapter ? 'Fin de chapitre' : 'Choisir le chapitre' }}</button>
              <NuxtLink :to="`/campaigns/${campaignId}/chapters`" class="min-h-[44px] px-4 inline-flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold">Suivi des chapitres</NuxtLink>
            </div>
          </div>
          <div v-else class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
            <h2 class="text-xl font-bold text-amber-400">Chapitres</h2>
            <NuxtLink :to="`/campaigns/${campaignId}/chapters`" class="mt-3 min-h-[44px] px-4 inline-flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold">Suivi des chapitres</NuxtLink>
          </div>
          <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl">
            <h2 class="text-xl font-bold text-amber-400">Sauvegardes</h2>
            <p class="mt-1 text-sm text-stone-300">Garder l'état de la partie, ou revenir à un état gardé.</p>
            <button type="button" class="mt-3 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="showSaveModal = true">Ouvrir les sauvegardes</button>
          </div>
          <div class="p-4 bg-stone-800/40 border border-stone-700 rounded-xl lg:col-span-2">
            <h2 class="text-xl font-bold text-amber-400">Automatismes</h2>
            <p class="mt-1 mb-3 text-sm text-stone-300">Les règles que l'appli applique seule. Chacune peut être coupée si le groupe préfère la gérer à la main.</p>
            <CampaignAutomation :campaign="(campaign as any)" @changed="loadCampaign" />
          </div>
        </section>
      </template>
    </main>

    <CampaignLocationModal :open="showModal" :campaign-id="campaignId" :game="game" :location-names="locationNames" :mode="modalMode" :location="editingLocation" @close="showModal = false" @changed="loadCampaign" />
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

    <CampaignStatusesModal :open="showStatusModal" :campaign-id="campaignId" @close="showStatusModal = false" />
    <EndChapterModal v-if="showEndChapter && campaign" :campaign="campaign" @close="showEndChapter = false" @done="showEndChapter = false; loadCampaign()" />
    <CampaignReplacementsModal :open="showReplacementModal" :campaign-id="campaignId" :campaign="campaign" :location-names="locationNames" @close="showReplacementModal = false" @changed="loadCampaign" />
    <CampaignSavesModal :open="showSaveModal" :campaign-id="campaignId" :campaign="campaign" @close="showSaveModal = false" @changed="loadCampaign" />
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="save" />
  </div>
</template>
