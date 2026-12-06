import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import type { QuizPackFact } from '../quiz-pack.model';

const facts: readonly QuizPackFact[] = [
  {
    prompt: 'Quelle pâte fermentée donne sa saveur au miso ?',
    answer: 'Soja fermenté',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quel légume trouve-t-on souvent dans le kimchi coréen ?',
    answer: 'Chou chinois (napa)',
    group: 'food-ingredients',
  },
  {
    prompt: 'En plus des pois chiches, quelle légumineuse peut servir à préparer les falafels ?',
    answer: 'Fèves',
    group: 'food-ingredients',
  },
  {
    prompt: 'De quoi sont faits les petits grains du couscous ?',
    answer: 'Semoule de blé',
    group: 'food-ingredients',
  },
  {
    prompt: 'Le tajine désigne aussi quel ustensile de cuisson ?',
    answer: 'Plat en terre cuite à couvercle conique',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quel fromage accompagne les frites et la sauce dans une poutine ?',
    answer: 'Fromage en grains',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quel ingrédient est au cœur de la paella valencienne ?',
    answer: 'Riz',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quelles nouilles trouve-t-on généralement dans le pho vietnamien ?',
    answer: 'Nouilles de riz',
    group: 'food-ingredients',
  },
  {
    prompt: 'Dans le sushi, quel ingrédient est assaisonné au vinaigre avant d’être façonné ?',
    answer: 'Riz',
    group: 'food-ingredients',
  },
  {
    prompt: 'Pour préparer un espresso, l’eau chaude traverse quel ingrédient finement moulu ?',
    answer: 'Café',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quelle céréale sert à préparer l’injera, le pain plat éthiopien ?',
    answer: 'Teff',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quel ingrédient compose principalement les arepas de Colombie et du Venezuela ?',
    answer: 'Pâte de maïs',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quelle pâte donne au croissant ses fines couches feuilletées ?',
    answer: 'Pâte feuilletée',
    group: 'food-ingredients',
  },
  {
    prompt: 'Dans la chakchouka, quels légumes accompagnent les tomates et les œufs ?',
    answer: 'Poivrons',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quelle noix ajoute souvent du croquant au baklava ?',
    answer: 'Pistache',
    group: 'food-ingredients',
  },
  {
    prompt: 'Avant la friture, dans quelle préparation trempe-t-on les ingrédients du tempura ?',
    answer: 'Pâte à frire légère',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quel fruit donne sa texture crémeuse au guacamole ?',
    answer: 'Avocat',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quelles feuilles sont finement moulues pour obtenir le matcha ?',
    answer: 'Feuilles de thé vert',
    group: 'food-ingredients',
  },
  {
    prompt: 'Les gnocchis sont souvent faits de pommes de terre et de quel autre ingrédient ?',
    answer: 'Farine',
    group: 'food-ingredients',
  },
  {
    prompt: 'Quelle céréale sert généralement à préparer les nouilles ramen ?',
    answer: 'Blé',
    group: 'food-ingredients',
  },
  {
    prompt: 'Dans quel pays le plat «Pupusas» est-il le plus connu ?',
    answer: 'Salvador',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Casado» est-il le plus connu ?',
    answer: 'Costa Rica',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Poutine» est-il le plus connu ?',
    answer: 'Canada',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Feijoada» est-il le plus connu ?',
    answer: 'Brésil',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Asado» est-il le plus connu ?',
    answer: 'Argentine',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Ceviche» est-il le plus connu ?',
    answer: 'Pérou',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Lomo saltado» est-il le plus connu ?',
    answer: 'Pérou',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Changua» est-il le plus connu ?',
    answer: 'Colombie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bandeja paisa» est-il le plus connu ?',
    answer: 'Colombie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Fanesca» est-il le plus connu ?',
    answer: 'Équateur',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Chivito» est-il le plus connu ?',
    answer: 'Uruguay',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Pastel de choclo» est-il le plus connu ?',
    answer: 'Chili',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Ropa vieja» est-il le plus connu ?',
    answer: 'Cuba',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Jerk chicken» est-il le plus connu ?',
    answer: 'Jamaïque',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Ackee and saltfish» est-il le plus connu ?',
    answer: 'Jamaïque',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bacalhau à Brás» est-il le plus connu ?',
    answer: 'Portugal',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Francesinha» est-il le plus connu ?',
    answer: 'Portugal',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Paella» est-il le plus connu ?',
    answer: 'Espagne',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Tortilla española» est-il le plus connu ?',
    answer: 'Espagne',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Gazpacho» est-il le plus connu ?',
    answer: 'Espagne',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Ratatouille» est-il le plus connu ?',
    answer: 'France',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bouillabaisse» est-il le plus connu ?',
    answer: 'France',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Quiche Lorraine» est-il le plus connu ?',
    answer: 'France',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Rösti» est-il le plus connu ?',
    answer: 'Suisse',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Raclette» est-il le plus connu ?',
    answer: 'Suisse',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Wiener schnitzel» est-il le plus connu ?',
    answer: 'Autriche',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Goulash» est-il le plus connu ?',
    answer: 'Hongrie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Żurek» est-il le plus connu ?',
    answer: 'Pologne',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bigos» est-il le plus connu ?',
    answer: 'Pologne',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bosanski lonac» est-il le plus connu ?',
    answer: 'Bosnie-Herzégovine',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Mămăligă» est-il le plus connu ?',
    answer: 'Roumanie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Pastitsio» est-il le plus connu ?',
    answer: 'Grèce',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Spanakopita» est-il le plus connu ?',
    answer: 'Grèce',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Souvlaki» est-il le plus connu ?',
    answer: 'Grèce',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Currywurst» est-il le plus connu ?',
    answer: 'Allemagne',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Sauerbraten» est-il le plus connu ?',
    answer: 'Allemagne',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Risotto alla milanese» est-il le plus connu ?',
    answer: 'Italie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Pesto alla genovese» est-il le plus connu ?',
    answer: 'Italie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Fish and chips» est-il le plus connu ?',
    answer: 'Royaume-Uni',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Sunday roast» est-il le plus connu ?',
    answer: 'Royaume-Uni',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Haggis» est-il le plus connu ?',
    answer: 'Ecosse',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Irish stew» est-il le plus connu ?',
    answer: 'Irlande',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Kimchi jjigae» est-il le plus connu ?',
    answer: 'Corée du Sud',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Japchae» est-il le plus connu ?',
    answer: 'Corée du Sud',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Okonomiyaki» est-il le plus connu ?',
    answer: 'Japon',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Takoyaki» est-il le plus connu ?',
    answer: 'Japon',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Tonkatsu» est-il le plus connu ?',
    answer: 'Japon',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Mapo tofu» est-il le plus connu ?',
    answer: 'Chine',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Hot pot» est-il le plus connu ?',
    answer: 'Chine',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Xiaolongbao» est-il le plus connu ?',
    answer: 'Chine',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Dim sum» est-il le plus connu ?',
    answer: 'Chine',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Pad Thai» est-il le plus connu ?',
    answer: 'Thaïlande',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Tom yum» est-il le plus connu ?',
    answer: 'Thaïlande',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Green curry» est-il le plus connu ?',
    answer: 'Thaïlande',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bánh mì» est-il le plus connu ?',
    answer: 'Viêt Nam',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bún chả» est-il le plus connu ?',
    answer: 'Viêt Nam',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Phở» est-il le plus connu ?',
    answer: 'Viêt Nam',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Nasi goreng» est-il le plus connu ?',
    answer: 'Indonésie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Rendang» est-il le plus connu ?',
    answer: 'Indonésie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Satay» est-il le plus connu ?',
    answer: 'Indonésie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Nasi kerabu» est-il le plus connu ?',
    answer: 'Malaisie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Nasi lemak» est-il le plus connu ?',
    answer: 'Malaisie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Adobo» est-il le plus connu ?',
    answer: 'Philippines',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Sinigang» est-il le plus connu ?',
    answer: 'Philippines',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Pav bhaji» est-il le plus connu ?',
    answer: 'Inde',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Dosa» est-il le plus connu ?',
    answer: 'Inde',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Chole bhature» est-il le plus connu ?',
    answer: 'Inde',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Butter chicken» est-il le plus connu ?',
    answer: 'Inde',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Chapli kebab» est-il le plus connu ?',
    answer: 'Pakistan',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Chicken karahi» est-il le plus connu ?',
    answer: 'Pakistan',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Sel roti» est-il le plus connu ?',
    answer: 'Népal',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Dal bhat» est-il le plus connu ?',
    answer: 'Népal',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Koshari» est-il le plus connu ?',
    answer: 'Egypte',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Ful medames» est-il le plus connu ?',
    answer: 'Egypte',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Tagine» est-il le plus connu ?',
    answer: 'Maroc',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Harira» est-il le plus connu ?',
    answer: 'Maroc',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Injera with doro wat» est-il le plus connu ?',
    answer: 'Ethiopie',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Egusi soup» est-il le plus connu ?',
    answer: 'Nigéria',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Waakye» est-il le plus connu ?',
    answer: 'Ghana',
    group: 'dish-country',
  },
  {
    prompt: 'Dans quel pays le plat «Bobotie» est-il le plus connu ?',
    answer: 'Afrique du Sud',
    group: 'dish-country',
  },
];

export const FOOD_AROUND_WORLD_FR_PACK = defineQuizPack({
  id: 'food-around-world-fr',
  seriesId: 'food-around-world',
  languageCode: 'fr',
  title: 'Saveurs du monde',
  description: 'Associez chaque plat au pays auquel il est lié',
  icon: 'restaurant',
  categoryId: 'food',
  categoryLabel: 'Cuisine et quotidien',
  questions: questionsFromFacts(facts),
});
