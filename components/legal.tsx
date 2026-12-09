"use client";
import Link from "next/link";
import { useLanguage } from "./language";
import { PageHeading,PageShell } from "./shell";

export function Legal({kind}:{kind:"privacy"|"terms"|"sources"}){
 const {t,contact}=useLanguage();
 const title=kind==="privacy"?t("PRIVACY","КОНФИДЕНЦИАЛЬНОСТЬ","ҚҰПИЯЛЫҚ"):kind==="terms"?t("TERMS OF USE","УСЛОВИЯ ИСПОЛЬЗОВАНИЯ","ПАЙДАЛАНУ ШАРТТАРЫ"):t("MATERIAL SOURCES","ИСТОЧНИКИ МАТЕРИАЛОВ","МАТЕРИАЛ ДЕРЕККӨЗДЕРІ");
 return <PageShell><PageHeading eyebrow="BANDROOM" title={title} description={t("Independent IELTS Academic preparation.","Независимая подготовка к IELTS Academic.")}/>
 <article className="wrap standard-section legal-content">
 {kind==="privacy"?<>
  <h2>{t("Data kept for learning","Данные для обучения","Оқу үшін сақталатын деректер")}</h2>
  <p>{t("BANDROOM stores a browser session, your submitted work, results, notes, goal and vocabulary. If the organiser issues access, their records may include your contact details and a manual payment entry.","BANDROOM хранит сессию браузера, работы, результаты, заметки, целевой балл и словарь. При выдаче доступа организатор может записать ваши контакты и сведения о платеже.","BANDROOM браузер сессиясын, жұмыстарыңызды, нәтижелерді, жазбаларды, мақсатты балды және сөздікті сақтайды. Кіру рұқсатын бергенде ұйымдастырушы байланыс және төлем деректерін тіркеуі мүмкін.")}</p>
  <h2>{t("Voice recordings and AI","Записи голоса и ИИ","Дауыстық жазбалар және ЖИ")}</h2>
  <p>{t("The browser keeps recordings on this device. If you request speaking assessment and give consent, the platform sends audio to OpenAI and stores it privately. A separate choice enables audio-based follow-up questions. Tutor questions and writing assessment requests also go to OpenAI.","Браузер хранит записи на устройстве. Если вы запросите оценку и дадите согласие, платформа отправит аудио в OpenAI и сохранит его в закрытом хранилище. Для уточняющих вопросов по аудио предусмотрено отдельное согласие. Запросы к преподавателю и на проверку Writing также передаются в OpenAI.","Браузер жазбаларды құрылғыда сақтайды. Бағалауды сұрап, келісім берсеңіз, аудио OpenAI қызметіне жіберіліп, жабық қоймада сақталады. Аудиоға сүйенген қосымша сұрақтар бөлек келісімді қажет етеді. Чат және жазылымды бағалау сұраулары да OpenAI қызметіне жіберіледі.")}</p>
  <h2>{t("Access and deletion","Доступ и удаление","Кіру және жою")}</h2>
  <p>{t("Contact the organiser to request access to or deletion of your learning records. Removing browser data deletes local recordings and may require an activation reset.","Обратитесь к организатору, чтобы запросить доступ к учебным данным или их удаление. Очистка данных браузера удаляет локальные записи и может потребовать сброса активации.","Оқу деректерін алу немесе өшіру үшін ұйымдастырушыға хабарласыңыз. Браузер деректерін тазалау жергілікті аудионы жояды және белсендіруді қайта орнатуды қажет етуі мүмкін.")}</p>
 </>:kind==="terms"?<>
  <h2>{t("Independent practice","Независимая практика","Тәуелсіз дайындық")}</h2><p>{t("This service provides educational practice and estimated bands. Official decisions require an official IELTS result supplied through the authorised channels.","Платформа предоставляет упражнения и приблизительные баллы. Для официальных решений нужен результат IELTS, полученный через уполномоченные каналы.","Платформа оқу жаттығулары мен болжамды балдар ұсынады. Ресми шешімдер үшін уәкілетті арналардан алынған ресми IELTS нәтижесі қажет.")}</p>
  <h2>{t("Individual access","Индивидуальный доступ","Жеке кіру рұқсаты")}</h2><p>{t("An activation code is for one active browser session. The organiser records any payment and explains the duration, attempt limit and terms for restoring access.","Код активации предназначен для одной активной сессии браузера. Организатор подтверждает оплату и сообщает срок, лимит попыток и условия восстановления доступа.","Белсендіру кілті бір белсенді браузер сессиясына арналған. Ұйымдастырушы төлемді растап, мерзімді, талпыныс шегін және рұқсатты қалпына келтіру шарттарын түсіндіреді.")}</p>
 </>:<>
  <h2>{t("BANDROOM originals","Авторские материалы BANDROOM","BANDROOM авторлық материалдары")}</h2><p>{t("The original mock papers use English-language texts, prompts and recordings prepared for BANDROOM. Third-party material can appear only after rights are verified. The paper’s source appears in its report.","Авторские варианты содержат англоязычные тексты, задания и записи, подготовленные для BANDROOM. Сторонние материалы можно публиковать при подтверждённых правах. Источник варианта указан в отчёте.","Авторлық нұсқаларда BANDROOM үшін дайындалған ағылшынша мәтіндер, тапсырмалар және жазбалар бар. Үшінші тарап материалдары құқықтары тексерілгенде ғана жарияланады. Дереккөз есепте көрсетіледі.")}</p>
  <p><a href="https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail">{t("Official IELTS scoring overview","Официальные правила оценивания IELTS","IELTS бағалауының ресми шолуы")}</a></p>
 </>}
 {contact&&<p>{t("Contact","Контакты","Байланыс")} · {contact}</p>}
 <Link className="text-link" href="/">← BANDROOM</Link>
 </article></PageShell>;
}
export function Missing(){
 const {t}=useLanguage();
 return <PageShell><PageHeading eyebrow="404" title={t("PAGE NOT FOUND","СТРАНИЦА НЕ НАЙДЕНА")} description={t("The page may have moved, or the address might be incomplete.","Возможно, страница переехала или адрес введён не полностью.")}/><section className="wrap standard-section"><Link href="/" className="button primary">{t("RETURN TO BANDROOM","НА ГЛАВНУЮ BANDROOM")} →</Link></section></PageShell>;
}
