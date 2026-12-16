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

// Renvoi écrit dans une fiche de lieu : « allez à l'entrée 734 du Livre des Secrets », « … de ce lieu ».
// Il devient un bouton (souligné, encadré, flèche ↗ devant : jamais la couleur seule) que la fiche écoute
// par délégation de clic, voir gameLinkFromClick. Le numéro et la destination viennent du motif, pas du texte libre.
const LINK_STYLE = 'display:inline-flex;align-items:center;gap:0.3em;min-height:44px;padding:0 0.6em;margin:0.15em 0;border:1px solid currentColor;border-radius:0.5em;background:rgba(0,0,0,0.25);font:inherit;font-weight:600;color:inherit;text-decoration:underline;text-underline-offset:0.2em;cursor:pointer;text-align:left'
const LINK_RE = /([Aa]llez à l(?:’|')entrée )<b>(\d+)<\/b>( du Livre des Secrets| de ce lieu)/g
function linkEntries(html: string): string {
  return html.replace(LINK_RE, (_, before: string, number: string, where: string) =>
    `<button type="button" class="game-link" data-entry="${number}" data-book="${where.includes('Livre') ? '1' : '0'}" style="${LINK_STYLE}" title="Ouvrir cette entrée"><span aria-hidden="true">↗</span><span>${before}<b>${number}</b>${where}</span></button>`)
}

// Clic dans un texte rendu avec links : l'entrée visée, ou rien si le clic est ailleurs
export function gameLinkFromClick(event: Event): { number: number; book: boolean } | null {
  const el = (event.target as HTMLElement | null)?.closest?.('[data-entry]') as HTMLElement | null
  const number = parseInt(el?.dataset.entry ?? '')
  return el && !isNaN(number) ? { number, book: el.dataset.book === '1' } : null
}

export function renderGameText(text: string | null | undefined, names?: NameHighlight[], options?: { links?: boolean }): string {
  if (!text) return ''
  let html = renderMarkup(names?.length || options?.links ? text.normalize('NFC') : text)
  if (options?.links) html = linkEntries(html)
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
const ORDINALS: Record<number, string> = {
  2: 'deuxième', 3: 'troisième', 4: 'quatrième', 5: 'cinquième', 6: 'sixième', 7: 'septième', 8: 'huitième',
  9: 'neuvième', 10: 'dixième', 11: 'onzième', 12: 'douzième', 13: 'treizième', 14: 'quatorzième', 15: 'quinzième',
  16: 'seizième', 17: 'dix-septième', 18: 'dix-huitième', 19: 'dix-neuvième', 20: 'vingtième'
}
export function speakableGameText(text: string | null | undefined): string {
  if (!text) return ''
  return text
    .replace(/<cb?>([^<]*)<\/cb?>/g, (_, word: string) => SPOKEN_ABBR[word.trim().toLowerCase().replace(/\.$/, '')] ?? word)
    .replace(/<\/?[a-z]+>/gi, '')
    .replace(/@(\w+)@/g, (_, name: string) => ` ${SPOKEN[name.toLowerCase()] ?? TOKENS[name.toLowerCase()] ?? name} `)
    .replace(/↑/g, ' plus ').replace(/↓/g, ' moins ')
    // « 1re partie », « 3e partie » : dits en toutes lettres, certaines voix épellent sinon
    .replace(/\b1(re|er)\b/g, (_, end: string) => end === 're' ? 'première' : 'premier')
    .replace(/\b(\d{1,2})e\b/g, (all: string, n: string) => ORDINALS[parseInt(n)] ?? all)
    .replace(/\n+/g, '. ')
    .replace(/\.\s*\./g, '.').replace(/([!?…:;»])\s*\./g, '$1')
    .replace(/[ \t]+/g, ' ').replace(/ ([.,])/g, '$1')
    .trim()
}
