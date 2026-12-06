import { defineQuizPack } from '../quiz-pack.factory';

export const FLAG_CLUES_PACK = defineQuizPack({
  id: 'flag-clues',
  title: 'Flags & countries',
  description: 'Read the colors, shapes, and symbols',
  icon: 'flag',
  categoryId: 'geography',
  categoryLabel: 'Geography & Travel',
  questions: [
    {
      prompt: 'A red circle sits in the middle of a white field. Which country’s flag is it?',
      options: ['Japan', 'Bangladesh', 'South Korea', 'Indonesia'],
      answerIndex: 0,
    },
    {
      prompt: 'A single red maple leaf fills the white band between two red bands. Which country?',
      options: ['Denmark', 'Canada', 'Austria', 'Peru'],
      answerIndex: 1,
    },
    {
      prompt: 'This red flag has a green five-pointed star in its center. Which country?',
      options: ['Tunisia', 'Turkey', 'Morocco', 'Pakistan'],
      answerIndex: 2,
    },
    {
      prompt: 'A yellow Nordic cross runs across a blue field. Which country uses this flag?',
      options: ['Finland', 'Norway', 'Denmark', 'Sweden'],
      answerIndex: 3,
    },
    {
      prompt: 'A white cross on a red square: which country’s flag is famously square?',
      options: ['Switzerland', 'Austria', 'Georgia', 'Tonga'],
      answerIndex: 0,
    },
    {
      prompt: 'A yellow diamond frames a blue globe on a green field. Which country?',
      options: ['Bolivia', 'Brazil', 'Ecuador', 'Colombia'],
      answerIndex: 1,
    },
    {
      prompt: 'A white crescent and star sit on a red field. Which country’s flag is this?',
      options: ['Algeria', 'Pakistan', 'Turkey', 'Malaysia'],
      answerIndex: 2,
    },
    {
      prompt: 'A golden eagle holds a snake while standing on a cactus. Which flag is it?',
      options: ['Egypt', 'Italy', 'Portugal', 'Mexico'],
      answerIndex: 3,
    },
    {
      prompt: 'Three horizontal bands run black, red, then gold. Which country?',
      options: ['Germany', 'Belgium', 'Netherlands', 'Lithuania'],
      answerIndex: 0,
    },
    {
      prompt: 'Light blue and white bands frame a golden sun. Which country’s flag?',
      options: ['Uruguay', 'Argentina', 'Honduras', 'El Salvador'],
      answerIndex: 1,
    },
    {
      prompt: 'One large yellow star and four smaller ones appear on a red field. Which country?',
      options: ['Vietnam', 'North Korea', 'China', 'Singapore'],
      answerIndex: 2,
    },
    {
      prompt: 'A red disc sits slightly left of center on a green field. Which country?',
      options: ['Japan', 'Pakistan', 'Palau', 'Bangladesh'],
      answerIndex: 3,
    },
    {
      prompt: 'Blue and white stripes are paired with a white cross in a blue corner. Which country?',
      options: ['Greece', 'Finland', 'Israel', 'Uruguay'],
      answerIndex: 0,
    },
    {
      prompt: 'Three vertical bands run green, white, and orange. Which country?',
      options: ['Italy', 'Ireland', 'India', 'Ivory Coast'],
      answerIndex: 1,
    },
    {
      prompt: 'A gold diagonal cross divides black and green triangles. Which island country?',
      options: ['Barbados', 'Trinidad and Tobago', 'Jamaica', 'Saint Lucia'],
      answerIndex: 2,
    },
    {
      prompt: 'This flag has two stacked triangular pennants and is not rectangular. Which country?',
      options: ['Bhutan', 'Sri Lanka', 'Mongolia', 'Nepal'],
      answerIndex: 3,
    },
    {
      prompt: 'A green Y-shape meets at the hoist, with red, blue, black, gold, and white. Which flag?',
      options: ['South Africa', 'Namibia', 'Kenya', 'Botswana'],
      answerIndex: 0,
    },
    {
      prompt: 'Blue, white, and red vertical bands appear from left to right. Which country?',
      options: ['Netherlands', 'France', 'Russia', 'Croatia'],
      answerIndex: 1,
    },
    {
      prompt: 'A green and red field is divided by a vertical line, with a small coat of arms. Which country?',
      options: ['Spain', 'Italy', 'Portugal', 'Hungary'],
      answerIndex: 2,
    },
    {
      prompt: 'A red-and-blue circle and four black trigrams sit on a white field. Which flag?',
      options: ['Mongolia', 'Japan', 'Vietnam', 'South Korea'],
      answerIndex: 3,
    },
  ],
});
