import { PrismaClient } from '@prisma/client'
import { REFERENCES } from './references'

const prisma = new PrismaClient()

interface StatusSeed {
  name: string
  checkboxCount: number
  note?: string
  noteAt?: number
  noteBoxes?: string
}

// Statuts de Kings of Ruin
const KINGS_OF_RUIN: StatusSeed[] = [
  { name: 'Abandonnés', checkboxCount: 2 },
  { name: 'Actes notables', checkboxCount: 8 },
  { name: 'Affaires personnelles', checkboxCount: 15 },
  { name: 'Alliance de Sombrebois', checkboxCount: 4 },
  { name: 'Ami de la noblesse', checkboxCount: 5 },
  { name: 'Approvisionnement', checkboxCount: 9 },
  { name: 'Au bout du chemin', checkboxCount: 8 },
  { name: 'Avantage : eau', checkboxCount: 3 },
  { name: 'Avantage : Wyrd', checkboxCount: 3 },
  { name: 'Avenir d\'Avalon', checkboxCount: 11 },
  { name: 'Bâtisseurs de Sorlois', checkboxCount: 4 },
  { name: 'Braises', checkboxCount: 6 },
  { name: 'Bureaucratie', checkboxCount: 5 },
  { name: 'Cartographie du marais', checkboxCount: 5 },
  { name: 'Champion du petit peuple', checkboxCount: 7 },
  { name: 'Chants d\'Avalon', checkboxCount: 3 },
  { name: 'Circuit vénédien', checkboxCount: 10 },
  { name: 'Clés et mots de passe', checkboxCount: 2 },
  { name: 'Cœur de pierre', checkboxCount: 10 },
  { name: 'Compagnons', checkboxCount: 4 },
  { name: 'Conspirations et manigances', checkboxCount: 9 },
  { name: 'Coup du sort', checkboxCount: 4 },
  { name: 'Curiosités', checkboxCount: 10 },
  { name: 'Dette', checkboxCount: 5 },
  { name: 'Échecs du Déchu', checkboxCount: 4 },
  { name: 'Épilogues', checkboxCount: 3 },
  { name: 'Étranges leçons', checkboxCount: 9 },
  { name: 'Faire face à la Ruine', checkboxCount: 4 },
  { name: 'Festivités', checkboxCount: 2 },
  { name: 'Fonte', checkboxCount: 5 },
  { name: 'Fouille', checkboxCount: 9 },
  { name: 'Funérailles royales', checkboxCount: 5 },
  { name: 'Histoires au coin du feu', checkboxCount: 5 },
  { name: 'Indices', checkboxCount: 2 },
  { name: 'Informateur', checkboxCount: 6 },
  { name: 'Insolent', checkboxCount: 5 },
  { name: 'Isolut', checkboxCount: 7 },
  { name: 'Itinéraires bis', checkboxCount: 12 },
  { name: 'Kendrick', checkboxCount: 7 },
  { name: 'Leçons de ruse', checkboxCount: 3 },
  { name: 'Leçons d\'inspiration', checkboxCount: 4 },
  { name: 'Leçons du passé', checkboxCount: 4 },
  { name: 'Liberté', checkboxCount: 8 },
  { name: 'Mains baladeuses', checkboxCount: 8 },
  { name: 'Marchandises étrangères', checkboxCount: 4 },
  { name: 'Messages secrets', checkboxCount: 3 },
  { name: 'Négociateur', checkboxCount: 9 },
  { name: 'Obstacles', checkboxCount: 4 },
  { name: 'Pays interdit', checkboxCount: 8 },
  { name: 'Péchés de l\'Évêque', checkboxCount: 5 },
  { name: 'Petite faveur', checkboxCount: 10 },
  { name: 'Pisteur', checkboxCount: 4 },
  { name: 'Prise de risque', checkboxCount: 7 },
  { name: 'Pressentiment', checkboxCount: 9 },
  { name: 'Queue porte-bonheur', checkboxCount: 5 },
  { name: 'Réaliste', checkboxCount: 4 },
  { name: 'Récolte de Wyrd', checkboxCount: 8 },
  { name: 'Reconstruire Lothian', checkboxCount: 8 },
  { name: 'Remboursement', checkboxCount: 5 },
  { name: 'Rencontres fortuites', checkboxCount: 9 },
  { name: 'Représentations', checkboxCount: 4 },
  { name: 'Révélations du Verre-de-Wyrd', checkboxCount: 11 },
  { name: 'Rues de Sorlois', checkboxCount: 3 },
  { name: 'Rumeurs et ouï-dire', checkboxCount: 7 },
  { name: 'Sécheresse', checkboxCount: 8 },
  { name: 'Secrets de famille', checkboxCount: 10 },
  { name: 'Secrets de l\'Ambre-reine', checkboxCount: 4 },
  { name: 'Stock limité', checkboxCount: 5 },
  { name: 'Suppression', checkboxCount: 6 },
  { name: 'Terreurs et périls', checkboxCount: 10 },
  { name: 'Topographie', checkboxCount: 10 },
  { name: 'Trouvaille', checkboxCount: 11 },
  { name: 'Vérité crue', checkboxCount: 5 },
  { name: 'Vieux dossiers', checkboxCount: 5 },
  { name: 'Voyageurs du passé', checkboxCount: 4 },
]

