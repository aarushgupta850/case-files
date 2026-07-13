/* Integration tests for Case Files — drives the real DOM in jsdom.
   Covers: onboarding, playthrough (strike/hint/wrong-trap/right-crack/advance),
   keyboard, cold cases, resume + recap, corrupted-save recovery, settings
   persistence, case intro, Exam Pace clock, and the full accusation sequence.
   Usage: node integration.js         (from the test/ directory)                */
const { JSDOM } = require("jsdom");
const fs = require("fs");
const path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

const results = [];
const check = (name, cond, extra) => results.push({ name, ok: !!cond, extra: extra || "" });
let reported = false;
function report(){
  if (reported) return; reported = true;
  let pass = 0;
  for (const r of results){ console.log((r.ok?"  ✓":"  ✗")+" "+r.name+(r.extra?("  ["+r.extra+"]"):"")); if (r.ok) pass++; }
  console.log("\n"+pass+"/"+results.length+" integration checks passed");
  process.exitCode = (pass===results.length && results.length>=30) ? 0 : 1;
}
process.on("exit", report);
process.on("uncaughtException", e => { console.log("\n!! threw: "+e.message+"\n"); report(); process.exit(1); });

const errors = [];
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://casefiles.test/",
  pretendToBeVisual: true,
  beforeParse(window){
    const P = () => ({ value:0, setValueAtTime(){}, exponentialRampToValueAtTime(){}, linearRampToValueAtTime(){} });
    window.AudioContext = function(){ return {
      state:"running", currentTime:0, sampleRate:44100, destination:{}, resume(){return Promise.resolve();},
      createGain(){return {gain:P(),connect(){}};}, createOscillator(){return {type:"",frequency:{value:0},connect(){},start(){},stop(){}};},
      createBiquadFilter(){return {type:"",frequency:{value:0,linearRampToValueAtTime(){}},Q:{value:0},connect(){}};},
      createBufferSource(){return {buffer:null,loop:false,connect(){},start(){},stop(){}};},
      createBuffer(){return {getChannelData(){return new Float32Array(8);}};}
    };};
    window.localStorage.setItem("casefiles.v1.settings", JSON.stringify({ reduceMotion:true, onboarded:false, volume:0.3, muted:false }));
    window.addEventListener("error", e => errors.push(String(e.error||e.message)));
  }
});
const win = dom.window, doc = win.document;
const app = () => doc.getElementById("app");
const txt = () => app().textContent;
const q = sel => app().querySelector(sel);
const qa = sel => Array.from(app().querySelectorAll(sel));
const click = node => node.dispatchEvent(new win.MouseEvent("click",{bubbles:true}));

check("Onboarding shown on first launch", /Orientation|DAY ONE/.test(txt()));
win.finishOnboarding();
check("Menu renders after onboarding", /CASE FILES/.test(txt()) && /Full Cases/.test(txt()));

win.startCase("case1");
check("Case starts on lead 1", /LEAD 1\/27/.test(txt()) && !!q(".choices"));

let c0 = q(".choice"), sb = c0.querySelector(".strike-toggle");
click(sb); check("Strike toggles 'struck'", c0.classList.contains("struck"));
click(sb); check("Strike can be un-struck", !c0.classList.contains("struck"));
doc.dispatchEvent(new win.KeyboardEvent("keydown",{key:"1",bubbles:true}));
check("Keyboard '1' strikes a choice", qa(".choice")[0].classList.contains("struck"));

const hintBtn = qa("button").find(b=>/Consult the Sergeant/.test(b.textContent));
click(hintBtn);
check("Hint shows Sergeant nudge", /Sergeant/.test(txt()));
check("Hint eliminates a choice", qa(".choice.struck").length >= 1);

let sawRight=false;
for (const ch of qa(".choice")){ click(ch); if (ch.classList.contains("selected-right")){ sawRight=true; break; } }
check("Right answer cracks the lead (stamp+clue)", sawRight && /LEAD CRACKED/.test(txt()) && /Clue —/.test(txt()));
let nextBtn = qa("button").find(b=>/Next lead/.test(b.textContent));
check("Advance control appears", !!nextBtn); click(nextBtn);
check("Advanced to lead 2", /LEAD 2\/27/.test(txt()));

