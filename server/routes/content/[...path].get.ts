import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'

// Illustrations du jeu, servies depuis CONTENT_DIR/images (hors dépôt).
// Protégé comme l'API par server/middleware/access.ts.
// Seule forme acceptée : /content/<jeu>/<numéro>.jpg ou .thumb.jpg
const SHAPE = /^([a-z0-9-]+)\/(\d+)(\.thumb)?\.jpg$/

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
  setHeader(event, 'Content-Type', 'image/jpeg')
  setHeader(event, 'Content-Length', info.size)
  setHeader(event, 'Cache-Control', 'private, max-age=2592000')
  return sendStream(event, createReadStream(file))
})
