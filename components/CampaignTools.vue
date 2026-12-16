<script setup lang="ts">
// Outils de jeu d'une campagne, les mêmes sur la fiche et sur l'exploration : fin de journée, actions
// et dons, gains et pertes, jeton et dé, cadrans, automatismes. Chaque outil suit son levier
// (utils/automation.ts). Le composant porte aussi les fenêtres qu'il ouvre.
import { AUTOMATIONS, automationOn, type AutomationState } from '~/utils/automation'
import { getGame } from '~/utils/games'

const props = defineProps<{
  campaign: AutomationState & {
    id: number
    dayPhase?: string
    characters: any[]
    boardTiles?: { number: number; x: number; y: number }[]
    replacements?: { fromNumber: number; toNumber: number }[]
    dials?: { id: number; kind: string; label: string; value: number; locationNumber: number | null }[]
  }
  locationNames?: Record<number, { name: string }>
  compact?: boolean // volet étroit (mode tablette) : boutons en colonne
  bar?: boolean // barre du haut : Fin de journée, Actions et dons, Gains et pertes, lancers et Historique, en ligne
  play?: boolean // seulement les outils de partie : cadrans et automatismes sont rangés ailleurs par l'écran
}>()
const emit = defineEmits<{ changed: [] }>()
const open = ref<'day' | 'group' | 'reward' | 'history' | 'settings' | null>(null)
const game = computed(() => getGame(props.campaign.game))
// Réglages de la campagne : dans la barre du haut, un seul bouton « Réglages » ouvre un panneau avec les cadrans et les automatismes
// (mêmes composants que le volet Options). Deux boutons de plus ne tiennent pas entre les deux colonnes de fiches.
const hasAutomation = computed(() => AUTOMATIONS.some(a => a.needs(game.value)))
const on = (key: Parameters<typeof automationOn>[1]) => automationOn(props.campaign, key)
const { topBarAvailable } = useTabletMode()
// Quand la barre du haut est disponible, elle porte déjà ces outils : le volet ne les répète pas
const inTopBar = computed(() => !props.bar && topBarAvailable.value)
const barTool = 'min-h-[48px] min-w-[88px] px-2 shrink-0 flex flex-col items-center justify-center gap-0 bg-stone-700 hover:bg-stone-600 rounded-lg text-white text-xs font-semibold leading-tight whitespace-nowrap'
const tool = computed(() => `min-h-[44px] bg-stone-700 hover:bg-stone-600 rounded-lg text-white ${props.compact ? 'px-3 text-sm' : 'px-4'}${props.bar ? ' whitespace-nowrap shrink-0' : ''}`)
</script>

