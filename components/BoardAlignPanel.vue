<script setup lang="ts">
// Panneau flottant pour régler l'alignement des illustrations de cartes EN DIRECT, sans cacher le plateau.
// Non modal : le plateau reste visible et on peut toucher une carte pour la choisir (elle n'ouvre rien d'autre).
// Zoom : réglage d'appareil, appliqué tout de suite. Coupe et réglages par carte : aperçu à l'écran, puis
// « Enregistrer pour le jeu » (donnée partagée par toutes les campagnes de ce jeu).
export interface AlignSide { key: string; label: string; percent: number; measured: boolean }

const props = defineProps<{
  gameName: string
  zoom: number
  zoomMin: number
  zoomMax: number
  bleedPercent: number
  tileNumber: number | null
  tileName: string
  sides: AlignSide[]
  dirty: boolean
  saving: boolean
  error: string
  position: 'bottom' | 'top'
  zeroMode: boolean
  hasMeasuredBackup: boolean
  zeroBusy: boolean
}>()
const emit = defineEmits<{
  zoom: [value: number]
  bleed: [percent: number]
  side: [key: string, delta: number]
  save: []
  cancel: []
  close: []
  move: []
  zeroMode: [on: boolean]
  zeroSave: []
  zeroRestore: []
}>()

useEscape(() => emit('close'))
const fmt = (n: number) => n.toFixed(1).replace('.', ',')
</script>

