import { useEffect, useRef, useState } from "react";
import { inPieces, saidYes, speakable, spell, spokenFollowUp, spokenCommand, spokenCpts, spokenDate, spokenDenialCode, spokenDiagnosis, spokenPayer, spokenPlace, spokenRemark } from "../lib/voice";

// Asks for the claim one question at a time and fills in the same boxes the biller can type in.
// It uses the browser's own speech tools, so there is nothing to install and no key to set up.
const QUESTIONS = {
  code:   { ask: "What's the denial code?", again: "I didn't catch a denial code. Say it like C O 50.", label: "Denial code" },
  cpt:    { ask: "Which CPT was denied?", again: "I didn't catch a CPT. Say it digit by digit, like 9 5 8 1 0.", label: "Denied CPT" },
  payer:  { ask: "Who's the payer?", again: "I didn't catch the payer. Say its name again.", label: "Payer" },
  state:  { ask: "Which state is the Medicare claim in?", again: "I didn't catch the state. Say it again, or say skip.", label: "State" },
  dx:     { ask: "What's the diagnosis code?", again: "I didn't catch a diagnosis code. Say it like R 0 6 point 8 3, or say skip.", label: "Diagnosis" },
  billed: { ask: "Which other CPTs were billed that day?", again: "I didn't catch those CPTs. Say them one by one, or say skip.", label: "Other CPTs" },
  date:   { ask: "What was the date of service?", again: "I didn't catch the date. Say it like December 3rd, 2026.", label: "Date of service" },
  pos:    { ask: "Where was the service done?", again: "I didn't catch the place. Say office, outpatient hospital or emergency room, or say skip.", label: "Place of service" },
  rarc:   { ask: "Is there a remark code?", again: "I didn't catch a remark code. Say it like N 1 1 5, or say skip.", label: "Remark code" },
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const PROBLEMS = {
  "not-allowed": "The microphone is blocked. Allow it in your browser's site settings, then try again.",
  "service-not-allowed": "This browser doesn't allow speech recognition here. Try Chrome, Edge or Safari, or type in the boxes.",
  "audio-capture": "No microphone was found. Connect one, then try again.",
  network: "The browser's speech service couldn't be reached. Try again, or type in the boxes.",
};

export default function VoiceGuide({ claim, extra, describe, toCode, places, busy, answer, error, voiceRef, onAnswer, onStage, onActive, onFinish, onNew }) {
  const [supported, setSupported] = useState(false);
  const [stage, setStage] = useState("off"); // off, intro, on, paused
  const [line, setLine] = useState("");
  const [heard, setHeard] = useState("");
  const [listening, setListening] = useState(false);
  const [muted, setMuted] = useState(false);
  const run = useRef(0);        // a new number ends the conversation that was running
  const ear = useRef(null);     // the recognition in progress
  const endSpeech = useRef(null);
  const memory = useRef({ skipped: new Set(), asked: [] });
  const [telling, setTelling] = useState(false); // reading the fix, rather than asking about the claim
  const at = useRef(0);         // the step of the fix to read next
  const live = useRef({});
  live.current = { claim, extra, describe, toCode, places, muted, busy, answer, error, onAnswer, onStage, onFinish, onNew };

  useEffect(() => { setSupported(!!(window.SpeechRecognition || window.webkitSpeechRecognition)); }, []);

  function halt(next, message) {
    run.current++;
    ear.current?.abort();
    ear.current = null;
    endSpeech.current?.();
    setListening(false); setHeard("");
    if (message !== undefined) setLine(message);
    setStage(next); onActive(false);
  }
  // Typing in a box, or leaving the tab, pauses the conversation and closes the microphone.
  useEffect(() => {
    voiceRef.current = {
      pause: () => { if (stage === "on") halt("paused", "Paused. Carry on when you're ready."); },
      close: () => halt("off", ""),
      // The claim is being checked. If the biller has been talking, stay and read them the answer.
      checking: () => { if (stage === "on" || stage === "paused") { at.current = 0; tell(true); } else halt("off", ""); },
    };
    const hide = () => { if (document.hidden) voiceRef.current.pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [stage]);
  useEffect(() => () => { run.current++; ear.current?.abort(); window.speechSynthesis?.cancel(); }, []);

  function say(shown, spoken = shown) {
    setLine(shown);
    const synth = window.speechSynthesis;
    if (live.current.muted || !synth) return wait(250);
    return new Promise(done => {
      const pieces = inPieces(spoken);
      let timer, over = false;
      const finish = () => { if (over) return; over = true; clearTimeout(timer); endSpeech.current = null; synth.cancel(); setTimeout(done, 150); };
      const next = () => {
        clearTimeout(timer);
        if (over) return;
        const piece = pieces.shift();
        if (!piece) return finish();
        const voice = new SpeechSynthesisUtterance(piece);
        let passed = false;
        const pass = () => { if (!passed) { passed = true; next(); } };
        voice.lang = "en-US"; voice.onend = pass; voice.onerror = pass;
        timer = setTimeout(pass, 2500 + piece.length * 110); // some browsers never report the end
        synth.speak(voice);
      };
      endSpeech.current = finish;
      synth.cancel(); next();
    });
  }

  // Listens once. Resolves with up to five guesses, best first, or with the problem.
  function listen() {
    return new Promise(done => {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition, rec = new Recognition();
      const android = /android/i.test(navigator.userAgent); // repeats its results in continuous mode
      let guesses = [], problem = "", timer, over = false;
      const finish = () => { if (over) return; over = true; clearTimeout(timer); if (ear.current === rec) ear.current = null; setListening(false); done({ guesses, problem }); };
      const arm = ms => { clearTimeout(timer); timer = setTimeout(() => { try { rec.stop(); } catch {} setTimeout(finish, 1200); }, ms); };
      rec.lang = "en-US"; rec.interimResults = true; rec.maxAlternatives = 5; rec.continuous = !android;
      rec.onstart = () => { setListening(true); arm(9000); };
      rec.onresult = e => {
        const parts = Array.from(e.results);
        guesses = [...new Set([0, 1, 2, 3, 4].map(k => parts.map(p => (p[k] || p[0]).transcript).join(" ").replace(/\s+/g, " ").trim()))].filter(Boolean);
        setHeard(guesses[0] || "");
        arm(1900); // people pause between digits
      };
      rec.onerror = e => { if (PROBLEMS[e.error]) problem = PROBLEMS[e.error]; };
      rec.onend = finish;
      ear.current = rec;
      arm(15000);
      try { rec.start(); } catch { problem = PROBLEMS.network; finish(); }
    });
  }

  const read = {
    code: t => live.current.toCode(spokenDenialCode(t)),
    cpt: spokenCpts, billed: spokenCpts, dx: spokenDiagnosis, rarc: spokenRemark, date: t => spokenDate(t),
    payer: spokenPayer, state: spokenPayer, pos: t => spokenPlace(t, live.current.places),
  };

  function nextStep() {
    const { claim, extra } = live.current, { skipped } = memory.current;
    const open = k => !skipped.has(k) && !(k === "state" ? !/^\s*(original )?medicare\s*$/i.test(claim.payer) : claim[k]);
    return ["code", "cpt", "payer", "state", "dx", ...extra].find(open) || "confirm";
  }
  // What was just understood, said back with the next question.
  function echo(step, value) {
    if (step === "code") { const about = live.current.describe(value); return [`${value}${about ? `, ${about.toLowerCase()}` : " isn't in my list, so the AI will look it up"}.`, `${spell(value.replace("-", ""))}${about ? `, ${about}` : ", which isn't in my list"}.`]; }
    if (step === "pos") return [`${live.current.places[value].replace(/^\d+ — /, "")}.`];
    if (step === "date") { const d = new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" }); return [`${d}.`]; }
    if (step === "payer" || step === "state") return [`${value}.`];
    return [`${value}.`, `${spell(value)}.`];
  }

  async function talk() {
    const id = ++run.current, on = () => run.current === id;
    setStage("on"); setTelling(false); setHeard(""); onActive(true);
    let lead = [""], forced = "", retry = false, silent = 0, misses = 0;
    const count = () => ["code", "cpt", "payer", "dx"].filter(k => live.current.claim[k]).length;
    while (on()) {
      const step = forced || nextStep();
      const hintOnly = retry; // the hint already says what to do, so the question isn't asked twice
      forced = ""; retry = false;
      live.current.onStage(Math.min(6, 4 + count()));
      const c = live.current.claim;
      if (step === "confirm") {
        const need = !c.code ? "code" : !c.cpt ? "cpt" : "";
        if (need) { memory.current.skipped.delete(need); lead = [`I need the ${need === "code" ? "denial code" : "denied CPT"} to check this.`]; lead[1] = lead[0]; forced = need; continue; }
      }
      const short = [c.code, c.cpt, c.payer, c.dx].filter(Boolean);
      const question = step === "confirm" ? [`I have ${short.join(", ")}. Shall I check it?`, `I have ${[spell(c.code.replace("-", "")), spell(c.cpt), c.payer, c.dx && spell(c.dx)].filter(Boolean).join(", ")}. Shall I check it?`] : [hintOnly ? "" : QUESTIONS[step].ask];
      setHeard("");
      await say(`${lead[0]} ${question[0]}`.trim(), `${lead[1] || lead[0]} ${question[1] || question[0]}`.trim());
      if (!on()) return;
      const { guesses, problem } = await listen();
      if (!on()) return;
      if (problem) return halt("paused", problem);
      if (!guesses.length) {
        if (++silent > 1) return halt("paused", "I can't hear anything, so the microphone is off.");
        lead = ["I didn't hear anything."]; forced = step; continue;
      }
      silent = 0;
      lead = [""];
      const command = spokenCommand(guesses[0]);
      if (command?.type === "stop") return halt("paused", "Stopped. Your answers are in the boxes.");
      if (command?.type === "repeat") { forced = step; continue; }
      if (command?.type === "skip" && step !== "confirm") { memory.current.skipped.add(step); misses = 0; continue; }
      if (command?.type === "change") { memory.current.skipped.delete(command.field); forced = command.field; continue; }
      if (step === "confirm") {
        if (guesses.some(saidYes) && !command) return live.current.onFinish();
        lead = [command ? "Which one should I change? Say change the CPT, or change the payer." : "Say yes to check it, or say what to change."]; lead[1] = lead[0];
        await say(lead[0]); if (!on()) return;
        const reply = await listen(); if (!on()) return;
        if (reply.problem) return halt("paused", reply.problem);
        const said = reply.guesses[0] || "", picked = spokenCommand(said) || spokenCommand(`change ${said}`);
        if (picked?.type === "stop") return halt("paused", "Stopped. Your answers are in the boxes.");
        if (picked?.type === "change") { memory.current.skipped.delete(picked.field); forced = picked.field; }
        else if (!command && reply.guesses.some(saidYes)) return live.current.onFinish();
        else if (!said && ++silent > 1) return halt("paused", "I can't hear anything, so the microphone is off.");
        lead = [""]; continue;
      }
      if (command?.type === "back") { forced = memory.current.asked.pop() || step; memory.current.skipped.delete(forced); continue; }
      const values = guesses.map(read[step]).filter(Boolean);
      const value = (step === "code" && values.find(v => live.current.describe(v))) || values[0]; // a guess that is a known code wins
      if (!value) {
        if (++misses > 2) { memory.current.skipped.add(step); misses = 0; lead = [`Let's leave the ${QUESTIONS[step].label.toLowerCase()} for now. You can type it.`]; if (step === "code" || step === "cpt") return halt("paused", `I can't make out the ${QUESTIONS[step].label.toLowerCase()}. Type it in its box, then carry on.`); continue; }
        lead = [QUESTIONS[step].again]; forced = step; retry = true;
        continue;
      }
      misses = 0;
      const state = step === "state" ? `Medicare of ${value.replace(/^(in|of|the state of)\s+/i, "")}` : "";
      live.current.onAnswer(step === "state" ? "payer" : step, state || value);
      memory.current.asked.push(step === "state" ? "payer" : step);
      lead = echo(step, state || value);
      await wait(60); // let the boxes update before choosing the next question
    }
  }

  // Waits for the check to finish, then reads the verdict and the steps one at a time.
  async function tell(fresh = false) {
    run.current++; ear.current?.abort(); ear.current = null; endSpeech.current?.();
    const id = run.current, on = () => run.current === id;
    setStage("on"); setTelling(true); setListening(false); setHeard(""); onActive(true);
    if (fresh || live.current.busy) await say("Checking it now. This can take a minute.");
    for (let t = 0; on() && live.current.busy; t++) { await wait(250); if (t % 100 === 99 && on()) await say("Still checking."); }
    if (!on()) return;
    const { answer, error } = live.current;
    if (!answer) return say(`The check didn't work. ${error || "Please try again."}`).then(() => { if (on()) halt("paused", `The check didn't work. ${error || "Please try again."}`); });
    const { intro, steps, note, records } = answer;
    const read = async text => { await say(text, speakable(text)); return on(); };
    const first = at.current === 0;
    if (first && !(await read(intro))) return;
    let what = "step";
    for (;;) {
      const i = Math.min(at.current, steps.length), last = i >= steps.length - 1;
      const text = what === "records" ? records
        : i >= steps.length ? (steps.length ? "That was the last step." : "There are no steps for this one. The details are on screen.")
        : `${i === 0 && note ? `${note} ` : ""}${steps.length > 1 ? `Step ${i + 1} of ${steps.length}: ` : "What to do: "}${steps[i]}`;
      if (!(await read(text))) return;
      if (what === "step" && i < steps.length) at.current = i + 1;
      const more = what === "records" ? at.current < steps.length : !last;
      const offer = more ? "Say next, repeat, records or stop." : "Say repeat, records, new claim or stop.";
      if (!live.current.muted) await say(`${text} ${offer}`, offer); else setLine(`${text} ${offer}`);
      if (!on()) return;
      let said = "", tries = 0;
      while (!said) {
        setHeard("");
        const { guesses, problem } = await listen();
        if (!on()) return;
        if (problem) return halt("paused", problem);
        if (!guesses.length || ++tries > 2) return halt("paused", `${text} The microphone is off. Carry on when you're ready.`);
        said = guesses.map(spokenFollowUp).find(Boolean) || "";
        if (!said) { await say(offer); if (!on()) return; }
      }
      if (said === "stop") return halt("off", "");
      if (said === "new") { live.current.onNew(); await wait(80); return start(); }
      if (said === "repeat") { if (what === "step") at.current = i; continue; }
      if (said === "back") { at.current = Math.max(0, i - 1); what = "step"; continue; }
      what = said === "records" ? "records" : "step";
    }
  }

  function start() {
    memory.current = { skipped: new Set(), asked: [] };
    talk();
  }

  if (!supported) return null;
  if (stage === "off") return <button type="button" className="talk" onClick={() => setStage("intro")} disabled={busy}>Talk it through</button>;
  if (stage === "intro") return (
    <div className="voice">
      <p className="voice-line">I&apos;ll ask, you answer out loud.</p>
      <p>Your browser may send your voice to its own speech service, such as Google in Chrome. Don&apos;t say patient names, birth dates or ID numbers.</p>
      <div className="voice-actions">
        <button type="button" className="voice-go" onClick={start}>Turn on the microphone</button>
        <button type="button" onClick={() => setStage("off")}>Not now</button>
      </div>
    </div>
  );
  return (
    <div className={`voice${telling ? " docked" : ""}`}>
      <p className="voice-line" role={muted || stage === "paused" ? "status" : undefined}>{line}</p>
      {stage === "on" && <p className="voice-heard"><i className={listening ? "on" : ""} aria-hidden="true" />{heard ? `“${heard}”` : listening ? "Listening..." : "One moment..."}</p>}
      {stage === "on" && !telling && <p>You can say skip, go back, repeat or stop.</p>}
      <div className="voice-actions">
        {stage === "paused" && <button type="button" className="voice-go" onClick={() => (telling ? tell() : talk())}>Carry on</button>}
        {stage === "on" && telling && answer && at.current < answer.steps.length && <button type="button" className="voice-go" onClick={() => tell()}>Next step</button>}
        {stage === "on" && <button type="button" onClick={() => { if (!muted) endSpeech.current?.(); setMuted(!muted); }}>{muted ? "Turn voice on" : "Mute voice"}</button>}
        <button type="button" onClick={() => halt("off", "")}>{stage === "on" ? "Stop" : "Close"}</button>
      </div>
    </div>
  );
}
