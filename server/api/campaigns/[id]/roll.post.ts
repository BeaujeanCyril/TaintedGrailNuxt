import { randomInt } from 'node:crypto'
import prisma from '~/server/utils/prisma'
import { broadcast } from '~/server/utils/wsHub'
import { rollGuardianDie } from '~/utils/rules/day'
import { TRAITS, type TraitKey } from '~/utils/games'
import { bandOf, diceBonus, diceBonusLabel } from '~/utils/dice'
import { CAMPAIGN_CHANGE_ID, type HistoryChange } from '~/utils/history'

// Lancer montré à toute la table : { kind: 'token' | 'd6' | 'guardian' }. Le jeton a une face Graal et une face
// Crâne ; 'guardian' est le dé Gardien (N, E, S, W, X, face blanche), pour un gardien que l'appli ne suit pas.
// Un D6 peut s'ajouter une caractéristique, comme le demande souvent le journal : { trait, who } où who est
// 'best' (le meilleur des personnages de la campagne) ou l'id d'un personnage. Le serveur lit la valeur.
// Jet demandé par un verset : { traits: [...] (leur somme), mult, half, extra (ajustement à la main), context }.
// Avec un « context » (lieu, entrée), le jet est inscrit dans l'historique (qui, dé, ajout, total, issue) et peut s'y annuler.
// Avec « fixed », c'est un vrai dé lancé à la main : le résultat est pris tel quel, il n'est pas montré à la table.
// Sans « context », rien n'est enregistré et rien ne change dans la partie : le résultat part seulement sur tous les écrans.
const FACES = ['grail', 'skull']
export default defineEventHandler(async (event) => {
  const campaignId = parseInt(getRouterParam(event, 'id') || '')
  const body = (await readBody(event)) ?? {}
  const { kind, trait, who, fixed, context } = body
  if (isNaN(campaignId) || !['token', 'd6', 'guardian'].includes(kind)) throw createError({ statusCode: 400, statusMessage: 'Lancer invalide' })
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId }, select: { id: true, characters: true } })
  if (!campaign) throw createError({ statusCode: 404, statusMessage: 'Campagne non trouvée' })
  const valueOf = (c: typeof campaign.characters[number], key: TraitKey) => (c as unknown as Record<TraitKey, number>)[key] ?? 0
  // Caractéristiques ajoutées au D6 (une seule par l'ancien champ « trait », plusieurs par « traits »)
  const keys: TraitKey[] = (Array.isArray(body.traits) ? body.traits : trait !== undefined && trait !== null ? [trait] : []).slice(0, 3)
  for (const k of keys) if (!TRAITS.some(t => t.key === k)) throw createError({ statusCode: 400, statusMessage: 'Caractéristique inconnue' })
  const mult = Number.isInteger(body.mult) && body.mult >= 1 && body.mult <= 10 ? body.mult : 1
  const half = body.half === true
  const extra = Number.isInteger(body.extra) && body.extra >= -20 && body.extra <= 20 ? body.extra : 0
  let bonus: { trait: string; label: string; value: number; name: string; best: boolean } | null = null
  if (kind === 'd6' && (keys.length || extra)) {
    let name = 'Table'
    let value = 0
    let label = ''
    let best = false
    if (keys.length) {
      const pool = who === 'best' ? campaign.characters : campaign.characters.filter(c => c.id === who)
      if (!pool.length) throw createError({ statusCode: 400, statusMessage: 'Indiquez quel personnage ajoute sa caractéristique' })
      const score = (c: typeof pool[number]) => diceBonus({ traits: keys, either: false, mult, half }, Object.fromEntries(keys.map(k => [k, valueOf(c, k)]))).value
      const top = pool.reduce((a, b) => (score(b) > score(a) ? b : a))
      value = score(top)
      label = diceBonusLabel({ traits: keys, either: false, mult, half })
      name = top.characterType
      best = who === 'best'
    }
    if (extra) { value += extra; label = label ? `${label} ${extra > 0 ? '+' : '−'} ${Math.abs(extra)} (ajustement)` : 'ajustement à la main' }
    bonus = { trait: keys.join('+') || 'extra', label, value, name, best }
  }
  // Un vrai dé (ou un vrai jeton) lancé à la main
  const manual = fixed !== undefined && fixed !== null
  if (manual && !(kind === 'd6' ? Number.isInteger(fixed) && fixed >= 1 && fixed <= 6 : kind === 'token' && FACES.includes(fixed))) throw createError({ statusCode: 400, statusMessage: 'Résultat invalide' })
  const result = manual ? fixed : kind === 'token' ? (randomInt(2) === 0 ? 'grail' : 'skull') : kind === 'guardian' ? rollGuardianDie(n => randomInt(n)) : randomInt(1, 7)
  // id : pour qu'un écran n'affiche pas deux fois le lancer qu'il vient de demander
  const roll = { id: `${Date.now()}-${randomInt(1_000_000)}`, kind, result, ...(bonus ? { bonus, total: (result as number) + bonus.value } : {}) }
  if (!manual) broadcast(campaignId, { type: 'roll', data: roll })
  // Inscrit dans l'historique quand le jet vient d'un verset
  if (context && typeof context === 'object' && (kind === 'd6' || kind === 'token')) {
    try {
      const total = kind === 'd6' ? (result as number) + (bonus?.value ?? 0) : null
      const place = `lieu ${Number(context.location) || '?'}${context.verse ? `, entrée ${Number(context.verse)}` : ''}`
      // Les tranches écrites dans le verset (envoyées par l'écran) : le serveur dit lui-même laquelle correspond
      const int = (n: unknown) => (Number.isInteger(n) ? (n as number) : null)
      const bands = (Array.isArray(context.bands) ? context.bands.slice(0, 12) : []).map((b: Record<string, unknown>) => ({
        element: 0, outcome: null, label: String(b?.label ?? '').slice(0, 40), min: int(b?.min), max: int(b?.max),
        face: (FACES.includes(b?.face as string) ? b.face : null) as 'grail' | 'skull' | null, rest: b?.rest === true
      }))
      const band = bandOf({ kind, bands }, { total, face: kind === 'token' ? (result as 'grail' | 'skull') : null })?.label ?? null
      const change = {
        id: CAMPAIGN_CHANGE_ID, name: bonus?.name ?? 'Table', stat: 'roll', from: null, to: total,
        roll: { kind, die: kind === 'd6' ? result as number : null, face: kind === 'token' ? result as string : null, bonus: bonus?.value ?? 0, bonusLabel: bonus?.label ?? '', total, roller: bonus && bonus.name !== 'Table' ? bonus.name : null, band, place, manual }
      } satisfies HistoryChange
      await prisma.campaignEvent.create({ data: { campaignId, label: kind === 'token' ? `Cadran (${place})` : `Jet de dé (${place})`, changes: [change] as any } })
      broadcast(campaignId, { type: 'history.updated', data: {} })
    } catch (e) {
      console.error('Historique du jet :', e)
    }
  }
  return roll
})
