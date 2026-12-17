import fs from "node:fs/promises";
import { Presentation, PresentationFile } from "file:///C:/Program%20Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs";

const p = Presentation.create({ slideSize: { width: 1280, height: 720 } });
const C = { bg:"#101726", ink:"#F4F6FF", muted:"#B8C4D9", accent:"#91A7FF", teal:"#62DFC5", line:"#34435D", panel:"#1D293D" };
function box(s,x,y,w,h,fill,stroke="none",geometry="rect") {
  return s.shapes.add({geometry,position:{left:x,top:y,width:w,height:h},fill,
    line:{style:"solid",fill:stroke,width:stroke==="none"?0:1}});
}
function text(s,str,x,y,w,h,size,color=C.ink,bold=false) {
  const a=box(s,x,y,w,h,"none","none","textbox");
  a.text=str; a.text.style={fontFamily:"Arial",fontSize:size+"pt",color,bold}; return a;
}
function slide(title,sub,n) {
  const s=p.slides.add();s.background.fill=C.bg;
  text(s,"CIVICPROOF   /   PS-6",64,32,480,25,12,C.teal,true);
  text(s,title,64,76,1150,62,32,C.ink,true);
  text(s,sub,64,146,1140,52,17,C.muted);
  box(s,64,663,1152,1,C.line);
  text(s,"CivicProof",64,675,250,25,11,C.muted);
  text(s,String(n).padStart(2,"0"),1165,675,50,25,11,C.muted);
  return s;
}
function note(s,t) { s.speakerNotes.text=t; }
function shot(s,x,y,w,h,label,detail) {
  box(s,x,y,w,h,C.panel,C.line,"roundRect");
  text(s,"SCREENSHOT",x+24,y+24,w-48,28,12,C.teal,true);
  text(s,label,x+24,y+h/2-35,w-48,55,23,C.ink,true);
  text(s,detail,x+24,y+h/2+25,w-48,68,15,C.muted);
}
function point(s,title,body,x,y,w) {
  text(s,title,x,y,w,35,20,C.accent,true);
  text(s,body,x,y+40,w,85,16,C.muted);
}
{
  const s=p.slides.add();s.background.fill=C.bg;
  for(let i=0;i<9;i++) {box(s,780+i*47,0,2,720,C.line);}
  for(let i=0;i<8;i++) {box(s,770,70+i*85,510,2,C.line);}
  box(s,882,210,145,145,C.panel,C.accent,"roundRect");
  box(s,930,258,49,49,C.teal,"none","ellipse");
  text(s,"CivicProof",64,210,700,100,56,C.ink,true);
  text(s,"Civic issue reporting and triage",68,325,680,70,25,C.muted);
  text(s,"HACK4HACK BUILDATHON   /   PS-6",68,550,650,35,14,C.teal,true);
  note(s,"Introduce CivicProof as a prototype for citizens and ward officers. The graphic is a schematic map.");
}
{
  const s=slide("Duplicate reports can hide urgent issues","The PS-6 scenario describes a flooded underpass and a nearby open manhole.",2);
  point(s,"25 flood reports","Citizens may photograph the same underpass from different angles.",64,240,345);
  point(s,"Reused photo","A recycled pothole image can waste an officer’s review time.",465,240,345);
  point(s,"Critical hazard","An open manhole 300 m away still needs immediate attention.",862,240,345);
  box(s,64,443,1152,95,C.panel,C.line,"roundRect");
  text(s,"The goal is one actionable ticket per issue, with evidence and risk kept visible.",88,468,1100,54,21,C.ink,true);
  note(s,"The counts and distance come from the organizer’s illustrative scenario. They are not measured product results.");
}
{
  const s=slide("Who uses CivicProof?","Citizens report issues. Ward officers review evidence and update progress.",3);
  point(s,"Citizen","Upload a photo, share a location and add a note. Receive a ticket reference.",64,230,520);
  point(s,"Ward officer","Review the queue, inspect evidence and record status changes.",660,230,520);
  point(s,"Public viewer","Explore the map and see ticket status and approved photos.",64,430,520);
  point(s,"Access control","Officer actions require server authorization. Registration uses a single officer slot after migration.",660,430,520);
  note(s,"The officer role and its database migration require authenticated end-to-end verification.");
}
{
  const s=slide("Citizen reporting","Capture the report form and the receipt after a successful submission.",4);
  shot(s,64,210,548,400,"Report form","Use /report with photo, location and note visible.");
  shot(s,640,210,576,400,"Submission receipt","Capture the ticket reference and classification or review status.");
  note(s,"Use a labelled synthetic example or a consented photo. Do not expose personal details.");
}
{
  const s=slide("Public map and officer queue","The map shows public status. The officer workspace includes priority and SLA information.",5);
  shot(s,64,210,548,400,"Public map","Capture /map with markers, filters and ticket list.");
  shot(s,640,210,576,400,"Officer queue","Capture /officer after sign-in, with priority and SLA visible.");
  note(s,"If officer access is not configured, keep the placeholder and explain the limitation. Label synthetic records.");
}
{
  const s=slide("Evidence checks and duplicate review","Matching uses location, category and visual or text cues. Uncertain matches need review.",6);
  point(s,"Image checks","Compare hashes with stored photos and flag EXIF or GPS inconsistencies for review.",64,220,505);
  point(s,"Safety priority","Possible critical hazards remain visible even when evidence needs review.",64,400,505);
  shot(s,610,210,606,400,"Evidence review","Capture an officer ticket showing a reuse flag or match rationale.");
  note(s,"A missing EXIF field alone does not establish fraud. Automatic linking depends on migration 0004 and remains unverified end to end.");
}
{
  const s=slide("System architecture","A Next.js server mediates access to Gemini and Supabase.",7);
  const nodes=[["Citizen / officer","Browser interface",64],["Next.js server","Validation and authorization",465],["Supabase","Database and private storage",866]];
  for(const [a,b,x] of nodes){box(s,x,270,350,125,C.panel,C.line,"roundRect");text(s,a,x+18,290,315,40,20,C.ink,true);text(s,b,x+18,340,315,40,14,C.muted);}
  box(s,414,330,51,2,C.accent);box(s,815,330,51,2,C.accent);
  box(s,630,395,2,55,C.accent);box(s,465,450,350,110,C.panel,C.line,"roundRect");
  text(s,"Gemini",485,465,310,35,20,C.ink,true);text(s,"Classification and comparison",485,505,315,40,14,C.muted);
  note(s,"Original media stays private. The server sends sanitized images and notes for analysis. Database migrations govern transactional workflows.");
}
{
  const s=slide("Repair closure and evidence","The workflow requires approved before and after photos for resolution.",8);
  shot(s,64,210,1152,400,"Ticket detail with before and after photos","Capture an authorized ticket after photo approval. Include status history if possible.");
  note(s,"This workflow is implemented in code. Authenticated closure has not been verified in the recorded tests. Full same-scene proof scoring remains deferred.");
}
{
  const s=slide("Current status and next steps","The prototype has a working intake path and public map. Several workflows need further verification.",9);
  point(s,"Verified locally","Production build, lint, type checking and 12 unit tests passed. Live synthetic intake reached Gemini and Supabase.",64,225,535);
  point(s,"Verify next","Apply pending migrations, provision an officer and test linking, authorization and closure.",660,225,535);
  point(s,"Improve evaluation","Test distinct nearby issues and different angles of the same scene. Check voice on target devices.",64,435,535);
  point(s,"Future work","Add same-scene repair checks, historical hotspot analysis and reversible trust signals.",660,435,535);
  note(s,"Avoid claiming forecast or trust scoring is live. The configured database migration state may have changed since the recorded tests; verify before presenting.");
}
await fs.mkdir(".presentation-build/render",{recursive:true});
await fs.mkdir("deliverables",{recursive:true});
for(let i=0;i<p.slides.items.length;i++){
  const png=await p.export({slide:p.slides.items[i],format:"png",scale:1});
  await fs.writeFile(".presentation-build/render/slide-"+(i+1)+".png",new Uint8Array(await png.arrayBuffer()));
}
await (await PresentationFile.exportPptx(p)).save(".presentation-build/candidate.pptx");
