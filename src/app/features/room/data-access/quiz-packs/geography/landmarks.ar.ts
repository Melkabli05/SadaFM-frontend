import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import type { QuizPackFact } from '../quiz-pack.model';

const facts: readonly QuizPackFact[] = [
  {
    prompt: 'نظرت إلى برج إيفل. في أي مدينة أنت؟',
    answer: 'باريس',
    group: 'landmark-core',
  },
  {
    prompt: 'الكولوسيوم من أولى المعالم التي يبحث عنها الكثير من الزوار في أي مدينة؟',
    answer: 'روما',
    group: 'landmark-core',
  },
  {
    prompt: 'مباني البتراء الصخرية الشهيرة تقع في أي بلد؟',
    answer: 'الأردن',
    group: 'landmark-core',
  },
  {
    prompt: 'ماتشو بيتشو تقع في مكان مرتفع في جبال الأنديز في أي بلد؟',
    answer: 'بيرو',
    group: 'landmark-core',
  },
  {
    prompt: 'تاج محل يقع في أغرا. في أي بلد تقع أغرا؟',
    answer: 'الهند',
    group: 'landmark-core',
  },
  {
    prompt: 'أشرعة دار الأوبرا تطل على أي مدينة ميناء أسترالية؟',
    answer: 'سيدني',
    group: 'landmark-core',
  },
  {
    prompt: 'المسيح الفادي يطل على أي مدينة برازيلية؟',
    answer: 'ريو دي جانيرو',
    group: 'landmark-core',
  },
  {
    prompt: 'كنيسة العائلة المقدسة هي معلم من معالم أي مدينة؟',
    answer: 'برشلونة',
    group: 'landmark-core',
  },
  {
    prompt: 'جسر البوابة الذهبية يعبر مدخل الخليج بجوار أي مدينة؟',
    answer: 'سان فرانسيسكو',
    group: 'landmark-core',
  },
  {
    prompt: 'أنغكور وات هو مجمع معابد واسع في أي بلد؟',
    answer: 'كمبوديا',
    group: 'landmark-core',
  },
  {
    prompt: 'يقع ستونهنج على سهل سالزبوري في أي جزء من المملكة المتحدة؟',
    answer: 'انجلترا',
    group: 'landmark-core',
  },
  {
    prompt: 'في أي جزيرة يقع جبل فوجي، أعلى جبل في اليابان؟',
    answer: 'هونشو',
    group: 'landmark-core',
  },
  {
    prompt: 'برج خليفة يرتفع فوق أي مدينة؟',
    answer: 'دبي',
    group: 'landmark-core',
  },
  {
    prompt: 'الأكروبوليس مع البارثينون يطلان على أي مدينة؟',
    answer: 'أثينا',
    group: 'landmark-core',
  },
  {
    prompt: 'يقع هرم خوفو الأكبر على هضبة الجيزة، بالقرب من أي مدينة؟',
    answer: 'القاهرة',
    group: 'landmark-core',
  },
  {
    prompt: 'تشيتشن إيتزا هي مدينة مايا القديمة في شبه الجزيرة المكسيكية؟',
    answer: 'يوكاتان',
    group: 'landmark-core',
  },
  {
    prompt: 'تماثيل مواي لرابا نوي تقف على جزيرة تابعة لأي دولة؟',
    answer: 'شيلي',
    group: 'landmark-core',
  },
  {
    prompt: 'آيا صوفيا تقع في اسطنبول، مدينة في أي بلد؟',
    answer: 'تركيا',
    group: 'landmark-core',
  },
  {
    prompt: 'متحف اللوفر بجانب نهر السين في أي مدينة؟',
    answer: 'باريس',
    group: 'landmark-core',
  },
  {
    prompt: 'يمتد سور الصين العظيم عبر شمال أي دولة؟',
    answer: 'الصين',
    group: 'landmark-core',
  },
  {
    prompt: 'أين يقع جبل الطاولة الذي يطل على كيب تاون؟',
    answer: 'كيب تاون، جنوب أفريقيا',
    group: 'landmark-location',
  },
  {
    prompt: 'في أي بلد يقع جبل كليمنجارو؟',
    answer: 'تنزانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على تمثال الحرية؟',
    answer: 'مدينة نيويورك، الولايات المتحدة',
    group: 'landmark-location',
  },
  {
    prompt: 'أين تقع الجامع الكبير في جينيه؟',
    answer: 'جينيه، مالي',
    group: 'landmark-location',
  },
  {
    prompt: 'في أي بلد تقع سالار دي أويوني؟',
    answer: 'إقليم بوتوسي، بوليفيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يقع جبل أوراكي / كوك؟',
    answer: 'كانتر بري، نيوزيلندا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين تقع منحدرات موهير؟',
    answer: 'مقاطعة كلير، أيرلندا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين تقع صخرة المنبر (بريكستولن)؟',
    answer: 'روغالاند، النرويج',
    group: 'landmark-location',
  },
  {
    prompt: 'في أي ولاية أمريكية يقع نصب جبل راشمور؟',
    answer: 'داكوتا الجنوبية، الولايات المتحدة',
    group: 'landmark-location',
  },
  {
    prompt: 'في أي بلد تقع مدينة تيوتيهواكان الأثرية؟',
    answer: 'ولاية مكسيكو، المكسيك',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على ساعة بيج بن؟',
    answer: 'لندن، إنجلترا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكن أن تجد بوابة براندنبورغ؟',
    answer: 'برلين، ألمانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قلعة نويشفانشتاين؟',
    answer: 'بافاريا، ألمانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'في أي مدينة يقع المعبد الذهبي، هارمندير صاحب؟',
    answer: 'أمريتسار، الهند',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يقع أبو الهول في الجيزة؟',
    answer: 'الجيزة، مصر',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على بوروبودور؟',
    answer: 'جاوة الوسطى، إندونيسيا',
    group: 'landmark-location',
  },
  {
    prompt: 'في أي بلد تقع قلعة مالبورك؟',
    answer: 'محافظة بوميرانيا، بولندا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين تجد أبو سمبل؟',
    answer: 'أسوان، مصر',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكن أن تجد المسجد الأزرق؟',
    answer: 'اسطنبول، تركيا',
    group: 'landmark-location',
  },
  {
    prompt: 'في أي بلد تمتد صحراء أتاكاما؟',
    answer: 'منطقة أنتوفاغاستا، تشيلي',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكن أن تجد جامع الشيخ زايد الكبير؟',
    answer: 'أبوظبي، الإمارات العربية المتحدة',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد مسجد قرطبة الكبير؟',
    answer: 'قرطبة، إسبانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد قصر الحمراء؟',
    answer: 'غرناطة، إسبانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكن أن تجد قصر فرساي؟',
    answer: 'فرساي، فرنسا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد جبل القديس ميشيل؟',
    answer: 'نورماندي، فرنسا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكن العثور على برج بيزا المائل؟',
    answer: 'بيزا، إيطاليا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على كاتدرائية فلورنسا؟',
    answer: 'فلورنسا، إيطاليا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على كاتدرائية القديس بطرس؟',
    answer: 'مدينة الفاتيكان',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد جسر البرج؟',
    answer: 'لندن، إنجلترا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد قلعة ادنبره؟',
    answer: 'ادنبره، اسكتلندا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على جسر تشارلز؟',
    answer: 'براغ، التشيك',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قصر شونبرون؟',
    answer: 'فيينا، النمسا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد مبنى البرلمان المجري؟',
    answer: 'بودابست، المجر',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قلعة بران؟',
    answer: 'مقاطعة براشوف، رومانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكن العثور على دير ريلا؟',
    answer: '(مقاطعة كيوستنديل، بلغاريا).',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على مدينة كوتور القديمة؟',
    answer: 'كوتور، الجبل الأسود',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على أسوار مدينة دوبروفنيك؟',
    answer: 'دوبروفنيك، كرواتيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على ستاري موست؟',
    answer: 'موستار، البوسنة والهرسك',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد قلعة بلغراد؟',
    answer: 'بلغراد، صربيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قاعة مدينة ستوكهولم؟',
    answer: 'ستوكهولم، السويد',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على تمثال حورية البحر الصغيرة؟',
    answer: 'كوبنهاغن، الدنمارك',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قلعة سومينلينا البحرية؟',
    answer: 'هلسنكي، فنلندا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد دار الأوبرا في أوسلو؟',
    answer: 'أوسلو، النرويج',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على Hallgrímskirkja؟',
    answer: 'ريكيافيك، أيسلندا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد مدينة تالين القديمة؟',
    answer: 'تالين، إستونيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد بيت الرؤوس السوداء؟',
    answer: 'ريغا، لاتفيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد كاتدرائية فيلنيوس؟',
    answer: 'فيلنيوس، ليتوانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد كييف بيشيرسك لافرا؟',
    answer: 'كييف، أوكرانيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قلعة ناريكالا؟',
    answer: 'تبليسي، جورجيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على معبد جارني؟',
    answer: '(محافظة كوتايك، أرمينيا).',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على أبراج اللهب؟',
    answer: 'باكو، أذربيجان',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد برسيبوليس؟',
    answer: 'محافظة فارس، إيران',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على ساحة نقش جهان؟',
    answer: 'أصفهان، إيران',
    group: 'landmark-location',
  },
  {
    prompt: 'أين تجد وادي رم؟',
    answer: 'محافظة العقبة، الأردن',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على معابد باغان؟',
    answer: 'منطقة ماندالاي، ميانمار',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على معبد شويداغون؟',
    answer: 'يانجون، ميانمار',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على خليج ها لونج؟',
    answer: 'كوانج نينه، فيتنام',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على وات آرون؟',
    answer: 'بانكوك، تايلاند',
    group: 'landmark-location',
  },
  {
    prompt: 'أين تجد القصر الكبير؟',
    answer: 'بانكوك، تايلاند',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد مارينا باي ساندز؟',
    answer: 'سنغافورة',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على أبراج بتروناس؟',
    answer: 'كوالالمبور، ماليزيا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد مصاطب الأرز في Banaue؟',
    answer: 'إيفوجاو، الفلبين',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على بوذا العظيم في كاماكورا؟',
    answer: 'كاماكورا، اليابان',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد المدينة المحرمة؟',
    answer: 'بكين، الصين',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد جيش الطين؟',
    answer: 'شيان، الصين',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد قصر بوتالا؟',
    answer: 'لاسا، الصين',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد تايبيه 101؟',
    answer: 'تايبيه، تايوان',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قصر جيونج بوكجيونج؟',
    answer: 'سيول، كوريا الجنوبية',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على قلعة هيميجي؟',
    answer: 'هيميجي، اليابان',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد جبل ايفرست؟',
    answer: 'الحدود بين نيبال والصين',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد سيجيريا؟',
    answer: 'المقاطعة الوسطى، سريلانكا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد بارو تاكتسانغ؟',
    answer: 'وادي بارو، بوتان',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على حصن لاهور؟',
    answer: 'لاهور، باكستان',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على بوابة الهند؟',
    answer: 'مومباي، الهند',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على نصب فيكتوريا التذكاري؟',
    answer: 'كولكاتا، الهند',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على القلعة الحمراء؟',
    answer: 'دلهي، الهند',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على الحاجز المرجاني العظيم؟',
    answer: 'كوينزلاند، أستراليا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد أولورو؟',
    answer: 'الإقليم الشمالي، أستراليا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك أن تجد ميلفورد ساوند؟',
    answer: 'الجزيرة الجنوبية، نيوزيلندا',
    group: 'landmark-location',
  },
  {
    prompt: 'أين يمكنك العثور على مجموعة أفلام هوبيتون؟',
    answer: 'ماتاماتا، نيوزيلندا',
    group: 'landmark-location',
  },
];

export const LANDMARKS_AR_PACK = defineQuizPack({
  id: 'landmarks-ar',
  seriesId: 'landmarks',
  languageCode: 'ar',
  title: 'معالم حول العالم',
  description: 'تعرّف على هذه الأماكن الشهيرة وموقعها',
  icon: 'landscape',
  categoryId: 'geography',
  categoryLabel: 'الجغرافيا والسفر',
  questions: questionsFromFacts(facts),
});
