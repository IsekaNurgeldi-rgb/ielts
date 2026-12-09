"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, AudioLines, BookOpen, ChevronDown, Headphones, Mic, PencilLine } from "lucide-react";
import { useState } from "react";
import { bandOptions, exams, formatBand, overallBand, skillNames, skills } from "@/lib/exams";
import { useLanguage } from "./language";
import { PageShell } from "./shell";

const icons = [Headphones, BookOpen, PencilLine, Mic];
const descriptions = [
  ["Follow conversations and lectures, identify details and keep pace with the recording.", "Слушайте диалоги и лекции, замечайте детали и следите за ходом записи."],
  ["Work through academic passages, recognise arguments and find precise evidence.", "Читайте академические тексты, распознавайте аргументы и находите доказательства."],
  ["Interpret visual data and develop a clear, well-supported academic argument.", "Анализируйте визуальные данные и стройте аргументированный академический текст."],
  ["Practise spontaneous answers, a prepared long turn and a deeper discussion.", "Тренируйте короткие ответы, монолог по карточке и развёрнутую дискуссию."],
];

export function SkillIndex() {
  const {t} = useLanguage();
  return <div className="skill-index">
    {skills.map((skill, i) => {
      const Icon = icons[i];
      return <Link key={skill} href={`/practice/${skill}`} className="skill-item">
        <div className="skill-item-top"><span className="mono">0{i + 1}</span><Icon size={26} strokeWidth={1.5} /></div>
        <h3>{t(...skillNames[skill])}</h3><p>{t(...(descriptions[i] as [string, string]))}</p>
        <span className="skill-link">{t("Explore skill", "Тренировать навык")} <ArrowUpRight size={15}/></span>
      </Link>;
    })}
  </div>;
}

function Poster() {
  return <div className="poster" aria-hidden="true">
    <div className="poster-grid" />
    <div className="poster-top mono"><span>BANDROOM<span className="poster-dot">.</span> / ACADEMIC</span><span>No. 01</span></div>
    <div className="poster-ruler"><span>09</span><span>06</span><span>03</span><span>00</span></div>
    <div className="poster-score">9.0</div>
    <div className="poster-cross">+</div>
    <div className="poster-side mono">THE IELTS BAND SCALE</div>
    <div className="poster-bottom mono"><div><span>FIG. 01</span><strong>BAND SCALE / 0—9</strong></div><div className="poster-bars"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div></div>
  </div>;
}

export function ExamRows({catalog=exams}:{catalog?:typeof exams}) {
  const {t} = useLanguage();
  return <div className="exam-list">
    {catalog.map((exam,index) => <article className="exam-row" key={exam.id}>
      <span className="exam-number mono">{exam.number==="—"?String(index+1).padStart(2,"0"):exam.number} /</span>
      <div><h3>{exam.title}</h3><p>{exam.source}{exam.year&&<> <span aria-hidden="true">·</span> {exam.year}</>}</p></div>
      <div className="exam-meta"><span>{exam.minutes?(`≈ ${Math.floor(exam.minutes/60)} ${t("h","ч")} ${exam.minutes%60} ${t("min","мин")}`):t("≈ 2 h 48 min", "≈ 2 ч 48 мин")}</span><span>{t("All four sections", "Все четыре раздела")}</span></div>
      <span className={`access-marker ${exam.access}`}>{exam.access === "open" ? t("Open access", "Открытый доступ") : t("Activation key", "Ключ доступа")}</span>
      <Link className="text-link" href={`/exams/${exam.id}`}>{t("View exam", "К экзамену")} <ArrowUpRight size={16}/></Link>
    </article>)}
  </div>;
}

function Calculator() {
  const {t} = useLanguage();
  const [scores, setScores] = useState([6.5, 6.5, 6, 6]);
  const average = scores.reduce((sum, score) => sum + score, 0) / 4;
  return <section className="calculator-section" id="calculator"><div className="wrap calculator-layout">
    <div><div className="eyebrow"><span/>{t("IELTS SCORING", "ОЦЕНИВАНИЕ IELTS")}</div>
      <h2>{t("KNOW YOUR BAND", "РАССЧИТАЙТЕ СВОЙ BAND")}</h2>
      <p>{t("Choose a band for each skill to see how IELTS calculates the overall score.", "Выберите балл каждого навыка, чтобы увидеть, как IELTS рассчитывает итоговый результат.")}</p>
    </div>
    <div className="calculator">
      <div className="score-fields">{skills.map((skill, i) => <label key={skill}>{t(...skillNames[skill])}
        <span className="select-wrap"><select aria-label={t(...skillNames[skill])} value={scores[i]} onChange={event => setScores(scores.map((score, n) => n === i ? Number(event.target.value) : score))}>{bandOptions.map(option => <option key={option} value={option}>{formatBand(option)}</option>)}</select><ChevronDown size={16}/></span>
      </label>)}</div>
      <div className="calculated"><div><div className="mono">{t("OVERALL BAND", "ИТОГОВЫЙ BAND")}</div><p>{t("Before rounding", "До округления")} · {average}</p></div><output aria-live="polite">{formatBand(overallBand(scores))}</output></div>
    </div>
  </div></section>;
}

