<script setup lang="ts">
// Ce qui se trouve sur une carte du plateau : personnages, gardien, précurseur.
// Un personnage est une pastille à la couleur de son support, marquée de l'initiale de son nom
// (deux lettres si deux personnages partagent la même) : on le reconnaît sans dépendre de la couleur.
// Son nom se lit en le survolant, ou pendant qu'on le déplace.
// Les menhirs sont montrés avec les symboles de la carte (BoardTileSymbols). Chaque sorte a sa forme et sa couleur,
// en plus de son texte, pour se reconnaître d'un coup d'œil même de loin.
// Un personnage se déplace à la souris (glisser-déposer) ou au doigt : sur un écran tactile le
// glisser-déposer du navigateur n'existe pas, on suit donc le doigt nous-mêmes avec une pastille.
export interface PawnCharacter { id: number; characterType: string; playerName?: string; color: string; letter: string }

const props = defineProps<{
  characters: PawnCharacter[]
  guardians: { id: number; name: string | null }[] // gardiens présents sur cette carte
  precursors: { id: number }[]                     // précurseurs présents sur cette carte
  editable?: boolean
}>()
const emit = defineEmits<{
  dragCharacter: [id: number, event: DragEvent]
  dropCharacter: [id: number, x: number, y: number] // lâché au doigt, à cet endroit de l'écran
  marker: [id: number] // gardien ou précurseur touché : l'écran ouvre sa petite fenêtre
}>()

// Pion suivi au doigt : moved passe à vrai dès que le doigt s'écarte, pour ne pas prendre un simple appui pour un déplacement
const drag = ref<{ pawn: PawnCharacter; startX: number; startY: number; x: number; y: number; moved: boolean } | null>(null)

function onTouchStart(p: PawnCharacter, e: TouchEvent) {
  if (!props.editable || e.touches.length !== 1) { drag.value = null; return }
  const t = e.touches[0]
  drag.value = { pawn: p, startX: t.clientX, startY: t.clientY, x: t.clientX, y: t.clientY, moved: false }
}
function onTouchMove(e: TouchEvent) {
  const d = drag.value
  if (!d) return
  if (e.touches.length !== 1) { drag.value = null; return }
  e.preventDefault() // le doigt porte le pion : la carte ne doit pas défiler
  const t = e.touches[0]
  d.x = t.clientX
  d.y = t.clientY
  if (Math.hypot(d.x - d.startX, d.y - d.startY) > 10) d.moved = true
}
function onTouchEnd() {
  const d = drag.value
  drag.value = null
  if (d?.moved) emit('dropCharacter', d.pawn.id, d.x, d.y)
}
</script>

<template>
  <div class="flex flex-wrap justify-center gap-1 pointer-events-none">
    <!-- Personnages : pastille ronde à la couleur du personnage -->
    <span
        v-for="p in characters"
        :key="`c${p.id}`"
        class="pawn pawn-disc rounded-full bg-gradient-to-br pointer-events-auto"
        role="img"
        :aria-label="p.playerName ? `${p.characterType}, joué par ${p.playerName}` : p.characterType"
        :class="[p.color, editable ? 'pawn-movable' : '', drag?.moved && drag.pawn.id === p.id ? 'opacity-40' : '']"
        :draggable="editable"
        :title="p.playerName ? `${p.characterType}, joué par ${p.playerName}` : p.characterType"
        @dragstart.stop="emit('dragCharacter', p.id, $event)"
        @touchstart.stop="onTouchStart(p, $event)"
        @touchmove.stop="onTouchMove"
        @touchend.stop="onTouchEnd"
        @touchcancel.stop="drag = null"
    >
      <span class="leading-none" :class="p.letter.length > 1 ? 'text-sm' : 'text-base'" aria-hidden="true">{{ p.letter }}</span>
    </span>

    <!-- Gardien : bouclier rouge -->
    <component
        :is="editable ? 'button' : 'span'"
        v-for="g in guardians" :key="`g${g.id}`"
        class="pawn rounded-md bg-red-700" :class="editable ? 'pointer-events-auto' : ''"
        :type="editable ? 'button' : undefined"
        :title="editable ? `Gardien${g.name ? ' : ' + g.name : ''} — toucher pour le déplacer ou le retirer` : `Gardien${g.name ? ' : ' + g.name : ''}`"
        @click.stop="editable && emit('marker', g.id)"
    >
      <svg class="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M10 1l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V4z" />
      </svg>
      <span>{{ g.name || 'Gardien' }}</span>
    </component>

    <!-- Précurseur : losange violet -->
    <component
        :is="editable ? 'button' : 'span'"
        v-for="p in precursors" :key="`p${p.id}`"
        class="pawn rounded-md bg-violet-700" :class="editable ? 'pointer-events-auto' : ''"
        :type="editable ? 'button' : undefined"
        :title="editable ? 'Précurseur — toucher pour le déplacer ou le retirer' : 'Précurseur'"
        @click.stop="editable && emit('marker', p.id)"
    >
      <svg class="w-4 h-4 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M10 1l8 9-8 9-8-9z" />
      </svg>
      <span>Précurseur</span>
    </component>

    <!-- Pion porté au doigt : il suit le doigt, un peu au-dessus pour rester visible -->
    <Teleport to="body">
      <span
          v-if="drag?.moved"
          class="pawn pawn-ghost rounded-full bg-gradient-to-br"
          :class="drag.pawn.color"
          :style="{ left: `${drag.x}px`, top: `${drag.y}px` }"
          aria-hidden="true"
      >{{ drag.pawn.letter }} · {{ drag.pawn.characterType }}</span>
    </Teleport>
  </div>
</template>

<style scoped>
.pawn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 28px;
  padding: 0 0.5rem;
  border-width: 2px;
  border-color: rgb(255 255 255 / 0.85);
  color: white;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.1;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.7);
}
/* Un doigt posé sur un pion le déplace : le navigateur ne doit ni faire défiler ni zoomer */
.pawn-movable { touch-action: none; }
/* Pastille d'un personnage : un rond, assez grand pour être attrapé au doigt */
.pawn-disc { position: relative; width: 32px; height: 32px; min-height: 32px; padding: 0; justify-content: center; }
/* Zone de prise de 44 px autour de la pastille, sans la grossir à l'écran */
.pawn-disc::before { content: ''; position: absolute; inset: -6px; border-radius: 9999px; }
.pawn-ghost {
  position: fixed;
  z-index: 60;
  transform: translate(-50%, -160%) scale(1.25);
  pointer-events: none; /* sinon il cacherait la carte visée sous le doigt */
}
</style>
