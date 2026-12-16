// Caractéristiques : pour chacune, quels personnages ont la valeur la plus haute du groupe.
// Règles : rien n'est mis en avant s'il n'y a qu'un personnage, si le maximum est 0, ou si tous ont la même valeur
// (rien ne se distingue). Si plusieurs personnages partagent le maximum, chacun d'eux le porte.
export function traitLeaders<K extends string>(
  characters: ({ id: number } & Partial<Record<K, number>>)[],
  keys: readonly K[]
): Record<K, Set<number>> {
  const out = {} as Record<K, Set<number>>
  for (const k of keys) {
    const ids = new Set<number>()
    if (characters.length > 1) {
      const values = characters.map(c => c[k] ?? 0)
      const max = Math.max(...values)
      if (max > 0 && values.some(v => v !== max)) characters.forEach((c, i) => { if (values[i] === max) ids.add(c.id) })
    }
    out[k] = ids
  }
  return out
}
