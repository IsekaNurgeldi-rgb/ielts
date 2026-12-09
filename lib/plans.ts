// Sellable plans. Prices are placeholders (minor units: 1 KZT = 100) — set real prices before launch.
export type Plan={id:string;name:string;nameRu:string;price_minor:number;currency:string;days:number;remaining:number|null;subscription:boolean};
export const PLANS:Plan[]=[
  {id:"mock-1",name:"One full mock exam",nameRu:"Один полный пробный экзамен",price_minor:500000,currency:"KZT",days:14,remaining:4,subscription:false},
  {id:"full-30",name:"30 days, all exams",nameRu:"30 дней, все экзамены",price_minor:1500000,currency:"KZT",days:30,remaining:null,subscription:true},
  {id:"full-90",name:"90 days, all exams",nameRu:"90 дней, все экзамены",price_minor:3500000,currency:"KZT",days:90,remaining:null,subscription:true},
];
export const planById=(id:string)=>PLANS.find(plan=>plan.id===id)||null;
export const money=(minor:number,currency:string)=>`${(minor/100).toLocaleString("ru-RU")} ${currency}`;
