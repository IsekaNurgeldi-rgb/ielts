import "server-only";
import { baseline } from "./manifest";
import type { Answer, MarkedQuestion, Paper, Result } from "./question";

const ones = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
const tens = ["twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
const wordsToNumber = new Map(ones.map((word, n) => [word, String(n)]));
for (const [i, decade] of tens.entries()) {
  const n = (i + 2) * 10;
  wordsToNumber.set(decade, String(n));
  for (let j = 1; j < 10; j++) wordsToNumber.set(`${decade} ${ones[j]}`,String(n+j));
}
const normalized = (text: string) => text.normalize("NFKC").toLowerCase().trim().replace(/[‘’]/g,"'").replace(/[‐‑−–]/g,"-").replace(/\s+/g," ");
const numericLiteral = /^-?\d+(?:\.\d+)?$/;
function numeric(text: string) {
  const parsed = normalized(text).replace(/(?<=\d),(?=\d{3}(?:\D|$))/g,"");
  if (numericLiteral.test(parsed)) return String(Number(parsed));
  const spelled = parsed.replaceAll("-"," ");
  if (spelled.startsWith("minus ")) {
    const value = wordsToNumber.get(spelled.slice(6));
    if (value !== undefined) return `-${value}`;
  }
  return wordsToNumber.get(spelled);
}

function matches(question: MarkedQuestion, answer: string) {
  if (!answer.trim()) return false;
  if (question.options) return question.correct.includes(answer);
  const input = normalized(answer).replace(/[.?!]$/, "");
  const limit = question.limit;
  if (limit) {
    const asNumber = limit.numbers ? numeric(input) : undefined;
    if (asNumber !== undefined) return question.correct.some(expected => numeric(expected) === asNumber);
    const tokens = input.split(" ");
    const actualNumbers = tokens.filter(word => numericLiteral.test(word)).length;
    if (actualNumbers > limit.numbers || tokens.length - actualNumbers > limit.words) return false;
  }
  return question.correct.some(expected => normalized(expected).replace(/[.?!]$/, "") === input);
}

export function grade(paper: Paper, skill: "reading" | "listening", answers: Record<string, Answer>, thresholds = baseline[skill]): Result {
  const review = paper[skill].flatMap(group => group.questions.map(question => {
    const answer = answers[String(question.id)] ?? "";
    const points = question.each
      ? [...new Set(Array.isArray(answer) ? answer.slice(0, question.choose) : [answer])].filter(value => matches(question,value)).length
      : Number(typeof answer === "string" && matches(question,answer));
    const expected = question.correct.map(value => question.options?.find(option => option.value === value)?.label || value);
    const display = (value: string) => question.options?.find(option => option.value === value)?.label || value;
    return { id:question.id,prompt:question.prompt,answer:Array.isArray(answer)?answer.map(display):display(answer),expected,explanation:question.explanation,explanations:question.explanations,points,max:question.choose || 1 };
  }));
  const raw = review.reduce((sum,item)=>sum+item.points,0);
  const total = review.reduce((sum,item)=>sum+item.max,0);
  const attempted = review.some(item => Array.isArray(item.answer) ? item.answer.length : item.answer.trim());
  const band = attempted ? Math.max(.5,thresholds.findLastIndex(limit => raw >= limit) / 2) : 0;
  return {raw,total,band,review,...(skill==="listening" ? {transcripts:paper.listening.map(group=>group.transcript ?? [])}: {})};
}
