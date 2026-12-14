// Écrit dans prisma/seeds/game-reference.json ce qui a été réglé à la main dans l'administration :
// clés de direction, accroches, emplacements partagés, symboles, cartes de règle, coupe des images.
//
//   npm run reference:export
//
// Le fichier ne contient que des numéros et des cases cochées : ni nom, ni texte, ni image du jeu.
// Il se rejoue avec `npm run reference:seed` (voir scripts/reference-seed.mjs).
import { writeFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'

try { process.loadEnvFile() } catch {}
const prisma = new PrismaClient()
const out = process.argv[2] || 'prisma/seeds/game-reference.json'

const [locations, links, attach, settings] = await Promise.all([
  prisma.gameLocation.findMany({ orderBy: [{ game: 'asc' }, { number: 'asc' }] }),
  prisma.gameLocationLink.findMany({ orderBy: [{ game: 'asc' }, { number: 'asc' }, { direction: 'asc' }] }),
  prisma.gameLocationAttach.findMany({ orderBy: [{ game: 'asc' }, { number: 'asc' }, { direction: 'asc' }] }),
  prisma.gameSetting.findMany({ orderBy: { game: 'asc' } })
])

const games = {}
const of = game => (games[game] ??= { settings: {}, locations: {}, links: [], attach: [] })
for (const l of locations) {
  if (!l.symbols.length && l.spot === null && !l.isRule && !l.apart) continue
  of(l.game).locations[l.number] = {
    ...(l.symbols.length ? { symbols: l.symbols } : {}),
    ...(l.spot !== null ? { spot: l.spot } : {}),
    ...(l.isRule ? { isRule: true } : {}),
    ...(l.apart ? { apart: true } : {})
  }
}
for (const r of links) of(r.game).links.push([r.number, r.direction, r.neighbor])
for (const r of attach) of(r.game).attach.push([r.number, r.direction, r.neighbor])
for (const s of settings) if (s.cardBleed !== null) of(s.game).settings.cardBleed = s.cardBleed

// Une ligne par carte ou par lien : le fichier se relit et se compare facilement dans git
const rows = (list) => (list.length ? '[\n' + list.map(r => '      ' + JSON.stringify(r)).join(',\n') + '\n    ]' : '[]')
const text = '{\n' + Object.entries(games).map(([game, g]) => `  ${JSON.stringify(game)}: {
    "settings": ${JSON.stringify(g.settings)},
    "locations": {${Object.entries(g.locations).map(([n, v]) => `\n      "${n}": ${JSON.stringify(v)}`).join(',')}${Object.keys(g.locations).length ? '\n    ' : ''}},
    "links": ${rows(g.links)},
    "attach": ${rows(g.attach)}
  }`).join(',\n') + '\n}\n'
await writeFile(out, text, 'utf8')
for (const [game, g] of Object.entries(games)) {
  console.log(`${game} : ${g.links.length} clés, ${g.attach.length} accroches, ${Object.keys(g.locations).length} cartes réglées`)
}
console.log(`Écrit dans ${out}`)
await prisma.$disconnect()
