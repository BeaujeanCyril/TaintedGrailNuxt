<script setup lang="ts">
// Plateau : les cartes Lieu posées côte à côte, avec les pions dessus.
// Une carte est face visible (illustration, nom) ou face cachée (son dos et son numéro) :
// on note les numéros des quatre côtés d'une carte, les voisines arrivent face cachée,
// et on les dévoile le moment venu.
// Vue habituelle : un carré de 9 cartes ; le zoom élargit quand beaucoup de lieux sont reliés.
// Tout se fait au toucher (on choisit, puis on touche la destination) ou au glisser-déposer.
// Sur un écran tactile : un doigt fait glisser la carte, deux doigts la zooment.
import { characterSupport, findCharacter, getGame, resolveLocation } from '~/utils/games'
import { DIRECTIONS, NO_NEIGHBOR, effectiveSides, type Direction } from '~/utils/directions'
import { locationSymbolsFor } from '~/utils/locationSymbols'
import { cropFor, cropStyle, mergeOverlaps, type Overlaps } from '~/utils/cardCrop'
import { saveGameSettings, type OverlapPatch } from '~/composables/useGameSettings'
import BoardAlignPanel, { type AlignSide } from '~/components/BoardAlignPanel.vue'
import { litLocations } from '~/utils/rules/wyrd'
import { passageState, type PassageState } from '~/utils/rules/passage'
import type { TileAction } from '~/components/BoardTileSymbols.vue'
import type { BoardCampaign, BoardLinks, BoardTile, GameLocationInfo } from '~/composables/useBoardData'
import { useTabletMode } from '~/composables/useTabletMode'
import { automationOn } from '~/utils/automation'
import TabletOptionsDrawer from '~/components/TabletOptionsDrawer.vue'
import { useCardZoom, CARD_ZOOM_MIN, CARD_ZOOM_MAX } from '~/composables/useCardZoom'
import { useCardZeroMode } from '~/composables/useCardZeroMode'

type Pending =
  | { kind: 'place'; number: number }
  | { kind: 'move'; number: number }
  | { kind: 'char'; id: number }
  | { kind: 'marker'; id: number } // gardien ou précurseur à déplacer
interface Cell { x: number; y: number; tile: BoardTile | null; suggestion: number | null; closed: boolean }

const props = defineProps<{
  campaign: BoardCampaign
  gameLocations: Record<number, GameLocationInfo>
  links: BoardLinks
  editable?: boolean
  notesOnly?: boolean // consultation : toucher un lieu ouvre ses notes, rien ne fait avancer la partie
  heightClass?: string
  fill?: boolean // le plateau occupe toute la hauteur que lui laisse son parent (mode tablette)
  cardBleed?: number // marge des illustrations réglée dans l'administration ; à défaut, celle du jeu
  overlaps?: Overlaps // bande commune mesurée entre cartes voisines, pour un raccord exact
  wyrd?: boolean // ne montrer que les lieux éclairés par un menhir actif (si le jeu a cette règle)
}>()
const emit = defineEmits<{ changed: []; notes: [number] }>()

// Les illustrations sont dessinées pour se prolonger d'une carte à l'autre : les cartes se
// touchent, sans espace ni bordure. Chaque image déborde un peu de la carte (marge d'impression,
// où le dessin de la voisine est déjà répété) : on rogne cette marge, sinon le raccord est décalé.
// La marge dépend du jeu (cardBleed dans utils/games.ts).
const GAP = 0
const IMAGE_W = 1015
const IMAGE_H = 1488
// Le formulaire des côtés se lit comme la carte : en croix, la carte au milieu
const FORM_CELLS: (Direction | 'card' | null)[] = [null, 'N', null, 'W', 'card', 'E', null, 'S', null]

const game = computed(() => getGame(props.campaign.game))
const { optionsOpen } = useTabletMode()
const { zoom: cardZoom, setZoom: setCardZoom } = useCardZoom()
const { zeroMode, setZeroMode } = useCardZeroMode()
const hasMeasuredBackup = ref(false)
const zeroBusy = ref(false)
// Réglage de l'alignement en direct : aperçu (brouillon) par-dessus la valeur enregistrée pour le jeu
const alignOpen = ref(false)
const alignTile = ref<number | null>(null)
const alignPosition = ref<'bottom' | 'top'>('bottom')
const alignSaving = ref(false)
const alignError = ref('')
const bleedDraft = ref<number | null>(null)
const overlapDraft = ref<Overlaps>({})
const savedBleed = ref<number | null>(null)
const savedOverlaps = ref<Overlaps | null>(null)
const baseBleed = computed(() => savedBleed.value ?? props.cardBleed ?? game.value.cardBleed)
const bleedFraction = computed(() => bleedDraft.value ?? baseBleed.value)
// Mode « repartir de zéro » : aucune bande mesurée, seulement la coupe du jeu et les réglages à la main
const baseOverlaps = computed<Overlaps | undefined>(() => zeroMode.value ? {} : (savedOverlaps.value ?? props.overlaps))
const liveOverlaps = computed(() => mergeOverlaps(baseOverlaps.value, overlapDraft.value))
const bleed = computed(() => Math.round(IMAGE_W * bleedFraction.value))
const cardRatio = computed(() => (IMAGE_W - 2 * bleed.value) / (IMAGE_H - 2 * bleed.value))
const tiles = computed(() => props.campaign.boardTiles)
const tileAt = computed(() => new Map(tiles.value.map(t => [`${t.x},${t.y}`, t])))
const placed = computed(() => new Set(tiles.value.map(t => t.number)))

function effective(number: number) {
  return resolveLocation(number, props.campaign.replacements)
}
function locationName(number: number) {
  return props.gameLocations[number]?.name
    ?? props.campaign.locations.find(l => l.number === number)?.name
    ?? `Lieu ${number}`
}
function direction(key: Direction) {
  return DIRECTIONS.find(d => d.key === key)!
}

// Rognage de l'illustration d'une carte : d'après ses voisines face visible, côté par côté
function neighborsOf(tile: BoardTile) {
  const neighbors: Partial<Record<Direction, number>> = {}
  for (const d of DIRECTIONS) {
    const other = tileAt.value.get(`${tile.x + d.dx},${tile.y + d.dy}`)
    if (other?.revealed) neighbors[d.key] = other.number
  }
  return neighbors
}
function imageBox(tile: BoardTile) {
  return cropStyle(cropFor(tile.number, neighborsOf(tile), liveOverlaps.value, bleedFraction.value), cardZoom.value / 100)
}

// ----- panneau d'alignement : coupe de chaque côté de la carte choisie -----
const SIDE_LABELS: Record<Direction, string> = { N: 'Haut', E: 'Droite', S: 'Bas', W: 'Gauche' }
const alignTileData = computed(() => tiles.value.find(t => t.number === alignTile.value) ?? null)
const alignSides = computed<AlignSide[]>(() => {
  const tile = alignTileData.value
  if (!tile) return []
  const neighbors = neighborsOf(tile)
  const crop = cropFor(tile.number, neighbors, liveOverlaps.value, bleedFraction.value)
  return (Object.keys(neighbors) as Direction[]).map(d => ({
    key: d,
    label: SIDE_LABELS[d],
    percent: crop[d] * 100,
    measured: baseOverlaps.value?.[tile.number]?.[d]?.[neighbors[d]!] !== undefined
  }))
})
const alignDirty = computed(() => bleedDraft.value !== null || Object.keys(overlapDraft.value).length > 0)
function setBleedPercent(percent: number) {
  const value = Math.min(6, Math.max(0, Math.round(percent * 10) / 10)) / 100
  bleedDraft.value = Math.abs(value - baseBleed.value) < 1e-9 ? null : value
}
function nudgeSide(key: string, delta: number) {
  const tile = alignTileData.value
  if (!tile) return
  const d = key as Direction
  const neighbor = neighborsOf(tile)[d]
  if (neighbor === undefined) return
  const current = cropFor(tile.number, neighborsOf(tile), liveOverlaps.value, bleedFraction.value)[d]
  const crop = Math.min(0.1, Math.max(0, Math.round((current * 100 + delta) * 10) / 10 / 100))
  overlapDraft.value = mergeOverlaps(overlapDraft.value, { [tile.number]: { [d]: { [neighbor]: crop * 2 } } })
}
function cancelAlign() {
  bleedDraft.value = null
  overlapDraft.value = {}
  alignError.value = ''
}
function closeAlign() {
  alignOpen.value = false
  alignTile.value = null
  cancelAlign()
}
function openAlign() {
  alignOpen.value = true
  refreshBackupFlag()
  optionsOpen.value = false
  managing.value = false
  selected.value = null
  pending.value = null
  target.value = null
}

