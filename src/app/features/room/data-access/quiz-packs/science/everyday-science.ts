import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';

const additionalScienceFacts = [
  { prompt: 'Which planet is closest to the Sun?', answer: 'Mercury', group: 'space' },
  { prompt: 'Which planet is second from the Sun?', answer: 'Venus', group: 'space' },
  { prompt: 'Which planet is the largest in our solar system?', answer: 'Jupiter', group: 'space' },
  { prompt: 'Which planet is often called the red planet?', answer: 'Mars', group: 'space' },
  { prompt: 'Which planet is known for its bright ring system?', answer: 'Saturn', group: 'space' },
  {
    prompt: 'Which planet spins with its axis tilted almost sideways?',
    answer: 'Uranus',
    group: 'space',
  },
  { prompt: 'Which planet is farthest from the Sun?', answer: 'Neptune', group: 'space' },
  { prompt: 'Which planet is home to humans?', answer: 'Earth', group: 'space' },
  { prompt: 'Which organ pumps blood around the body?', answer: 'Heart', group: 'body' },
  {
    prompt: 'Which organs filter waste from the blood to make urine?',
    answer: 'Kidneys',
    group: 'body',
  },
  { prompt: 'What is the body’s largest organ?', answer: 'Skin', group: 'body' },
  {
    prompt: 'Which organs take oxygen into the blood when you breathe?',
    answer: 'Lungs',
    group: 'body',
  },
  { prompt: 'Which organ makes insulin?', answer: 'Pancreas', group: 'body' },
  { prompt: 'Which organ produces bile to help digest fats?', answer: 'Liver', group: 'body' },
  {
    prompt: 'Which organ coordinates thought, memory, and movement?',
    answer: 'Brain',
    group: 'body',
  },
  {
    prompt: 'Where does much of the digestion and nutrient absorption happen?',
    answer: 'Small intestine',
    group: 'body',
  },
  {
    prompt: 'Which mammal lays eggs and has a duck-like bill?',
    answer: 'Platypus',
    group: 'animals',
  },
  {
    prompt: 'What is the largest living land animal?',
    answer: 'African elephant',
    group: 'animals',
  },
  {
    prompt: 'Which land animal is famous for its short bursts of speed?',
    answer: 'Cheetah',
    group: 'animals',
  },
  { prompt: 'Which lizard can change its skin color?', answer: 'Chameleon', group: 'animals' },
  {
    prompt: 'What do we call a young frog before it grows legs?',
    answer: 'Tadpole',
    group: 'animals',
  },
  {
    prompt: 'Which insect gathers nectar and helps pollinate flowers?',
    answer: 'Honeybee',
    group: 'animals',
  },
  { prompt: 'Which nocturnal bird can turn its head far around?', answer: 'Owl', group: 'animals' },
  {
    prompt: 'Which sea mammal uses echolocation to find its way?',
    answer: 'Dolphin',
    group: 'animals',
  },
  {
    prompt: 'What are small balls of ice that fall from storm clouds called?',
    answer: 'Hail',
    group: 'weather',
  },
  {
    prompt: 'What do we call frozen water crystals that fall from clouds?',
    answer: 'Snow',
    group: 'weather',
  },
  {
    prompt: 'What is a cloud of tiny water droplets close to the ground?',
    answer: 'Fog',
    group: 'weather',
  },
  {
    prompt: 'What bright electrical flash can appear during a thunderstorm?',
    answer: 'Lightning',
    group: 'weather',
  },
  {
    prompt: 'What sound follows lightning when air rapidly expands?',
    answer: 'Thunder',
    group: 'weather',
  },
  {
    prompt: 'What colored arc can appear when sunlight meets rain?',
    answer: 'Rainbow',
    group: 'weather',
  },
  {
    prompt: 'What are water droplets on cool grass in the morning called?',
    answer: 'Dew',
    group: 'weather',
  },
  { prompt: 'What is moving air called?', answer: 'Wind', group: 'weather' },
  {
    prompt: 'Which plant part usually absorbs water from the soil?',
    answer: 'Roots',
    group: 'plants',
  },
  {
    prompt: 'Which plant part captures most sunlight for photosynthesis?',
    answer: 'Leaves',
    group: 'plants',
  },
  {
    prompt: 'What powdery material do flowers transfer during pollination?',
    answer: 'Pollen',
    group: 'plants',
  },
  { prompt: 'What part of a plant can grow into a new plant?', answer: 'Seed', group: 'plants' },
  {
    prompt: 'Which plant structure supports leaves and carries water upward?',
    answer: 'Stem',
    group: 'plants',
  },
  {
    prompt: 'What green pigment helps plants capture light?',
    answer: 'Chlorophyll',
    group: 'plants',
  },
  {
    prompt: 'Which tissue carries water from roots toward leaves?',
    answer: 'Xylem',
    group: 'plants',
  },
  {
    prompt: 'Which flower parts often attract pollinators with color and scent?',
    answer: 'Petals',
    group: 'plants',
  },
  {
    prompt: 'Which element makes up much of the air we breathe?',
    answer: 'Nitrogen',
    group: 'chemistry',
  },
  { prompt: 'Which element do humans need for respiration?', answer: 'Oxygen', group: 'chemistry' },
  {
    prompt: 'Which element is the main building block of organic molecules?',
    answer: 'Carbon',
    group: 'chemistry',
  },
  {
    prompt: 'Which light gas is used in party balloons because it is nonflammable?',
    answer: 'Helium',
    group: 'chemistry',
  },
  {
    prompt: 'Which element is the lightest on the periodic table?',
    answer: 'Hydrogen',
    group: 'chemistry',
  },
  {
    prompt: 'What is the chemical name for ordinary table salt?',
    answer: 'Sodium chloride',
    group: 'chemistry',
  },
  {
    prompt: 'Which metal gives many old tools their familiar reddish-brown rust?',
    answer: 'Iron',
    group: 'chemistry',
  },
  {
    prompt: 'Which reddish metal is commonly used in electrical wiring?',
    answer: 'Copper',
    group: 'chemistry',
  },
  {
    prompt: 'What travels through air as vibrations that we hear?',
    answer: 'Sound',
    group: 'physics',
  },
  {
    prompt: 'What happens when light bounces off a mirror?',
    answer: 'Reflection',
    group: 'physics',
  },
  { prompt: 'What force pulls objects toward Earth?', answer: 'Gravity', group: 'physics' },
  {
    prompt: 'What force resists sliding between two surfaces?',
    answer: 'Friction',
    group: 'physics',
  },
  { prompt: 'What is force spread over an area called?', answer: 'Pressure', group: 'physics' },
  { prompt: 'What force can pull iron toward a magnet?', answer: 'Magnetism', group: 'physics' },
  {
    prompt: 'What is the movement of electric charge called?',
    answer: 'Electric current',
    group: 'physics',
  },
  {
    prompt: 'What property makes an object resist changes to its motion?',
    answer: 'Inertia',
    group: 'physics',
  },
  {
    prompt: 'What is molten rock called after it reaches Earth’s surface?',
    answer: 'Lava',
    group: 'earth',
  },
  {
    prompt: 'What is molten rock called while it is still underground?',
    answer: 'Magma',
    group: 'earth',
  },
  {
    prompt: 'What is the breaking down of rock by wind or water called?',
    answer: 'Weathering',
    group: 'earth',
  },
  {
    prompt: 'What is the movement of worn rock and soil called?',
    answer: 'Erosion',
    group: 'earth',
  },
  {
    prompt: 'What do we call preserved remains or traces of ancient life?',
    answer: 'Fossils',
    group: 'earth',
  },
  {
    prompt: 'What is a large, slow-moving mass of ice on land called?',
    answer: 'Glacier',
    group: 'earth',
  },
  {
    prompt: 'What landform can form where a river spreads into the sea?',
    answer: 'Delta',
    group: 'earth',
  },
  {
    prompt: 'What is the thick layer between Earth’s crust and core called?',
    answer: 'Mantle',
    group: 'earth',
  },
  {
    prompt: 'What household device moves heat from inside to outside?',
    answer: 'Refrigerator',
    group: 'home',
  },
  {
    prompt: 'What kitchen appliance turns electrical energy into quick heat for toast?',
    answer: 'Toaster',
    group: 'home',
  },
  {
    prompt: 'What device automatically adjusts heating to a chosen temperature?',
    answer: 'Thermostat',
    group: 'home',
  },
  {
    prompt: 'What appliance uses a rotating drum to wash clothes?',
    answer: 'Washing machine',
    group: 'home',
  },
  {
    prompt: 'What kitchen tool measures the temperature inside food?',
    answer: 'Food thermometer',
    group: 'home',
  },
  {
    prompt: 'What device uses a fan and hot air to dry wet hair?',
    answer: 'Hair dryer',
    group: 'home',
  },
  {
    prompt: 'What appliance removes crumbs from floors using suction?',
    answer: 'Vacuum cleaner',
    group: 'home',
  },
  {
    prompt: 'What small device senses smoke and sounds an alarm?',
    answer: 'Smoke detector',
    group: 'home',
  },
  {
    prompt: 'Which part controls how much light enters by changing the pupil’s size?',
    answer: 'Iris',
    group: 'senses',
  },
  {
    prompt: 'Which part of the eye contains light-sensitive cells?',
    answer: 'Retina',
    group: 'senses',
  },
  {
    prompt: 'Which inner-ear structures help the body keep its balance?',
    answer: 'Semicircular canals',
    group: 'senses',
  },
  {
    prompt: 'What thin membrane vibrates when sound enters the ear?',
    answer: 'Eardrum',
    group: 'senses',
  },
  {
    prompt: 'Which nerve carries visual signals from the eye to the brain?',
    answer: 'Optic nerve',
    group: 'senses',
  },
  {
    prompt: 'What tiny structures on the tongue help detect flavors?',
    answer: 'Taste buds',
    group: 'senses',
  },
  { prompt: 'Which organ detects airborne molecules as odors?', answer: 'Nose', group: 'senses' },
  {
    prompt: 'Which body organ detects touch, warmth, and pressure?',
    answer: 'Skin',
    group: 'senses',
  },
] as const;

