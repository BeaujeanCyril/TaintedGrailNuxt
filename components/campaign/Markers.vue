<script setup lang="ts">
// Précurseur, gardien et menhirs : où ils se trouvent sur le plateau
import type { Campaign, Menhir, Replacement } from '~/types/campaign'
import { resolveLocation } from '~/utils/games'
import { formatMenhirDial, parseMenhirDial } from '~/utils/rules/menhirs'

const props = defineProps<{ campaign: Campaign; locationNames: Record<string, string> }>()
// notice : message à afficher quand un lieu saisi est retiré (vide pour l'effacer)
const emit = defineEmits<{ changed: []; notice: [message: string] }>()
const { ask } = useConfirm()
const campaignId = computed(() => props.campaign.id)
const replacements = computed<Replacement[]>(() => props.campaign?.replacements ?? [])

function effectiveLocation(number: number) {
  return resolveLocation(number, replacements.value)
}

// Nom d'un lieu : celui saisi dans la campagne, sinon celui du référentiel
function locationName(number: number) {
  return props.campaign?.locations.find(l => l.number === number)?.name || props.locationNames[number]
}

// Précurseur et gardien : lieu où ils se trouvent, s'ils sont en jeu
// Lit un numéro de lieu saisi (champ texte, sans flèches) et applique les lieux retirés.
// Renvoie undefined si la saisie n'est pas un numéro valide.
function readLocationInput(input: HTMLInputElement, label: string): number | null | undefined {
  const raw = input.value.trim()
  if (!raw) return null
  const asked = parseInt(raw)
  if (!Number.isInteger(asked) || asked < 1 || String(asked) !== raw) return undefined
  const value = effectiveLocation(asked)
  emit('notice', value !== asked ? `${label} : le lieu ${asked} est retiré, il va au lieu ${value}.` : '')
  input.value = String(value)
  return value
}

async function updateMarkerLocation(key: 'precursorLocation' | 'guardianLocation', label: string, event: Event) {
  const value = readLocationInput(event.target as HTMLInputElement, label)
  if (value === undefined) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/markers`, { method: 'PUT', body: { [key]: value } })
    emit('changed')
  } catch (e) {
    console.error('Erreur mise a jour ' + label + ':', e)
  }
}

async function updateGuardianName(event: Event) {
  const name = (event.target as HTMLInputElement).value
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/markers`, { method: 'PUT', body: { guardianName: name } })
    emit('changed')
  } catch (e) {
    console.error('Erreur mise a jour gardien:', e)
  }
}

// Précurseur et gardien n'ont leur ligne que s'ils sont en jeu, ou si l'on vient de demander à en poser un
const adding = ref({ precursor: false, guardian: false })
const showPrecursor = computed(() => props.campaign.precursorLocation != null || adding.value.precursor)
const showGuardian = computed(() => props.campaign.guardianLocation != null || !!props.campaign.guardianName || adding.value.guardian)

async function removeMarker(which: 'precursor' | 'guardian') {
  const label = which === 'precursor' ? 'le précurseur' : 'le gardien'
  if (!await ask({ title: `Retirer ${label} ?`, text: `Il quitte le plateau. Vous pourrez en poser un de nouveau.`, confirm: 'Retirer' })) return
  try {
    const body = which === 'precursor' ? { precursorLocation: null } : { guardianLocation: null, guardianName: null }
    await $fetch(`/api/campaigns/${campaignId.value}/markers`, { method: 'PUT', body })
    adding.value[which] = false
    emit('changed')
  } catch (e) {
    console.error('Erreur retrait ' + which + ':', e)
  }
}

// Menhirs posés sur le plateau
async function addMenhir() {
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/menhirs`, { method: 'POST', body: {} })
    emit('changed')
  } catch (e) {
    console.error('Erreur ajout menhir:', e)
  }
}

async function updateMenhir(menhir: Menhir, field: 'intensity' | 'locationNumber', event: Event) {
  const input = event.target as HTMLInputElement
  let value: number | null | undefined
  if (field === 'locationNumber') {
    value = readLocationInput(input, 'Menhir')
  } else {
    value = parseMenhirDial(input.value)
  }
  if (value === undefined) {
    input.value = field === 'intensity' ? formatMenhirDial(menhir.intensity) : String(menhir.locationNumber ?? '')
    return
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/menhirs/${menhir.id}`, { method: 'PUT', body: { [field]: value } })
    emit('changed')
  } catch (e) {
    console.error('Erreur mise a jour menhir:', e)
  }
}

