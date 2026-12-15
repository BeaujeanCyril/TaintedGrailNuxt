<script setup lang="ts">
// Interrupteurs des automatismes d'une campagne : le Wyrd et la « Fin de journée ».
// Le réglage est sur le serveur, donc le même sur tous les appareils. N'apparaît que dans
// les jeux qui ont la mécanique (utils/games.ts). L'état est écrit en toutes lettres.
import { getGame } from '~/utils/games'

const props = defineProps<{ campaign: { id: number; game: string; autoWyrd: boolean; autoDay: boolean } }>()
const emit = defineEmits<{ changed: [] }>()
const game = computed(() => getGame(props.campaign.game))
const busy = ref(false)
const error = ref('')

async function set(key: 'autoWyrd' | 'autoDay', value: boolean) {
  busy.value = true
  error.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/automation`, { method: 'PUT', body: { [key]: value } })
    emit('changed')
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? 'Réglage non enregistré'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <button
      v-if="game.hasWyrd"
      type="button"
      class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50"
      :aria-pressed="campaign.autoWyrd"
      :disabled="busy"
      title="La brume recouvre les lieux hors de portée d'un menhir actif, et un menhir activé fait apparaître ses neuf lieux"
      @click="set('autoWyrd', !campaign.autoWyrd)"
  >Wyrd automatique : <strong>{{ campaign.autoWyrd ? 'oui' : 'non' }}</strong></button>
  <button
      v-if="game.dayCycle"
      type="button"
      class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50"
      :aria-pressed="campaign.autoDay"
      :disabled="busy"
      title="Le bouton « Fin de journée » : repos, cadrans des menhirs, pénalités du Wyrd"
      @click="set('autoDay', !campaign.autoDay)"
  >Fin de journée : <strong>{{ campaign.autoDay ? 'oui' : 'non' }}</strong></button>
  <p v-if="error" class="text-red-300 text-sm" role="alert">{{ error }}</p>
</template>
