import { notFound } from "next/navigation";
import { Practice } from "@/components/catalogue";
import { skills, type Skill } from "@/lib/exams";
export default async function SkillPage({params}: {params:Promise<{skill:string}>}) {
  const {skill}=await params;
  if(!skills.includes(skill as Skill)) notFound();
  return <Practice skill={skill as Skill}/>;
}
