/* Content QA for Case Files — runs the game's data logic under a light DOM shim.
   Checks: structure of every question, domain weighting, difficulty curve,
   correct-answer letter distribution (Fisher-Yates), and a 10-question spot-check.
   Usage: node content.js            (from the test/ directory)                     */
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error("Could not find <script> in index.html"); process.exit(1); }
let code = m[1].replace(/^\s*"use strict";/, "");

/* --- minimal DOM/window shim so the engine loads headlessly --- */
const chain = new Proxy(function(){}, { get(t,p){
  if (p==="classList") return { add(){},remove(){},toggle(){} };
  if (p==="style"||p==="dataset") return {};
  if (p==="matches") return false;
  if (p==="state") return "running";
  if (p==="sampleRate") return 44100;
  if (p==="currentTime") return 0;
  if (p==="firstChild") return null;
  return chain;
}, apply(){ return chain; }, set(){ return true; } });
function makeEl(){ return new Proxy(function(){}, { get(t,p){
  if (p==="classList") return { add(){},remove(){},toggle(){} };
  if (p==="style"||p==="dataset") return {};
  if (p==="appendChild") return x=>x;
  if (["addEventListener","setAttribute","focus"].includes(p)) return ()=>{};
  return chain;
}, apply(){ return chain; }, set(){ return true; } }); }
const _s = {};
global.localStorage = { getItem:k=>k in _s?_s[k]:null, setItem:(k,v)=>{_s[k]=String(v);}, removeItem:k=>{delete _s[k];}, key:i=>Object.keys(_s)[i]||null, get length(){ return Object.keys(_s).length; } };
global.document = { querySelector:()=>makeEl(), querySelectorAll:()=>[], createElement:()=>makeEl(), createTextNode:t=>({t}), addEventListener:()=>{}, documentElement:{style:{setProperty(){}}}, body:{classList:{add(){},remove(){},toggle(){}}} };
global.window = { addEventListener:()=>{}, removeEventListener:()=>{}, matchMedia:()=>({matches:false}), AudioContext:function(){return chain;}, localStorage:global.localStorage };
global.setTimeout=()=>0; global.setInterval=()=>0; global.clearInterval=()=>{}; global.clearTimeout=()=>{}; global.alert=()=>{};

code += "\n;global.__BANK=BANK;global.__SKILLS=SKILLS;global.__TRAPS=TRAPS;global.__fy=fisherYates;global.__CASES=CASES;global.__FOCUS=FOCUS_POOL;";
eval(code);
const BANK=global.__BANK, SKILLS=global.__SKILLS, TRAPS=global.__TRAPS, fy=global.__fy, CASES=global.__CASES;

let fails=[], pass=0, tests=0;
function ok(name, cond, extra){ tests++; if(cond){pass++; console.log("  ✓ "+name+(extra?"  ["+extra+"]":""));} else {console.log("  ✗ "+name+(extra?"  ["+extra+"]":"")); fails.push(name);} }

const wc = s => (s||"").trim().split(/\s+/).filter(Boolean).length;
function itemText(q){ let t=q.passage||""; const sp=q.stem.split("\n\n"); if(sp[1]) t+=" "+sp[1]; if(q.data){ t+=" "+q.data.headers.join(" ")+" "+q.data.rows.map(r=>r.join(" ")).join(" "); } return t; }