async function deleteMenhir(menhir: Menhir) {
  if (!await ask({ title: 'Retirer ce menhir ?', text: 'Le menhir et son cadran sont retirés de la campagne.', confirm: 'Retirer le menhir' })) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/menhirs/${menhir.id}`, { method: 'DELETE' })
    emit('changed')
  } catch (e) {
    console.error('Erreur suppression menhir:', e)
  }
}
</script>

<template>
  <div class="mb-8 bg-stone-800/40 rounded-xl border border-stone-700 p-4 space-y-2">
        <p v-if="!showPrecursor && !showGuardian && !campaign.menhirs.length" class="text-sm text-stone-300">Rien n'est posé sur le plateau.</p>
        <div v-if="showPrecursor" class="flex flex-wrap items-center gap-2 bg-stone-900/50 border border-stone-700 rounded-lg px-3 py-2">
          <span class="font-semibold text-stone-200 w-24">Précurseur :</span>
          <span class="text-sm text-stone-400">Lieu</span>
          <input
              :value="campaign.precursorLocation ?? ''"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="—"
              class="w-16 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
              @change="updateMarkerLocation('precursorLocation', 'Précurseur', $event)"
          />
          <span v-if="campaign.precursorLocation && locationName(campaign.precursorLocation)" class="text-sm text-stone-400">
            {{ locationName(campaign.precursorLocation) }}
          </span>
          <button
              type="button"
              class="ml-auto w-11 h-11 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
              title="Retirer le précurseur"
              @click="removeMarker('precursor')"
          >✕</button>
        </div>

        <div v-if="showGuardian" class="flex flex-wrap items-center gap-2 bg-stone-900/50 border border-stone-700 rounded-lg px-3 py-2">
          <span class="font-semibold text-stone-200 w-24">Gardien :</span>
          <input
              :value="campaign.guardianName ?? ''"
              type="text" placeholder="Nom du gardien"
              class="flex-1 min-w-[8rem] min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded text-white focus:outline-none focus:border-amber-500"
              @change="updateGuardianName($event)"
          />
          <span class="text-sm text-stone-400">Lieu</span>
          <input
              :value="campaign.guardianLocation ?? ''"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="—"
              class="w-16 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
              @change="updateMarkerLocation('guardianLocation', 'Gardien', $event)"
          />
          <span v-if="campaign.guardianLocation && locationName(campaign.guardianLocation)" class="text-sm text-stone-400">
            {{ locationName(campaign.guardianLocation) }}
          </span>
          <button
              type="button"
              class="ml-auto w-11 h-11 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
              title="Retirer le gardien"
              @click="removeMarker('guardian')"
          >✕</button>
        </div>

        <div
            v-for="m in campaign.menhirs"
            :key="m.id"
            class="flex flex-wrap items-center gap-2 bg-stone-900/50 border border-stone-700 rounded-lg px-3 py-2"
        >
          <span class="font-semibold text-emerald-300 w-24">Menhir :</span>
          <input
              :value="formatMenhirDial(m.intensity)"
              type="text"
              class="w-14 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
              title="Cadran : de x à 0 tant qu'il est actif, « - » quand il est inactif"
              @change="updateMenhir(m, 'intensity', $event)"
          />
          <span class="text-stone-400">;</span>
          <span class="text-sm text-stone-400">Lieu</span>
          <input
              :value="m.locationNumber ?? ''"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="—"
              class="w-16 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
              @change="updateMenhir(m, 'locationNumber', $event)"
          />
          <span v-if="m.locationNumber && locationName(m.locationNumber)" class="text-sm text-stone-400">
            {{ locationName(m.locationNumber) }}
          </span>
          <button
              type="button"
              class="ml-auto w-11 h-11 flex items-center justify-center text-stone-400 hover:text-red-400 hover:bg-stone-700 rounded-lg"
              title="Retirer ce menhir"
              @click="deleteMenhir(m)"
          >✕</button>
        </div>

        <div class="flex flex-wrap gap-2 pt-1">
          <button v-if="!showPrecursor" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm font-semibold" @click="adding.precursor = true">+ Ajouter le précurseur</button>
          <button v-if="!showGuardian" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm font-semibold" @click="adding.guardian = true">+ Ajouter un gardien</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm font-semibold" @click="addMenhir">+ Ajouter un menhir</button>
        </div>
  </div>
</template>
