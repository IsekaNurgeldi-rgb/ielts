import { PLANS,money } from "@/lib/plans";
import { ApplyForm } from "./form";
export const metadata={title:"Записаться на пробный экзамен — BANDROOM"};
export default function Page(){
  const plan=PLANS[0];
  return <main id="content" className="apply-page">
    <h1>Записаться на пробный экзамен</h1>
    <div className="ticket">
      <div className="ticket-label">IELTS Academic · пробный экзамен</div>
      <h2>Полный пробник</h2>
      <div className="ticket-parts"><span>Listening</span><span>Reading</span><span>Writing</span><span>Speaking</span></div>
      <div className="ticket-row"><div className="ticket-label">Доступ<b>{plan.days} дней</b></div><div className="ticket-price">{money(plan.price_minor,plan.currency).replace(" KZT","")} <small>₸</small></div></div>
    </div>
    <ApplyForm plan={plan.id}/>
    <p className="apply-note">Оплата после подтверждения администратором. Код доступа придёт в течение дня. Баллы на платформе тренировочные, не официальный результат IELTS.</p>
  </main>;
}
