import { randomInt } from 'node:crypto'
import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { rollGuardianDie } from '~/utils/rules/day'
import { TRAITS, type TraitKey } from '~/utils/games'

// Lancer montré à toute la table : { kind: 'token' | 'd6' | 'guardian' }. Le jeton a une face Graal et une face
// Crâne ; 'guardian' est le dé Gardien (N, E, S, W, X, face blanche), pour un gardien que l'appli ne suit pas.
// Un D6 peut s'ajouter une caractéristique, comme le demande souvent le journal : { trait, who } où who est
// 'best' (le meilleur des personnages de la campagne) ou l'id d'un personnage. Le serveur lit la valeur.
// Rien n'est enregistré et rien ne change dans la partie : le résultat part seulement sur tous les écrans.
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const { kind, trait, who } = (await readBody(event)) ?? {}
  if (isNaN(campaignId) || !['token', 'd6', 'guardian'].includes(kind)) throw createError({ statusCode: 400, statusMessage: 'Lancer invalide' })
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true, characters: true } })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  // Caractéristique ajoutée au D6
  let bonus: { trait: string; label: string; value: number; name: string; best: boolean } | null = null
  if (kind === 'd6' && trait !== undefined && trait !== null) {
    const def = TRAITS.find(t => t.key === trait)
    if (!def) throw createError({ statusCode: 400, statusMessage: 'Caractéristique inconnue' })
    const value = (c: typeof campaign.characters[number]) => (c as unknown as Record<TraitKey, number>)[def.key] ?? 0
    const pool = who === 'best' ? campaign.characters : campaign.characters.filter(c => c.id === who)
    if (!pool.length) throw createError({ statusCode: 400, statusMessage: 'Indiquez quel personnage ajoute sa caractéristique' })
    const top = pool.reduce((a, b) => (value(b) > value(a) ? b : a))
    bonus = { trait: def.key, label: def.label, value: value(top), name: top.characterType, best: who === 'best' }
  }
  const result = kind === 'token' ? (randomInt(2) === 0 ? 'grail' : 'skull') : kind === 'guardian' ? rollGuardianDie(n => randomInt(n)) : randomInt(1, 7)
  // id : pour qu'un écran n'affiche pas deux fois le lancer qu'il vient de demander
  const roll = { id: `${Date.now()}-${randomInt(1_000_000)}`, kind, result, ...(bonus ? { bonus, total: (result as number) + bonus.value } : {}) }
  broadcast(campaignId, { type: 'roll', data: roll })
  return roll
})
