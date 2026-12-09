// BANDROOM Academy — original lesson content. Internal levels are NOT IELTS bands.
export type Level = 'Foundation' | 'Intermediate' | 'Advanced' | 'Exam Preparation';
export interface Item { id: string; prompt: string; options?: string[]; answer: string[]; hint?: string; explain: string; topic: string }
export interface Lesson {
  id: string; course: string; title: string; level: Level; minutes: number;
  objective: string; theory: string; strategy: string; example: string;
  guided: Item[]; independent: Item[]; check: Item[];
  finalTask: string; next: string;
}
export const COURSES = [
  { id: 'listening', title: 'Listening Academy' }, { id: 'reading', title: 'Reading Academy' },
  { id: 'writing', title: 'Writing Academy' }, { id: 'speaking', title: 'Speaking Academy' },
  { id: 'grammar', title: 'Grammar for IELTS' }, { id: 'vocabulary', title: 'Vocabulary for IELTS' },
];
export const PASS_SCORE = 0.7;

export const LESSONS: Lesson[] = [
  {
    id: 'listening-form-completion', course: 'listening', title: 'Form completion: числа, имена и дистракторы', level: 'Foundation', minutes: 35,
    objective: 'После урока вы правильно записываете числа, время и имена по буквам и не попадаетесь на исправления говорящего — минимум 7 из 10 в контрольной.',
    theory: 'В Part 1 часто встречается анкета (form). Ответы почти всегда звучат в порядке вопросов. Говорящие специально исправляют себя («It’s 14… sorry, 40») — правильный ответ звучит ПОСЛЕ исправления. Ограничение по словам («NO MORE THAN TWO WORDS AND/OR A NUMBER») — часть ответа: лишнее слово делает ответ неверным.',
    strategy: '1) За 30 секунд до записи подчеркните тип ответа: число, имя, предмет. 2) Слушайте сигнальные слова: «actually», «sorry», «no, wait». 3) Записывайте числа цифрами. 4) При диктовке по буквам пишите заглавные сразу. 5) Проверяйте грамматику: подходит ли слово в пропуск.',
    example: 'Вопрос: «Cost per term: £___». Аудио: «It used to be forty-two, but for students it’s thirty-five.» Разбор: 42 — старая/общая цена, после «but for students» звучит правильный ответ 35. Ответ: 35.',
    guided: [
      { id: 'g1', prompt: '«The class is on the 13th… no, sorry, the 30th of May.» Дата занятия: ___ May', answer: ['30', '30th', 'thirtieth'], hint: 'Ищите слово после «sorry».', explain: 'Исправление «no, sorry» отменяет 13-е.', topic: 'listening.distractors' },
      { id: 'g2', prompt: '«My surname is Haddad — H, A, double D, A, D.» Фамилия: ___', answer: ['haddad'], hint: '«double D» = DD.', explain: 'Double D означает две буквы D подряд.', topic: 'listening.spelling' },
      { id: 'g3', prompt: '«Doors open at quarter to eight.» Время (цифрами): ___', answer: ['7.45', '7:45'], hint: 'Quarter to = без пятнадцати.', explain: 'Quarter to eight = 7:45.', topic: 'listening.numbers' },
    ],
    independent: [
      { id: 'i1', prompt: '«The postcode is BT7… actually BT9 4QR.» Индекс: ___', answer: ['bt9 4qr', 'bt94qr'], explain: '«actually» вводит исправление: BT9 4QR.', topic: 'listening.distractors' },
      { id: 'i2', prompt: '«It’s fifteen pounds fifty.» Цена: £___', answer: ['15.50'], explain: 'Fifteen pounds fifty = 15.50.', topic: 'listening.numbers' },
      { id: 'i3', prompt: '«Bring a towel — oh, and goggles too, but the towel is essential.» Что обязательно? ___', options: ['towel', 'goggles'], answer: ['towel'], explain: 'Essential относится к towel.', topic: 'listening.detail' },
    ],
    check: [
      { id: 'c1', prompt: '«Room two-oh-four.» Номер комнаты: ___', answer: ['204'], explain: '«oh» = 0.', topic: 'listening.numbers' },
      { id: 'c2', prompt: '«Fourteen — no, forty people signed up.» Сколько? ___', answer: ['40', 'forty'], explain: 'Исправление «no».', topic: 'listening.distractors' },
      { id: 'c3', prompt: '«Name: Price, P-R-I-C-E.» Фамилия: ___', answer: ['price'], explain: 'Запись по буквам.', topic: 'listening.spelling' },
      { id: 'c4', prompt: '«Half past six in the evening.» Время: ___', answer: ['6.30', '6:30', '18:30', '6.30pm', '6:30pm'], explain: 'Half past six = 6:30.', topic: 'listening.numbers' },
      { id: 'c5', prompt: 'Лимит «ONE WORD ONLY». Слышите «a leather bag». Ответ: ___', answer: ['bag'], explain: '«leather bag» = два слова; при лимите в одно слово пишется только ключевое слово.', topic: 'listening.detail' },
    ],
    finalTask: 'Попросите друга продиктовать вам 5 адресов электронной почты и 5 телефонов на английском и запишите их. Сравните — где были ошибки?',
    next: 'Следующий шаг: Reading — True/False/Not Given, затем раздел Listening пробного экзамена.',
  },
  {
    id: 'reading-tfng', course: 'reading', title: 'True / False / Not Given без догадок', level: 'Intermediate', minutes: 40,
    objective: 'Вы различаете FALSE и NOT GIVEN по тексту, а не по общим знаниям: минимум 4 из 5 в контрольной.',
    theory: 'TRUE — текст утверждает то же самое (часто другими словами). FALSE — текст утверждает противоположное. NOT GIVEN — в тексте нет информации, чтобы подтвердить или опровергнуть. Ваши знания о мире не учитываются.',
    strategy: '1) Найдите ключевые слова утверждения, особенно имена и числа. 2) Найдите место в тексте (вопросы идут по порядку). 3) Сравните квалификаторы: all/some, always/often, only. 4) Спросите себя: «Может ли текст быть верным, а утверждение ложным?» Если текст молчит — NOT GIVEN.',
    example: 'Текст: «Some critics argue that, without subsidy, prices will remain higher than many flights.» Утверждение 1: «Night trains receive no subsidy at all.» → NOT GIVEN: текст говорит «without subsidy» как условие, но не сообщает, есть ли субсидии сейчас. Утверждение 2: «Nobody has criticised night-train prices.» → FALSE: текст прямо говорит, что критики есть.',
    guided: [
      { id: 'g1', prompt: 'Текст: «The museum opened in 1998.» Утверждение: «The museum opened in the 1990s.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['TRUE'], hint: '1998 входит в 1990-е.', explain: 'Перефразирование того же факта.', topic: 'reading.tfng' },
      { id: 'g2', prompt: 'Текст: «The bridge was designed by a local engineer.» Утверждение: «The bridge was expensive to build.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['NOT GIVEN'], hint: 'Есть ли в тексте что-то о стоимости?', explain: 'О стоимости ничего не сказано.', topic: 'reading.tfng' },
      { id: 'g3', prompt: 'Текст: «Few residents supported the plan.» Утверждение: «Most residents supported the plan.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['FALSE'], hint: 'Few — противоположность most.', explain: 'Few противоречит most.', topic: 'reading.tfng' },
    ],
    independent: [
      { id: 'i1', prompt: 'Текст: «Bees are attracted mainly by colour.» Утверждение: «Colour is the only factor that attracts bees.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['FALSE'], explain: '«Mainly» подразумевает, что есть другие факторы → «only» противоречит.', topic: 'reading.tfng' },
      { id: 'i2', prompt: 'Текст: «The survey was carried out in three cities.» Утверждение: «The survey was funded by the government.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['NOT GIVEN'], explain: 'Финансирование не упоминается.', topic: 'reading.tfng' },
      { id: 'i3', prompt: 'Текст: «The new law reduced traffic by a third.» Утверждение: «Traffic fell by about 33% after the law.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['TRUE'], explain: 'Треть ≈ 33%.', topic: 'reading.tfng' },
    ],
    check: [
      { id: 'c1', prompt: 'Текст: «The author rarely gave interviews.» Утверждение: «The author never gave interviews.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['FALSE'], explain: 'Rarely ≠ never: интервью были.', topic: 'reading.tfng' },
      { id: 'c2', prompt: 'Текст: «The festival attracts visitors from abroad.» Утверждение: «The festival is the largest in the country.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['NOT GIVEN'], explain: 'Размер не упоминается.', topic: 'reading.tfng' },
      { id: 'c3', prompt: 'Текст: «Students may submit work late with permission.» Утверждение: «Late submission is possible in some cases.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['TRUE'], explain: 'With permission = in some cases.', topic: 'reading.tfng' },
      { id: 'c4', prompt: 'Текст: «Paragraph C describes how the study began.» Какой это тип задания?', options: ['matching information', 'TFNG'], answer: ['matching information'], explain: 'Поиск абзаца = matching information.', topic: 'reading.matching' },
      { id: 'c5', prompt: 'Текст: «Prices rose sharply in spring.» Утверждение: «Prices remained stable in spring.»', options: ['TRUE', 'FALSE', 'NOT GIVEN'], answer: ['FALSE'], explain: 'Rose sharply противоречит remained stable.', topic: 'reading.tfng' },
    ],
    finalTask: 'Возьмите любую новостную статью на английском, напишите к ней 3 утверждения (TRUE, FALSE, NOT GIVEN) и объясните, почему каждое такое.',
    next: 'Следующий шаг: Reading пробного экзамена (вопросы R5–R9).',
  },
  {
    id: 'writing-task2-structure', course: 'writing', title: 'Writing Task 2: структура эссе «Discuss both views»', level: 'Intermediate', minutes: 45,
    objective: 'Вы строите эссе из 4 абзацев с чёткой позицией во вступлении и заключении и отвечаете на ВСЕ части задания.',
    theory: 'Task Response оценивает, насколько полно вы ответили на вопрос. В «Discuss both views and give your opinion» нужно: обсудить взгляд 1, взгляд 2 и ясно выразить своё мнение. Coherence and Cohesion — логика абзацев и связок. Структура: Вступление (перефраз + позиция) → Взгляд 1 → Взгляд 2 (+ ваше мнение) → Заключение.',
    strategy: '1) 5 минут на план. 2) В каждом абзаце — одна главная идея (topic sentence), объяснение, пример. 3) Позиция должна совпадать во вступлении и заключении. 4) Не заучивайте шаблонные фразы — экзаменаторы их распознают.',
    example: 'Тема: «Работа vs. знания в университете». Вступление: «While some argue universities should train students for jobs, others value learning for its own sake; I believe both aims matter, but employability should not dominate.» Затем абзац про работу (аргумент + пример), абзац про знания + своё мнение, заключение, повторяющее позицию другими словами.',
    guided: [
      { id: 'g1', prompt: 'Что ОБЯЗАТЕЛЬНО должно быть во вступлении «Discuss both views and give your opinion»?', options: ['перефраз темы и ваша позиция', 'статистика', 'цитата'], answer: ['перефраз темы и ваша позиция'], hint: 'Читатель должен сразу знать вашу позицию.', explain: 'Ясная позиция с самого начала поддерживает Task Response.', topic: 'writing.task2_structure' },
      { id: 'g2', prompt: 'Сколько главных идей должно быть в одном основном абзаце?', options: ['одна', 'три', 'сколько угодно'], answer: ['одна'], hint: 'Подумайте о topic sentence.', explain: 'Одна центральная идея на абзац улучшает Coherence.', topic: 'writing.task2_structure' },
    ],
    independent: [
      { id: 'i1', prompt: 'Эссе обсуждает только один взгляд и мнение. Какой критерий пострадает больше всего?', options: ['Task Response', 'Lexical Resource', 'Grammatical Range'], answer: ['Task Response'], explain: 'Не все части задания раскрыты.', topic: 'writing.task2_structure' },
      { id: 'i2', prompt: 'Минимальный объём Task 2:', options: ['150 слов', '250 слов', '350 слов'], answer: ['250 слов'], explain: 'Минимум 250 слов.', topic: 'writing.task2_structure' },
    ],
    check: [
      { id: 'c1', prompt: 'Позиция во вступлении «за», в заключении «против». Это…', options: ['проблема последовательности', 'нормально'], answer: ['проблема последовательности'], explain: 'Противоречивая позиция снижает Task Response.', topic: 'writing.task2_structure' },
      { id: 'c2', prompt: 'Где лучше выразить своё мнение в «discuss both views»?', options: ['во вступлении, теле и заключении', 'только в заключении'], answer: ['во вступлении, теле и заключении'], explain: 'Мнение должно быть ясным на протяжении всего эссе.', topic: 'writing.task2_structure' },
      { id: 'c3', prompt: 'Что лучше всего поддерживает идею в абзаце?', options: ['объяснение и конкретный пример', 'повтор идеи другими словами'], answer: ['объяснение и конкретный пример'], explain: 'Развитие идей — часть Task Response.', topic: 'writing.task2_structure' },
    ],
    finalTask: 'Напишите полное эссе (250+ слов) на тему из пробного экзамена (W2) и отправьте его в разделе Writing экзамена или покажите AI Tutor для обратной связи.',
    next: 'Следующий шаг: Grammar — артикли (частая причина потери баллов GRA).',
  },
  {
    id: 'speaking-part2', course: 'speaking', title: 'Speaking Part 2: говорить 2 минуты без пауз', level: 'Foundation', minutes: 30,
    objective: 'Вы составляете план за 1 минуту и раскрываете все пункты карточки, говоря 1,5–2 минуты.',
    theory: 'В Part 2 у вас 1 минута на подготовку и до 2 минут ответа. Оцениваются Fluency and Coherence, Lexical Resource, Grammatical Range and Accuracy и Pronunciation. Произношение оценивает экзаменатор по звучащей речи — по тексту его оценить нельзя, поэтому BANDROOM не выставляет за него балл.',
    strategy: '1) Запишите по 2–3 ключевых слова на каждый пункт карточки. 2) Используйте временную структуру: прошлое → настоящее → почему важно. 3) Последний пункт «explain why» — самый длинный, там больше всего возможностей показать лексику. 4) Если мысль закончилась — добавьте пример или чувства.',
    example: 'Карточка: «Describe a skill you learned outside school». План: «cooking — grandmother — 2 summers — independence, saves money». Ответ начинается: «I’d like to talk about cooking, which I picked up from my grandmother during two summer holidays…»',
    guided: [
      { id: 'g1', prompt: 'Сколько времени на подготовку в Part 2?', options: ['1 минута', '3 минуты', 'нет подготовки'], answer: ['1 минута'], hint: 'Вам дают карандаш и бумагу.', explain: 'Ровно 1 минута.', topic: 'speaking.part2_structure' },
      { id: 'g2', prompt: 'Что записывать в плане?', options: ['ключевые слова', 'полные предложения'], answer: ['ключевые слова'], hint: 'Времени мало.', explain: 'Полные предложения не успеть написать и их хочется зачитывать.', topic: 'speaking.part2_structure' },
    ],
    independent: [
      { id: 'i1', prompt: 'Вы закончили через 50 секунд. Что лучше сделать?', options: ['добавить пример или чувства', 'молчать до конца'], answer: ['добавить пример или чувства'], explain: 'Развитие ответа поддерживает Fluency and Coherence.', topic: 'speaking.part2_structure' },
    ],
    check: [
      { id: 'c1', prompt: 'Можно ли оценить Pronunciation по письменной расшифровке?', options: ['нет', 'да'], answer: ['нет'], explain: 'Произношение — характеристика звучащей речи.', topic: 'speaking.part2_structure' },
      { id: 'c2', prompt: 'Какой пункт карточки обычно даёт больше всего материала?', options: ['explain why', 'what it is'], answer: ['explain why'], explain: 'Объяснение позволяет развить мысль.', topic: 'speaking.part2_structure' },
      { id: 'c3', prompt: 'Максимальное время ответа в Part 2:', options: ['2 минуты', '5 минут'], answer: ['2 минуты'], explain: 'Экзаменатор остановит вас после 2 минут.', topic: 'speaking.part2_structure' },
    ],
    finalTask: 'Запишите себя на диктофон, отвечая на карточку S2 пробного экзамена. Прослушайте: где были паузы? Расшифровку можно отправить AI Tutor (без оценки произношения).',
    next: 'Следующий шаг: Vocabulary — коллокации для Speaking.',
  },
  {
    id: 'grammar-articles', course: 'grammar', title: 'Артикли a / an / the / без артикля', level: 'Foundation', minutes: 25,
    objective: 'Вы правильно выбираете артикль в типичных конструкциях IELTS-эссе: минимум 4 из 5 в контрольной.',
    theory: 'a/an — один из многих, впервые упомянутый, исчисляемое в ед. ч. the — конкретный, известный, единственный в своём роде, превосходная степень. Без артикля — обобщение с неисчисляемыми и множественным числом: «Education is important», «Cars pollute the air».',
    strategy: 'Задайте два вопроса: 1) Исчисляемое? Единственное число? 2) Понятно ли, о каком именно идёт речь? Если «обобщение» — артикль часто не нужен.',
    example: '«___ government should invest in ___ public transport.» → «The government (конкретное правительство страны) should invest in public transport (неисчисляемое, обобщение)».',
    guided: [
      { id: 'g1', prompt: '___ technology has changed how we study.', options: ['—', 'The', 'A'], answer: ['—'], hint: 'Обобщение, неисчисляемое.', explain: 'Technology в общем смысле — без артикля.', topic: 'grammar.articles' },
      { id: 'g2', prompt: 'This is ___ most important reason.', options: ['the', 'a', '—'], answer: ['the'], hint: 'Превосходная степень.', explain: 'С превосходной степенью — the.', topic: 'grammar.articles' },
    ],
    independent: [
      { id: 'i1', prompt: 'She is ___ university student.', options: ['a', 'an', 'the'], answer: ['a'], explain: 'University начинается со звука /j/ → a.', topic: 'grammar.articles' },
      { id: 'i2', prompt: '___ chart shows changes in commuting.', options: ['The', 'A', '—'], answer: ['The'], explain: 'Конкретный график из задания → The.', topic: 'grammar.articles' },
    ],
    check: [
      { id: 'c1', prompt: 'It takes ___ hour.', options: ['an', 'a'], answer: ['an'], explain: 'Hour начинается с гласного звука.', topic: 'grammar.articles' },
      { id: 'c2', prompt: '___ children need ___ exercise.', options: ['— / —', 'The / the'], answer: ['— / —'], explain: 'Обобщение: дети в целом, упражнения в целом.', topic: 'grammar.articles' },
      { id: 'c3', prompt: '___ Internet has transformed communication.', options: ['The', '—'], answer: ['The'], explain: 'The Internet — устойчивое употребление.', topic: 'grammar.articles' },
      { id: 'c4', prompt: 'Prices rose by ___ third.', options: ['a', 'the'], answer: ['a'], explain: 'Дроби: a third, a quarter.', topic: 'grammar.articles' },
      { id: 'c5', prompt: 'He plays ___ piano.', options: ['the', '—'], answer: ['the'], explain: 'Музыкальные инструменты — с the.', topic: 'grammar.articles' },
    ],
    finalTask: 'Перечитайте своё последнее эссе и подчеркните каждое существительное. Проверьте артикль перед каждым по правилу двух вопросов.',
    next: 'Следующий шаг: Writing Task 2 — структура.',
  },
  {
    id: 'vocab-collocations', course: 'vocabulary', title: 'Коллокации для эссе и Speaking', level: 'Intermediate', minutes: 25,
    objective: 'Вы используете 10 частотных академических коллокаций правильно и в контексте.',
    theory: 'Коллокация — устойчивое сочетание слов: «make a decision», а не «do a decision». Lexical Resource оценивает не только редкие слова, но и точность сочетаний.',
    strategy: 'Учите слова сочетаниями, а не по одному. Добавляйте найденные коллокации в личный словарь BANDROOM с примером.',
    example: '«The government should take measures to reduce traffic.» — take measures (не «do measures»).',
    guided: [
      { id: 'g1', prompt: '___ a decision', options: ['make', 'do'], answer: ['make'], hint: 'Устойчивое сочетание.', explain: 'Make a decision.', topic: 'vocab.collocations' },
      { id: 'g2', prompt: '___ research', options: ['do', 'make'], answer: ['do'], hint: 'Research — деятельность.', explain: 'Do/conduct research.', topic: 'vocab.collocations' },
    ],
    independent: [
      { id: 'i1', prompt: 'a ___ increase (резкий рост)', options: ['sharp', 'strong'], answer: ['sharp'], explain: 'Sharp increase — типично для Task 1.', topic: 'vocab.collocations' },
      { id: 'i2', prompt: '___ a role in', options: ['play', 'make'], answer: ['play'], explain: 'Play a role in.', topic: 'vocab.collocations' },
    ],
    check: [
      { id: 'c1', prompt: '___ attention to', options: ['pay', 'give'], answer: ['pay'], explain: 'Pay attention to.', topic: 'vocab.collocations' },
      { id: 'c2', prompt: '___ measures', options: ['take', 'do'], answer: ['take'], explain: 'Take measures.', topic: 'vocab.collocations' },
      { id: 'c3', prompt: 'have an ___ on', options: ['impact', 'affect'], answer: ['impact'], explain: 'Have an impact on (affect — глагол).', topic: 'vocab.collocations' },
      { id: 'c4', prompt: 'a ___ decline', options: ['gradual', 'slowly'], answer: ['gradual'], explain: 'Прилагательное gradual перед существительным.', topic: 'vocab.collocations' },
    ],
    finalTask: 'Добавьте 5 новых коллокаций в личный словарь и используйте каждую в предложении о своей жизни.',
    next: 'Следующий шаг: Speaking Part 2.',
  },
];

export function topicLesson(topic: string): string | null {
  const map: Record<string, string> = { listening: 'listening-form-completion', reading: 'reading-tfng', writing: 'writing-task2-structure', speaking: 'speaking-part2', grammar: 'grammar-articles', vocab: 'vocab-collocations' };
  return map[topic.split('.')[0]] ?? null;
}
/** Client-safe lesson: answers and explanations stay on the server until the item is answered. */
export function publicLesson(l: Lesson) {
  const strip = (i: Item) => ({ id: i.id, prompt: i.prompt, options: i.options, hint: i.hint });
  return { ...l, guided: l.guided.map(strip), independent: l.independent.map(strip), check: l.check.map(strip) };
}
