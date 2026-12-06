import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import type { QuizPackFact } from '../quiz-pack.model';

const facts: readonly QuizPackFact[] = [
  {
    prompt: 'Pourquoi le sel aide-t-il à faire fondre la glace sur une route ?',
    answer: 'Cela abaisse le point de congélation de l’eau.',
    group: 'science-everyday',
  },
  {
    prompt: 'Quel gaz produit par la levure aide la pâte à pain à lever ?',
    answer: 'Dioxyde de carbone',
    group: 'science-everyday',
  },
  {
    prompt: 'Quel pigment donne à la plupart des feuilles de plantes un aspect vert ?',
    answer: 'Chlorophylle',
    group: 'science-everyday',
  },
  {
    prompt:
      "Un verre froid est mouillé à l’extérieur par une journée chaude. D'où viennent les gouttelettes ?",
    answer: "La vapeur d'eau dans l'air condensée.",
    group: 'science-everyday',
  },
  {
    prompt: 'Pourquoi le ciel diurne est-il généralement bleu ?',
    answer: 'L’air diffuse davantage la lumière bleue que la lumière rouge.',
    group: 'science-everyday',
  },
  {
    prompt: 'Le son se propage plus rapidement dans l’eau que dans quel milieu familier ?',
    answer: 'Aérien',
    group: 'science-everyday',
  },
  {
    prompt: 'De quel gaz les bulles dans l’eau gazeuse sont-elles principalement constituées ?',
    answer: 'Dioxyde de carbone',
    group: 'science-everyday',
  },
  {
    prompt: 'Pourquoi une pomme coupée devient-elle souvent brune après avoir été laissée dehors ?',
    answer: "Sa surface exposée réagit avec l'oxygène.",
    group: 'science-everyday',
  },
  {
    prompt:
      'Une batterie alimente une petite lampe. Quel type de conversion d’énergie se produit à l’intérieur ?',
    answer: "De l'énergie chimique à l'énergie électrique",
    group: 'science-everyday',
  },
  {
    prompt:
      'Quelles sont les trois choses qui aident à former un arc-en-ciel dans les gouttes de pluie ?',
    answer: 'Réfraction, réflexion et dispersion',
    group: 'science-everyday',
  },
  {
    prompt:
      'Une voiture s’arrête brusquement, mais votre corps continue d’avancer. Quelle idée explique pourquoi ?',
    answer: 'Inertie',
    group: 'science-everyday',
  },
  {
    prompt: 'En quoi un panneau solaire transforme-t-il la lumière du soleil ?',
    answer: 'Énergie électrique',
    group: 'science-everyday',
  },
  {
    prompt: "Au niveau de la mer, l'eau pure bout à quelle température environ ?",
    answer: '100°C',
    group: 'science-everyday',
  },
  {
    prompt: 'Pourquoi le savon peut-il aider l’eau à laver la saleté grasse de vos mains ?',
    answer: 'Le savon aide l’huile à se mélanger à l’eau afin qu’elle puisse se rincer.',
    group: 'science-everyday',
  },
  {
    prompt: 'Qu’est-ce qui cause principalement les saisons sur Terre ?',
    answer: 'L’axe de la Terre est incliné lorsqu’elle tourne autour du Soleil.',
    group: 'science-everyday',
  },
  {
    prompt:
      'Un four à micro-ondes réchauffe les restes. Qu’est-ce qui absorbe une grande partie de l’énergie des micro-ondes dans les aliments ?',
    answer: "Molécules d'eau",
    group: 'science-everyday',
  },
  {
    prompt: 'Quel métal est attiré par un aimant de réfrigérateur ordinaire ?',
    answer: 'Fer',
    group: 'science-everyday',
  },
  {
    prompt: 'Que mesure un thermomètre ?',
    answer: 'Température',
    group: 'science-everyday',
  },
  {
    prompt: 'De quel type de lumière la crème solaire aide-t-elle à protéger votre peau ?',
    answer: 'Lumière ultraviolette',
    group: 'science-everyday',
  },
  {
    prompt: 'Un réfrigérateur garde les aliments au frais en faisant quoi ?',
    answer: 'Déplacer la chaleur de l’intérieur vers l’extérieur',
    group: 'science-everyday',
  },
  {
    prompt: 'Quelle planète est la plus proche du Soleil ?',
    answer: 'Mercure',
    group: 'space',
  },
  {
    prompt: 'Quelle planète est la deuxième après le Soleil ?',
    answer: 'Vénus',
    group: 'space',
  },
  {
    prompt: 'Quelle planète est la plus grande de notre système solaire ?',
    answer: 'Jupiter',
    group: 'space',
  },
  {
    prompt: 'Quelle planète est souvent appelée la planète rouge ?',
    answer: 'Mars',
    group: 'space',
  },
  {
    prompt: 'Quelle planète est connue pour son système d’anneaux brillants ?',
    answer: 'Saturne',
    group: 'space',
  },
  {
    prompt: 'Quelle planète tourne avec son axe presque incliné sur le côté ?',
    answer: 'Uranus',
    group: 'space',
  },
  {
    prompt: 'Quelle planète est la plus éloignée du Soleil ?',
    answer: 'Neptune',
    group: 'space',
  },
  {
    prompt: 'Quelle planète abrite les humains ?',
    answer: 'Terre',
    group: 'space',
  },
  {
    prompt: 'Quel organe pompe le sang dans tout le corps ?',
    answer: 'Coeur',
    group: 'body',
  },
  {
    prompt: 'Quels organes filtrent les déchets du sang pour produire l’urine ?',
    answer: 'Reins',
    group: 'body',
  },
  {
    prompt: 'Quel est le plus grand organe du corps ?',
    answer: 'Peau',
    group: 'body',
  },
  {
    prompt: 'Quels organes absorbent l’oxygène dans le sang lorsque vous respirez ?',
    answer: 'Poumons',
    group: 'body',
  },
  {
    prompt: "Quel organe fabrique l'insuline ?",
    answer: 'Pancréas',
    group: 'body',
  },
  {
    prompt: 'Quel organe produit la bile pour aider à digérer les graisses ?',
    answer: 'Foie',
    group: 'body',
  },
  {
    prompt: 'Quel organe coordonne la pensée, la mémoire et le mouvement ?',
    answer: 'Cerveau',
    group: 'body',
  },
  {
    prompt: 'Où se déroule la majeure partie de la digestion et de l’absorption des nutriments ?',
    answer: 'Intestin grêle',
    group: 'body',
  },
  {
    prompt: "Quel mammifère pond des œufs et a un bec semblable à celui d'un canard ?",
    answer: 'Ornithorynque',
    group: 'animals',
  },
  {
    prompt: 'Quel est le plus gros animal terrestre vivant ?',
    answer: "Éléphant d'Afrique",
    group: 'animals',
  },
  {
    prompt: 'Quel animal terrestre est célèbre pour ses courtes accélérations ?',
    answer: 'Guépard',
    group: 'animals',
  },
  {
    prompt: 'Quel lézard peut changer de couleur de peau ?',
    answer: 'Caméléon',
    group: 'animals',
  },
  {
    prompt: 'Comment appelle-t-on une jeune grenouille avant qu’elle n’ait des pattes ?',
    answer: 'Têtard',
    group: 'animals',
  },
  {
    prompt: 'Quel insecte butine le nectar et aide à polliniser les fleurs ?',
    answer: 'Abeille',
    group: 'animals',
  },
  {
    prompt: 'Quel oiseau nocturne peut tourner la tête au loin ?',
    answer: 'Chouette',
    group: 'animals',
  },
  {
    prompt: "Quel mammifère marin utilise l'écholocation pour se repérer ?",
    answer: 'Dauphin',
    group: 'animals',
  },
  {
    prompt: 'Comment s’appellent les petites boules de glace qui tombent des nuages ​​d’orage ?',
    answer: 'Grêle',
    group: 'weather',
  },
  {
    prompt: 'Comment appelle-t-on les cristaux d’eau gelée qui tombent des nuages ?',
    answer: 'Neige',
    group: 'weather',
  },
  {
    prompt: 'Qu’est-ce qu’un nuage de minuscules gouttelettes d’eau près du sol ?',
    answer: 'Brouillard',
    group: 'weather',
  },
  {
    prompt: 'Quel éclair électrique brillant peut apparaître pendant un orage ?',
    answer: 'Foudre',
    group: 'weather',
  },
  {
    prompt: 'Quel son suit l’éclair lorsque l’air se dilate rapidement ?',
    answer: 'Tonnerre',
    group: 'weather',
  },
  {
    prompt: 'Quel arc coloré peut apparaître lorsque la lumière du soleil rencontre la pluie ?',
    answer: 'Arc-en-ciel',
    group: 'weather',
  },
  {
    prompt: 'Comment s’appellent les gouttelettes d’eau sur l’herbe fraîche du matin ?',
    answer: 'Rosée',
    group: 'weather',
  },
  {
    prompt: 'Comment s’appelle l’air en mouvement ?',
    answer: 'Vent',
    group: 'weather',
  },
  {
    prompt: 'Quelle partie de la plante absorbe habituellement l’eau du sol ?',
    answer: 'Racines',
    group: 'plants',
  },
  {
    prompt: 'Quelle partie de la plante capte le plus de lumière solaire pour la photosynthèse ?',
    answer: 'Feuilles',
    group: 'plants',
  },
  {
    prompt: 'Quelle matière poudreuse les fleurs transfèrent-elles pendant la pollinisation ?',
    answer: 'Pollen',
    group: 'plants',
  },
  {
    prompt: 'Quelle partie d’une plante peut devenir une nouvelle plante ?',
    answer: 'Semence',
    group: 'plants',
  },
  {
    prompt: 'Quelle structure végétale supporte les feuilles et transporte l’eau vers le haut ?',
    answer: 'Tige',
    group: 'plants',
  },
  {
    prompt: 'Quel pigment vert aide les plantes à capter la lumière ?',
    answer: 'Chlorophylle',
    group: 'plants',
  },
  {
    prompt: 'Quel tissu transporte l’eau des racines vers les feuilles ?',
    answer: 'Xylème',
    group: 'plants',
  },
  {
    prompt:
      'Quelles parties de la fleur attirent souvent les pollinisateurs par leur couleur et leur parfum ?',
    answer: 'Pétales',
    group: 'plants',
  },
  {
    prompt: 'Quel élément constitue une grande partie de l’air que nous respirons ?',
    answer: 'Azote',
    group: 'chemistry',
  },
  {
    prompt: 'De quel élément l’homme a-t-il besoin pour respirer ?',
    answer: 'Oxygène',
    group: 'chemistry',
  },
  {
    prompt: 'Quel élément est le principal élément constitutif des molécules organiques ?',
    answer: 'Carbone',
    group: 'chemistry',
  },
  {
    prompt: 'Quel gaz léger est utilisé dans les ballons de fête car il est ininflammable ?',
    answer: 'Hélium',
    group: 'chemistry',
  },
  {
    prompt: 'Quel élément est le plus léger du tableau périodique ?',
    answer: 'Hydrogène',
    group: 'chemistry',
  },
  {
    prompt: 'Quel est le nom chimique du sel de table ordinaire ?',
    answer: 'Chlorure de sodium',
    group: 'chemistry',
  },
  {
    prompt: 'Quel métal donne à de nombreux vieux outils leur rouille brun rougeâtre familière ?',
    answer: 'Fer',
    group: 'chemistry',
  },
  {
    prompt: 'Quel métal rougeâtre est couramment utilisé dans le câblage électrique ?',
    answer: 'Cuivre',
    group: 'chemistry',
  },
  {
    prompt: "Qu'est-ce qui voyage dans l'air sous forme de vibrations que nous entendons ?",
    answer: 'Son',
    group: 'physics',
  },
  {
    prompt: 'Que se passe-t-il lorsque la lumière réfléchit sur un miroir ?',
    answer: 'Réflexion',
    group: 'physics',
  },
  {
    prompt: 'Quelle force tire les objets vers la Terre ?',
    answer: 'La gravité',
    group: 'physics',
  },
  {
    prompt: 'Quelle force résiste au glissement entre deux surfaces ?',
    answer: 'Friction',
    group: 'physics',
  },
  {
    prompt: 'Comment s’appelle la force répartie sur une zone ?',
    answer: 'Pression',
    group: 'physics',
  },
  {
    prompt: 'Quelle force peut attirer le fer vers un aimant ?',
    answer: 'Magnétisme',
    group: 'physics',
  },
  {
    prompt: 'Comment s’appelle le mouvement d’une charge électrique ?',
    answer: 'Courant électrique',
    group: 'physics',
  },
  {
    prompt: 'Quelle propriété fait qu’un objet résiste aux changements de son mouvement ?',
    answer: 'Inertie',
    group: 'physics',
  },
  {
    prompt:
      'Comment s’appelle la roche en fusion une fois qu’elle atteint la surface de la Terre ?',
    answer: 'Lave',
    group: 'earth',
  },
  {
    prompt: 'Comment s’appelle la roche en fusion alors qu’elle est encore souterraine ?',
    answer: 'Magma',
    group: 'earth',
  },
  {
    prompt: 'Comment s’appelle la destruction d’une roche par le vent ou l’eau ?',
    answer: 'Altération',
    group: 'earth',
  },
  {
    prompt: 'Comment s’appelle le mouvement des roches et du sol usés ?',
    answer: 'Érosion',
    group: 'earth',
  },
  {
    prompt: 'Comment appelle-t-on des vestiges préservés ou des traces de vie ancienne ?',
    answer: 'Fossiles',
    group: 'earth',
  },
  {
    prompt: 'Comment s’appelle une grande masse de glace se déplaçant lentement sur terre ?',
    answer: 'Glacier',
    group: 'earth',
  },
  {
    prompt: 'Quel relief peut se former là où une rivière se jette dans la mer ?',
    answer: 'Delta',
    group: 'earth',
  },
  {
    prompt: 'Comment s’appelle l’épaisse couche située entre la croûte et le noyau terrestre ?',
    answer: 'Manteau',
    group: 'earth',
  },
  {
    prompt: 'Quel appareil domestique déplace la chaleur de l’intérieur vers l’extérieur ?',
    answer: 'Réfrigérateur',
    group: 'home',
  },
  {
    prompt:
      "Quel appareil de cuisine transforme l'énergie électrique en chaleur rapide pour des toasts ?",
    answer: 'Grille-pain',
    group: 'home',
  },
  {
    prompt: 'Quel appareil ajuste automatiquement le chauffage à une température choisie ?',
    answer: 'Thermostatique',
    group: 'home',
  },
  {
    prompt: 'Quel appareil utilise un tambour rotatif pour laver le linge ?',
    answer: 'Machine à laver',
    group: 'home',
  },
  {
    prompt: 'Quel ustensile de cuisine mesure la température à l’intérieur des aliments ?',
    answer: 'Thermomètre alimentaire',
    group: 'home',
  },
  {
    prompt:
      'Quel appareil utilise un ventilateur et de l’air chaud pour sécher les cheveux mouillés ?',
    answer: 'Sèche-cheveux',
    group: 'home',
  },
  {
    prompt: 'Quel appareil élimine les miettes des sols par aspiration ?',
    answer: 'Aspirateur',
    group: 'home',
  },
  {
    prompt: 'Quel petit appareil détecte la fumée et déclenche une alarme ?',
    answer: 'Détecteur de fumée',
    group: 'home',
  },
  {
    prompt:
      'Quelle partie contrôle la quantité de lumière qui entre en modifiant la taille de la pupille ?',
    answer: 'Iris',
    group: 'senses',
  },
  {
    prompt: 'Quelle partie de l’œil contient des cellules sensibles à la lumière ?',
    answer: 'Rétine',
    group: 'senses',
  },
  {
    prompt: 'Quelles structures de l’oreille interne aident le corps à maintenir son équilibre ?',
    answer: 'Canaux semi-circulaires',
    group: 'senses',
  },
  {
    prompt: 'Quelle fine membrane vibre lorsque le son pénètre dans l’oreille ?',
    answer: 'Tympan',
    group: 'senses',
  },
  {
    prompt: 'Quel nerf transmet les signaux visuels de l’œil au cerveau ?',
    answer: 'Nerf optique',
    group: 'senses',
  },
  {
    prompt: 'Quelles petites structures sur la langue aident à détecter les saveurs ?',
    answer: 'Papilles gustatives',
    group: 'senses',
  },
  {
    prompt: 'Quel organe détecte les molécules en suspension dans l’air comme odeurs ?',
    answer: 'Nez',
    group: 'senses',
  },
  {
    prompt: 'Quel organe du corps détecte le toucher, la chaleur et la pression ?',
    answer: 'Peau',
    group: 'senses',
  },
];

export const EVERYDAY_SCIENCE_FR_PACK = defineQuizPack({
  id: 'everyday-science-fr',
  seriesId: 'everyday-science',
  languageCode: 'fr',
  title: 'Sciences du quotidien',
  description: 'Répondez aux petites questions scientifiques du quotidien',
  icon: 'science',
  categoryId: 'science',
  categoryLabel: 'Sciences et nature',
  questions: questionsFromFacts(facts),
});
