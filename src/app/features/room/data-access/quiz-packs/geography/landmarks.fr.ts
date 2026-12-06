import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import type { QuizPackFact } from '../quiz-pack.model';

const facts: readonly QuizPackFact[] = [
  {
    prompt: 'Vous vous trouvez devant la tour Eiffel. Dans quelle ville êtes-vous ?',
    answer: 'Paris',
    group: 'landmark-core',
  },
  {
    prompt: 'Dans quelle ville peut-on visiter le Colisée ?',
    answer: 'Rome',
    group: 'landmark-core',
  },
  {
    prompt: 'Dans quel pays se trouvent les célèbres bâtiments taillés dans la roche de Pétra ?',
    answer: 'Jordanie',
    group: 'landmark-core',
  },
  {
    prompt: 'Dans quel pays le Machu Picchu se trouve-t-il en hauteur dans les Andes ?',
    answer: 'Pérou',
    group: 'landmark-core',
  },
  {
    prompt: 'Le Taj Mahal se dresse à Agra. Dans quel pays se trouve Agra ?',
    answer: 'Inde',
    group: 'landmark-core',
  },
  {
    prompt: 'Dans quelle ville australienne se trouve l’Opéra de Sydney ?',
    answer: 'Sidney',
    group: 'landmark-core',
  },
  {
    prompt: 'Quelle ville brésilienne surplombe le Christ Rédempteur ?',
    answer: 'Rio de Janeiro',
    group: 'landmark-core',
  },
  {
    prompt: 'La Sagrada Família est un monument de quelle ville ?',
    answer: 'Barcelone',
    group: 'landmark-core',
  },
  {
    prompt: "Le Golden Gate Bridge traverse l'entrée de la baie à côté de quelle ville ?",
    answer: 'San Francisco',
    group: 'landmark-core',
  },
  {
    prompt: 'Dans quel pays Angkor Wat est-il un vaste complexe de temples ?',
    answer: 'Cambodge',
    group: 'landmark-core',
  },
  {
    prompt: 'Stonehenge se trouve dans la plaine de Salisbury, dans quelle partie du Royaume-Uni ?',
    answer: 'Angleterre',
    group: 'landmark-core',
  },
  {
    prompt: 'Sur quelle île se trouve le mont Fuji, la plus haute montagne du Japon ?',
    answer: 'Honshū',
    group: 'landmark-core',
  },
  {
    prompt: "Le Burj Khalifa s'élève au-dessus de quelle ville ?",
    answer: 'Dubaï',
    group: 'landmark-core',
  },
  {
    prompt: "L'Acropole, avec le Parthénon, surplombe quelle ville ?",
    answer: 'Athènes',
    group: 'landmark-core',
  },
  {
    prompt:
      'La Grande Pyramide de Khéops se trouve sur le plateau de Gizeh, près de quelle ville ?',
    answer: 'Le Caire',
    group: 'landmark-core',
  },
  {
    prompt: 'Chichén Itzá est une ancienne ville maya sur quelle péninsule mexicaine ?',
    answer: 'Yucatán',
    group: 'landmark-core',
  },
  {
    prompt: 'Les statues moai de Rapa Nui se dressent sur une île qui appartient à quel pays ?',
    answer: 'Chili',
    group: 'landmark-core',
  },
  {
    prompt: 'Sainte-Sophie se trouve à Istanbul, une ville de quel pays ?',
    answer: 'Turquie',
    group: 'landmark-core',
  },
  {
    prompt: 'Le musée du Louvre est au bord de la Seine dans quelle ville ?',
    answer: 'Paris',
    group: 'landmark-core',
  },
  {
    prompt: "La Grande Muraille s'étend au nord de quel pays ?",
    answer: 'Chine',
    group: 'landmark-core',
  },
  {
    prompt: 'Où peut-on voir Table Mountain, qui surplombe Le Cap ?',
    answer: 'Le Cap, Afrique du Sud',
    group: 'landmark-location',
  },
  {
    prompt: 'Dans quel pays se trouve le mont Kilimandjaro ?',
    answer: 'Tanzanie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la Statue de la Liberté ?',
    answer: 'New York, États-Unis',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on visiter la Grande Mosquée de Djenné ?',
    answer: 'Djenné, Mali',
    group: 'landmark-location',
  },
  {
    prompt: 'Dans quel pays se trouve le Salar d’Uyuni ?',
    answer: 'Département de Potosí, Bolivie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où se trouve Aoraki / mont Cook ?',
    answer: 'Canterbury, Nouvelle-Zélande',
    group: 'landmark-location',
  },
  {
    prompt: 'Où se trouvent les falaises de Moher ?',
    answer: 'Comté de Clare, Irlande',
    group: 'landmark-location',
  },
  {
    prompt: 'Où se trouve Preikestolen, aussi appelé Pulpit Rock ?',
    answer: 'Rogaland, Norvège',
    group: 'landmark-location',
  },
  {
    prompt: 'Dans quel État américain se trouve le mémorial du mont Rushmore ?',
    answer: 'Dakota du Sud, États-Unis',
    group: 'landmark-location',
  },
  {
    prompt: 'Où se trouve l’ancienne cité de Teotihuacan ?',
    answer: 'État de Mexico, Mexique',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver Big Ben ?',
    answer: 'Londres, Angleterre',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la Porte de Brandebourg ?',
    answer: 'Berlin, Allemagne',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le château de Neuschwanstein ?',
    answer: 'Bavière, Allemagne',
    group: 'landmark-location',
  },
  {
    prompt: 'Dans quelle ville peut-on visiter le Temple d’Or, ou Harmandir Sahib ?',
    answer: 'Amritsar, Inde',
    group: 'landmark-location',
  },
  {
    prompt: 'Où se trouve le Grand Sphinx de Gizeh ?',
    answer: 'Gizeh, Égypte',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver Borobudur ?',
    answer: 'Java central, Indonésie',
    group: 'landmark-location',
  },
  {
    prompt: 'Dans quel pays se trouve le château de Malbork ?',
    answer: 'Voïvodie de Poméranie, Pologne',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver Abou Simbel ?',
    answer: 'Assouan, Egypte',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la Mosquée Bleue ?',
    answer: 'Istanbul, Turquie',
    group: 'landmark-location',
  },
  {
    prompt: 'Dans quel pays s’étend le désert d’Atacama ?',
    answer: 'Région d’Antofagasta, Chili',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la Grande Mosquée Cheikh Zayed ?',
    answer: 'Abou Dhabi, Émirats arabes unis',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la Grande Mosquée de Cordoue ?',
    answer: 'Cordoue, Espagne',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver l’Alhambra ?',
    answer: 'Grenade, Espagne',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le château de Versailles ?',
    answer: 'Versailles, France',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le Mont-Saint-Michel ?',
    answer: 'Normandie, France',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la Tour Penchée de Pise ?',
    answer: 'Pise, Italie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la cathédrale de Florence ?',
    answer: 'Florence, Italie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la basilique Saint-Pierre ?',
    answer: 'Cité du Vatican',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le Tower Bridge ?',
    answer: 'Londres, Angleterre',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le château d’Édimbourg ?',
    answer: 'Édimbourg, Écosse',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le Pont Charles ?',
    answer: 'Prague, Tchéquie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où se trouve le château de Schönbrunn ?',
    answer: 'Vienne, Autriche',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le bâtiment du Parlement hongrois ?',
    answer: 'Budapest, Hongrie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le château de Bran ?',
    answer: 'Comté de Brașov, Roumanie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le monastère de Rila ?',
    answer: 'Province de Kyoustendil, Bulgarie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la vieille ville de Kotor ?',
    answer: 'Kotor, Monténégro',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver les remparts de la ville de Dubrovnik ?',
    answer: 'Dubrovnik, Croatie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver Stari Most ?',
    answer: 'Mostar, Bosnie-Herzégovine',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la forteresse de Belgrade ?',
    answer: 'Belgrade, Serbie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver l’hôtel de ville de Stockholm ?',
    answer: 'Stockholm, Suède',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la statue de La Petite Sirène ?',
    answer: 'Copenhague, Danemark',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la forteresse maritime de Suomenlinna ?',
    answer: 'Helsinki, Finlande',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver l’Opéra d’Oslo ?',
    answer: 'Oslo, Norvège',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver Hallgrímskirkja ?',
    answer: 'Reykjavik, Islande',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la vieille ville de Tallinn ?',
    answer: 'Tallinn, Estonie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la Maison des Têtes Noires ?',
    answer: 'Riga, Lettonie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la cathédrale de Vilnius ?',
    answer: 'Vilnius, Lituanie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver la Laure de Kyiv Petchersk ?',
    answer: 'Kyiv, Ukraine',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver la forteresse de Narikala ?',
    answer: 'Tbilissi, Géorgie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le temple Garni ?',
    answer: 'Province de Kotayk, Arménie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver des tours de flammes ?',
    answer: 'Bakou, Azerbaïdjan',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver Persépolis ?',
    answer: 'Province du Fars, Iran',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouve-t-on la place Naqsh-e Jahan ?',
    answer: 'Ispahan, Iran',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le Wadi Rum ?',
    answer: "Gouvernorat d'Aqaba, Jordanie",
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver les temples de Bagan ?',
    answer: 'Région de Mandalay, Birmanie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver la pagode Shwedagon ?',
    answer: 'Rangoon, Birmanie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la baie de Hạ Long ?',
    answer: 'Quảng Ninh, Vietnam',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le Wat Arun ?',
    answer: 'Bangkok, Thaïlande',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le Grand Palais ?',
    answer: 'Bangkok, Thaïlande',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver Marina Bay Sands ?',
    answer: 'Singapour',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver les tours Petronas ?',
    answer: 'Kuala Lumpur, Malaisie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver les rizières en terrasses de Banaue ?',
    answer: 'Ifugao, Philippines',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le Grand Bouddha de Kamakura ?',
    answer: 'Kamakura, Japon',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver la Cité Interdite ?',
    answer: 'Pékin, Chine',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver l’Armée de Terre Cuite ?',
    answer: "Xi'an, Chine",
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le Palais du Potala ?',
    answer: 'Lhassa, Chine',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver Taipei 101 ?',
    answer: 'Taipei, Taïwan',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le palais Gyeongbokgung ?',
    answer: 'Séoul, Corée du Sud',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le château de Himeji ?',
    answer: 'Himeji, Japon',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le mont Everest ?',
    answer: 'Frontière Népal-Chine',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver Sigiriya ?',
    answer: 'Province centrale, Sri Lanka',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver Paro Taktsang ?',
    answer: 'Vallée de Paro, Bhoutan',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver le fort de Lahore ?',
    answer: 'Lahore, Pakistan',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver la Porte de l’Inde ?',
    answer: 'Bombay, Inde',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver le Mémorial Victoria ?',
    answer: 'Calcutta, Inde',
    group: 'landmark-location',
  },
  {
    prompt: 'Où trouver le Fort Rouge ?',
    answer: 'Delhi, Inde',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver la Grande Barrière de Corail ?',
    answer: 'Queensland, Australie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où peut-on trouver Uluru ?',
    answer: 'Territoire du Nord, Australie',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver Milford Sound?',
    answer: 'Île du Sud, Nouvelle-Zélande',
    group: 'landmark-location',
  },
  {
    prompt: 'Où pouvez-vous trouver le plateau de tournage de Hobbiton ?',
    answer: 'Matamata, Nouvelle-Zélande',
    group: 'landmark-location',
  },
];

export const LANDMARKS_FR_PACK = defineQuizPack({
  id: 'landmarks-fr',
  seriesId: 'landmarks',
  languageCode: 'fr',
  title: 'Parcours des monuments',
  description: 'Retrouvez ces lieux célèbres sur la carte',
  icon: 'landscape',
  categoryId: 'geography',
  categoryLabel: 'Géographie et voyages',
  questions: questionsFromFacts(facts),
});
