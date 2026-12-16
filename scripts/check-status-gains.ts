// Passe tous les versets des 4 boîtes par findStatusGains, comme le lecteur le fait : combien de boutons par catégorie.
// Usage : npx tsx scripts/check-status-gains.ts <verses_db.json> <statuts_db.json>
import { readFileSync } from 'node:fs'
import { findStatusGains, findOutcomeGains, isContinueText, gainLabel } from '../utils/rules/statusGains'
import { getGame } from '../utils/games'
const [vf, sf] = process.argv.slice(2)
const verses = JSON.parse(readFileSync(vf, 'utf8'))
const sts = JSON.parse(readFileSync(sf, 'utf8'))
const count: Record<string, number> = {}
const samples: Record<string, string[]> = {}
const out: any[] = []
for (const game of ['tg-chute-avalon', 'tg-age-legendes', 'tg-dernier-chevalier', 'tg-mort-rouge']) {
  const def = getGame(game as any)
  const holdings: any = {
    statuses: sts.filter((s: any) => s.game === game).map((s: any, i: number) => ({ id: i + 1, name: s.name, checkboxCount: s.n, checked: [] })),
    secrets: [], statusAliases: def.statusAliases, verdicts: true
  }
  for (const v of verses.filter((x: any) => x.game === game)) {
    const body = v.elements.filter((e: any) => e.type === 0 && e.text)
    const bodyText = body.map((e: any) => e.text).join('\n')
    const push = (cat: string, g: any[], text: string) => {
      for (const x of g) {
        count[cat] = (count[cat] ?? 0) + 1
        ;(samples[cat] ??= []).push(`${game.slice(3, 9)} ${v.loc}/${v.verse}: ${gainLabel(x)} <- ${text.replace(/<[^>]+>/g, '').replace(/\s+/g,' ').slice(0, 400)}`)
        out.push({ game, loc: v.loc, verse: v.verse, cat, label: gainLabel(x) })
      }
    }
    // sure = bouton « Cocher » ; sinon « Cocher quand même » (condition que l'appli ne tranche pas)
    const cat = (base: string, x: any) => (x.sure ? base : `${base}~`)
    const pushG = (base: string, g: any[], text: string) => { for (const x of g) push(cat(base, x), [x], text) }
    body.forEach((e: any, i: number) => pushG('A1', findStatusGains(e.text, holdings, body.slice(0, i).map((b: any) => b.text).join('\n')), e.text))
    v.elements.filter((e: any) => e.type === -1 && e.text).forEach((e: any) => pushG('A1', findStatusGains(e.text, holdings, bodyText), e.text))
    for (const e of v.elements) for (const o of e.outcomes) {
      if (!o.res) continue
      const cont = isContinueText(e.text)
      const req = o.req || (e.type === 1 && e.outcomes.length === 1 && !cont ? e.text : null)
      const base = req ? 'B2' : cont ? 'A2' : 'B1'
      pushG(base, findOutcomeGains(o.res, req, cont || e.type === 2, holdings, v.loc, `${bodyText}\n${e.text ?? ''}\n${o.req ?? ''}`), o.res)
    }
  }
}
console.log(count)
if (process.env.GREP) { for (const k of Object.keys(samples)) samples[k].filter(x => new RegExp(process.env.GREP!, 'i').test(x)).forEach(x => console.log(k, x)); process.exit(0) }
for (const k of Object.keys(samples)) { console.log('--', k); samples[k].filter((_, i) => i % Math.ceil(samples[k].length / 12) === 0).forEach(s => console.log(s)) }
import { writeFileSync } from 'node:fs'
writeFileSync(process.env.OUT ?? 'check-out.json', JSON.stringify(out))
