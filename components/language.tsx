"use client";

import { createContext,useCallback,useContext,useState,type ReactNode } from "react";
import { kazakh } from "./kazakh";

export type Language = "en" | "ru" | "kk";
const LanguageContext=createContext<{lang:Language;change:(value:Language)=>void;contact:string|null;available:Language[]}>({lang:"en",change:()=>{},contact:null,available:["en","ru","kk"]});
export function LanguageProvider({initial,contact,available,children}:{initial:Language;contact:string|null;available:Language[];children:ReactNode}){
 const [lang,setLang]=useState(initial);
 function change(value:Language){
  setLang(value);
  document.documentElement.lang=value;
  document.cookie=`br_lang=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
 }
 return <LanguageContext.Provider value={{lang,change,contact,available}}>{children}</LanguageContext.Provider>;
}
export function useLanguage(){
 const {lang,change,contact,available}=useContext(LanguageContext);
 const t=useCallback((en:string,ru:string,kk?:string)=>lang==="ru"?ru:lang==="kk"?kk||kazakh[en]||en:en,[lang]);
 return {lang,change,contact,t,available};
}
