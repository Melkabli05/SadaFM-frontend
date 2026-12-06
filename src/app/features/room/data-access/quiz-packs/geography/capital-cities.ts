import { defineQuizPack } from '../quiz-pack.factory';

export const CAPITAL_CITIES_PACK = defineQuizPack({
  id: 'capital-cities',
  title: 'Capital cities',
  description: 'Find the city behind the country name',
  icon: 'location_city',
  categoryId: 'geography',
  categoryLabel: 'Geography & Travel',
  questions: [
    {
      prompt: 'A friend says Toronto is Canada’s capital. Which city is actually the capital?',
      options: ['Ottawa', 'Montreal', 'Vancouver', 'Calgary'],
      answerIndex: 0,
    },
    {
      prompt: 'You arrive in Rabat for the weekend. Which country are you visiting?',
      options: ['Tunisia', 'Morocco', 'Algeria', 'Egypt'],
      answerIndex: 1,
    },
    {
      prompt: 'Which Icelandic city is the country’s capital?',
      options: ['Akureyri', 'Keflavík', 'Reykjavík', 'Selfoss'],
      answerIndex: 2,
    },
    {
      prompt: 'A first-time visitor lands in Tokyo. Which country are they in?',
      options: ['South Korea', 'China', 'Thailand', 'Japan'],
      answerIndex: 3,
    },
    {
      prompt: 'Rio de Janeiro is famous, but which city is Brazil’s capital?',
      options: ['Brasília', 'São Paulo', 'Salvador', 'Recife'],
      answerIndex: 0,
    },
    {
      prompt: 'Which Australian city is the capital, even though Sydney is larger?',
      options: ['Melbourne', 'Canberra', 'Perth', 'Brisbane'],
      answerIndex: 1,
    },
    {
      prompt: 'Which city would you visit for South Korea’s capital district?',
      options: ['Busan', 'Incheon', 'Seoul', 'Daegu'],
      answerIndex: 2,
    },
    {
      prompt: 'Nairobi is the capital of which East African country?',
      options: ['Uganda', 'Rwanda', 'Ethiopia', 'Kenya'],
      answerIndex: 3,
    },
    {
      prompt: 'Which city is Peru’s capital and sits on its Pacific coast?',
      options: ['Lima', 'Cusco', 'Arequipa', 'Trujillo'],
      answerIndex: 0,
    },
    {
      prompt: 'Bangkok is the capital of which country?',
      options: ['Vietnam', 'Thailand', 'Cambodia', 'Laos'],
      answerIndex: 1,
    },
    {
      prompt: 'You’re looking at the Acropolis in which European capital?',
      options: ['Rome', 'Athens', 'Sofia', 'Nicosia'],
      answerIndex: 1,
    },
    {
      prompt: 'Oslo is the capital of which Nordic country?',
      options: ['Sweden', 'Denmark', 'Finland', 'Norway'],
      answerIndex: 3,
    },
    {
      prompt: 'Dodoma is the capital of which country?',
      options: ['Tanzania', 'Zambia', 'Malawi', 'Mozambique'],
      answerIndex: 0,
    },
    {
      prompt: 'Which city is New Zealand’s capital, at the southern end of the North Island?',
      options: ['Auckland', 'Wellington', 'Christchurch', 'Dunedin'],
      answerIndex: 1,
    },
    {
      prompt: 'Istanbul spans two continents. Which city is Turkey’s capital?',
      options: ['Izmir', 'Bursa', 'Ankara', 'Antalya'],
      answerIndex: 2,
    },
    {
      prompt: 'Buenos Aires is the capital of which South American country?',
      options: ['Uruguay', 'Chile', 'Paraguay', 'Argentina'],
      answerIndex: 3,
    },
    {
      prompt: 'Which capital sits beside the Nile and is Egypt’s largest city?',
      options: ['Cairo', 'Alexandria', 'Luxor', 'Aswan'],
      answerIndex: 0,
    },
    {
      prompt: 'Vienna is the capital of which country?',
      options: ['Switzerland', 'Austria', 'Hungary', 'Czechia'],
      answerIndex: 1,
    },
    {
      prompt: 'Santiago is the capital of which long, Pacific-facing country?',
      options: ['Ecuador', 'Bolivia', 'Chile', 'Peru'],
      answerIndex: 2,
    },
    {
      prompt: 'Which city is the capital of Portugal?',
      options: ['Porto', 'Faro', 'Coimbra', 'Lisbon'],
      answerIndex: 3,
    },
  ],
});
