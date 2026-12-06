import { defineQuizPack, questionsFromFacts } from '../quiz-pack.factory';
import type { QuizPackFact } from '../quiz-pack.model';

const facts: readonly QuizPackFact[] = [
  {
    prompt: 'ما المكوّن المخمّر الذي يمنح حساء الميسو نكهته؟',
    answer: 'فول الصويا المخمّر',
    group: 'food-ingredients',
  },
  {
    prompt: 'أي نوع من الملفوف يُستخدم غالبًا في الكيمتشي الكوري؟',
    answer: 'الملفوف الصيني (نابا)',
    group: 'food-ingredients',
  },
  {
    prompt: 'إلى جانب الحمص، أي نوع من البقول يُستخدم أحيانًا في الفلافل؟',
    answer: 'الفول',
    group: 'food-ingredients',
  },
  {
    prompt: 'ممّ تُصنع حبيبات الكسكس؟',
    answer: 'السميد',
    group: 'food-ingredients',
  },
  {
    prompt: 'الطاجين اسم للطبق المطهو ببطء ولأي أداة طهي؟',
    answer: 'قدر فخاري بغطاء مخروطي',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما نوع الجبن الذي يُقدّم مع البطاطس والمرق في طبق البوتين؟',
    answer: 'حبيبات الجبن الطازج',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما المكوّن الأساسي في باييّا فالنسيا؟',
    answer: 'الأرز',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما نوع المعكرونة المستخدمة عادةً في طبق الفو الفيتنامي؟',
    answer: 'نودلز الأرز',
    group: 'food-ingredients',
  },
  {
    prompt: 'أي مكوّن في السوشي يُتبّل بالخل قبل تشكيله؟',
    answer: 'الأرز',
    group: 'food-ingredients',
  },
  {
    prompt: 'يمرّ ماء الإسبريسو الساخن عبر أي مكوّن مطحون ناعمًا؟',
    answer: 'القهوة',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما الحبوب المستخدمة في خبز الإينجيرا الإثيوبي؟',
    answer: 'التيف',
    group: 'food-ingredients',
  },
  {
    prompt: 'ممّ تُصنع الأريبا غالبًا في كولومبيا وفنزويلا؟',
    answer: 'عجينة الذرة',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما نوع العجين الذي يمنح الكرواسون طبقاته الهشّة؟',
    answer: 'العجين المورّق',
    group: 'food-ingredients',
  },
  {
    prompt: 'أي خضار تُطهى مع الطماطم والبيض في الشكشوكة؟',
    answer: 'الفلفل الحلو',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما نوع المكسرات الشائع إضافته إلى البقلاوة؟',
    answer: 'الفستق',
    group: 'food-ingredients',
  },
  {
    prompt: 'قبل قلي التيمبورا، في أي خليط تُغطّى مكوّناته؟',
    answer: 'خليط خفيف من الدقيق والماء',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما الفاكهة التي تمنح الغواكامولي قوامه الكريمي؟',
    answer: 'الأفوكادو',
    group: 'food-ingredients',
  },
  {
    prompt: 'من أي أوراق يُحضّر مسحوق الماتشا؟',
    answer: 'أوراق الشاي الأخضر',
    group: 'food-ingredients',
  },
  {
    prompt: 'ممّ تُصنع جنوكتشي عادةً إلى جانب البطاطس؟',
    answer: 'الدقيق',
    group: 'food-ingredients',
  },
  {
    prompt: 'ما الحبوب التي تُصنع منها نودلز الرامن غالبًا؟',
    answer: 'القمح',
    group: 'food-ingredients',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Pupusas»؟',
    answer: 'السلفادور',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Casado»؟',
    answer: 'كوستاريكا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Poutine»؟',
    answer: 'كندا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Feijoada»؟',
    answer: 'البرازيل',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Asado»؟',
    answer: 'الأرجنتين',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Ceviche»؟',
    answer: 'بيرو',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Lomo saltado»؟',
    answer: 'بيرو',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Changua»؟',
    answer: 'كولومبيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bandeja paisa»؟',
    answer: 'كولومبيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Fanesca»؟',
    answer: 'الاكوادور',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Chivito»؟',
    answer: 'أوروغواي',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Pastel de choclo»؟',
    answer: 'شيلي',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Ropa vieja»؟',
    answer: 'كوبا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Jerk chicken»؟',
    answer: 'جامايكا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Ackee and saltfish»؟',
    answer: 'جامايكا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bacalhau à Brás»؟',
    answer: 'البرتغال',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Francesinha»؟',
    answer: 'البرتغال',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Paella»؟',
    answer: 'اسبانيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Tortilla española»؟',
    answer: 'اسبانيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Gazpacho»؟',
    answer: 'اسبانيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Ratatouille»؟',
    answer: 'فرنسا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bouillabaisse»؟',
    answer: 'فرنسا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Quiche Lorraine»؟',
    answer: 'فرنسا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Rösti»؟',
    answer: 'سويسرا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Raclette»؟',
    answer: 'سويسرا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Wiener schnitzel»؟',
    answer: 'النمسا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Goulash»؟',
    answer: 'المجر',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Żurek»؟',
    answer: 'بولندا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bigos»؟',
    answer: 'بولندا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bosanski lonac»؟',
    answer: 'البوسنة والهرسك',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Mămăligă»؟',
    answer: 'رومانيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Pastitsio»؟',
    answer: 'اليونان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Spanakopita»؟',
    answer: 'اليونان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Souvlaki»؟',
    answer: 'اليونان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Currywurst»؟',
    answer: 'ألمانيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Sauerbraten»؟',
    answer: 'ألمانيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Risotto alla milanese»؟',
    answer: 'إيطاليا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Pesto alla genovese»؟',
    answer: 'إيطاليا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Fish and chips»؟',
    answer: 'المملكة المتحدة',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Sunday roast»؟',
    answer: 'المملكة المتحدة',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Haggis»؟',
    answer: 'اسكتلندا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Irish stew»؟',
    answer: 'أيرلندا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Kimchi jjigae»؟',
    answer: 'كوريا الجنوبية',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Japchae»؟',
    answer: 'كوريا الجنوبية',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Okonomiyaki»؟',
    answer: 'اليابان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Takoyaki»؟',
    answer: 'اليابان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Tonkatsu»؟',
    answer: 'اليابان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Mapo tofu»؟',
    answer: 'الصين',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Hot pot»؟',
    answer: 'الصين',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Xiaolongbao»؟',
    answer: 'الصين',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Dim sum»؟',
    answer: 'الصين',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Pad Thai»؟',
    answer: 'تايلاند',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Tom yum»؟',
    answer: 'تايلاند',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Green curry»؟',
    answer: 'تايلاند',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bánh mì»؟',
    answer: 'فيتنام',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bún chả»؟',
    answer: 'فيتنام',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Phở»؟',
    answer: 'فيتنام',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Nasi goreng»؟',
    answer: 'اندونيسيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Rendang»؟',
    answer: 'اندونيسيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Satay»؟',
    answer: 'اندونيسيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Nasi kerabu»؟',
    answer: 'ماليزيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Nasi lemak»؟',
    answer: 'ماليزيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Adobo»؟',
    answer: 'الفلبين',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Sinigang»؟',
    answer: 'الفلبين',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Pav bhaji»؟',
    answer: 'الهند',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Dosa»؟',
    answer: 'الهند',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Chole bhature»؟',
    answer: 'الهند',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Butter chicken»؟',
    answer: 'الهند',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Chapli kebab»؟',
    answer: 'باكستان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Chicken karahi»؟',
    answer: 'باكستان',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Sel roti»؟',
    answer: 'نيبال',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Dal bhat»؟',
    answer: 'نيبال',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Koshari»؟',
    answer: 'مصر',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Ful medames»؟',
    answer: 'مصر',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Tagine»؟',
    answer: 'المغرب',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Harira»؟',
    answer: 'المغرب',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Injera with doro wat»؟',
    answer: 'إثيوبيا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Egusi soup»؟',
    answer: 'نيجيريا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Waakye»؟',
    answer: 'غانا',
    group: 'dish-country',
  },
  {
    prompt: 'في مطبخ أي بلد يشتهر طبق «Bobotie»؟',
    answer: 'جنوب أفريقيا',
    group: 'dish-country',
  },
];

export const FOOD_AROUND_WORLD_AR_PACK = defineQuizPack({
  id: 'food-around-world-ar',
  seriesId: 'food-around-world',
  languageCode: 'ar',
  title: 'أطباق من العالم',
  description: 'اربط كل طبق بالبلد الذي يشتهر به',
  icon: 'restaurant',
  categoryId: 'food',
  categoryLabel: 'الطعام والحياة اليومية',
  questions: questionsFromFacts(facts),
});