console.log("\n== STRUCTURAL QA (every question) ==");
const all = Object.values(BANK);
let structOk = true, dataQ = 0;
for (const q of all){
  const corr = q.choices.filter(c=>c.correct);
  const problems = [];
  if (q.choices.length !== 4) problems.push(q.choices.length+" choices");
  if (corr.length !== 1) problems.push(corr.length+" correct");
  for (const c of q.choices){
    if (!c.correct && !(c.trap in TRAPS)) problems.push("bad trap '"+c.trap+"'");
    if (!c.why || c.why.length < 10) problems.push("thin why");
  }
  if (!SKILLS[q.skill]) problems.push("bad skill");
  if (!q.clue || !q.clue.title || !q.clue.text) problems.push("no clue");
  const w = wc(itemText(q));
  if (w < 25 || w > 160) problems.push("item words "+w);
  const texts = q.choices.map(c=>c.text.toLowerCase().trim());
  if (new Set(texts).size !== texts.length) problems.push("dup choice");
  if (q.data) dataQ++;
  if (problems.length){ structOk = false; console.log("  ✗ "+q.id+": "+problems.join(", ")); }
}
ok("All "+all.length+" questions structurally valid", structOk);
// each full case should carry 2-3 data-table (Command of Evidence: Quantitative) questions
["case1","case2"].forEach((cid,i)=>{
  const n = CASES[cid].leads.map(id=>BANK[id]).filter(q=>q.data).length;
  ok("Case "+(i+1)+" has 2-3 data-table questions", n>=2 && n<=3, "found "+n);
});
// total bank meets the spec: 27 per case x2 + >=20 focus pool = >=74
const focusN = (global.__FOCUS||[]).length;
ok("Focus pool has >=20 standalone questions", focusN>=20, "found "+focusN);
ok("Total bank >=74 questions", all.length>=74, "found "+all.length);

const diffRank = { easy:0, medium:1, hard:2 };
["case1","case2"].forEach((cid, idx)=>{
  const c = CASES[cid];
  console.log("\n== WEIGHTING & CURVE (Case "+(idx+1)+" — "+c.title+") ==");
  const cq = c.leads.map(id=>BANK[id]);
  const dom = {}; cq.forEach(q=>{ const d=SKILLS[q.skill].domain; dom[d]=(dom[d]||0)+1; });
  const craftPct = dom.craft/cq.length, convPct = dom.conventions/cq.length;
  ok("Craft & Structure ~50%", craftPct>=0.40 && craftPct<=0.58, (craftPct*100).toFixed(0)+"%");
  ok("Conventions ~35%", convPct>=0.25 && convPct<=0.40, (convPct*100).toFixed(0)+"%");
  ok("27 leads", cq.length===27, ""+cq.length);
  const seq = cq.map(q=>diffRank[q.difficulty]);
  ok("Difficulty rises easy->medium->hard", seq[0]===0 && seq[26]===2 && Math.max(...seq.slice(0,9))<=1 && Math.min(...seq.slice(19))>=1);
});

console.log("\n== ANSWER DISTRIBUTION (Fisher-Yates, 12000 renders) ==");
const counts={A:0,B:0,C:0,D:0};
for (let t=0;t<12000;t++){ const q=all[t%all.length]; const sh=fy(q.choices); counts["ABCD"[sh.findIndex(c=>c.correct)]]++; }
const tot=12000, dev=Math.max(...["A","B","C","D"].map(k=>Math.abs(counts[k]/tot-0.25)))*100;
console.log("  A:"+(counts.A/tot*100).toFixed(1)+"% B:"+(counts.B/tot*100).toFixed(1)+"% C:"+(counts.C/tot*100).toFixed(1)+"% D:"+(counts.D/tot*100).toFixed(1)+"%");
ok("Correct answer uniform across A-D (max dev < 2%)", dev < 2, "dev "+dev.toFixed(2)+"%");

console.log("\n== SPOT-CHECK (10 questions, answer vs. own passage) ==");
const ids=Object.keys(BANK); const step=ids.length/10;
for (let i=0;i<10;i++){
  const q=BANK[ids[Math.floor(i*step)]]; const c=q.choices.find(x=>x.correct);
  console.log("  ["+(i+1)+"] "+q.id+" ("+q.skillLabel+"): ✓ "+c.text+" — "+c.why.slice(0,90)+"...");
}

console.log("\n"+pass+"/"+tests+" content checks passed"+(fails.length?("  FAILED: "+fails.join("; ")):""));
process.exit(fails.length?1:0);