// Statuts du Dernier chevalier
const DERNIER_CHEVALIER: StatusSeed[] = [
  { name: 'Actes héroïques', checkboxCount: 5 },
  { name: 'Amis', checkboxCount: 8 },
  { name: 'Apprentie perdue', checkboxCount: 3 },
  { name: 'Bénédiction du père de tout', checkboxCount: 1 },
  { name: 'Cachettes secrètes', checkboxCount: 9 },
  { name: 'Cadeau de départ', checkboxCount: 1 },
  { name: 'Cadeaux', checkboxCount: 7 },
  { name: 'Chasseurs du Wyrd vaincus', checkboxCount: 3 },
  { name: 'Cheval de craie', checkboxCount: 5 },
  { name: 'Décision', checkboxCount: 5 },
  { name: 'Déesse rancunière', checkboxCount: 1 },
  { name: 'Désarroi', checkboxCount: 9, note: 'Dès que vous avez 6 parties quelconques de ce statut, allez à l\'entrée 724 du LdS.', noteAt: 6 },
  { name: 'Don des ténèbres', checkboxCount: 1 },
  { name: 'Etrangeté', checkboxCount: 8 },
  { name: 'Héritage', checkboxCount: 17 },
  { name: 'Horreurs', checkboxCount: 9 },
  { name: 'Indices', checkboxCount: 9 },
  { name: 'Initiation', checkboxCount: 5 },
  { name: 'Lapicide', checkboxCount: 4 },
  { name: 'Leçons du passé', checkboxCount: 1 },
  { name: 'Libération', checkboxCount: 7 },
  { name: 'Magie des piliers', checkboxCount: 2 },
  { name: 'Menhir changeant', checkboxCount: 2 },
  { name: 'Meurtre', checkboxCount: 1 },
  { name: 'Missions', checkboxCount: 9 },
  { name: 'Moyen de survie', checkboxCount: 9 },
  { name: 'Mystères et visions', checkboxCount: 9 },
  { name: 'Passé', checkboxCount: 3 },
  { name: 'Protecteur', checkboxCount: 3 },
  { name: 'Ravitaillement nécessaire', checkboxCount: 4 },
  { name: 'Rencontre sauvage', checkboxCount: 9 },
  { name: 'Retraçage', checkboxCount: 4 },
  { name: 'Richesse du passé', checkboxCount: 8 },
  { name: 'Sanctuaire divisé', checkboxCount: 7 },
  { name: 'Sauvé par la déesse', checkboxCount: 1 },
  { name: 'Secrets de la forêt', checkboxCount: 7 },
  { name: 'Temps', checkboxCount: 1 },
  { name: 'Ténèbres', checkboxCount: 8 },
  { name: 'Trésors perdus', checkboxCount: 9 },
  { name: 'Tuathan', checkboxCount: 1 },
  { name: 'Vérité', checkboxCount: 4 },
]

