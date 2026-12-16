<script setup lang="ts">
// Retirer un lieu de la partie, ou le remettre en jeu, depuis le lieu lui-même (plateau, page du lieu).
// Un lieu retiré est toujours remplacé par un autre : la règle vit côté serveur (replacements).
import { resolveLocation } from '~/utils/games'

interface Row { id?: number; fromNumber: number; toNumber: number }
const props = defineProps<{
  campaignId: number
  number: number
  replacements: Row[]
  locationNames?: Record<string | number, { name: string } | string>
}>()
const emit = defineEmits<{ changed: [] }>()
const { ask } = useConfirm()

// Ce lieu est-il retiré ? Et quels lieux retirés remplace-t-il ?
const own = computed(() => props.replacements.find(r => r.fromNumber === props.number) ?? null)
const replaces = computed(() => props.replacements.filter(r => r.fromNumber !== props.number && resolveLocation(r.fromNumber, props.replacements) === props.number))
const open = ref(false)
const to = ref('')
const error = ref('')
const busy = ref(false)

function name(n: number) {
  const v = props.locationNames?.[n]
  return typeof v === 'string' ? v : v?.name ?? ''
}
const label = (n: number) => (name(n) ? `${n} (${name(n)})` : String(n))

watch(() => props.number, () => { open.value = false; to.value = ''; error.value = '' })

async function remove() {
  error.value = ''
  const toNumber = parseInt(to.value.trim())
  if (!Number.isInteger(toNumber) || toNumber < 1) { error.value = 'Indiquez le numéro du lieu qui le remplace'; return }
  busy.value = true
  try {
    await $fetch(`/api/campaigns/${props.campaignId}/replacements`, { method: 'POST', body: { fromNumber: props.number, toNumber } })
    open.value = false
    to.value = ''
    emit('changed')
  } catch (e: any) {
    error.value = e.data?.statusMessage || "Erreur lors de l'enregistrement"
  } finally { busy.value = false }
}

async function restore(r: Row) {
  if (!r.id) return
  if (!await ask({ title: `Remettre le lieu ${r.fromNumber} en jeu ?`, text: `Il redevient le lieu utilisé, à la place du lieu ${r.toNumber}.`, confirm: 'Remettre en jeu' })) return
  error.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaignId}/replacements/${r.id}`, { method: 'DELETE' })
    emit('changed')
  } catch (e: any) {
    error.value = e.data?.statusMessage || 'Erreur lors de la remise en jeu'
  }
}
</script>

<template>
  <div class="space-y-2">
    <p v-if="error" class="p-2 bg-red-900/50 border border-red-700 rounded text-white text-sm" role="alert">Refusé : {{ error }}</p>

    <!-- Ce lieu est retiré -->
    <div v-if="own" class="flex flex-wrap items-center gap-2">
      <p class="text-sm text-white"><span aria-hidden="true">✕ </span><strong>Lieu retiré</strong> : remplacé par le lieu <strong>{{ label(own.toNumber) }}</strong>.</p>
      <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-400 rounded-lg text-sm text-white" @click="restore(own)">↩ Remettre le lieu {{ number }} en jeu</button>
    </div>

    <template v-else>
      <!-- Ce lieu en remplace d'autres -->
      <div v-for="r in replaces" :key="r.fromNumber" class="flex flex-wrap items-center gap-2">
        <p class="text-sm text-stone-200">Remplace le lieu retiré <strong class="text-white">{{ label(r.fromNumber) }}</strong>.</p>
        <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 border border-stone-400 rounded-lg text-sm text-white" @click="restore(r)">↩ Remettre le lieu {{ r.fromNumber }} en jeu</button>
      </div>

      <button v-if="!open" type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-sm text-white" @click="open = true">✕ Retirer ce lieu de la partie…</button>
      <form v-else class="p-3 bg-black/20 border border-stone-600 rounded-lg space-y-2" @submit.prevent="remove">
        <p class="text-sm text-stone-200">Retirer le lieu <strong class="text-white">{{ label(number) }}</strong> : chaque fois qu'il sera demandé, on prendra son remplaçant. Sur le plateau, la carte laisse sa place.</p>
        <div class="flex flex-wrap items-end gap-2">
          <div>
            <label :for="`removal-to-${number}`" class="block text-xs text-stone-300 mb-1">Remplacé par le lieu n°</label>
            <input :id="`removal-to-${number}`" v-model="to" type="text" inputmode="numeric" pattern="[0-9]*" placeholder="N°" class="w-28 min-h-[44px] px-2 text-center bg-black/30 border border-stone-600 rounded-lg text-amber-300 focus:outline-none focus:border-amber-500" />
          </div>
          <button type="submit" class="min-h-[44px] px-4 bg-red-700 hover:bg-red-600 rounded-lg font-semibold text-white disabled:opacity-50" :disabled="busy">✕ Retirer ce lieu</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="open = false; error = ''">Annuler</button>
        </div>
      </form>
    </template>
  </div>
</template>
