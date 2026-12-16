<script setup lang="ts">
import type { Campaign, CampaignSecret } from '~/types/campaign'

const props = defineProps<{ campaign: Campaign; secretNames: Record<string, string> }>()
const emit = defineEmits<{ changed: [] }>()
const { ask } = useConfirm()
const campaignId = computed(() => props.campaign.id)
// Date d'obtention : écrite sous le nom, pour être lisible au toucher comme au survol
const obtained = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')

// ===== Secrets : du groupe, ou d'un personnage =====
const secretForm = ref({ number: '', owner: '' }) // owner '' = le groupe
const secretError = ref('')

// Secrets rangés par propriétaire : le groupe d'abord, puis chaque personnage
const secretGroups = computed(() => {
  const secrets = props.campaign?.secrets ?? []
  const groups = [{ key: 'group', label: 'Groupe', items: secrets.filter(s => s.characterId === null) }]
  for (const c of props.campaign?.characters ?? []) {
    groups.push({ key: String(c.id), label: c.characterType, items: secrets.filter(s => s.characterId === c.id) })
  }
  return groups.filter(g => g.items.length || g.key === 'group')
})

async function addSecret() {
  secretError.value = ''
  const number = parseInt(secretForm.value.number.trim())
  if (!Number.isInteger(number) || number < 1) {
    secretError.value = 'Indiquez le numéro du secret'
    return
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/secrets`, {
      method: 'POST',
      body: { number, characterId: secretForm.value.owner ? Number(secretForm.value.owner) : null }
    })
    secretForm.value.number = ''
    emit('changed')
  } catch (e: any) {
    secretError.value = e.data?.statusMessage || "Erreur lors de l'ajout du secret"
  }
}

async function moveSecret(secret: CampaignSecret, event: Event) {
  const owner = (event.target as HTMLSelectElement).value
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/secrets/${secret.id}`, {
      method: 'PUT',
      body: { characterId: owner ? Number(owner) : null }
    })
    emit('changed')
  } catch (e) {
    console.error('Erreur déplacement secret:', e)
  }
}

async function deleteSecret(secret: CampaignSecret) {
  if (!await ask({ title: `Retirer le secret ${secret.number} ?`, confirm: 'Retirer le secret' })) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/secrets/${secret.id}`, { method: 'DELETE' })
    emit('changed')
  } catch (e) {
    console.error('Erreur suppression secret:', e)
  }
}
</script>

<template>
  <div class="mb-8 bg-stone-800/40 rounded-xl border border-stone-700 p-4">
    <h2 class="text-xl font-bold text-amber-400 mb-3">Cartes Secret ({{ campaign.secrets.length }})</h2>

    <form class="flex flex-wrap items-center gap-2 mb-3" @submit.prevent="addSecret">
      <input
          v-model="secretForm.number"
          type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°"
          class="w-20 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
      />
      <span v-if="secretForm.number && secretNames[secretForm.number]" class="text-sm text-stone-400">
        {{ secretNames[secretForm.number] }}
      </span>
      <select
          v-model="secretForm.owner"
          class="min-h-[44px] px-2 bg-black/30 border border-stone-600 rounded text-white"
      >
        <option value="">Groupe</option>
        <option v-for="c in campaign.characters" :key="c.id" :value="String(c.id)">{{ c.characterType }}</option>
      </select>
      <button type="submit" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold">Ajouter</button>
    </form>
    <p v-if="secretError" class="mb-3 p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">{{ secretError }}</p>

    <div v-for="g in secretGroups" :key="g.key" class="mb-2">
      <h3 class="text-sm font-semibold text-stone-400 mb-1">{{ g.label }}</h3>
      <p v-if="!g.items.length" class="text-sm text-stone-400">Aucun secret</p>
      <ul v-else class="divide-y divide-stone-700/60">
        <li v-for="s in g.items" :key="s.id" class="flex flex-wrap items-center gap-2 py-1">
          <span class="font-bold text-amber-400 w-12">{{ s.number }}</span>
          <span class="flex-1 min-w-[6rem] text-stone-300" :title="s.createdAt ? `Obtenue le ${obtained(s.createdAt)}` : undefined">
            {{ secretNames[s.number] ?? '' }}
            <span v-if="s.createdAt" class="block text-xs text-stone-300">Obtenue le {{ obtained(s.createdAt) }}</span>
          </span>
          <select
              :value="s.characterId === null ? '' : String(s.characterId)"
              class="min-h-[44px] px-2 bg-black/30 border border-stone-600 rounded text-white text-sm"
              title="Propriétaire"
              @change="moveSecret(s, $event)"
          >
            <option value="">Groupe</option>
            <option v-for="c in campaign.characters" :key="c.id" :value="String(c.id)">{{ c.characterType }}</option>
          </select>
          <button
              type="button"
              class="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
              title="Retirer ce secret"
              @click="deleteSecret(s)"
          >✕</button>
        </li>
      </ul>
    </div>
  </div>
</template>
