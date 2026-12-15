import { loadRoster } from '~/server/utils/roster'

// Au démarrage, le serveur prend les valeurs de plateaux et de personnages de l'administration.
// Si la base ne répond pas (ou n'a pas encore la table), il garde celles de utils/games.ts.
export default defineNitroPlugin(() => {
  loadRoster().catch(e => console.error('Personnages : valeurs de l\'administration non chargées', e?.message ?? e))
})
