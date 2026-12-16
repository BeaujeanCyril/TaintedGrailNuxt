<template>
  <NuxtPage />
  <ConfirmHost />
</template>

<style>
/* Pas de « tirer pour rafraîchir » du navigateur : le balayage de haut en bas sur une fiche sert à
   faire descendre la barre du haut. Le bouton « Rafraîchir » des barres reste le moyen voulu. */
html, body { overscroll-behavior-y: none; }
</style>
