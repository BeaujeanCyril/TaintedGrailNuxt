// Rejoue prisma/seeds/game-reference.json : ce qui a été réglé à la main dans l'administration
// (clés de direction, accroches, emplacements partagés, symboles, cartes de règle, coupe des images).
//
//   npm run reference:seed              complète ce qui manque, sans rien écraser
//   npm run reference:seed -- --force   remet chaque jeu du fichier exactement dans l'état enregistré
//
// Les cartes elles-mêmes (nom, textes, images) viennent de `npm run content:import`, à lancer avant.
import { readFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'

try { process.loadEnvFile() } catch {}
const prisma = new PrismaClient()
const args = process.argv.slice(2)
const force = args.includes('--force')
const file = args.find(a => !a.startsWith('--')) || 'prisma/seeds/game-reference.json'
const games = JSON.parse(await readFile(file, 'utf8'))

for (const [game, g] of Object.entries(games)) {
  const side = ([number, direction, neighbor]) => ({ game, number, direction, neighbor })
  await prisma.$transaction(async (tx) => {
    if (force) {
      await tx.gameLocationLink.deleteMany({ where: { game } })
      await tx.gameLocationAttach.deleteMany({ where: { game } })
      await tx.gameLocation.updateMany({ where: { game }, data: { symbols: [], spot: null, spotEdited: false, isRule: false, apart: false } })
    }
    await tx.gameLocationLink.createMany({ data: g.links.map(side), skipDuplicates: true })
    await tx.gameLocationAttach.createMany({ data: g.attach.map(side), skipDuplicates: true })
    for (const [number, v] of Object.entries(g.locations)) {
      const where = { game_number: { game, number: Number(number) } }
      const current = await tx.gameLocation.findUnique({ where })
      if (!current) continue // carte pas encore importée : rien à régler
      await tx.gameLocation.update({
        where,
        data: {
          ...(v.symbols && (force || !current.symbols.length) ? { symbols: v.symbols } : {}),
          ...(v.spot && (force || current.spot === null) ? { spot: v.spot, spotEdited: true } : {}),
          ...(v.isRule ? { isRule: true } : {}),
          ...(v.apart ? { apart: true } : {})
        }
      })
    }
    if (g.settings?.cardBleed !== undefined) {
      const current = await tx.gameSetting.findUnique({ where: { game } })
      if (force || !current || current.cardBleed === null) {
        await tx.gameSetting.upsert({ where: { game }, create: { game, cardBleed: g.settings.cardBleed }, update: { cardBleed: g.settings.cardBleed } })
      }
    }
  }, { timeout: 120_000 })
  console.log(`${game} : ${g.links.length} clés, ${g.attach.length} accroches, ${Object.keys(g.locations).length} cartes réglées${force ? ' (état remis tel quel)' : ''}`)
}
await prisma.$disconnect()