// Statuts de La chute d'Avalon (feuille « Chute de la Chevalerie »)
const CHUTE_AVALON: StatusSeed[] = [
  { name: 'Abandonnés', checkboxCount: 9 },
  { name: 'Abri de la Tempête', checkboxCount: 1 },
  { name: 'Aider les Chevaliers', checkboxCount: 4 },
  { name: 'Alliés d\'Avalon', checkboxCount: 5 },
  { name: 'Appel de l\'Au-delà', checkboxCount: 1 },
  { name: 'Au Bout du Chemin', checkboxCount: 1 },
  { name: 'Biens Précieux', checkboxCount: 1 },
  { name: 'Bûcher Glacial', checkboxCount: 1 },
  { name: 'Champion du Peuple', checkboxCount: 1 },
  { name: 'Chant du Deuil', checkboxCount: 2 },
  { name: 'Charognard', checkboxCount: 1 },
  { name: 'Chaudron Noir', checkboxCount: 3 },
  { name: 'Chute de la Chevalerie', checkboxCount: 8, note: 'Dès que vous avez 6 parties quelconques de ce statut, allez à l\'entrée 525 du LdS.', noteAt: 6 },
  { name: 'Confrontations Finales', checkboxCount: 7 },
  { name: 'Connaissance Calcinée', checkboxCount: 1 },
  { name: 'Connaissance de Tordracine', checkboxCount: 2 },
  { name: 'Cosuil', checkboxCount: 5 },
  { name: 'Destin de l\'Expédition', checkboxCount: 9, note: 'Dès que vous avez les parties 1 à 8 de ce statut, allez à l\'entrée 405 du LdS.', noteBoxes: '1,2,3,4,5,6,7,8' },
  { name: 'Dernier Refuge', checkboxCount: 5 },
  { name: 'Diplomate', checkboxCount: 3 },
  { name: 'Éclaireur', checkboxCount: 8 },
  { name: 'Égarés et Déchus', checkboxCount: 7 },
  { name: 'Énigme du Vieillacier', checkboxCount: 1 },
  { name: 'Ennemis d\'Avalon', checkboxCount: 3 },
  { name: 'Escalade', checkboxCount: 3 },
  { name: 'Explorateur', checkboxCount: 3 },
  { name: 'Exploration de Tuathan', checkboxCount: 5 },
  { name: 'Guerre pour Avalon', checkboxCount: 4 },
  { name: 'Héritage de Faël', checkboxCount: 1 },
  { name: 'Heureuses Rencontres', checkboxCount: 5 },
  { name: 'Indices de Point-lointain', checkboxCount: 5 },
  { name: 'Intrigue à la Croisée', checkboxCount: 3 },
  { name: 'Invité d\'Honneur', checkboxCount: 1 },
  { name: 'Itinéraires', checkboxCount: 1 },
  { name: 'Leçon Finale', checkboxCount: 5 },
  { name: 'Main Secourable', checkboxCount: 6 },
  { name: 'Marque du Chasseur', checkboxCount: 1 },
  { name: 'Matricide', checkboxCount: 1 },
  { name: 'Menhir Ambulant', checkboxCount: 2 },
  { name: 'Mission au Cercle Lunaire', checkboxCount: 1 },
  { name: 'Mission Diplomatique', checkboxCount: 6 },
  { name: 'Monastère Découvert', checkboxCount: 1 },
  { name: 'Mystère Brûlant', checkboxCount: 9 },
  { name: 'Mystère Résolu', checkboxCount: 1 },
  { name: 'Paix dans le Bourg', checkboxCount: 1 },
  { name: 'Parjure', checkboxCount: 1 },
  { name: 'Pèlerin', checkboxCount: 3 }, // ajouté par la 2.0 : Loincomtat (1), La Croisée (2), Camelot (3)
  { name: 'Pillard', checkboxCount: 5 },
  { name: 'Pisteur', checkboxCount: 1 },
  { name: 'Quelque Chose Vous Observe', checkboxCount: 4, note: 'Dès que vous avez les 4 parties de ce statut, résolvez l\'événement spécial C.', noteAt: 4 },
  { name: 'Ravitailler la Révolte', checkboxCount: 4 },
  { name: 'Reconquête', checkboxCount: 1 },
  { name: 'Rédemption', checkboxCount: 5 },
  { name: 'Rédemption de Larve', checkboxCount: 1 },
  { name: 'Remède', checkboxCount: 4 },
  { name: 'Rencontres Étranges', checkboxCount: 8 },
  { name: 'Renseignements Troublants', checkboxCount: 3 },
  { name: 'Restaurer l\'Ordre', checkboxCount: 8, note: 'Dès que vous avez 6 parties quelconques de ce statut, allez à l\'entrée 512 du LdS.', noteAt: 6 },
  { name: 'Rêves et Prophéties', checkboxCount: 8 },
  { name: 'Rituel du Val', checkboxCount: 2 },
  { name: 'Sanctuaire Protégé', checkboxCount: 1 },
  { name: 'Sauvés par la Déesse', checkboxCount: 1 },
  { name: 'Secret du Bâtisseur', checkboxCount: 1 },
  { name: 'Secrets de la Forêt', checkboxCount: 4 },
  { name: 'Secret Enfoui', checkboxCount: 1 },
  { name: 'Successeur de Geraint', checkboxCount: 3 },
  { name: 'Tâche pour la Dame', checkboxCount: 1 },
  { name: 'Tâche pour Morgane', checkboxCount: 1 },
  { name: 'Trésors Cachés', checkboxCount: 8 },
  { name: 'Tréfonds d\'Adiante', checkboxCount: 5 },
  { name: 'Vents du Wyrd', checkboxCount: 1 },
  { name: 'Vestiges', checkboxCount: 5 },
]