export function Home({catalog=exams}:{catalog?:typeof exams}) {
  const {t} = useLanguage();
  return <PageShell>
    <section className="hero"><div className="wrap hero-inner">
      <div className="hero-index mono"><span><i/>{t("IELTS ACADEMIC PREPARATION", "ПОДГОТОВКА К IELTS ACADEMIC")}</span><span>{t("THE PRACTICE EDITION", "ПРАКТИЧЕСКОЕ ИЗДАНИЕ")} <b>01</b></span></div>
      <div className="hero-main">
        <div className="hero-copy">
          <h1><span>{t("YOUR NEXT BAND", "ВАШ СЛЕДУЮЩИЙ BAND", "КЕЛЕСІ БАЛЫҢЫЗ")}</span><em>{t("STARTS HERE.", "НАЧИНАЕТСЯ ЗДЕСЬ.", "ОСЫ ЖЕРДЕН БАСТАЛАДЫ.")}</em></h1>
          <p className="hero-deck">{t("Realistic IELTS practice. Detailed assessment. A clearer path to your target band.", "Реалистичная практика IELTS, подробный разбор и понятный путь к целевому баллу.", "IELTS форматына жақын практика, толық талдау және мақсатты балға жету жолы.")}</p>
          <div className="hero-actions"><Link className="button primary" href={catalog.some(exam=>exam.id==="academic-01")?"/exams/academic-01":"/exams"}>{t("Take a mock exam", "Начать пробный экзамен", "Сынақ емтиханын бастау")} <ArrowUpRight size={18}/></Link><Link className="text-link" href="/exams">{t("Explore the exam library", "Открыть каталог экзаменов", "Емтихан кітапханасын ашу")} <ArrowRight size={17}/></Link></div>
        </div>
        <div className="poster-assembly"><span className="crop tl"/><span className="crop tr"/><Poster/><span className="crop bl"/><span className="crop br"/></div>
      </div>
      <div className="hero-foot mono"><a href="#skills"><ArrowDown size={15}/>{t("EXPLORE THE FORMAT", "ИЗУЧИТЬ ФОРМАТ")}</a><span>LISTENING <i/> READING <i/> WRITING <i/> SPEAKING</span></div>
    </div></section>
    <section className="ivory section-pad" id="exams"><div className="wrap">
      <div className="eyebrow"><span/>{t("FULL-LENGTH SIMULATIONS", "ПОЛНОФОРМАТНЫЕ СИМУЛЯЦИИ")}</div>
      <div className="section-heading"><h2>{t("EXAM LIBRARY", "БИБЛИОТЕКА ЭКЗАМЕНОВ")}</h2><Link className="text-link" href="/exams">{t("Browse exams", "Все экзамены")} <ArrowUpRight size={16}/></Link></div><ExamRows catalog={catalog}/>
    </div></section>
    <section className="paper section-pad" id="skills"><div className="wrap">
      <div className="eyebrow"><span/>{t("THE ACADEMIC FORMAT", "ФОРМАТ ACADEMIC")}</div>
      <div className="section-heading"><h2>{t("THE FOUR SKILLS", "ЧЕТЫРЕ НАВЫКА")}</h2><p>{t("Train one skill at a time, or put all four together in one exam.", "Тренируйте навыки по отдельности или пройдите все четыре раздела в одном экзамене.")}</p></div>
      <SkillIndex />
    </div></section>
    <Calculator/>
    <section className="paper section-pad"><div className="wrap">
      <div className="eyebrow"><span/>{t("YOUR PREPARATION", "ВАША ПОДГОТОВКА")}</div>
      <div className="section-heading"><h2>{t("PRACTICE WITH PURPOSE", "ПРАКТИКА С ЦЕЛЬЮ")}</h2></div>
      <div className="steps">
        {[
          [t("Sit a mock exam", "Пройдите пробный экзамен"), t("Work against the clock to see how you handle the full format.", "Работайте с таймером и оцените, как справляетесь с полным форматом.")],
          [t("Review the evidence", "Разберите результаты"), t("Read explanations and use feedback to identify what to work on next.", "Изучите объяснения и определите, что нужно улучшить.")],
          [t("Train towards a target", "Двигайтесь к цели"), t("Set a target band and use your scores to guide focused practice.", "Установите целевой балл и выбирайте упражнения по своим результатам.")],
        ].map(([title, desc], i) => <article key={title}><span className="mono">0{i + 1}</span><h3>{title}</h3><p>{desc}</p></article>)}
      </div>
    </div></section>
    <section className="paper section-pad report-preview"><div className="wrap report-preview-grid">
      <div><div className="eyebrow"><span/>{t("EXAMPLE REPORT", "ПРИМЕР ОТЧЁТА", "ЕСЕП ҮЛГІСІ")}</div>
        <h2>{t("AFTER THE EXAM", "ПОСЛЕ ЭКЗАМЕНА", "ЕМТИХАННАН КЕЙІН")}</h2>
        <p>{t("Review the overall estimate, your performance by skill and the questions to revisit.", "Посмотрите общий приблизительный балл, результаты по навыкам и вопросы для повторения.", "Болжамды жалпы балды, дағдылар бойынша нәтижелерді және қайталайтын сұрақтарды қараңыз.")}</p>
      </div>
      <dl aria-label={t("Illustrative scores", "Демонстрационные баллы", "Үлгі балдар")}>
        {skills.map((skill,i)=><div key={skill}><dt>{t(...skillNames[skill])}</dt><dd>{["7.5","7.0","6.5","7.0"][i]}</dd></div>)}
        <div><dt>{t("Example overall", "Пример общего балла", "Жалпы балл үлгісі")}</dt><dd>7.0</dd></div>
      </dl>
    </div></section>
    <section className="tutor-section"><div className="wrap tutor-home">
      <div><div className="eyebrow"><span/>{t("GUIDED PRACTICE", "ПРАКТИКА С ПОДСКАЗКАМИ")}</div><h2>{t("YOUR PERSONAL TUTOR", "ВАШ ПЕРСОНАЛЬНЫЙ ПРЕПОДАВАТЕЛЬ")}</h2><p>{t("Ask about a grammar point, plan an essay or decide what to practise next.", "Уточните правило грамматики, составьте план эссе или выберите следующую тему для практики.")}</p><Link className="button primary" href="/tutor">{t("OPEN AI TUTOR", "ОТКРЫТЬ ИИ-ПРЕПОДАВАТЕЛЯ")}<ArrowUpRight size={17}/></Link></div>
      <div className="tutor-quote"><AudioLines size={34} strokeWidth={1.3}/><p>“How can I make the overview in my Task 1 response clearer?”</p><div className="mono">{t("EXAMPLE QUESTION", "ПРИМЕР ВОПРОСА")}</div></div>
    </div></section>
    <section className="paper section-pad"><div className="wrap faq-layout"><h2>FAQ</h2><div className="faq-list">
      {[
        [t("Is this the official IELTS exam?", "Это официальный экзамен IELTS?"), t("BANDROOM provides independent practice for IELTS Academic. Scores are preparation estimates and cannot be used for admissions or immigration.", "BANDROOM предлагает независимую подготовку к IELTS Academic. Пробные баллы не подходят для поступления или иммиграции.")],
        [t("How do I activate an exam?", "Как активировать экзамен?"), t("Open Activate Access and enter your individual key in the browser you plan to use. The exam will appear in your library.", "Откройте «Активировать доступ» в браузере, которым будете пользоваться, и введите ключ. Экзамен появится в библиотеке.")],
        [t("Can I practise a single skill?", "Можно тренировать один навык?"), t("Yes. Choose a section in Practice to train it independently and review your work afterwards.", "Да. В разделе «Практика» можно выбрать отдельный навык и затем разобрать выполненную работу.")],
        [t("How are mock scores calculated?", "Как рассчитываются пробные баллы?"), t("Listening and Reading are marked against answer keys. Writing and Speaking AI feedback, when available, is an educational estimate.", "Listening и Reading проверяются по ключам. Оценки ИИ для Writing и Speaking служат ориентирами для подготовки.")],
      ].map(([q, a]) => <details key={q}><summary>{q}<ChevronDown size={18}/></summary><p>{a}</p></details>)}
    </div></div></section>
  </PageShell>;
}