<template>
  <div v-if="campaign.characters.length" class="flex gap-2" :class="bar ? 'items-center' : compact ? 'flex-col' : 'flex-wrap items-start'">
    <!-- Au crépuscule validé, le libellé dit l'étape à faire (même ligne, la barre ne grandit pas) ; bordure blanche en plus, jamais la couleur seule -->
    <button v-if="on('day') && bar" type="button" :class="[barTool, campaign.dayPhase === 'dusk' ? 'border-2 border-white' : '']" :aria-label="campaign.dayPhase === 'dusk' ? 'Fin de journée : aube à faire' : 'Fin de journée'" :title="campaign.dayPhase === 'dusk' ? 'Fin de journée : aube à faire' : 'Fin de journée'" @click="open = 'day'"><PictoIcon name="day" small />{{ campaign.dayPhase === 'dusk' ? 'Aube à faire' : 'Fin de journée' }}</button>
    <button v-else-if="on('day') && !inTopBar" type="button" :class="tool" @click="open = 'day'">
      Fin de journée<template v-if="campaign.dayPhase === 'dusk'"> : aube à faire</template>
    </button>
    <!-- Barre du haut : pictogramme et court libellé, côte à côte avec les pictogrammes seuls des lancers -->
    <button v-if="on('group') && bar" type="button" :class="barTool" aria-label="Actions et dons" title="Actions et dons" @click="open = 'group'"><PictoIcon name="actions" small />Actions &amp; dons</button>
    <button v-else-if="on('group') && !inTopBar" type="button" :class="tool" @click="open = 'group'">Actions et dons</button>
    <button v-if="on('reward') && bar" type="button" :class="barTool" aria-label="Gains et pertes" title="Gains et pertes" @click="open = 'reward'"><PictoIcon name="gains" small />Gains/pertes</button>
    <button v-else-if="on('reward') && !inTopBar" type="button" :class="tool" @click="open = 'reward'">Gains et pertes</button>
    <TableRolls v-if="bar" :campaign-id="campaign.id" icons :guardian-die="game.hasGuardians" :characters="game.hasTraits ? campaign.characters : undefined" />
    <div v-else-if="play && !inTopBar" class="flex flex-wrap items-center gap-2 p-1 border border-stone-600 rounded-lg" role="group" aria-label="Lancers">
      <span class="px-2 text-sm text-stone-300">Lancers</span>
      <TableRolls :campaign-id="campaign.id" :compact="compact" :guardian-die="game.hasGuardians" :characters="game.hasTraits ? campaign.characters : undefined" />
    </div>
    <TableRolls v-else-if="!play && !inTopBar" :campaign-id="campaign.id" :compact="compact" :guardian-die="game.hasGuardians" :characters="game.hasTraits ? campaign.characters : undefined" />
    <button v-if="bar" type="button" :class="barTool" aria-label="Historique" title="Ce qui a changé sur les personnages, avec annulation" @click="open = 'history'"><PictoIcon name="history" small />Historique</button>
    <button v-else-if="!inTopBar" type="button" :class="tool" title="Ce qui a changé sur les personnages, avec annulation" @click="open = 'history'">Historique</button>
    <button v-if="bar && (hasAutomation || on('dials'))" type="button" :class="barTool" aria-label="Réglages : cadrans et automatismes" title="Cadrans et automatismes de la campagne" @click="open = 'settings'"><PictoIcon name="automation" small />Réglages</button>
    <CampaignDials v-if="!play && !bar && !inTopBar && on('dials')" :campaign-id="campaign.id" :dials="campaign.dials ?? []" @changed="emit('changed')" />
    <CampaignAutomation v-if="!play && !bar && !inTopBar" :campaign="campaign" @changed="emit('changed')" />

    <GroupActionPanel
        v-if="open === 'group'"
        :campaign-id="campaign.id" :characters="campaign.characters" :tiles="campaign.boardTiles ?? []"
        :replacements="campaign.replacements ?? []" :location-names="locationNames"
        :block-passed="on('actions')" :energy-cap="on('energyCap')" :explore-once="on('exploreOnce')"
        @changed="emit('changed')" @close="open = null"
    />
    <RewardPanel
        v-if="open === 'reward'"
        :campaign-id="campaign.id" :characters="campaign.characters" :energy-cap="on('energyCap')" :resource-cap="on('resourceCap')"
        :replacements="campaign.replacements ?? []" :location-names="locationNames"
        @changed="emit('changed')" @close="open = null"
    />
    <TopBarPopover v-if="open === 'settings'" title="Réglages de la campagne" @close="open = null">
      <section v-if="on('dials')" aria-labelledby="set-dials" class="mb-4">
        <h3 id="set-dials" class="mb-2 text-xs font-bold tracking-wide uppercase text-stone-300">Cadrans : {{ (campaign.dials ?? []).length }}</h3>
        <CampaignDials :campaign-id="campaign.id" :dials="campaign.dials ?? []" flat @changed="emit('changed')" />
      </section>
      <section v-if="hasAutomation" aria-labelledby="set-auto">
        <h3 id="set-auto" class="mb-2 text-xs font-bold tracking-wide uppercase text-stone-300">Automatismes : {{ AUTOMATIONS.filter(a => a.needs(game) && on(a.key)).length }} sur {{ AUTOMATIONS.filter(a => a.needs(game)).length }} en service</h3>
        <CampaignAutomation :campaign="campaign" flat @changed="emit('changed')" />
      </section>
    </TopBarPopover>
    <HistoryPanel v-if="open === 'history'" :campaign-id="campaign.id" @changed="emit('changed')" @close="open = null" />
    <DayCycleModal v-if="open === 'day' && on('day')" :campaign-id="campaign.id" :phase="campaign.dayPhase" @changed="emit('changed')" @close="open = null" />
  </div>
</template>
