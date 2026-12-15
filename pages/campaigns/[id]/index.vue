<script setup lang="ts">
import { useCampaignSync } from '~/composables/useCampaignSync'
import { useTabletMode } from '~/composables/useTabletMode'
import type { TraitKey } from '~/utils/games'
import { formatMenhirDial, parseMenhirDial } from '~/utils/rules/menhirs'
import { readTracks, trackLimit } from '~/utils/rules/day'
import { characterStates } from '~/utils/rules/states'
import { DECK_CARD_COST, traitCost } from '~/utils/rules/progression'
import { automationOn, type AutomationKey } from '~/utils/automation'
import { getGame, findCharacter, describeCharacter, selectableCharacters, resolveLocation, pickStats, TRAITS, MIN_CHARACTERS, MAX_CHARACTERS } from '~/utils/games'

interface Entry {
  id?: number
  number: number
  info: string
  status: 'explored' | 'partial' | 'unknown' | null
}

interface Location {
  id: number
  number: number
  name: string
  dream: string | null
  nightmare: string | null
  hasMenhir: boolean
  menhirNote: string | null
  entries: Entry[]
  notes: string | null
}

interface Character {
  id: number
  characterType: string
  playerName: string
  food: number
  wealth: number
  experience: number
  magic: number
  prosperity: number
  reputation: number
  aggression: number
  courage: number
  pragmatism: number
  empathy: number
  caution: number
  spirituality: number
  energy: number
  health: number
  terror: number
  locationNumber: number | null
  traitCards: TraitCard[]
}

interface TraitCard {
  id: number
  trait: TraitKey
  number: number
}

interface CampaignSecret {
  id: number
  number: number
  characterId: number | null
}

interface SaveCharacter {
  id: number
  characterType: string
  playerName: string
  food: number
  wealth: number
  experience: number
  magic: number
  prosperity: number
  reputation: number
  aggression: number
  courage: number
  pragmatism: number
  empathy: number
  caution: number
  spirituality: number
  energy: number
  health: number
  terror: number
  locationNumber: number | null
}

interface Save {
  id: number
  name: string
  chapter: string | null
  createdAt: string
  characters: SaveCharacter[]
}

interface Replacement {
  id: number
  fromNumber: number
  toNumber: number
}

interface Menhir {
  id: number
  intensity: number | null // cadran ; null = menhir inactif
  locationNumber: number | null
}

interface Campaign {
  id: number
  name: string
  game: string
  chapterSlices: string
  currentChapter: string | null
  chapterHistory: string
  precursorLocation: number | null
  guardianLocation: number | null
  guardianName: string | null
  menhirs: Menhir[]
  secrets: CampaignSecret[]
  locations: Location[]
  characters: Character[]
  replacements: Replacement[]
}

interface StatusItem {
  id: number
  name: string
  checkboxCount: number
  note: string | null
  noteAt: number | null
  noteBoxes: string | null
  checkedBoxes: string
  campaignStatusId: number | null
}

const route = useRoute()
const { tablet } = useTabletMode()
const campaignId = computed(() => parseInt(route.params.id as string))

const campaign = ref<Campaign | null>(null)
const loading = ref(true)
const showModal = ref(false)
const editingLocation = ref<Location | null>(null)
const modalMode = ref<'create' | 'edit' | 'view'>('create')
const isReadOnly = computed(() => modalMode.value === 'view')
const deleteConfirm = ref<Location | null>(null)
const searchQuery = ref('')

// Form data
const form = ref({
  number: 0,
  name: '',
  dream: '',
  nightmare: '',
  hasMenhir: false,
  menhirNote: '',
  entries: [] as Entry[],
  notes: ''
})

const formError = ref('')

// Character management
const showCharacterModal = ref(false)
const deleteCharacterConfirm = ref<Character | null>(null)
const characterForm = ref<{ characterType: string; playerName: string; support: string | null }>({
  characterType: '',
  playerName: '',
  support: null // plateau choisi, pour un personnage qui n'en a pas à lui
})
const characterFormError = ref('')
const charactersExpanded = ref(true)

// Tout ce qui dépend du jeu (personnages, libellés, ressources) vient d'ici
const game = computed(() => getGame(campaign.value?.game))
const labels = computed(() => game.value.labels)
// Le champ Cauchemar n'existe que dans Tainted Grail ; on le garde visible s'il contient déjà du texte
const showNightmare = computed(() => !!labels.value.nightmare || !!form.value.nightmare)
const canDeleteCharacter = computed(() => (campaign.value?.characters.length ?? 0) > MIN_CHARACTERS)

const showEndChapter = ref(false)

// Lieux retirés
const showReplacementModal = ref(false)
const replacementForm = ref({ fromNumber: null as number | null, toNumber: null as number | null })
const replacementError = ref('')
const locationNotice = ref('')
const replacements = computed<Replacement[]>(() => campaign.value?.replacements ?? [])
const removedNumbers = computed(() => new Set(replacements.value.map(r => r.fromNumber)))

function effectiveLocation(number: number) {
  return resolveLocation(number, replacements.value)
}

// Référentiel commun des noms de lieux, chargé une fois
const locationNames = ref<Record<string, string>>({})
// Illustration de chaque lieu du jeu (chemin sous /content), quand le contenu est importé
const locationImages = ref<Record<string, string>>({})
const secretNames = ref<Record<string, string>>({})

// Nom d'un lieu : celui saisi dans la campagne, sinon celui du référentiel
function locationName(number: number) {
  return campaign.value?.locations.find(l => l.number === number)?.name || locationNames.value[number]
}

// Nouveau lieu : le numéro saisi préremplit le nom depuis le référentiel
function prefillLocationName() {
  if (modalMode.value === 'create' && !form.value.name.trim() && form.value.number) {
    form.value.name = locationNames.value[form.value.number] ?? ''
  }
}

// Status management
const showStatusModal = ref(false)
const statuses = ref<StatusItem[]>([])
const statusLoading = ref(false)
const statusSearchQuery = ref('')

// Save management
const showSaveModal = ref(false)
const saves = ref<Save[]>([])
const savesLoading = ref(false)
const newSaveName = ref('')
const saveError = ref('')
const deleteSaveConfirm = ref<Save | null>(null)

// Normalisation : supprime accents + lowercase
const normalizeString = (str: string) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Statuts filtres par recherche intelligente
const filteredStatuses = computed(() => {
  if (!statusSearchQuery.value.trim()) {
    return statuses.value
  }
  const query = statusSearchQuery.value.trim().toLowerCase()
  const normalizedQuery = normalizeString(query)

  return statuses.value.filter((status: StatusItem) => {
    const normalizedName = normalizeString(status.name)
    return normalizedName.includes(normalizedQuery) || status.name.toLowerCase().includes(query)
  })
})

// Alphabet pour navigation rapide dans la liste des statuts
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

function firstLetterNormalized(name: string): string {
  return normalizeString(name).charAt(0).toUpperCase()
}

const availableStatusLetters = computed<Set<string>>(() => {
  const set = new Set<string>()
  for (const s of statuses.value) set.add(firstLetterNormalized(s.name))
  return set
})

