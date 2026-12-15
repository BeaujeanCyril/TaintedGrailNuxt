// Cartes Référence de Tainted Grail (pack de mise à jour 2.0), consultables dans l'appli.
// Les images appartiennent à l'éditeur : elles sont sur le serveur, hors du dépôt, sous
// CONTENT_DIR/images/aides/<slug>.jpg, et servies derrière le mot de passe par /content/aides/.
// summary : ce que dit la carte, pour qui ne voit pas l'image (lecteur d'écran, image absente).
export interface HelpCard { slug: string; label: string; summary: string }

// Communes aux quatre boîtes de Tainted Grail. Kings of Ruin a ses propres règles : rien ici.
export const TG_HELP_CARDS: HelpCard[] = [
  { slug: 'cours-du-jour', label: 'Cours du jour', summary: "L'aube, la journée et le crépuscule, étape par étape." },
  { slug: 'actions', label: 'Actions', summary: 'Exploration, voyage, action de lieu, inspection de menhir, actions de personnage, passer.' },
  { slug: 'symboles', label: 'Symboles et progression', summary: "Glossaire des symboles et coûts en expérience de la progression d'un personnage." },
  { slug: 'combat', label: 'Combat', summary: "Déroulement d'une rencontre de combat." },
  { slug: 'diplomatie', label: 'Diplomatie', summary: "Déroulement d'une rencontre de diplomatie." },
  { slug: 'symboles-rencontres', label: 'Symboles des rencontres', summary: 'Symboles des cartes Combat et Diplomatie, traits des rencontres de combat.' },
  { slug: 'mode-histoire', label: 'Mode Histoire', summary: 'Règles allégées du mode Histoire.' },
  { slug: 'mode-defi', label: 'Mode Défi', summary: 'Règles durcies du mode Défi.' }
]

// Cartes propres à une boîte, à la suite des communes
export const TG_GAME_HELP_CARDS: Record<string, HelpCard[]> = {
  'tg-dernier-chevalier': [
    { slug: 'dernier-chevalier', label: 'Dernier Chevalier', summary: "Sanctuaire, défausse des lieux, lieux hors de portée, attacher un nouveau lieu." },
    { slug: 'dernier-chevalier-exposition', label: 'Exposition', summary: "Règles de l'Exposition au froid." },
    { slug: 'dernier-chevalier-traits', label: 'Traits (Dernier Chevalier)', summary: 'Nouveaux traits des rencontres du Dernier Chevalier.' }
  ]
}
