<script setup lang="ts">
// En-tête commun des écrans d'une campagne : où l'on est, et les espaces. Aucune action ici.
// En mode tablette, il se réduit au nom : la barre du bas porte la navigation.
import { useTabletMode } from '~/composables/useTabletMode'
import { getGame, ordinalPart } from '~/utils/games'

const props = defineProps<{
  campaignId: number
  campaign: { name: string; game: string; currentChapter?: string | null; chapterPart?: number | null } | null
  active: 'save' | 'explore' | 'table' | 'secrets' | 'notes' | 'statuses' | 'campaign'
}>()
const { tablet } = useTabletMode()
const game = computed(() => getGame(props.campaign?.game))
</script>

<template>
  <header class="bg-stone-800/50 border-b border-stone-700" :class="tablet ? 'py-2' : 'py-4'">
    <div class="container mx-auto px-4">
      <NuxtLink v-if="!tablet" to="/" class="min-h-[44px] inline-flex items-center gap-1 text-stone-300 hover:text-amber-400 text-sm">
        <span aria-hidden="true">←</span> Toutes les campagnes
      </NuxtLink>
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 class="font-bold text-amber-400" :class="tablet ? 'text-xl' : 'text-3xl'">{{ campaign?.name || 'Chargement…' }}</h1>
        <p class="text-stone-300">
          {{ game.title }}
          <template v-if="game.chapters.length"> · Chapitre <strong class="text-white">{{ campaign?.currentChapter ?? 'non choisi' }}<template v-if="campaign?.currentChapter && campaign.chapterPart">, {{ ordinalPart(campaign.chapterPart) }} partie</template></strong></template>
        </p>
      </div>
      <CampaignTabs v-if="!tablet" :campaign-id="campaignId" :active="active" />
    </div>
  </header>
</template>
