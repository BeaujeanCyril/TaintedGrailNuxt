// Charge en base le contenu de référence produit par scripts/extract-app-content.py.
//
//   CONTENT_DIR=/chemin/vers/le/contenu node scripts/import-content.mjs
//
// Le dossier (hors dépôt) contient locations.json, verses.json et images/. Rejouable sans
// risque : les lieux sont créés ou mis à jour, les versets de chaque jeu sont remplacés d'un bloc.
// Une carte corrigée dans l'administration (edited) garde son nom, ses symboles et ses textes.
// Sinon ses symboles sont déduits des textes : un texte de menhir ou de rêve vaut le symbole.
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
  const symbols = [menhirCost && 'menhir', dream && 'dream'].filter(Boolean)
  const data = { name, dream, nightmare, menhirCost, image, symbols }
  const existing = await prisma.gameLocation.findUnique({ where: { game_number: { game, number } } })
  if (!existing) await prisma.gameLocation.create({ data: { game, number, ...data } })
  else await prisma.gameLocation.update({
    where: { game_number: { game, number } },
    data: existing.edited ? { image } : data
  })
}
console.log(`${locations.length} lieux importés.`)

// Voisines proposées par scripts/suggest-links.py : remplacées d'un bloc, jeu par jeu
const suggestions = await read('suggestions.json').catch(() => null)
if (!suggestions) {
  console.log('Pas de suggestions.json : voisines proposées non importées.')
} else {
  for (const [game, { sides: cards, variants }] of Object.entries(suggestions)) {
    // Cartes d'un même emplacement : elles portent le plus petit numéro du groupe
    await prisma.gameLocation.updateMany({ where: { game, spotEdited: false }, data: { spot: null } })
    for (const group of variants) {
      await prisma.gameLocation.updateMany({
        where: { game, number: { in: group }, spotEdited: false },
        data: { spot: Math.min(...group) }
      })
    }
    console.log(`${game} : ${variants.length} emplacements partagés`)
    const rows = Object.entries(cards).flatMap(([number, sides]) =>
      Object.entries(sides).map(([direction, candidates]) => ({ game, number: Number(number), direction, candidates })))
    await prisma.$transaction([
      prisma.gameLinkSuggestion.deleteMany({ where: { game } }),
      prisma.gameLinkSuggestion.createMany({ data: rows })
    ])
    console.log(`${game} : ${rows.length} côtés proposés`)
  }
}

// Bandes communes mesurées entre cartes voisines (scripts/suggest-links.py) : rognage des illustrations
const overlaps = await read('overlaps.json').catch(() => null)
if (!overlaps) {
  console.log('Pas de overlaps.json : rognage par paire non importé.')
} else {
  for (const [game, map] of Object.entries(overlaps)) {
    await prisma.gameSetting.upsert({ where: { game }, create: { game, overlaps: map }, update: { overlaps: map } })
    console.log(`${game} : bandes communes de ${Object.keys(map).length} cartes`)
  }
}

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