// ----- étendue de la grille : les cartes posées, une marge libre autour, au moins 3 x 3 -----
const bounds = computed(() => {
  const margin = props.editable ? 1 : 0
  let minX = 0, maxX = 0, minY = 0, maxY = 0
  if (tiles.value.length) {
    minX = Math.min(...tiles.value.map(t => t.x)) - margin
    maxX = Math.max(...tiles.value.map(t => t.x)) + margin
    minY = Math.min(...tiles.value.map(t => t.y)) - margin
    maxY = Math.max(...tiles.value.map(t => t.y)) + margin
  }
  while (maxX - minX < 2) { if ((maxX - minX) % 2 === 0) maxX++; else minX-- }
  while (maxY - minY < 2) { if ((maxY - minY) % 2 === 0) maxY++; else minY-- }
  return { minX, maxX, minY, maxY, cols: maxX - minX + 1, rows: maxY - minY + 1 }
})

const symbolLabels = computed(() => locationSymbolsFor(game.value))

// Côtés d'une carte dans cette campagne : les lieux retirés y sont déjà remplacés
function sidesOf(number: number) {
  return effectiveSides(number, props.links, props.campaign.replacements)
}

// Numéro attendu sur une case libre, d'après les côtés déjà notés des cartes voisines
function suggestion(x: number, y: number): number | null {
  for (const d of DIRECTIONS) {
    const neighbor = tileAt.value.get(`${x - d.dx},${y - d.dy}`)
    const expected = neighbor && sidesOf(neighbor.number)[d.key]
    if (expected && !placed.value.has(expected)) return expected
  }
  return null
}

// Cartes visibles qui touchent une case, avec le côté par lequel elles la touchent
function facingTiles(x: number, y: number) {
  return DIRECTIONS.flatMap((d) => {
    const tile = tileAt.value.get(`${x - d.dx},${y - d.dy}`)
    return tile && tile.revealed ? [{ tile, side: d.key }] : []
  })
}
// Case où une carte voisine indique « aucun lieu de ce côté » : on n'y propose plus rien
function isClosed(x: number, y: number) {
  return facingTiles(x, y).some(f => sidesOf(f.tile.number)[f.side] === NO_NEIGHBOR)
}

const cells = computed(() => {
  const list: Cell[] = []
  for (let y = bounds.value.minY; y <= bounds.value.maxY; y++) {
    for (let x = bounds.value.minX; x <= bounds.value.maxX; x++) {
      const tile = tileAt.value.get(`${x},${y}`) ?? null
      const expected = tile ? null : suggestion(x, y)
      list.push({ x, y, tile, suggestion: expected, closed: !tile && !expected && isClosed(x, y) })
    }
  }
  return list
})

// Les fenêtres de lecture ouvertes depuis le plateau (rêve, menhir) mettent en avant les personnages de la campagne
provideNameHighlights(() => props.campaign)
// … et disent si un statut ou une carte Secret cités sont détenus
provideHoldings(() => props.campaign.id)

// ----- pions -----
// La pastille porte l'initiale du personnage ; deux lettres si deux personnages de la campagne ont la même
function pawnLetter(name: string) {
  const initial = name.charAt(0).toUpperCase()
  const shared = props.campaign.characters.filter(c => c.characterType.charAt(0).toUpperCase() === initial).length > 1
  return shared ? initial + name.charAt(1).toLowerCase() : initial
}
function charactersAt(number: number) {
  return props.campaign.characters
    .filter(c => c.locationNumber && effective(c.locationNumber) === number)
    .map((c) => {
      const def = findCharacter(game.value, c.characterType)
      return {
        ...c,
        color: def?.color ?? 'from-stone-500 to-stone-700',
        letter: pawnLetter(c.characterType)
      }
    })
}
function menhirsAt(number: number) {
  return props.campaign.menhirs.filter(m => m.locationNumber && effective(m.locationNumber) === number)
}
// Gardiens et précurseurs posés sur cette carte
function markersAt(number: number, kind: 'guardian' | 'precursor') {
  return (props.campaign.markers ?? []).filter(m => m.kind === kind && m.locationNumber && effective(m.locationNumber) === number)
}

// ----- Wyrd : hors de portée d'un menhir actif, un lieu n'est plus visible -----
// Le volet de gestion montre tout : on doit pouvoir corriger une carte que le Wyrd recouvre.
const wyrdOn = computed(() => !!props.wyrd && game.value.hasWyrd && !managing.value)
const lit = computed(() => litLocations(tiles.value, props.campaign.menhirs, effective))
// Livret, « Menhirs et Wyrd » : on ne peut révéler un lieu que s'il est à portée d'un menhir actif,
// et à l'aube les lieux hors de portée sont défaussés. Exception : si le dernier menhir s'éteint,
// les derniers lieux restent en jeu et on peut continuer à s'en servir (au prix d'une perte à
// chaque aube). Sans aucun menhir actif, on montre donc les lieux, marqués « Sous le Wyrd ».
// Lieux de la campagne qui portent des notes (texte libre ou entrées relevées) : déjà chargés avec la campagne
const notedLocations = computed(() => new Set(
  props.campaign.locations
    .filter(l => (l.notes ?? '').trim() || (l.entries ?? []).length)
    .map(l => l.number)
))
const hasNotes = (number: number) => notedLocations.value.has(number)
const noMenhir = computed(() => lit.value.size === 0)
// Des effets de jeu font sortir de la portée des menhirs (Menhir Rudimentaire, entrée du journal
// qui ajoute un lieu, règles « Lieux hors de portée » des autres boîtes) : on peut donc ressortir
// un lieu de la brume à la main. Il reste marqué « Sous le Wyrd ». Choix gardé sur l'appareil.
const uncovered = ref<Set<number>>(new Set())
const uncoveredKey = computed(() => `tg-wyrd-shown-${props.campaign.id}`)
onMounted(() => {
  try { uncovered.value = new Set(JSON.parse(localStorage.getItem(uncoveredKey.value) ?? '[]')) } catch { /* stockage indisponible */ }
})
function setUncovered(number: number, shown: boolean) {
  const next = new Set(uncovered.value)
  if (shown) next.add(number)
  else next.delete(number)
  uncovered.value = next
  try { localStorage.setItem(uncoveredKey.value, JSON.stringify([...next])) } catch { /* stockage indisponible */ }
}
// Un lieu où se trouve un personnage reste visible, même hors de portée
function isFogged(tile: BoardTile) {
  return wyrdOn.value && !noMenhir.value && !lit.value.has(tile.number)
    && !uncovered.value.has(tile.number) && !charactersAt(tile.number).length
}
function isOutOfRange(tile: BoardTile) {
  return wyrdOn.value && !lit.value.has(tile.number)
    && (noMenhir.value || uncovered.value.has(tile.number) || charactersAt(tile.number).length > 0)
}
// Avec la règle du Wyrd, c'est le menhir qui décide de ce qu'on voit : un lieu éclairé (ou ressorti
// de la brume) est toujours montré face visible, et il se recouvre tout seul quand il sort de portée.
function faceUp(tile: BoardTile) {
  return tile.revealed || wyrdOn.value
}
function uncover(tile: BoardTile) {
  setUncovered(tile.number, true)
  if (!tile.revealed) setRevealed(tile, true)
}
// Pour la fenêtre du lieu : 'fog' = sous la brume, 'shown' = ressorti à la main, 'out' = visible mais hors de portée
function wyrdState(tile: BoardTile): 'fog' | 'shown' | 'out' | null {
  if (isFogged(tile)) return 'fog'
  if (!isOutOfRange(tile)) return null
  return uncovered.value.has(tile.number) && !noMenhir.value && !charactersAt(tile.number).length ? 'shown' : 'out'
}

// Lieux connus de la campagne qui ne sont pas encore sur le plateau
const unplaced = computed(() => {
  const numbers = new Set<number>()
  for (const l of props.campaign.locations) numbers.add(effective(l.number))
  for (const c of props.campaign.characters) if (c.locationNumber) numbers.add(effective(c.locationNumber))
  return [...numbers].filter(n => !placed.value.has(n)).sort((a, b) => a - b)
})

// ----- taille des cartes -----
const viewport = ref<HTMLElement | null>(null)
const size = ref({ w: 900, h: 600 })
const visible = ref(3) // nombre de cartes visibles en hauteur et en largeur ; fractionnaire pendant un pincement
const grid = ref<HTMLElement | null>(null)
const maxVisible = computed(() => Math.max(3, bounds.value.cols, bounds.value.rows))
const cell = computed(() => {
  const n = visible.value
  const h = Math.floor(Math.min((size.value.h - GAP * (n + 1)) / n, ((size.value.w - GAP * (n + 1)) / n) / cardRatio.value))
  const height = Math.max(90, h)
  return { h: height, w: Math.round(height * cardRatio.value) }
})
let observer: ResizeObserver | null = null

