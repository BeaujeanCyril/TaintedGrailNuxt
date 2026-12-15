import { characterSupport, findCharacter, findSupport, MIN_CHARACTERS, MAX_CHARACTERS, TRAITS, type GameDef, type TeamSlot } from '~/utils/games'
import { tracksOf } from '~/utils/rules/day'

export interface CharacterInput {
  characterType: string
  playerName: string
  support?: string | null // plateau choisi, pour un personnage qui n'en a pas à lui
}

// Valide une liste de personnages pour un jeu et renvoie les données à créer.
// `existing` = personnages déjà présents dans la campagne.
export function validateCharacters(game: GameDef, inputs: CharacterInput[], existing: TeamSlot[] = []) {
  const seen = new Set(existing.map(e => e.characterType))
  const supports = new Map<string, string>() // support -> personnage qui l'occupe
  for (const e of existing) {
    const s = characterSupport(game, e)
    if (s) supports.set(s.id, e.characterType)
  }
  return inputs.map((input) => {
    const name = typeof input?.characterType === 'string' ? input.characterType : ''
    const def = findCharacter(game, name)
    if (!def) {
      throw createError({
        statusCode: 400,
        statusMessage: `Personnage inconnu pour ${game.short} : ${name || '(vide)'}`
      })
    }
    if (seen.has(def.name)) {
      throw createError({ statusCode: 400, statusMessage: `${def.name} est déjà dans cette campagne` })
    }
    seen.add(def.name)
    // Un personnage sans plateau à lui prend celui qu'on lui choisit
    let support = findSupport(def.support)
    if (def.anySupport) {
      support = findSupport(typeof input.support === 'string' ? input.support : undefined)
      if (!support) {
        throw createError({ statusCode: 400, statusMessage: `Choisissez le plateau de ${def.name}` })
      }
    }
    if (support) {
      const holder = supports.get(support.id)
      if (holder) {
        throw createError({
          statusCode: 400,
          statusMessage: `${def.name} et ${holder} se jouent sur le même support (${support.label}) : un seul des deux par équipe`
        })
      }
      supports.set(support.id, def.name)
    }
    const playerName = typeof input.playerName === 'string' ? input.playerName.trim() : ''
    if (!playerName) {
      throw createError({ statusCode: 400, statusMessage: `Le prénom du joueur de ${def.name} est requis` })
    }
    return {
      characterType: def.name,
      playerName,
      // Plateau et pistes figés ici : l'administration ne changera plus ce personnage
      support: support?.id ?? null,
      tracks: support ? tracksOf(support) : undefined,
      energy: (def.anySupport ? support!.energy : def.energy) ?? 0,
      health: (def.anySupport ? support!.health : def.health) ?? 0,
      terror: support?.terror ?? 0,
      // Ressources et caractéristiques de départ propres au personnage
      ...def.start,
      ...Object.fromEntries(TRAITS.map(t => [t.key, def.traits?.[t.key] ?? 0]))
    }
  })
}

export function assertTeamSize(count: number) {
  if (count < MIN_CHARACTERS || count > MAX_CHARACTERS) {
    throw createError({
      statusCode: 400,
      statusMessage: `Une équipe compte de ${MIN_CHARACTERS} à ${MAX_CHARACTERS} personnages`
    })
  }
}