// Statuts de L'âge des légendes (feuille « Défense de Tintagel »)
const AGE_LEGENDES: StatusSeed[] = [
  { name: 'Adversaires', checkboxCount: 6 },
  { name: 'Affaire Résolue', checkboxCount: 3 },
  { name: 'Arbitre', checkboxCount: 9 },
  { name: 'Blessure Grave', checkboxCount: 1 },
  { name: 'Charognard', checkboxCount: 8 },
  { name: 'Chasseurs', checkboxCount: 7 },
  { name: 'Citoyens Inquiets', checkboxCount: 7 },
  { name: 'Connaissance du Voyageur', checkboxCount: 7 },
  { name: 'Conquête', checkboxCount: 8 },
  { name: 'Construire l\'Avenir', checkboxCount: 9 },
  { name: 'Dangers d\'Avalon', checkboxCount: 8 },
  { name: 'Découvertes Stupéfiantes', checkboxCount: 9 },
  { name: 'Défaite du Valeureux', checkboxCount: 9 },
  { name: 'Défense de Tintagel', checkboxCount: 5 },
  { name: 'Écumeur', checkboxCount: 9 },
  { name: 'Enquêtes', checkboxCount: 9 },
  { name: 'Espion', checkboxCount: 8 },
  { name: 'Événements Surnaturels', checkboxCount: 9 },
  { name: 'Faveur du Roi', checkboxCount: 6 },
  { name: 'Forces de l\'Avant-Poste', checkboxCount: 6 },
  { name: 'Grande Campagne', checkboxCount: 6 },
  { name: 'Guerre Civile', checkboxCount: 5 },
  { name: 'Héritage', checkboxCount: 9 },
  { name: 'Idoles de l\'Ancien Monde', checkboxCount: 4 },
  { name: 'Invité Indésirable', checkboxCount: 2 },
  { name: 'Jugements', checkboxCount: 5 },
  { name: 'Loyalistes', checkboxCount: 9 },
  { name: 'Maître des Rêves', checkboxCount: 4 },
  { name: 'Matériel de Guerre', checkboxCount: 3 },
  { name: 'Piliers', checkboxCount: 5 },
  { name: 'Pilleur de Tombes', checkboxCount: 4 },
  { name: 'Pistes Balisées', checkboxCount: 4 },
  { name: 'Ports d\'Avalon', checkboxCount: 7 },
  { name: 'Poste d\'Observation', checkboxCount: 2 },
  { name: 'Prisonnier Oublié', checkboxCount: 3 },
  { name: 'Prix de la Puissance', checkboxCount: 3 },
  { name: 'Prospecteurs', checkboxCount: 9 },
  { name: 'Quête Onirique', checkboxCount: 8 },
  { name: 'Rapports Stupéfiants', checkboxCount: 9 },
  { name: 'Rebelles', checkboxCount: 9 },
  { name: 'Réconciliation', checkboxCount: 8 },
  { name: 'Rencontres Étranges', checkboxCount: 10 },
  { name: 'Repos Éternel', checkboxCount: 4 },
  { name: 'Réputation : Perchebois', checkboxCount: 5 },
  { name: 'Sabotage', checkboxCount: 6 },
  { name: 'Sagesse du Géant', checkboxCount: 5 },
  { name: 'Sauvés par la Déesse', checkboxCount: 1 },
  { name: 'Secrets de la Forêt', checkboxCount: 4 },
  { name: 'Signes d\'Espérance', checkboxCount: 10 },
  { name: 'Sous le Château', checkboxCount: 2 },
  { name: 'Souvenirs', checkboxCount: 5, note: 'Dès que vous avez toutes les parties de ce statut, allez à l\'entrée 134 du LdS.', noteAt: 5 },
  { name: 'Survivants', checkboxCount: 8 },
  { name: 'Tacticien', checkboxCount: 3 },
  { name: 'Territoire Ennemi', checkboxCount: 8 },
  { name: 'Territoires Limitrophes', checkboxCount: 9 },
  { name: 'Tombé en Disgrâce', checkboxCount: 9 },
  { name: 'Trucs et Astuces', checkboxCount: 8 },
  { name: 'Vétéran Grisonnant', checkboxCount: 1 },
  { name: 'Victoires', checkboxCount: 6 },
]

