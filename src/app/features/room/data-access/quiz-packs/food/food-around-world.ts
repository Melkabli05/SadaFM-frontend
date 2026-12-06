import { defineQuizPack } from '../quiz-pack.factory';

export const FOOD_AROUND_WORLD_PACK = defineQuizPack({
  id: 'food-around-world',
  title: 'Food around the table',
  description: 'Dishes, ingredients, and kitchen know-how',
  icon: 'restaurant',
  categoryId: 'food',
  categoryLabel: 'Food & Everyday',
  questions: [
    {
      prompt: 'Miso soup gets its savory base from a paste usually made with what?',
      options: ['Fermented soybeans', 'Roasted sesame seeds', 'Dried chickpeas', 'Mashed potatoes'],
      answerIndex: 0,
    },
    {
      prompt: 'Kimchi is a Korean side dish made by fermenting vegetables, often which one?',
      options: ['Cucumber', 'Napa cabbage', 'Pumpkin', 'Eggplant'],
      answerIndex: 1,
    },
    {
      prompt: 'Falafel is often made from chickpeas or which other legume?',
      options: ['Green peas', 'Lentils', 'Fava beans', 'Peanuts'],
      answerIndex: 2,
    },
    {
      prompt: 'The tiny grains in couscous are traditionally made from which wheat product?',
      options: ['Oat bran', 'Cornmeal', 'Rye flour', 'Semolina'],
      answerIndex: 3,
    },
    {
      prompt: 'A tagine is both a slow-cooked North African dish and what piece of cookware?',
      options: ['A clay pot with a cone-shaped lid', 'A flat iron griddle', 'A woven steaming basket', 'A stone mortar'],
      answerIndex: 0,
    },
    {
      prompt: 'Poutine pairs fries with gravy and what kind of cheese?',
      options: ['Blue cheese', 'Cheese curds', 'Ricotta', 'Parmesan'],
      answerIndex: 1,
    },
    {
      prompt: 'Paella is closely associated with Valencia. What is its main grain?',
      options: ['Barley', 'Bulgur', 'Rice', 'Couscous'],
      answerIndex: 2,
    },
    {
      prompt: 'A bowl of Vietnamese pho is built around broth and which noodles?',
      options: ['Soba noodles', 'Egg noodles', 'Glass noodles', 'Rice noodles'],
      answerIndex: 3,
    },
    {
      prompt: 'In sushi, what is seasoned with vinegar before it is shaped or rolled?',
      options: ['Rice', 'Seaweed', 'Fish', 'Ginger'],
      answerIndex: 0,
    },
    {
      prompt: 'Espresso is made by forcing hot water through finely ground what?',
      options: ['Cocoa beans', 'Coffee', 'Barley', 'Chicory leaves'],
      answerIndex: 1,
    },
    {
      prompt: 'Injera, a spongy flatbread eaten in Ethiopia and Eritrea, often uses which grain?',
      options: ['Quinoa', 'Millet', 'Teff', 'Buckwheat'],
      answerIndex: 2,
    },
    {
      prompt: 'Arepas, enjoyed in Colombia and Venezuela, are made mainly from what?',
      options: ['Wheat pastry', 'Mashed cassava', 'Rice flour', 'Corn dough'],
      answerIndex: 3,
    },
    {
      prompt: 'A croissant’s flaky layers come from folding butter into what kind of dough?',
      options: ['Laminated dough', 'Shortcrust pastry', 'Choux pastry', 'Flatbread dough'],
      answerIndex: 0,
    },
    {
      prompt: 'Shakshuka usually poaches eggs in a sauce built around tomatoes and what?',
      options: ['Coconut milk', 'Peppers', 'Mushrooms', 'Apples'],
      answerIndex: 1,
    },
    {
      prompt: 'Baklava layers crisp pastry with nuts and a sweet syrup. Which nut is common?',
      options: ['Chestnut', 'Macadamia', 'Pistachio', 'Peanut'],
      answerIndex: 2,
    },
    {
      prompt: 'Tempura gets its light, crisp coating from food dipped in what before frying?',
      options: ['Bread crumbs', 'Corn flakes', 'Mashed potato', 'Batter'],
      answerIndex: 3,
    },
    {
      prompt: 'The creamy base of guacamole is which fruit?',
      options: ['Avocado', 'Mango', 'Papaya', 'Plantain'],
      answerIndex: 0,
    },
    {
      prompt: 'Matcha is made by finely grinding which ingredient?',
      options: ['Roasted coffee beans', 'Green tea leaves', 'Mint leaves', 'Seaweed'],
      answerIndex: 1,
    },
    {
      prompt: 'Gnocchi are soft Italian dumplings most commonly made with potato and what?',
      options: ['Rice', 'Polenta', 'Flour', 'Lentils'],
      answerIndex: 2,
    },
    {
      prompt: 'Ramen noodles are usually made from which grain?',
      options: ['Rice', 'Corn', 'Buckwheat only', 'Wheat'],
      answerIndex: 3,
    },
  ],
});
