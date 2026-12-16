<script setup lang="ts">
// Journal d'exploration d'un lieu : on lit un verset, on choisit, on suit le renvoi.
// Le verset en cours vit dans l'adresse (?v=<id>) : le retour arrière du navigateur
// remonte donc le fil de la lecture, et un lien se partage tel quel.
import { renderGameText, speakableGameText } from '~/utils/gameText'
import { BOOK_OF_SECRETS, isBookLocation, type VerseTarget } from '~/utils/journal'
import { judgeRequirement, type Judgement } from '~/utils/verdicts'
import { choiceState, spokenChoicesSentence } from '~/utils/spokenChoices'
import { bandOf, findDiceRolls, type DiceResult } from '~/utils/dice'
import { findStatusGains, findOutcomeGains, isContinueText } from '~/utils/rules/statusGains'

interface Outcome {
  req: string | null
  res: string | null
  verse: number | null
  location: number | null
}
interface Element {
  type: number
  text: string | null
  outcomes: Outcome[]
}
interface Verse {
  id: number
  game: string
  locationNumber: number
  locationName: string | null
  number: number
  entryNumber: number
  elements: Element[]
  image: string | null
  imageLang: string | null
}

// trail : lecture « sur place » (page Secrets). Le fil des versets ouverts vit en mémoire, avec ← et →,
// au lieu de l'adresse ; il est oublié dès qu'on termine la lecture ou qu'on quitte la vue.
// modal : lecture dans une fenêtre (VerseModal), ouverte sur l'entrée start. Même fil en mémoire, mais on ne
// quitte jamais la page : un renvoi vers un livre ou vers ce lieu se lit dans la fenêtre, et seul un renvoi
// vers un autre lieu du plateau la referme pour y aller. syncLocation : lieu annoncé à l'écran du groupe.
const props = defineProps<{
  campaignId: number; game: string; location: number; trail?: boolean
  modal?: boolean; start?: VerseTarget; syncLocation?: number | null; endLabel?: string; restartLabel?: string
}>()
const emit = defineEmits<{ close: []; end: []; restart: [] }>()
// Fil en mémoire (page Secrets et fenêtre) plutôt que dans l'adresse
const inMemory = computed(() => !!props.trail || !!props.modal)
// Les noms des personnages de la campagne ressortent dans le texte
const characterNames = useNameHighlights()
// Un statut ou une carte Secret cités portent un repère : détenu par la campagne, ou non.
// context : ce qui se lit avant dans le verset, pour que « ce statut » retrouve le statut nommé plus haut.
const holdings = useHoldings()
const rich = (text: string | null | undefined, context?: string) => renderGameText(text, characterNames.value, { holdings: holdings.value, context })
// Verdict sous chaque choix : possible, impossible pour l'instant, ou à vérifier (utils/verdicts.ts). Il s'ajoute au texte,
// qui reste tel quel ; rien n'est masqué ni bloqué. Le réglage est par appareil.
const verdictSetting = useVerdictSetting()
// Boutons « Cocher » sous un gain de statut sans condition (utils/rules/statusGains.ts). Le texte reste tel quel ; rien ne se coche seul.
// Texte narratif et simples suites : le gain est certain. Issue d'un choix sans prérequis : le joueur a choisi. Le reste est proposé
const gainsIn = (text: string | null | undefined, context = '') => findStatusGains(text, holdings.value, context)
// Le prérequis de l'issue décide (findOutcomeGains) : rempli = bouton, non rempli = rien, indécidable = « Cocher quand même ».
const gainsOfOutcome = (e: Element, o: Outcome, context: string) =>
  o.res
    ? findOutcomeGains(
        o.res,
        // Une condition à une seule issue porte son exigence dans son propre texte (comme pour les verdicts)
        o.req || (e.type === 1 && e.outcomes.length === 1 && !isContinueText(e.text) ? e.text : null),
        isContinueText(e.text) || e.type === 2, holdings.value, props.location, context
      )
    : []

const route = useRoute()
const verse = ref<Verse | null>(null)
const loading = ref(true)
const missing = ref(false)
const picked = ref<string | null>(null) // issue choisie dans ce verset : "élément-issue"
const jump = ref('')
const jumpError = ref('')
const top = ref<HTMLElement | null>(null)

