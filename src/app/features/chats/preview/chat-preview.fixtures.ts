import type { PreviewMessage, PreviewThread } from './chat-preview.model';

const say = (
  id: string,
  author: PreviewMessage['author'],
  text: string,
  time: string,
): PreviewMessage => ({ id, author, content: { kind: 'text', text }, time });

/** Synthetic examples only. Do not mix with an authenticated conversation store. */
export const PREVIEW_THREADS: readonly PreviewThread[] = [
  {
    id: 'nadia',
    name: 'Nadia',
    monogram: 'N',
    tone: 'ocean',
    context: 'French · Learning English',
    unread: 2,
    request: false,
    messages: [
      say('n1', 'contact', 'Hey! I liked the conversation about travel today.', '18:34'),
      say('n2', 'contact', 'I finally remembered how to say “I’m looking forward to it.”', '18:36'),
      say('n3', 'self', 'Nice! We can try using it in a sentence next time.', '18:38'),
      {
        id: 'n4',
        author: 'contact',
        time: '18:39',
        content: { kind: 'room', title: 'Little stories from home', language: 'English' },
      },
      say('n5', 'contact', 'Want to practise together tomorrow?', '18:42'),
    ],
  },
  {
    id: 'amine',
    name: 'Amine',
    monogram: 'A',
    tone: 'coral',
    context: 'Darija · Learning French',
    unread: 1,
    request: false,
    messages: [
      say('a1', 'self', 'Merci pour la conversation !', '17:12'),
      say('a2', 'contact', 'سلام! حتى أنا فرحت بهاد الهضرة.', '17:15'),
    ],
  },
  {
    id: 'lina',
    name: 'Lina',
    monogram: 'L',
    tone: 'lavender',
    context: 'English · Learning Darija',
    unread: 0,
    request: false,
    messages: [say('l1', 'self', 'Thanks for the example. That makes more sense now.', '16:20')],
  },
  {
    id: 'sara',
    name: 'Sara',
    monogram: 'S',
    tone: 'ocean',
    context: 'French · Learning Arabic',
    unread: 0,
    request: true,
    messages: [
      say(
        's1',
        'contact',
        'Hi! We were in the same room earlier. Would you like to practise Arabic together?',
        '12:08',
      ),
    ],
  },
];
