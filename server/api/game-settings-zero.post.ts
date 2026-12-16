import prisma from '~/server/utils/prisma'
import { requireGame } from '~/server/utils/gameLocations'

// « Repartir de zéro » pour les recouvrements mesurés d'un jeu, sans rien perdre :
//  - { game, action: 'reset' }   : met les mesures de côté dans une ligne de sauvegarde (`<jeu>#measured-backup`)
//                                  puis vide les mesures du jeu. Refusé si une sauvegarde existe déjà.
//  - { game, action: 'restore' } : remet exactement les mesures (et la marge) de la sauvegarde, puis supprime celle-ci.
//                                  Les réglages faits depuis le départ de zéro sont remplacés.
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const game = requireGame(body?.game)
  const action = body?.action
  const backupKey = `${game}#measured-backup`
  const backup = await prisma.gameSetting.findUnique({ where: { game: backupKey } })

  if (action === 'reset') {
    if (backup) throw createError({ statusCode: 409, statusMessage: 'Une sauvegarde des mesures existe déjà : restaurez-la d’abord' })
    const stored = await prisma.gameSetting.findUnique({ where: { game } })
    const overlaps = (stored?.overlaps ?? {}) as object
    if (!Object.keys(overlaps).length) throw createError({ statusCode: 400, statusMessage: 'Ce jeu n’a aucune mesure à mettre de côté' })
    await prisma.$transaction([
      prisma.gameSetting.create({ data: { game: backupKey, cardBleed: stored?.cardBleed ?? null, overlaps } }),
      prisma.gameSetting.update({ where: { game }, data: { overlaps: {} } })
    ])
    return { ok: true, hasMeasuredBackup: true }
  }
  if (action === 'restore') {
    if (!backup) throw createError({ statusCode: 404, statusMessage: 'Aucune sauvegarde des mesures pour ce jeu' })
    await prisma.$transaction([
      prisma.gameSetting.upsert({
        where: { game },
        create: { game, cardBleed: backup.cardBleed, overlaps: (backup.overlaps ?? {}) as object },
        update: { cardBleed: backup.cardBleed, overlaps: (backup.overlaps ?? {}) as object }
      }),
      prisma.gameSetting.delete({ where: { game: backupKey } })
    ])
    return { ok: true, hasMeasuredBackup: false }
  }
  throw createError({ statusCode: 400, statusMessage: 'Action inconnue' })
})