const body = computed(() => verse.value?.elements.filter(e => e.type === 0 && e.text) ?? [])
const conditions = computed(() => verse.value?.elements.filter(e => e.type === -1 || e.type === 1) ?? [])
const choices = computed(() => verse.value?.elements.filter(e => e.type === 2) ?? [])
const bodyText = computed(() => body.value.map(e => e.text).join('\n'))
// Une « condition » à une seule issue et sans exigence n'en est pas une : c'est une simple suite
// (souvent « Continuer. »). On l'affiche comme un bouton, sans l'intitulé « vérifiez ».
function isPlainStep(e: { outcomes: { req: string | null }[] }) {
  return e.outcomes.length === 1 && !e.outcomes[0].req
}
const hasRealConditions = computed(() => conditions.value.some(e => !isPlainStep(e)))
// Un verdict par issue : clé « groupe-élément-issue » (groupe 0 = conditions, 1 = choix)
const verdicts = computed(() => {
  const out = new Map<string, Judgement>()
  if (!verdictSetting.on.value || !holdings.value?.verdicts) return out
  ;[conditions.value, choices.value].forEach((group, g) => group.forEach((e, i) => e.outcomes.forEach((o, j) => {
    // Une condition sans prérequis écrit sur son issue le porte dans son propre texte (sauf si elle n'a qu'une issue par défaut)
    const req = o.req || (g === 0 && !isPlainStep(e) && e.outcomes.length === 1 ? e.text : null)
    const found = judgeRequirement({ req, label: g === 1 ? e.text : null }, holdings.value, props.location)
    if (found) out.set(`${g}-${i}-${j}`, found)
  })))
  return out
})
// « Noter pour revenir » sous un choix fermé pour l'instant : la ligne est ajoutée aux notes du groupe sur le lieu
// (onglet Notes). Seulement quand on lit depuis un lieu : le Livre des Secrets lu seul n'a pas de lieu où noter.
const lineNotes = ref('')
const noteBusy = ref<string | null>(null)
const noteFailed = ref<string | null>(null)
const canNote = computed(() => !isBookLocation(props.location) && props.location !== BOOK_OF_SECRETS && !!holdings.value?.verdicts)
const hasClosed = computed(() => [...verdicts.value.values()].some(v => v.state === 'ko'))
async function loadLineNotes() {
  try {
    lineNotes.value = (await $fetch<{ notes: string }>(`/api/campaigns/${props.campaignId}/location-notes`, { query: { location: props.location } })).notes
  } catch { lineNotes.value = '' }
}
watch([() => props.location, hasClosed, canNote], () => { if (hasClosed.value && canNote.value) loadLineNotes() }, { immediate: true })
function closedLine(g: number, i: number, j: number): string {
  const e = (g === 0 ? conditions.value : choices.value)[i]
  const o = e.outcomes[j]
  const label = bare(g === 1 ? e.text : (o.req || e.text)).slice(0, 140)
  const reason = (verdicts.value.get(`${g}-${i}-${j}`)?.lines.filter(l => l.state === 'ko').map(l => l.text.replace(/[\s.]+$/, '')) ?? []).join(' ; ')
  const v = verse.value
  const from = !v ? '' : inBook.value ? ` (vu à l'entrée ${v.number} du Livre des Secrets)` : v.number === v.entryNumber ? ' (vu à l\'arrivée sur le lieu)' : ` (vu à l'entrée ${v.number})`
  return `Lieu ${props.location}, ${label || 'choix'} : ${reason || 'condition non remplie'}${from}`
}
const isNoted = (g: number, i: number, j: number) => lineNotes.value.split(/\r?\n/).map(l => l.trim()).includes(closedLine(g, i, j))
async function noteLater(g: number, i: number, j: number) {
  const key = `${g}-${i}-${j}`
  noteBusy.value = key
  noteFailed.value = null
  try {
    const res = await $fetch<{ notes: string }>(`/api/campaigns/${props.campaignId}/location-notes`, { method: 'POST', body: { location: props.location, line: closedLine(g, i, j) } })
    lineNotes.value = res.notes
  } catch { noteFailed.value = key } finally { noteBusy.value = null }
}
// Jets de dé demandés par le texte (utils/dice.ts) : un bloc d'aide sous la consigne, et l'issue qui correspond au
// résultat mise en avant. Le texte reste tel quel et toutes les issues restent cliquables. Comme les verdicts,
// l'aide suppose que la partie connaît ses personnages (donc pas pour Kings of Ruin pour l'instant).
const rolls = computed(() => (holdings.value?.party && verse.value ? findDiceRolls(verse.value.elements) : []))
const diceResults = ref<Record<number, DiceResult | null>>({})
const rollsAt = (e: Element) => {
  const at = verse.value?.elements.indexOf(e) ?? -1
  return rolls.value.filter(r => r.source === at)
}
const dicePartyHere = computed(() => (holdings.value?.party ?? []).filter(m => m.location === props.location))
const diceMembers = computed(() => (dicePartyHere.value.length ? dicePartyHere.value : holdings.value?.party ?? []))
// Les issues qui correspondent aux jets faits : clé « groupe-élément » (un choix dont l'intitulé est la tranche)
// ou « groupe-élément-issue »
const diceHits = computed(() => {
  const out = new Set<string>()
  for (const r of rolls.value) {
    const result = diceResults.value[r.index]
    const band = result ? bandOf(r, result) : null
    const el = band ? verse.value?.elements[band.element] : null
    if (!band || !el) continue
    const g = el.type === 2 ? 1 : 0
    const i = (g === 1 ? choices.value : conditions.value).indexOf(el)
    if (i >= 0) out.add(band.outcome === null ? `${g}-${i}` : `${g}-${i}-${band.outcome}`)
  }
  return out
})
// Verset du Livre des Secrets lu depuis un autre lieu
const inBook = computed(() => !!verse.value && verse.value.locationNumber !== props.location)
// Titre de la fenêtre : d'où vient l'entrée qu'on lit
const modalTitle = computed(() => {
  const v = verse.value
  if (!v) return props.start && 'book' in props.start && props.start.book ? 'Livre des Secrets' : 'Lecture'
  return isBookLocation(v.locationNumber) ? `${v.locationName || 'Livre des Secrets'}, entrée ${v.number}` : `Lieu ${v.locationNumber}, entrée ${v.number}`
})
// Le Livre des Secrets ouvert pour lui-même : il n'a pas de début, on y va lire le verset que le jeu demande
const isBook = computed(() => props.location === BOOK_OF_SECRETS)
const isEntry = computed(() => !isBook.value && !inBook.value && verse.value?.number === verse.value?.entryNumber)

