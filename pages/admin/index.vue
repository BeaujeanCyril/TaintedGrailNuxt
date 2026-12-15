<script setup lang="ts">
// Administration : tout ce qui se règle une fois pour un jeu, en dehors des campagnes.
const SECTIONS = [
  {
    to: '/admin/map',
    title: 'Carte du jeu',
    text: "La carte complète reconstruite à partir des côtés des cartes Lieu. On y vérifie chaque raccord, on confirme ou corrige les voisines proposées, et on règle la coupe des illustrations."
  },
  {
    to: '/admin/locations',
    title: 'Cartes Lieu',
    text: "La liste de toutes les cartes : nom, symboles, textes (menhir, rêve, cauchemar) et numéro imprimé sur chaque côté. On peut aussi ajouter une carte qui manque."
  },
  {
    to: '/admin/characters',
    title: 'Personnages',
    text: "Les plateaux (énergie, santé, terreur et leurs seuils) et chaque personnage : son plateau, ses caractéristiques et ses ressources de départ."
  }
]
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-stone-900 via-stone-800 to-stone-900 text-white">
    <header class="bg-stone-800/50 border-b border-stone-700 py-4">
      <div class="container mx-auto px-4">
        <NuxtLink to="/" class="text-stone-400 hover:text-amber-400 text-sm">← Campagnes</NuxtLink>
        <h1 class="text-2xl font-bold text-amber-400 mt-1">Administration</h1>
        <p class="text-stone-400 text-sm">Ces réglages valent pour toutes les campagnes d'un jeu. Attention : ces pages montrent tout le contenu du jeu, y compris ce que vous n'avez pas encore découvert.</p>
      </div>
    </header>
    <main class="container mx-auto px-4 py-6 grid gap-4 md:grid-cols-2">
      <NuxtLink v-for="s in SECTIONS" :key="s.to" :to="s.to" class="block p-5 bg-stone-800/60 border border-stone-700 hover:border-amber-500 rounded-xl">
        <h2 class="text-xl font-bold text-amber-400">{{ s.title }}</h2>
        <p class="mt-2 text-stone-300">{{ s.text }}</p>
      </NuxtLink>
    </main>
  </div>
</template>
