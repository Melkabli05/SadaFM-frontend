import { defineQuizPack } from '../quiz-pack.factory';

export const LANDMARKS_PACK = defineQuizPack({
  id: 'landmarks',
  title: 'Landmark trail',
  description: 'Place famous sights on the map',
  icon: 'landscape',
  categoryId: 'geography',
  categoryLabel: 'Geography & Travel',
  questions: [
    {
      prompt: 'You look up at the Eiffel Tower. Which city are you in?',
      options: ['Paris', 'Lyon', 'Brussels', 'Geneva'],
      answerIndex: 0,
    },
    {
      prompt: 'The Colosseum is one of the first sights many visitors look for in which city?',
      options: ['Athens', 'Rome', 'Naples', 'Florence'],
      answerIndex: 1,
    },
    {
      prompt: 'Petra’s famous rock-cut buildings are in which country?',
      options: ['Lebanon', 'Egypt', 'Jordan', 'Oman'],
      answerIndex: 2,
    },
    {
      prompt: 'Machu Picchu stands high in the Andes of which country?',
      options: ['Bolivia', 'Ecuador', 'Chile', 'Peru'],
      answerIndex: 3,
    },
    {
      prompt: 'The Taj Mahal stands in Agra. Which country is Agra in?',
      options: ['India', 'Pakistan', 'Nepal', 'Bangladesh'],
      answerIndex: 0,
    },
    {
      prompt: 'The sails of the Opera House look over which Australian harbor city?',
      options: ['Melbourne', 'Sydney', 'Perth', 'Adelaide'],
      answerIndex: 1,
    },
    {
      prompt: 'Christ the Redeemer overlooks which Brazilian city?',
      options: ['Brasília', 'Salvador', 'Rio de Janeiro', 'São Paulo'],
      answerIndex: 2,
    },
    {
      prompt: 'The still-unfinished Sagrada Família is a landmark of which city?',
      options: ['Madrid', 'Seville', 'Valencia', 'Barcelona'],
      answerIndex: 3,
    },
    {
      prompt: 'The Golden Gate Bridge crosses the entrance to the bay beside which city?',
      options: ['San Francisco', 'Seattle', 'Los Angeles', 'San Diego'],
      answerIndex: 0,
    },
    {
      prompt: 'Angkor Wat is a vast temple complex in which country?',
      options: ['Thailand', 'Cambodia', 'Laos', 'Vietnam'],
      answerIndex: 1,
    },
    {
      prompt: 'Stonehenge stands on Salisbury Plain in which part of the United Kingdom?',
      options: ['Scotland', 'Wales', 'England', 'Northern Ireland'],
      answerIndex: 2,
    },
    {
      prompt: 'Mount Fuji, Japan’s highest mountain, is on which island?',
      options: ['Hokkaido', 'Kyushu', 'Shikoku', 'Honshu'],
      answerIndex: 3,
    },
    {
      prompt: 'The Burj Khalifa rises above which city?',
      options: ['Dubai', 'Abu Dhabi', 'Doha', 'Riyadh'],
      answerIndex: 0,
    },
    {
      prompt: 'The Acropolis, with the Parthenon, overlooks which city?',
      options: ['Istanbul', 'Athens', 'Thessaloniki', 'Heraklion'],
      answerIndex: 1,
    },
    {
      prompt: 'The Great Pyramid of Khufu is on the Giza Plateau, near which city?',
      options: ['Alexandria', 'Luxor', 'Cairo', 'Aswan'],
      answerIndex: 2,
    },
    {
      prompt: 'Chichén Itzá is an ancient Maya city on which Mexican peninsula?',
      options: ['Baja California', 'Yucatán', 'Osa', 'Nicoya'],
      answerIndex: 1,
    },
    {
      prompt: 'The moai statues of Rapa Nui stand on an island that belongs to which country?',
      options: ['Chile', 'Peru', 'New Zealand', 'Ecuador'],
      answerIndex: 0,
    },
    {
      prompt: 'Hagia Sophia stands in Istanbul, a city in which country?',
      options: ['Greece', 'Bulgaria', 'Türkiye', 'Georgia'],
      answerIndex: 2,
    },
    {
      prompt: 'The Louvre Museum is beside the Seine in which city?',
      options: ['London', 'Paris', 'Vienna', 'Madrid'],
      answerIndex: 1,
    },
    {
      prompt: 'The Great Wall stretches across the north of which country?',
      options: ['Mongolia', 'India', 'Japan', 'China'],
      answerIndex: 3,
    },
  ],
});
