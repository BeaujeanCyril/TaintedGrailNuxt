// Textes du jeu : ils portent un balisage maison (<b>, <i>, <cb>Rich</cb>, @Energy@).
// renderGameText le traduit en HTML sûr : tout est échappé, seules ces balises revivent.

const TOKENS: Record<string, string> = {
  energy: 'Énergie', health: 'Santé', heath: 'Santé', terror: 'Terreur',
  aggression: 'Agression', agression: 'Agression', agrression: 'Agression',
  courage: 'Courage', practicality: 'Pragmatisme', empathy: 'Empathie', empathie: 'Empathie',
  caution: 'Prudence', prudence: 'Prudence', spirituality: 'Spiritualité',
  rep: 'Rép', questtoken: 'pion Quête', army: 'Armée', wyrdness: 'Wyrd', menhir: 'Menhir',
  encounter: 'Rencontre', thunder: 'Éclair', ritual: 'Rituel', draw: 'Piochez',
  lighttt: 'pion Temps clair', darktt: 'pion Temps sombre', clear: 'Vide',
  greenoutcome: 'issue verte', grayoutcome: 'issue grise', redoutcome: 'issue rouge',
  arrowup: '↑', arrowdown: '↓', cube: 'cube', cube2: '2 cubes', cube3: '3 cubes', cube5: '5 cubes',
  woundregular: 'Blessure', woundred: 'Blessure rouge', duration: 'Durée', instant: 'Instantané',
  multi: 'Multiple'
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function renderGameText(text: string | null | undefined): string {
  if (!text) return ''
  return escapeHtml(text.trim())
    .replace(/&lt;(\/?)(b|i)&gt;/g, '<$1$2>')
    .replace(/&lt;cb?&gt;/g, '<span class="game-token">')
    .replace(/&lt;\/cb?&gt;/g, '</span>')
    .replace(/@(\w+)@/g, (_, name: string) =>
      `<span class="game-token">${TOKENS[name.toLowerCase()] ?? escapeHtml(name)}</span>`)
    .replace(/\n/g, '<br>')
}
