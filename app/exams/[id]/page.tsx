import { notFound } from "next/navigation";
import { ExamDetail } from "@/components/catalogue";
import { catalogue } from "@/lib/papers";
export default async function ExamPage({params}: {params:Promise<{id:string}>}) {
  const {id}=await params;
  const exam=(await catalogue()).find(exam=>exam.id===id);
  if(!exam) notFound();
  return <ExamDetail exam={exam}/>;
}
