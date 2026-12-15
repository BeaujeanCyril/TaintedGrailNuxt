import { findCharacter, findSupport, MIN_CHARACTERS, MAX_CHARACTERS, TRAITS, type GameDef } from '~/utils/games'

export interface CharacterInput {
  characterType: string
  playerName: string
}

// Valide une liste de personnages pour un jeu et renvoie les données à créer.
// `existing` = noms déjà présents dans la campagne.
export function validateCharacters(game: GameDef, inputs: CharacterInput[], existing: string[] = []) {
  const seen = new Set(existing)
  const supports = new Map<string, string>() // support -> personnage qui l'occupe
  for (const name of existing) {
    const s = findCharacter(game, name)?.support
    if (s) supports.set(s, name)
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
    if (def.support) {
      const holder = supports.get(def.support)
      if (holder) {
        throw createError({
          statusCode: 400,
          statusMessage: `${def.name} et ${holder} se jouent sur le même support (${findSupport(def.support)?.label}) : un seul des deux par équipe`
        })
      }
      supports.set(def.support, def.name)
    }
    const playerName = typeof input.playerName === 'string' ? input.playerName.trim() : ''
    if (!playerName) {
      throw createError({ statusCode: 400, statusMessage: `Le prénom du joueur de ${def.name} est requis` })
    }
    return {
      characterType: def.name,
      playerName,
      energy: def.energy ?? 0,
      health: def.health ?? 0,
      terror: findSupport(def.support)?.terror ?? 0,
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
