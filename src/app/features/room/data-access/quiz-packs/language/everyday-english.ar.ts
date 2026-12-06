import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import type { QuizPackFact } from '../quiz-pack.model';

const facts: readonly QuizPackFact[] = [
  {
    prompt: 'لقد فاتتك اسم شخص ما في مقهى صاخب. ما الذي يبدو طبيعيا؟',
    answer: 'Sorry, I didn’t catch your name.',
    group: 'english-grammar',
  },
  {
    prompt: '« I’m looking forward ___ you this weekend. » أي عبارة تُكمل الجملة الإنجليزية؟',
    answer: 'to meeting',
    group: 'english-grammar',
  },
  {
    prompt: 'لقد بدأت العيش هنا في عام 2020 وما زلت تفعل ذلك. أي جملة صحيحة؟',
    answer: 'I’ve lived here since 2020.',
    group: 'english-grammar',
  },
  {
    prompt: 'أنت بحاجة إلى خدمة صغيرة. ما هي الطريقة الطبيعية للسؤال؟',
    answer: 'Could you lend me a hand?',
    group: 'english-grammar',
  },
  {
    prompt: 'يقترح صديقك يوم الجمعة الساعة السادسة. أي رد يعني "هذا يناسبني"؟',
    answer: 'That works for me.',
    group: 'english-grammar',
  },
  {
    prompt: '« I’m used to ___ early. » أي عبارة تُكمل الجملة الإنجليزية؟',
    answer: 'waking up',
    group: 'english-grammar',
  },
  {
    prompt: 'تم التخطيط لعقد اجتماع في الساعة 2:00. يمكنك نقله إلى 2:15. ماذا فعلت؟',
    answer: 'Push it back',
    group: 'english-grammar',
  },
  {
    prompt: 'تقابل زميلًا قديمًا بشكل غير متوقع في السوق. "أنا ___ سام."',
    answer: 'ran into',
    group: 'english-grammar',
  },
  {
    prompt: 'لقد نسيت أن ترسل رسالة. أي عبارة تناسب؟',
    answer: 'It slipped my mind.',
    group: 'english-grammar',
  },
  {
    prompt: 'تحتاج إلى التحقق من شيء ما والرد غدا. ماذا تقول؟',
    answer: 'I’ll get back to you tomorrow.',
    group: 'english-grammar',
  },
  {
    prompt: 'الحافلة الخاصة بك بطيئة وستصل متأخرة ببضع دقائق. ما الذي يبدو طبيعيا؟',
    answer: 'I’m running a little late.',
    group: 'english-grammar',
  },
  {
    prompt: 'تريد أن يفتح شخص ما نافذة بأدب. أي طلب طبيعي؟',
    answer: 'Would you mind opening the window?',
    group: 'english-grammar',
  },
  {
    prompt: 'لقد ارتكبت الخطأ وتريد امتلاكه. ماذا يمكنك أن تقول؟',
    answer: 'That’s on me.',
    group: 'english-grammar',
  },
  {
    prompt: 'سيغادر أصدقاؤك لحضور فيلم وتريد الانضمام إليه. ما هو الرد السريع؟',
    answer: 'I’m in.',
    group: 'english-grammar',
  },
  {
    prompt: 'أنت جاهز للدفع في أحد المطاعم. أي طلب يبدو مهذبا؟',
    answer: 'Could I get the bill, please?',
    group: 'english-grammar',
  },
  {
    prompt: 'شرح طويل ضيعك . ماذا يمكنك أن تقول؟',
    answer: 'I’m not following.',
    group: 'english-grammar',
  },
  {
    prompt: 'لا تمانع في اختيار المطعم الذي يختاره صديقك. ماذا تقول؟',
    answer: 'It’s up to you.',
    group: 'english-grammar',
  },
  {
    prompt: 'لا يمكنك أن تلتقي الليلة، ولكنك ترغب في الذهاب في وقت آخر. أي عبارة تناسب؟',
    answer: 'I’ll take a rain check.',
    group: 'english-grammar',
  },
  {
    prompt: 'الغرفة جاهزة وكل شخص لديه ما يحتاجه. ما الذي يبدو طبيعيا؟',
    answer: 'We’re all set.',
    group: 'english-grammar',
  },
  {
    prompt: 'شخص ما يعتذر عن تأخير بسيط. ما هو الرد المريح والودي؟',
    answer: 'No worries.',
    group: 'english-grammar',
  },
  {
    prompt: 'تحدث شخص ما بسرعة كبيرة. ما هي العبارة التي تطلب منهم تكرارها؟',
    answer: 'Could you say that again?',
    group: 'english-phrases',
  },
  {
    prompt: 'لم تسمع اسمًا بوضوح. ماذا يمكنك أن تقول؟',
    answer: 'I didn’t catch that.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد شخص ما لشرح كلمة. أي سؤال يناسب؟',
    answer: 'What do you mean by that?',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد التحقق من كيفية قول كلمة واحدة. ماذا تسأل؟',
    answer: 'How do you pronounce it?',
    group: 'english-phrases',
  },
  {
    prompt: 'لقد فقدت مسار التفسير. ما الذي يبدو طبيعيا؟',
    answer: 'I’m not sure I follow.',
    group: 'english-phrases',
  },
  {
    prompt: 'القصة تبدو مألوفة. ماذا يمكنك أن تقول؟',
    answer: 'That rings a bell.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد أن تعطي النقطة الرئيسية فقط. كيف يمكنك أن تبدأ؟',
    answer: 'Long story short…',
    group: 'english-phrases',
  },
  {
    prompt: 'ستتولى تنفيذ مهمة. ما العبارة المناسبة؟',
    answer: 'I’ll take care of it.',
    group: 'english-phrases',
  },
  {
    prompt: 'لقد بدأت بالفعل السفر لمقابلة شخص ما. ماذا يمكنك النص؟',
    answer: 'I’m on my way.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت بحاجة إلى شخص ما لينتظر لفترة وجيزة. ماذا يمكنك أن تقول؟',
    answer: 'Give me a second.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت مشغول في هذه اللحظة. أي عبارة تناسب؟',
    answer: 'I’m tied up right now.',
    group: 'english-phrases',
  },
  {
    prompt: 'انتهى أمر كان يقلقك وشعرت بالارتياح. ماذا تقول؟',
    answer: 'That’s a relief.',
    group: 'english-phrases',
  },
  {
    prompt: 'ترغب في الانضمام إلى نشاط ما. ماذا يمكنك أن تقول؟',
    answer: 'Count me in.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت لا تريد الانضمام هذه المرة. ما يبدو مهذبا؟',
    answer: 'I’ll pass this time.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد أن يعرف شخص ما أنه ليس هناك عجلة من أمره. ماذا يمكنك أن تقول؟',
    answer: 'No rush.',
    group: 'english-phrases',
  },
  {
    prompt: 'شخص ما يأخذ الوقت لاتخاذ القرار. بماذا يمكنك طمأنتهم؟',
    answer: 'Take your time.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد أن يُخبرك أحد مسبقًا إذا تغيّرت الخطط. ماذا يمكنك أن تقول؟',
    answer: 'Give me a heads-up.',
    group: 'english-phrases',
  },
  {
    prompt: 'لقد ساعدك صديق وتريد رد الجميل. ماذا يمكنك أن تقول؟',
    answer: 'I owe you one.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تعترف بأن خطأً صغيرًا كان من جانبك. ماذا يمكنك أن تقول؟',
    answer: 'My bad.',
    group: 'english-phrases',
  },
  {
    prompt: 'شخص يعتذر عن خطأ صغير. كيف يمكنك طمأنتهم؟',
    answer: 'No big deal.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تقبل تفسير شخص ما. أي عبارة تبدو طبيعية؟',
    answer: 'Fair enough.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تفهم وجهة نظر شخص ما. ماذا يمكنك أن تقول؟',
    answer: 'I see what you mean.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت توافق على أن شخصًا ما قدم حجة جيدة. ماذا يمكنك أن تقول؟',
    answer: 'You have a point.',
    group: 'english-phrases',
  },
  {
    prompt: 'لقد انتهى يوم العمل وتريد التوقف. ماذا يمكنك أن تقترح؟',
    answer: 'Let’s call it a day.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت وصديقك تفهمان الخطة بنفس الطريقة. ماذا يمكنك أن تقول؟',
    answer: 'We’re on the same page.',
    group: 'english-phrases',
  },
  {
    prompt: 'لا يمكنك حضور الحدث. ماذا يمكنك أن تقول للمضيف؟',
    answer: 'I can’t make it.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد نقل اجتماع إلى وقت آخر. ماذا يمكنك أن تسأل؟',
    answer: 'Could we reschedule?',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد التحقق مما إذا كان الاقتراح مقبولاً. ماذا يمكنك أن تسأل؟',
    answer: 'Does that sound good?',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد أن يشارك شخص ما التحديثات معك. ماذا يمكنك أن تقول؟',
    answer: 'Keep me posted.',
    group: 'english-phrases',
  },
  {
    prompt: 'سوف تقوم بالرد بعد التحقق من شيء ما. ماذا يمكنك أن تقول؟',
    answer: 'I’ll get back to you.',
    group: 'english-phrases',
  },
  {
    prompt: 'سوف تقرر ما يجب فعله بمجرد معرفة المزيد. ماذا يمكنك أن تقول؟',
    answer: 'Let’s play it by ear.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت على استعداد للاستماع بعناية. ماذا يمكنك أن تقول؟',
    answer: 'I’m all ears.',
    group: 'english-phrases',
  },
  {
    prompt: 'يسألك أحد مساعدي المتجر إذا كنت بحاجة إلى مساعدة، لكنك تبحث فقط. ماذا يمكنك أن تقول؟',
    answer: 'I’m just browsing.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت على استعداد للدفع في أحد المطاعم. ماذا يمكنك أن تطلب؟',
    answer: 'Could I get the bill?',
    group: 'english-phrases',
  },
  {
    prompt: 'يقول المقهى أن مشروبك مجاني. ما العبارة التي قد يستخدمونها؟',
    answer: 'It’s on the house.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد أن يدفع كل شخص حصته. ماذا يمكنك أن تسأل؟',
    answer: 'Could we split the bill?',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت متحمس لحدث مستقبلي. ماذا يمكنك أن تقول؟',
    answer: 'I’m looking forward to it.',
    group: 'english-phrases',
  },
  {
    prompt: 'يقترح عليك أحد الأصدقاء هواية لا تستمتع بها. ماذا يمكنك أن تقول؟',
    answer: 'It’s not my cup of tea.',
    group: 'english-phrases',
  },
  {
    prompt: 'تشعر بالمرض قليلا اليوم. أي عبارة تناسب؟',
    answer: 'I’m feeling under the weather.',
    group: 'english-phrases',
  },
  {
    prompt: 'الصديق يمر بوقت عصيب. ماذا يمكنك أن تقول لتشجيعهم؟',
    answer: 'Hang in there.',
    group: 'english-phrases',
  },
  {
    prompt: 'تأمل أن يسير شيء على ما يرام. ماذا يمكنك أن تقول؟',
    answer: 'Fingers crossed.',
    group: 'english-phrases',
  },
  {
    prompt: 'أحد الفنانين على وشك الصعود على خشبة المسرح. ماذا يقول الناس عن الحظ السعيد؟',
    answer: 'Break a leg.',
    group: 'english-phrases',
  },
  {
    prompt: 'لقد ذكرت حظًا سعيدًا بعد قول شيء يبعث على الأمل. أي عبارة تناسب؟',
    answer: 'Knock on wood.',
    group: 'english-phrases',
  },
  {
    prompt: 'وصل شخص ما متأخرا، ولكن على الأقل جاء. ماذا يمكنك أن تقول؟',
    answer: 'Better late than never.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تفعل شيئًا نادرًا جدًا. ما هي العبارة التي تصف ذلك؟',
    answer: 'Once in a blue moon.',
    group: 'english-phrases',
  },
  {
    prompt: 'المهمة سهلة للغاية. أي لغة تناسب؟',
    answer: 'It’s a piece of cake.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تغادر في رحلة. ما العبارة غير الرسمية التي يمكنك استخدامها؟',
    answer: 'Hit the road.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت جاهز لإنهاء المساء. ماذا يمكنك أن تقول؟',
    answer: 'Let’s call it a night.',
    group: 'english-phrases',
  },
  {
    prompt: 'لقد بدأت تفهم كيفية عمل الأداة الجديدة. ماذا يمكنك أن تقول؟',
    answer: 'I’m getting the hang of it.',
    group: 'english-phrases',
  },
  {
    prompt: 'تواجه أنت وصديقك نفس المشكلة. ماذا يمكنك أن تقول؟',
    answer: 'We’re in the same boat.',
    group: 'english-phrases',
  },
  {
    prompt: 'يبدو التفسير صادقًا وقابلاً للتصديق. ماذا يمكنك أن تقول؟',
    answer: 'That rings true.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد شخص ما لمراقبة الوضع. ماذا يمكنك أن تسأل؟',
    answer: 'Keep an eye on it.',
    group: 'english-phrases',
  },
  {
    prompt: 'قد تنجح الخطة، لذلك أنت على استعداد لتجربتها. ماذا يمكنك أن تقول؟',
    answer: 'It’s worth a shot.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت بحاجة إلى مساعدة في حمل شيء ما. ماذا يمكنك أن تقول؟',
    answer: 'I could use a hand.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد أن تطلب معروفًا صغيرًا. كيف يمكنك أن تبدأ؟',
    answer: 'Could you do me a favor?',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد معرفة ما إذا كان شخص ما متاحًا لاحقًا. ماذا يمكنك أن تسأل؟',
    answer: 'Are you free later?',
    group: 'english-phrases',
  },
  {
    prompt: 'لم تر صديقًا منذ فترة وتريد أن تسأل عن حياته. ماذا يمكنك أن تقول؟',
    answer: 'What have you been up to?',
    group: 'english-phrases',
  },
  {
    prompt: 'لم ترَ شخصًا منذ وقت طويل جدًا. ماذا يمكنك أن تقول؟',
    answer: 'I haven’t seen you in ages.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد قضاء بعض الوقت في التحدث مع صديق قديم. ماذا يمكنك أن تقترح؟',
    answer: 'Let’s catch up.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تحيي صديقًا بشكل عرضي. ماذا يمكنك أن تسأل؟',
    answer: 'How’s it going?',
    group: 'english-phrases',
  },
  {
    prompt: 'يشارك شخص ما تفاصيل مفيدة. ماذا يمكنك الرد؟',
    answer: 'Good to know.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد تقديم رأي صغير ودقيق. كيف يمكنك أن تبدأ؟',
    answer: 'For what it’s worth…',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد الإشارة إلى أنك تتحدث بصراحة. ماذا يمكنك أن تقول؟',
    answer: 'To be honest…',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تجيب بناءً على ما تعرفه حاليًا. أي عبارة تناسب؟',
    answer: 'As far as I know…',
    group: 'english-phrases',
  },
  {
    prompt: 'لست متأكدًا تمامًا من أنك تتذكر بشكل صحيح. كيف يمكنك أن تبدأ؟',
    answer: 'If I remember correctly…',
    group: 'english-phrases',
  },
  {
    prompt: 'المشروع يسير بشكل جيد حتى هذه اللحظة. ماذا يمكنك أن تقول؟',
    answer: 'So far, so good.',
    group: 'english-phrases',
  },
  {
    prompt: 'الجواب يتغير تبعا للحالة. ماذا يمكنك أن تقول؟',
    answer: 'It depends.',
    group: 'english-phrases',
  },
  {
    prompt: 'والتفسير واضح ومنطقي. ماذا يمكنك أن تقول؟',
    answer: 'That makes sense.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تؤكد شيئا مخيبا للآمال. أي عبارة مهذبة تناسب؟',
    answer: 'I’m afraid so.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت تؤكد بأدب أن شيئًا ما لا يمكن أن يحدث. ماذا يمكنك أن تقول؟',
    answer: 'I’m afraid not.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد أن تختلف بلطف. ماذا يمكنك أن تقول؟',
    answer: 'Not really.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت توافق بشدة على الاقتراح. ماذا يمكنك أن تقول؟',
    answer: 'Absolutely.',
    group: 'english-phrases',
  },
  {
    prompt: 'أنت منفتح للمساعدة إذا لزم الأمر. ماذا يمكنك أن تقول؟',
    answer: 'I wouldn’t mind helping.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد من الشخص الآخر أن يختار ما هو مناسب لك. ماذا يمكنك أن تقول؟',
    answer: 'Whatever works for you.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد البقاء على اتصال بعد الاجتماع. ماذا يمكنك أن تقول؟',
    answer: 'Let’s keep in touch.',
    group: 'english-phrases',
  },
  {
    prompt: 'لا يمكنك الوعد، ولكنك ستحاول المساعدة. ماذا يمكنك أن تقول؟',
    answer: 'I’ll see what I can do.',
    group: 'english-phrases',
  },
  {
    prompt: 'لقد أسيء فهم كلماتك وتريد توضيح نيتك. ماذا يمكنك أن تقول؟',
    answer: 'I didn’t mean it that way.',
    group: 'english-phrases',
  },
  {
    prompt: 'تريد تصحيح سوء الفهم حول رسالتك. ماذا يمكنك أن تقول؟',
    answer: 'That’s not what I meant.',
    group: 'english-phrases',
  },
  {
    prompt: 'لم يتبق سوى القليل من الوقت. ماذا يمكنك أن تقول؟',
    answer: 'We’re running out of time.',
    group: 'english-phrases',
  },
  {
    prompt: 'لديك الكثير من الوقت الإضافي. ماذا يمكنك أن تقول؟',
    answer: 'We have time to spare.',
    group: 'english-phrases',
  },
];

export const EVERYDAY_ENGLISH_AR_PACK = defineQuizPack({
  id: 'everyday-english-ar',
  seriesId: 'everyday-english',
  languageCode: 'ar',
  title: 'تعبيرات إنجليزية يومية',
  description: 'اختر العبارة الإنجليزية المناسبة لكل موقف',
  icon: 'forum',
  categoryId: 'books_language',
  categoryLabel: 'الكتب واللغات',
  questions: questionsFromFacts(facts),
});
