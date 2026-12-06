import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import type { QuizPackFact } from '../quiz-pack.model';

const facts: readonly QuizPackFact[] = [
  {
    prompt:
      'Vous avez raté le nom de quelqu’un dans un café bruyant. Qu’est-ce qui semble naturel ?',
    answer: 'Sorry, I didn’t catch your name.',
    group: 'english-grammar',
  },
  {
    prompt:
      '« I’m looking forward ___ you this weekend. » Quelle proposition complète correctement la phrase anglaise ?',
    answer: 'to meeting',
    group: 'english-grammar',
  },
  {
    prompt:
      'Vous avez commencé à vivre ici en 2020 et vous y vivez toujours. Quelle phrase est correcte ?',
    answer: 'I’ve lived here since 2020.',
    group: 'english-grammar',
  },
  {
    prompt: "Vous avez besoin d'une petite faveur. Quelle est la façon naturelle de demander ?",
    answer: 'Could you lend me a hand?',
    group: 'english-grammar',
  },
  {
    prompt: 'Votre ami suggère vendredi à six heures. Quelle réponse signifie « ça me convient » ?',
    answer: 'That works for me.',
    group: 'english-grammar',
  },
  {
    prompt:
      '« I’m used to ___ early. » Quelle proposition complète correctement la phrase anglaise ?',
    answer: 'waking up',
    group: 'english-grammar',
  },
  {
    prompt: 'Une réunion était prévue à 14 h. Vous la décalez à 14 h 15. Qu’avez-vous fait ?',
    answer: 'Push it back',
    group: 'english-grammar',
  },
  {
    prompt: 'Vous rencontrez par hasard un ancien camarade de classe au marché. "Je ___ Sam."',
    answer: 'ran into',
    group: 'english-grammar',
  },
  {
    prompt: "Vous avez oublié d'envoyer un message. Quelle phrase convient ?",
    answer: 'It slipped my mind.',
    group: 'english-grammar',
  },
  {
    prompt: 'Vous devez vérifier quelque chose et répondre demain. Que dites-vous?',
    answer: 'I’ll get back to you tomorrow.',
    group: 'english-grammar',
  },
  {
    prompt:
      'Votre bus est lent et vous arriverez quelques minutes en retard. Qu’est-ce qui semble naturel ?',
    answer: 'I’m running a little late.',
    group: 'english-grammar',
  },
  {
    prompt: 'Vous voulez que quelqu’un ouvre une fenêtre poliment. Quelle demande est naturelle ?',
    answer: 'Would you mind opening the window?',
    group: 'english-grammar',
  },
  {
    prompt:
      'Vous avez fait une erreur et souhaitez en prendre la responsabilité. Que pouvez-vous dire ?',
    answer: 'That’s on me.',
    group: 'english-grammar',
  },
  {
    prompt:
      'Vos amis partent voir un film et vous souhaitez les rejoindre. Quelle est une réponse rapide ?',
    answer: 'I’m in.',
    group: 'english-grammar',
  },
  {
    prompt: 'Vous êtes prêt à payer dans un restaurant. Quelle demande semble polie ?',
    answer: 'Could I get the bill, please?',
    group: 'english-grammar',
  },
  {
    prompt: 'Une longue explication vous a perdu. Que peux-tu dire ?',
    answer: 'I’m not following.',
    group: 'english-grammar',
  },
  {
    prompt: 'Le restaurant choisi par votre ami ne vous dérange pas. Que dites-vous?',
    answer: 'It’s up to you.',
    group: 'english-grammar',
  },
  {
    prompt:
      'Vous ne pouvez pas vous rencontrer ce soir, mais vous aimeriez y aller une autre fois. Quelle phrase convient ?',
    answer: 'I’ll take a rain check.',
    group: 'english-grammar',
  },
  {
    prompt: 'La salle est prête et chacun a ce dont il a besoin. Qu’est-ce qui semble naturel ?',
    answer: 'We’re all set.',
    group: 'english-grammar',
  },
  {
    prompt: "Quelqu'un s'excuse pour un petit retard. Quelle réponse est détendue et amicale ?",
    answer: 'No worries.',
    group: 'english-grammar',
  },
  {
    prompt: "Quelqu'un a parlé trop vite. Quelle phrase leur demande de la répéter ?",
    answer: 'Could you say that again?',
    group: 'english-phrases',
  },
  {
    prompt: "Vous n'avez pas entendu clairement un nom. Que peux-tu dire ?",
    answer: 'I didn’t catch that.',
    group: 'english-phrases',
  },
  {
    prompt: "Vous voulez que quelqu'un explique un mot. Quelle question convient ?",
    answer: 'What do you mean by that?',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez vérifier comment prononcer un mot. Que demandez-vous ?',
    answer: 'How do you pronounce it?',
    group: 'english-phrases',
  },
  {
    prompt: "Vous avez perdu la trace d'une explication. Qu’est-ce qui semble naturel ?",
    answer: 'I’m not sure I follow.',
    group: 'english-phrases',
  },
  {
    prompt: 'Une histoire semble familière. Que peux-tu dire ?',
    answer: 'That rings a bell.',
    group: 'english-phrases',
  },
  {
    prompt: "Vous voulez donner seulement l'essentiel. Comment pouvez-vous commencer ?",
    answer: 'Long story short…',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous allez vous charger d’une tâche. Qu’est-ce que vous pouvez dire ?',
    answer: 'I’ll take care of it.',
    group: 'english-phrases',
  },
  {
    prompt:
      "Vous avez déjà commencé à voyager pour rencontrer quelqu'un. Que pouvez-vous envoyer par SMS ?",
    answer: 'I’m on my way.',
    group: 'english-phrases',
  },
  {
    prompt: "Vous avez besoin que quelqu'un attende brièvement. Que peux-tu dire ?",
    answer: 'Give me a second.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous êtes occupé en ce moment. Quelle phrase convient ?',
    answer: 'I’m tied up right now.',
    group: 'english-phrases',
  },
  {
    prompt: 'Un problème vient d’être résolu et vous vous sentez soulagé. Quelle phrase convient ?',
    answer: 'That’s a relief.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous souhaitez participer à une activité. Que peux-tu dire ?',
    answer: 'Count me in.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous ne voulez pas nous rejoindre cette fois. Qu’est-ce qui semble poli ?',
    answer: 'I’ll pass this time.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez que quelqu’un sache que rien n’est pressé. Que peux-tu dire ?',
    answer: 'No rush.',
    group: 'english-phrases',
  },
  {
    prompt: "Quelqu'un met du temps à décider. Avec quoi pouvez-vous les rassurer ?",
    answer: 'Take your time.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez être prévenu avant un changement de programme. Que pouvez-vous demander ?',
    answer: 'Give me a heads-up.',
    group: 'english-phrases',
  },
  {
    prompt: 'Un ami vous a aidé et vous souhaitez lui rendre la pareille. Que peux-tu dire ?',
    answer: 'I owe you one.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous admettez que vous avez commis une petite erreur. Que peux-tu dire ?',
    answer: 'My bad.',
    group: 'english-phrases',
  },
  {
    prompt: "Quelqu'un s'excuse pour une petite erreur. Comment les rassurer ?",
    answer: 'No big deal.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous acceptez l’explication de quelqu’un. Quelle phrase semble naturelle ?',
    answer: 'Fair enough.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous comprenez le point de vue de quelqu’un. Que peux-tu dire ?',
    answer: 'I see what you mean.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous convenez que quelqu’un a présenté un bon argument. Que peux-tu dire ?',
    answer: 'You have a point.',
    group: 'english-phrases',
  },
  {
    prompt:
      'La journée de travail est terminée et vous souhaitez vous arrêter. Que pouvez-vous suggérer ?',
    answer: 'Let’s call it a day.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous et un ami comprenez le plan de la même manière. Que peux-tu dire ?',
    answer: 'We’re on the same page.',
    group: 'english-phrases',
  },
  {
    prompt: "Vous ne pouvez pas assister à un événement. Que pouvez-vous dire à l'hôte ?",
    answer: 'I can’t make it.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous souhaitez déplacer une réunion à un autre moment. Que pouvez-vous demander ?',
    answer: 'Could we reschedule?',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous souhaitez vérifier si une suggestion est acceptable. Que pouvez-vous demander ?',
    answer: 'Does that sound good?',
    group: 'english-phrases',
  },
  {
    prompt: "Vous souhaitez que quelqu'un partage les mises à jour avec vous. Que peux-tu dire ?",
    answer: 'Keep me posted.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous répondrez après avoir vérifié quelque chose. Que peux-tu dire ?',
    answer: 'I’ll get back to you.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous déciderez quoi faire une fois que vous en saurez plus. Que peux-tu dire ?',
    answer: 'Let’s play it by ear.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous êtes prêt à écouter attentivement. Que peux-tu dire ?',
    answer: 'I’m all ears.',
    group: 'english-phrases',
  },
  {
    prompt:
      "Un vendeur vous demande si vous avez besoin d'aide, mais vous ne faites que chercher. Que peux-tu dire ?",
    answer: 'I’m just browsing.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous êtes prêt à payer dans un restaurant. Que pouvez-vous demander ?',
    answer: 'Could I get the bill?',
    group: 'english-phrases',
  },
  {
    prompt:
      'Le café dit que votre boisson est gratuite. Quelle expression pourraient-ils utiliser ?',
    answer: 'It’s on the house.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez que chacun paie sa part. Que pouvez-vous demander ?',
    answer: 'Could we split the bill?',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous êtes enthousiasmé par un événement futur. Que peux-tu dire ?',
    answer: 'I’m looking forward to it.',
    group: 'english-phrases',
  },
  {
    prompt: 'Un ami suggère un passe-temps que vous n’appréciez pas. Que peux-tu dire ?',
    answer: 'It’s not my cup of tea.',
    group: 'english-phrases',
  },
  {
    prompt: "Vous vous sentez un peu malade aujourd'hui. Quelle phrase convient ?",
    answer: 'I’m feeling under the weather.',
    group: 'english-phrases',
  },
  {
    prompt: 'Un ami traverse une période difficile. Que pouvez-vous dire pour les encourager ?',
    answer: 'Hang in there.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous espérez que quelque chose se passe bien. Que peux-tu dire ?',
    answer: 'Fingers crossed.',
    group: 'english-phrases',
  },
  {
    prompt: "Un artiste s'apprête à monter sur scène. Que disent les gens pour porter chance ?",
    answer: 'Break a leg.',
    group: 'english-phrases',
  },
  {
    prompt:
      'Vous mentionnez bonne chance après avoir dit quelque chose d’optimiste. Quelle phrase convient ?',
    answer: 'Knock on wood.',
    group: 'english-phrases',
  },
  {
    prompt: 'Quelqu’un est arrivé en retard, mais au moins il est venu. Que peux-tu dire ?',
    answer: 'Better late than never.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous faites quelque chose très rarement. Quelle phrase le décrit ?',
    answer: 'Once in a blue moon.',
    group: 'english-phrases',
  },
  {
    prompt: 'Une tâche est extrêmement facile. Quel idiome convient ?',
    answer: 'It’s a piece of cake.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous partez en voyage. Quelle expression décontractée pouvez-vous utiliser ?',
    answer: 'Hit the road.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous êtes prêt à terminer la soirée. Que peux-tu dire ?',
    answer: 'Let’s call it a night.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous commencez à comprendre le fonctionnement d’un nouvel outil. Que peux-tu dire ?',
    answer: 'I’m getting the hang of it.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous et un ami êtes confrontés au même problème. Que peux-tu dire ?',
    answer: 'We’re in the same boat.',
    group: 'english-phrases',
  },
  {
    prompt: 'Une explication semble honnête et crédible. Que peux-tu dire ?',
    answer: 'That rings true.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez que quelqu’un surveille une situation. Que pouvez-vous demander ?',
    answer: 'Keep an eye on it.',
    group: 'english-phrases',
  },
  {
    prompt: 'Un plan peut fonctionner, alors vous êtes prêt à l’essayer. Que peux-tu dire ?',
    answer: 'It’s worth a shot.',
    group: 'english-phrases',
  },
  {
    prompt: "Vous avez besoin d'aide pour porter quelque chose. Que peux-tu dire ?",
    answer: 'I could use a hand.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez demander une petite faveur. Comment pouvez-vous commencer ?',
    answer: 'Could you do me a favor?',
    group: 'english-phrases',
  },
  {
    prompt: "Vous voulez savoir si quelqu'un est disponible plus tard. Que pouvez-vous demander ?",
    answer: 'Are you free later?',
    group: 'english-phrases',
  },
  {
    prompt:
      "Vous n'avez pas vu un ami depuis un moment et souhaitez lui poser des questions sur sa vie. Que peux-tu dire ?",
    answer: 'What have you been up to?',
    group: 'english-phrases',
  },
  {
    prompt: "Vous n'avez pas vu quelqu'un depuis très longtemps. Que peux-tu dire ?",
    answer: 'I haven’t seen you in ages.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez passer du temps à discuter avec un vieil ami. Que pouvez-vous suggérer ?',
    answer: 'Let’s catch up.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous saluez un ami avec désinvolture. Que pouvez-vous demander ?',
    answer: 'How’s it going?',
    group: 'english-phrases',
  },
  {
    prompt: "Quelqu'un partage un détail utile. Que pouvez-vous répondre ?",
    answer: 'Good to know.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous souhaitez offrir un petit avis prudent. Comment pouvez-vous commencer ?',
    answer: 'For what it’s worth…',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez signaler que vous parlez franchement. Que peux-tu dire ?',
    answer: 'To be honest…',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous répondez en fonction de ce que vous savez actuellement. Quelle phrase convient ?',
    answer: 'As far as I know…',
    group: 'english-phrases',
  },
  {
    prompt:
      'Vous n’êtes pas complètement sûr de vous en souvenir correctement. Comment pouvez-vous commencer ?',
    answer: 'If I remember correctly…',
    group: 'english-phrases',
  },
  {
    prompt: 'Un projet avance bien jusqu’à présent. Que peux-tu dire ?',
    answer: 'So far, so good.',
    group: 'english-phrases',
  },
  {
    prompt: 'La réponse change selon la situation. Que peux-tu dire ?',
    answer: 'It depends.',
    group: 'english-phrases',
  },
  {
    prompt: 'Une explication est claire et logique. Que peux-tu dire ?',
    answer: 'That makes sense.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous confirmez quelque chose de décevant. Quelle phrase polie convient ?',
    answer: 'I’m afraid so.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous confirmez poliment que quelque chose ne peut pas arriver. Que peux-tu dire ?',
    answer: 'I’m afraid not.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez être en désaccord doucement. Que peux-tu dire ?',
    answer: 'Not really.',
    group: 'english-phrases',
  },
  {
    prompt: "Vous êtes tout à fait d'accord avec une suggestion. Que peux-tu dire ?",
    answer: 'Absolutely.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous êtes prêt à aider si nécessaire. Que peux-tu dire ?',
    answer: 'I wouldn’t mind helping.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous voulez que l’autre personne choisisse ce qui lui convient. Que peux-tu dire ?',
    answer: 'Whatever works for you.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous souhaitez rester en contact après la réunion. Que peux-tu dire ?',
    answer: 'Let’s keep in touch.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous ne pouvez pas promettre, mais vous essaierez d’aider. Que peux-tu dire ?',
    answer: 'I’ll see what I can do.',
    group: 'english-phrases',
  },
  {
    prompt:
      'Vos propos ont été mal compris et vous souhaitez expliquer votre intention. Que peux-tu dire ?',
    answer: 'I didn’t mean it that way.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous souhaitez corriger un malentendu concernant votre message. Que peux-tu dire ?',
    answer: 'That’s not what I meant.',
    group: 'english-phrases',
  },
  {
    prompt: 'Il reste très peu de temps. Que peux-tu dire ?',
    answer: 'We’re running out of time.',
    group: 'english-phrases',
  },
  {
    prompt: 'Vous disposez de beaucoup de temps supplémentaire. Que peux-tu dire ?',
    answer: 'We have time to spare.',
    group: 'english-phrases',
  },
];

export const EVERYDAY_ENGLISH_FR_PACK = defineQuizPack({
  id: 'everyday-english-fr',
  seriesId: 'everyday-english',
  languageCode: 'fr',
  title: 'Expressions anglaises',
  description: 'Choisissez la phrase anglaise naturelle dans chaque situation',
  icon: 'forum',
  categoryId: 'books_language',
  categoryLabel: 'Livres et langues',
  questions: questionsFromFacts(facts),
});
