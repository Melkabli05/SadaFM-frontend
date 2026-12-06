import type { StoryChainGamePack } from './game-pack.model';

export const STORY_CHAIN_PACKS: readonly StoryChainGamePack[] = [
  // ── ENGLISH ──────────────────────────────────────────────────────────────────
  {
    id: 'sc-daily-en',
    seriesId: 'sc-daily',
    mode: 'FINISH_SENTENCE',
    languageCode: 'en',
    title: 'Notes from a quiet room',
    description: 'Conscience, solitude, pride, and second thoughts',
    categoryId: 'daily_life',
    categoryLabel: 'Daily Life',
    keywords: ['daily', 'morning', 'home', 'errand', 'routine', 'weekend', 'philosophy'],
    items: [
      {
        id: 'sc-day-en-1',
        difficulty: 'easy',
        stem: 'Standing by the rain-streaked window at dusk, I suddenly realized how long I had been pretending…',
      },
      {
        id: 'sc-day-en-2',
        difficulty: 'easy',
        stem: 'I spent an hour rehearsing my prideful silence, yet the second they knocked at my door…',
      },
      {
        id: 'sc-day-en-3',
        difficulty: 'easy',
        stem: 'Opening an old drawer of unsent apologies taught me that what I feared forgiving was actually…',
      },
      {
        id: 'sc-day-en-4',
        difficulty: 'medium',
        stem: 'I set out to do one truly selfless favor nobody would ever witness, until half of me secretly wished…',
      },
      {
        id: 'sc-day-en-5',
        difficulty: 'medium',
        stem: 'Every night I swore I had outgrown what others think of me, right until a stranger’s glance made me…',
      },
      {
        id: 'sc-day-en-6',
        difficulty: 'medium',
        stem: 'Between a comforting illusion and a sharp truth, my hand hovered over the truth only because…',
      },
      {
        id: 'sc-day-en-7',
        difficulty: 'hard',
        stem: 'If no law could judge me and no memory outside my own mind remained, the voice of my conscience would still…',
      },
      {
        id: 'sc-day-en-8',
        difficulty: 'hard',
        stem: 'He argued that suffering only hollows a soul out, so I looked across the dim room and answered…',
      },
      {
        id: 'sc-day-en-9',
        difficulty: 'hard',
        stem: 'In the feverish hush long past midnight, the person in the mirror asked why freedom feels heaviest when…',
      },
    ],
  },
  {
    id: 'sc-travel-en',
    seriesId: 'sc-travel',
    mode: 'FINISH_SENTENCE',
    languageCode: 'en',
    title: 'Crossings & strangers',
    description: 'Night trains, exile, and fateful encounters',
    categoryId: 'geography',
    categoryLabel: 'Geography & Travel',
    keywords: ['travel', 'trip', 'airport', 'train', 'tokyo', 'paris', 'flight'],
    items: [
      {
        id: 'sc-trv-en-1',
        difficulty: 'easy',
        stem: 'The night train paused between darkened towns, and in the quiet compartment a stranger quietly wondered…',
      },
      {
        id: 'sc-trv-en-2',
        difficulty: 'easy',
        stem: 'Leaving my hometown behind, I thought distance erases regret—until the very first bridge reminded me…',
      },
      {
        id: 'sc-trv-en-3',
        difficulty: 'easy',
        stem: 'Standing alone under a foreign lantern at midnight, I felt less lost in the city than inside…',
      },
      {
        id: 'sc-trv-en-4',
        difficulty: 'medium',
        stem: 'My fellow passenger spoke as though we had known each other in another life, confessing that every journey begins when…',
      },
      {
        id: 'sc-trv-en-5',
        difficulty: 'medium',
        stem: 'At the edge of an unfamiliar river, I dropped my map on purpose just to see whether chance or habit would…',
      },
      {
        id: 'sc-trv-en-6',
        difficulty: 'medium',
        stem: 'The old innkeeper handed me a brass key and remarked that travelers rarely flee a place—they usually flee…',
      },
      {
        id: 'sc-trv-en-7',
        difficulty: 'hard',
        stem: 'By the time the last ferry slipped into the fog, choosing whether to stay or turn back no longer felt like travel, but like…',
      },
      {
        id: 'sc-trv-en-8',
        difficulty: 'hard',
        stem: 'Two strangers met on an icy platform at dawn, each carrying one unforgivable secret and deciding…',
      },
      {
        id: 'sc-trv-en-9',
        difficulty: 'hard',
        stem: 'When you live for months in a city where no one knows your name, you discover that the mask you wore back home…',
      },
    ],
  },
  {
    id: 'sc-cafe-en',
    seriesId: 'sc-cafe',
    mode: 'FINISH_SENTENCE',
    languageCode: 'en',
    title: 'Late-night table',
    description: 'Shared bread, cold tea, and midnight honesty',
    categoryId: 'food',
    categoryLabel: 'Food & Everyday',
    keywords: ['food', 'coffee', 'cafe', 'tea', 'cook', 'dinner', 'restaurant'],
    items: [
      {
        id: 'sc-caf-en-1',
        difficulty: 'easy',
        stem: 'Over two glasses of cooling tea after closing time, we finally stopped making small talk and admitted…',
      },
      {
        id: 'sc-caf-en-2',
        difficulty: 'easy',
        stem: 'Someone left an empty chair between us at the corner café, as if waiting for…',
      },
      {
        id: 'sc-caf-en-3',
        difficulty: 'easy',
        stem: 'Breaking bread with someone I once resented felt awkward until the moment they quietly asked…',
      },
      {
        id: 'sc-caf-en-4',
        difficulty: 'medium',
        stem: 'In a warm lantern-lit tavern full of noise, we argued softly over whether people change out of love or out of…',
      },
      {
        id: 'sc-caf-en-5',
        difficulty: 'medium',
        stem: 'He poured a second cup without speaking, knowing full well that silence at this table meant…',
      },
      {
        id: 'sc-caf-en-6',
        difficulty: 'medium',
        stem: 'We raised our glasses not to success or certainty, but to the unlived life that still haunted…',
      },
      {
        id: 'sc-caf-en-7',
        difficulty: 'hard',
        stem: 'At the last lit table before daybreak, I was offered a simple bargain: trade a quiet conscience for…',
      },
      {
        id: 'sc-caf-en-8',
        difficulty: 'hard',
        stem: 'A rainstorm trapped three rival thinkers inside a tiny bakery until hunger stripped away their arguments and left…',
      },
      {
        id: 'sc-caf-en-9',
        difficulty: 'hard',
        stem: 'Every bitter sip tasted like memory itself, reminding me that forgiveness is only real when…',
      },
    ],
  },
  {
    id: 'sc-language-en',
    seriesId: 'sc-language',
    mode: 'FINISH_SENTENCE',
    languageCode: 'en',
    title: 'Unsent letters & margins',
    description: 'Confessions, memory, and the weight of truth',
    categoryId: 'books_language',
    categoryLabel: 'Books & Language',
    keywords: ['language', 'english', 'speak', 'idiom', 'work', 'study', 'book'],
    items: [
      {
        id: 'sc-lng-en-1',
        difficulty: 'easy',
        stem: 'In the margin of a secondhand novel, a faded pencil note from an unknown reader warned…',
      },
      {
        id: 'sc-lng-en-2',
        difficulty: 'easy',
        stem: 'I searched three languages for a word that holds both grief and gratitude, and finally realized…',
      },
      {
        id: 'sc-lng-en-3',
        difficulty: 'easy',
        stem: 'Halfway through writing the cleanest, politest excuse, I crossed it all out and wrote the truth…',
      },
      {
        id: 'sc-lng-en-4',
        difficulty: 'medium',
        stem: 'We mistook each other’s pride for coldness for years, only because neither of us dared say…',
      },
      {
        id: 'sc-lng-en-5',
        difficulty: 'medium',
        stem: 'Closing the thick philosophy volume, I noticed a folded letter inside that began simply…',
      },
      {
        id: 'sc-lng-en-6',
        difficulty: 'medium',
        stem: 'To tell a flawless lie takes cleverness, my old teacher smiled, whereas telling the naked truth requires…',
      },
      {
        id: 'sc-lng-en-7',
        difficulty: 'hard',
        stem: 'Every confession begins as an argument with oneself, yet the instant I spoke mine aloud…',
      },
      {
        id: 'sc-lng-en-8',
        difficulty: 'hard',
        stem: 'Two notebooks lay open before the court of memory: one recorded what I did, and the other recorded why…',
      },
      {
        id: 'sc-lng-en-9',
        difficulty: 'hard',
        stem: 'Between what the intellect proved beyond doubt and what the wounded heart still refused to surrender…',
      },
    ],
  },

  // ── FRENCH ───────────────────────────────────────────────────────────────────
  {
    id: 'sc-daily-fr',
    seriesId: 'sc-daily',
    mode: 'FINISH_SENTENCE',
    languageCode: 'fr',
    title: 'Carnets d’une chambre calme',
    description: 'Conscience, solitude, orgueil et seconds regards',
    categoryId: 'daily_life',
    categoryLabel: 'Vie quotidienne',
    keywords: ['daily', 'morning', 'home', 'errand', 'routine', 'weekend', 'philosophie'],
    items: [
      {
        id: 'sc-day-fr-1',
        difficulty: 'easy',
        stem: 'Debout près de la fenêtre sous la pluie tombante, j’ai soudain compris depuis combien de temps je feignais…',
      },
      {
        id: 'sc-day-fr-2',
        difficulty: 'easy',
        stem: 'J’avais préparé pendant une heure un silence plein d’orgueil, mais dès qu’on a frappé à ma porte…',
      },
      {
        id: 'sc-day-fr-3',
        difficulty: 'easy',
        stem: 'En rouvrant un vieux tiroir de pardons jamais envoyés, j’ai découvert que ce que je n’osais pardonner était…',
      },
      {
        id: 'sc-day-fr-4',
        difficulty: 'medium',
        stem: 'Je voulais accomplir un geste purement désintéressé, sans témoin, mais une part secrète de moi espérait…',
      },
      {
        id: 'sc-day-fr-5',
        difficulty: 'medium',
        stem: 'Chaque soir je jurais ne plus dépendre du regard des autres, jusqu’à ce qu’un simple croisement de yeux…',
      },
      {
        id: 'sc-day-fr-6',
        difficulty: 'medium',
        stem: 'Entre une illusion douce et une vérité qui blesse, ma main a hésité uniquement parce que…',
      },
      {
        id: 'sc-day-fr-7',
        difficulty: 'hard',
        stem: 'Si nulle loi ne pouvait me juger et nul regard ne m’observait jamais, ma conscience continuerait pourtant de…',
      },
      {
        id: 'sc-day-fr-8',
        difficulty: 'hard',
        stem: 'Il soutenait que la souffrance ne fait que durcir le cœur humain ; je l’ai regardé longuement et j’ai répondu…',
      },
      {
        id: 'sc-day-fr-9',
        difficulty: 'hard',
        stem: 'Dans le silence fiévreux d’après minuit, mon reflet dans la vitre m’a demandé pourquoi la liberté pèse surtout quand…',
      },
    ],
  },
  {
    id: 'sc-travel-fr',
    seriesId: 'sc-travel',
    mode: 'FINISH_SENTENCE',
    languageCode: 'fr',
    title: 'Traversées & Inconnus',
    description: 'Trains de nuit, exil et rencontres décisives',
    categoryId: 'geography',
    categoryLabel: 'Géographie & Voyages',
    keywords: ['travel', 'trip', 'airport', 'train', 'tokyo', 'paris', 'flight'],
    items: [
      {
        id: 'sc-trv-fr-1',
        difficulty: 'easy',
        stem: 'Le train de nuit s’est arrêté entre deux gares endormies, et dans le wagon calme un inconnu murmura…',
      },
      {
        id: 'sc-trv-fr-2',
        difficulty: 'easy',
        stem: 'En quittant ma ville natale, je croyais que la distance efface les remords — jusqu’au premier pont où…',
      },
      {
        id: 'sc-trv-fr-3',
        difficulty: 'easy',
        stem: 'Seul sous un réverbère étranger à minuit, je me suis senti moins perdu dans la rue qu’à l’intérieur de…',
      },
      {
        id: 'sc-trv-fr-4',
        difficulty: 'medium',
        stem: 'Mon voisin de compartiment me parlait comme après dix ans d’absence, avouant que tout véritable voyage commence quand…',
      },
      {
        id: 'sc-trv-fr-5',
        difficulty: 'medium',
        stem: 'Au bord d’un fleuve inconnu, j’ai volontairement égaré ma carte pour voir si le hasard ou l’habitude déciderait…',
      },
      {
        id: 'sc-trv-fr-6',
        difficulty: 'medium',
        stem: 'Le vieil aubergiste m’a tendu la clé en confiant que les voyageurs fuient rarement un lieu, mais presque toujours…',
      },
      {
        id: 'sc-trv-fr-7',
        difficulty: 'hard',
        stem: 'Quand le dernier bateau disparut dans la brume, choisir entre rester ou revenir n’était plus un trajet mais…',
      },
      {
        id: 'sc-trv-fr-8',
        difficulty: 'hard',
        stem: 'Deux étrangers se croisèrent sur un quai glacé à l’aube, portant chacun un secret lourd et décidant…',
      },
      {
        id: 'sc-trv-fr-9',
        difficulty: 'hard',
        stem: 'À force de vivre là où nul ne connaît votre nom, on finit par découvrir que le masque porté chez soi…',
      },
    ],
  },
  {
    id: 'sc-cafe-fr',
    seriesId: 'sc-cafe',
    mode: 'FINISH_SENTENCE',
    languageCode: 'fr',
    title: 'Table de minuit',
    description: 'Pain partagé, thé froid et aveux nocturnes',
    categoryId: 'food',
    categoryLabel: 'Cuisine & Quotidien',
    keywords: ['food', 'coffee', 'cafe', 'tea', 'cook', 'dinner', 'restaurant'],
    items: [
      {
        id: 'sc-caf-fr-1',
        difficulty: 'easy',
        stem: 'Devant deux tasses de thé refroidi après la fermeture, nous avons laissé les politesses pour avouer…',
      },
      {
        id: 'sc-caf-fr-2',
        difficulty: 'easy',
        stem: 'Une chaise vide était restée entre nous au fond du café, comme si nous attendions encore…',
      },
      {
        id: 'sc-caf-fr-3',
        difficulty: 'easy',
        stem: 'Partager le pain avec quelqu’un que j’avais longtemps jugé semblait impossible jusqu’à ce qu’il demande…',
      },
      {
        id: 'sc-caf-fr-4',
        difficulty: 'medium',
        stem: 'Sous la lumière faible d’une taverne animée, nous débattions à voix basse pour savoir si l’on change par amour ou par…',
      },
      {
        id: 'sc-caf-fr-5',
        difficulty: 'medium',
        stem: 'Il versa une seconde tasse sans un mot, sachant parfaitement que le silence à cette table voulait dire…',
      },
      {
        id: 'sc-caf-fr-6',
        difficulty: 'medium',
        stem: 'Nous avons levé nos verres non à la réussite ni aux certitudes, mais à cette vie non vécue qui hantait…',
      },
      {
        id: 'sc-caf-fr-7',
        difficulty: 'hard',
        stem: 'À la dernière table éclairée avant l’aube, on me proposa un pacte étrange : échanger la paix de l’âme contre…',
      },
      {
        id: 'sc-caf-fr-8',
        difficulty: 'hard',
        stem: 'L’orage bloqua trois penseurs rivaux dans une boulangerie jusqu’à ce que la simplicité du pain fasse tomber…',
      },
      {
        id: 'sc-caf-fr-9',
        difficulty: 'hard',
        stem: 'Chaque gorgée amère avait le goût du souvenir, rappelant que le pardon ne commence vraiment que lorsque…',
      },
    ],
  },
  {
    id: 'sc-language-fr',
    seriesId: 'sc-language',
    mode: 'FINISH_SENTENCE',
    languageCode: 'fr',
    title: 'Lettres non envoyées',
    description: 'Confessions, mémoire et poids des mots',
    categoryId: 'books_language',
    categoryLabel: 'Langues & Culture',
    keywords: ['language', 'french', 'speak', 'idiom', 'work', 'study', 'livre'],
    items: [
      {
        id: 'sc-lng-fr-1',
        difficulty: 'easy',
        stem: 'Dans la marge d’un vieux roman d’occasion, une note au crayon laissée par un inconnu avertissait…',
      },
      {
        id: 'sc-lng-fr-2',
        difficulty: 'easy',
        stem: 'J’ai cherché dans trois langues un mot qui contienne à la fois le deuil et la gratitude, avant de comprendre…',
      },
      {
        id: 'sc-lng-fr-3',
        difficulty: 'easy',
        stem: 'Au milieu d’une excuse polie et impeccable, j’ai tout rayé pour écrire enfin la vérité…',
      },
      {
        id: 'sc-lng-fr-4',
        difficulty: 'medium',
        stem: 'Nous avons pris l’orgueil de l’autre pour de la froideur pendant des années, faute d’oser dire…',
      },
      {
        id: 'sc-lng-fr-5',
        difficulty: 'medium',
        stem: 'En refermant l’épais livre de philosophie, j’y ai trouvé une lettre pliée qui commençait simplement par…',
      },
      {
        id: 'sc-lng-fr-6',
        difficulty: 'medium',
        stem: 'Mentir avec esprit demande de l’adresse, sourit mon vieux maître, mais dire la vérité nue exige…',
      },
      {
        id: 'sc-lng-fr-7',
        difficulty: 'hard',
        stem: 'Toute confession commence comme un procès intérieur, mais à la seconde où je l’ai prononcée à voix haute…',
      },
      {
        id: 'sc-lng-fr-8',
        difficulty: 'hard',
        stem: 'Deux cahiers restaient ouverts devant la mémoire : l’un notait mes actes, l’autre notait les raisons…',
      },
      {
        id: 'sc-lng-fr-9',
        difficulty: 'hard',
        stem: 'Entre ce que la raison démontrait sans réplique et ce que le cœur blessé refusait encore d’abandonner…',
      },
    ],
  },

  // ── ARABIC ───────────────────────────────────────────────────────────────────
  {
    id: 'sc-daily-ar',
    seriesId: 'sc-daily',
    mode: 'FINISH_SENTENCE',
    languageCode: 'ar',
    title: 'دفاتر غرفة هادئة',
    description: 'الضمير والعزلة والكبرياء ومراجعة الذات',
    categoryId: 'daily_life',
    categoryLabel: 'الحياة اليومية',
    keywords: ['daily', 'morning', 'home', 'errand', 'routine', 'weekend', 'فلسفة'],
    items: [
      {
        id: 'sc-day-ar-1',
        difficulty: 'easy',
        stem: 'وقفت عند النافذة تحت المطر في آخر المساء، وأدركت فجأة كم طال تظاهري بأنني…',
      },
      {
        id: 'sc-day-ar-2',
        difficulty: 'easy',
        stem: 'تدرّبتُ ساعةً كاملة على صمتٍ متكبّر، لكن في اللحظة التي طُرِق فيها الباب…',
      },
      {
        id: 'sc-day-ar-3',
        difficulty: 'easy',
        stem: 'عندما فتحتُ درج الاعتذارات المؤجلة، اكتشفتُ أن ما كنتُ أخشى مسامحته في الحقيقة هو…',
      },
      {
        id: 'sc-day-ar-4',
        difficulty: 'medium',
        stem: 'أردتُ أن أصنع معروفاً خالصاً لا يراه أحد، غير أن جزءاً خفياً في نفسي كان يتمنى…',
      },
      {
        id: 'sc-day-ar-5',
        difficulty: 'medium',
        stem: 'كنتُ أقسم كل ليلة أنني تحررت من نظرة الناس، إلى أن أعادتني نظرة عابر واحد إلى…',
      },
      {
        id: 'sc-day-ar-6',
        difficulty: 'medium',
        stem: 'بين وهمٍ مريح وحقيقةٍ قاسية، ترددت يدي طويلاً ثم مالت إلى الحقيقة لأن…',
      },
      {
        id: 'sc-day-ar-7',
        difficulty: 'hard',
        stem: 'لو لم يبقَ قانونٌ يحاسبك ولا ذاكرةٌ سوى ذاكرتك أنت، فهل سيظل صوت الضمير يهمس لك…',
      },
      {
        id: 'sc-day-ar-8',
        difficulty: 'hard',
        stem: 'قال لي إن الألم لا يترك في الإنسان سوى القسوة، فنظرتُ إلى عتمة الغرفة وأجبتُ…',
      },
      {
        id: 'sc-day-ar-9',
        difficulty: 'hard',
        stem: 'في سكون ما بعد منتصف الليل، سألني وجهي في المرآة لماذا تصبح الحرية أثقل ما يكون عندما…',
      },
    ],
  },
  {
    id: 'sc-travel-ar',
    seriesId: 'sc-travel',
    mode: 'FINISH_SENTENCE',
    languageCode: 'ar',
    title: 'عبور وغرباء',
    description: 'قطارات الليل والغربة ولقاءات القدر',
    categoryId: 'geography',
    categoryLabel: 'جغرافيا وسفر',
    keywords: ['travel', 'trip', 'airport', 'train', 'tokyo', 'paris', 'flight'],
    items: [
      {
        id: 'sc-trv-ar-1',
        difficulty: 'easy',
        stem: 'توقف قطار الليل بين قريتين نائمتين، وفي العربة الهادئة همس مسافر غريب قائلاً…',
      },
      {
        id: 'sc-trv-ar-2',
        difficulty: 'easy',
        stem: 'حين غادرتُ مدينتي ظننت أن المسافة تمحو الندم، حتى أعادني أول جسر عبرته إلى…',
      },
      {
        id: 'sc-trv-ar-3',
        difficulty: 'easy',
        stem: 'وحيداً تحت مصباح مدينة غريبة عند منتصف الليل، شعرت أنني أقل ضياعاً في شوارعها مما أنا داخل…',
      },
      {
        id: 'sc-trv-ar-4',
        difficulty: 'medium',
        stem: 'حدّثني رفيق السفر كأننا تعارفنا في عمرٍ سابق، واعترف بأن كل رحلة حقيقية تبدأ لحظة…',
      },
      {
        id: 'sc-trv-ar-5',
        difficulty: 'medium',
        stem: 'على ضفة نهر لا أعرف اسمه، تركت الخريطة تسقط عمداً لأرى هل تقودني المصادفة أم العادة إلى…',
      },
      {
        id: 'sc-trv-ar-6',
        difficulty: 'medium',
        stem: 'ناولني صاحب النُزُل العجوز مفتاح الغرفة وقال إن المسافرين نادراً ما يهربون من مكان، بل يهربون غالباً من…',
      },
      {
        id: 'sc-trv-ar-7',
        difficulty: 'hard',
        stem: 'عندما غابت آخر عبّارة في الضباب، لم يعد الاختيار بين البقاء والعودة مسألة طريق بل مسألة…',
      },
      {
        id: 'sc-trv-ar-8',
        difficulty: 'hard',
        stem: 'التقى غريبان على رصيف بارد عند الفجر، يحمل كل منهما سراً لا يُغتفر وقررا أخيراً…',
      },
      {
        id: 'sc-trv-ar-9',
        difficulty: 'hard',
        stem: 'حين تعيش شهوراً في مدينة لا يعرف فيها أحد اسمك، تكتشف أن القناع الذي ارتديته في وطنك…',
      },
    ],
  },
  {
    id: 'sc-cafe-ar',
    seriesId: 'sc-cafe',
    mode: 'FINISH_SENTENCE',
    languageCode: 'ar',
    title: 'طاولة منتصف الليل',
    description: 'خبز متقاسم وشاي بارد وبوح متأخر',
    categoryId: 'food',
    categoryLabel: 'الطعام والقهوة',
    keywords: ['food', 'coffee', 'cafe', 'tea', 'cook', 'dinner', 'restaurant'],
    items: [
      {
        id: 'sc-caf-ar-1',
        difficulty: 'easy',
        stem: 'أمام كوبين من الشاي البارد بعد إغلاق المقهى، تركنا المجاملة جانباً واعترفنا بأن…',
      },
      {
        id: 'sc-caf-ar-2',
        difficulty: 'easy',
        stem: 'بقي كرسيٌّ فارغ بيننا في زاوية المقهى طوال المساء، كأننا ننتظر حضور…',
      },
      {
        id: 'sc-caf-ar-3',
        difficulty: 'easy',
        stem: 'بدا تقاسم الخبز مع شخصٍ حملت له خصومة قديمة أمراً ثقيلاً إلى أن سألني بهدوء…',
      },
      {
        id: 'sc-caf-ar-4',
        difficulty: 'medium',
        stem: 'في ضوء مصباح خافت وسط صخب الحاضرين، تجادلنا همساً: هل يتغير الإنسان بدافع الحب أم بدافع…',
      },
      {
        id: 'sc-caf-ar-5',
        difficulty: 'medium',
        stem: 'صبّ لي كوباً ثانياً دون كلمة واحدة، وهو يدرك تماماً أن الصمت على هذه الطاولة يعني…',
      },
      {
        id: 'sc-caf-ar-6',
        difficulty: 'medium',
        stem: 'لم نرفع أقداحنا احتفالاً بنجاح ولا بيقين، بل ذكرى لتلك الحياة غير المعاشة التي ظلت تطارد…',
      },
      {
        id: 'sc-caf-ar-7',
        difficulty: 'hard',
        stem: 'على آخر طاولة مضاءة قبل الفجر، عُرضت عليّ صفقة بسيطة: أن أقايض راحة الضمير مقابل…',
      },
      {
        id: 'sc-caf-ar-8',
        difficulty: 'hard',
        stem: 'حبس المطر ثلاثة خصوم فكريين داخل مخبز صغير حتى كشفت بساطة الخبز الدافئ خواء حججهم وتركت…',
      },
      {
        id: 'sc-caf-ar-9',
        difficulty: 'hard',
        stem: 'كان لكل رشفة مُرّة طعم الذاكرة نفسها، لتذكرني بأن الغفران لا يصير حقيقياً إلا حين…',
      },
    ],
  },
  {
    id: 'sc-language-ar',
    seriesId: 'sc-language',
    mode: 'FINISH_SENTENCE',
    languageCode: 'ar',
    title: 'رسائل لم تُرسَل',
    description: 'الاعترافات والذاكرة وثقل الكلمة',
    categoryId: 'books_language',
    categoryLabel: 'اللغة والثقافة',
    keywords: ['language', 'arabic', 'speak', 'idiom', 'work', 'study', 'كتاب'],
    items: [
      {
        id: 'sc-lng-ar-1',
        difficulty: 'easy',
        stem: 'على هامش رواية مستعملة، كتب قارئ مجهول بقلم الرصاص جملة تحذيرية تقول…',
      },
      {
        id: 'sc-lng-ar-2',
        difficulty: 'easy',
        stem: 'بحثتُ في ثلاث لغات عن كلمة تجمع بين الحزن والامتنان في آن واحد، ثم أدركتُ…',
      },
      {
        id: 'sc-lng-ar-3',
        difficulty: 'easy',
        stem: 'في منتصف كتابة عذر مهذب ومنمّق، شطبت كل السطور وكتبت الحقيقة العارية…',
      },
      {
        id: 'sc-lng-ar-4',
        difficulty: 'medium',
        stem: 'ظنّ كلانا كبرياءَ الآخر قسوةً لسنوات طويلة، فقط لأن أياً منا لم يجرؤ على قول…',
      },
      {
        id: 'sc-lng-ar-5',
        difficulty: 'medium',
        stem: 'حين أغلقتُ كتاب الفلسفة الضخم، سقطت منه رسالة مطوية تبدأ بهذه الكلمات…',
      },
      {
        id: 'sc-lng-ar-6',
        difficulty: 'medium',
        stem: 'ابتسم معلمي القديم وقال: الكذب المتقن يحتاج إلى براعة، أما قول الحقيقة المجردة فيتطلب…',
      },
      {
        id: 'sc-lng-ar-7',
        difficulty: 'hard',
        stem: 'كل اعتراف يبدأ كمحاكمة صامتة مع النفس، غير أنه في اللحظة التي نطقتُ فيها باعترافي بصوت مسموع…',
      },
      {
        id: 'sc-lng-ar-8',
        difficulty: 'hard',
        stem: 'دفتران مفتوحان أمام محكمة الذاكرة: أحدهما سجّل ما فعلتُه بالضبط، والآخر سجّل الأسباب الخفية التي…',
      },
      {
        id: 'sc-lng-ar-9',
        difficulty: 'hard',
        stem: 'بين ما أثبته العقل بالبرهان القاطع وما ظلّ القلب الجريح يرفض التسليم به…',
      },
    ],
  },
];