export const EVERYDAY_SCIENCE_PACK = defineQuizPack({
  id: 'everyday-science',
  seriesId: 'everyday-science',
  languageCode: 'en',
  title: 'Everyday science',
  description: 'Small mysteries from home and the street',
  icon: 'science',
  categoryId: 'science',
  categoryLabel: 'Science & Nature',
  questions: [
    {
      prompt: 'Why does salt help melt ice on a road?',
      options: [
        'It lowers water’s freezing point.',
        'It gives the ice extra heat.',
        'It makes the ice absorb sunlight.',
        'It turns ice into water vapor.',
      ],
      answerIndex: 0,
    },
    {
      prompt: 'What gas produced by yeast helps bread dough rise?',
      options: ['Oxygen', 'Carbon dioxide', 'Helium', 'Nitrogen'],
      answerIndex: 1,
    },
    {
      prompt: 'Which pigment helps most plant leaves look green?',
      options: ['Melanin', 'Keratin', 'Chlorophyll', 'Hemoglobin'],
      answerIndex: 2,
    },
    {
      prompt:
        'A cold glass gets wet on the outside on a warm day. Where did the droplets come from?',
      options: [
        'They leaked through the glass.',
        'The glass created new water.',
        'Water rose out from inside.',
        'Water vapor in the air condensed.',
      ],
      answerIndex: 3,
    },
    {
      prompt: 'Why does the daytime sky usually look blue?',
      options: [
        'Air scatters blue light more than red light.',
        'The ocean reflects blue onto the sky.',
        'Clouds paint the sky blue.',
        'Blue light travels through space more slowly.',
      ],
      answerIndex: 0,
    },
    {
      prompt: 'Sound travels faster through water than through which familiar medium?',
      options: ['Steel', 'Air', 'Glass', 'Wood'],
      answerIndex: 1,
    },
    {
      prompt: 'The bubbles in sparkling water are mostly made of which gas?',
      options: ['Oxygen', 'Hydrogen', 'Carbon dioxide', 'Nitrogen'],
      answerIndex: 2,
    },
    {
      prompt: 'Why does a cut apple often turn brown after it sits out?',
      options: [
        'Its sugar freezes.',
        'Its water becomes salt.',
        'Its skin grows back.',
        'Its exposed surface reacts with oxygen.',
      ],
      answerIndex: 3,
    },
    {
      prompt: 'A battery powers a small lamp. What kind of energy conversion happens inside it?',
      options: [
        'Chemical energy to electrical energy',
        'Sound energy to light energy',
        'Heat energy to chemical energy',
        'Light energy to motion',
      ],
      answerIndex: 0,
    },
    {
      prompt: 'What three things help form a rainbow in raindrops?',
      options: [
        'Absorption, freezing, and melting',
        'Refraction, reflection, and dispersion',
        'Magnetism, pressure, and heat',
        'Evaporation, shadow, and sound',
      ],
      answerIndex: 1,
    },
    {
      prompt: 'A car stops suddenly, but your body keeps moving forward. Which idea explains why?',
      options: ['Buoyancy', 'Condensation', 'Inertia', 'Fermentation'],
      answerIndex: 2,
    },
    {
      prompt: 'What does a solar panel turn sunlight into?',
      options: ['Sound', 'Wind', 'Stored water', 'Electrical energy'],
      answerIndex: 3,
    },
    {
      prompt: 'At sea level, pure water boils at about what temperature?',
      options: ['100°C', '50°C', '0°C', '150°C'],
      answerIndex: 0,
    },
    {
      prompt: 'Why can soap help water wash oily dirt from your hands?',
      options: [
        'Soap turns oil into salt.',
        'Soap helps oil mix with water so it can rinse away.',
        'Soap makes oil evaporate instantly.',
        'Soap freezes the oil.',
      ],
      answerIndex: 1,
    },
    {
      prompt: 'What mainly causes Earth’s seasons?',
      options: [
        'Earth moves much closer to the Sun in summer.',
        'The Moon blocks different amounts of sunlight.',
        'Earth’s axis is tilted as it orbits the Sun.',
        'The Sun changes its size each season.',
      ],
      answerIndex: 2,
    },
    {
      prompt:
        'A microwave oven heats leftovers. What absorbs much of the microwave energy in food?',
      options: ['Iron forks', 'Table salt only', 'Air pockets only', 'Water molecules'],
      answerIndex: 3,
    },
    {
      prompt: 'Which metal is attracted to an ordinary fridge magnet?',
      options: ['Iron', 'Copper', 'Aluminum', 'Gold'],
      answerIndex: 0,
    },
    {
      prompt: 'What does a thermometer measure?',
      options: ['Air pressure', 'Temperature', 'Wind speed', 'Mass'],
      answerIndex: 1,
    },
    {
      prompt: 'What kind of light does sunscreen help protect your skin from?',
      options: ['Radio waves', 'Sound waves', 'Ultraviolet light', 'Long-distance Wi-Fi'],
      answerIndex: 2,
    },
    {
      prompt: 'A refrigerator keeps food cool by doing what?',
      options: [
        'Creating cold from nothing',
        'Adding ice to the air',
        'Removing all air from the room',
        'Moving heat from inside to outside',
      ],
      answerIndex: 3,
    },
    ...questionsFromFacts(additionalScienceFacts),
  ],
});
