// En production le serveur est lancé par pm2 sans lire .env : on le charge ici.
// Les variables déjà définies gardent la priorité.
export default defineNitroPlugin(() => {
  try {
    process.loadEnvFile()
  } catch {
    // pas de .env : on garde l'environnement tel quel
  }
})
