// Charge en base le contenu de référence produit par scripts/extract-app-content.py.
//
//   CONTENT_DIR=/chemin/vers/le/contenu node scripts/import-content.mjs
//
// Le dossier (hors dépôt) contient locations.json et images/. Rejouable sans risque :
// chaque lieu est créé ou mis à jour, rien d'autre n'est touché.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'

try { process.loadEnvFile() } catch {}

const dir = process.env.CONTENT_DIR
if (!dir) {
  console.error('CONTENT_DIR manque (dans .env ou dans la commande).')
  process.exit(1)
}

const prisma = new PrismaClient()
const locations = JSON.parse(await readFile(join(dir, 'locations.json'), 'utf8'))
const counts = {}
for (const { game, number, name, dream, nightmare, menhirCost, image } of locations) {
  const data = { name, dream, nightmare, menhirCost, image }
  await prisma.gameLocation.upsert({
    where: { game_number: { game, number } },
    create: { game, number, ...data },
    update: data
  })
  counts[game] = (counts[game] || 0) + 1
}
for (const [game, n] of Object.entries(counts)) console.log(`${game} : ${n} lieux`)
console.log(`${locations.length} lieux importés.`)
await prisma.$disconnect()
