import test from "node:test";
import assert from "node:assert/strict";
import { estimatedSpeakingBand,estimatedWritingBand,exams,overallBand } from "../lib/exams";
import { grade } from "../lib/grading";
import { manifestSchema,originalManifest } from "../lib/manifest";
import { paper01 } from "../lib/content/paper01";
import { paper02 } from "../lib/content/paper02";

test("overall uses all official quarter-band rounding edges",()=>{
 const fixtures:[number[],number][]=[
  [[6,6,6,6.5],6],[[6,6,6.5,6.5],6.5],[[6,6.5,6.5,6.5],6.5],
  [[6.5,6.5,6.5,7],6.5],[[6.5,6.5,7,7],7],[[6.5,7,7,7],7],[[0,0,0,0],0],[[9,9,9,9],9],
 ];
 for(const [scores,expected] of fixtures)assert.equal(overallBand(scores),expected);
});
test("Writing Task 2 is double-weighted and Speaking criteria are equal",()=>{
 assert.equal(estimatedWritingBand([6,6,6,6],[7.5,7.5,7.5,7.5]),7);
 assert.equal(estimatedWritingBand([8,8,8,8],[5,5,5,5]),6);
 assert.equal(estimatedSpeakingBand([6,6.5,7,7.5]),7);
});
test("both original imports validate and all forty marks match their answer keys",()=>{
 [paper01,paper02].forEach((paper,index)=>{
  const manifest=manifestSchema.parse(originalManifest(exams[index],paper));
  assert.equal(manifest.paper.listening.length,4);
  for(const skill of ["listening","reading"] as const){
   const answer=Object.fromEntries(paper[skill].flatMap(group=>group.questions.map(question=>[question.id,question.each?question.correct:question.correct[0]])));
   const result=grade(paper,skill,answer);
   assert.equal(result.total,40);
   assert.equal(result.raw,40);
   assert.equal(result.band,9);
   assert.equal(grade(paper,skill,{}).band,0);
  }
 });
});
test("server checks numerical equivalence, configured word limits, and independent multiple marks",()=>{
 assert.equal(grade(paper01,"listening",{3:"TWENTY",33:"minus eighteen"}).raw,2);
 assert.equal(grade(paper01,"listening",{3:"about twenty",33:"minus eighteen degrees"}).raw,0);
 const group=paper01.listening[1].questions.find(question=>question.choose)!;
 assert.equal(grade(paper01,"listening",{[group.id]:["D","A"]}).raw,2);
 assert.equal(grade(paper01,"listening",{[group.id]:["A","A"]}).raw,1);
 assert.equal(grade(paper01,"reading",{8:"cells",9:"the cold winter"}).raw,1);
});
test("published reference points are preserved in each original scoring profile",()=>{
 for(const paper of [paper01,paper02]){
  for(const [skill,threshold] of [["listening",16],["reading",15]] as const){
   for(const [raw,band] of [[threshold,5],[23,6],[30,7],[35,8]]){
    const all=paper[skill].flatMap(group=>group.questions);
    let marks=0;
    const answers:Record<string,string|string[]>={};
    for(const q of all){
     if(marks>=raw)break;
     const count=Math.min(q.choose||1,raw-marks);
     answers[q.id]=q.each?q.correct.slice(0,count):q.correct[0];
     marks+=count;
    }
    assert.equal(grade(paper,skill,answers).band,band);
   }
  }
 }
});