// Carte sur laquelle centrer la vue : celle où se trouvent le plus de personnages
const focus = computed(() => {
  let best: BoardTile | null = null
  let count = -1
  for (const t of tiles.value) {
    const n = charactersAt(t.number).length
    if (n > count) { best = t; count = n }
  }
  return best
})
const tileRefs = new Map<number, HTMLElement>()
function setTileRef(number: number, el: unknown) {
  if (el) tileRefs.set(number, el as HTMLElement)
  else tileRefs.delete(number)
}
function center() {
  nextTick(() => {
    const el = focus.value && tileRefs.get(focus.value.number)
    el?.scrollIntoView({ block: 'center', inline: 'center' })
  })
}
function setVisible(n: number) {
  visible.value = Math.min(maxVisible.value, Math.max(1, Math.round(n)))
  center()
}

// ----- zoom au pincement (deux doigts), et à la molette avec Ctrl (pavé tactile) -----
// Le point sous les doigts reste sous les doigts : on note quelle fraction de la grille il
// désigne, on change la taille des cartes, puis on fait défiler pour le ramener au même endroit.
async function zoomAt(n: number, clientX: number, clientY: number) {
  const view = viewport.value
  const el = grid.value
  if (!view || !el) return
  const before = el.getBoundingClientRect()
  const fx = (clientX - before.left) / before.width
  const fy = (clientY - before.top) / before.height
  visible.value = Math.min(maxVisible.value, Math.max(1, n))
  await nextTick()
  const after = el.getBoundingClientRect()
  view.scrollLeft += after.left + fx * after.width - clientX
  view.scrollTop += after.top + fy * after.height - clientY
}
let pinch: { distance: number; visible: number } | null = null
function spread(e: TouchEvent) {
  const [a, b] = [e.touches[0], e.touches[1]]
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2
  }
}
function onTouchStart(e: TouchEvent) {
  pinch = e.touches.length === 2 ? { distance: spread(e).distance, visible: visible.value } : null
}
function onTouchMove(e: TouchEvent) {
  if (!pinch || e.touches.length !== 2) return
  e.preventDefault() // sinon le navigateur zoome toute la page
  const now = spread(e)
  if (pinch.distance > 0 && now.distance > 0) zoomAt(pinch.visible * pinch.distance / now.distance, now.x, now.y)
}
function onTouchEnd(e: TouchEvent) {
  if (e.touches.length < 2) pinch = null
}
function onWheel(e: WheelEvent) {
  if (!e.ctrlKey) return
  e.preventDefault()
  zoomAt(visible.value * Math.exp(e.deltaY / 300), e.clientX, e.clientY)
}

onMounted(() => {
  if (viewport.value) {
    observer = new ResizeObserver(([entry]) => {
      size.value = { w: entry.contentRect.width, h: entry.contentRect.height }
    })
    observer.observe(viewport.value)
    // passive: false, pour pouvoir empêcher le zoom de page pendant un pincement
    viewport.value.addEventListener('touchstart', onTouchStart, { passive: true })
    viewport.value.addEventListener('touchmove', onTouchMove, { passive: false })
    viewport.value.addEventListener('touchend', onTouchEnd, { passive: true })
    viewport.value.addEventListener('touchcancel', onTouchEnd, { passive: true })
    viewport.value.addEventListener('wheel', onWheel, { passive: false })
  }
  center()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  const el = viewport.value
  if (!el) return
  el.removeEventListener('touchstart', onTouchStart)
  el.removeEventListener('touchmove', onTouchMove)
  el.removeEventListener('touchend', onTouchEnd)
  el.removeEventListener('touchcancel', onTouchEnd)
  el.removeEventListener('wheel', onWheel)
})
watch(() => focus.value?.number, center)

// ----- actions -----
const pending = ref<Pending | null>(null)
const selected = ref<number | null>(null) // carte dont le panneau est ouvert
// Carte « immaculée » : on peut masquer les noms et les numéros des cartes visibles.
// Choix d'affichage propre à l'écran, gardé dans le navigateur.
const showNames = ref(true)
const showNumbers = ref(true)
const showPassages = ref(true)
function readFlag(key: string) {
  try { return localStorage.getItem(key) !== '0' } catch { return true }
}
function toggleFlag(which: 'names' | 'numbers' | 'passages') {
  const flag = which === 'names' ? showNames : which === 'numbers' ? showNumbers : showPassages
  flag.value = !flag.value
  try { localStorage.setItem(`tg-board-${which}`, flag.value ? '1' : '0') } catch { /* stockage indisponible */ }
}
onMounted(() => {
  showNames.value = readFlag('tg-board-names')
  showNumbers.value = readFlag('tg-board-numbers')
  showPassages.value = readFlag('tg-board-passages')
})

// Passages entre cartes posées côte à côte (information seulement : le voyage a ses propres contrôles).
// Chaque paire n'est comptée qu'une fois : par son côté droit (E) et son côté bas (S).
// Les marques des passages verticaux sont repoussées vers le bord droit : le nom du lieu et les pions occupent la gauche.
interface Passage { key: string; state: PassageState; axis: 'h' | 'v'; left: number; top: number; a: number; b: number }
const passages = computed<Passage[]>(() => {
  if (!showPassages.value) return []
  const list: Passage[] = []
  for (const t of tiles.value) {
    if (isFogged(t)) continue
    for (const d of DIRECTIONS) {
      if (d.key !== 'E' && d.key !== 'S') continue
      const other = tileAt.value.get(`${t.x + d.dx},${t.y + d.dy}`)
      if (!other || isFogged(other)) continue
      const state = passageState(effective(t.number), effective(other.number), d.key, props.links, props.campaign.replacements)
      const col = t.x - bounds.value.minX
      const row = t.y - bounds.value.minY
      list.push(d.key === 'E'
        ? { key: `${t.number}-E`, state, axis: 'h', left: (col + 1) * cell.value.w, top: (row + 0.5) * cell.value.h, a: t.number, b: other.number }
        : { key: `${t.number}-S`, state, axis: 'v', left: (col + 0.9) * cell.value.w, top: (row + 1) * cell.value.h, a: t.number, b: other.number })
    }
  }
  return list
})
const PASSAGE_LABEL: Record<PassageState, string> = {
  open: 'passage ouvert (une clé de direction relie les deux cartes)',
  closed: 'passage fermé (aucune clé de direction ne relie les deux cartes)',
  unknown: 'passage inconnu (nos données ne disent rien sur ces deux côtés)'
}

const menhirAt = ref<number | null>(null) // lieu dont la fenêtre du menhir est ouverte
const dreamAt = ref<number | null>(null)  // lieu dont la fenêtre des rêves est ouverte

// Un symbole cliquable de la carte ouvre sa fenêtre, que le volet de gestion soit ouvert ou non
function openTile(action: TileAction, number: number) {
  if (action === 'menhir') menhirAt.value = number
  else dreamAt.value = number
}
const exploreTile = computed(() => {
  const number = managing.value ? null : selected.value
  return number === null ? null : tiles.value.find(t => t.number === number) ?? null
})

// Volet de gestion ouvert : toucher une carte la sélectionne pour la gérer, au lieu de proposer de l'explorer
const managing = ref(false)

const target = ref<{ x: number; y: number } | null>(null) // case libre où l'on pose une carte
const targetSuggestion = ref<number | null>(null)
const targetClosed = ref(false)
const error = ref('')
// Par côté : un numéro, « aucune carte », ou rien (on ne sait pas encore)
const linkForm = ref({} as Record<Direction, { value: string; none: boolean }>)

const selectedTile = computed(() => tiles.value.find(t => t.number === selected.value) ?? null)
const pendingLabel = computed(() => {
  const p = pending.value
  if (!p) return ''
  if (p.kind === 'char') {
    const c = props.campaign.characters.find(x => x.id === p.id)
    return `Touchez la carte où placer ${c?.characterType ?? 'le personnage'}.`
  }
  if (p.kind === 'marker') return `Touchez le lieu où placer ${markerName(p.id)}.`
  return `Touchez une case libre pour ${p.kind === 'move' ? 'déplacer' : 'poser'} le lieu ${p.number}.`
})

function resetLinkForm() {
  const known = selected.value ? sidesOf(selected.value) : {}
  linkForm.value = Object.fromEntries(DIRECTIONS.map(d => {
    const v = known[d.key]
    return [d.key, { value: v ? String(v) : '', none: v === NO_NEIGHBOR }]
  })) as Record<Direction, { value: string; none: boolean }>
}
watch(selected, resetLinkForm, { immediate: true })

