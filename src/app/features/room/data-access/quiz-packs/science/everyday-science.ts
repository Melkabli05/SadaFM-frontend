import { defineQuizPack } from '../quiz-pack.factory';

export const EVERYDAY_SCIENCE_PACK = defineQuizPack({
  id: 'everyday-science',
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
      prompt: 'A cold glass gets wet on the outside on a warm day. Where did the droplets come from?',
      options: ['They leaked through the glass.', 'The glass created new water.', 'Water rose out from inside.', 'Water vapor in the air condensed.'],
      answerIndex: 3,
    },
    {
      prompt: 'Why does the daytime sky usually look blue?',
      options: ['Air scatters blue light more than red light.', 'The ocean reflects blue onto the sky.', 'Clouds paint the sky blue.', 'Blue light travels through space more slowly.'],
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
      options: ['Its sugar freezes.', 'Its water becomes salt.', 'Its skin grows back.', 'Its exposed surface reacts with oxygen.'],
      answerIndex: 3,
    },
    {
      prompt: 'A battery powers a small lamp. What kind of energy conversion happens inside it?',
      options: ['Chemical energy to electrical energy', 'Sound energy to light energy', 'Heat energy to chemical energy', 'Light energy to motion'],
      answerIndex: 0,
    },
    {
      prompt: 'What three things help form a rainbow in raindrops?',
      options: ['Absorption, freezing, and melting', 'Refraction, reflection, and color separation', 'Magnetism, pressure, and heat', 'Evaporation, shadow, and sound'],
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
      options: ['Soap turns oil into salt.', 'Soap helps oil mix with water so it can rinse away.', 'Soap makes oil evaporate instantly.', 'Soap freezes the oil.'],
      answerIndex: 1,
    },
    {
      prompt: 'What mainly causes Earth’s seasons?',
      options: ['Earth moves much closer to the Sun in summer.', 'The Moon blocks different amounts of sunlight.', 'Earth’s axis is tilted as it orbits the Sun.', 'The Sun changes its size each season.'],
      answerIndex: 2,
    },
    {
      prompt: 'A microwave oven heats leftovers. What absorbs much of the microwave energy in food?',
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
      options: ['Creating cold from nothing', 'Adding ice to the air', 'Removing all air from the room', 'Moving heat from inside to outside'],
      answerIndex: 3,
    },
  ],
});
