import { notFound } from "next/navigation";
import { Legal } from "@/components/legal";
export default async function Page({params}:{params:Promise<{kind:string}>}){
 const {kind}=await params;
 if(kind!=="privacy"&&kind!=="terms"&&kind!=="sources") notFound();
 return <Legal kind={kind}/>;
}
