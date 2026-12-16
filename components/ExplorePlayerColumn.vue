<script setup lang="ts">
// Colonne étroite au bord du plateau d'Exploration : jusqu'à deux personnages l'un sous l'autre,
// réduits à leur nom, leurs trois jauges et leurs caractéristiques. On lit ; les valeurs ne se modifient au toucher que si le groupe a coupé des automatismes. Toucher le nom ouvre la fiche complète du personnage (volet), la même que dans « Joueurs ».
import { findCharacter, getGame, resolveLocation, TRAITS, type GameDef, type TraitKey, type ResourceKey } from '~/utils/games'
import { TRAIT_PAIRS } from '~/utils/rules/progression'
import { traitLeaders } from '~/utils/rules/traitLeaders'
import { gameIcon, type GameIconName } from '~/utils/gameIcons'
import { readTracks, trackLimit } from '~/utils/rules/day'
import { characterStates } from '~/utils/rules/states'
import { detachedIds } from '~/utils/rules/groupTravel'
import { automationOn, AUTOMATIONS } from '~/utils/automation'

type Gauged = { id: number; characterType: string; playerName?: string; energy: number; health: number; terror: number; tracks?: unknown } & Partial<Record<TraitKey, number>> & Partial<Record<ResourceKey, number>> & { locationNumber?: number | null }
// Les six caractéristiques, rangées par paires opposées : une paire par ligne
const short = (k: TraitKey) => TRAITS.find(t => t.key === k)?.short ?? k
const full = (k: TraitKey) => TRAITS.find(t => t.key === k)?.label ?? k
const props = defineProps<{ characters: Gauged[]; team?: Gauged[]; game: GameDef; states?: boolean; campaign?: { id: number; game: string; options?: unknown } | null; reserveBar?: boolean; replacements?: { fromNumber: number; toNumber: number }[]; locationNames?: Record<number, { name?: string }> }>()
const emit = defineEmits<{ changed: []; 'open-sheet': [id: number] }>()
// Plein écran du navigateur : seulement là, on gagne assez de hauteur pour retirer les libellés et agrandir le contenu.
// Hors plein écran, la présentation compacte d'avant (libellés écrits, petites tailles) reste.
const { fullscreen: big } = useFullscreen()

// La valeur la plus haute du groupe pour chaque caractéristique : vert + gras + repère « ▲ » (jamais la couleur seule).
// On compare tout le groupe affiché (team), pas seulement les deux fiches de cette colonne.
const leaders = computed(() => traitLeaders(props.team ?? props.characters, TRAIT_PAIRS.flat() as TraitKey[]))

// Une alerte par jauge : le contour de la jauge passe en rouge (2 px, plein) et un mot sobre, en pastille à fine bordure
// pleine, dit l'état : la couleur ne porte rien seule. Le détail de la règle est dans l'infobulle (title).
// Aucune bordure pointillée ni tiretée.
const ALERTS = {
  exhausted: { word: 'Épuisé', hint: "Énergie dans les cases rouges : au repos, on ne récupère que 4 d'énergie." },
  dying: { word: 'Mourant', hint: 'Santé à 0 : attachez la carte « Vous êtes Mourant » et fuyez la rencontre en cours.' },
  mad: { word: 'Fou', hint: 'Terreur dans les cases rouges : attachez la carte « Vous Devenez Fou » ; au crépuscule, le cauchemar remplace le rêve.' },
  panic: { word: 'Panique', hint: 'Terreur supérieure à la santé : en rencontre, la première carte du tour vient du dessus du paquet, et on ne pioche pas en fin de tour.' }
} as const