// Lecture par la voix de l'appareil. Pour la description d'un lieu (son verset d'entrée), seul le récit est lu.
// Pour une entrée du Livre des Secrets, où qu'elle se lise, on lit aussi ce qu'il faut vérifier et les choix
// offerts, pour ne pas avoir à lire l'écran. Les résultats restent cachés tant qu'on n'a pas choisi : ils ne
// sont dits qu'au moment où on les ouvre, et seulement si l'on a lancé la lecture de cette entrée.
const speech = useSpeech()
const isBookVerse = computed(() => isBookLocation(verse.value?.locationNumber))
const readAloud = ref(false) // la lecture a été lancée sur ce verset : les résultats ouverts ensuite sont dits aussi
const sentence = (text: string | null | undefined) => {
  const said = speakableGameText(text)
  return !said || /[.!?…:»]$/.test(said) ? said : said + '.'
}
const isBareContinue = (text: string | null | undefined) => /^continue[rz]?\.?$/i.test(speakableGameText(text))
const spokenEntry = computed(() => {
  const parts = body.value.map(e => sentence(e.text))
  if (!isBookVerse.value) return parts.join(' ')
  const checks: string[] = []
  for (const e of conditions.value) {
    if (isPlainStep(e)) {
      // simple suite : son intitulé n'est dit que s'il apporte quelque chose
      if (e.text && !isBareContinue(e.text)) checks.push(sentence(e.text))
      continue
    }
    const said = sentence(e.text)
    if (said) checks.push(said)
    for (const o of e.outcomes) {
      const req = sentence(o.req)
      if (req && req !== said) checks.push(req)
    }
  }
  if (hasRealConditions.value && checks.length) parts.push('Avant de choisir, vérifiez.')
  parts.push(...checks, spokenOptions.value)
  return parts.filter(Boolean).join(' ')
})
// La liste des choix, dite en une phrase : « Différents choix s'offrent à vous. Vous pouvez : A, ou B, ou C. »
// Chaque choix est son intitulé, suivi de son prérequis si le réglage le demande (coupé par défaut : c'est la
// part « règles », hors du récit) ; son résultat n'est jamais dit avant d'être choisi. Un choix sans intitulé
// n'a que son prérequis pour se nommer : il est alors toujours dit.
const bare = (text: string | null | undefined) => speakableGameText(text).replace(/[\s.,;:–-]+$/, '')
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
const spokenOptions = computed(() => spokenChoicesSentence(
  choices.value.map((e, i) => ({
    label: bare(e.text),
    reqs: e.outcomes.map(o => bare(o.req)).filter(r => r && r !== bare(e.text)).map(lower),
    // Sans verdict (verdicts coupés, ou pas encore calculés) : state null, tous les choix sont lus comme avant
    state: choiceState(e.outcomes.map((_, j) => verdicts.value.get(`1-${i}-${j}`)?.state))
  })),
  { readReqs: speech.readReqs.value, onlyAvailable: speech.onlyAvailable.value }
))
// Ce qu'il faut vérifier avant de choisir fait partie de la liste : ces conditions mènent ailleurs elles aussi
const spokenChoices = computed(() => {
  const checks: string[] = []
  for (const e of conditions.value) {
    // Une suite sans exigence n'est dite que si son intitulé porte une condition (pas un simple « Continuer. »)
    if (isPlainStep(e) && (!e.text || isBareContinue(e.text))) continue
    const said = sentence(e.text)
    if (said) checks.push(said)
    for (const o of e.outcomes) {
      const req = sentence(o.req)
      if (req && req !== said) checks.push(req)
    }
  }
  return [checks.length ? 'Avant de choisir, vérifiez.' : '', ...checks, spokenOptions.value].filter(Boolean).join(' ')
})
const canReadText = computed(() => (isEntry.value || !!props.modal || isBookVerse.value) && spokenEntry.value.length > 0)
const canReadChoices = computed(() => spokenOptions.value.length > 0)
const canRead = computed(() => speech.supported.value && (canReadText.value || canReadChoices.value))
const readLabel = computed(() => isBookVerse.value ? '▶ Lire l\'entrée' : props.modal ? '▶ Lire le texte' : '▶ Lire la description')
const reading = ref<'text' | 'choices' | null>(null) // ce que la voix est en train de dire
function toggleReading(what: 'text' | 'choices') {
  if (speech.speaking.value && reading.value === what) return speech.stop()
  reading.value = what
  if (what === 'text') readAloud.value = true
  speech.speak(what === 'text' ? spokenEntry.value : spokenChoices.value)
}