async function run(action: () => Promise<unknown>, fallback: string) {
  error.value = ''
  try {
    await action()
    emit('changed')
    return true
  } catch (e: any) {
    error.value = e.data?.statusMessage || fallback
    return false
  }
}

async function place(number: number, x: number, y: number) {
  const ok = await run(() => $fetch(`/api/campaigns/${props.campaign.id}/board`, {
    method: 'POST',
    body: { number: effective(number), x, y }
  }), 'Impossible de poser la carte')
  if (ok) { pending.value = null; target.value = null }
}

async function setRevealed(tile: BoardTile, revealed: boolean) {
  await run(() => $fetch(`/api/campaigns/${props.campaign.id}/board/${tile.id}`, {
    method: 'PUT',
    body: { revealed }
  }), 'Impossible de retourner la carte')
}

// Coût d'un menhir à payer : la fenêtre « Actions et dons » s'ouvre avec ce coût et ceux qui sont dans le lieu
const menhirPay = ref<{ members: number[]; cost: Record<string, number> } | null>(null)
function payMenhir(cost: Record<string, number>) {
  const here = menhirAt.value
  const resolved = (n: number | null) => (n === null ? null : resolveLocation(n, props.campaign.replacements))
  menhirPay.value = { members: props.campaign.characters.filter(c => resolved(c.locationNumber) === here).map(c => c.id), cost }
}

// Action « une fois par jour » d'un lieu : prise ou libre (elle se libère toute seule à l'aube).
// Coupé : l'appli ne sait pas quels lieux ont cette mention (elle est imprimée sur la carte). À rallumer
// quand chaque lieu portera l'information dans l'administration.
const USED_ACTIONS = false
async function toggleAction(number: number) {
  const used = !(props.campaign.usedActions ?? []).includes(number)
  await run(() => $fetch(`/api/campaigns/${props.campaign.id}/used-actions`, { method: 'PUT', body: { number, used } }), "Impossible de noter l'action du lieu")
}

// Déplace un personnage. Avec la règle du voyage (utils/automation.ts), le serveur vérifie que le lieu
// est relié et débite 1 énergie ; s'il refuse, on propose le déplacement spécial, sans coût ni contrôle
// (un effet de jeu, une correction).
const { ask } = useConfirm()
// ----- gardiens et précurseurs : posés, nommés, déplacés et retirés depuis le plateau -----
const markerOpen = ref<number | null>(null) // pion dont la petite fenêtre est ouverte
const openMarker = computed(() => (props.campaign.markers ?? []).find(m => m.id === markerOpen.value) ?? null)
function markerName(id: number) {
  const m = (props.campaign.markers ?? []).find(x => x.id === id)
  return m?.kind === 'precursor' ? 'le précurseur' : (m?.name || 'le gardien')
}
const markerUrl = (id?: number) => `/api/campaigns/${props.campaign.id}/markers${id ? '/' + id : ''}`
async function addMarker(kind: 'guardian' | 'precursor', number: number) {
  let created: { id: number } | null = null
  const ok = await run(async () => { created = await $fetch<{ id: number }>(markerUrl(), { method: 'POST', body: { kind, locationNumber: number } }) }, 'Impossible de poser le pion')
  // Un gardien se nomme tout de suite : sa fenêtre s'ouvre
  if (ok && created && kind === 'guardian') markerOpen.value = (created as { id: number }).id
}
async function renameMarker(id: number, name: string) {
  if (await run(() => $fetch(markerUrl(id), { method: 'PUT', body: { name } }), 'Impossible de nommer le gardien')) markerOpen.value = null
}
async function moveMarker(id: number, number: number) {
  pending.value = null
  await run(() => $fetch(markerUrl(id), { method: 'PUT', body: { locationNumber: number } }), 'Impossible de déplacer le pion')
}
// Vaincu (gardien) ou retiré (précurseur) : il quitte le plateau
async function removeMarker(id: number) {
  const m = (props.campaign.markers ?? []).find(x => x.id === id)
  if (!m) return
  const guardian = m.kind === 'guardian'
  const question = guardian
    ? { title: `${m.name || 'Le gardien'} est vaincu ?`, text: 'Il quitte le plateau. Replacez sa carte au bas de son paquet Rencontre.', confirm: 'Gardien vaincu' }
    : { title: 'Retirer ce précurseur ?', text: 'Il quitte le plateau.', confirm: 'Retirer' }
  if (!await ask(question)) return
  if (await run(() => $fetch(markerUrl(id), { method: 'DELETE' }), 'Impossible de retirer le pion')) markerOpen.value = null
}
// Dernier voyage payé : dit en clair, parce que glisser un pion débite de l'énergie sans autre signe
const travelNote = ref('')
const TRAVEL_NOTE_MS = 4000
const TRAVEL_NOTE_SPLIT_MS = 9000 // quelqu'un reste en arrière : le message doit pouvoir se lire
let travelNoteTimer: ReturnType<typeof setTimeout> | undefined
watch(travelNote, (v) => {
  if (travelNoteTimer) clearTimeout(travelNoteTimer)
  if (v) travelNoteTimer = setTimeout(() => { travelNote.value = '' }, v.includes('séparé du groupe') ? TRAVEL_NOTE_SPLIT_MS : TRAVEL_NOTE_MS)
})
onBeforeUnmount(() => { if (travelNoteTimer) clearTimeout(travelNoteTimer) })
async function moveCharacter(id: number, number: number) {
  const who = props.campaign.characters.find(c => c.id === id)?.characterType ?? 'Le personnage'
  travelNote.value = ''
  // Règle maison « le groupe voyage ensemble » : ceux qui sont dans le même lieu partent avec lui (le serveur décide qui)
  const groupOn = automationOn(props.campaign, 'groupTravel')
  type Person = { id: number; name: string; reason?: string }
  type TravelReply = { cost?: number; path?: number[]; needsConfirm?: boolean; group?: boolean; summary?: string; movers?: Person[]; stayers?: Person[] }
  const travel = (free: boolean, confirmed = false) => $fetch<TravelReply>(`/api/campaigns/${props.campaign.id}/characters/${id}/travel`, { method: 'POST', body: { to: number, free, confirmed, ...(groupOn ? { group: true } : {}) } })
  pending.value = null
  if (!automationOn(props.campaign, 'travel') && !groupOn) return void await run(() => travel(true), 'Impossible de déplacer le personnage')
  let cost = 0
  let path: number[] | undefined
  let cancelled = false
  let reply: TravelReply = {}
  if (await run(async () => {
    reply = automationOn(props.campaign, 'travel') ? await travel(false) : await travel(true)
    // Trajet de plusieurs pas, ou groupe : on le montre avant de payer, pour éviter une erreur de doigt
    if (reply.needsConfirm && reply.path) {
      const text = reply.group ? (reply.summary ?? '') + ' Confirmer ?' : `${who} : ${reply.path.join(' → ')}, ${reply.cost} énergie. Confirmer ?`
      const label = reply.cost ? `Voyager (−${reply.cost} énergie${reply.group ? ' chacun' : ''})` : 'Voyager'
      if (!(await ask({ title: reply.group ? 'Le groupe voyage ensemble' : 'Voyage en plusieurs pas', text, confirm: label }))) { cancelled = true; return }
      reply = await travel(false, true)
    }
    cost = reply.cost ?? 0
    path = reply.path
  }, 'Impossible de déplacer le personnage')) {
    if (cancelled) return
    if (reply.group && reply.movers?.length && reply.path) {
      const names = reply.movers.map(m => m.name).join(', ')
      const verb = reply.movers.length > 1 ? 'voyagent' : 'voyage'
      const left = (reply.stayers ?? []).map(s => `${s.name} reste au lieu ${reply.path![0]} (${s.reason?.replace(`${s.name} `, '') ?? 'ne peut pas payer'}), séparé du groupe.`).join(' ')
      travelNote.value = `${names} ${verb} ${reply.path.join(' → ')}${cost ? ` : −${cost} énergie chacun` : ', sans coût'}.${left ? ' ' + left : ''}`
      return
    }
    travelNote.value = path && path.length > 2
      ? `${who} voyage ${path.join(' → ')} : −${cost} énergie.`
      : cost ? `${who} voyage au lieu ${number} : −${cost} énergie.` : `${who} est posé au lieu ${number}, sans coût.`
    return
  }
  const refusal = error.value
  error.value = ''
  const together = groupOn
    ? props.campaign.characters.filter(c => c.locationNumber && effective(c.locationNumber) === effective(props.campaign.characters.find(x => x.id === id)?.locationNumber ?? 0)).map(c => c.characterType)
    : []
  const extra = together.length > 1 ? `\n\nLe groupe présent dans ce lieu suit : ${together.join(', ')}.` : ''
  if (await ask({ title: 'Voyage refusé', text: `${refusal}.\n\nUn effet de jeu ou une correction peut quand même le déplacer.${extra}`, confirm: 'Déplacement spécial, sans coût' })) {
    let special: TravelReply = {}
    if (await run(async () => { special = await travel(true) }, 'Impossible de déplacer le personnage')) {
      travelNote.value = special.group && special.movers && special.movers.length > 1
        ? `${special.movers.map(m => m.name).join(', ')} sont déplacés au lieu ${number}, sans coût.`
        : `${who} est déplacé au lieu ${number}, sans coût.`
    }
  }
}