function scrollToStatusLetter(letter: string) {
  if (!availableStatusLetters.value.has(letter)) return
  // Si une recherche est active, on l'efface pour que la liste compl\u00e8te soit visible
  if (statusSearchQuery.value) statusSearchQuery.value = ''
  nextTick(() => {
    const target = statuses.value.find((s: StatusItem) => firstLetterNormalized(s.name) === letter)
    if (!target) return
    const el = document.querySelector(`[data-status-id="${target.id}"]`)
    if (el && typeof (el as HTMLElement).scrollIntoView === 'function') {
      (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  })
}

// Personnages disponibles (non encore dans la campagne)
const availableCharacterTypes = computed(() => {
  const usedTypes = campaign.value?.characters.map((c: Character) => c.characterType) ?? []
  return selectableCharacters(game.value, campaign.value?.characters ?? [])
})

// Locations filtrees par recherche
const filteredLocations = computed(() => {
  if (!campaign.value?.locations) return []
  if (!searchQuery.value.trim()) {
    return campaign.value.locations
  }
  const query = searchQuery.value.trim().toLowerCase()
  // Chercher un lieu retiré fait aussi apparaître son remplaçant
  const asked = parseInt(query)
  const target = Number.isInteger(asked) ? effectiveLocation(asked) : null
  return campaign.value.locations.filter(loc =>
    loc.number.toString().includes(query) ||
    loc.name.toLowerCase().includes(query) ||
    loc.number === target
  )
})

// Bandeau quand la recherche porte exactement sur un lieu retiré
const searchReplacement = computed(() => {
  const asked = parseInt(searchQuery.value.trim())
  if (!Number.isInteger(asked) || String(asked) !== searchQuery.value.trim()) return null
  const target = effectiveLocation(asked)
  return target !== asked ? { from: asked, to: target } : null
})

// Charger la campagne et ses lieux
async function loadCampaign() {
  loading.value = true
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
  form.value = {
    number: 0,
    name: '',
    dream: '',
    nightmare: '',
    hasMenhir: false,
    menhirNote: '',
    entries: [],
    notes: ''
  }
  formError.value = ''
  showModal.value = true
}

function fillFormFromLocation(location: Location) {
  editingLocation.value = location
  form.value = {
    number: location.number,
    name: location.name,
    dream: location.dream || '',
    nightmare: location.nightmare || '',
    hasMenhir: location.hasMenhir,
    menhirNote: location.menhirNote || '',
    entries: location.entries.map(e => ({
      id: e.id,
      number: e.number,
      info: e.info || '',
      status: e.status
    })),
    notes: location.notes || ''
  }
  formError.value = ''
}

// Ouvrir le modal en lecture
function openViewModal(location: Location) {
  modalMode.value = 'view'
  fillFormFromLocation(location)
  showModal.value = true
}

// Ouvrir le modal pour editer
function openEditModal(location: Location, event?: Event) {
  if (event) event.stopPropagation()
  modalMode.value = 'edit'
  fillFormFromLocation(location)
  showModal.value = true
}

// Basculer du mode "view" vers "edit" depuis l'intérieur du modal
function switchToEditMode() {
  if (editingLocation.value) modalMode.value = 'edit'
}

// Ajouter une entree au formulaire
function addEntry() {
  form.value.entries.push({
    number: 0,
    info: '',
    status: null
  })
}

// Supprimer une entree du formulaire
function removeEntry(index: number) {
  form.value.entries.splice(index, 1)
}

// Sauvegarder (creer ou modifier)
async function saveLocation() {
  formError.value = ''

  if (!form.value.number || !form.value.name.trim()) {
    formError.value = 'Le numero et le nom sont requis'
    return
  }

  // Verifier que toutes les entrees ont un numero
  const invalidEntry = form.value.entries.find(e => !e.number)
  if (invalidEntry) {
    formError.value = 'Toutes les entrees doivent avoir un numero'
    return
  }

  try {
    const data = {
      number: form.value.number,
      name: form.value.name.trim(),
      dream: form.value.dream.trim() || null,
      nightmare: form.value.nightmare.trim() || null,
      hasMenhir: form.value.hasMenhir,
      menhirNote: form.value.hasMenhir ? (form.value.menhirNote.trim() || null) : null,
      entries: form.value.entries.map(e => ({
        number: e.number,
        info: e.info?.trim() || null,
        status: e.status
      })),
      notes: form.value.notes.trim() || null
    }

    if (editingLocation.value) {
      await $fetch(`/api/campaigns/${campaignId.value}/locations/${editingLocation.value.id}`, {
        method: 'PUT',
        body: data
      })
    } else {
      await $fetch(`/api/campaigns/${campaignId.value}/locations`, {
        method: 'POST',
        body: data
      })
    }

    showModal.value = false
    await loadCampaign()
  } catch (e: any) {
    formError.value = e.data?.statusMessage || 'Erreur lors de la sauvegarde'
  }
}

// Confirmer suppression
function confirmDelete(location: Location, event: Event) {
  event.stopPropagation()
  deleteConfirm.value = location
}

// Supprimer un lieu
async function deleteLocation() {
  if (!deleteConfirm.value) return

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/locations/${deleteConfirm.value.id}`, {
      method: 'DELETE'
    })
    deleteConfirm.value = null
    await loadCampaign()
  } catch (e: any) {
    console.error('Erreur suppression:', e)
  }
}

// Naviguer vers le detail d'un lieu
function goToLocation(location: Location) {
  navigateTo(`/campaigns/${campaignId.value}/locations/${location.id}`)
}

// Compter les entrees explorees
function getExploredCount(entries: Entry[]) {
  return entries.filter(e => e.status === 'explored').length
}

// === Character Management ===

function openCharacterModal() {
  characterForm.value = {
    characterType: availableCharacterTypes.value[0]?.name || '',
    playerName: '',
    support: null
  }
  characterFormError.value = ''
  showCharacterModal.value = true
}

async function createCharacter() {
  characterFormError.value = ''

  if (!characterForm.value.characterType) {
    characterFormError.value = 'Choisissez un personnage'
    return
  }

  if (!characterForm.value.playerName.trim()) {
    characterFormError.value = 'Entrez votre prenom'
    return
  }

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters`, {
      method: 'POST',
      body: {
        characterType: characterForm.value.characterType,
        playerName: characterForm.value.playerName.trim(),
        support: characterForm.value.support
      }
    })
    showCharacterModal.value = false
    await loadCampaign()
  } catch (e: any) {
    characterFormError.value = e.data?.statusMessage || 'Erreur lors de la creation'
  }
}

// Un automatisme est-il en service dans cette campagne ? (utils/automation.ts)
function auto(key: AutomationKey) {
  return automationOn(campaign.value as any, key)
}

// Actions de la journée : explorer (1 énergie), passer, revenir sur un « passé » donné par erreur
const actionError = ref('')
const groupOpen = ref(false)
const rewardOpen = ref(false)
async function act(character: Character, action: 'explore' | 'pass' | 'unpass') {
  actionError.value = ''
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}/action`, { method: 'POST', body: { action } })
    await loadCampaign()
  } catch (e: any) {
    actionError.value = e?.data?.statusMessage ?? "L'action a échoué"
  }
}
// Une carte Combat ou Diplomatie ajoutée au paquet
async function buyDeckCard(character: Character) {
  if (character.experience < DECK_CARD_COST) return
  await updateCharacterStat(character, 'experience', -DECK_CARD_COST)
}

// Énergie de base d'un personnage qui a une piste (au-dessus, ce sont des cases bonus) ; null sinon
function energyBase(character: Character): number | null {
  return readTracks((character as any).tracks)?.energy ?? null
}

async function updateCharacterStat(character: Character, stat: string, delta: number) {
  const newValue = (character as any)[stat] + delta
  if (newValue < 0) return
  // Une piste s'arrête à sa dernière case (énergie avec ses bonus, santé de base, fin de la terreur)
  const limit = trackLimit((character as any).tracks, stat)
  if (delta > 0 && limit !== null && newValue > limit) return
  // L'énergie ne dépasse jamais la santé
  if (stat === 'energy' && delta > 0 && limit !== null && auto('energyCap') && newValue > character.health) return
  // Un point de caractéristique se paie en expérience, selon le total de la paire opposée
  const body: Record<string, number> = { [stat]: newValue }
  if (delta > 0 && auto('exp') && TRAITS.some(t => t.key === stat)) {
    const cost = traitCost(character as any, stat as any)
    if (character.experience < cost) {
      actionError.value = `${character.characterType} : ce point coûte ${cost} Exp, il n'en a que ${character.experience}`
      return
    }
    if (!confirm(`Ce point coûte ${cost} Exp à ${character.characterType}. Confirmer ?`)) return
    body.experience = character.experience - cost
  }
  actionError.value = ''

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}`, {
      method: 'PUT',
      body
    })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur mise a jour:', e)
  }
}

async function updateCharacterLocation(character: Character, event: Event) {
  const input = event.target as HTMLInputElement
  const asked = input.value ? parseInt(input.value) : null
  // Un lieu retiré mène à son remplaçant (le serveur fait la même chose)
  const value = asked !== null ? effectiveLocation(asked) : null
  locationNotice.value = asked !== null && value !== asked
    ? `${character.characterType} : le lieu ${asked} est retiré, il va au lieu ${value}.`
    : ''
  if (asked !== null && value !== asked) input.value = String(value)

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}`, {
      method: 'PUT',
      body: { locationNumber: value }
    })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur mise a jour lieu:', e)
  }
}

// Corriger le prénom du joueur d'un personnage
const editingPlayer = ref<number | null>(null)
const playerDraft = ref('')

function startEditPlayer(character: Character) {
  editingPlayer.value = character.id
  playerDraft.value = character.playerName
}

async function savePlayerName(character: Character) {
  const name = playerDraft.value.trim()
  editingPlayer.value = null
  if (!name || name === character.playerName) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}`, {
      method: 'PUT',
      body: { playerName: name }
    })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur mise a jour joueur:', e)
  }
}

// Précurseur et gardien : lieu où ils se trouvent, s'ils sont en jeu
// Lit un numéro de lieu saisi (champ texte, sans flèches) et applique les lieux retirés.
// Renvoie undefined si la saisie n'est pas un numéro valide.
function readLocationInput(input: HTMLInputElement, label: string): number | null | undefined {
  const raw = input.value.trim()
  if (!raw) return null
  const asked = parseInt(raw)
  if (!Number.isInteger(asked) || asked < 1 || String(asked) !== raw) return undefined
  const value = effectiveLocation(asked)
  locationNotice.value = value !== asked ? `${label} : le lieu ${asked} est retiré, il va au lieu ${value}.` : ''
  input.value = String(value)
  return value
}

async function updateMarkerLocation(key: 'precursorLocation' | 'guardianLocation', label: string, event: Event) {
  const value = readLocationInput(event.target as HTMLInputElement, label)
  if (value === undefined) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/markers`, { method: 'PUT', body: { [key]: value } })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur mise a jour ' + label + ':', e)
  }
}

