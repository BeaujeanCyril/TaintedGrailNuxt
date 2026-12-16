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

// Nom d'un personnage de la campagne à mettre en avant, avec les classes Tailwind de sa couleur
export interface NameHighlight {
  name: string
  color: string
}

// Le nom devient une étiquette : fond à la couleur du personnage, mais aussi gras, cadre clair et ▸ devant,
// pour qu'on le repère sans compter sur la couleur. Le nom est cherché tel qu'il s'écrit (ou tout en
// capitales), en mot entier : « Larve » est un personnage, « larve » reste un mot ordinaire.
const NAME_STYLE = 'display:inline-block;padding:0 0.4em;border-radius:0.4em;border:1px solid rgba(255,255,255,0.75);color:#fff;font-weight:700;font-style:normal;line-height:1.35;white-space:nowrap'
function highlightNames(html: string, names: NameHighlight[]): string {
  const known = new Map<string, string>()
  for (const n of names) {
    const name = escapeHtml(n.name.normalize('NFC').trim())
    if (!name || !/^[a-z0-9 -]+$/.test(n.color)) continue
    known.set(name, n.color)
    known.set(name.toUpperCase(), n.color)
  }
  if (!known.size) return html
  const words = [...known.keys()].sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${words.join('|')})(?![\\p{L}\\p{N}])`, 'gu')
  // Seul le texte est parcouru : les balises déjà produites (images, étiquettes) restent intactes
  return html.split(/(<[^>]*>)/).map(part => part.startsWith('<')
    ? part
    : part.replace(re, (_, before: string, word: string) => `${before}<span class="game-character bg-gradient-to-br ${known.get(word)}" style="${NAME_STYLE}">▸\u00a0${word}</span>`)
  ).join('')
}

export function renderGameText(text: string | null | undefined, names?: NameHighlight[]): string {
  if (!text) return ''
  const html = renderMarkup(names?.length ? text.normalize('NFC') : text)
  return names?.length ? highlightNames(html, names) : html
}

function renderMarkup(text: string): string {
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
