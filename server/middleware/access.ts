import { hasAccess } from '~/server/utils/access'

// Tout ce qui porte des données (API, contenu du jeu, temps réel) exige l'accès.
// Les pages elles-mêmes restent servies : elles ne contiennent aucune donnée,
// et c'est le navigateur qui renvoie vers /login.
export default defineEventHandler((event) => {
  const path = event.path || ''
  const guarded = (path.startsWith('/api/') && !path.startsWith('/api/access'))
    || path.startsWith('/content/')
    || path.startsWith('/_ws/')
  if (guarded && !hasAccess(getHeader(event, 'cookie'))) {
    throw createError({ statusCode: 401, statusMessage: 'Mot de passe requis' })
  }
})