<template>
  <Teleport to="body">
    <section
        class="fixed left-1/2 -translate-x-1/2 z-40 w-[min(46rem,calc(100vw-1rem))] p-2 bg-stone-900/95 border border-stone-500 rounded-xl shadow-2xl text-white text-sm"
        :class="position === 'bottom' ? 'bottom-[4.25rem]' : 'top-3'"
        role="dialog"
        aria-modal="false"
        aria-label="Régler l'alignement des cartes"
    >
      <div class="flex items-center gap-2">
        <h2 class="font-bold text-amber-400 flex-1 min-w-0 truncate">Alignement des cartes</h2>
        <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg" @click="emit('move')">
          {{ position === 'bottom' ? 'Placer en haut' : 'Placer en bas' }}
        </button>
        <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg font-semibold" @click="emit('close')">Fermer</button>
      </div>

      <div class="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
        <!-- Zoom : cet appareil, tout de suite -->
        <div class="flex items-center gap-1" role="group" aria-label="Zoom des cartes">
          <span class="flex-1 min-w-0">Zoom (cet appareil)</span>
          <button type="button" class="min-h-[44px] w-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg disabled:opacity-40" :disabled="zoom <= zoomMin" aria-label="Zoom des cartes : moins" @click="emit('zoom', zoom - 1)">−</button>
          <output class="w-12 text-center font-semibold" aria-live="polite">{{ zoom }} %</output>
          <button type="button" class="min-h-[44px] w-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg disabled:opacity-40" :disabled="zoom >= zoomMax" aria-label="Zoom des cartes : plus" @click="emit('zoom', zoom + 1)">+</button>
        </div>

        <!-- Coupe : aperçu, puis enregistrement pour le jeu -->
        <div class="flex items-center gap-1" role="group" aria-label="Coupe des illustrations">
          <span class="flex-1 min-w-0">Coupe (jeu)</span>
          <button type="button" class="min-h-[44px] w-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg disabled:opacity-40" :disabled="bleedPercent <= 0" aria-label="Coupe des illustrations : moins" @click="emit('bleed', bleedPercent - 0.1)">−</button>
          <output class="w-14 text-center font-semibold" aria-live="polite">{{ fmt(bleedPercent) }} %</output>
          <button type="button" class="min-h-[44px] w-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg disabled:opacity-40" :disabled="bleedPercent >= 6" aria-label="Coupe des illustrations : plus" @click="emit('bleed', bleedPercent + 0.1)">+</button>
        </div>
        <input
            type="range" min="100" :max="zoomMax" step="1" :value="zoom" class="w-full min-h-[32px]"
            aria-label="Zoom des cartes" @input="emit('zoom', Number(($event.target as HTMLInputElement).value))"
        />
        <input
            type="range" min="0" max="6" step="0.1" :value="bleedPercent" class="w-full min-h-[32px]"
            aria-label="Coupe des illustrations" @input="emit('bleed', Number(($event.target as HTMLInputElement).value))"
        />
      </div>

      <!-- Une carte choisie : ses côtés un par un (touchez une carte du plateau) -->
      <div class="mt-1 pt-1 border-t border-stone-700">
        <p v-if="tileNumber === null" class="text-stone-300">Touchez une carte du plateau pour régler la coupe de chacun de ses côtés.</p>
        <template v-else>
          <p class="font-semibold">Carte {{ tileNumber }} · {{ tileName }}</p>
          <div v-if="sides.length" class="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            <div v-for="s in sides" :key="s.key" class="flex items-center gap-1" role="group" :aria-label="`Côté ${s.label}`">
              <span class="w-16">{{ s.label }}</span>
              <button type="button" class="min-h-[44px] w-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg" :aria-label="`Côté ${s.label} : moins`" @click="emit('side', s.key, -0.1)">−</button>
              <output class="w-14 text-center font-semibold" :title="s.measured ? 'Bande mesurée entre ces deux cartes' : 'Marge du jeu : aucune mesure pour ce côté'">{{ fmt(s.percent) }} %</output>
              <button type="button" class="min-h-[44px] w-11 bg-stone-700 hover:bg-stone-600 rounded-lg text-lg" :aria-label="`Côté ${s.label} : plus`" @click="emit('side', s.key, 0.1)">+</button>
              <span v-if="s.measured" class="text-xs text-stone-300">mesurée</span>
            </div>
          </div>
          <p v-else class="text-stone-300">Cette carte n'a aucune voisine face visible : rien à régler par côté.</p>
        </template>
      </div>

      <!-- Repartir de zéro : ignorer les mesures (cet appareil), puis, si on veut, le retirer pour le jeu avec sauvegarde -->
      <div class="mt-1 pt-1 border-t border-stone-700">
        <button
            type="button" role="switch" :aria-checked="zeroMode"
            class="min-h-[44px] w-full flex items-center gap-2 px-3 rounded-lg bg-stone-700 hover:bg-stone-600 text-left"
            :class="zeroMode ? 'border-2 border-white font-semibold' : 'border-2 border-transparent'"
            @click="emit('zeroMode', !zeroMode)"
        >
          <span class="flex-1 min-w-0">Repartir de zéro : ignorer les recouvrements mesurés</span>
          <span class="font-semibold">{{ zeroMode ? 'Activé' : 'Désactivé' }}</span>
        </button>
        <p v-if="zeroMode" class="mt-1 font-semibold text-amber-300">Mode de test : mesures ignorées (cet appareil seulement, rien n'est effacé).</p>
        <div class="mt-1 flex flex-wrap items-center gap-2">
          <button v-if="!hasMeasuredBackup" type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg disabled:opacity-40" :disabled="zeroBusy" @click="emit('zeroSave')">
            Enregistrer ce départ de zéro pour le jeu
          </button>
          <button v-else type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg disabled:opacity-40" :disabled="zeroBusy" @click="emit('zeroRestore')">
            Restaurer les mesures d'origine
          </button>
          <span v-if="hasMeasuredBackup" class="text-xs text-stone-300">Les mesures d'origine sont conservées en sauvegarde.</span>
        </div>
      </div>

      <p v-if="error" class="mt-1 text-red-300" role="alert">{{ error }}</p>
      <div class="mt-1 flex flex-wrap items-center gap-2">
        <button type="button" class="min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold disabled:opacity-40" :disabled="!dirty || saving" @click="emit('save')">
          {{ saving ? 'Enregistrement…' : `Enregistrer pour le jeu` }}
        </button>
        <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg disabled:opacity-40" :disabled="!dirty || saving" @click="emit('cancel')">Annuler les changements</button>
        <span class="text-xs text-stone-300">{{ dirty ? `Aperçu seulement, pas encore enregistré pour ${gameName}.` : 'Rien à enregistrer.' }}</span>
      </div>
    </section>
  </Teleport>
</template>
