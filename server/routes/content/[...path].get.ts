import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'

// Illustrations du jeu, servies depuis CONTENT_DIR/images (hors dépôt).
// Protégé comme l'API par server/middleware/access.ts.
// Seules formes acceptées : /content/<jeu>/<numéro>.jpg, <numéro>.thumb.jpg et v<verset>.jpg,
// /content/aides/<nom>.jpg pour les cartes Référence (utils/helpCards.ts),
// et /content/icones/<nom>.png pour les icônes du jeu (utils/gameIcons.ts)
const SHAPE = /^((([a-z0-9-]+)\/(\d+(\.thumb)?|v\d+)|aides\/[a-z]+(-[a-z]+)*)\.jpg|icones\/[a-z0-9]+\.png)$/

export default defineEventHandler(async (event) => {
  const dir = process.env.CONTENT_DIR
  const path = getRouterParam(event, 'path') || ''
  if (!dir || !SHAPE.test(path)) {
    throw createError({ statusCode: 404, statusMessage: 'Image introuvable' })
  }
  const file = join(dir, 'images', path)
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) {
    throw createError({ statusCode: 404, statusMessage: 'Image introuvable' })
  }
  setHeader(event, 'Content-Type', path.endsWith('.png') ? 'image/png' : 'image/jpeg')
  setHeader(event, 'Content-Length', info.size)
  setHeader(event, 'Cache-Control', 'private, max-age=2592000')
  return sendStream(event, createReadStream(file))
})