async function updateGuardianName(event: Event) {
  const name = (event.target as HTMLInputElement).value
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/markers`, { method: 'PUT', body: { guardianName: name } })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur mise a jour gardien:', e)
  }
}

// Menhirs posés sur le plateau
async function addMenhir() {
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/menhirs`, { method: 'POST', body: {} })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur ajout menhir:', e)
  }
}

async function updateMenhir(menhir: Menhir, field: 'intensity' | 'locationNumber', event: Event) {
  const input = event.target as HTMLInputElement
  let value: number | null | undefined
  if (field === 'locationNumber') {
    value = readLocationInput(input, 'Menhir')
  } else {
    value = parseMenhirDial(input.value)
  }
  if (value === undefined) {
    input.value = field === 'intensity' ? formatMenhirDial(menhir.intensity) : String(menhir.locationNumber ?? '')
    return
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/menhirs/${menhir.id}`, { method: 'PUT', body: { [field]: value } })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur mise a jour menhir:', e)
  }
}

// ===== Secrets : du groupe, ou d'un personnage =====
const secretForm = ref({ number: '', owner: '' }) // owner '' = le groupe
const secretError = ref('')

// Secrets rangés par propriétaire : le groupe d'abord, puis chaque personnage
const secretGroups = computed(() => {
  const secrets = campaign.value?.secrets ?? []
  const groups = [{ key: 'group', label: 'Groupe', items: secrets.filter(s => s.characterId === null) }]
  for (const c of campaign.value?.characters ?? []) {
    groups.push({ key: String(c.id), label: c.characterType, items: secrets.filter(s => s.characterId === c.id) })
  }
  return groups.filter(g => g.items.length || g.key === 'group')
})

async function addSecret() {
  secretError.value = ''
  const number = parseInt(secretForm.value.number.trim())
  if (!Number.isInteger(number) || number < 1) {
    secretError.value = 'Indiquez le numéro du secret'
    return
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/secrets`, {
      method: 'POST',
      body: { number, characterId: secretForm.value.owner ? Number(secretForm.value.owner) : null }
    })
    secretForm.value.number = ''
    await loadCampaign()
  } catch (e: any) {
    secretError.value = e.data?.statusMessage || "Erreur lors de l'ajout du secret"
  }
}

async function moveSecret(secret: CampaignSecret, event: Event) {
  const owner = (event.target as HTMLSelectElement).value
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/secrets/${secret.id}`, {
      method: 'PUT',
      body: { characterId: owner ? Number(owner) : null }
    })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur déplacement secret:', e)
  }
}

async function deleteSecret(secret: CampaignSecret) {
  if (!confirm(`Retirer le secret ${secret.number} ?`)) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/secrets/${secret.id}`, { method: 'DELETE' })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur suppression secret:', e)
  }
}

// ===== Cartes de caractéristique (achetables dès 2 dans la caractéristique) =====
const MIN_TRAIT_FOR_CARD = 2
const cardFormFor = ref<number | null>(null) // personnage dont le formulaire est ouvert
const cardForm = ref({ trait: '' as TraitKey | '', number: '' })
const cardError = ref('')

function traitShort(key: string) {
  return TRAITS.find(t => t.key === key)?.short ?? key
}

function buyableTraits(character: Character) {
  return TRAITS.filter(t => character[t.key] >= MIN_TRAIT_FOR_CARD)
}

function openCardForm(character: Character) {
  cardFormFor.value = character.id
  cardForm.value = { trait: buyableTraits(character)[0]?.key ?? '', number: '' }
  cardError.value = ''
}

async function addCard(character: Character) {
  cardError.value = ''
  const number = parseInt(cardForm.value.number.trim())
  if (!cardForm.value.trait || !Number.isInteger(number) || number < 1) {
    cardError.value = 'Choisissez la caractéristique et le numéro'
    return
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}/cards`, {
      method: 'POST',
      body: { trait: cardForm.value.trait, number }
    })
    cardFormFor.value = null
    await loadCampaign()
  } catch (e: any) {
    cardError.value = e.data?.statusMessage || "Erreur lors de l'ajout de la carte"
  }
}

async function deleteCard(character: Character, card: TraitCard) {
  if (!confirm(`Retirer la carte ${card.number} (${traitShort(card.trait)}) de ${character.characterType} ?`)) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/characters/${character.id}/cards/${card.id}`, { method: 'DELETE' })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur suppression carte:', e)
  }
}

async function deleteMenhir(menhir: Menhir) {
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/menhirs/${menhir.id}`, { method: 'DELETE' })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur suppression menhir:', e)
  }
}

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

function getCharacterColor(type: string) {
  return findCharacter(game.value, type)?.color ?? 'from-stone-600 to-stone-800'
}

// === Lieux retirés ===

function openReplacementModal() {
  replacementForm.value = { fromNumber: null, toNumber: null }
  replacementError.value = ''
  showReplacementModal.value = true
}

async function saveReplacement() {
  replacementError.value = ''
  const { fromNumber, toNumber } = replacementForm.value
  if (!fromNumber || !toNumber) {
    replacementError.value = 'Indiquez le lieu retiré et son remplaçant'
    return
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/replacements`, {
      method: 'POST',
      body: { fromNumber, toNumber }
    })
    replacementForm.value = { fromNumber: null, toNumber: null }
    await loadCampaign()
  } catch (e: any) {
    replacementError.value = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  }
}

async function deleteReplacement(replacement: Replacement) {
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/replacements/${replacement.id}`, { method: 'DELETE' })
    await loadCampaign()
  } catch (e) {
    console.error('Erreur suppression lieu retiré:', e)
  }
}

// === Status Management ===

async function openStatusModal() {
  showStatusModal.value = true
  statusSearchQuery.value = ''
  await loadStatuses()
}

async function loadStatuses() {
  statusLoading.value = true
  try {
    statuses.value = await $fetch<StatusItem[]>(`/api/campaigns/${campaignId.value}/statuses`)
  } catch (e) {
    console.error('Erreur chargement statuts:', e)
  } finally {
    statusLoading.value = false
  }
}

function isBoxChecked(status: StatusItem, boxNumber: number): boolean {
  if (!status.checkedBoxes) return false
  const checked = status.checkedBoxes.split(',').map(Number)
  return checked.includes(boxNumber)
}

function checkedCount(status: StatusItem): number {
  return status.checkedBoxes ? status.checkedBoxes.split(',').filter(n => Number(n) > 0).length : 0
}

// La consigne d'un statut devient active quand ses cases précises sont toutes cochées,
// ou quand assez de cases quelconques le sont
function isNoteActive(status: StatusItem): boolean {
  if (!status.note) return false
  if (status.noteBoxes) {
    return status.noteBoxes.split(',').map(Number).every(n => isBoxChecked(status, n))
  }
  return status.noteAt !== null && checkedCount(status) >= status.noteAt
}

async function toggleStatusBox(status: StatusItem, boxNumber: number) {
  const checked = status.checkedBoxes ? status.checkedBoxes.split(',').map(Number).filter(n => n > 0) : []

  let newChecked: number[]
  if (checked.includes(boxNumber)) {
    newChecked = checked.filter(n => n !== boxNumber)
  } else {
    newChecked = [...checked, boxNumber].sort((a, b) => a - b)
  }

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/statuses/${status.id}`, {
      method: 'PUT',
      body: { checkedBoxes: newChecked.join(',') }
    })
    // Mettre a jour localement
    status.checkedBoxes = newChecked.join(',')
  } catch (e) {
    console.error('Erreur mise a jour statut:', e)
  }
}

// === Save Management ===

async function openSaveModal() {
  showSaveModal.value = true
  newSaveName.value = ''
  saveError.value = ''
  await loadSaves()
}

async function loadSaves() {
  savesLoading.value = true
  try {
    saves.value = await $fetch<Save[]>(`/api/campaigns/${campaignId.value}/saves`)
  } catch (e) {
    console.error('Erreur chargement sauvegardes:', e)
  } finally {
    savesLoading.value = false
  }
}