// Statuts de La mort rouge (feuille « Chroniques de la Peste »)
const MORT_ROUGE: StatusSeed[] = [
  { name: 'Chroniques de la Peste', checkboxCount: 7, note: 'Quand vous avez toutes les parties de ce statut, allez à l\'entrée 800 du LdS.', noteAt: 7 },
  { name: 'À Fond de Cale', checkboxCount: 3 },
  { name: 'Âge', checkboxCount: 3 },
  { name: 'Armer les Esclaves', checkboxCount: 4 },
  { name: 'Axis Mundi', checkboxCount: 1 },
  { name: 'Bienfaiteur', checkboxCount: 2 },
  { name: 'Breloques et Babioles', checkboxCount: 8 },
  { name: 'Cas Résolu', checkboxCount: 1 },
  { name: 'Clair comme du Cristal', checkboxCount: 2 },
  { name: 'Configuration du Terrain', checkboxCount: 10 },
  { name: 'Convertis', checkboxCount: 2 },
  { name: 'Cueillette Urbaine', checkboxCount: 4 },
  { name: 'Curieux Incidents', checkboxCount: 3 },
  { name: 'Curiosités Oubliées', checkboxCount: 8 },
  { name: 'Danse Macabre', checkboxCount: 4 },
  { name: 'Denrées Rares', checkboxCount: 3 },
  { name: 'Diplomate', checkboxCount: 1 },
  { name: 'Équilibre des Forces', checkboxCount: 2 },
  { name: 'Fir Bolg', checkboxCount: 4 },
  { name: 'Fomoires', checkboxCount: 9 },
  { name: 'Indices Déroutants', checkboxCount: 10 },
  { name: 'Intrus', checkboxCount: 1 },
  { name: 'L\'Appel des Ruines', checkboxCount: 4 },
  { name: 'Le Cours du Temps', checkboxCount: 1 },
  { name: 'Les Horreurs de Camlann', checkboxCount: 1 },
  { name: 'Lys-iaith', checkboxCount: 1 },
  { name: 'Maraudeur', checkboxCount: 9 },
  { name: 'Marque de la Honte', checkboxCount: 6 },
  { name: 'Mendiant', checkboxCount: 2 },
  { name: 'Monte-en-l\'air', checkboxCount: 1 },
  { name: 'Mouvement Circulaire', checkboxCount: 1 },
  { name: 'Objets de Valeur', checkboxCount: 7 },
  { name: 'Pictes', checkboxCount: 10 },
  { name: 'Pillard', checkboxCount: 8 },
  { name: 'Point de Vue Particulier', checkboxCount: 9 },
  { name: 'Premier Contact', checkboxCount: 3 },
  { name: 'Présence', checkboxCount: 3 },
  { name: 'Purification de l\'Air', checkboxCount: 1 },
  { name: 'Purification Sanguine', checkboxCount: 1 },
  { name: 'Quartier Séquestré', checkboxCount: 4 },
  { name: 'Rapport au Port', checkboxCount: 4 },
  { name: 'Rat des Canaux', checkboxCount: 3 },
  { name: 'Récolte', checkboxCount: 5 },
  { name: 'Rencontres Rapprochées', checkboxCount: 5 },
  { name: 'Ruches', checkboxCount: 3 },
  { name: 'Sauvé', checkboxCount: 1 },
  { name: 'Sauvés par la Déesse', checkboxCount: 1 },
  { name: 'Séparation', checkboxCount: 3 },
  { name: 'Si Ça Saigne', checkboxCount: 4 },
  { name: 'Sinistres Découvertes', checkboxCount: 1 },
  { name: 'Splendeur Abandonnée', checkboxCount: 6 },
  { name: 'Splendeur Cachée', checkboxCount: 1 },
  { name: 'Survivant', checkboxCount: 3 },
  { name: 'Tombe', checkboxCount: 6 },
  { name: 'Toujours Vivant', checkboxCount: 2 },
  { name: 'Une Vie pour une Autre', checkboxCount: 1 },
  { name: 'Ville Haute', checkboxCount: 2 },
  { name: 'Voie de Sortie', checkboxCount: 1 },
]