for (const k of ["A","B","C","D"]){ doc.dispatchEvent(new win.KeyboardEvent("keydown",{key:k,bubbles:true})); if (/LEAD CRACKED/.test(txt())) break; }
check("Keyboard A-D answers a lead", /LEAD CRACKED/.test(txt()));
// Enter advances once a lead is unlocked (spec §7)
doc.dispatchEvent(new win.KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
check("Enter advances to the next lead", /LEAD 3\/27/.test(txt()));

let sawWrongTrap=false;
for (let a=0; a<12 && !sawWrongTrap && !/Name the (killer|forger)/.test(txt()); a++){
  const first = qa(".choice")[0]; if (!first) break;
  click(first);
  if (first.classList.contains("selected-wrong")) sawWrongTrap = /✗/.test(txt()) && /(Overstatement|Half-Truth|Red Herring|Wrong Question|Reversal)/.test(txt());
  for (const ch of qa(".choice")){ click(ch); if (ch.classList.contains("selected-right")) break; }
  const nb = qa("button").find(b=>/Next lead →|To the accusation →/.test(b.textContent)); if (nb) click(nb);
}
check("Wrong answer names a trap (per-distractor feedback)", sawWrongTrap);

const cold = JSON.parse(win.localStorage.getItem("casefiles.v1.cold")||"{}");
check("Cold case saved on first miss", Object.keys(cold).length >= 1, "entries:"+Object.keys(cold).length);
win.screenRouter("cold");
check("Cold Cases screen lists misses", /Cold Cases/.test(txt()) && /Reopen/.test(txt()));

check("Run persisted", !!win.localStorage.getItem("casefiles.v1.run"));
win.resumeCase();
check("Resume shows 'Previously on' recap", /PREVIOUSLY ON/.test(txt()));

win.localStorage.setItem("casefiles.v1.run", "{bad json ]");
win.localStorage.setItem("casefiles.v1.career", "@@corrupt@@");
let crashed=false; try { win.boot(); } catch(e){ crashed=true; }
check("Corrupted save does not crash boot", !crashed);
check("Corrupted save falls back to a usable screen", /CASE FILES|Precinct/.test(txt()) && app().children.length>0);

win.screenRouter("settings");
const mute = qa("input[type=checkbox]")[0]; mute.checked = true; mute.dispatchEvent(new win.Event("change",{bubbles:true}));
check("Mute persists to localStorage", JSON.parse(win.localStorage.getItem("casefiles.v1.settings")).muted===true);
check("Reduced-motion override in Settings", /Reduce motion/.test(txt()));
const rInput = q("input.confirm"), rBtn = qa("button").find(b=>/Reset all data/.test(b.textContent));
check("Reset requires type-to-confirm", !!rInput && rInput.getAttribute("placeholder")==="type RESET" && !!rBtn && rBtn.disabled);

win.startFocus("boundaries");
check("Focus mode starts a lead", /FOCUS/.test(txt()) && !!q(".choices"));
// Esc in Focus mode must not open a case-only board or crash
const errsBefore = errors.length;
doc.dispatchEvent(new win.KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
check("Esc in Focus mode is safe (no crash, no broken board)", errors.length===errsBefore && !doc.getElementById("overlay-root").firstChild);

win.screenCaseIntro("case1");
check("Case intro shows suspects + pacing toggles", /Persons of interest/.test(txt()) && /Detective’s Watch/.test(txt()) && /Exam Pace/.test(txt()));
const boxes = qa("input[type=checkbox]");
check("Detective's Watch OFF by default", boxes[0].checked===false);
boxes[1].checked = true;
click(qa("button").find(b=>/Open the case/.test(b.textContent)));
check("Exam Pace clock shows on lead", /\d+:\d\d/.test(txt()));

const accuse = /Name the (killer|forger)/;
let g=0; while(!accuse.test(txt()) && g<40){ g++;
  let solved=false; for (const ch of qa(".choice")){ click(ch); if (ch.classList.contains("selected-right")){ solved=true; break; } }
  if (!solved) break;
  const nb = qa("button").find(b=>/Next lead →|To the accusation →/.test(b.textContent)); if (nb) click(nb); else break;
}
check("All 27 leads solvable to the accusation", accuse.test(txt()), "leads:"+g);
click(qa(".suspect.pick").find(s=>/Vera Lindqvist/.test(s.textContent)));
click(Array.from(doc.querySelectorAll("button")).find(b=>/Yes — charge/.test(b.textContent)));
check("Wrong accusation dismissed w/ specific reasoning", /won’t hold|CHARGE DISMISSED/.test(app().textContent) && /Vera/.test(app().textContent));
click(qa("button").find(b=>/Back to the evidence board/.test(b.textContent)));
check("Wrong charge returns to accusation screen", accuse.test(txt()));
click(qa(".suspect.pick").find(s=>/Oscar Bell/.test(s.textContent)));
click(Array.from(doc.querySelectorAll("button")).find(b=>/Yes — charge/.test(b.textContent)));
check("Correct accusation closes the case", /CASE CLOSED/.test(txt()) && /Oscar Bell/.test(txt()));
check("Report shows per-skill breakdown", /By skill/.test(txt()));
check("Report shows pace stats (Exam Pace on)", /per lead/.test(txt()));
check("Case marked solved in storage", (JSON.parse(win.localStorage.getItem("casefiles.v1.caseMeta")||"{}").case1||{}).solved===true);

// ---------- Case 2 is a complete, different, solvable case ----------
win.screenCaseIntro("case2");
check("Case 2 intro loads (art forgery)", /Cartographer|forgery|Thornfield/.test(txt()));
click(qa("button").find(b=>/Open the case/.test(b.textContent)));
check("Case 2 starts on lead 1", /LEAD 1\/27/.test(txt()));
let g2=0; while(!accuse.test(txt()) && g2<40){ g2++;
  let solved=false; for (const ch of qa(".choice")){ click(ch); if (ch.classList.contains("selected-right")){ solved=true; break; } }
  if (!solved) break;
  const nb = qa("button").find(b=>/Next lead →|To the accusation →/.test(b.textContent)); if (nb) click(nb); else break;
}
check("Case 2: all 27 leads solvable to accusation", accuse.test(txt()), "leads:"+g2);
click(qa(".suspect.pick").find(s=>/Hugo Brandt/.test(s.textContent)));   // false-trail suspect
click(Array.from(doc.querySelectorAll("button")).find(b=>/Yes — charge/.test(b.textContent)));
check("Case 2: wrong charge (dealer) dismissed with reasoning", /won’t hold|CHARGE DISMISSED/.test(app().textContent) && /Brandt|provenance/.test(app().textContent));
click(qa("button").find(b=>/Back to the evidence board/.test(b.textContent)));
click(qa(".suspect.pick").find(s=>/Lena Sorokin/.test(s.textContent)));   // the forger
click(Array.from(doc.querySelectorAll("button")).find(b=>/Yes — charge/.test(b.textContent)));
check("Case 2: correct charge (conservator) solves it", /CASE CLOSED/.test(txt()) && /Sorokin/.test(txt()));

// ---------- Detective's Record sparkline (>=2 sessions after two solved cases) ----------
win.screenRouter("record");
check("Record shows a sparkline after 2 sessions", !!q("svg") && /First-try %/.test(txt()));
check("Record shows weakest-skill deep-link", /Your next focus/.test(txt()));

// ---------- Cold Cases: reopen (first-try) closes into archive ----------
const correctTexts = new Set(Object.values(win.__cfBank).map(qq=>qq.choices.find(c=>c.correct).text));
const openColdIds = Object.keys(JSON.parse(win.localStorage.getItem("casefiles.v1.cold")||"{}"));
check("There are cold cases to reopen", openColdIds.length>=1, "open:"+openColdIds.length);
win.startColdReopen(openColdIds);
let cg=0;
while(/COLD CASE REVIEW/.test(txt()) && cg<openColdIds.length+3){
  cg++;
  const correctChoice = qa(".choice").find(ch=>correctTexts.has((ch.querySelector(".ctext")||{}).textContent));
  if (correctChoice) click(correctChoice); else { for (const ch of qa(".choice")){ click(ch); if (ch.classList.contains("selected-right")) break; } }
  const nb = qa("button").find(b=>/next →|Done →/i.test(b.textContent)); if (nb) click(nb); else break;
}
const arch = JSON.parse(win.localStorage.getItem("casefiles.v1.coldArchive")||"{}");
check("Cold reopen (first-try) closes cases into archive", Object.keys(arch).length>=1, "archived:"+Object.keys(arch).length);
win.screenRouter("cold");
check("Cold Cases shows the Closed archive", /Closed — Archive/.test(txt()));

check("No uncaught runtime errors", errors.length===0, errors.slice(0,3).join(" | "));
