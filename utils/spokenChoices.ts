// La liste des choix d'un verset, dite à voix haute. Les choix que les verdicts jugent impossibles pour l'instant
// ne sont pas lus (réglage « Ne lire que les choix disponibles ») : on le dit en une phrase, sans le motif, qui reste
// à l'écran. Un choix « à vérifier » est lu comme les autres : dans le doute, rien n'est retiré. Le texte du jeu,
// lui, reste entièrement affiché : seule la voix est filtrée.

export type ChoiceState = 'ok' | 'ko' | 'unknown' | null

export interface SpokenChoice {
  label: string // intitulé dit (déjà sans balises)
  reqs: string[] // prérequis dits (déjà sans balises, en minuscules)
  state: ChoiceState // verdict du choix ; null = pas de verdict
}

// Un choix peut avoir plusieurs issues : il est disponible dès que l'une l'est, impossible seulement si toutes le sont
export function choiceState(states: (ChoiceState | undefined)[]): ChoiceState {
  const found = states.filter((s): s is 'ok' | 'ko' | 'unknown' => !!s)
  if (!found.length) return null
  if (found.includes('ok')) return 'ok'
  if (found.includes('unknown')) return 'unknown'
  return 'ko'
}

export function spokenChoicesSentence(choices: SpokenChoice[], opts: { readReqs: boolean; onlyAvailable: boolean }): string {
  const items: string[] = []
  let hidden = 0
  for (const c of choices) {
    if (opts.onlyAvailable && c.state === 'ko') { hidden++; continue }
    // Un prérequis déjà rempli (✓) n'est pas redit ; sans intitulé, il est tout ce qui nomme le choix : toujours dit
    const sayReqs = !c.label || (opts.readReqs && c.state !== 'ok')
    const item = [c.label, ...(sayReqs ? c.reqs : [])].filter(Boolean).join(', ')
    if (item) items.push(item)
  }
  if (!items.length) return hidden ? 'Aucun choix n\'est disponible pour l\'instant.' : ''
  const list = items.length === 1 ? `Un seul choix s'offre à vous : ${items[0]}.` : `Différents choix s'offrent à vous. Vous pouvez : ${items.join(', ou ')}.`
  if (!hidden) return list
  return `${list} ${hidden === 1 ? 'Un autre choix n\'est pas disponible pour l\'instant.' : `${hidden} autres choix ne sont pas disponibles pour l'instant.`}`
}
