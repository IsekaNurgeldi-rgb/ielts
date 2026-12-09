import type { Skill } from "./exams";

export type Answer = string | string[];
export type Choice = { value: string; label: string };
export type QuestionType =
  | "Multiple Choice" | "Multiple Answers" | "Form Completion" | "Note Completion"
  | "Table Completion" | "Summary Completion" | "Sentence Completion" | "Flow-chart Completion"
  | "Matching" | "Map Labelling" | "Diagram Labelling" | "Short Answer"
  | "True / False / Not Given" | "Yes / No / Not Given" | "Matching Headings"
  | "Matching Information" | "Matching Features" | "Matching Sentence Endings";

export type Question = {
  id: number;
  type: QuestionType;
  prompt: string;
  options?: Choice[];
  limit?: { words: number; numbers: number };
  choose?: number;
  visual?: string[];
  hint?: string;
};
export type MarkedQuestion = Question & {
  correct: string[];
  explanation: string;
  numeric?: Record<string, string>;
  explanations?: {ru?:string;kk?:string};
  each?: boolean;
};
export type Group = { title: string; text?: string; questions: MarkedQuestion[]; transcript?: string[] };
export type Writing = { title: string; task: string; visual?: { label: string; columns: string[]; rows: string[][] }; guidance: string; image?: string; hasImage?:boolean };
export type Speaking = { intro: string[]; cue: string; points: string[]; followUp: string; discussion: string[] };
export type Paper = { listening: Group[]; reading: Group[]; writing: [Writing, Writing]; speaking: Speaking };
export type PublicGroup = Omit<Group, "questions" | "transcript"> & { questions: Question[] };
export type PublicPaper =
  | { skill: "reading" | "listening"; groups: PublicGroup[] }
  | { skill: "writing"; tasks: [Writing, Writing] }
  | { skill: "speaking"; speaking: Speaking };
export type ReviewItem = { id: number; prompt: string; answer: Answer; expected: string[]; explanation: string; explanations?: { ru?:string; kk?:string }; points: number; max: number };
export type Assessment = { bands: number[]; explanation: string[]; next: string[]; summary: string };
export type Result = { raw: number | null; total: number | null; band: number | null; review?: ReviewItem[]; transcripts?: string[][]; estimates?: Assessment[]; summary?: string; transcript?: string[]; model?: string; method?: string };
export type Mode = "exam" | "practice";
export type AttemptState = { id: string; examId: string; skill: Skill; mode: Mode; runId: string | null; startedAt: string; deadline: string | null; listeningAt: string | null; finishedAt: string | null; answers: Record<string, Answer>; flags: number[]; notes: string; highlights: Record<string, string[]>; result: Result | null; revision: number };
