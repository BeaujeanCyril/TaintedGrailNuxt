<script setup lang="ts">
// Précurseur, gardien et menhirs : où ils se trouvent sur le plateau
import type { Campaign, Marker, Menhir, Replacement } from '~/types/campaign'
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

// Précurseurs et gardiens : autant qu'il y en a sur le plateau
const KINDS = { precursor: 'Précurseur', guardian: 'Gardien' } as const
const markers = computed(() => props.campaign.markers ?? [])

async function addMarker(kind: Marker['kind']) {
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/markers`, { method: 'POST', body: { kind } })
    emit('changed')
  } catch (e) {
    console.error('Erreur ajout pion:', e)
  }
}

async function updateMarker(marker: Marker, field: 'name' | 'locationNumber', event: Event) {
  const input = event.target as HTMLInputElement
  let value: string | number | null | undefined = input.value
  if (field === 'locationNumber') {
    value = readLocationInput(input, KINDS[marker.kind])
    if (value === undefined) { input.value = String(marker.locationNumber ?? ''); return }
  }
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/markers/${marker.id}`, { method: 'PUT', body: { [field]: value } })
    emit('changed')
  } catch (e) {
    console.error('Erreur mise a jour pion:', e)
  }
}

async function deleteMarker(marker: Marker) {
  const what = marker.kind === 'guardian' ? `le gardien${marker.name ? ' ' + marker.name : ''}` : 'ce précurseur'
  if (!await ask({ title: `Retirer ${what} ?`, text: 'Il quitte le plateau.', confirm: 'Retirer' })) return
  try {
    await $fetch(`/api/campaigns/${campaignId.value}/markers/${marker.id}`, { method: 'DELETE' })
    emit('changed')
  } catch (e) {
    console.error('Erreur retrait pion:', e)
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
        <p v-if="!markers.length && !campaign.menhirs.length" class="text-sm text-stone-300">Rien n'est posé sur le plateau.</p>
        <div v-for="k in markers" :key="`k${k.id}`" class="flex flex-wrap items-center gap-2 bg-stone-900/50 border border-stone-700 rounded-lg px-3 py-2">
          <span class="font-semibold text-stone-200 w-24">{{ KINDS[k.kind] }} :</span>
          <input
              v-if="k.kind === 'guardian'"
              :value="k.name ?? ''"
              type="text" placeholder="Nom du gardien" maxlength="80"
              class="flex-1 min-w-[8rem] min-h-[44px] px-3 bg-black/30 border border-stone-600 rounded text-white focus:outline-none focus:border-amber-500"
              :aria-label="`Nom du gardien`"
              @change="updateMarker(k, 'name', $event)"
          />
          <span class="text-sm text-stone-300">Lieu</span>
          <input
              :value="k.locationNumber ?? ''"
              type="text" inputmode="numeric" pattern="[0-9]*" placeholder="—"
              class="w-16 min-h-[44px] text-center bg-black/30 border border-stone-600 rounded text-amber-300 focus:outline-none focus:border-amber-500"
              :aria-label="`Lieu : ${KINDS[k.kind]}`"
              @change="updateMarker(k, 'locationNumber', $event)"
          />
          <span v-if="k.locationNumber && locationName(k.locationNumber)" class="text-sm text-stone-300">{{ locationName(k.locationNumber) }}</span>
          <button
              type="button"
              class="ml-auto w-11 h-11 flex items-center justify-center text-stone-300 hover:text-red-400 hover:bg-stone-700 rounded-lg"
              :title="`Retirer : ${KINDS[k.kind]}`"
              @click="deleteMarker(k)"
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
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm font-semibold" @click="addMarker('precursor')">+ Ajouter un précurseur</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm font-semibold" @click="addMarker('guardian')">+ Ajouter un gardien</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-500 rounded-lg text-sm font-semibold" title="Correction à la main, sans rien payer" @click="addMenhir">+ Poser un menhir sans payer</button>
        </div>
        <p class="text-sm text-stone-300">Pour activer un menhir en payant son coût : dans Exploration, touchez le symbole du menhir sur son lieu. Ici, on corrige seulement à la main.</p>
  </div>
</template>
