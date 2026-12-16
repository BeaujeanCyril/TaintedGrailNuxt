import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import { pickDisplayName } from '~/utils/displayName'

// Vérification des jetons Keycloak (compte Cyrion Games). Même serveur et même royaume que les autres apps.
export const APP_ROLE = 'taintedgrail.access'

const keycloakUrl = () => process.env.KEYCLOAK_URL || 'https://auth.cyriongames.fr'
const keycloakRealm = () => process.env.KEYCLOAK_REALM || 'cyriongames'

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null
let jwksUrl = ''
function getJwks() {
  const url = `${keycloakUrl()}/realms/${keycloakRealm()}/protocol/openid-connect/certs`
  if (!jwks || jwksUrl !== url) {
    jwks = createRemoteJWKSet(new URL(url))
    jwksUrl = url
  }
  return jwks
}

interface Claims extends JWTPayload {
  preferred_username?: string
  given_name?: string
  name?: string
  realm_access?: { roles?: string[] }
}

// Renvoie l'identité si le jeton est valide (signature, émetteur, échéance) ET porte le rôle
// `taintedgrail.access` ou `superadmin`. Sinon : 401 (jeton invalide) ou 403 (pas de rôle).
export async function verifyKeycloakToken(token: string): Promise<{ sub: string; name: string }> {
  let claims: Claims
  try {
    const { payload } = await jwtVerify(token, getJwks(), { issuer: `${keycloakUrl()}/realms/${keycloakRealm()}` })
    claims = payload as Claims
  } catch {
    throw createError({ statusCode: 401, statusMessage: 'Session expirée ou jeton invalide' })
  }
  const roles = claims.realm_access?.roles || []
  if (!claims.sub || (!roles.includes('superadmin') && !roles.includes(APP_ROLE))) {
    throw createError({ statusCode: 403, statusMessage: "Votre compte n'a pas accès à Tainted Grail" })
  }
  return {
    sub: claims.sub,
    name: pickDisplayName({ givenName: claims.given_name, fullName: claims.name, username: claims.preferred_username })
  }
}
