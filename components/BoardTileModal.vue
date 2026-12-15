<script setup lang="ts">
// Petite fenêtre ouverte en touchant une carte du plateau : l'explorer, la cacher (la remettre
// face cachée) ou annuler ; la dévoiler si elle est face cachée. Le reste est dans le volet « Gestion ».
// image : illustration du lieu, montrée en grand pour toute la table (jamais pour une carte face cachée)
// wyrd : 'fog' = le lieu est sous la brume (on propose seulement de le ressortir),
//        'shown' = ressorti à la main (on peut le recouvrir), 'out' = visible mais hors de portée
const props = defineProps<{ campaignId: number; number: number; name: string; revealed: boolean; image?: string | null; canHide?: boolean; menhirLabel?: string | null; actionUsed?: boolean | null; canMark?: boolean; wyrd?: 'fog' | 'shown' | 'out' | null }>()
const emit = defineEmits<{ reveal: []; hide: []; close: []; uncover: []; cover: []; menhir: []; toggleAction: []; marker: [kind: 'guardian' | 'precursor'] }>()

useEscape(() => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div
        class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-tile-title"
        @click.self="emit('close')"
    >
      <div class="w-full p-4 bg-stone-800 border border-stone-600 rounded-xl shadow-xl max-h-full overflow-y-auto" :class="props.revealed && props.image ? 'max-w-md' : 'max-w-xs'">
        <p class="text-sm uppercase tracking-wide text-stone-400">Lieu {{ props.number }}</p>
        <h2 id="board-tile-title" class="text-lg font-bold text-amber-400 mb-3">{{ props.revealed ? props.name : 'Carte face cachée' }}</h2>
        <p v-if="props.wyrd" class="mb-3 p-2 rounded-lg border-2 border-stone-300 bg-stone-700 text-sm text-white">
          <strong class="block uppercase tracking-wide">Sous le Wyrd</strong>
          Ce lieu est hors de portée d'un menhir actif. En règle générale on ne peut ni le révéler ni y voyager ;
          un personnage qui s'y trouve à l'aube subit la pénalité du Wyrd.
        </p>
        <div v-if="props.wyrd === 'fog'" class="flex flex-wrap gap-2">
          <button type="button" class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-white" @click="emit('uncover')">Rendre visible</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="emit('close')">Annuler</button>
        </div>
        <template v-else>
        <img
            v-if="props.revealed && props.image"
            :src="`/content/${props.image}.jpg`"
            :alt="`Illustration : ${props.name}`"
            class="mb-3 mx-auto rounded-lg object-contain max-w-full max-h-[62dvh]"
        />
        <div class="flex flex-wrap gap-2">
          <NuxtLink
              v-if="props.revealed"
              :to="`/campaigns/${props.campaignId}/explore/${props.number}`"
              class="w-full min-h-[44px] px-4 flex items-center justify-center bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-white"
          >Ouvrir le lieu</NuxtLink>
          <button
              v-else
              type="button"
              class="flex-1 min-h-[44px] px-4 bg-amber-600 hover:bg-amber-500 rounded-lg font-semibold text-white"
              @click="emit('reveal')"
          >Dévoiler</button>
          <button v-if="props.revealed && props.actionUsed !== null && props.actionUsed !== undefined" type="button" class="w-full min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" :aria-pressed="props.actionUsed" title="Action « une fois par jour » : libérée à l'aube" @click="emit('toggleAction')">Action du lieu utilisée aujourd'hui : <strong>{{ props.actionUsed ? 'OUI' : 'non' }}</strong></button>
          <button v-if="props.revealed && props.menhirLabel" type="button" class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white whitespace-nowrap" @click="emit('menhir')">{{ props.menhirLabel }}</button>
          <template v-if="props.revealed && props.canMark">
            <button type="button" class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white whitespace-nowrap" @click="emit('marker', 'guardian')">Poser un gardien ici</button>
            <button type="button" class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white whitespace-nowrap" @click="emit('marker', 'precursor')">Poser un précurseur ici</button>
          </template>
          <button v-if="props.revealed && props.canHide" type="button" class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white whitespace-nowrap" @click="emit('hide')">Remettre face cachée</button>
          <button v-if="props.wyrd === 'shown'" type="button" class="flex-1 min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white whitespace-nowrap" @click="emit('cover')">Recouvrir par le Wyrd</button>
          <button type="button" class="min-h-[44px] px-4 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" :class="props.revealed ? 'w-full' : ''" @click="emit('close')">Fermer</button>
        </div>
        </template>
      </div>
    </div>
  </Teleport>
</template>
