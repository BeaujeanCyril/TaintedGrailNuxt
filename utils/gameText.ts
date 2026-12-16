// Textes du jeu : ils portent un balisage maison (<b>, <i>, <cb>Rich</cb>, @Energy@).
// renderGameText le traduit en HTML sûr : tout est échappé, seules ces balises revivent.

import { gameIcon, gameIconUrl } from '~/utils/gameIcons'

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
    // Le symbole officiel quand on l'a, toujours suivi de son nom en toutes lettres
    .replace(/@(\w+)@/g, (_, name: string) => {
      const label = TOKENS[name.toLowerCase()] ?? escapeHtml(name)
      const icon = gameIcon(name)
      const img = icon ? `<img src="${gameIconUrl(icon)}" alt="" style="display:inline-block;height:1.25em;width:1.25em;object-fit:contain;vertical-align:-0.25em;margin-right:0.2em" onerror="this.remove()">` : ''
      return `<span class="game-token">${img}${label}</span>`
    })
    .replace(/\n/g, '<br>')
}

// Le même texte, à dire à voix haute : sans balises, les symboles remplacés par leur nom
const SPOKEN: Record<string, string> = { arrowup: 'plus', arrowdown: 'moins', rep: 'Réputation' }
const SPOKEN_ABBR: Record<string, string> = { rich: 'Richesse', nour: 'Nourriture', rep: 'Réputation', exp: 'Expérience', mag: 'Magie' }
export function speakableGameText(text: string | null | undefined): string {
  if (!text) return ''
  return text
    .replace(/<cb?>([^<]*)<\/cb?>/g, (_, word: string) => SPOKEN_ABBR[word.trim().toLowerCase().replace(/\.$/, '')] ?? word)
    .replace(/<\/?[a-z]+>/gi, '')
    .replace(/@(\w+)@/g, (_, name: string) => ` ${SPOKEN[name.toLowerCase()] ?? TOKENS[name.toLowerCase()] ?? name} `)
    .replace(/↑/g, ' plus ').replace(/↓/g, ' moins ')
    .replace(/\n+/g, '. ')
    .replace(/\.\s*\./g, '.').replace(/([!?…:;»])\s*\./g, '$1')
    .replace(/[ \t]+/g, ' ').replace(/ ([.,])/g, '$1')
    .trim()
}
