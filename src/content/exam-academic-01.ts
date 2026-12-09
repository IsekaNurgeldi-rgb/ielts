// BANDROOM Academic Mock 01 — ORIGINAL practice material written for BANDROOM.
// It follows the public IELTS Academic format (task types, timing ratios) but is an abbreviated
// practice mock, not an official IELTS paper. Listening audio is produced by the browser's speech
// synthesis from the script below (no third-party recordings are used).

export type QType = 'gap' | 'mcq' | 'tfng' | 'match';
export interface Question { id: string; type: QType; prompt: string; options?: string[]; topic: string; lesson?: string }
export interface Section { id: 'listening' | 'reading' | 'writing' | 'speaking'; title: string; instructions: string; script?: string; passage?: string; questions?: Question[]; tasks?: { id: string; prompt: string; minWords?: number }[] }
export interface ExamContent { title: string; durationMin: number; sections: Section[]; key: Record<string, string[]>; explain: Record<string, string> }

export const ACADEMIC_01: ExamContent = {
  title: 'BANDROOM Academic Mock 01',
  durationMin: 120,
  sections: [
    {
      id: 'listening', title: 'Listening (Part 1 & Part 3 format)',
      instructions: 'Нажмите «Прослушать». Запись звучит один раз, как на экзамене. Пишите НЕ БОЛЕЕ ДВУХ СЛОВ И/ИЛИ ЧИСЛА.',
      script: `Part one. You will hear a student calling a community sports centre.
Receptionist: Good morning, Riverside Sports Centre. How can I help?
Student: Hi, I'd like to join the evening swimming club. Could you tell me about it?
Receptionist: Of course. Sessions run on Tuesdays and Thursdays, starting at seven fifteen.
Student: And how much does it cost?
Receptionist: Membership is forty-two pounds per term, but students get a discount, so you would pay thirty-five.
Student: Great. What do I need to bring on the first day?
Receptionist: A swimming cap is required, and please bring a padlock for the lockers.
Student: Where exactly do we meet?
Receptionist: Meet the coach by the main entrance, next to the café. Her name is Ms Okafor, that's O K A F O R.
Student: Thank you. Is there parking?
Receptionist: Yes, but it is limited, so most members cycle. There are bike racks behind the building.
Part three. You will hear two students, Lena and Tom, discussing their research project on urban gardens.
Tom: So, Lena, did the survey responses come back?
Lena: Most of them. We got eighty-six replies, which is more than we expected. The main reason people gave for gardening was actually mental health, not saving money on food.
Tom: Interesting. I assumed cost would be first. What about the problems they mentioned?
Lena: Lack of water access came up again and again. Soil quality was mentioned too, but far less often.
Tom: Then I think our recommendation should focus on rainwater collection.
Lena: Agreed. And for the presentation, let's use a map rather than a table, since our tutor said visuals should show location.`,
      questions: [
        { id: 'L1', type: 'gap', prompt: 'Swimming sessions start at ______ (time).', topic: 'listening.numbers', lesson: 'listening-form-completion' },
        { id: 'L2', type: 'gap', prompt: 'Student membership per term: £______', topic: 'listening.numbers', lesson: 'listening-form-completion' },
        { id: 'L3', type: 'gap', prompt: 'Required item: a swimming ______', topic: 'listening.detail', lesson: 'listening-form-completion' },
        { id: 'L4', type: 'gap', prompt: 'Also bring a ______ for the lockers.', topic: 'listening.detail', lesson: 'listening-form-completion' },
        { id: 'L5', type: 'gap', prompt: 'Coach’s surname: Ms ______', topic: 'listening.spelling', lesson: 'listening-form-completion' },
        { id: 'L6', type: 'mcq', prompt: 'Where do new members meet the coach?', options: ['A. in the café', 'B. by the main entrance', 'C. at the bike racks'], topic: 'listening.distractors', lesson: 'listening-form-completion' },
        { id: 'L7', type: 'gap', prompt: 'Number of survey replies: ______', topic: 'listening.numbers', lesson: 'listening-form-completion' },
        { id: 'L8', type: 'mcq', prompt: 'The main reason people gave for gardening was', options: ['A. saving money', 'B. mental health', 'C. growing organic food'], topic: 'listening.distractors', lesson: 'listening-form-completion' },
        { id: 'L9', type: 'mcq', prompt: 'The most frequently mentioned problem was', options: ['A. soil quality', 'B. water access', 'C. lack of space'], topic: 'listening.distractors', lesson: 'listening-form-completion' },
        { id: 'L10', type: 'mcq', prompt: 'For the presentation they will use', options: ['A. a map', 'B. a table', 'C. a bar chart'], topic: 'listening.detail', lesson: 'listening-form-completion' },
      ],
    },
    {
      id: 'reading', title: 'Reading — Passage 1',
      instructions: 'Прочитайте текст и ответьте на вопросы 1–13.',
      passage: `The Quiet Return of the Night Train

A. For several decades, overnight rail services across Europe were in steady decline. Cheap short-haul flights, faster daytime trains and the high cost of maintaining sleeping cars made them difficult to justify. By the mid-2010s, a number of national operators had withdrawn their last night routes, and many observers assumed the format would disappear entirely.

B. The revival began not with governments but with a change in traveller behaviour. Surveys conducted by several rail associations found that a growing share of passengers, particularly those under thirty-five, were willing to spend more time travelling if it reduced their carbon footprint. A night train also offers something a plane cannot: departure from a city centre in the evening and arrival in another city centre the next morning, saving the cost of a hotel.

C. Operators responded cautiously. Rather than building new fleets, most began by refurbishing old carriages and leasing them on routes that had once been profitable. The Austrian operator that led this movement bought second-hand sleeping cars from another company and modernised them, which allowed it to open new routes within two years instead of the ten that a new fleet would have required.

D. Not every problem has been solved. Track access charges — the fees operators pay to use rail infrastructure — are calculated differently in each country, so a single journey may involve several sets of negotiations. Night services also compete for track time with freight trains, which typically run at night. Some critics argue that, without public subsidy, ticket prices will remain higher than many flights.

E. Supporters reply that the comparison is misleading. When the price of a hotel night is included, they say, a sleeper berth is often cheaper than flying. Moreover, new booking platforms now allow passengers to reserve a whole cross-border journey in a single transaction, a task that was nearly impossible a decade ago.

F. Whether the revival lasts will depend on investment decisions being taken now. Several manufacturers have received orders for purpose-built sleeping cars, the first in a generation. If these trains prove reliable and comfortable, the night train may become a permanent part of European travel rather than a nostalgic curiosity.`,
      questions: [
        { id: 'R1', type: 'match', prompt: 'Which paragraph mentions why night trains became less common? (A–F)', topic: 'reading.matching', lesson: 'reading-tfng' },
        { id: 'R2', type: 'match', prompt: 'Which paragraph describes how operators restarted services quickly? (A–F)', topic: 'reading.matching', lesson: 'reading-tfng' },
        { id: 'R3', type: 'match', prompt: 'Which paragraph mentions competition for the use of tracks? (A–F)', topic: 'reading.matching', lesson: 'reading-tfng' },
        { id: 'R4', type: 'match', prompt: 'Which paragraph mentions an improvement in ticket booking? (A–F)', topic: 'reading.matching', lesson: 'reading-tfng' },
        { id: 'R5', type: 'tfng', prompt: 'Governments were the first to promote the return of night trains.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], topic: 'reading.tfng', lesson: 'reading-tfng' },
        { id: 'R6', type: 'tfng', prompt: 'Younger passengers are more willing to accept longer journeys for environmental reasons.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], topic: 'reading.tfng', lesson: 'reading-tfng' },
        { id: 'R7', type: 'tfng', prompt: 'The Austrian operator built a new fleet of sleeping cars.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], topic: 'reading.tfng', lesson: 'reading-tfng' },
        { id: 'R8', type: 'tfng', prompt: 'Track access charges are the same in every European country.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], topic: 'reading.tfng', lesson: 'reading-tfng' },
        { id: 'R9', type: 'tfng', prompt: 'Most night-train passengers travel for business.', options: ['TRUE', 'FALSE', 'NOT GIVEN'], topic: 'reading.tfng', lesson: 'reading-tfng' },
        { id: 'R10', type: 'gap', prompt: 'Refurbishing old carriages let routes open within two years instead of ______ years. (ONE WORD OR A NUMBER)', topic: 'reading.detail', lesson: 'reading-tfng' },
        { id: 'R11', type: 'gap', prompt: 'At night, passenger services compete with ______ trains. (ONE WORD)', topic: 'reading.detail', lesson: 'reading-tfng' },
        { id: 'R12', type: 'gap', prompt: 'Supporters say a berth is cheaper once the cost of a ______ is included. (ONE WORD)', topic: 'reading.detail', lesson: 'reading-tfng' },
        { id: 'R13', type: 'mcq', prompt: 'What is the writer’s view of the future of night trains?', options: ['A. They will certainly replace short flights.', 'B. Their future depends on current investment.', 'C. They will remain a nostalgic curiosity.', 'D. They cannot survive without subsidy.'], topic: 'reading.main_idea', lesson: 'reading-tfng' },
      ],
    },
    {
      id: 'writing', title: 'Writing',
      instructions: 'Task 1 — не менее 150 слов (~20 мин). Task 2 — не менее 250 слов (~40 мин).',
      tasks: [
        { id: 'W1', minWords: 150, prompt: 'The table below shows the percentage of commuters using four types of transport in a city in 2005 and 2025.\n\n| Transport | 2005 | 2025 |\n|---|---|---|\n| Car | 58% | 41% |\n| Bus | 22% | 24% |\n| Bicycle | 6% | 19% |\n| Walking | 14% | 16% |\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.' },
        { id: 'W2', minWords: 250, prompt: 'Some people believe that universities should focus on preparing students for employment, while others think their main purpose is to give access to knowledge for its own sake.\n\nDiscuss both views and give your own opinion. Give reasons for your answer and include any relevant examples from your own knowledge or experience.' },
      ],
    },
    {
      id: 'speaking', title: 'Speaking (practice)',
      instructions: 'Ответьте письменно или вставьте расшифровку своего устного ответа. Произношение (Pronunciation) по тексту не оценивается.',
      tasks: [
        { id: 'S1', prompt: 'Part 1: Do you prefer studying in the morning or in the evening? Why?' },
        { id: 'S2', prompt: 'Part 2: Describe a skill you learned outside school. You should say: what it is, who taught you, how long it took, and explain why it is useful to you. (Speak for 1–2 minutes.)' },
        { id: 'S3', prompt: 'Part 3: Do you think practical skills are valued less than academic qualifications in your country? Why might that be?' },
      ],
    },
  ],
  key: {
    L1: ['7.15', '7:15', 'seven fifteen', '19:15', '7.15pm', '7:15pm', '7.15 pm', '7:15 pm'],
    L2: ['35', '35.00', 'thirty-five', 'thirty five'],
    L3: ['cap'], L4: ['padlock'], L5: ['okafor'], L6: ['B'],
    L7: ['86', 'eighty-six', 'eighty six'], L8: ['B'], L9: ['B'], L10: ['A'],
    R1: ['A'], R2: ['C'], R3: ['D'], R4: ['E'],
    R5: ['FALSE'], R6: ['TRUE'], R7: ['FALSE'], R8: ['FALSE'], R9: ['NOT GIVEN'],
    R10: ['10', 'ten'], R11: ['freight'], R12: ['hotel'], R13: ['B'],
  },
  explain: {
    L1: 'Диктор говорит «starting at seven fifteen». Время записывается цифрами: 7.15.',
    L2: '£42 — обычная цена (дистрактор). Для студентов — 35.',
    L3: '«A swimming cap is required».', L4: '«please bring a padlock for the lockers».',
    L5: 'Фамилию продиктовали по буквам: O-K-A-F-O-R. Ошибки в написании = неверный ответ.',
    L6: 'Кафе упоминается как ориентир («next to the café»), но встреча — у главного входа.',
    L7: '«eighty-six replies».', L8: 'Ожидание Тома (экономия) — дистрактор; Лена говорит «mental health».',
    L9: 'Soil quality упомянута «far less often»; главная проблема — water access.',
    L10: '«let’s use a map rather than a table».',
    R1: 'Параграф A перечисляет причины упадка.', R2: 'Параграф C: ремонт старых вагонов, «within two years».',
    R3: 'Параграф D: freight trains run at night.', R4: 'Параграф E: «reserve a whole cross-border journey in a single transaction».',
    R5: 'B: «The revival began not with governments» — прямое противоречие.', R6: 'B: «particularly those under thirty-five… to reduce their carbon footprint».',
    R7: 'C: «bought second-hand sleeping cars… modernised them».', R8: 'D: «calculated differently in each country».',
    R9: 'Цели поездок пассажиров в тексте не упоминаются.', R10: '«instead of the ten that a new fleet would have required».',
    R11: '«compete for track time with freight trains».', R12: '«When the price of a hotel night is included».',
    R13: 'F: «Whether the revival lasts will depend on investment decisions being taken now».',
  },
};
