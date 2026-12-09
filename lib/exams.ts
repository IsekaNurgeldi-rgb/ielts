import type { ExamMeta } from "./manifest";
export const skills = ["listening", "reading", "writing", "speaking"] as const;
export type Skill = typeof skills[number];
export const skillNames: Record<Skill, [string, string, string]> = {
  listening: ["Listening", "Аудирование", "Тыңдалым"], reading: ["Reading", "Чтение", "Оқылым"],
  writing: ["Writing", "Письмо", "Жазылым"], speaking: ["Speaking", "Устная речь", "Айтылым"],
};
export const seconds: Record<Skill, number> = { listening: 35 * 60, reading: 60 * 60, writing: 60 * 60, speaking: 13 * 60 };
export const exams: ExamMeta[] = [
  { id: "academic-01", number: "01", title: "Academic Mock 01", subtitle: "The complete Academic simulation", subtitleRu: "Полная симуляция Academic", subtitleKk: "Academic емтиханының толық нұсқасы", source: "BANDROOM Original", year: 2026, access: "open" as const, skills: [...skills] },
  { id: "academic-02", number: "02", title: "Academic Mock 02", subtitle: "A second full-length paper", subtitleRu: "Второй полноформатный вариант", subtitleKk: "Екінші толық емтихан нұсқасы", source: "BANDROOM Original", year: 2026, access: "key" as const, skills: [...skills] },
];
export const bandOptions = Array.from({length: 19}, (_, i) => i / 2);
export function overallBand(scores: readonly number[]) {
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / 2) / 2;
}
export const formatBand = (number: number) => number.toFixed(1);

export function estimatedWritingBand(task1:readonly number[],task2:readonly number[]) {
  const total=(scores:readonly number[])=>scores.reduce((sum,score)=>sum+score,0);
  return Math.round((total(task1)+2*total(task2))/6)/2;
}
export function estimatedSpeakingBand(criteria:readonly number[]) {
  return Math.round(criteria.reduce((sum,score)=>sum+score,0)/2)/2;
}
