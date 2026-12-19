<script setup lang="ts">
// Qui est connecte (prenom du compte Cyrion Games) et le moyen de se deconnecter.
const { user, logout } = useAuth()
</script>

<template>
  <div v-if="user" class="flex items-center justify-between gap-3 text-sm text-stone-300">
    <span>Connecté : <strong class="text-white">{{ user.name }}</strong></span>
    <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="logout()">Se déconnecter</button>
  </div>
</template>
