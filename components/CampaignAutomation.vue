<script setup lang="ts">
// Interrupteurs des automatismes d'une campagne (utils/automation.ts) : chaque règle que l'appli
// applique seule peut être coupée par un groupe qui préfère la gérer lui-même.
// Le réglage est sur le serveur, donc le même sur tous les appareils. L'état est écrit en toutes lettres.
import { getGame } from '~/utils/games'
import { AUTOMATIONS, automationOn, type AutomationKey, type AutomationState } from '~/utils/automation'

const props = defineProps<{ campaign: AutomationState & { id: number }; flat?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const list = computed(() => AUTOMATIONS.filter(a => a.needs(getGame(props.campaign.game))))
const busy = ref(false)
const error = ref('')

async function send(body: Record<string, boolean>) {
  busy.value = true
  error.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/automation`, { method: 'PUT', body })
    emit('changed')
  } catch (e: any) {
    error.value = e?.data?.statusMessage ?? 'Réglage non enregistré'
  } finally {
    busy.value = false
  }
}
const toggle = (key: AutomationKey) => send({ [key]: !automationOn(props.campaign, key) })
// « Tout activer » ne rallume pas une règle coupée par défaut (détail à confirmer) : elle s'active à part
const { ask } = useConfirm()
async function cutAll() {
  if (await ask({ title: 'Couper tous les automatismes ?', text: "L'appli n'appliquera plus aucune règle toute seule, sur tous les appareils de la campagne. Rien n'est effacé.", confirm: 'Tout couper' })) setAll(false)
}
const setAll = (value: boolean) => send(Object.fromEntries(list.value.filter(a => !(value && a.off)).map(a => [a.key, value])))
</script>

<template>
  <details v-if="list.length" class="automation w-full" :open="flat || undefined">
    <summary class="min-h-[44px] px-3 flex items-center bg-stone-700 hover:bg-stone-600 rounded-lg text-sm cursor-pointer" :class="{ hidden: flat }">
      Automatismes : {{ list.filter(a => automationOn(campaign, a.key)).length }} sur {{ list.length }} en service
    </summary>
    <div class="flex flex-col gap-2" :class="{ 'mt-2': !flat }">
      <div class="flex gap-2">
        <button type="button" class="flex-1 min-h-[44px] px-2 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50" :disabled="busy" @click="setAll(true)">Tout activer</button>
        <button type="button" class="flex-1 min-h-[44px] px-2 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm disabled:opacity-50" :disabled="busy" @click="cutAll">Tout couper</button>
      </div>
      <button
          v-for="a in list" :key="a.key" type="button"
          class="min-h-[44px] px-3 py-1 text-left bg-stone-800 hover:bg-stone-700 border border-stone-600 rounded-lg text-sm disabled:opacity-50"
          :aria-pressed="automationOn(campaign, a.key)"
          :disabled="busy"
          @click="toggle(a.key)"
      >
        <span class="flex items-center justify-between gap-2">
          <span class="font-semibold">{{ a.label }}</span>
          <strong class="shrink-0 px-2 rounded border" :class="automationOn(campaign, a.key) ? 'border-white bg-stone-600' : 'border-stone-500 text-stone-300'">{{ automationOn(campaign, a.key) ? 'OUI' : 'non' }}</strong>
        </span>
        <span class="block text-xs text-stone-400">{{ a.hint }}</span>
      </button>
      <p v-if="error" class="text-red-300 text-sm" role="alert">{{ error }}</p>
    </div>
  </details>
</template>
