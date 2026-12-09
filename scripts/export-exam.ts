import { writeFile } from "node:fs/promises";
import { exams } from "../lib/exams";
import { manifestSchema,originalManifest } from "../lib/manifest";
import { paper01 } from "../lib/content/paper01";
import { paper02 } from "../lib/content/paper02";

async function main(){
 const [slug,output]=process.argv.slice(2);
 const index=exams.findIndex(exam=>exam.id===slug);
 if(index<0||!output) throw Error("Usage: npm run export:exam -- academic-01 ./new-exam.json");
 const manifest=manifestSchema.parse(originalManifest(exams[index],[paper01,paper02][index]));
 await writeFile(output,`${JSON.stringify(manifest,null,2)}\n`,{flag:"wx",mode:0o600});
}
void main().catch(error=>{console.error((error as Error).message);process.exitCode=1;});
