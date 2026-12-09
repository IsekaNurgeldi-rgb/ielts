// Sellable plans. Prices in minor units (1 KZT = 100).
export type Plan={id:string;name:string;nameRu:string;price_minor:number;currency:string;days:number;remaining:number|null;subscription:boolean};
export const PLANS:Plan[]=[
  // Owner's price: one full mock exam (4 parts: Listening, Reading, Writing, Speaking) for 700 KZT.
  {id:"mock-1",name:"One full mock exam",nameRu:"Один полный пробный экзамен",price_minor:70000,currency:"KZT",days:14,remaining:4,subscription:false},
];
export const planById=(id:string)=>PLANS.find(plan=>plan.id===id)||null;
export const money=(minor:number,currency:string)=>`${(minor/100).toLocaleString("ru-RU")} ${currency}`;
