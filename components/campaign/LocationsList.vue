<script setup lang="ts">
// Liste des lieux de la campagne : recherche, tableau et suppression d'un lieu
import type { Campaign, Location, Replacement } from '~/types/campaign'
import { resolveLocation, type GameDef } from '~/utils/games'

const props = defineProps<{
  campaign: Campaign
  game: GameDef
  locationNames: Record<string, string>
  locationImages: Record<string, string>
}>()
const emit = defineEmits<{ view: [location: Location]; edit: [location: Location]; changed: [] }>()

const campaignId = computed(() => props.campaign.id)
const deleteConfirm = ref<Location | null>(null)
const searchQuery = ref('')
const labels = computed(() => props.game.labels)
const replacements = computed<Replacement[]>(() => props.campaign?.replacements ?? [])
const removedNumbers = computed(() => new Set(replacements.value.map(r => r.fromNumber)))

function effectiveLocation(number: number) {
  return resolveLocation(number, replacements.value)
}

// Nom d'un lieu : celui saisi dans la campagne, sinon celui du référentiel
function locationName(number: number) {
  return props.campaign?.locations.find(l => l.number === number)?.name || props.locationNames[number]
}

// Locations filtrees par recherche
const filteredLocations = computed(() => {
  if (!props.campaign?.locations) return []
  if (!searchQuery.value.trim()) {
    return props.campaign.locations
  }
  const query = searchQuery.value.trim().toLowerCase()
  // Chercher un lieu retiré fait aussi apparaître son remplaçant
  const asked = parseInt(query)
  const target = Number.isInteger(asked) ? effectiveLocation(asked) : null
  return props.campaign.locations.filter(loc =>
    loc.number.toString().includes(query) ||
    loc.name.toLowerCase().includes(query) ||
    loc.number === target
  )
})

// Bandeau quand la recherche porte exactement sur un lieu retiré
const searchReplacement = computed(() => {
  const asked = parseInt(searchQuery.value.trim())
  if (!Number.isInteger(asked) || String(asked) !== searchQuery.value.trim()) return null
  const target = effectiveLocation(asked)
  return target !== asked ? { from: asked, to: target } : null
})

// Confirmer suppression
function confirmDelete(location: Location, event: Event) {
  event.stopPropagation()
  deleteConfirm.value = location
}

// Supprimer un lieu
async function deleteLocation() {
  if (!deleteConfirm.value) return

  try {
    await $fetch(`/api/campaigns/${campaignId.value}/locations/${deleteConfirm.value.id}`, {
      method: 'DELETE'
    })
    deleteConfirm.value = null
    emit('changed')
  } catch (e: any) {
    console.error('Erreur suppression:', e)
  }
}
</script>

