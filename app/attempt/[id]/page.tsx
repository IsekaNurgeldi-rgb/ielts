import { notFound } from "next/navigation";
import { Session } from "@/components/session";
export default async function AttemptPage({params}: {params:Promise<{id:string}>}) {
  const {id}=await params;
  if(!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  return <Session id={id}/>;
}
