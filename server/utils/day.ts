import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, resolveLocation } from '~/utils/games'
import { litLocations } from '~/utils/rules/wyrd'
import { DAWN_REMINDERS, DUSK_REMINDERS, dawnDial, dreamKind, nearestLit, readTracks, rest, wyrdPenalty, type Tracks } from '~/utils/rules/day'

// Cours du Jour : applique à une campagne ce que calculent les règles (utils/rules/day.ts).
// Chaque fonction sait aussi répondre « à blanc » (dryRun) : le compte rendu sans rien écrire,
// pour que la table voie ce qui va changer avant de valider.

async function loadDayCampaign(campaignId: number) {
  if (isNaN(campaignId)) throw createError({ statusCode: 400, statusMessage: 'ID campagne invalide' })
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { characters: { orderBy: { id: 'asc' } }, menhirs: true, boardTiles: true, replacements: true }
  })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  const game = getGame(campaign.game)
  if (!game.dayCycle) throw createError({ statusCode: 400, statusMessage: "Le Cours du Jour n'est pas géré pour ce jeu" })
  if (!campaign.autoDay) throw createError({ statusCode: 400, statusMessage: 'La Fin de journée est coupée pour cette campagne' })
  // Les pistes sont celles figées sur le personnage à sa création : sans elles, on ne devine pas ses seuils
  const tracks = new Map<number, Tracks>()
  for (const c of campaign.characters) {
    const own = readTracks(c.tracks)
    if (!own) {
      throw createError({ statusCode: 400, statusMessage: `Les pistes de ${c.characterType} ne sont pas connues` })
    }
    tracks.set(c.id, own)
  }
  return { campaign, game, rules: game.dayCycle, tracks }
}

interface Change { from: number; to: number }
const change = (from: number, to: number): Change => ({ from, to })

// ----- Crépuscule : repos, énergie, rêves -----
// eaters : identifiants des personnages qui mangent 1 nourriture
export async function runDusk(campaignId: number, eaters: number[], dryRun: boolean) {
  const { campaign, rules, tracks } = await loadDayCampaign(campaignId)
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)

  const characters = campaign.characters.map((c) => {
    const after = rest(c, eaters.includes(c.id), tracks.get(c.id)!, rules)
    // Manger sert-il à quelque chose ? Non si la santé est déjà à sa base et la terreur à 0.
    const fed = rest(c, true, tracks.get(c.id)!, rules)
    return {
      id: c.id,
      name: c.characterType,
      ate: after.ate,
      eatUseful: fed.ate && (fed.health !== c.health || fed.terror !== c.terror),
      exhausted: after.exhausted,
      energy: change(c.energy, after.energy),
      health: change(c.health, after.health),
      terror: change(c.terror, after.terror),
      food: change(c.food, after.food),
      location: c.locationNumber ? resolve(c.locationNumber) : null
    }
  })

  // Rêves : un par lieu à symbole Rêve où dort au moins un personnage. Le cauchemar le remplace
  // pour un personnage devenu fou ; chacun n'est lu qu'une fois pour tout le lieu.
  const places = [...new Set(characters.map(c => c.location).filter((n): n is number => n !== null))]
  const locations = places.length
    ? await prisma.gameLocation.findMany({ where: { game: campaign.game, number: { in: places } } })
    : []
  const dreams = locations.filter(l => l.symbols.includes('dream')).map((l) => {
    const sleepers = characters.filter(c => c.location === l.number)
    const kindOf = (c: typeof sleepers[number]) => dreamKind(c.terror.to, tracks.get(c.id)!)
    const kinds = new Set(sleepers.map(kindOf))
    return {
      number: l.number,
      name: l.name,
      dream: kinds.has('dream') ? { text: l.dream, readers: sleepers.filter(c => kindOf(c) === 'dream').map(c => c.name) } : null,
      nightmare: kinds.has('nightmare') ? { text: l.nightmare, readers: sleepers.filter(c => kindOf(c) === 'nightmare').map(c => c.name) } : null
    }
  })

  if (!dryRun) {
    await prisma.$transaction(characters.map(c => prisma.character.update({
      where: { id: c.id },
      data: { energy: c.energy.to, health: c.health.to, terror: c.terror.to, food: c.food.to }
    })))
    broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
  }
  return { applied: !dryRun, characters, dreams, reminders: DUSK_REMINDERS }
}

// ----- Aube : menhirs, Wyrd -----
export async function runDawn(campaignId: number, dryRun: boolean) {
  const { campaign, rules, tracks } = await loadDayCampaign(campaignId)
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)
  const tiles = campaign.boardTiles

  // Étape 1 : les menhirs au bout de leur cadran s'éteignent
  const dials = campaign.menhirs.map(m => ({ menhir: m, next: dawnDial(m.intensity) }))
  const stillActive = dials.filter(d => !d.next.extinguished).map(d => d.menhir)

  // Étape 2 : lieux hors de portée. L'appli ne défausse pas les cartes : elles passent sous la brume.
  const lit = litLocations(tiles, stillActive, resolve)
  const characters = campaign.characters.map((c) => {
    const here = c.locationNumber ? resolve(c.locationNumber) : null
    const tile = here === null ? null : tiles.find(t => t.number === here) ?? null
    // Un personnage qui n'est pas posé sur le plateau n'est pas concerné
    if (!tile || lit.has(tile.number)) return null
    const after = wyrdPenalty(c, tracks.get(c.id)!, rules)
    // Le dernier menhir éteint : personne ne bouge, la pénalité revient à chaque aube
    const movedTo = nearestLit(tile, tiles, lit)
    return { id: c.id, name: c.characterType, health: change(c.health, after.health), terror: change(c.terror, after.terror), from: tile.number, movedTo }
  }).filter((c): c is NonNullable<typeof c> => c !== null)

  // Étape 3 : les cadrans restants baissent de 1
  const menhirs = dials.filter(d => d.menhir.intensity !== null).map(d => ({
    id: d.menhir.id,
    location: d.menhir.locationNumber ? resolve(d.menhir.locationNumber) : null,
    from: d.menhir.intensity as number,
    to: d.next.dial,
    extinguished: d.next.extinguished
  }))

  if (!dryRun) {
    await prisma.$transaction([
      ...menhirs.map(m => prisma.menhir.update({ where: { id: m.id }, data: { intensity: m.to } })),
      ...characters.map(c => prisma.character.update({
        where: { id: c.id },
        data: { health: c.health.to, terror: c.terror.to, ...(c.movedTo !== null ? { locationNumber: c.movedTo } : {}) }
      })),
      // Nouveau jour : ceux qui avaient passé peuvent de nouveau agir
      prisma.character.updateMany({ where: { campaignId, passed: true }, data: { passed: false } })
    ])
    broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
  }
  return { applied: !dryRun, menhirs, characters, noMenhirLeft: lit.size === 0, reminders: DAWN_REMINDERS }
}
