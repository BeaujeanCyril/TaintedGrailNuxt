import { randomInt } from 'node:crypto'
import prisma from '~/server/utils/prisma'
import { inCampaign, type Tx } from '~/server/utils/lock'
import { broadcast } from '~/server/utils/wsHub'
import { getGame, resolveLocation } from '~/utils/games'
import { litLocations } from '~/utils/rules/wyrd'
import { DAWN_REMINDERS, DUSK_REMINDERS, dawnDial, dawnTimeDial, dreamKind, guardianMove, nearestLit, readTracks, rest, rollGuardianDie, wyrdPenalty, type GuardianFace, type Tracks } from '~/utils/rules/day'
import { DIRECTIONS, effectiveSides, type LinkMap } from '~/utils/directions'
import { automationOn } from '~/utils/automation'
import { planMeals } from '~/utils/rules/meals'

// Cours du Jour : applique à une campagne ce que calculent les règles (utils/rules/day.ts).
// Chaque fonction sait aussi répondre « à blanc » (dryRun) : le compte rendu sans rien écrire,
// pour que la table voie ce qui va changer avant de valider.

async function loadDayCampaign(campaignId: number, tx: Tx) {
  const campaign = await tx.campaign.findUnique({
    where: { id: campaignId },
    include: { characters: { orderBy: { id: 'asc' } }, menhirs: true, markers: { orderBy: { id: 'asc' } }, boardTiles: true, replacements: true, dials: { orderBy: { id: 'asc' } } }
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
// payers : mangeur -> personnage qui paie sa nourriture (absent : il paie lui-même)
// Lu et écrit sous le verrou de la campagne : deux validations simultanées ne s'appliquent pas deux fois
export function runDusk(campaignId: number, eaters: number[], dryRun: boolean, payers: Record<number, number> = {}) {
  return inCampaign(campaignId, tx => dusk(tx, campaignId, eaters, dryRun, payers)).then((report) => {
    if (!dryRun) broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
    return report
  })
}
async function dusk(tx: Tx, campaignId: number, eaters: number[], dryRun: boolean, payers: Record<number, number>) {
  const { campaign, rules, tracks } = await loadDayCampaign(campaignId, tx)
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)

  // Un crépuscule déjà validé ne se rejoue pas : il reste l'aube à faire
  if (campaign.dayPhase === 'dusk') {
    throw createError({ statusCode: 409, statusMessage: "Le crépuscule de cette journée est déjà validé : il reste l'aube à faire" })
  }
  const cap = automationOn(campaign, 'energyCap')
  const challenge = automationOn(campaign, 'challengeRest')

  // Qui paie quoi : chacun mange sa nourriture, sauf choix contraire de la table (un autre paie pour lui)
  const plan = planMeals(campaign.characters.map(c => ({ id: c.id, name: c.characterType, food: c.food })), eaters, payers)
  if (!plan.ok) throw createError({ statusCode: 400, statusMessage: plan.message })
  const mealOf = new Map(plan.meals.map(m => [m.eaterId, m]))
  const nameOf = new Map(campaign.characters.map(c => [c.id, c.characterType]))

  const characters = campaign.characters.map((c) => {
    const meal = mealOf.get(c.id)
    // Nourri par un autre : le repos s'applique comme s'il avait mangé, sa propre nourriture ne bouge pas
    const after = rest({ ...c, food: meal ? Math.max(c.food, 1) : c.food }, !!meal, tracks.get(c.id)!, rules, cap, challenge)
    // Manger sert-il à quelque chose ? Non si la santé est déjà à sa base et la terreur à 0.
    const fed = rest({ ...c, food: Math.max(c.food, 1) }, true, tracks.get(c.id)!, rules, cap, challenge)
    return {
      id: c.id,
      name: c.characterType,
      ate: after.ate,
      // Qui paie sa nourriture (lui-même par défaut) ; null s'il ne mange pas
      payer: meal ? { id: meal.payerId, name: nameOf.get(meal.payerId)! } : null,
      // En mode Défi, manger évite toujours la chute d'énergie
      eatUseful: fed.ate && (challenge || fed.health !== c.health || fed.terror !== c.terror),
      exhausted: after.exhausted,
      energy: change(c.energy, after.energy),
      health: change(c.health, after.health),
      terror: change(c.terror, after.terror),
      food: change(c.food, plan.foodAfter.get(c.id)!),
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
    for (const c of characters) {
      await tx.character.update({ where: { id: c.id }, data: { energy: c.energy.to, health: c.health.to, terror: c.terror.to, food: c.food.to } })
    }
    await tx.campaign.update({ where: { id: campaignId }, data: { dayPhase: 'dusk' } })
  }
  return { applied: !dryRun, characters, dreams, reminders: DUSK_REMINDERS }
}

// ----- Aube : menhirs, Wyrd -----
export function runDawn(campaignId: number, dryRun: boolean) {
  return inCampaign(campaignId, tx => dawn(tx, campaignId, dryRun)).then((report) => {
    if (!dryRun) broadcast(campaignId, { type: 'campaign.updated', data: { id: campaignId } })
    return report
  })
}
async function dawn(tx: Tx, campaignId: number, dryRun: boolean) {
  const { campaign, rules, tracks } = await loadDayCampaign(campaignId, tx)
  const resolve = (n: number) => resolveLocation(n, campaign.replacements)
  const tiles = campaign.boardTiles
  // L'aube suit un crépuscule validé : sans lui, elle a déjà été faite (ou la journée n'est pas finie)
  if (campaign.dayPhase !== 'dusk') {
    throw createError({ statusCode: 409, statusMessage: "L'aube de cette journée est déjà faite : validez d'abord le crépuscule" })
  }
  const cap = automationOn(campaign, 'energyCap')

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
    // L'énergie suit la santé quand elle baisse (si le groupe n'a pas coupé la règle)
    const energy = cap ? Math.min(c.energy, Math.max(after.health, 0)) : c.energy
    return { id: c.id, name: c.characterType, health: change(c.health, after.health), terror: change(c.terror, after.terror), energy: change(c.energy, energy), from: tile.number, movedTo }
  }).filter((c): c is NonNullable<typeof c> => c !== null)

  // Étape 3 : les cadrans restants baissent de 1
  const menhirs = dials.filter(d => d.menhir.intensity !== null).map(d => ({
    id: d.menhir.id,
    location: d.menhir.locationNumber ? resolve(d.menhir.locationNumber) : null,
    from: d.menhir.intensity as number,
    to: d.next.dial,
    extinguished: d.next.extinguished
  }))

  // Étape 4 : cadrans Temps, et actions de lieu « une fois par jour » de nouveau disponibles
  const dialsOn = automationOn(campaign, 'dials')
  const timeDials = dialsOn
    ? campaign.dials.filter(d => d.kind === 'time').map(d => ({ id: d.id, label: d.label, from: d.value, to: dawnTimeDial(d.value) }))
    : []
  const freedActions = dialsOn ? campaign.usedActions.length : 0

  // Étape 6 : le dé Gardien. Le tirage n'a lieu qu'à la validation : l'aperçu l'annonce seulement.
  // Un jet par gardien posé sur un lieu, dans l'ordre où ils ont été posés
  const placed = campaign.markers.filter(m => m.kind === 'guardian' && m.locationNumber !== null)
  const guardianOn = automationOn(campaign, 'guardianDie') && placed.length > 0
  type GuardianRoll = { id: number; name: string | null; from: number } & ({ pending: true } | { face: GuardianFace; to: number | null; encounter: string[] })
  const guardians: GuardianRoll[] = []
  if (guardianOn && dryRun) {
    for (const m of placed) guardians.push({ id: m.id, name: m.name, from: resolve(m.locationNumber!), pending: true })
  } else if (guardianOn) {
    const rows = await prisma.gameLocationLink.findMany({ where: { game: campaign.game } })
    const links: LinkMap = {}
    for (const r of rows) (links[r.number] ??= {})[r.direction as keyof LinkMap[number]] = r.neighbor
    // Rencontre : les personnages qui se trouvent là où le gardien finit (après les déplacements de l'aube)
    const place = (c: typeof campaign.characters[number]) => characters.find(x => x.id === c.id)?.movedTo ?? (c.locationNumber ? resolve(c.locationNumber) : null)
    for (const m of placed) {
      const from = resolve(m.locationNumber!)
      // Seuls comptent les lieux reliés qui sont sur le plateau et encore éclairés
      const sides = effectiveSides(from, links, campaign.replacements)
      const linked: Partial<Record<'N' | 'E' | 'S' | 'W', number>> = {}
      for (const d of DIRECTIONS) {
        const n = sides[d.key]
        if (n && tiles.some(t => t.number === n) && (lit.size === 0 || lit.has(n))) linked[d.key] = n
      }
      const face = rollGuardianDie(n => randomInt(n))
      const move = guardianMove(face, linked)
      const to = move === 'discard' ? null : move === 'stay' ? from : move
      guardians.push({ id: m.id, name: m.name, from, face, to, encounter: to === null ? [] : campaign.characters.filter(c => place(c) === to).map(c => c.characterType) })
    }
  }

  if (!dryRun) {
    const writes = [
      ...timeDials.map(d => d.to === null
        ? tx.campaignDial.delete({ where: { id: d.id } })
        : tx.campaignDial.update({ where: { id: d.id }, data: { value: d.to } })),
      tx.campaign.update({
        where: { id: campaignId },
        data: {
          dayPhase: 'day',
          ...(dialsOn ? { usedActions: [] } : {})
        }
      }),
      // Face blanche : le gardien quitte le plateau ; sinon il prend son nouveau lieu
      ...guardians.flatMap(g => !('face' in g) ? [] : [g.to === null
        ? tx.campaignMarker.deleteMany({ where: { id: g.id, campaignId } })
        : tx.campaignMarker.updateMany({ where: { id: g.id, campaignId }, data: { locationNumber: g.to } })]),
      ...menhirs.map(m => tx.menhir.update({ where: { id: m.id }, data: { intensity: m.to } })),
      ...characters.map(c => tx.character.update({
        where: { id: c.id },
        data: { health: c.health.to, terror: c.terror.to, energy: c.energy.to, ...(c.movedTo !== null ? { locationNumber: c.movedTo } : {}) }
      })),
      // Nouveau jour : ceux qui avaient passé peuvent de nouveau agir
      tx.character.updateMany({ where: { campaignId, passed: true }, data: { passed: false } })
    ]
    for (const write of writes) await write
  }
  // Ne rappeler que ce que l'appli n'a pas fait elle-même
  const reminders = DAWN_REMINDERS.filter((_, i) => !(i === 0 && dialsOn) && !(i === 1 && guardianOn))
  return { applied: !dryRun, menhirs, characters, timeDials, freedActions, guardians, noMenhirLeft: lit.size === 0, reminders }
}