async function createSave() {
  saveError.value = ''

  if (!newSaveName.value.trim()) {
    saveError.value = 'Entrez un nom pour la sauvegarde'
    return
  }

  if (!campaign.value?.characters.length) {
    saveError.value = 'Aucun personnage a sauvegarder'
    return
  }

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/saves`, {
      method: 'POST',
      body: {
        name: newSaveName.value.trim(),
        characters: campaign.value.characters.map((char: Character) => ({
          characterType: char.characterType,
          playerName: char.playerName,
          ...pickStats(char as unknown as Record<string, unknown>),
          locationNumber: char.locationNumber
        }))
      }
    })
    newSaveName.value = ''
    await loadSaves()
  } catch (e: unknown) {
    const error = e as { data?: { statusMessage?: string } }
    saveError.value = error.data?.statusMessage || 'Erreur lors de la sauvegarde'
  }
}

async function restoreSave(save: Save) {
  if (!confirm(`Restaurer la sauvegarde "${save.name}" ? Les stats actuelles seront ecrasees.`)) {
    return
  }

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/saves/${save.id}/restore`, {
      method: 'POST'
    })
    showSaveModal.value = false
    await loadCampaign()
  } catch (e) {
    console.error('Erreur restauration:', e)
  }
}

async function deleteSave() {
  if (!deleteSaveConfirm.value) return

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/saves/${deleteSaveConfirm.value.id}`, {
      method: 'DELETE'
    })
    deleteSaveConfirm.value = null
    await loadSaves()
  } catch (e) {
    console.error('Erreur suppression:', e)
  }
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// === Synchro WebSocket : refetch sur tout event entrant ===
const sync = useCampaignSync(campaignId.value)
const wsEvents = [
  'campaign.updated',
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
            <h1 class="text-3xl font-bold text-amber-400">{{ campaign?.name || 'Chargement...' }}</h1>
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
                @click="openSaveModal"
                class="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-semibold transition-colors flex items-center gap-2"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
              </svg>
              Sauvegardes
            </button>
            <button
                @click="openStatusModal"
                class="px-4 py-3 bg-purple-600 hover:bg-purple-500 rounded-lg font-semibold transition-colors flex items-center gap-2"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              Statuts
            </button>
            <button
                v-if="game.hasReplacements"
                @click="openReplacementModal"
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
              Nouveau Lieu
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
                  @click.stop="openCharacterModal"
                  class="px-4 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold transition-colors flex items-center gap-2 text-sm"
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
              <p class="text-stone-500 text-sm mt-1">Ajoutez de {{ MIN_CHARACTERS }} à {{ MAX_CHARACTERS }} personnages</p>
            </div>

            <!-- Automatismes de la campagne, et refus d'une action (énergie, expérience insuffisante…) -->
            <CampaignAutomation v-if="campaign.characters.length" class="mb-3" :campaign="(campaign as any)" @changed="loadCampaign" />
            <button v-if="campaign.characters.length && auto('group')" type="button" class="mb-3 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="groupOpen = true">Actions et dons</button>
            <button v-if="campaign.characters.length && auto('reward')" type="button" class="mb-3 ml-2 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="rewardOpen = true">Récompense</button>
            <span v-if="campaign.characters.length" class="mb-3 ml-2 inline-flex flex-wrap gap-2 text-white"><TableRolls :campaign-id="campaign.id" /></span>
            <RewardPanel v-if="rewardOpen" :campaign-id="campaign.id" :characters="(campaign.characters as any)" :energy-cap="auto('energyCap')" :replacements="(campaign as any).replacements ?? []" @changed="loadCampaign" @close="rewardOpen = false" />
            <GroupActionPanel v-if="groupOpen" :campaign-id="campaign.id" :characters="(campaign.characters as any)" :tiles="(campaign as any).boardTiles ?? []" :replacements="(campaign as any).replacements ?? []" @changed="loadCampaign" @close="groupOpen = false" />
            <p v-if="actionError" class="mb-3 p-2 rounded-lg border border-red-400 bg-red-900/40 text-sm text-white" role="alert">{{ actionError }}</p>

            <!-- Characters grid -->
            <div v-if="campaign.characters.length" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                  v-for="char in campaign.characters"
                  :key="char.id"
                class="relative bg-gradient-to-br rounded-xl p-4 border border-white/10"
                :class="getCharacterColor(char.characterType)"
            >
              <!-- Delete button -->
              <button
                  v-if="canDeleteCharacter"
                  @click="deleteCharacterConfirm = char"
                  class="absolute top-2 right-2 p-1 text-white/50 hover:text-red-400 hover:bg-black/20 rounded transition-colors"
                  title="Supprimer"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>

              <!-- Character info -->
              <div class="mb-3 pr-6">
                <h3 class="font-bold text-white text-lg">{{ char.characterType }}</h3>
                <!-- États déduits des compteurs, et « a passé » -->
                <p v-if="auto('states') || auto('actions')" class="flex flex-wrap gap-1">
                  <template v-if="auto('states')">
                    <span v-for="s in characterStates(char as any)" :key="s.key" class="px-1.5 rounded border border-white bg-black/50 text-xs font-bold uppercase text-white" :title="s.hint">{{ s.label }}</span>
                  </template>
                  <span v-if="auto('actions') && (char as any).passed" class="px-1.5 rounded border border-white/70 bg-black/50 text-xs font-bold uppercase text-white" title="Plus d'action avant demain">A passé</span>
                </p>
                <input
                    v-if="editingPlayer === char.id"
                    v-model="playerDraft"
                    type="text"
                    class="w-full min-h-[44px] px-2 bg-black/30 border border-white/30 rounded text-white focus:outline-none focus:border-amber-400"
                    @keyup.enter="savePlayerName(char)"
                    @keyup.esc="editingPlayer = null"
                    @blur="savePlayerName(char)"
                />
                <button
                    v-else
                    type="button"
                    class="min-h-[44px] -my-2 flex items-center gap-1 text-white/70 hover:text-white text-sm"
                    title="Modifier le nom du joueur"
                    @click="startEditPlayer(char)"
                >
                  {{ char.playerName }} <span class="text-white/40">✎</span>
                </button>
              </div>

              <!-- Stats -->
              <div class="space-y-2 mb-3">
                <div class="flex items-center justify-between bg-black/20 rounded px-2 py-1">
                  <span class="text-xs text-white/70">Energie</span>
                  <div class="flex items-center gap-1">
                    <button @click="updateCharacterStat(char, 'energy', -1)" class="w-5 h-5 flex items-center justify-center text-white/70 hover:text-white hover:bg-black/30 rounded">-</button>
                    <span v-if="energyBase(char) === null" class="min-w-6 text-center font-bold text-yellow-300">{{ char.energy }}</span>
                    <!-- Avec une piste : la valeur sur la base, et à part ce qui est du bonus (les cases au-dessus de la base) -->
                    <span v-else class="text-center font-bold text-yellow-300" :title="`Base ${energyBase(char)}, bonus possible jusqu'à +${trackLimit(char.tracks, 'energy')! - energyBase(char)!}`">{{ Math.min(char.energy, energyBase(char)!) }}<span class="text-xs font-normal text-white/60">/{{ energyBase(char) }}</span><span v-if="char.energy > energyBase(char)!" class="ml-1 px-1 rounded bg-black/40 text-xs font-semibold text-white">bonus +{{ char.energy - energyBase(char)! }}</span></span>
                    <button @click="updateCharacterStat(char, 'energy', 1)" class="w-5 h-5 flex items-center justify-center text-white/70 hover:text-white hover:bg-black/30 rounded">+</button>
                  </div>
                </div>
                <div class="flex items-center justify-between bg-black/20 rounded px-2 py-1">
                  <span class="text-xs text-white/70">Sante</span>
                  <div class="flex items-center gap-1">
                    <button @click="updateCharacterStat(char, 'health', -1)" class="w-5 h-5 flex items-center justify-center text-white/70 hover:text-white hover:bg-black/30 rounded">-</button>
                    <span class="min-w-6 text-center font-bold text-red-300">{{ char.health }}<span v-if="trackLimit(char.tracks, 'health') !== null" class="text-xs font-normal text-white/60">/{{ trackLimit(char.tracks, 'health') }}</span></span>
                    <button @click="updateCharacterStat(char, 'health', 1)" class="w-5 h-5 flex items-center justify-center text-white/70 hover:text-white hover:bg-black/30 rounded">+</button>
                  </div>
                </div>
                <div class="flex items-center justify-between bg-black/20 rounded px-2 py-1">
                  <span class="text-xs text-white/70">Terreur</span>
                  <div class="flex items-center gap-1">
                    <button @click="updateCharacterStat(char, 'terror', -1)" class="w-5 h-5 flex items-center justify-center text-white/70 hover:text-white hover:bg-black/30 rounded">-</button>
                    <span class="min-w-6 text-center font-bold text-purple-300">{{ char.terror }}<span v-if="trackLimit(char.tracks, 'terror') !== null" class="text-xs font-normal text-white/60">/{{ trackLimit(char.tracks, 'terror') }}</span></span>
                    <button @click="updateCharacterStat(char, 'terror', 1)" class="w-5 h-5 flex items-center justify-center text-white/70 hover:text-white hover:bg-black/30 rounded">+</button>
                  </div>
                </div>
              </div>

              <!-- Actions de la journée -->
              <div v-if="auto('actions')" class="flex gap-1 mb-3">
                <button type="button" class="flex-1 min-h-[44px] px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white disabled:opacity-40" :disabled="(char as any).passed || char.energy < 1" title="Action Exploration : 1 énergie" @click="act(char, 'explore')">Explorer −1</button>
                <button v-if="!(char as any).passed" type="button" class="flex-1 min-h-[44px] px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white" title="Plus d'action avant demain" @click="act(char, 'pass')">Passer</button>
                <button v-else type="button" class="flex-1 min-h-[44px] px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white" title="Annuler le « passé »" @click="act(char, 'unpass')">Reprendre</button>
              </div>
              <button v-if="auto('exp')" type="button" class="w-full min-h-[44px] mb-3 px-2 bg-black/30 hover:bg-black/50 rounded text-sm text-white disabled:opacity-40" :disabled="char.experience < DECK_CARD_COST" title="Ajouter une carte Combat ou Diplomatie à un paquet" @click="buyDeckCard(char)">Nouvelle carte de paquet : −{{ DECK_CARD_COST }} Exp</button>

              <!-- Caractéristiques (Tainted Grail) -->
              <div v-if="game.hasTraits" class="grid grid-cols-3 gap-1 text-xs mb-1">
                <div
                    v-for="t in TRAITS"
                    :key="t.key"
                    class="flex items-center justify-between bg-black/30 rounded px-2 py-1"
                    :title="t.label"
                >
                  <span class="text-white/70">{{ t.short }}</span>
                  <div class="flex items-center gap-1">
                    <button @click="updateCharacterStat(char, t.key, -1)" class="text-white/50 hover:text-white">-</button>
                    <span class="w-4 text-center text-white font-semibold">{{ char[t.key] }}</span>
                    <button @click="updateCharacterStat(char, t.key, 1)" class="text-white/50 hover:text-white">+</button>
                  </div>
                </div>
              </div>

              <!-- Cartes de caractéristique -->
              <div v-if="game.hasTraits" class="mb-2 text-xs">
                <div class="flex flex-wrap items-center gap-1">
                  <span class="text-white/70 mr-1">Cartes :</span>
                  <span v-if="!char.traitCards.length" class="text-white/40">aucune</span>
                  <button
                      v-for="card in char.traitCards"
                      :key="card.id"
                      type="button"
                      class="min-h-[32px] px-2 bg-black/30 rounded text-white hover:bg-red-900/60"
                      :title="`Retirer la carte ${card.number}`"
                      @click="deleteCard(char, card)"
                  >{{ traitShort(card.trait) }} {{ card.number }}</button>
                  <button
                      v-if="cardFormFor !== char.id"
                      type="button"
                      class="min-h-[32px] px-2 border border-white/30 rounded text-white/80 hover:bg-black/30"
                      @click="openCardForm(char)"
                  >+ Carte</button>
                </div>
                <div v-if="cardFormFor === char.id" class="mt-2 bg-black/30 rounded p-2 space-y-2">
                  <p v-if="!buyableTraits(char).length" class="text-white/70">
                    Il faut au moins {{ MIN_TRAIT_FOR_CARD }} dans une caractéristique pour acheter une carte.
                  </p>
                  <div v-else class="flex gap-1">
                    <select
                        v-model="cardForm.trait"
                        class="flex-1 min-w-0 min-h-[44px] px-1 bg-black/40 border border-white/30 rounded text-white"
                    >
                      <option v-for="t in buyableTraits(char)" :key="t.key" :value="t.key">{{ t.label }}</option>
                    </select>
                    <input
                        v-model="cardForm.number"
                        type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
                        class="w-16 min-h-[44px] text-center bg-black/40 border border-white/30 rounded text-white"
                        @keyup.enter="addCard(char)"
                    />
                    <button type="button" class="min-h-[44px] px-3 bg-amber-600 hover:bg-amber-500 rounded font-semibold" @click="addCard(char)">OK</button>
                  </div>
                  <p v-if="cardError" class="text-red-300">{{ cardError }}</p>
                  <button type="button" class="text-white/60 hover:text-white" @click="cardFormFor = null">Fermer</button>
                </div>
              </div>

              <!-- Resources (selon le jeu) -->
              <div class="grid grid-cols-2 gap-1 text-xs">
                <div
                    v-for="res in game.resources"
                    :key="res.key"
                    class="flex items-center justify-between bg-black/20 rounded px-2 py-1"
                >
                  <span class="text-white/70">{{ res.label }}</span>
                  <div class="flex items-center gap-1">
                    <button @click="updateCharacterStat(char, res.key, -1)" class="text-white/50 hover:text-white">-</button>
                    <span class="w-4 text-center text-white">{{ char[res.key] }}</span>
                    <button @click="updateCharacterStat(char, res.key, 1)" class="text-white/50 hover:text-white">+</button>
                  </div>
                </div>
              </div>

              <!-- Location -->
              <div class="mt-2 flex items-center justify-between bg-black/20 rounded px-2 py-1">
                <span class="text-xs text-white/70 flex items-center gap-1">
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  </svg>
                  Lieu
                </span>
                <input
                    :value="char.locationNumber || ''"
                    type="number"
                    min="1"
                    placeholder="-"
                    class="w-12 text-center text-xs bg-black/30 border border-white/20 rounded px-1 py-0.5 text-amber-300 focus:outline-none focus:border-amber-500"
                    @change="updateCharacterLocation(char, $event)"
                />
              </div>
            </div>
          </div>
        </div>
        </div>

        <!-- Précurseur, gardien et menhirs : hors du cadre des personnages -->
        <div v-if="game.hasGuardians" class="mb-8 bg-stone-800/40 rounded-xl border border-stone-700 p-4 space-y-2">
              <div class="flex flex-wrap items-center gap-2 bg-stone-900/50 border border-stone-700 rounded-lg px-3 py-2">
                <span class="font-semibold text-stone-200 w-24">Précurseur :</span>
                <span class="text-sm text-stone-400">Lieu</span>
                <input
                    :value="campaign.precursorLocation ?? ''"
                    type="text" inputmode="numeric" pattern="[0-9]*" placeholder="—"
                    class="w-16 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
                    @change="updateMarkerLocation('precursorLocation', 'Précurseur', $event)"
                />
                <span v-if="campaign.precursorLocation && locationName(campaign.precursorLocation)" class="text-sm text-stone-400">
                  {{ locationName(campaign.precursorLocation) }}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-2 bg-stone-900/50 border border-stone-700 rounded-lg px-3 py-2">
                <span class="font-semibold text-stone-200 w-24">Gardien :</span>
                <input
                    :value="campaign.guardianName ?? ''"
                    type="text" placeholder="Nom du gardien"
                    class="flex-1 min-w-[8rem] min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded text-white focus:outline-none focus:border-amber-500"
                    @change="updateGuardianName($event)"
                />
                <span class="text-sm text-stone-400">Lieu</span>
                <input
                    :value="campaign.guardianLocation ?? ''"
                    type="text" inputmode="numeric" pattern="[0-9]*" placeholder="—"
                    class="w-16 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
                    @change="updateMarkerLocation('guardianLocation', 'Gardien', $event)"
                />
                <span v-if="campaign.guardianLocation && locationName(campaign.guardianLocation)" class="text-sm text-stone-400">
                  {{ locationName(campaign.guardianLocation) }}
                </span>
              </div>

              <div
                  v-for="m in campaign.menhirs"
                  :key="m.id"
                  class="flex flex-wrap items-center gap-2 bg-stone-900/50 border border-stone-700 rounded-lg px-3 py-2"
              >
                <span class="font-semibold text-emerald-300 w-24">Menhir :</span>
                <input
                    :value="formatMenhirDial(m.intensity)"
                    type="text"
                    class="w-14 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
                    title="Cadran : de x à 0 tant qu'il est actif, « - » quand il est inactif"
                    @change="updateMenhir(m, 'intensity', $event)"
                />
                <span class="text-stone-500">;</span>
                <span class="text-sm text-stone-400">Lieu</span>
                <input
                    :value="m.locationNumber ?? ''"
                    type="text" inputmode="numeric" pattern="[0-9]*" placeholder="—"
                    class="w-16 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
                    @change="updateMenhir(m, 'locationNumber', $event)"
                />
                <span v-if="m.locationNumber && locationName(m.locationNumber)" class="text-sm text-stone-400">
                  {{ locationName(m.locationNumber) }}
                </span>
                <button
                    type="button"
                    class="ml-auto w-11 h-11 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
                    title="Retirer ce menhir"
                    @click="deleteMenhir(m)"
                >✕</button>
              </div>

              <button
                  type="button"
                  class="min-h-[44px] px-4 bg-emerald-800/60 hover:bg-emerald-700/60 border border-emerald-700 rounded-lg text-sm font-semibold"
                  @click="addMenhir"
              >+ Ajouter un menhir</button>
        </div>

        <!-- Secrets : du groupe ou d'un personnage -->
        <div class="mb-8 bg-stone-800/40 rounded-xl border border-stone-700 p-4">
          <h2 class="text-xl font-bold text-amber-400 mb-3">Secrets ({{ campaign.secrets.length }})</h2>

          <form class="flex flex-wrap items-center gap-2 mb-3" @submit.prevent="addSecret">
            <input
                v-model="secretForm.number"
                type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
                class="w-20 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
            />
            <span v-if="secretForm.number && secretNames[secretForm.number]" class="text-sm text-stone-400">
              {{ secretNames[secretForm.number] }}
            </span>
            <select
                v-model="secretForm.owner"
                class="min-h-[44px] px-2 bg-black/30 border border-stone-600 rounded text-white"
            >
              <option value="">Groupe</option>
              <option v-for="c in campaign.characters" :key="c.id" :value="String(c.id)">{{ c.characterType }}</option>
            </select>
            <button type="submit" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Ajouter</button>
          </form>
          <p v-if="secretError" class="mb-3 p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">{{ secretError }}</p>

          <div v-for="g in secretGroups" :key="g.key" class="mb-2">
            <h3 class="text-sm font-semibold text-stone-400 mb-1">{{ g.label }}</h3>
            <p v-if="!g.items.length" class="text-sm text-stone-500">Aucun secret</p>
            <ul v-else class="divide-y divide-stone-700/60">
              <li v-for="s in g.items" :key="s.id" class="flex flex-wrap items-center gap-2 py-1">
                <span class="font-bold text-amber-400 w-12">{{ s.number }}</span>
                <span class="flex-1 min-w-[6rem] text-stone-300">{{ secretNames[s.number] ?? '' }}</span>
                <select
                    :value="s.characterId === null ? '' : String(s.characterId)"
                    class="min-h-[44px] px-2 bg-black/30 border border-stone-600 rounded text-white text-sm"
                    title="Propriétaire"
                    @change="moveSecret(s, $event)"
                >
                  <option value="">Groupe</option>
                  <option v-for="c in campaign.characters" :key="c.id" :value="String(c.id)">{{ c.characterType }}</option>
                </select>
                <button
                    type="button"
                    class="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
                    title="Retirer ce secret"
                    @click="deleteSecret(s)"
                >✕</button>
              </li>
            </ul>
          </div>
        </div>

        <!-- Locations Section -->
        <h2 class="text-xl font-bold text-amber-400 mb-4 flex items-center gap-2">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          Lieux
        </h2>

        <!-- Search bar -->
        <div class="mb-6">
          <div class="relative max-w-md">
            <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
                v-model="searchQuery"
                type="text"
                placeholder="Rechercher par numero ou nom..."
                class="w-full pl-12 pr-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <!-- Recherche d'un lieu retiré -->
        <div v-if="searchReplacement" class="mb-4 max-w-md p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-200 text-sm">
          Le lieu {{ searchReplacement.from }} est retiré : prenez le lieu
          <span class="font-bold text-amber-400">{{ searchReplacement.to }}</span>
          <template v-if="locationName(searchReplacement.to)"> ({{ locationName(searchReplacement.to) }})</template>.
        </div>

        <!-- Empty state -->
        <div v-if="campaign.locations.length === 0" class="text-center py-16">
          <svg class="w-16 h-16 mx-auto text-stone-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <p class="text-stone-400 text-lg">Aucun lieu enregistre</p>
          <p class="text-stone-500 mt-2">Commencez par ajouter votre premier lieu</p>
        </div>

        <!-- No results -->
        <div v-else-if="filteredLocations.length === 0" class="text-center py-16">
          <p class="text-stone-400 text-lg">Aucun lieu trouve pour "{{ searchQuery }}"</p>
        </div>

        <!-- Locations Table -->
        <div v-else class="overflow-x-auto bg-stone-800/40 border border-stone-700 rounded-xl">
          <table class="w-full text-sm">
            <thead class="bg-stone-800/80 text-stone-400">
              <tr>
                <th class="text-left py-2 px-3 font-medium w-16">#</th>
                <th class="text-left py-2 px-3 font-medium">Nom du lieu</th>
                <th class="text-center py-2 px-3 font-medium w-24">{{ labels.dream }}</th>
                <th class="text-center py-2 px-3 font-medium w-24">{{ labels.menhir }}</th>
                <th class="text-right py-2 px-3 font-medium w-24"></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="location in filteredLocations"
                :key="location.id"
                class="border-t border-stone-700/50 hover:bg-stone-700/30 cursor-pointer group"
                @click="openViewModal(location)"
              >
                <td class="py-2 px-3 font-bold" :class="removedNumbers.has(location.number) ? 'text-stone-500 line-through' : 'text-amber-400'">{{ location.number }}</td>
                <td class="py-2 px-3">
                  <img
                      v-if="locationImages[location.number]"
                      :src="`/content/${locationImages[location.number]}.thumb.jpg`"
                      alt=""
                      loading="lazy"
                      class="inline-block w-9 h-12 object-cover rounded mr-2 align-middle"
                  />
                  <span :class="removedNumbers.has(location.number) ? 'text-stone-500 line-through' : 'text-white'">{{ location.name }}</span>
                  <span v-if="removedNumbers.has(location.number)" class="ml-2 px-2 py-0.5 bg-red-900/50 text-red-300 rounded text-xs">
                    retiré → {{ effectiveLocation(location.number) }}
                  </span>
                </td>
                <td class="py-2 px-3 text-center">
                  <span v-if="location.dream" class="text-blue-400" :title="`Texte de ${labels.dream} renseigné`">✓</span>
                  <span v-else class="text-stone-600">—</span>
                </td>
                <td class="py-2 px-3 text-center">
                  <span v-if="location.hasMenhir" class="text-emerald-400" :title="labels.menhir">✓</span>
                  <span v-else class="text-stone-600">—</span>
                </td>
                <td class="py-2 px-3 text-right">
                  <div class="inline-flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      class="p-1.5 text-stone-400 hover:text-amber-400 hover:bg-stone-600 rounded transition-colors"
                      title="Modifier"
                      @click.stop="openEditModal(location, $event)"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button
                      class="p-1.5 text-stone-400 hover:text-red-400 hover:bg-stone-600 rounded transition-colors"
                      title="Supprimer"
                      @click.stop="confirmDelete(location, $event)"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Stats -->
        <div v-if="campaign.locations.length" class="mt-6 text-sm text-stone-500">
          {{ campaign.locations.length }} lieu(x) enregistre(s)
        </div>
      </template>
    </main>

    <!-- Create/Edit Modal -->
    <Teleport to="body">
      <div
          v-if="showModal"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="showModal = false"
      >
        <div class="bg-stone-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          <div class="p-6 border-b border-stone-700 flex items-center justify-between gap-4">
            <h2 class="text-xl font-bold text-amber-400">
              {{ modalMode === 'view' ? 'Détails du lieu' : (modalMode === 'edit' ? 'Modifier le lieu' : 'Nouveau lieu') }}
            </h2>
            <div v-if="modalMode === 'view' && editingLocation" class="flex gap-2">
              <NuxtLink
                :to="`/campaigns/${campaignId}/locations/${editingLocation.id}`"
                class="px-3 py-2 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm transition-colors"
                title="Gérer les entrées de ce lieu"
              >📋 Entrées</NuxtLink>
              <button
                type="button"
                class="px-3 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg text-sm font-semibold transition-colors"
                @click="switchToEditMode"
              >✎ Modifier</button>
            </div>
          </div>

          <form @submit.prevent="saveLocation" class="p-6 space-y-5">
            <!-- Error -->
            <div v-if="formError" class="p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
              {{ formError }}
            </div>

            <!-- Number & Name -->
            <div class="grid grid-cols-4 gap-4">
              <div>
                <label class="block text-sm font-medium text-stone-400 mb-2">Numero *</label>
                <input
                    v-model.number="form.number"
                    type="number"
                    min="1"
                    :disabled="isReadOnly"
                    @change="prefillLocationName"
                    class="w-full px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-70 disabled:cursor-default"
                    required
                />
              </div>
              <div class="col-span-3">
                <label class="block text-sm font-medium text-stone-400 mb-2">Nom *</label>
                <input
                    v-model="form.name"
                    type="text"
                    :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none disabled:opacity-70 disabled:cursor-default"
                    placeholder="Nom du lieu"
                    required
                />
              </div>
            </div>

            <!-- Dream / Nightmare -->
            <div class="grid gap-4" :class="showNightmare ? 'grid-cols-2' : 'grid-cols-1'">
              <div>
                <label class="block text-sm font-medium text-blue-400 mb-2">{{ labels.dream }}</label>
                <textarea
                    v-model="form.dream"
                    rows="2"
                    :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-blue-900/20 border border-blue-800 rounded-lg focus:border-blue-500 focus:outline-none resize-none disabled:opacity-70 disabled:cursor-default"
                    :placeholder="`Information : ${labels.dream}...`"
                ></textarea>
              </div>
              <div v-if="showNightmare">
                <label class="block text-sm font-medium text-purple-400 mb-2">{{ labels.nightmare || 'Cauchemar' }}</label>
                <textarea
                    v-model="form.nightmare"
                    rows="2"
                    :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-purple-900/20 border border-purple-800 rounded-lg focus:border-purple-500 focus:outline-none resize-none disabled:opacity-70 disabled:cursor-default"
                    placeholder="Information du cauchemar..."
                ></textarea>
              </div>
            </div>

            <!-- Menhir -->
            <div class="space-y-3">
              <label class="flex items-center gap-3 cursor-pointer">
                <input
                    v-model="form.hasMenhir"
                    type="checkbox"
                    :disabled="isReadOnly"
                    class="w-5 h-5 rounded text-emerald-600 bg-stone-700 border-stone-600 disabled:cursor-default"
                />
                <span>Présence : {{ labels.menhir }}</span>
              </label>
              <div v-if="form.hasMenhir">
                <input
                    v-model="form.menhirNote"
                    type="text"
                    :disabled="isReadOnly"
                    class="w-full px-4 py-3 bg-emerald-900/20 border border-emerald-800 rounded-lg focus:border-emerald-500 focus:outline-none disabled:opacity-70 disabled:cursor-default"
                    :placeholder="`Note : ${labels.menhir}...`"
                />
              </div>
            </div>

            <!-- Entries -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <label class="text-sm font-medium text-stone-400">Entrees</label>
                <button
                    v-if="!isReadOnly"
                    type="button"
                    @click="addEntry"
                    class="px-3 py-1 text-sm bg-stone-700 hover:bg-stone-600 rounded-lg transition-colors flex items-center gap-1"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                  </svg>
                  Ajouter
                </button>
              </div>

              <div v-if="form.entries.length === 0" class="text-center py-4 text-stone-500 text-sm bg-stone-700/30 rounded-lg">
                Aucune entree. Cliquez sur "Ajouter" pour en creer une.
              </div>

              <div v-for="(entry, index) in form.entries" :key="index" class="bg-stone-700/50 rounded-lg p-4 space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-24">
                    <label class="block text-xs text-stone-500 mb-1">Numero</label>
                    <input
                        v-model.number="entry.number"
                        type="number"
                        min="1"
                        :disabled="isReadOnly"
                        class="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none text-sm disabled:opacity-70 disabled:cursor-default"
                        placeholder="#"
                    />
                  </div>
                  <div class="flex-1">
                    <label class="block text-xs text-stone-500 mb-1">Status</label>
                    <select
                        v-model="entry.status"
                        :disabled="isReadOnly"
                        class="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none text-sm disabled:opacity-70 disabled:cursor-default"
                    >
                      <option :value="null">Non defini</option>
                      <option value="explored">Explore</option>
                      <option value="partial">Partiel</option>
                      <option value="unknown">Inconnu</option>
                    </select>
                  </div>
                  <button
                      v-if="!isReadOnly"
                      type="button"
                      @click="removeEntry(index)"
                      class="mt-5 p-2 text-red-400 hover:bg-red-900/30 rounded-lg transition-colors"
                      title="Supprimer"
                  >
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div>
                  <label class="block text-xs text-stone-500 mb-1">Information</label>
                  <input
                      v-model="entry.info"
                      type="text"
                      :disabled="isReadOnly"
                      class="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none text-sm disabled:opacity-70 disabled:cursor-default"
                      placeholder="Description de l'entree..."
                  />
                </div>
              </div>
            </div>

            <!-- Notes -->
            <div>
              <label class="block text-sm font-medium text-stone-400 mb-2">Notes</label>
              <textarea
                  v-model="form.notes"
                  rows="3"
                  :disabled="isReadOnly"
                  class="w-full px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-amber-500 focus:outline-none resize-none disabled:opacity-70 disabled:cursor-default"
                  placeholder="Notes sur ce lieu..."
              ></textarea>
            </div>

            <!-- Actions -->
            <div class="flex gap-3 pt-4">
              <button
                  type="button"
                  @click="showModal = false"
                  class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold transition-colors"
              >
                {{ isReadOnly ? 'Fermer' : 'Annuler' }}
              </button>
              <button
                  v-if="!isReadOnly"
                  type="submit"
                  class="flex-1 px-6 py-3 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold transition-colors"
              >
                {{ modalMode === 'edit' ? 'Modifier' : 'Creer' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- Delete Confirmation Modal -->
    <Teleport to="body">
      <div
          v-if="deleteConfirm"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="deleteConfirm = null"
      >
        <div class="bg-stone-800 rounded-2xl w-full max-w-md p-6">
          <h2 class="text-xl font-bold text-red-400 mb-4">Supprimer ce lieu ?</h2>
          <p class="text-stone-300 mb-6">
            Etes-vous sur de vouloir supprimer
            <span class="font-semibold text-amber-400">#{{ deleteConfirm.number }} - {{ deleteConfirm.name }}</span> ?
            Cette action est irreversible.
          </p>
          <div class="flex gap-3">
            <button
                @click="deleteConfirm = null"
                class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold transition-colors"
            >
              Annuler
            </button>
            <button
                @click="deleteLocation"
                class="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 rounded-lg font-semibold transition-colors"
            >
              Supprimer
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Add Character Modal -->
    <Teleport to="body">
      <div
          v-if="showCharacterModal"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="showCharacterModal = false"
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
              <p v-if="availableCharacterTypes.length === 0" class="text-stone-500 text-sm mt-2">
                Tous les personnages sont deja dans la campagne
              </p>
            </div>

            <!-- Player name -->
            <div>
              <label class="block text-sm font-medium text-stone-400 mb-2">Votre prenom *</label>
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
                  @click="showCharacterModal = false"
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
            Etes-vous sur de vouloir supprimer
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
    <Teleport to="body">
      <div
          v-if="showStatusModal"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="showStatusModal = false"
      >
        <div class="bg-stone-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
          <!-- Header fixe -->
          <div class="sticky top-0 bg-stone-800 rounded-t-2xl border-b border-stone-700 z-10">
            <div class="p-6 flex items-center justify-between">
              <h2 class="text-xl font-bold text-purple-400 flex items-center gap-2">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
                Statuts de la campagne
              </h2>
              <button
                  @click="showStatusModal = false"
                  class="p-2 text-stone-400 hover:text-white hover:bg-stone-700 rounded-lg transition-colors"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <!-- Barre alphabet (navigation rapide) -->
            <div class="px-6 pb-2">
              <div class="flex flex-wrap gap-1">
                <button
                  v-for="letter in ALPHABET"
                  :key="letter"
                  type="button"
                  :disabled="!availableStatusLetters.has(letter)"
                  class="w-7 h-7 rounded text-xs font-semibold transition-colors"
                  :class="availableStatusLetters.has(letter)
                    ? 'bg-stone-700 hover:bg-purple-600 text-white cursor-pointer'
                    : 'bg-stone-800 text-stone-600 cursor-not-allowed'"
                  @click="scrollToStatusLetter(letter)"
                >{{ letter }}</button>
              </div>
            </div>

            <!-- Champ de recherche -->
            <div class="px-6 pb-4">
              <div class="relative">
                <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                    v-model="statusSearchQuery"
                    type="text"
                    placeholder="Rechercher un statut..."
                    class="w-full pl-12 pr-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-purple-500 focus:outline-none"
                />
                <button
                    v-if="statusSearchQuery"
                    @click="statusSearchQuery = ''"
                    class="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-white"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <!-- Contenu scrollable -->
          <div class="flex-1 overflow-y-auto p-6">
            <!-- Loading -->
            <div v-if="statusLoading" class="flex justify-center py-8">
              <svg class="animate-spin h-8 w-8 text-purple-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>

            <!-- Empty state -->
            <div v-else-if="statuses.length === 0" class="text-center py-8 text-stone-400">
              Aucun statut disponible
            </div>

            <!-- No results -->
            <div v-else-if="filteredStatuses.length === 0" class="text-center py-8 text-stone-400">
              Aucun statut trouve pour "{{ statusSearchQuery }}"
            </div>

            <!-- Status table -->
            <table v-else class="w-full">
              <thead>
                <tr class="border-b border-stone-700">
                  <th class="text-left py-3 px-4 text-stone-400 font-medium">Nom du statut</th>
                  <th class="text-left py-3 px-4 text-stone-400 font-medium">Progression</th>
                </tr>
              </thead>
              <tbody>
                <tr
                    v-for="status in filteredStatuses"
                    :key="status.id"
                    :data-status-id="status.id"
                    class="border-b border-stone-700/50 hover:bg-stone-700/30 scroll-mt-4"
                >
                  <td class="py-4 px-4">
                    <span class="font-medium text-white">{{ status.name }}</span>
                    <p
                        v-if="status.note"
                        class="mt-1 text-xs rounded px-2 py-1"
                        :class="isNoteActive(status) ? 'bg-amber-500/20 text-amber-200 font-semibold' : 'text-stone-400'"
                    >
                      <span v-if="isNoteActive(status)">⚠ </span>{{ status.note }}
                    </p>
                  </td>
                  <td class="py-4 px-4">
                    <div class="flex items-center gap-2 flex-wrap">
                      <button
                          v-for="n in status.checkboxCount"
                          :key="n"
                          @click="toggleStatusBox(status, n)"
                          class="w-8 h-8 rounded border-2 flex items-center justify-center transition-all"
                          :class="isBoxChecked(status, n)
                            ? 'bg-purple-600 border-purple-500 text-white'
                            : 'bg-stone-700 border-stone-600 text-stone-500 hover:border-purple-500'"
                      >
                        <span v-if="isBoxChecked(status, n)">
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                        <span v-else class="text-xs">{{ n }}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <!-- Compteur de resultats -->
            <div v-if="!statusLoading && statuses.length > 0" class="mt-4 text-sm text-stone-500 text-center">
              {{ filteredStatuses.length }} / {{ statuses.length }} statut(s)
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <EndChapterModal
        v-if="showEndChapter && campaign"
        :campaign="campaign"
        @close="showEndChapter = false"
        @done="showEndChapter = false; loadCampaign()"
    />

    <!-- Lieux retirés -->
    <Teleport to="body">
      <div
          v-if="showReplacementModal"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="showReplacementModal = false"
      >
        <div class="bg-stone-800 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
          <div class="p-6 border-b border-stone-700 flex items-center justify-between">
            <h2 class="text-xl font-bold text-red-400">Lieux retirés</h2>
            <button
                class="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-white hover:bg-stone-700 rounded-lg"
                title="Fermer"
                @click="showReplacementModal = false"
            >✕</button>
          </div>

          <div class="p-6 space-y-5">
            <p class="text-sm text-stone-400">
              Quand un lieu est retiré, chaque fois qu'il est demandé on prend son remplaçant à la place.
            </p>

            <form class="space-y-3" @submit.prevent="saveReplacement">
              <div v-if="replacementError" class="p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
                {{ replacementError }}
              </div>
              <div class="flex items-end gap-2">
                <div class="flex-1">
                  <label class="block text-xs text-stone-400 mb-1">Lieu retiré</label>
                  <input
                      v-model.number="replacementForm.fromNumber"
                      type="number"
                      min="1"
                      inputmode="numeric"
                      class="w-full min-h-[44px] px-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-red-500 focus:outline-none"
                  />
                </div>
                <span class="pb-3 text-stone-400">→</span>
                <div class="flex-1">
                  <label class="block text-xs text-stone-400 mb-1">Remplacé par</label>
                  <input
                      v-model.number="replacementForm.toNumber"
                      type="number"
                      min="1"
                      inputmode="numeric"
                      class="w-full min-h-[44px] px-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>
              <button
                  type="submit"
                  class="w-full min-h-[44px] px-4 py-2 bg-red-700 hover:bg-red-600 rounded-lg font-semibold transition-colors"
              >Retirer ce lieu</button>
              <p class="text-xs text-stone-500">Retirer un lieu déjà retiré change son remplaçant.</p>
            </form>

            <div v-if="replacements.length === 0" class="text-center py-4 text-stone-500 text-sm">
              Aucun lieu retiré
            </div>
            <ul v-else class="divide-y divide-stone-700">
              <li v-for="r in replacements" :key="r.id" class="flex items-center justify-between gap-3 py-2">
                <span>
                  <span class="line-through text-stone-400">{{ r.fromNumber }}</span>
                  <span class="text-stone-500"> → </span>
                  <span class="font-bold text-amber-400">{{ r.toNumber }}</span>
                  <span v-if="effectiveLocation(r.fromNumber) !== r.toNumber" class="text-stone-400">
                    → {{ effectiveLocation(r.fromNumber) }}
                  </span>
                  <span v-if="locationName(effectiveLocation(r.fromNumber))" class="text-stone-400 text-sm">
                    ({{ locationName(effectiveLocation(r.fromNumber)) }})
                  </span>
                </span>
                <button
                    class="w-11 h-11 shrink-0 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
                    title="Remettre ce lieu en jeu"
                    @click="deleteReplacement(r)"
                >✕</button>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Save Modal -->
    <Teleport to="body">
      <div
          v-if="showSaveModal"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="showSaveModal = false"
      >
        <div class="bg-stone-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
          <!-- Header fixe -->
          <div class="sticky top-0 bg-stone-800 rounded-t-2xl border-b border-stone-700 z-10">
            <div class="p-6 flex items-center justify-between">
              <h2 class="text-xl font-bold text-emerald-400 flex items-center gap-2">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                </svg>
                Sauvegardes
              </h2>
              <button
                  @click="showSaveModal = false"
                  class="p-2 text-stone-400 hover:text-white hover:bg-stone-700 rounded-lg transition-colors"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <!-- Nouvelle sauvegarde -->
            <div class="px-6 pb-4">
              <div v-if="saveError" class="mb-3 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
                {{ saveError }}
              </div>
              <div class="flex gap-2">
                <input
                    v-model="newSaveName"
                    type="text"
                    placeholder="Nom de la sauvegarde..."
                    class="flex-1 px-4 py-3 bg-stone-700 border border-stone-600 rounded-lg focus:border-emerald-500 focus:outline-none"
                    @keyup.enter="createSave"
                />
                <button
                    @click="createSave"
                    class="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-semibold transition-colors flex items-center gap-2"
                >
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                  </svg>
                  Sauvegarder
                </button>
              </div>
            </div>
          </div>

          <!-- Liste des sauvegardes -->
          <div class="flex-1 overflow-y-auto p-6">
            <!-- Loading -->
            <div v-if="savesLoading" class="flex justify-center py-8">
              <svg class="animate-spin h-8 w-8 text-emerald-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>

            <!-- Empty state -->
            <div v-else-if="saves.length === 0" class="text-center py-8 text-stone-400">
              <svg class="w-12 h-12 mx-auto mb-3 text-stone-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
              </svg>
              Aucune sauvegarde
            </div>

            <!-- Saves list -->
            <div v-else class="space-y-3">
              <div
                  v-for="save in saves"
                  :key="save.id"
                  class="bg-stone-700/50 rounded-xl p-4 border border-stone-600"
              >
                <div class="flex items-start justify-between mb-3">
                  <div>
                    <h3 class="font-bold text-white">
                      {{ save.name }}
                      <span v-if="save.chapter" class="ml-2 px-2 py-0.5 bg-amber-900/50 text-amber-300 rounded text-xs font-semibold">Chapitre {{ save.chapter }}</span>
                    </h3>
                    <p class="text-sm text-stone-400">{{ formatDate(save.createdAt) }}</p>
                  </div>
                  <div class="flex gap-2">
                    <button
                        @click="restoreSave(save)"
                        class="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1"
                        title="Restaurer"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Restaurer
                    </button>
                    <button
                        @click="deleteSaveConfirm = save"
                        class="p-2 text-stone-400 hover:text-red-400 hover:bg-stone-600 rounded-lg transition-colors"
                        title="Supprimer"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>

                <!-- Characters in save -->
                <div class="flex flex-wrap gap-2">
                  <div
                      v-for="char in save.characters"
                      :key="char.id"
                      class="px-3 py-1 bg-stone-600 rounded-lg text-sm"
                  >
                    <span class="font-medium">{{ char.characterType }}</span>
                    <span class="text-stone-400 ml-1">({{ char.playerName }})</span>
                    <span class="text-emerald-400 ml-2">E:{{ char.energy }} S:{{ char.health }} T:{{ char.terror }}</span>
                    <span v-if="char.locationNumber" class="text-amber-400 ml-2">Lieu #{{ char.locationNumber }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Delete Save Confirmation Modal -->
    <Teleport to="body">
      <div
          v-if="deleteSaveConfirm"
          class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          @click.self="deleteSaveConfirm = null"
      >
        <div class="bg-stone-800 rounded-2xl w-full max-w-md p-6">
          <h2 class="text-xl font-bold text-red-400 mb-4">Supprimer cette sauvegarde ?</h2>
          <p class="text-stone-300 mb-6">
            Etes-vous sur de vouloir supprimer la sauvegarde
            <span class="font-semibold text-emerald-400">"{{ deleteSaveConfirm.name }}"</span> ?
          </p>
          <div class="flex gap-3">
            <button
                @click="deleteSaveConfirm = null"
                class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold transition-colors"
            >
              Annuler
            </button>
            <button
                @click="deleteSave"
                class="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 rounded-lg font-semibold transition-colors"
            >
              Supprimer
            </button>
          </div>
        </div>
      </div>
    </Teleport>
    <TabletBar v-if="tablet" :campaign-id="campaignId" active="save" />
  </div>
</template>
