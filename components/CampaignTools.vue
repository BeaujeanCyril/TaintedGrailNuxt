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
const open = ref<'day' | 'group' | 'reward' | 'history' | 'automation' | 'dials' | null>(null)
const game = computed(() => getGame(props.campaign.game))
// Réglages de la campagne : dans la barre du haut, deux boutons ouvrent chacun leur panneau (mêmes composants que le volet Options)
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
    <button v-if="bar && hasAutomation" type="button" :class="barTool" aria-label="Automatismes" title="Automatismes de la campagne" @click="open = 'automation'"><PictoIcon name="automation" small />Automatismes</button>
    <button v-if="bar && on('dials')" type="button" :class="barTool" aria-label="Cadrans" title="Cadrans posés sur la table" @click="open = 'dials'"><PictoIcon name="dials" small />Cadrans</button>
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
    <TopBarPopover v-if="open === 'automation'" title="Automatismes" @close="open = null">
      <CampaignAutomation :campaign="campaign" flat @changed="emit('changed')" />
    </TopBarPopover>
    <TopBarPopover v-if="open === 'dials'" title="Cadrans" @close="open = null">
      <CampaignDials :campaign-id="campaign.id" :dials="campaign.dials ?? []" flat @changed="emit('changed')" />
    </TopBarPopover>
    <HistoryPanel v-if="open === 'history'" :campaign-id="campaign.id" @changed="emit('changed')" @close="open = null" />
    <DayCycleModal v-if="open === 'day' && on('day')" :campaign-id="campaign.id" :phase="campaign.dayPhase" @changed="emit('changed')" @close="open = null" />
  </div>
</template>
