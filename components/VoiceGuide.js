import { useEffect, useRef, useState } from "react";
import { saidYes, spell, spokenCommand, spokenCpts, spokenDate, spokenDenialCode, spokenDiagnosis, spokenPayer, spokenPlace, spokenRemark } from "../lib/voice";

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

export default function VoiceGuide({ claim, extra, describe, toCode, places, busy, pauseRef, onAnswer, onStage, onActive, onFinish }) {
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
  const live = useRef({});
  live.current = { claim, extra, describe, toCode, places, muted, onAnswer, onStage, onFinish };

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
    pauseRef.current = (off = false) => { if (stage === "on" || off) halt(off ? "off" : "paused", off ? "" : "Paused. Carry on when you're ready."); };
    const hide = () => { if (document.hidden && stage === "on") pauseRef.current(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [stage]);
  useEffect(() => () => { run.current++; ear.current?.abort(); window.speechSynthesis?.cancel(); }, []);

  function say(shown, spoken = shown) {
    setLine(shown);
    const synth = window.speechSynthesis;
    if (live.current.muted || !synth) return wait(250);
    return new Promise(done => {
      const voice = new SpeechSynthesisUtterance(spoken);
      const timer = setTimeout(() => finish(), 2500 + spoken.length * 110); // some browsers never report the end
      const finish = () => { clearTimeout(timer); endSpeech.current = null; synth.cancel(); setTimeout(done, 150); };
      voice.lang = "en-US"; voice.onend = finish; voice.onerror = finish;
      endSpeech.current = finish;
      synth.cancel(); synth.speak(voice);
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
    setStage("on"); setHeard(""); onActive(true);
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
        if (guesses.some(saidYes) && !command) { halt("off", ""); live.current.onFinish(); return; }
        lead = [command ? "Which one should I change? Say change the CPT, or change the payer." : "Say yes to check it, or say what to change."]; lead[1] = lead[0];
        await say(lead[0]); if (!on()) return;
        const reply = await listen(); if (!on()) return;
        if (reply.problem) return halt("paused", reply.problem);
        const said = reply.guesses[0] || "", picked = spokenCommand(said) || spokenCommand(`change ${said}`);
        if (picked?.type === "stop") return halt("paused", "Stopped. Your answers are in the boxes.");
        if (picked?.type === "change") { memory.current.skipped.delete(picked.field); forced = picked.field; }
        else if (!command && reply.guesses.some(saidYes)) { halt("off", ""); live.current.onFinish(); return; }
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
    <div className="voice">
      <p className="voice-line" role={muted || stage === "paused" ? "status" : undefined}>{line}</p>
      {stage === "on" && <p className="voice-heard"><i className={listening ? "on" : ""} aria-hidden="true" />{heard ? `“${heard}”` : listening ? "Listening..." : "One moment..."}</p>}
      {stage === "on" && <p>You can say skip, go back, repeat or stop.</p>}
      <div className="voice-actions">
        {stage === "paused" && <button type="button" className="voice-go" onClick={talk}>Carry on</button>}
        {stage === "on" && <button type="button" onClick={() => { if (!muted) endSpeech.current?.(); setMuted(!muted); }}>{muted ? "Read questions aloud" : "Mute questions"}</button>}
        <button type="button" onClick={() => halt("off", "")}>{stage === "on" ? "Stop" : "Close"}</button>
      </div>
    </div>
  );
}
