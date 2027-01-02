import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bestReading, bestVoice, inPieces, readCommand, speakable, spell } from "../lib/voice";
import { Icon } from "./ui";

// A spoken conversation about one claim. The biller can say the whole claim in one sentence, and the tool asks only for what's missing.
// It uses the browser's own speech tools, so there is nothing to install and no key to set up.
const BARS = [8, 14, 20, 12, 20, 16, 20, 12, 8];
const EXAMPLE = "CO 59, 99214 modifier 25 denied, billed with 30520, Medicare of Texas, December 14";
const QUESTIONS = {
  code:   ["What's the denial code?", "Say it like “CO 59”."],
  cpt:    ["Which CPT was denied?", "Say it digit by digit, like “9 9 2 1 4”."],
  billed: ["What else was billed that day?", "Say the other CPTs, or “skip”."],
  date:   ["What's the date of service?", "Say it like “December 14”, or “skip”."],
  payer:  ["Who's the payer?", "Say the name, or “skip”."],
  state:  ["Which state is the Medicare claim in?", "Say the state, or “skip”."],
  dx:     ["What's the diagnosis code?", "Say it like “J 34.2”, or “skip”."],
  pos:    ["Where was the service done?", "Say “office” or “outpatient hospital”, or “skip”."],
  rarc:   ["Is there a remark code?", "Say it like “N 115”, or “skip”."],
};
const CHIPS = [["code", "Denial"], ["rarc", "Remark"], ["denied", "Denied CPT"], ["billed", "Billed"], ["payer", "Payer"], ["date", "Date"], ["dx", "Diagnosis"], ["pos", "Place"]];
const ALWAYS = ["code", "denied", "payer"];
const PROBLEMS = {
  "not-allowed": "The microphone is blocked. Allow it in your browser's site settings, then try again.",
  "service-not-allowed": "This browser doesn't allow speech recognition here. Try Chrome, Edge or Safari, or type in the form.",
  "audio-capture": "No microphone was found. Connect one, then try again.",
  network: "The browser's speech service couldn't be reached. Try again, or type in the form.",
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const longDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

export default function Voice({ claim, group, known, busy, answer, error, onFill, onAnalyze, onReset, onTab }) {
  const [stage, setStage] = useState("off"); // off, speaking, listening, working, paused
  const [line, setLine] = useState("");
  const [hint, setHint] = useState("");
  const [heard, setHeard] = useState("");
  const [fresh, setFresh] = useState([]);    // details filled in by the last sentence
  const [summary, setSummary] = useState(null); // { kind, parts }, kept on screen while it is read
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(false);
  const run = useRef(0);          // a new number ends the conversation that was running
  const ear = useRef(null), finishEar = useRef(null), finishSpeech = useRef(null);
  const skipped = useRef(new Set()), step = useRef(0), phase = useRef("claim"); // phase: claim, checking, answer
  const live = useRef({});
  live.current = { claim, group, known, busy, answer, error, muted, onFill, onAnalyze, onReset, onTab };
  const active = stage !== "off" && stage !== "paused";

  function silence() {
    run.current++;
    const r = ear.current; ear.current = null; finishEar.current = null; r?.abort();
    finishSpeech.current?.(); finishSpeech.current = null;
  }
  function pause(message, tip = "Tap the microphone to carry on.") { silence(); setHeard(""); setLine(message); setHint(tip); setStage("paused"); }
  function close() { silence(); setStage("off"); setHeard(""); setFresh([]); setSummary(null); }

  useEffect(() => {
    try { setMuted(localStorage.getItem("voice") === "muted"); } catch {}
    window.speechSynthesis?.getVoices(); // some browsers only load the list once asked
    return () => { run.current++; ear.current?.abort(); window.speechSynthesis?.cancel(); };
  }, []);
  // Typing in the form or leaving the tab closes the microphone.
  useEffect(() => {
    if (!active) return;
    const typing = e => { if (e.target.matches?.("input, select, textarea")) pause("Paused while you type."); };
    const hide = () => { if (document.hidden) pause("Paused."); };
    document.addEventListener("focusin", typing); document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("focusin", typing); document.removeEventListener("visibilitychange", hide); };
  }, [active]);
  // The Analyze button was used instead: stop asking about the claim.
  useEffect(() => { if (busy && stage !== "off" && phase.current !== "checking") close(); }, [busy]);

  function say(text, tip = "", spoken = speakable(text)) {
    setLine(text); setHint(tip);
    const synth = window.speechSynthesis;
    if (live.current.muted || !synth || !spoken) return wait(150);
    setStage("speaking");
    return new Promise(done => {
      const pieces = inPieces(spoken), voice = bestVoice(synth.getVoices());
      let timer, over = false;
      const finish = () => { if (over) return; over = true; clearTimeout(timer); finishSpeech.current = null; synth.cancel(); setTimeout(done, 120); };
      const next = () => {
        clearTimeout(timer);
        if (over) return;
        const piece = pieces.shift();
        if (!piece) return finish();
        const u = new SpeechSynthesisUtterance(piece);
        let passed = false;
        const pass = () => { if (!passed) { passed = true; next(); } };
        if (voice) u.voice = voice;
        u.lang = "en-US"; u.rate = 1.08; u.onend = pass; u.onerror = pass;
        timer = setTimeout(pass, 2500 + piece.length * 110); // some browsers never report the end
        synth.speak(u);
      };
      finishSpeech.current = finish;
      synth.cancel(); next();
    });
  }

  // Listens once. Resolves with up to five guesses, best first, or with the problem.
  function listen() {
    return new Promise(done => {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition, rec = new Recognition();
      let guesses = [], problem = "", timer, over = false;
      const finish = () => { if (over) return; over = true; clearTimeout(timer); if (ear.current === rec) { ear.current = null; finishEar.current = null; } done({ guesses, problem }); };
      const stop = () => { clearTimeout(timer); try { rec.stop(); } catch {} timer = setTimeout(finish, 1200); };
      const arm = ms => { clearTimeout(timer); timer = setTimeout(stop, ms); };
      rec.lang = "en-US"; rec.interimResults = true; rec.maxAlternatives = 5;
      rec.continuous = !/android/i.test(navigator.userAgent); // Android repeats its results in continuous mode
      rec.onstart = () => { setStage("listening"); arm(9000); };
      rec.onresult = e => {
        const parts = Array.from(e.results);
        guesses = [...new Set([0, 1, 2, 3, 4].map(k => parts.map(p => (p[k] || p[0]).transcript).join(" ").replace(/\s+/g, " ").trim()))].filter(Boolean);
        setHeard(guesses[0] || "");
        arm(readCommand(guesses[0]) ? 700 : 1900); // people pause between digits, but not after a command
      };
      rec.onerror = e => { if (PROBLEMS[e.error]) problem = PROBLEMS[e.error]; };
      rec.onend = finish;
      ear.current = rec; finishEar.current = stop;
      setHeard(""); arm(15000);
      try { rec.start(); } catch { problem = PROBLEMS.network; finish(); }
    });
  }

  // The next detail worth asking for. What matters depends on the kind of denial.
  function nextQuestion() {
    const { claim: c, group: g } = live.current;
    const wanted = ["code", "cpt", ...(g === "ncci" ? ["billed", "date"] : []), "payer", ...(g === "medNec" ? ["state", "dx"] : g === "auth" ? ["pos"] : [])];
    const has = { ...c, cpt: c.denied, state: !/^\s*(original )?medicare\s*$/i.test(c.payer) };
    return wanted.find(k => !has[k] && !skipped.current.has(k)) || "confirm";
  }
  function readBack(spoken) {
    const { claim: c } = live.current, code = spoken ? x => spell(x) : x => x;
    return [spoken ? spell(c.code.replace("-", "")) : c.code, `${code(c.denied)} denied`, c.billed && c.billed !== c.denied && `billed with ${code(c.billed)}`, c.payer, c.dx && `diagnosis ${code(c.dx)}`, c.date && longDate(c.date)].filter(Boolean).join(", ");
  }
  function fill(fields, adding) {
    const c = { ...fields }; delete c.unsure;
    if (adding && c.billed) c.billed = [...new Set([...live.current.claim.billed.split(", ").filter(Boolean), ...c.billed])];
    // A code that turns out to be the denied one leaves the billed list.
    else if (c.denied && !c.billed && live.current.claim.billed) c.billed = live.current.claim.billed.split(", ").filter(b => !c.denied.some(d => d.slice(0, 5) === b.slice(0, 5)));
    live.current.onFill(c);
    setFresh(Object.keys(c));
  }

  async function talkClaim() {
    silence();
    const id = run.current, on = () => run.current === id;
    phase.current = "claim"; setSummary(null);
    let lead = "", forced = "", which = false, misses = 0, quiet = 0;
    for (;;) {
      const q = forced || nextQuestion(), c = live.current.claim, empty = !c.code && !c.denied && !forced;
      forced = "";
      if (q === "confirm") await say(`${lead} ${readBack()}. Shall I check it?`.trim(), "Say “yes”, or correct any detail, like “the payer is Aetna”.", `${lead} ${readBack(true)}. Shall I check it?`.trim());
      else if (empty && !misses) await say(`${lead} Tell me about the denial.`.trim(), `For example: “${EXAMPLE}”`);
      else if (which) await say("Which of those was denied?", QUESTIONS.cpt[1]);
      else await say(`${lead} ${QUESTIONS[q][0]}`.trim(), QUESTIONS[q][1]);
      if (!on()) return;
      const { guesses, problem } = await listen();
      if (!on()) return;
      if (problem) return pause(problem, "");
      lead = "";
      if (!guesses.length) {
        if (++quiet > 1) return pause("I didn't hear anything, so the microphone is off.");
        lead = "I didn't hear you."; forced = q === "confirm" ? "" : q; continue;
      }
      quiet = 0;
      const { said, claim: got, fields } = bestReading(guesses, { step: q, known: live.current.known });
      const command = readCommand(guesses[0]);
      if (fields.length) {
        fill(got, /\b(add|also|plus)\b/i.test(said)); which = !!got.unsure; misses = 0;
        await wait(80); // lets the form update before choosing the next question
        if (!on()) return;
        if (command?.type === "analyze" && live.current.claim.code && live.current.claim.denied) return check();
        lead = nextQuestion() === "confirm" ? "" : "Got it.";
        continue;
      }
      if (command?.type === "stop") return close();
      if (command?.type === "new") { live.current.onReset(); skipped.current.clear(); setFresh([]); misses = 0; which = false; await wait(80); if (!on()) return; lead = "Cleared."; continue; }
      if (command?.type === "analyze" || (q === "confirm" && command?.type === "yes")) {
        if (live.current.claim.code && live.current.claim.denied) return check();
        lead = `I need the ${live.current.claim.code ? "denied CPT" : "denial code"} first.`; continue;
      }
      if (["short", "detailed", "records", "checklist", "verdict"].includes(command?.type)) { lead = "I can do that once the claim is checked."; forced = q === "confirm" ? "" : q; continue; }
      if (command?.type === "repeat") { forced = q === "confirm" ? "" : q; continue; }
      if (command?.type === "skip" || (command?.type === "no" && ["billed", "rarc"].includes(q))) {
        if (q === "code" || q === "cpt") lead = `I can't check it without the ${q === "code" ? "denial code" : "denied CPT"}.`;
        else skipped.current.add(q);
        continue;
      }
      if (command?.type === "change" && command.field) { skipped.current.delete(command.field); forced = command.field; continue; }
      if (q === "confirm" && ["no", "change"].includes(command?.type)) { lead = "Say what's different, like “the CPT is 99213”."; await say(lead, "");
        if (!on()) return;
        const fix = await listen(); if (!on()) return;
        if (fix.problem) return pause(fix.problem, "");
        const r = bestReading(fix.guesses, { known: live.current.known }), cmd = readCommand(fix.guesses[0]);
        if (r.fields.length) { fill(r.claim); await wait(80); if (!on()) return; lead = "Changed."; }
        else if (cmd?.type === "stop") return close();
        else if (cmd?.type === "change" && cmd.field) { forced = cmd.field; lead = ""; }
        else return pause("I didn't catch that. Fix it in the form.");
        continue;
      }
      if (++misses > 2) {
        misses = 0;
        if (["code", "cpt", "confirm"].includes(q)) return pause(`I can't make that out. Type ${q === "code" ? "the denial code" : q === "cpt" ? "the denied CPT" : "it"} in the form.`, "Then tap the microphone to carry on.");
        skipped.current.add(q); lead = "Let's leave that one."; continue;
      }
      lead = "Sorry, I missed that."; forced = q === "confirm" ? "" : q;
    }
  }

  async function check() {
    phase.current = "checking"; step.current = 0;
    const id = run.current, on = () => run.current === id;
    live.current.onAnalyze();
    setHeard(""); setFresh([]);
    await say("Checking it now.");
    if (on()) setStage("working");
    for (let t = 1; on() && live.current.busy; t++) { await wait(250); if (t % 80 === 0 && on()) { await say("Still checking."); if (on()) setStage("working"); } }
    if (!on()) return;
    if (!live.current.answer) { phase.current = "claim"; const why = live.current.error || "Please try again."; await say(`The check didn't work. ${why}`); if (on()) pause(`The check didn't work. ${why}`); return; }
    return talkAnswer(live.current.answer.intro);
  }

  async function talkAnswer(opening = "", wanted = "") {
    const id = run.current, on = () => run.current === id;
    phase.current = "answer";
    let text = opening, told = false; // told: a summary was just given, so the steps aren't offered again
    // Shows the summary, then reads it. The muted voice only shows it.
    const summarize = async kind => {
      const parts = live.current.answer[kind];
      setCopied(false); setSummary({ kind, parts });
      text = ""; told = true;
      if (!live.current.muted) await say(kind === "short" ? "Here's the short version." : "Here are the details.", "Tap the microphone to stop reading.", parts.map(([name, body]) => `${name ? `${name}: ` : ""}${speakable(body)}`).join("\n"));
    };
    if (wanted) { await summarize(wanted); if (!on()) return; }
    for (let quiet = 0, lost = 0; ;) {
      const a = live.current.answer;
      if (!a) return talkClaim();
      const left = a.steps.length - step.current;
      const offer = told ? "Anything else?" : left > 0 ? (step.current ? "Next step?" : "Want to hear what to do?") : "Anything else?";
      const tip = `Say ${left > 0 ? "“yes”, " : ""}“short summary”, “detailed summary”, “records”, “new claim” or “stop”.`;
      if (!live.current.muted && text) { await say(text, ""); if (!on()) return; }
      await say(live.current.muted && text ? `${text} ${offer}` : offer, tip);
      if (!on()) return;
      const { guesses, problem } = await listen();
      if (!on()) return;
      if (problem) return pause(problem, "");
      if (!guesses.length) { if (++quiet > 1) return pause("The microphone is off."); text = ""; continue; }
      quiet = 0; told = false;
      const got = bestReading(guesses, { known: live.current.known }), command = readCommand(guesses[0]), type = command?.type;
      if (got.claim.code && got.claim.denied) { live.current.onReset(); skipped.current.clear(); await wait(80); if (!on()) return; fill(got.claim); await wait(80); return on() && talkClaim(); }
      if (type === "stop" || type === "no") return close();
      if (type === "new") { live.current.onReset(); skipped.current.clear(); setFresh([]); await wait(80); return on() && talkClaim(); }
      if (type === "short" || type === "detailed") { lost = 0; await summarize(type); if (!on()) return; continue; }
      if (type === "records") { live.current.onTab("guide"); text = a.records; lost = 0; continue; }
      if (type === "checklist") { live.current.onTab("checklist"); text = "The policy checklist is on screen."; lost = 0; continue; }
      if (type === "verdict") { live.current.onTab("verdict"); text = a.intro; lost = 0; continue; }
      if (type === "repeat") { text = text || a.intro; continue; }
      if (type === "yes" || type === "analyze") {
        lost = 0;
        if (left <= 0) { text = a.steps.length ? "That was the last step." : "The details are on screen."; continue; }
        text = `${step.current === 0 && a.fromAi ? "These steps come from the AI, so check them before you act. " : ""}${a.steps.length > 1 ? `Step ${step.current + 1} of ${a.steps.length}. ` : ""}${a.steps[step.current]}`;
        step.current++; continue;
      }
      if (++lost > 2) return pause("The microphone is off.");
      text = "Sorry, I missed that.";
    }
  }

  // One button: start, answer early while it's talking, finish while it's listening, or carry on.
  function press() {
    if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) { setLine("This browser can't listen. Try Chrome, Edge or Safari, or type in the form."); setHint(""); setStage("paused"); return; }
    if (stage === "speaking") { finishSpeech.current?.(); return; }
    if (stage === "listening") { finishEar.current?.(); return; }
    if (stage === "working") return;
    if (stage === "off") skipped.current.clear();
    if (answer && !busy) { silence(); if (stage === "off") step.current = 0; talkAnswer(stage === "off" ? answer.intro : ""); } else talkClaim();
  }
  function askSummary(kind) { silence(); setHeard(""); talkAnswer("", kind); }
  async function copySummary() {
    try { await navigator.clipboard.writeText(summary.parts.map(([name, body]) => (name ? `${name}: ${body}` : body)).join("\n")); setCopied(true); } catch {}
  }
  function toggleMuted() {
    const next = !muted;
    setMuted(next); live.current.muted = next;
    try { localStorage.setItem("voice", next ? "muted" : "on"); } catch {}
    if (next) finishSpeech.current?.();
  }

  const label = { off: "Voice", speaking: "Tap to answer", listening: "Listening…", working: "Checking…", paused: "Carry on" }[stage];
  const button = big => (
    <button type="button" onClick={press} disabled={stage === "working"} aria-label={`${label}. Voice assistant`}
      className={`inline-flex shrink-0 items-center gap-gutter-sm rounded-full border bg-primary/10 px-gutter-md text-cream shadow-[0_0_24px_rgba(137,206,255,0.28)] transition-colors hover:border-primary hover:bg-primary/15 disabled:cursor-wait ${big ? "py-gutter-sm" : "py-gutter-xs"} ${stage === "listening" ? "voice-listening border-primary" : "border-primary/55"}`}>
      <Icon name={stage === "listening" ? "graphic_eq" : "mic"} size={big ? 22 : 18} className="text-primary" />
      <span className="inline-flex h-5 items-center gap-1" aria-hidden="true">
        {BARS.map((h, i) => <span key={i} className={`voice-wave-bar w-1 rounded-full ${h === 20 ? "bg-cream" : "bg-primary"}`} style={{ height: h, animationDelay: `${(i * 120) % 500}ms` }} />)}
      </span>
      <span className="font-mono text-mono-sm">{label}</span>
    </button>
  );
  const shown = key => (key === "date" && claim.date ? longDate(claim.date) : claim[key]);

  return <>
    {button(false)}
    {stage !== "off" && createPortal(
      <section aria-label="Voice assistant" className="glass-panel fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl flex-col gap-gutter-md !bg-surface/95 p-gutter-lg shadow-2xl">
        <div className="flex items-start justify-between gap-gutter-md">
          <div className="flex min-w-0 flex-col gap-gutter-xs">
            <p className="max-h-40 overflow-y-auto font-headline text-headline-md text-cream" role="status">{line}</p>
            {hint && <p className="text-body-sm text-on-surface-variant">{hint}</p>}
          </div>
          <div className="flex shrink-0 gap-gutter-xs">
            <button type="button" onClick={toggleMuted} aria-pressed={muted} aria-label="Mute the spoken voice" title={muted ? "Turn the voice on" : "Mute the voice"} className="inline-flex rounded p-gutter-xs text-on-surface-variant hover:text-cream"><Icon name={muted ? "volume_off" : "volume_up"} size={20} /></button>
            <button type="button" onClick={close} aria-label="Close the voice assistant" title="Close" className="inline-flex rounded p-gutter-xs text-on-surface-variant hover:text-cream"><Icon name="close" size={20} /></button>
          </div>
        </div>
        {(stage === "listening" || heard) && <p className="min-h-5 text-body-md text-primary">{heard ? `“${heard}”` : "Go ahead, I'm listening."}</p>}
        {summary && (
          <div className="flex flex-col gap-gutter-sm rounded border border-primary/40 bg-primary/10 p-gutter-md">
            <div className="flex items-center justify-between gap-gutter-md">
              <h3 className="text-label-lg text-primary">{summary.kind === "short" ? "Short summary" : "Detailed summary"}</h3>
              <button type="button" onClick={copySummary} className="inline-flex items-center gap-gutter-xs rounded text-label-sm text-primary hover:underline"><Icon name="content_copy" size={15} />{copied ? "Copied" : "Copy"}</button>
            </div>
            <div tabIndex={0} aria-label="Summary text" className="flex max-h-[35vh] flex-col gap-gutter-sm overflow-y-auto text-body-md text-cream">
              {summary.parts.map(([name, body]) => <p key={name}>{name && <strong className="font-semibold">{name}: </strong>}{body}</p>)}
            </div>
          </div>
        )}
        {answer && !busy && (
          <div className="flex flex-wrap gap-gutter-sm">
            {[["short", "Short summary"], ["detailed", "Detailed summary"]].map(([kind, name]) => (
              <button key={kind} type="button" onClick={() => askSummary(kind)} aria-pressed={summary?.kind === kind} className={`rounded-full border px-gutter-md py-gutter-xs text-label-sm transition-colors hover:border-primary ${summary?.kind === kind ? "border-primary bg-secondary-container/90 text-on-secondary-container" : "border-white/25 text-cream"}`}>{name}</button>
            ))}
          </div>
        )}
        {!summary && <ul className="flex flex-wrap gap-gutter-xs">
          {CHIPS.filter(([k]) => claim[k] || ALWAYS.includes(k)).map(([k, name]) => (
            <li key={k} className={`rounded-sm border px-gutter-sm py-gutter-xs text-label-sm transition-colors ${!claim[k] ? "border-dashed border-white/25 text-on-surface-variant" : fresh.includes(k) ? "border-success/60 bg-success/15 text-cream" : "border-white/20 bg-white/[0.04] text-cream"}`}>
              <span className="text-on-surface-variant">{name}</span>{claim[k] && <span className="ml-1.5 font-mono">{shown(k)}</span>}
            </li>
          ))}
        </ul>}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          {button(true)}
          <p className="min-w-0 flex-1 basis-56 text-label-sm text-on-surface-variant">Your browser may send audio to its own speech service. Don't say patient names, birth dates or member IDs.</p>
        </div>
      </section>, document.body)}
  </>;
}
