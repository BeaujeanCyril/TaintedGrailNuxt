<script setup lang="ts">
// Outils de jeu d'une campagne, les mêmes sur la fiche et sur l'exploration : fin de journée, actions
// et dons, gains et pertes, jeton et dé, cadrans, automatismes. Chaque outil suit son levier
// (utils/automation.ts). Le composant porte aussi les fenêtres qu'il ouvre.
import { automationOn, type AutomationState } from '~/utils/automation'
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
  play?: boolean // seulement les outils de partie : cadrans et automatismes sont rangés ailleurs par l'écran
}>()
const emit = defineEmits<{ changed: [] }>()
const open = ref<'day' | 'group' | 'reward' | 'help' | 'history' | null>(null)
const game = computed(() => getGame(props.campaign.game))
const helpCards = computed(() => game.value.helpCards)
const on = (key: Parameters<typeof automationOn>[1]) => automationOn(props.campaign, key)
const tool = computed(() => `min-h-[44px] bg-stone-700 hover:bg-stone-600 rounded-lg text-white ${props.compact ? 'px-3 text-sm' : 'px-4'}`)
</script>

<template>
  <div v-if="campaign.characters.length" class="flex gap-2" :class="compact ? 'flex-col' : 'flex-wrap items-start'">
    <button v-if="on('day')" type="button" :class="tool" @click="open = 'day'">
      Fin de journée<template v-if="campaign.dayPhase === 'dusk'"> : aube à faire</template>
    </button>
    <button v-if="on('group')" type="button" :class="tool" @click="open = 'group'">Actions et dons</button>
    <button v-if="on('reward')" type="button" :class="tool" @click="open = 'reward'">Gains et pertes</button>
    <div v-if="play" class="flex flex-wrap items-center gap-2 p-1 border border-stone-600 rounded-lg" role="group" aria-label="Lancers">
      <span class="px-2 text-sm text-stone-300">Lancers</span>
      <TableRolls :campaign-id="campaign.id" :compact="compact" :guardian-die="game.hasGuardians" :characters="game.hasTraits ? campaign.characters : undefined" />
    </div>
    <TableRolls v-else :campaign-id="campaign.id" :compact="compact" :guardian-die="game.hasGuardians" :characters="game.hasTraits ? campaign.characters : undefined" />
    <button type="button" :class="tool" title="Ce qui a changé sur les personnages, avec annulation" @click="open = 'history'">Historique</button>
    <button v-if="helpCards.length" type="button" :class="tool" @click="open = 'help'">Aides de jeu</button>
    <NuxtLink to="/diagnostic" :class="[tool, 'inline-flex items-center justify-center']" title="Résolution, densité et zone utile de cet écran">Diagnostic de l'écran</NuxtLink>
    <CampaignDials v-if="!play && on('dials')" :campaign-id="campaign.id" :dials="campaign.dials ?? []" @changed="emit('changed')" />
    <CampaignAutomation v-if="!play" :campaign="campaign" @changed="emit('changed')" />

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
    <HistoryPanel v-if="open === 'history'" :campaign-id="campaign.id" @changed="emit('changed')" @close="open = null" />
    <HelpCards v-if="open === 'help'" :cards="helpCards" @close="open = null" />
    <DayCycleModal v-if="open === 'day' && on('day')" :campaign-id="campaign.id" :phase="campaign.dayPhase" @changed="emit('changed')" @close="open = null" />
  </div>
</template>