// unlink : la carte a été liée par erreur, on oublie aussi le côté qui la désignait
async function removeTile(tile: BoardTile, unlink = false) {
  const question = unlink
    ? `Le lieu ${tile.number} quitte le plateau, et les cartes qui l'entourent oublient qu'il est leur voisin.`
    : `Le lieu ${tile.number} quitte le plateau. Ses voisinages restent connus.`
  if (!await ask({ title: `Enlever le lieu ${tile.number} ?`, text: question, confirm: unlink ? 'Enlever et oublier le lien' : 'Enlever du plateau' })) return
  const ok = await run(() => $fetch(`/api/campaigns/${props.campaign.id}/board/${tile.id}`, {
    method: 'DELETE',
    query: unlink ? { unlink: 1 } : {}
  }), 'Impossible de retirer la carte')
  if (ok) selected.value = null
}

async function saveLinks() {
  if (!selected.value) return
  const links: Record<string, number | null> = {}
  for (const d of DIRECTIONS) {
    const field = linkForm.value[d.key]
    const raw = field.value.trim()
    if (field.none) {
      links[d.key] = NO_NEIGHBOR
    } else if (!raw) {
      links[d.key] = null
    } else if (/^[0-9]+$/.test(raw) && parseInt(raw) > 0) {
      links[d.key] = effective(parseInt(raw))
    } else {
      error.value = `Numéro invalide (${d.label.toLowerCase()})`
      return
    }
  }
  await run(() => $fetch('/api/game-links', {
    method: 'PUT',
    body: { game: props.campaign.game, number: selected.value, links, campaignId: props.campaign.id }
  }), "Impossible d'enregistrer les côtés de la carte")
}

// Note sur les cartes visibles voisines qu'il n'y a aucun lieu sur la case choisie (ou l'annule).
// C'est une clé de direction comme les autres : elle vaut pour toutes les campagnes du jeu.
async function setTargetClosed(closed: boolean) {
  const t = target.value
  if (!t) return
  const facing = facingTiles(t.x, t.y)
    .filter(f => closed || sidesOf(f.tile.number)[f.side] === NO_NEIGHBOR)
  const ok = await run(async () => {
    for (const f of facing) {
      await $fetch('/api/game-links', {
        method: 'PUT',
        body: {
          game: props.campaign.game,
          number: f.tile.number,
          links: { [f.side]: closed ? NO_NEIGHBOR : null },
          campaignId: props.campaign.id
        }
      })
    }
  }, "Impossible d'enregistrer ce côté")
  if (ok) target.value = null
}

function closeExplore() {
  selected.value = null
}

async function refreshBackupFlag() {
  try {
    const s = await $fetch<{ hasMeasuredBackup?: boolean }>('/api/game-settings', { query: { game: props.campaign.game } })
    hasMeasuredBackup.value = !!s.hasMeasuredBackup
  } catch { /* indicateur seulement */ }
}
async function zeroAction(action: 'reset' | 'restore') {
  if (zeroBusy.value) return
  const reset = action === 'reset'
  const ok = await ask(reset
    ? { title: 'Enregistrer ce départ de zéro', text: `Les recouvrements mesurés seront retirés de « ${game.value.title} » pour toutes les campagnes. Une sauvegarde est conservée et restaurable.`, confirm: 'Retirer les mesures' }
    : { title: 'Restaurer les mesures d\'origine', text: 'Les mesures d\'origine reviennent exactement comme avant. Les mesures et réglages enregistrés depuis le départ de zéro sont remplacés.', confirm: 'Restaurer' })
  if (!ok) return
  zeroBusy.value = true
  alignError.value = ''
  try {
    await $fetch('/api/game-settings-zero', { method: 'POST', body: { game: props.campaign.game, action } })
    const s = await $fetch<{ cardBleed: number; overlaps: Overlaps; hasMeasuredBackup?: boolean }>('/api/game-settings', { query: { game: props.campaign.game } })
    savedOverlaps.value = s.overlaps ?? {}
    savedBleed.value = s.cardBleed
    hasMeasuredBackup.value = !!s.hasMeasuredBackup
    bleedDraft.value = null
    overlapDraft.value = {}
    setZeroMode(false)
  } catch (e: any) {
    alignError.value = e?.data?.statusMessage || e?.statusMessage || 'Action impossible'
  } finally {
    zeroBusy.value = false
  }
}

async function saveAlign() {
  if (!alignDirty.value || alignSaving.value) return
  if (!await ask({ title: 'Enregistrer pour le jeu', text: `Ces valeurs seront utilisées par toutes les campagnes de « ${game.value.title} ».`, confirm: 'Enregistrer' })) return
  alignSaving.value = true
  alignError.value = ''
  try {
    const patches: OverlapPatch[] = []
    for (const [n, sides] of Object.entries(overlapDraft.value)) {
      for (const [side, neighbors] of Object.entries(sides ?? {})) {
        for (const [nb, value] of Object.entries(neighbors ?? {})) patches.push({ number: Number(n), side: side as Direction, neighbor: Number(nb), value })
      }
    }
    await saveGameSettings(props.campaign.game, {
      ...(bleedDraft.value !== null ? { cardBleed: bleedDraft.value } : {}),
      ...(patches.length ? { overlapPatches: patches } : {})
    })
    savedBleed.value = bleedFraction.value
    savedOverlaps.value = liveOverlaps.value
    bleedDraft.value = null
    overlapDraft.value = {}
  } catch (e: any) {
    alignError.value = e?.data?.statusMessage || e?.statusMessage || "Impossible d'enregistrer"
  } finally {
    alignSaving.value = false
  }
}

function onCell(c: Cell) {
  if (alignOpen.value) {
    if (c.tile && !isFogged(c.tile)) alignTile.value = c.tile.number
    return
  }
  if (!props.editable) {
    if (props.notesOnly && c.tile && !isFogged(c.tile)) emit('notes', c.tile.number)
    return
  }
  error.value = ''
  const p = pending.value
  if (c.tile) {
    if (p?.kind === 'char') return moveCharacter(p.id, c.tile.number)
    if (p?.kind === 'marker') return moveMarker(p.id, c.tile.number)
    pending.value = null
    target.value = null
    selected.value = selected.value === c.tile.number ? null : c.tile.number
    return
  }
  if (p && (p.kind === 'place' || p.kind === 'move')) return place(p.number, c.x, c.y)
  selected.value = null
  target.value = { x: c.x, y: c.y }
  targetSuggestion.value = c.suggestion ?? null
  targetClosed.value = c.closed
}

function startDrag(p: Pending, event: DragEvent) {
  if (!props.editable) return event.preventDefault()
  pending.value = p
  selected.value = null
  target.value = null
  event.dataTransfer?.setData('text/plain', 'plateau')
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

// Pion lâché au doigt : il va sur la carte qui se trouve sous le doigt, si c'en est une autre
function dropCharacter(id: number, x: number, y: number) {
  const cellEl = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tile]')
  const number = Number(cellEl?.dataset.tile)
  const from = props.campaign.characters.find(c => c.id === id)?.locationNumber
  if (!props.editable || !viewport.value?.contains(cellEl ?? null) || !number) return
  if (from && effective(from) === number) return
  moveCharacter(id, number)
}

// Les numéros des côtés viennent d'être rechargés : le formulaire ouvert les reprend
watch(() => props.links, resetLinkForm)
</script>

