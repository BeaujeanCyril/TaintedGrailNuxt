import { readRoster } from '~/server/utils/roster'

// Plateaux et personnages réglés dans l'administration : seulement ce qui diffère de utils/games.ts
export default defineEventHandler(() => readRoster())
