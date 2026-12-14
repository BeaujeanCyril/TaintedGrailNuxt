// Charge en base le contenu de référence produit par scripts/extract-app-content.py.
//
//   CONTENT_DIR=/chemin/vers/le/contenu node scripts/import-content.mjs
//
// Le dossier (hors dépôt) contient locations.json, verses.json et images/. Rejouable sans
// risque : les lieux sont créés ou mis à jour, les versets de chaque jeu sont remplacés d'un bloc.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'

try { process.loadEnvFile() } catch {}

const dir = process.env.CONTENT_DIR
if (!dir) {
  console.error('CONTENT_DIR manque (dans .env ou dans la commande).')
  process.exit(1)
}

const read = async name => JSON.parse(await readFile(join(dir, name), 'utf8'))
const prisma = new PrismaClient()

const locations = await read('locations.json')
for (const { game, number, name, dream, nightmare, menhirCost, image } of locations) {
  const data = { name, dream, nightmare, menhirCost, image }
  await prisma.gameLocation.upsert({
    where: { game_number: { game, number } },
    create: { game, number, ...data },
    update: data
  })
}
console.log(`${locations.length} lieux importés.`)

const verses = await read('verses.json').catch(() => null)
if (!verses) {
  console.log('Pas de verses.json : journal non importé.')
} else {
  const games = [...new Set(verses.map(v => v.game))]
  for (const game of games) {
    const rows = verses.filter(v => v.game === game)
    await prisma.$transaction(async tx => {
      await tx.gameVerse.deleteMany({ where: { game } })
      for (let i = 0; i < rows.length; i += 500) {
        await tx.gameVerse.createMany({ data: rows.slice(i, i + 500) })
      }
    }, { timeout: 120_000 })
    console.log(`${game} : ${rows.length} versets`)
  }
  console.log(`${verses.length} versets importés.`)
}
await prisma.$disconnect()
