"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ChevronDown, Globe2, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useLanguage } from "./language";

export function Wordmark() {
  return <Link className="wordmark" href="/" aria-label="Bandroom home">BANDROOM<span>.</span></Link>;
}

export function Header() {
  const {lang, change, t, available} = useLanguage();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    ["/exams", t("Mock Exams", "Пробные экзамены")],
    ["/practice", t("Practice", "Практика")],
    ["/progress", t("My Progress", "Мой прогресс")],
    ["/tutor", t("AI Tutor", "ИИ-преподаватель")],
  ];
  return <header className="site-header">
    <div className="wrap nav-inner">
      <Wordmark />
      <nav aria-label={t("Main navigation", "Главная навигация")} id="navigation" className={open ? "primary-nav is-open" : "primary-nav"}>
        {links.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} onClick={() => setOpen(false)}>{label}</Link>)}
        <Link className="mobile-nav-only" href="/account" onClick={() => setOpen(false)}>{t("Sign in", "Войти")}</Link>
      </nav>
      <div className="nav-tools">
        <label className="language-toggle"><Globe2 size={15}/><select value={lang} aria-label={t("Switch language","Переключить язык")} onChange={e=>change(e.target.value as typeof lang)}>{available.map(language=><option key={language} value={language}>{language==="kk"?"KZ":language.toUpperCase()}</option>)}</select><ChevronDown size={11}/></label>
        <Link href="/account" className="sign-in">{t("Sign in", "Войти")}</Link>
        <Link href="/activate" className="activate-link"><span className="desktop-activate">{t("Activate Access", "Активировать доступ")}</span><span className="mobile-activate">{t("Activate Access","Ключ","Кілт")}</span><ArrowUpRight size={15} /></Link>
        <button className="menu-toggle" aria-expanded={open} aria-controls="navigation" aria-label={open ? t("Close menu", "Закрыть меню") : t("Open menu", "Открыть меню")} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      </div>
    </div>
  </header>;
}

export function Footer() {
  const {t,contact} = useLanguage();
  return <footer className="footer"><div className="wrap">
    <div className="footer-top"><div><Wordmark /><p>{t("Independent IELTS Academic preparation.", "Независимая подготовка к IELTS Academic.")}</p></div>
      <nav aria-label={t("Legal", "Правовая информация")}>
        <Link href="/legal/privacy">{t("Privacy", "Конфиденциальность")}</Link>
        <Link href="/legal/terms">{t("Terms", "Условия")}</Link>
        <Link href="/legal/sources">{t("Material sources", "Источники материалов")}</Link>
        {contact&&(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)?<a href={`mailto:${contact}`}>{contact}</a>:<span>{contact}</span>)}
      </nav>
    </div>
    <div className="footer-base"><span>© 2026 BANDROOM</span><span>{t("BANDROOM is an independent platform and is not an official IELTS test centre or partner.", "BANDROOM — независимая платформа, которая не является официальным экзаменационным центром или партнёром IELTS.")}</span></div>
  </div></footer>;
}

export function PageShell({children}: {children: ReactNode}) {
  const {t}=useLanguage();
  return <><a className="skip-link" href="#content">{t("Skip to content","Перейти к содержимому")}</a><Header /><main id="content">{children}</main><Footer /></>;
}

export function PageHeading({eyebrow, title, description}: {eyebrow: string; title: string; description: string}) {
  return <section className="page-heading"><div className="wrap"><div className="eyebrow"><span />{eyebrow}</div><h1>{title}</h1><p>{description}</p></div></section>;
}