// Statuts des quatre parties de Tainted Grail.
const STATUSES_BY_GAME: Record<string, StatusSeed[]> = {
  'kings-of-ruin': KINGS_OF_RUIN,
  'tg-chute-avalon': CHUTE_AVALON,
  'tg-age-legendes': AGE_LEGENDES,
  'tg-dernier-chevalier': DERNIER_CHEVALIER,
  'tg-mort-rouge': MORT_ROUGE
}

async function main() {
  // Référentiels (lieux, secrets), un par famille de numérotation
  for (const [kind, families] of Object.entries(REFERENCES)) {
    for (const [family, names] of Object.entries(families)) {
      const numbers = new Set<number>()
      for (const [number] of names) {
        if (numbers.has(number)) throw new Error(`${kind} ${number} présent deux fois dans le référentiel ${family}`)
        numbers.add(number)
      }
      for (const [number, name] of names) {
        await prisma.reference.upsert({
          where: { kind_family_number: { kind, family, number } },
          update: { name },
          create: { kind, family, number, name }
        })
      }
      console.log(`Seeding référentiel ${kind} ${family} (${names.length})...`)
    }
  }

  let total = 0
  for (const [game, statuses] of Object.entries(STATUSES_BY_GAME)) {
    console.log(`Seeding ${game} (${statuses.length} statuts)...`)
    for (const status of statuses) {
      await prisma.status.upsert({
        where: { game_name: { game, name: status.name } },
        update: {
          checkboxCount: status.checkboxCount,
          note: status.note ?? null,
          noteAt: status.noteAt ?? null,
          noteBoxes: status.noteBoxes ?? null
        },
        create: { game, ...status }
      })
    }
    total += statuses.length
  }
  console.log(`
Seeding complete! ${total} statuts.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