// Valeurs modifiables à la main : seulement quand le groupe a coupé au moins un des automatismes
// qui font bouger les compteurs (actions, voyage, fin de journée, gains et pertes, actions de groupe).
// Tant que tout est automatique, l'appli tient les compteurs et la fiche se lit seulement.
const VALUE_AUTOMATIONS = ['actions', 'travel', 'day', 'reward', 'group'] as const
const editable = computed(() => {
  const c = props.campaign
  if (!c) return false
  // Un jeu sans règles de table relues n'a aucun automatisme : tout est manuel
  const relevant = VALUE_AUTOMATIONS.filter(k => AUTOMATIONS.find(a => a.key === k)?.needs(getGame(c.game)))
  return relevant.length === 0 || relevant.some(k => !automationOn(c as any, k))
})
function gauges(c: Gauged) {
  const base = readTracks(c.tracks)?.energy ?? null
  const on = new Set(props.states ? characterStates(c).map(s => s.key) : [])
  const alert = (...keys: (keyof typeof ALERTS)[]) => keys.filter(k => on.has(k)).map(k => ALERTS[k])
  return [
    // Énergie : sur sa base ; au-dessus, c'est du bonus, dit à part
    { stat: 'energy' as const, icon: 'energy' as GameIconName, label: 'Énergie', value: c.energy, max: base, extra: base !== null && c.energy > base ? `dont +${c.energy - base} bonus` : '', extraShort: base !== null && c.energy > base ? `+${c.energy - base} bonus` : '', alerts: alert('exhausted') },
    { stat: 'health' as const, icon: 'health' as GameIconName, label: 'Santé', value: c.health, max: trackLimit(c.tracks, 'health'), extra: '', extraShort: '', alerts: alert('dying') },
    // Fou et Panique peuvent coexister : les deux mots sont écrits
    { stat: 'terror' as const, icon: 'terror' as GameIconName, label: 'Terreur', value: c.terror, max: trackLimit(c.tracks, 'terror'), extra: '', extraShort: '', alerts: alert('mad', 'panic') }
  ]
}

