// Le nom sous lequel on connaît quelqu'un : son PRÉNOM (même règle que DndNuxt).
// Sans dépendance : le serveur et le navigateur l'importent tel quel.
export interface NameParts {
  givenName?: unknown // `given_name` du jeton
  fullName?: unknown // `name` : « Prénom Nom »
  username?: unknown // pseudo de connexion, dernier recours
}

const clean = (value: unknown): string => String(value ?? '').trim()

export function pickDisplayName(parts: NameParts): string {
  const given = clean(parts.givenName)
  if (given) return given
  const full = clean(parts.fullName)
  if (full) {
    const first = full.split(/\s+/)[0]
    if (first) return first
  }
  return clean(parts.username) || 'Utilisateur'
}