<template>
  <!-- Locations Section -->
  <h2 class="text-xl font-bold text-amber-400 mb-4 flex items-center gap-2">
    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
    Lieux
  </h2>

  <!-- Search bar -->
  <div class="mb-6">
    <div class="relative max-w-md">
      <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
      <input
          v-model="searchQuery"
          type="text"
          placeholder="Rechercher par numéro ou nom…"
          class="w-full pl-12 pr-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:border-amber-500 focus:outline-none"
      />
    </div>
  </div>

  <!-- Recherche d'un lieu retiré -->
  <div v-if="searchReplacement" class="mb-4 max-w-md p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-200 text-sm">
    Le lieu {{ searchReplacement.from }} est retiré : prenez le lieu
    <span class="font-bold text-amber-400">{{ searchReplacement.to }}</span>
    <template v-if="locationName(searchReplacement.to)"> ({{ locationName(searchReplacement.to) }})</template>.
  </div>

  <!-- Empty state -->
  <div v-if="campaign.locations.length === 0" class="text-center py-16">
    <svg class="w-16 h-16 mx-auto text-stone-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
    <p class="text-stone-400 text-lg">Aucun lieu enregistre</p>
    <p class="text-stone-400 mt-2">Commencez par ajouter votre premier lieu</p>
  </div>

  <!-- No results -->
  <div v-else-if="filteredLocations.length === 0" class="text-center py-16">
    <p class="text-stone-400 text-lg">Aucun lieu trouvé pour "{{ searchQuery }}"</p>
  </div>

  <!-- Locations Table -->
  <div v-else class="overflow-x-auto bg-stone-800/40 border border-stone-700 rounded-xl">
    <table class="w-full text-sm">
      <thead class="bg-stone-800/80 text-stone-400">
        <tr>
          <th class="text-left py-2 px-3 font-medium w-16">#</th>
          <th class="text-left py-2 px-3 font-medium">Nom du lieu</th>
          <th class="text-center py-2 px-3 font-medium w-24">{{ labels.dream }}</th>
          <th class="text-center py-2 px-3 font-medium w-24">{{ labels.menhir }}</th>
          <th class="text-right py-2 px-3 font-medium w-24"></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="location in filteredLocations"
          :key="location.id"
          class="border-t border-stone-700/50 hover:bg-stone-700/30 cursor-pointer group"
          @click="emit('view', location)"
        >
          <td class="py-2 px-3 font-bold" :class="removedNumbers.has(location.number) ? 'text-stone-400 line-through' : 'text-amber-400'">{{ location.number }}</td>
          <td class="py-2 px-3">
            <img
                v-if="locationImages[location.number]"
                :src="`/content/${locationImages[location.number]}.thumb.jpg`"
                alt=""
                loading="lazy"
                class="inline-block w-9 h-12 object-cover rounded mr-2 align-middle"
            />
            <span :class="removedNumbers.has(location.number) ? 'text-stone-400 line-through' : 'text-white'">{{ location.name }}</span>
            <span v-if="removedNumbers.has(location.number)" class="ml-2 px-2 py-0.5 bg-red-900/50 text-red-300 rounded text-xs">
              retiré → {{ effectiveLocation(location.number) }}
            </span>
          </td>
          <td class="py-2 px-3 text-center">
            <span v-if="location.dream" class="text-blue-400" :title="`Texte de ${labels.dream} renseigné`">✓</span>
            <span v-else class="text-stone-400">—</span>
          </td>
          <td class="py-2 px-3 text-center">
            <span v-if="location.hasMenhir" class="text-emerald-400" :title="labels.menhir">✓</span>
            <span v-else class="text-stone-400">—</span>
          </td>
          <td class="py-2 px-3 text-right">
            <div class="inline-flex gap-1">
              <button
                class="p-1.5 text-stone-400 hover:text-amber-400 hover:bg-stone-600 rounded transition-colors min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                title="Modifier"
                @click.stop="emit('edit', location)"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
              </button>
              <button
                class="p-1.5 text-stone-400 hover:text-red-400 hover:bg-stone-600 rounded transition-colors min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                title="Supprimer"
                @click.stop="confirmDelete(location, $event)"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Stats -->
  <div v-if="campaign.locations.length" class="mt-6 text-sm text-stone-400">
    {{ campaign.locations.length }} lieu(x) enregistré(s)
  </div>

  <!-- Delete Confirmation Modal -->
  <Teleport to="body">
    <div
        v-if="deleteConfirm"
        class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
        @click.self="deleteConfirm = null"
    >
      <div class="bg-stone-800 rounded-2xl w-full max-w-md p-6">
        <h2 class="text-xl font-bold text-red-400 mb-4">Supprimer ce lieu ?</h2>
        <p class="text-stone-300 mb-6">
          Êtes-vous sûr de vouloir supprimer
          <span class="font-semibold text-amber-400">#{{ deleteConfirm.number }} - {{ deleteConfirm.name }}</span> ?
          Cette action est irréversible.
        </p>
        <div class="flex gap-3">
          <button
              @click="deleteConfirm = null"
              class="flex-1 px-6 py-3 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold transition-colors"
          >
            Annuler
          </button>
          <button
              @click="deleteLocation"
              class="flex-1 px-6 py-3 bg-red-600 hover:bg-red-500 rounded-lg font-semibold transition-colors"
          >
            Supprimer
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
