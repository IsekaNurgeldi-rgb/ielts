import { PLANS,money } from "@/lib/plans";
import { ApplyForm } from "./form";
export const metadata={title:"Заявка — BANDROOM"};
export default function Page(){
  return <main className="internal-page"><section className="paper-panel form-stack narrow">
    <p className="eyebrow">BANDROOM</p><h1>ПОДАТЬ ЗАЯВКУ</h1>
    <p>Администратор свяжется с вами, подтвердит оплату и выдаст личный код доступа.</p>
    <ApplyForm plans={PLANS.map(p=>({id:p.id,label:`${p.nameRu} — ${money(p.price_minor,p.currency)}`}))}/>
  </section></main>;
}