// Fenêtre de saisie : une valeur à la fois, avec − / + et un champ
const edit = ref<{ c: Gauged; stat: 'energy' | 'health' | 'terror'; label: string; value: number; max: number | null } | null>(null)
const draft = ref(0)
const saving = ref(false)
const editError = ref('')
function openEdit(c: Gauged, g: { stat: 'energy' | 'health' | 'terror'; label: string; value: number }) {
  if (!editable.value) return
  edit.value = { c, stat: g.stat, label: g.label, value: g.value, max: trackLimit(c.tracks, g.stat) }
  draft.value = g.value
  editError.value = ''
}
function step(delta: number) {
  const max = edit.value?.max
  const next = (Number.isFinite(draft.value) ? draft.value : 0) + delta
  draft.value = Math.max(0, max != null ? Math.min(max, next) : next)
}
async function saveEdit() {
  const e = edit.value
  if (!e || !props.campaign) return
  let v = Math.trunc(Number(draft.value))
  if (!Number.isFinite(v)) v = e.value
  v = Math.max(0, e.max != null ? Math.min(e.max, v) : v)
  if (v === e.value) { edit.value = null; return }
  saving.value = true
  editError.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/characters/${e.c.id}`, { method: 'PUT', body: { [e.stat]: v } })
    edit.value = null
    emit('changed')
  } catch (err: any) {
    editError.value = err?.data?.statusMessage ?? 'La modification a échoué'
  } finally {
    saving.value = false
  }
}
// Lieu actuel : le numéro du lieu qui remplace l'ancien s'il a été retiré de la partie
const placeOf = (c: Gauged) => (c.locationNumber ? resolveLocation(c.locationNumber, props.replacements ?? []) : null)
const placeName = (n: number) => props.locationNames?.[n]?.name
// Règle maison « le groupe voyage ensemble » : qui est resté en arrière (le plus grand groupe au même lieu fait « le groupe »)
const detached = computed(() => {
  if (!props.campaign || !automationOn(props.campaign as any, 'groupTravel')) return new Set<number>()
  const all = (props.team ?? props.characters).map(c => ({ id: c.id, name: c.characterType, energy: c.energy, locationNumber: c.locationNumber ?? null }))
  return detachedIds(all, n => resolveLocation(n, props.replacements ?? []))
})
// Ressources du personnage : pictogrammes sans libellé écrit (le nom reste en infobulle et pour les lecteurs d'écran)
const RESOURCE_NAMES: Record<ResourceKey, string> = { food: 'Nourriture', wealth: 'Richesse', reputation: 'Réputation', experience: 'Expérience', magic: 'Magie', prosperity: 'Prospérité' }
const resources = computed(() => props.game.resources.map(r => ({ key: r.key, label: RESOURCE_NAMES[r.key] ?? r.label })))
// Ressources en rangées ÉQUILIBRÉES (5 → 3+2, 4 → 2+2, 6 → 3+3), jamais 4+1 : le nombre de colonnes dépend du nombre de ressources.
// Trois colonnes sont gardées tant que chaque rangée tient en largeur avec ses valeurs réelles ; sinon deux colonnes.
// `equal` : cellules de largeur égale (colonnes alignées) quand toutes les valeurs ont au plus deux chiffres, sinon largeur du contenu.
function resourceLayout(c: Gauged) {
  const list = resources.value
  const n = list.length
  const avail = big.value ? 134 : 118
  const icon = big.value ? 24 : 20
  const width = (r: { key: ResourceKey }) => icon + 9.6 * String(c[r.key] ?? 0).length
  const split = (cols: number) => {
    const rowCount = Math.ceil(n / cols)
    const rows: typeof list[] = []
    let i = 0
    for (let k = 0; k < rowCount; k++) {
      const size = Math.floor(n / rowCount) + (k < n % rowCount ? 1 : 0)
      rows.push(list.slice(i, i + size)); i += size
    }
    return rows
  }
  const base = n <= 1 ? 1 : n === 4 ? 2 : Math.min(n, 3)
  let cols = base
  let rows = split(cols)
  if (rows.some(row => row.reduce((t, r) => t + width(r), 0) > avail) && cols > 2) { cols = 2; rows = split(cols) }
  const equal = list.every(r => String(c[r.key] ?? 0).length <= 2)
  return { cols, rows, equal }
}
const color = (c: Gauged) => findCharacter(props.game, c.characterType)?.color ?? 'from-stone-600 to-stone-800'
</script>

<template>
  <!-- Hauteur fixe, la même que celle du plateau (calculée sur l'écran, jamais sur la barre du bas qui se superpose) :
       elle ne bouge ni quand la barre se cache, ni quand une alerte s'affiche. Chaque fiche est compacte pour tout montrer. -->
  <div data-player-column class="shrink-0 self-start flex flex-col gap-1 min-h-[360px]" :class="[big ? 'w-36' : 'w-32', reserveBar ? 'h-[calc(100dvh-4.5rem-2px)]' : 'h-[calc(100dvh-1rem)]']">
    <article
        v-for="c in characters" :key="c.id"
        data-fiche :data-character-id="c.id"
        class="flex-1 min-h-0 flex flex-col p-1 rounded-xl border border-white/20 bg-gradient-to-br text-white overflow-y-auto"
        :class="[color(c), big ? 'gap-1' : 'gap-0.5']"
        :aria-label="`${c.characterType} : énergie ${c.energy}, santé ${c.health}, terreur ${c.terror}`"
    >
      <!-- Nom et lieu actuel : sur la même ligne si la place le permet, sinon le lieu passe dessous. La police du nom ne change jamais.
           Sans lieu, un repère invisible garde la même mise en page. -->
      <!-- Toute l'en-tête (nom, lieu, joueur) se touche pour ouvrir la fiche complète ; un balayage ne vaut pas un toucher -->
      <button type="button" class="block w-full text-left rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" :aria-label="`Ouvrir la fiche de ${c.characterType}`" title="Ouvrir la fiche complète" @click="emit('open-sheet', c.id)">
      <div class="flex flex-wrap items-center gap-x-1.5">
        <h3 class="font-bold leading-tight break-words" :class="big ? 'text-xl' : 'text-base'">{{ c.characterType }}</h3>
        <span
            class="inline-flex items-center gap-0.5 font-semibold leading-tight" :class="[big ? 'text-base' : 'text-sm', placeOf(c) ? 'text-white' : 'invisible']"
            :title="placeOf(c) ? `Lieu ${placeOf(c)}${placeName(placeOf(c)!) ? ' : ' + placeName(placeOf(c)!) : ''}` : undefined"
            :aria-hidden="placeOf(c) ? undefined : 'true'"
        >
          <svg class="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.2" /></svg>
          <span>{{ placeOf(c) ?? 0 }}</span>
          <span v-if="placeOf(c)" class="sr-only">Lieu {{ placeOf(c) }}</span>
        </span>
      </div>
      <div v-if="c.playerName || detached.has(c.id)" class="-mt-1 flex items-center gap-1 min-w-0">
        <p v-if="c.playerName" class="font-normal text-white/80 truncate min-w-0" :class="big ? 'text-sm' : 'text-xs'">{{ c.playerName }}</p>
        <!-- Resté en arrière : texte et pictogramme (lien rompu), jamais la couleur seule -->
        <span v-if="detached.has(c.id)" class="ml-auto shrink-0 inline-flex items-center gap-0.5 px-1 rounded border border-white/70 text-xs font-semibold leading-tight" :title="`Séparé du groupe : ${c.characterType} doit rejoindre le lieu du groupe (voyage seul, même coût)`">
          <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /><path d="M4 4l16 16" /></svg>
          Séparé
        </span>
      </div>
      </button>
      <dl class="flex flex-col gap-0.5">
        <div v-for="g in gauges(c)" :key="g.label" class="relative px-1.5 py-0 rounded bg-black/30 border-2" :data-big="big" :class="[big ? 'flex flex-wrap items-center content-center gap-x-1 gap-y-0.5 min-h-[36px] !px-1' : 'grid grid-cols-[auto_1fr] items-center gap-x-1 min-h-[40px]', g.alerts.length ? 'border-red-500' : editable ? 'border-white/30' : 'border-transparent']">
          <!-- Plein écran : pas de libellé écrit, l'icône parle d'elle-même ; son nom reste pour les lecteurs d'écran et en infobulle.
               Hors plein écran : le libellé est écrit comme avant. -->
          <template v-if="big">
            <div class="flex items-center gap-1.5">
              <dt class="flex-shrink-0"><GameIcon :name="g.icon" :label="g.label" class="!w-7 !h-7" /></dt>
              <dd class="text-3xl font-bold leading-none">{{ g.value }}<span v-if="g.max !== null" class="text-base leading-none font-normal opacity-80">/{{ g.max }}</span></dd>
            </div>
          </template>
          <template v-else>
            <dt class="col-span-2 flex items-center gap-1 text-xs text-white/80"><GameIcon :name="g.icon" class="-my-0.5" />{{ g.label }}</dt>
            <dd class="text-2xl font-bold leading-none">{{ g.value }}<span v-if="g.max !== null" class="text-sm leading-none font-normal opacity-80">/{{ g.max }}</span></dd>
          </template>
          <dd v-if="g.extra" class="opacity-90" :class="big ? 'text-sm basis-full' : 'text-xs text-right leading-tight'" :title="g.extra"><template v-if="big">{{ g.extra }}</template><template v-else>{{ g.extraShort }}<span class="sr-only"> ({{ g.extra }})</span></template></dd>
          <!-- Plein écran : les pastilles se placent à droite de la valeur (« 0/6 Épuisé ») quand elles tiennent, sinon elles passent dessous -->
          <dd v-if="g.alerts.length" class="flex flex-wrap gap-x-1 gap-y-0.5" :class="big ? 'contents' : 'justify-end'" role="status">
            <span v-for="x in g.alerts" :key="x.word" class="inline-flex items-center rounded-full border border-solid border-white/70 bg-black/40 font-semibold text-white/90" :class="big ? 'px-[3px] text-sm leading-4' : 'px-1.5 text-xs leading-4'" :title="x.hint">{{ x.word }}</span>
          </dd>
          <!-- Toute la jauge se touche pour modifier la valeur (seulement si des automatismes sont coupés) -->
          <button v-if="editable" type="button" class="absolute inset-0 w-full h-full rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" :aria-label="`Modifier ${g.label} de ${c.characterType} : ${g.value}`" @click="openEdit(c, g)" />
        </div>
      </dl>
      <!-- Caractéristiques (jeux qui en ont) : une paire opposée par ligne, libellés abrégés -->
      <dl v-if="game.hasTraits" class="grid grid-cols-2 gap-y-0 py-0.5 rounded bg-black/30" :class="big ? 'gap-x-3 px-1.5 text-base' : 'gap-x-5 px-1 text-xs'" aria-label="Caractéristiques">
        <template v-for="pair in TRAIT_PAIRS" :key="pair[0]">
          <div v-for="k in pair" :key="k" class="flex items-center justify-between gap-1" :class="big ? 'min-h-[32px]' : 'min-h-[24px]'" :title="leaders[k].has(c.id) ? `${full(k)} : la plus haute du groupe` : full(k)">
            <dt class="flex items-center text-white/80"><GameIcon v-if="gameIcon(k)" :name="gameIcon(k)!" :label="full(k)" :class="big ? '!w-7 !h-7 -my-0.5' : '!w-[25px] !h-[25px] -my-0.5'" /><template v-else>{{ short(k) }}</template></dt>
            <dd class="font-bold" :class="[big ? 'text-lg' : 'text-sm', leaders[k].has(c.id) ? 'px-1 rounded bg-green-100 text-green-800' : '']">{{ c[k] ?? 0 }}<span v-if="leaders[k].has(c.id)" class="sr-only"> (la plus haute du groupe)</span></dd>
          </div>
        </template>
      </dl>
      <!-- Ressources : pictogrammes et valeurs, sans libellé écrit ; une valeur à 0 reste là, atténuée -->
      <!-- Plein écran : le bloc grandit (jusqu'à ≈ 2× sa hauteur) avec la place libre de la fiche et répartit ses rangées ; il ne prend jamais plus que ce qui reste.
           Rangées équilibrées (resourceLayout) : cellules de largeur égale, la dernière rangée plus courte est centrée ;
           trois chiffres font passer de trois à deux colonnes, sans jamais déborder ni se chevaucher. -->
      <ul v-if="resources.length" class="flex flex-col px-0 py-0.5 rounded bg-black/30" :class="big ? 'grow max-h-[124px] justify-evenly' : 'gap-y-0.5'" aria-label="Ressources">
        <li v-for="(row, ri) in resourceLayout(c).rows" :key="ri" class="flex" :class="resourceLayout(c).equal ? 'justify-center' : 'justify-evenly'">
          <div v-for="r in row" :key="r.key" class="flex items-center justify-center min-w-0" :style="resourceLayout(c).equal ? { width: `${100 / resourceLayout(c).cols}%` } : undefined" :class="[big ? 'min-h-[28px]' : 'min-h-[20px]', (c[r.key] ?? 0) === 0 ? 'opacity-50' : '']" :title="`${r.label} : ${c[r.key] ?? 0}`">
            <ResourceIcon :name="r.key" class="flex-shrink-0" :class="big ? 'w-[24px] h-[24px]' : 'w-[20px] h-[20px]'" />
            <span class="font-bold text-base leading-none tabular-nums break-all">{{ c[r.key] ?? 0 }}</span>
            <span class="sr-only">{{ r.label }}</span>
          </div>
        </li>
      </ul>
    </article>
    <!-- Saisie d'une valeur à la main -->
    <div v-if="edit" class="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="stat-edit-title" @click.self="edit = null" @keydown.esc="edit = null">
      <form class="w-full max-w-sm bg-stone-800 border border-stone-600 rounded-xl p-4 text-white" @submit.prevent="saveEdit">
        <h2 id="stat-edit-title" class="text-lg font-bold text-amber-400 mb-3">{{ edit.label }} de {{ edit.c.characterType }}</h2>
        <div class="flex items-center justify-center gap-3 mb-2">
          <button type="button" class="w-12 h-12 text-2xl bg-stone-700 hover:bg-stone-600 rounded-lg" :aria-label="`Moins de ${edit.label}`" @click="step(-1)">−</button>
          <input v-model.number="draft" type="number" inputmode="numeric" min="0" :max="edit.max ?? undefined" class="w-24 min-h-[48px] text-center text-2xl font-bold bg-black/30 border border-stone-500 rounded-lg" :aria-label="edit.label" />
          <button type="button" class="w-12 h-12 text-2xl bg-stone-700 hover:bg-stone-600 rounded-lg" :aria-label="`Plus de ${edit.label}`" @click="step(1)">+</button>
        </div>
        <p class="text-center text-sm text-stone-300 mb-3">Valeur actuelle : {{ edit.value }}<template v-if="edit.max !== null"> · maximum {{ edit.max }}</template></p>
        <p v-if="editError" class="mb-3 text-sm text-red-300" role="alert">{{ editError }}</p>
        <div class="flex gap-2">
          <button type="button" class="flex-1 min-h-[48px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="edit = null">Annuler</button>
          <button type="submit" class="flex-1 min-h-[48px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold disabled:opacity-50" :disabled="saving">{{ saving ? 'Enregistrement…' : 'Valider' }}</button>
        </div>
      </form>
    </div>
  </div>
</template>
