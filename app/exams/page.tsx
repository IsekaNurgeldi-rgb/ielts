import { ExamLibrary } from "@/components/catalogue";
import { catalogue } from "@/lib/papers";
export default async function ExamsPage() { return <ExamLibrary catalog={await catalogue()}/>; }
