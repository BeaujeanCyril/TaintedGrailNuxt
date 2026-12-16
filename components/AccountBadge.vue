<script setup lang="ts">
import { useAuth } from '~/composables/useAuth'

// Qui est connecté (prénom du compte Cyrion Games) et le moyen de se déconnecter.
// Invisible pour l'accès de secours par mot de passe, qui n'a pas de nom.
const { userName, logout } = useAuth()
</script>

<template>
  <div v-if="userName" class="flex items-center justify-between gap-3 text-sm text-stone-300">
    <span>Connecté : <strong class="text-white">{{ userName }}</strong></span>
    <button type="button" class="min-h-[44px] px-3 bg-stone-700 hover:bg-stone-600 rounded-lg text-white" @click="logout()">Se déconnecter</button>
  </div>
</template>