// Fil de la lecture sur place : les versets ouverts, et celui qu'on regarde
const stack = ref<number[]>([])
const pos = ref(-1)
const currentId = computed<string | null>(() => {
  if (inMemory.value) return pos.value >= 0 ? String(stack.value[pos.value]) : null
  return typeof route.query.v === 'string' && /^\d+$/.test(route.query.v) ? route.query.v : null
})
// Ouvre un verset : à la suite du fil (ce qui suivait est abandonné), ou par l'adresse
// Entrée d'un livre ouverte dans une fenêtre par-dessus le journal du lieu
const bookEntry = ref<VerseTarget | null>(null)
async function openVerse(verseId: number) {
  if (!inMemory.value) {
    // Depuis le journal d'un lieu, une entrée du Livre des Secrets se lit dans une fenêtre : on reste sur le lieu
    if (!isBookLocation(props.location)) {
      try {
        const target = await $fetch<Verse>('/api/game-verses', { query: { id: verseId } })
        if (isBookLocation(target.locationNumber)) {
          speech.stop()
          bookEntry.value = { id: verseId }
          return
        }
      } catch { /* verset introuvable : la page le dira */ }
    }
    return void await navigateTo(exploreLink(props.location, verseId))
  }
  stack.value = [...stack.value.slice(0, pos.value + 1), verseId]
  pos.value = stack.value.length - 1
}
function endReading() {
  stack.value = []
  pos.value = -1
}
// La fenêtre du livre se referme : l'écran du groupe revient au verset du lieu
function closeBookEntry() {
  bookEntry.value = null
  publish(verse.value?.id ?? null)
}
async function endFromBookEntry() {
  bookEntry.value = null
  await navigateTo(`/campaigns/${props.campaignId}/explore`)
}
// L'exploration est finie, mais on veut souvent lire une autre entrée du même lieu : retour à son verset d'entrée
const RESTART_LABEL = '↺ Autre entrée de ce lieu'
// Proposé à côté de « Retour au plateau » : dans le journal d'un lieu, ou dans une fenêtre ouverte depuis lui
const canRestart = computed(() => props.modal ? !!props.restartLabel : !props.trail && !isBook.value)
async function restart() {
  if (props.modal) return emit('restart')
  bookEntry.value = null
  speech.stop()
  picked.value = null
  if (currentId.value) return void await navigateTo(exploreLink(props.location))
  // Déjà sur l'entrée du lieu : on la retrouve telle qu'à l'arrivée
  publish(verse.value?.id ?? null)
  top.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function exploreLink(location: number, verseId?: number) {
  return { path: `/campaigns/${props.campaignId}/explore/${location}`, query: verseId ? { v: String(verseId) } : {} }
}

async function load() {
  speech.stop() // on change de verset ou de lieu : la lecture en cours se tait
  readAloud.value = false
  loading.value = true
  missing.value = false
  picked.value = null
  diceResults.value = {}
  jumpError.value = ''
  const v = currentId.value
  if (props.modal && !v) {
    // Fenêtre : on commence par trouver l'entrée demandée ; le fil prend alors le relais
    const start = props.start
    try {
      const id = !start ? null : 'id' in start ? start.id : (await $fetch<Verse>('/api/game-verses', {
        query: start.book ? { game: props.game, book: '1', number: start.number } : { game: props.game, location: props.location, number: start.number }
      })).id
      if (id === null) throw new Error('pas d\'entrée')
      stack.value = [id]
      pos.value = 0
    } catch {
      verse.value = null
      missing.value = true
      loading.value = false
    }
    return
  }
  if (isBook.value && !v) {
    // Pas de verset demandé : on attend son numéro, au lieu d'afficher le premier du livre
    verse.value = null
    loading.value = false
    publish(null)
    return
  }
  try {
    const found = await $fetch<Verse>('/api/game-verses', {
      query: v ? { id: v } : { game: props.game, location: props.location }
    })
    // Un renvoi peut viser un verset d'un autre lieu : on change alors de page.
    // Sauf pour le Livre des Secrets, où le journal envoie souvent lire un verset : ce n'est pas
    // un lieu, on le lit donc sans quitter celui qu'on explore.
    if (found.locationNumber !== props.location && !isBookLocation(found.locationNumber)) {
      await navigateTo(exploreLink(found.locationNumber, found.id), props.modal ? {} : { replace: true })
      if (props.modal) emit('close')
      return
    }
    verse.value = found
    publish(found.id)
  } catch {
    verse.value = null
    missing.value = true
    publish(null)
  } finally {
    loading.value = false
  }
}

// L'écran du groupe suit la lecture : on lui dit quel lieu et quel verset sont ouverts
function publish(verseId: number | null) {
  // Fenêtre : on n'annonce que si la page qui l'ouvre suit déjà un lieu, et jamais « plus rien »
  if (props.modal && (props.syncLocation == null || verseId === null)) return
  $fetch(`/api/campaigns/${props.campaignId}/reading`, {
    method: 'PUT',
    body: { location: props.modal ? props.syncLocation : props.location, verse: verseId }
  }).catch(e => console.error('Erreur synchro de la lecture:', e))
}

// Une issue sans texte de résultat mène tout droit à la suite ; sinon on montre d'abord le résultat
async function choose(key: string, outcome: Outcome) {
  if (!outcome.res && (outcome.verse || outcome.location)) {
    await follow(outcome)
    return
  }
  picked.value = picked.value === key ? null : key
  // Entrée du livre dont on a lancé la lecture : le résultat qu'on vient d'ouvrir est dit à son tour
  if (isBookVerse.value && readAloud.value && speech.supported.value) {
    if (picked.value && outcome.res) speech.speak(speakableGameText(outcome.res))
    else speech.stop()
  }
}

// Une issue dont le résultat annonce « Fin de l'exploration » ramène au plateau, sauf si elle
// renvoie à un verset ou à un autre lieu. Dans les données, un renvoi au lieu en cours (ou au
// Livre des Secrets) accompagne souvent cette fin : il ne compte pas comme une suite.
function endsExploration(outcome: Outcome) {
  const stays = !outcome.location || outcome.location === props.location || isBookLocation(outcome.location)
  return !outcome.verse && stays && /fin de l[’']exploration/i.test(outcome.res ?? '')
}

async function follow(outcome: Outcome) {
  if (endsExploration(outcome)) {
    if (props.modal) return emit('end')
    await navigateTo(`/campaigns/${props.campaignId}/explore`)
  } else if (outcome.verse) {
    await openVerse(outcome.verse)
  } else if (props.modal && outcome.location && (outcome.location === props.location || isBookLocation(outcome.location))) {
    // « Retour au lieu » ou « retour au livre » : la lecture est finie, on retrouve ce qu'il y a derrière
    emit('close')
  } else if (props.modal && outcome.location) {
    await navigateTo(exploreLink(outcome.location))
    emit('close')
  } else if (props.trail && (outcome.location === BOOK_OF_SECRETS || outcome.location === props.location)) {
    endReading()
  } else if (outcome.location) {
    // Depuis un verset du Livre des Secrets, « retour au livre » veut dire : retour au lieu exploré
    await navigateTo(exploreLink(outcome.location === BOOK_OF_SECRETS ? props.location : outcome.location))
  }
}

// Les numéros de verset existants les plus proches d'un numéro qui n'existe pas : deux avant, deux après
async function nearestNumbers(wanted: number): Promise<number[]> {
  try {
    const all = await $fetch<number[]>('/api/game-verse-numbers', { query: { game: props.game, location: props.location } })
    return [...all.filter(n => n < wanted).slice(-2), ...all.filter(n => n > wanted).slice(0, 2)]
  } catch {
    return []
  }
}

async function goToNumber() {
  jumpError.value = ''
  const number = jump.value.trim()
  if (!/^\d+$/.test(number)) {
    jumpError.value = 'Indiquez un numéro de verset'
    return
  }
  try {
    const found = await $fetch<Verse>('/api/game-verses', {
      query: { game: props.game, location: props.location, number }
    })
    jump.value = ''
    await openVerse(found.id)
  } catch {
    jumpError.value = isBook.value ? `Pas de verset ${number} dans le Livre des Secrets` : `Pas de verset ${number} dans ce lieu`
    // Les numéros ne se suivent pas : on indique ceux qui existent autour de celui demandé
    const near = await nearestNumbers(parseInt(number))
    if (near.length) jumpError.value += `. Les plus proches : ${near.join(', ')}.`
  }
}

function followLabel(outcome: Outcome) {
  if (props.modal) {
    if (endsExploration(outcome)) return props.endLabel || 'Fermer'
    if (outcome.verse) return 'Continuer'
    if (outcome.location === props.location || isBookLocation(outcome.location)) return 'Fermer la lecture'
    return outcome.location ? `Aller au lieu ${outcome.location}` : ''
  }
  if (endsExploration(outcome)) return 'Retour au plateau'
  if (outcome.verse) return 'Continuer'
  // Dans l'appli d'origine, la plupart de ces issues visent le lieu en cours : on repart de son entrée
  if (props.trail && (outcome.location === props.location || outcome.location === BOOK_OF_SECRETS)) return 'Terminer la lecture'
  if (outcome.location === props.location || outcome.location === BOOK_OF_SECRETS) return 'Revenir au début du lieu'
  if (outcome.location) return `Aller au lieu ${outcome.location}`
  return ''
}

watch(() => [props.game, props.location, currentId.value], async () => {
  await load()
  if (currentId.value) top.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}, { immediate: true })
</script>

<template>
  <section ref="top" class="scroll-mt-4" :class="modal ? '' : 'bg-stone-800/60 border border-stone-700 rounded-xl p-4 md:p-6'">
    <!-- Fenêtre : d'où vient l'entrée, le fil ← →, et la fermeture -->
    <div v-if="modal" class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <h2 id="verse-modal-title" class="text-xl font-bold text-amber-400">{{ modalTitle }}</h2>
      <div class="flex items-center gap-2">
        <template v-if="stack.length > 1">
          <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-xl disabled:opacity-40" :disabled="pos <= 0" aria-label="Entrée précédente du fil" title="Entrée précédente" @click="pos--">←</button>
          <span class="text-sm text-stone-300" aria-label="Position dans le fil">{{ pos + 1 }} / {{ stack.length }}</span>
          <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-xl disabled:opacity-40" :disabled="pos >= stack.length - 1" aria-label="Entrée suivante du fil" title="Entrée suivante" @click="pos++">→</button>
        </template>
        <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white font-semibold" @click="emit('close')">✕ Fermer</button>
      </div>
    </div>
    <div v-else class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <h2 class="text-xl font-bold text-amber-400">
        {{ isBook ? 'Livre des Secrets' : 'Journal d\'exploration' }}
        <span v-if="verse" class="text-sm font-normal text-stone-400">· <template v-if="inBook">{{ verse.locationName || 'Livre des Secrets' }}, </template>verset {{ verse.number }}</span>
      </h2>
      <div class="flex items-center gap-2">
        <!-- Lecture sur place : remonter et redescendre le fil, puis tout oublier -->
        <template v-if="trail && stack.length">
          <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-xl disabled:opacity-40" :disabled="pos <= 0" aria-label="Verset précédent du fil" title="Verset précédent" @click="pos--">←</button>
          <span class="text-sm text-stone-300" aria-label="Position dans le fil">{{ pos + 1 }} / {{ stack.length }}</span>
          <button type="button" class="w-11 h-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-xl disabled:opacity-40" :disabled="pos >= stack.length - 1" aria-label="Verset suivant du fil" title="Verset suivant" @click="pos++">→</button>
          <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm" title="Ferme la lecture : le fil est oublié" @click="endReading">Terminer la lecture</button>
        </template>
        <NuxtLink
            v-else-if="!trail && verse && !isEntry"
            :to="exploreLink(location)"
            class="min-h-[44px] px-3 flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg text-sm"
        >{{ isBook ? 'Autre verset' : inBook ? 'Revenir au lieu' : 'Début du lieu' }}</NuxtLink>
        <form class="flex items-center gap-1" @submit.prevent="goToNumber">
          <label class="sr-only" for="journal-jump">Aller au verset</label>
          <input
              id="journal-jump"
              v-model="jump"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="Verset n°"
              class="w-24 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500"
          />
          <button type="submit" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm">Aller</button>
        </form>
      </div>
    </div>
    <p v-if="jumpError" class="mb-3 p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">{{ jumpError }}</p>

    <p v-if="loading" class="text-stone-400">Chargement…</p>
    <p v-else-if="missing" class="text-stone-400">{{ modal ? 'Cette entrée est introuvable dans le référentiel.' : 'Ce lieu n\'a pas de journal d\'exploration dans le référentiel.' }}</p>
    <p v-else-if="isBook && !verse" class="text-stone-300">Tapez le numéro du verset que le jeu vous demande de lire, puis « Aller ».<template v-if="trail"> Pendant la lecture, ← et → remontent et redescendent les versets ouverts ; rien n'est gardé une fois la lecture terminée.</template></p>

    <template v-else-if="verse">
      <!-- Essai : lecture par la voix de l'appareil, avec le choix de la voix et de la vitesse (gardé sur l'appareil) -->
      <div v-if="canRead" class="mb-3 flex flex-wrap items-center gap-2">
        <button
            v-if="canReadText"
            type="button"
            class="min-h-[44px] px-4 rounded-lg text-sm font-semibold border"
            :class="speech.speaking.value && reading === 'text' ? 'bg-amber-600 border-white text-white' : 'bg-stone-700 hover:bg-stone-600 border-stone-500'"
            :aria-pressed="speech.speaking.value && reading === 'text'"
            title="Lecture par la voix de l'appareil"
            @click="toggleReading('text')"
        >{{ speech.speaking.value && reading === 'text' ? '■ Arrêter la lecture' : readLabel }}</button>
        <button
            v-if="canReadChoices"
            type="button"
            class="min-h-[44px] px-4 rounded-lg text-sm font-semibold border"
            :class="speech.speaking.value && reading === 'choices' ? 'bg-amber-600 border-white text-white' : 'bg-stone-700 hover:bg-stone-600 border-stone-500'"
            :aria-pressed="speech.speaking.value && reading === 'choices'"
            title="La voix de l'appareil énumère les choix offerts, sans leur résultat"
            @click="toggleReading('choices')"
        >{{ speech.speaking.value && reading === 'choices' ? '■ Arrêter la lecture' : '▶ Lire les choix' }}</button>
        <select
            v-if="speech.voices.value.length > 1"
            class="min-h-[44px] max-w-[16rem] px-2 bg-stone-800 border border-stone-600 rounded-lg text-sm text-stone-200"
            aria-label="Voix de lecture"
            title="Voix de lecture"
            :value="speech.voiceName.value"
            @change="speech.setVoice(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="v in speech.voices.value" :key="v.name" :value="v.name">{{ v.label }}</option>
        </select>
        <span v-else class="text-xs text-stone-400">Voix : {{ speech.voices.value[0]?.label ?? speech.voiceName.value }}</span>
        <select
            class="min-h-[44px] px-2 bg-stone-800 border border-stone-600 rounded-lg text-sm text-stone-200"
            aria-label="Vitesse de lecture"
            title="Vitesse de lecture"
            :value="speech.rate.value"
            @change="speech.setRate(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="r in SPEECH_RATES" :key="r.value" :value="r.value">{{ r.label }}</option>
        </select>
        <label v-if="canReadChoices" class="min-h-[44px] px-2 flex items-center gap-2 text-sm text-stone-200 cursor-pointer" title="Coupé : la voix ne dit que l'intitulé des choix">
          <input type="checkbox" class="w-5 h-5 accent-amber-500" :checked="speech.readReqs.value" @change="speech.setReadReqs(($event.target as HTMLInputElement).checked)" />
          Lire aussi les prérequis des choix
        </label>
        <label v-if="canReadChoices && holdings?.verdicts" class="min-h-[44px] px-2 flex items-center gap-2 text-sm text-stone-200 cursor-pointer" title="Coché : la voix ne lit pas les choix jugés impossibles pour l'instant, et dit combien elle en laisse. Tout reste affiché à l'écran.">
          <input type="checkbox" class="w-5 h-5 accent-amber-500" :checked="speech.onlyAvailable.value" @change="speech.setOnlyAvailable(($event.target as HTMLInputElement).checked)" />
          Ne lire que les choix disponibles
        </label>
      </div>
      <label v-if="holdings?.verdicts && (conditions.length || choices.length)" class="mb-3 min-h-[44px] px-2 inline-flex items-center gap-2 text-sm text-stone-200 cursor-pointer" title="Sous chaque choix, dit si les prérequis sont remplis. Le texte reste affiché tel quel.">
        <input type="checkbox" class="w-5 h-5 accent-amber-500" :checked="verdictSetting.on.value" @change="verdictSetting.set(($event.target as HTMLInputElement).checked)" />
        Afficher les verdicts des choix
      </label>
      <!-- eslint-disable vue/no-v-html : renderGameText échappe tout sauf son propre balisage -->
      <template v-for="(e, i) in body" :key="`t${i}`">
        <div class="game-text text-stone-100 text-base leading-relaxed" :class="gainsIn(e.text, body.slice(0, i).map(b => b.text).join('\n')).length ? 'mb-1' : 'mb-4'" v-html="rich(e.text)" />
        <StatusGainButtons :gains="gainsIn(e.text, body.slice(0, i).map(b => b.text).join('\n'))" :campaign-id="campaignId" />
        <VerseDice
            v-for="r in rollsAt(e)"
            :key="`d${r.index}`"
            :roll="r" :campaign-id="campaignId" :members="diceMembers" :none-here="!dicePartyHere.length"
            :location="verse.locationNumber" :verse="verse.number"
            :result="diceResults[r.index] ?? null"
            @update:result="diceResults[r.index] = $event"
        />
      </template>

      <figure v-if="verse.image" class="mb-4">
        <img :src="`/content/${verse.image}.jpg`" alt="Carte associée à ce verset" loading="lazy" class="max-w-full w-80 rounded-lg" />
        <figcaption v-if="verse.imageLang !== 'fr'" class="text-xs text-stone-400 mt-1">Carte disponible en anglais seulement.</figcaption>
      </figure>

      <div v-for="(group, g) in [conditions, choices]" :key="g" class="space-y-2" :class="g === 0 && conditions.length ? 'mb-4' : ''">
        <p v-if="g === 0 ? hasRealConditions : group.length" class="text-xs uppercase tracking-wide text-stone-400">
          {{ g === 0 ? 'Avant de choisir, vérifiez' : 'Vos choix' }}
        </p>
        <div
            v-for="(e, i) in group"
            :key="`${g}-${i}`"
            class="rounded-lg border p-3"
            :class="[g === 0 && !isPlainStep(e) ? 'border-purple-800 bg-purple-900/20' : 'border-stone-600 bg-black/20', diceHits.has(`${g}-${i}`) ? 'ring-2 ring-emerald-300' : '']"
        >
          <p v-if="diceHits.has(`${g}-${i}`)" class="mb-2 text-sm font-bold text-emerald-200">✓ Issue correspondante au jet</p>
          <div v-if="e.text && !(g === 0 && isPlainStep(e))" class="game-text text-stone-100 mb-2" v-html="rich(e.text, bodyText)" />
          <StatusGainButtons v-if="e.type === -1 && e.text" :gains="gainsIn(e.text, bodyText)" :campaign-id="campaignId" />
          <template v-if="g === 0">
            <VerseDice
                v-for="r in rollsAt(e)"
                :key="`d${r.index}`"
                :roll="r" :campaign-id="campaignId" :members="diceMembers" :none-here="!dicePartyHere.length"
                :location="verse.locationNumber" :verse="verse.number"
                :result="diceResults[r.index] ?? null"
                @update:result="diceResults[r.index] = $event"
            />
          </template>
          <div v-for="(o, j) in e.outcomes" :key="j" class="mt-2">
            <button
                type="button"
                class="w-full min-h-[44px] px-3 py-2 text-left rounded-lg bg-amber-700/40 hover:bg-amber-600/50 border border-amber-700"
                :class="diceHits.has(`${g}-${i}-${j}`) ? 'ring-2 ring-emerald-300' : ''"
                :aria-expanded="o.res ? picked === `${g}-${i}-${j}` : undefined"
                @click="choose(`${g}-${i}-${j}`, o)"
            >
              <span v-if="o.req" class="game-text block" v-html="rich(o.req, `${bodyText}\n${e.text ?? ''}`)" />
              <span v-else-if="g === 0 && isPlainStep(e) && e.text" class="game-text block font-semibold" v-html="rich(e.text, bodyText)" />
              <span v-else class="font-semibold">{{ e.outcomes.length > 1 ? `Issue ${j + 1}` : (g === 0 ? 'C\'est le cas' : 'Choisir') }}</span>
            </button>
            <p v-if="diceHits.has(`${g}-${i}-${j}`)" class="mt-1 text-sm font-bold text-emerald-200">✓ Issue correspondante au jet</p>
            <VerdictLine v-if="verdicts.get(`${g}-${i}-${j}`)" :judgement="verdicts.get(`${g}-${i}-${j}`)!" />
            <NoteForLater
                v-if="canNote && verdicts.get(`${g}-${i}-${j}`)?.state === 'ko'"
                :noted="isNoted(g, i, j)" :busy="noteBusy === `${g}-${i}-${j}`" :failed="noteFailed === `${g}-${i}-${j}`"
                @note="noteLater(g, i, j)"
            />
            <div v-if="picked === `${g}-${i}-${j}`" class="mt-2 pl-3 border-l-2 border-amber-600">
              <div v-if="o.res" class="game-text text-stone-100 leading-relaxed" v-html="rich(o.res, `${bodyText}\n${e.text ?? ''}\n${o.req ?? ''}`)" />
              <StatusGainButtons :gains="gainsOfOutcome(e, o, `${bodyText}\n${e.text ?? ''}\n${o.req ?? ''}`)" :campaign-id="campaignId" />
              <button
                  v-if="followLabel(o)"
                  type="button"
                  class="mt-2 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold"
                  @click="follow(o)"
              >{{ followLabel(o) }}</button>
              <button
                  v-if="canRestart && endsExploration(o)"
                  type="button"
                  class="mt-2 ml-2 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-400 rounded-lg font-semibold"
                  title="Revient à l'entrée du lieu, pour y explorer autre chose"
                  @click="restart"
              >{{ restartLabel || RESTART_LABEL }}</button>
            </div>
          </div>
        </div>
      </div>
      <template v-if="!conditions.length && !choices.length">
        <p class="text-stone-400 text-sm">Fin de ce verset.</p>
        <!-- Verset sans suite dans le journal d'un lieu : on repart vers le plateau ou vers une autre entrée -->
        <div v-if="!modal && !trail && !isBook" class="mt-2 flex flex-wrap gap-2">
          <NuxtLink :to="`/campaigns/${campaignId}/explore`" class="min-h-[44px] px-4 flex items-center bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Retour au plateau</NuxtLink>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-400 rounded-lg font-semibold" title="Revient à l'entrée du lieu, pour y explorer autre chose" @click="restart">{{ RESTART_LABEL }}</button>
        </div>
      </template>
    </template>
    <VerseModal
        v-if="bookEntry"
        :game="game"
        :location="location"
        :start="bookEntry"
        :sync-location="location"
        end-label="Retour au plateau"
        :restart-label="RESTART_LABEL"
        @close="closeBookEntry"
        @end="endFromBookEntry"
        @restart="restart"
    />
  </section>
</template>

<style scoped>
.game-text :deep(.game-token) {
  font-weight: 600;
  color: rgb(252 211 77);
}
</style>
