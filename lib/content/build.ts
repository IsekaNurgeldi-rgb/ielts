import type { Group, MarkedQuestion, QuestionType } from "../question";

const types: Record<string, QuestionType> = {
  mc: "Multiple Choice", multi: "Multiple Answers", form: "Form Completion", note: "Note Completion",
  table: "Table Completion", summary: "Summary Completion", sentence: "Sentence Completion",
  flow: "Flow-chart Completion", match: "Matching", map: "Map Labelling", diagram: "Diagram Labelling",
  short: "Short Answer", tf: "True / False / Not Given", yn: "Yes / No / Not Given", headings: "Matching Headings",
  info: "Matching Information", features: "Matching Features", endings: "Matching Sentence Endings",
};
const defaults = { tf: ["True", "False", "Not Given"], yn: ["Yes", "No", "Not Given"] } as Record<string, string[]>;
export function group(title: string, base: number, rows: string, material: string | string[]): Group {
  let id = base;
  const questions = rows.trim().split("\n").map(line => {
    const [type, prompt, key, explanation, options, rule, visual] = line.split("|").map(word => word.trim());
    if (!type || !types[type] || !prompt || !key || !explanation) throw Error(`Malformed question in ${title}: ${line}`);
    const correct = key.split("~");
    const question: MarkedQuestion = { id, type: types[type], prompt, correct, explanation };
    if (visual) question.visual = visual.split("~");
    if (options || defaults[type]) question.options = (options?.split("~") || defaults[type]).map((label, index) => ({ value: defaults[type] || type==="map" ? label : String.fromCharCode(65 + index), label }));
    if (type === "multi") { question.choose = correct.length; question.each = true; }
    if (!question.options) {
      const [words, numbers] = (rule || "2,0").split(",").map(Number);
      question.limit = { words, numbers };
      if (numbers) {
        const small = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
        question.numeric = Object.fromEntries(small.map((name, index) => [name, String(index)]));
      }
    }
    id += question.choose || 1;
    return question;
  });
  if (id - base !== (base === 27 ? 14 : base === 1 && typeof material === "string" || base === 14 ? 13 : 10)) throw Error(`Unexpected number of marks for ${title}: ${id - base}`);
  return { title, ...(typeof material === "string" ? { text: material.trim() } : { transcript: material }), questions };
}
