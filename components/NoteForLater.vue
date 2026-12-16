<script setup lang="ts">
// Sous un choix fermé pour l'instant : un geste pour le noter sur le lieu, afin d'y revenir quand la condition sera remplie.
// La note est ajoutée aux notes du groupe sur ce lieu (onglet Notes). Le texte du jeu n'est pas touché.
defineProps<{ noted: boolean; busy?: boolean; failed?: boolean }>()
const emit = defineEmits<{ note: [] }>()
</script>

<template>
  <div class="mt-1">
    <p v-if="noted" class="min-h-[44px] px-3 inline-flex items-center rounded-lg border-2 border-solid border-stone-400 bg-stone-900/60 text-sm font-semibold text-stone-100">✓ Déjà noté sur ce lieu</p>
    <button
        v-else
        type="button"
        class="min-h-[44px] px-3 inline-flex items-center gap-2 rounded-lg border-2 border-dashed border-stone-300 bg-stone-700 hover:bg-stone-600 text-sm font-semibold text-white disabled:opacity-60"
        :disabled="busy"
        title="Ajoute une ligne aux notes du groupe sur ce lieu, avec ce qu'il manque, pour y revenir plus tard"
        @click="emit('note')"
    ><span aria-hidden="true">📝</span> Noter pour revenir</button>
    <p v-if="failed && !noted" class="mt-1 text-sm font-semibold text-red-200">La note n'a pas été enregistrée. Réessayez.</p>
  </div>
</template>