<template>
  <div :class="fill ? 'h-full flex flex-col' : ''">
    <!-- Barre : zoom, et ce qu'on est en train de faire. Elle est dans le volet Options. -->
    <TabletOptionsDrawer>
      <!-- Boutons de la page hôte, sur la même ligne que ceux du plateau -->
      <slot name="toolbar" />
      <!-- Réglages d'affichage : repliés, pour laisser la place aux outils de jeu -->
      <button type="button" class="tool" @click="openAlign">Régler l'alignement des cartes</button>
      <details class="display-tools">
        <summary class="tool">Affichage du plateau</summary>
        <div class="mt-2 flex gap-2 flex-col">
      <button type="button" class="tool" :class="visible === 3 ? 'tool-on' : ''" :aria-pressed="visible === 3" @click="setVisible(3)">9 cartes</button>
      <button type="button" class="tool" @click="setVisible(visible - 1)">Cartes plus grandes</button>
      <button type="button" class="tool" @click="setVisible(visible + 1)">Voir plus de cartes</button>
      <button type="button" class="tool" :class="visible === maxVisible && visible !== 3 ? 'tool-on' : ''" @click="setVisible(maxVisible)">Tout voir</button>
      <button type="button" class="tool" @click="center">Recentrer</button>
      <button type="button" class="tool" :class="showNames ? 'tool-on' : ''" :aria-pressed="showNames" title="Afficher ou cacher le nom des lieux" @click="toggleFlag('names')">Noms</button>
      <button type="button" class="tool" :class="showNumbers ? 'tool-on' : ''" :aria-pressed="showNumbers" title="Afficher ou cacher le numéro et les symboles des lieux" @click="toggleFlag('numbers')">Numéros et symboles</button>
      <button type="button" class="tool" :class="showPassages ? 'tool-on' : ''" :aria-pressed="showPassages" title="Dessiner entre les cartes voisines les passages d'après les clés de direction" @click="toggleFlag('passages')">Afficher les passages</button>
      <p v-if="showPassages" class="text-xs text-stone-300 leading-snug">Entre deux cartes voisines : flèche double = passage ouvert ; croix ✕ = fermé (aucune clé ne les relie) ; ? en pointillés = inconnu (pas de donnée, ce n'est pas un refus).</p>
      <!-- Zoom des illustrations : rattrape un léger décalage entre cartes voisines (réglage de cet appareil) -->
      <div class="flex items-center gap-2" role="group" aria-label="Zoom des cartes">
        <span class="text-sm text-stone-300 flex-1">Zoom des cartes</span>
        <button type="button" class="tool !w-11 text-center" :disabled="cardZoom <= CARD_ZOOM_MIN" aria-label="Zoom des cartes : moins" @click="setCardZoom(cardZoom - 1)">−</button>
        <output class="min-w-[3.5rem] text-center font-semibold" aria-live="polite">{{ cardZoom }} %</output>
        <button type="button" class="tool !w-11 text-center" :disabled="cardZoom >= CARD_ZOOM_MAX" aria-label="Zoom des cartes : plus" @click="setCardZoom(cardZoom + 1)">+</button>
      </div>
      <button v-if="cardZoom !== 100" type="button" class="tool" @click="setCardZoom(100)">Rétablir le zoom des cartes (100 %)</button>
        </div>
      </details>
      <!-- Le volet de gestion prend la place du volet Options : on ne les empile pas -->
      <button v-if="editable" type="button" class="tool" :class="managing ? 'tool-on' : ''" :aria-pressed="managing" @click="managing = !managing; selected = null; optionsOpen = false">Gérer le plateau</button>
    </TabletOptionsDrawer>
    <BoardAlignPanel
        v-if="alignOpen"
        :game-name="game.title"
        :zoom="cardZoom"
        :zoom-min="CARD_ZOOM_MIN"
        :zoom-max="CARD_ZOOM_MAX"
        :bleed-percent="Math.round(bleedFraction * 1000) / 10"
        :tile-number="alignTile"
        :tile-name="alignTile ? locationName(alignTile) : ''"
        :sides="alignSides"
        :dirty="alignDirty"
        :saving="alignSaving"
        :error="alignError"
        :position="alignPosition"
        :zero-mode="zeroMode"
        :has-measured-backup="hasMeasuredBackup"
        :zero-busy="zeroBusy"
        @zoom="setCardZoom"
        @bleed="setBleedPercent"
        @side="nudgeSide"
        @save="saveAlign"
        @cancel="cancelAlign"
        @zero-mode="setZeroMode"
        @zero-save="zeroAction('reset')"
        @zero-restore="zeroAction('restore')"
        @close="closeAlign"
        @move="alignPosition = alignPosition === 'bottom' ? 'top' : 'bottom'"
    />
    <p v-if="zeroMode" class="mb-2 px-2 py-1 border-2 border-white rounded-lg text-amber-300 text-sm font-semibold" role="status">Mode de test : mesures ignorées (réglage dans Options › Régler l'alignement des cartes)</p>
    <!-- Ce qu'on est en train de faire reste sur la page, même quand la barre est dans le volet -->
    <p v-if="pending" class="mb-2 flex items-center gap-2 text-amber-300 text-sm">
      {{ pendingLabel }}
      <button type="button" class="tool" @click="pending = null">Annuler</button>
    </p>
    <p v-if="error" class="mb-2 p-2 bg-red-900/50 border border-red-700 rounded text-white text-sm" role="alert">Refusé : {{ error }}</p>
    <!-- Dernier voyage : posé par-dessus la page (ne décale rien), disparaît seul après quelques secondes ou au toucher de « Fermer » -->
    <div v-else-if="travelNote" class="fixed top-3 left-1/2 -translate-x-1/2 z-[45] max-w-[90vw] flex items-center gap-2 pl-3 pr-1 py-1 bg-stone-700 border border-stone-400 rounded-lg shadow-lg text-white text-sm" role="status">
      <span>{{ travelNote }}</span>
      <button type="button" class="min-h-[44px] min-w-[44px] px-2 rounded-lg bg-stone-600 hover:bg-stone-500 text-white" aria-label="Fermer ce message" @click="travelNote = ''">✕</button>
    </div>

    <!-- Lieux connus pas encore posés -->
    <div v-if="editable && unplaced.length" class="mb-2 flex flex-wrap items-center gap-2">
      <span class="text-sm text-stone-400">À poser :</span>
      <button
          v-for="n in unplaced"
          :key="n"
          type="button"
          draggable="true"
          class="min-h-[44px] px-3 rounded-lg border text-sm text-left"
          :class="pending?.kind === 'place' && pending.number === n ? 'bg-amber-600 border-amber-400' : 'bg-stone-700 border-stone-600 hover:bg-stone-600'"
          @click="pending = pending?.kind === 'place' && pending.number === n ? null : { kind: 'place', number: n }"
          @dragstart="startDrag({ kind: 'place', number: n }, $event)"
      ><span class="font-bold text-amber-300">{{ n }}</span> {{ locationName(n) }}</button>
    </div>

    <!-- Case libre touchée : petite fenêtre pour donner le numéro du lieu à poser -->
    <BoardPlaceModal
        v-if="editable && target"
        :suggestion="targetSuggestion"
        :names="gameLocations"
        :error="error"
        :closed="targetClosed"
        :can-close="facingTiles(target.x, target.y).length > 0"
        @none="setTargetClosed(true)"
        @reopen="setTargetClosed(false)"
        @place="n => target && place(n, target.x, target.y)"
        @close="target = null"
    />

    <!-- Symbole du menhir touché : coût d'activation et activation -->
    <MenhirModal
        v-if="editable && menhirAt !== null"
        :campaign-id="campaign.id"
        :game="campaign.game"
        :number="menhirAt"
        :name="locationName(menhirAt)"
        :label="game.labels.menhir"
        :menhir="menhirsAt(menhirAt)[0] ?? null"
        :characters="campaign.characters.length"
        :can-pay="automationOn(campaign, 'group')"
        :story-cost="automationOn(campaign, 'storyMenhir')" :challenge-dial="automationOn(campaign, 'challengeMenhir')"
        @changed="emit('changed')"
        @close="menhirAt = null"
        @pay="payMenhir"
    />
    <GroupActionPanel
        v-if="menhirPay"
        :campaign-id="campaign.id" :characters="(campaign.characters as any)" :tiles="campaign.boardTiles"
        :replacements="campaign.replacements" :location-names="gameLocations" :initial="menhirPay"
        :block-passed="automationOn(campaign, 'actions')" :energy-cap="automationOn(campaign, 'energyCap')" :explore-once="automationOn(campaign, 'exploreOnce')"
        @changed="emit('changed')" @close="menhirPay = null"
    />

    <!-- Carte touchée, hors gestion : on demande seulement à l'explorer -->
    <BoardTileModal
        v-if="editable && exploreTile"
        :campaign-id="campaign.id"
        :number="exploreTile.number"
        :name="locationName(exploreTile.number)"
        :revealed="faceUp(exploreTile)"
        :can-hide="!wyrdOn"
        :menhir-label="game.hasGuardians && ((gameLocations[exploreTile.number]?.symbols ?? []).includes('menhir') || menhirsAt(exploreTile.number).length) ? game.labels.menhir : null"
        :action-used="USED_ACTIONS ? (campaign.usedActions ?? []).includes(exploreTile.number) : null"
        @toggle-action="toggleAction(exploreTile.number)"
        @menhir="menhirAt = exploreTile.number; closeExplore()"
        :can-mark="game.hasGuardians"
        @marker="kind => { addMarker(kind, exploreTile!.number); closeExplore() }"
        :image="gameLocations[exploreTile.number]?.image ?? null"
        :wyrd="wyrdState(exploreTile)"
        @uncover="uncover(exploreTile); closeExplore()"
        @cover="setUncovered(exploreTile.number, false); closeExplore()"
        @reveal="setRevealed(exploreTile, true); closeExplore()"
        @hide="setRevealed(exploreTile, false); closeExplore()"
        @close="closeExplore()"
    />

    <!-- Gardien ou précurseur touché : le nommer, le déplacer, le retirer -->
    <BoardMarkerModal
        v-if="editable && openMarker"
        :key="openMarker.id"
        :kind="openMarker.kind === 'precursor' ? 'precursor' : 'guardian'"
        :name="openMarker.name"
        :number="openMarker.locationNumber"
        @rename="name => renameMarker(openMarker!.id, name)"
        @move="pending = { kind: 'marker', id: openMarker!.id }; markerOpen = null; selected = null"
        @remove="removeMarker(openMarker!.id)"
        @close="markerOpen = null"
    />

    <!-- Symbole Rêve touché : le rêve et le cauchemar du lieu -->
    <LocationDreamModal
        v-if="editable && dreamAt !== null"
        :game="campaign.game"
        :number="dreamAt"
        :name="locationName(dreamAt)"
        @close="dreamAt = null"
    />

    <!-- Volet de gestion : tout ce qui modifie la carte choisie (côtés, déplacement, retrait, pions) -->
    <SideDrawer v-if="editable && managing" title="Gestion du plateau" @close="managing = false; selected = null">
      <p v-if="error" class="p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm" role="alert">{{ error }}</p>
      <p v-if="!selectedTile" class="text-stone-400">Touchez une carte du plateau pour la gérer : ses côtés, son déplacement, son retrait, les personnages à y amener.</p>
      <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <p class="w-full font-semibold text-white">
          <span class="text-amber-400">{{ selectedTile.number }}</span>
          {{ selectedTile.revealed ? locationName(selectedTile.number) : 'Carte face cachée' }}
        </p>
        <button v-if="!selectedTile.revealed" type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold" @click="setRevealed(selectedTile, true)">Dévoiler</button>
        <button type="button" class="tool" @click="pending = { kind: 'move', number: selectedTile.number }; selected = null">Déplacer la carte</button>
        <button v-if="selectedTile.revealed" type="button" class="tool" @click="setRevealed(selectedTile, false)">Remettre face cachée</button>
        <button type="button" class="tool" @click="removeTile(selectedTile)">Retirer du plateau</button>
        <button type="button" class="tool" @click="removeTile(selectedTile, true)">Liée par erreur : retirer</button>
      </div>

      <!-- Lieu retiré de la partie (remplacé par un autre) : autre chose que retirer la carte du plateau -->
      <CampaignLocationRemoval
          v-if="game.hasReplacements && selectedTile.revealed"
          :campaign-id="campaign.id" :number="selectedTile.number" :replacements="campaign.replacements" :location-names="gameLocations"
          @changed="selected = null; emit('changed')"
      />

      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm text-stone-300">{{ automationOn(campaign, 'travel') ? 'Voyager ici (1 énergie si le lieu est relié) :' : 'Amener ici :' }}</span>
        <button
            v-for="c in campaign.characters.filter(c => !c.locationNumber || effective(c.locationNumber) !== selectedTile!.number)"
            :key="c.id"
            type="button"
            class="tool"
            @click="moveCharacter(c.id, selectedTile.number)"
        >{{ c.characterType }}</button>
        <span v-if="campaign.characters.every(c => c.locationNumber && effective(c.locationNumber) === selectedTile!.number)" class="text-sm text-stone-400">tout le monde y est déjà</span>
      </div>

      <!-- Les quatre côtés : disposés comme autour de la carte -->
      <form v-if="selectedTile.revealed" @submit.prevent="saveLinks">
        <p class="text-sm text-stone-300 mb-2">
          Côtés de la carte : pour chacun, le numéro imprimé, ou « Aucune » s'il n'y a pas de carte de ce côté.
          Les cartes voisines seront posées face cachée.
        </p>
        <div class="grid grid-cols-3 gap-2 max-w-md">
          <template v-for="(key, i) in FORM_CELLS" :key="i">
            <div v-if="key && key !== 'card'" class="bg-black/20 rounded-lg p-2">
              <label :for="`link-${key}`" class="block text-xs text-stone-400 mb-1">{{ direction(key).label }}</label>
              <input
                  :id="`link-${key}`"
                  v-model="linkForm[key].value"
                  type="text" inputmode="numeric" pattern="[0-9]*"
                  :disabled="linkForm[key].none"
                  :placeholder="linkForm[key].none ? '—' : 'N°'"
                  class="w-full min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 disabled:opacity-40 focus:outline-none focus:border-amber-500"
              />
              <button
                  type="button"
                  class="mt-1 w-full min-h-[44px] rounded-lg text-xs"
                  :class="linkForm[key].none ? 'bg-red-800 text-white' : 'bg-stone-700 text-stone-300 hover:bg-stone-600'"
                  :aria-pressed="linkForm[key].none"
                  @click="linkForm[key].none = !linkForm[key].none; linkForm[key].value = ''"
              >Aucune</button>
            </div>
            <div v-else-if="key === 'card'" class="rounded-lg border border-amber-600 flex items-center justify-center text-amber-400 font-bold text-xl">{{ selectedTile.number }}</div>
            <div v-else />
          </template>
        </div>
        <button type="submit" class="mt-2 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Enregistrer les côtés</button>
      </form>
      </template>
    </SideDrawer>

    <!-- La grille -->
    <div ref="viewport" data-no-swipe class="board-viewport overflow-auto rounded-xl border border-stone-700 bg-black/30" :class="fill ? 'flex-1 min-h-0' : (heightClass || 'h-[70dvh]')">
      <div
          ref="grid"
          class="relative grid w-max mx-auto"
          :style="{ gridTemplateColumns: `repeat(${bounds.cols}, ${cell.w}px)`, gridAutoRows: `${cell.h}px`, gap: `${GAP}px`, padding: `${GAP}px` }"
      >
        <div
            v-for="c in cells"
            :key="`${c.x},${c.y}`"
            :ref="el => c.tile && setTileRef(c.tile.number, el)"
            :data-tile="c.tile?.number"
            class="relative overflow-hidden select-none"
            :class="[
              c.tile || c.closed ? '' : (editable ? 'border-2 border-dashed border-stone-700' : ''),
              c.tile && isFogged(c.tile) ? 'wyrd-fog' : c.tile && !faceUp(c.tile) ? 'card-back' : (c.tile ? 'bg-stone-800' : ''),
              editable || (notesOnly && c.tile && !isFogged(c.tile)) ? 'cursor-pointer' : '',
              !c.tile && target && target.x === c.x && target.y === c.y ? 'border-2 border-amber-400 bg-amber-900/20' : '',
              !c.tile && !c.closed && editable && pending && (pending.kind === 'place' || pending.kind === 'move') ? 'hover:border-amber-400 hover:bg-amber-900/20' : ''
            ]"
            :draggable="!!c.tile && editable"
            :role="notesOnly && !editable && c.tile && !isFogged(c.tile) ? 'button' : undefined"
            :tabindex="notesOnly && !editable && c.tile && !isFogged(c.tile) ? 0 : undefined"
            :aria-label="notesOnly && !editable && c.tile && !isFogged(c.tile) ? `Notes du lieu ${c.tile.number}` : undefined"
            @click="onCell(c)"
            @keydown.enter="onCell(c)"
            @dragstart="c.tile && startDrag({ kind: 'move', number: c.tile.number }, $event)"
            @dragover.prevent
            @drop.prevent="onCell(c)"
        >
          <template v-if="c.tile && !isFogged(c.tile)">
            <template v-if="faceUp(c.tile)">
              <span v-if="gameLocations[c.tile.number]?.image" class="absolute inset-0 overflow-hidden">
                <img
                    :src="`/content/${gameLocations[c.tile.number].image}${cell.w > 260 ? '' : '.thumb'}.jpg`"
                    alt=""
                    draggable="false"
                    class="absolute max-w-none object-fill"
                    :style="imageBox(c.tile)"
                />
              </span>
              <!-- Ligne 1 : numéro et nom. Ligne 2 : ce que le lieu contient (menhir, rêve…). Les pions sont en bas. -->
              <div class="absolute z-10 top-1 left-1 right-1 flex flex-col items-start gap-1">
                <p
                    v-if="showNumbers || showNames || !gameLocations[c.tile.number]?.image"
                    class="max-w-full px-1.5 py-0.5 rounded bg-black/70 text-white font-semibold leading-tight"
                    :class="cell.w > 200 ? 'text-sm' : 'text-xs'"
                >
                  <span v-if="showNumbers || !gameLocations[c.tile.number]?.image" class="text-amber-300 font-bold">{{ c.tile.number }}</span>
                  <template v-if="showNames">{{ ' ' + locationName(c.tile.number) }}</template>
                </p>
                <p class="flex flex-wrap items-center gap-1">
                  <!-- Des notes du groupe sont liées à ce lieu : icône et mot, jamais la couleur seule -->
                  <span v-if="hasNotes(c.tile.number)" class="inline-flex items-center gap-1 h-5 px-1 rounded bg-black/70 border border-white/60 text-xs font-semibold text-white leading-none" title="Ce lieu a des notes">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.4-9.4a2 2 0 112.8 2.8L11.8 15H9v-2.8l8.6-8.6z" /></svg>
                    Notes
                  </span>
                  <BoardTileSymbols
                      :symbols="gameLocations[c.tile.number]?.symbols ?? []"
                      :labels="symbolLabels"
                      :dials="menhirsAt(c.tile.number).map(m => m.intensity)"
                      :show-inactive="showNumbers"
                      :clickable="editable"
                      :menhir-clickable="game.hasGuardians"
                      @open="action => openTile(action, c.tile!.number)"
                  />
                </p>
              </div>
            </template>
            <span v-if="USED_ACTIONS && (campaign.usedActions ?? []).includes(c.tile.number)" class="absolute right-1 top-1 z-10 px-1.5 rounded border border-white/80 bg-black/80 text-xs font-semibold text-white" title="Action « une fois par jour » déjà utilisée">Action utilisée</span>
            <!-- Hors de portée d'un menhir actif : voile hachuré et bandeau, lisibles sans la couleur -->
            <div v-if="isOutOfRange(c.tile)" class="wyrd-veil absolute inset-0 pointer-events-none flex items-center justify-center">
              <span class="px-2 py-1 rounded bg-black/80 border border-stone-300 text-white font-bold uppercase tracking-wide" :class="cell.w > 200 ? 'text-sm' : 'text-xs'">Sous le Wyrd</span>
            </div>
            <!-- Dos de la carte : seul le numéro est connu, noté en haut comme sur les autres. On la touche pour la dévoiler. -->
            <p
                v-if="!faceUp(c.tile)"
                class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-amber-300 font-bold leading-tight"
                :class="cell.w > 200 ? 'text-sm' : 'text-xs'"
            >{{ c.tile.number }}<span class="sr-only"> (face cachée)</span></p>

            <div v-if="alignOpen && alignTile === c.tile.number" class="absolute inset-0 ring-4 ring-inset ring-white pointer-events-none z-20" />
            <div v-if="selected === c.tile.number" class="absolute inset-0 ring-4 ring-inset ring-amber-400 pointer-events-none" />

            <!-- Pions -->
            <BoardPawns
                class="absolute inset-x-1 bottom-1"
                :characters="charactersAt(c.tile.number)"
                :guardians="markersAt(c.tile.number, 'guardian')"
                :precursors="markersAt(c.tile.number, 'precursor')"
                :editable="editable"
                @drag-character="(id, event) => startDrag({ kind: 'char', id }, event)"
                @drop-character="dropCharacter"
                @marker="id => { markerOpen = id }"
            />
          </template>
          <!-- Lieu connu mais recouvert par le Wyrd : ni numéro ni dessin, on le touche pour le ressortir -->
          <span v-else-if="c.tile" class="sr-only">Lieu sous le Wyrd</span>
          <span v-else-if="editable && c.suggestion" class="absolute inset-0 flex items-center justify-center text-stone-400 font-bold">{{ c.suggestion }} ?</span>
          <span v-else-if="editable" class="absolute inset-0 flex items-center justify-center text-stone-400 text-2xl">+</span>
        </div>
        <!-- Passages entre cartes voisines : flèche double (ouvert), croix (fermé), pointillés et « ? » (inconnu). Jamais la couleur seule ; ne gêne ni le toucher ni les pions. -->
        <svg
            v-for="p in passages"
            :key="p.key"
            :data-passage="p.state"
            class="absolute z-20 pointer-events-none"
            width="36" height="36" viewBox="0 0 36 36"
            :style="{ left: `${p.left - 18}px`, top: `${p.top - 18}px` }"
            role="img"
            :aria-label="`Entre le lieu ${p.a} et le lieu ${p.b} : ${PASSAGE_LABEL[p.state]}`"
        >
          <title>{{ `Lieux ${p.a} et ${p.b} : ${PASSAGE_LABEL[p.state]}` }}</title>
          <g :transform="p.axis === 'v' ? 'rotate(90 18 18)' : undefined" stroke-linecap="round" stroke-linejoin="round">
            <template v-if="p.state === 'open'">
              <path d="M6 18H30M6 18l7-6.5v13zM30 18l-7-6.5v13z" fill="none" stroke="#000" stroke-width="7.5" />
              <path d="M6 18H30" stroke="#fff" stroke-width="3.5" />
              <path d="M6 18l7-6.5v13zM30 18l-7-6.5v13z" fill="#fff" stroke="#fff" stroke-width="1.5" />
            </template>
            <template v-else-if="p.state === 'closed'">
              <path d="M18 3V33" stroke="#000" stroke-width="8" />
              <path d="M18 3V33" stroke="#fff" stroke-width="4" />
              <circle cx="18" cy="18" r="10" fill="#000" stroke="#fff" stroke-width="2" />
              <path d="M13.5 13.5l9 9M22.5 13.5l-9 9" stroke="#fff" stroke-width="3" fill="none" />
            </template>
            <template v-else>
              <path d="M18 3V33" stroke="#000" stroke-width="5" stroke-dasharray="4 4" fill="none" />
              <path d="M18 3V33" stroke="#fff" stroke-width="2" stroke-dasharray="4 4" fill="none" />
              <circle cx="18" cy="18" r="8" fill="#000" stroke="#fff" stroke-width="1.5" />
              <text x="18" y="22.2" text-anchor="middle" font-size="12" font-weight="700" font-family="system-ui, sans-serif" fill="#fff" stroke="none" :transform="p.axis === 'v' ? 'rotate(-90 18 18)' : undefined">?</text>
            </template>
          </g>
        </svg>
      </div>
    </div>
    <!-- Carte de chapitre citée dans une fiche (rêve, menhir) : ouvre « Fin de partie de chapitre » -->
    <ChapterMoveHost :campaign-id="campaign.id" />
  </div>
</template>

<style scoped>
.tool {
  min-height: 44px;
  padding: 0 0.75rem;
  border-radius: 0.5rem;
  background: rgb(68 64 60);
  color: white;
  font-size: 0.875rem;
}
.tool:hover { background: rgb(87 83 78); }
.display-tools > summary { display: inline-flex; align-items: center; cursor: pointer; }
/* Un doigt : le navigateur fait défiler la carte. Deux doigts : c'est le plateau qui zoome, pas la page. */
.board-viewport { touch-action: pan-x pan-y; overscroll-behavior: contain; }
/* Bouton enfoncé : fond, mais aussi liseré blanc et soulignement (jamais la couleur seule) */
.tool-on { background: rgb(217 119 6); box-shadow: inset 0 0 0 2px #fff; text-decoration: underline; }
/* Lieu recouvert par le Wyrd : une brume grise */
.wyrd-fog {
  background-color: rgb(58 60 64);
  background-image:
    radial-gradient(ellipse at 30% 25%, rgb(150 154 160 / 0.45), transparent 55%),
    radial-gradient(ellipse at 75% 70%, rgb(110 114 122 / 0.4), transparent 60%),
    radial-gradient(ellipse at 50% 50%, rgb(40 42 46 / 0.6), transparent 80%);
}
/* Lieu visible mais hors de portée : la brume par-dessus le dessin, en hachures */
.wyrd-veil {
  background-color: rgb(58 60 64 / 0.45);
  background-image: repeating-linear-gradient(135deg, rgb(200 204 210 / 0.28) 0 3px, transparent 3px 16px);
  box-shadow: inset 0 0 0 3px rgb(214 211 209 / 0.7);
}
/* Dos d'une carte Lieu : un tissage sombre, pour qu'on la distingue d'une case vide */
.card-back {
  box-shadow: inset 0 0 0 1px rgb(120 113 108 / 0.6);
  background-color: rgb(41 37 36);
  background-image:
    repeating-linear-gradient(45deg, rgb(120 83 30 / 0.25) 0 2px, transparent 2px 14px),
    repeating-linear-gradient(-45deg, rgb(120 83 30 / 0.25) 0 2px, transparent 2px 14px);
}
</style>
