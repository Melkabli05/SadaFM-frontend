import { defineQuizPack } from '../quiz-pack.factory';

export const EVERYDAY_ENGLISH_PACK = defineQuizPack({
  id: 'everyday-english',
  title: 'Everyday English',
  description: 'Choose the phrase you’d actually say',
  icon: 'forum',
  categoryId: 'books_language',
  categoryLabel: 'Books & Language',
  questions: [
    {
      prompt: 'You missed someone’s name in a noisy café. What sounds natural?',
      options: [
        'Sorry, I didn’t catch your name.',
        'Sorry, I didn’t take your name.',
        'Sorry, I didn’t hold your name.',
        'Sorry, I didn’t reach your name.',
      ],
      answerIndex: 0,
    },
    {
      prompt: '“I’m looking forward ___ you this weekend.” Which phrase fits?',
      options: ['to meet', 'to meeting', 'for meet', 'meeting'],
      answerIndex: 1,
    },
    {
      prompt: 'You started living here in 2020 and still do. Which sentence is right?',
      options: [
        'I live here for 2020.',
        'I’m living here since 2020.',
        'I’ve lived here since 2020.',
        'I lived here since 2020.',
      ],
      answerIndex: 2,
    },
    {
      prompt: 'You need a small favor. What’s a natural way to ask?',
      options: [
        'Could you borrow me a hand?',
        'Could you carry me a hand?',
        'Could you take me a hand?',
        'Could you lend me a hand?',
      ],
      answerIndex: 3,
    },
    {
      prompt: 'Your friend suggests Friday at six. Which reply means “that suits me”?',
      options: ['That works for me.', 'That makes for me.', 'That takes me.', 'That fits me to.'],
      answerIndex: 0,
    },
    {
      prompt: 'You wake up early every day and it feels normal now. “I’m used to ___ early.”',
      options: ['wake up', 'waking up', 'woke up', 'have woken up'],
      answerIndex: 1,
    },
    {
      prompt: 'A meeting was planned for 2:00. You move it to 2:15. What did you do?',
      options: ['Put it out', 'Take it over', 'Push it back', 'Turn it in'],
      answerIndex: 2,
    },
    {
      prompt: 'You meet an old classmate unexpectedly at the market. “I ___ Sam.”',
      options: ['ran over', 'ran through', 'ran along', 'ran into'],
      answerIndex: 3,
    },
    {
      prompt: 'You forgot to send a message. Which phrase fits?',
      options: ['It slipped my mind.', 'It fell my head.', 'It lost my memory.', 'It left my brain.'],
      answerIndex: 0,
    },
    {
      prompt: 'You need to check something and reply tomorrow. What do you say?',
      options: ['I’ll return you tomorrow.', 'I’ll get back to you tomorrow.', 'I’ll answer you back tomorrow.', 'I’ll come back you tomorrow.'],
      answerIndex: 1,
    },
    {
      prompt: 'Your bus is slow and you’ll arrive a few minutes late. What sounds natural?',
      options: ['I do a little late.', 'I make a little late.', 'I’m running a little late.', 'I’m having a little late.'],
      answerIndex: 2,
    },
    {
      prompt: 'You want someone to open a window politely. Which request is natural?',
      options: [
        'Would you mind to open the window?',
        'Would you mind open the window?',
        'Would you mind for opening the window?',
        'Would you mind opening the window?',
      ],
      answerIndex: 3,
    },
    {
      prompt: 'You made the mistake and want to own it. What can you say?',
      options: ['That’s on me.', 'That’s in me.', 'That’s at me.', 'That’s by me.'],
      answerIndex: 0,
    },
    {
      prompt: 'Your friends are leaving for a movie and you want to join. What’s a quick reply?',
      options: ['I’m over.', 'I’m in.', 'I’m on.', 'I’m through.'],
      answerIndex: 1,
    },
    {
      prompt: 'You’re ready to pay at a restaurant. Which request sounds polite?',
      options: ['Bring the paying.', 'Could I have paying?', 'Could I get the bill, please?', 'Give me the price list.'],
      answerIndex: 2,
    },
    {
      prompt: 'A long explanation lost you. What can you say?',
      options: ['I’m not walking.', 'I’m not seeing.', 'I’m not holding it.', 'I’m not following.'],
      answerIndex: 3,
    },
    {
      prompt: 'You don’t mind which restaurant your friend picks. What do you say?',
      options: ['It’s up to you.', 'It’s into you.', 'It’s over you.', 'It’s with you.'],
      answerIndex: 0,
    },
    {
      prompt: 'You can’t meet tonight, but you’d like to go another time. Which phrase fits?',
      options: ['I’ll take a rain check.', 'I’ll take a weather check.', 'I’ll make a rain check.', 'I’ll ask a rain check.'],
      answerIndex: 0,
    },
    {
      prompt: 'The room is ready and everyone has what they need. What sounds natural?',
      options: ['We’re all finished.', 'We’re all set.', 'We’re all done up.', 'We’re all made.'],
      answerIndex: 1,
    },
    {
      prompt: 'Someone apologizes for a tiny delay. Which reply is relaxed and friendly?',
      options: ['No concernings.', 'No problems at all of.', 'No worries.', 'No worrying.'],
      answerIndex: 2,
    },
  ],
});
