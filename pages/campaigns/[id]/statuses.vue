<script setup lang="ts">
// Statuts de la campagne : consultés et cochés très souvent pendant la lecture, d'où leur onglet.

const route = useRoute()
const campaignId = computed(() => parseInt(route.params.id as string))
const campaign = ref<{ name: string; game: string; currentChapter?: string | null } | null>(null)

onMounted(async () => {
  try {
    campaign.value = await $fetch(`/api/campaigns/${campaignId.value}`)
  } catch (e: any) {
    if (e.statusCode === 404) await navigateTo('/')
    console.error('Erreur chargement campagne:', e)
  }
})
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <TableRolls :campaign-id="campaignId" display />
    <CampaignHeader :campaign-id="campaignId" :campaign="campaign" active="statuses" />
    <main class="container mx-auto px-4 max-w-4xl py-4">
      <CampaignStatusesModal inline open :campaign-id="campaignId" />
    </main>
    <TabletBar :campaign-id="campaignId" active="statuses" />
  </div>
</template>
