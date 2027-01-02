import { useEffect, useRef, useState } from "react";
import s from "../../styles/jarvis.module.css";
import { bestReading, inPieces, readCommand, readRecordReply, speakable, spell } from "../../lib/voice";
import { Icon } from "../ui";

// The classic voice assistant (components/Voice.js) with a British voice, J.A.R.V.I.S. wording and its own panel.
// The reactor on the page is the microphone button: it calls controls.current.press().
// A spoken conversation about one claim. The biller can say the whole claim in one sentence, and the tool asks only for what's missing.
// It uses the browser's own speech tools, so there is nothing to install and no key to set up.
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
// Browsers don't say whether a voice is male, so this goes by name. The en-xx-x names are Android's.
const MALE = /\bmale\b|\b(daniel|arthur|oliver|george|ryan|thomas|elliot|ethan|noah|alfie|david|mark|guy|christopher|eric|roger|steffan|andrew|brian|alex|aaron|evan|nathan|tom|fred|reed|rishi|ravi|prabhat|william|liam|connor|luke|lee|gordon|mitchell)\b|en-gb-x-(rjs|gbb|gbd)|en-us-x-(iol|iom|tpd)/i;
const isMale = v => MALE.test(v.name) && !/female/i.test(v.name);
// English voices, best first: male before the rest, then British, then the more natural ones.
function rankVoices(voices) {
  const score = v => (isMale(v) ? 4 : 0) + (/^en[-_]GB/i.test(v.lang) ? 2 : 0) + (/natural|premium|enhanced|google/i.test(v.name) ? 1 : 0);
  return voices.filter(v => /^en/i.test(v.lang)).sort((x, y) => score(y) - score(x));
}
function greeting() {
  const h = new Date().getHours();
  return `Good ${h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"}, sir.`;
}
// A voice that isn't known to be male is lowered to sound deeper.
const depth = v => (v && isMale(v) ? 0.9 : 0.6);
const longDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

export default function Voice({ claim, group, known, busy, answer, error, onFill, onAnalyze, onReset, onTab, guides, controls, onStage }) {
  const [stage, setStage] = useState("off"); // off, speaking, listening, working, paused
  const [line, setLine] = useState("");
  const [hint, setHint] = useState("");
  const [heard, setHeard] = useState("");
  const [fresh, setFresh] = useState([]);    // details filled in by the last sentence
  const [summary, setSummary] = useState(null); // { kind, parts }, kept on screen while it is read
  const [copied, setCopied] = useState(false);
  const [choices, setChoices] = useState([]); // buttons that answer the question being asked
  const [muted, setMuted] = useState(false);
  const run = useRef(0);          // a new number ends the conversation that was running
  const ear = useRef(null), finishEar = useRef(null), finishSpeech = useRef(null);
  const skipped = useRef(new Set()), step = useRef(0), phase = useRef("claim"); // phase: claim, checking, answer
  const [voices, setVoices] = useState([]);   // English voices in this browser
  const [chosen, setChosen] = useState("");   // the voice picked by the user
  const greeted = useRef(false);  // it greets once, not again for each claim
  const queued = useRef("");      // an answer given by a button
  const live = useRef({});
  live.current = { claim, group, known, busy, answer, error, muted, chosen, onFill, onAnalyze, onReset, onTab, guides };
  const active = stage !== "off" && stage !== "paused";

  function silence() {
    run.current++; queued.current = ""; setChoices([]); showRecord(null);
    const r = ear.current; ear.current = null; finishEar.current = null; r?.abort();
    finishSpeech.current?.(); finishSpeech.current = null;
  }
  function pause(message, tip = "Tap the core to carry on.") { silence(); setHeard(""); setLine(message); setHint(tip); setStage("paused"); }
  function close() { silence(); setStage("off"); setHeard(""); setFresh([]); setSummary(null); }

  useEffect(() => {
    try { setMuted(localStorage.getItem("voice") === "muted"); setChosen(localStorage.getItem("jarvis-voice") || ""); } catch {}
    const synth = window.speechSynthesis, load = () => setVoices(rankVoices(synth.getVoices()));
    if (synth) { load(); synth.addEventListener?.("voiceschanged", load); } // some browsers only load the list once asked
    return () => {
      synth?.removeEventListener?.("voiceschanged", load);
      run.current++; ear.current?.abort(); window.speechSynthesis?.cancel(); };
  }, []);
  // Typing in the form or leaving the tab closes the microphone.
  useEffect(() => {
    if (!active) return;
    const typing = e => { if (e.target.dataset?.voicePicker) pause("Choose a voice."); else if (e.target.matches?.("input:not([type=checkbox]), select, textarea")) pause("Paused while you type."); };
    const hide = () => { if (document.hidden) pause("Paused."); };
    document.addEventListener("focusin", typing); document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("focusin", typing); document.removeEventListener("visibilitychange", hide); };
  }, [active]);
  // Room to scroll, so the panel never covers the last record.
  useEffect(() => {
    if (stage === "off") return;
    document.body.style.paddingBottom = "50vh";
    return () => { document.body.style.paddingBottom = ""; };
  }, [stage === "off"]);
  // The Analyze button was used instead: stop asking about the claim.
  useEffect(() => { if (busy && stage !== "off" && phase.current !== "checking") close(); }, [busy]);

  function say(text, tip = "", spoken = speakable(text)) {
    setLine(text); setHint(tip);
    const synth = window.speechSynthesis;
    setStage("speaking");
    if (live.current.muted || !synth || !spoken) return wait(150);
    return new Promise(done => {
      const pieces = inPieces(spoken), list = rankVoices(synth.getVoices()), voice = list.find(v => v.voiceURI === live.current.chosen) || list[0];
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
        u.lang = voice?.lang || "en-GB"; u.rate = 1.04; u.pitch = depth(voice); u.onend = pass; u.onerror = pass;
        timer = setTimeout(pass, 2500 + piece.length * 110); // some browsers never report the end
        synth.speak(u);
      };
      finishSpeech.current = finish;
      synth.cancel(); next();
    });
  }

  // Listens once. Resolves with up to five guesses, best first, or with the problem.
  function listen() {
    const button = () => { const said = queued.current; queued.current = ""; return said && { guesses: [said], problem: "" }; };
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition, early = button();
    if (early || !Recognition) return Promise.resolve(early || { guesses: [], problem: "This browser can't listen. Try Chrome, Edge or Safari, or use the page." });
    return new Promise(done => {
      const rec = new Recognition();
      let guesses = [], problem = "", timer, over = false;
      const finish = () => { if (over) return; over = true; clearTimeout(timer); if (ear.current === rec) { ear.current = null; finishEar.current = null; } done(button() || { guesses, problem }); };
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
    const wanted = ["code", "cpt", ...(g === "ncci" ? ["billed", "date"] : []), "payer", ...(g === "medNec" ? ["state"] : []), "dx", ...(g === "auth" ? ["pos"] : [])];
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
      else if (empty && !misses) {
        const opening = lead || (greeted.current ? "Go ahead, sir." : greeting());
        greeted.current = true;
        await say(`${opening} Tell me about the denial.`, `For example: “${EXAMPLE}”`);
      }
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
        lead = nextQuestion() === "confirm" ? "" : "Noted, sir.";
        continue;
      }
      if (command?.type === "stop") return close();
      if (command?.type === "new") { live.current.onReset(); skipped.current.clear(); setFresh([]); misses = 0; which = false; await wait(80); if (!on()) return; lead = "Cleared."; continue; }
      if (command?.type === "analyze" || (q === "confirm" && command?.type === "yes")) {
        if (live.current.claim.code && live.current.claim.denied) return check();
        lead = `I need the ${live.current.claim.code ? "denied CPT" : "denial code"} first.`; continue;
      }
      if (["short", "detailed", "records", "appeal", "checklist", "verdict"].includes(command?.type)) { lead = "I can do that once the claim is checked."; forced = q === "confirm" ? "" : q; continue; }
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
        if (["code", "cpt", "confirm"].includes(q)) return pause(`I can't make that out. Type ${q === "code" ? "the denial code" : q === "cpt" ? "the denied CPT" : "it"} in the form.`, "Then tap the core to carry on.");
        skipped.current.add(q); lead = "Let's leave that one."; continue;
      }
      lead = "I'm afraid I missed that, sir."; forced = q === "confirm" ? "" : q;
    }
  }

  async function check() {
    phase.current = "checking"; step.current = 0;
    const id = run.current, on = () => run.current === id;
    live.current.onAnalyze();
    setHeard(""); setFresh([]);
    await say("Right away, sir. Running the analysis now.");
    if (on()) setStage("working");
    for (let t = 1; on() && live.current.busy; t++) { await wait(250); if (t % 80 === 0 && on()) { await say("Still working on it, sir."); if (on()) setStage("working"); } }
    if (!on()) return;
    if (!live.current.answer) { phase.current = "claim"; const why = live.current.error || "Please try again."; await say(`The check didn't work. ${why}`); if (on()) pause(`The check didn't work. ${why}`); return; }
    return talkAnswer(live.current.answer.intro);
  }

  async function talkAnswer(opening = "", wanted = "", told = false) { // told: the steps were just covered, so they aren't offered again
    const id = run.current, on = () => run.current === id;
    phase.current = "answer";
    let text = opening;
    setChoices([]); showRecord(null);
    // Shows the summary, then reads it. The muted voice only shows it.
    const summarize = async kind => {
      const parts = live.current.answer[kind];
      setCopied(false); setSummary({ kind, parts });
      text = ""; told = true;
      if (!live.current.muted) await say(kind === "short" ? "Here's the short version." : "Here are the details.", "Tap the core to stop reading.", parts.map(([name, body]) => `${name ? `${name}: ` : ""}${speakable(body)}`).join("\n"));
    };
    if (wanted) { await summarize(wanted); if (!on()) return; }
    for (let quiet = 0, lost = 0; ;) {
      const a = live.current.answer;
      if (!a) return talkClaim();
      const left = a.steps.length - step.current;
      const offer = told ? "Will there be anything else, sir?" : left > 0 ? (step.current ? "Next step?" : "Want to hear what to do?") : "Will there be anything else, sir?";
      const tip = `Say ${left > 0 ? "“yes”, " : ""}“appeal”, “records”, “short summary”, “detailed summary”, “new claim” or “stop”.`;
      if (!live.current.muted && text) { await say(text, ""); if (!on()) return; }
      await say(live.current.muted && text ? `${text} ${offer}` : offer, tip);
      if (!on()) return;
      const { guesses, problem } = await listen();
      if (!on()) return;
      if (problem) return pause(problem, "");
      if (!guesses.length) { if (++quiet > 1) return pause("The microphone is off."); text = ""; continue; }
      quiet = 0; told = false;
      const got = bestReading(guesses, { known: live.current.known }), command = readCommand(guesses[0]), type = command?.type;
      if (got.claim.code && got.claim.denied) return startOver(got.claim);
      if (type === "stop" || type === "no") return close();
      if (type === "new") return startOver();
      if (type === "short" || type === "detailed") { lost = 0; await summarize(type); if (!on()) return; continue; }
      if (type === "records") return talkRecords();
      if (type === "appeal") return talkRecords(true);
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
      text = "I'm afraid I didn't understand. You can say “appeal”, “records” or “short summary”.";
    }
  }

  // Marks a record on the page and brings it into view.
  function showRecord(id) {
    document.querySelectorAll("[data-record]").forEach(el => {
      const here = el.dataset.record === id;
      el.toggleAttribute("data-current", here);
      if (here) el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  }

  // Goes through the record list one record at a time and ticks what the biller has.
  // For an appeal, the policy's reasons not to appeal come first.
  async function talkRecords(appeal = false) {
    const id = run.current, on = () => run.current === id;
    phase.current = "records"; setSummary(null);
    live.current.onTab("guide");
    const lists = () => [...live.current.guides.values()], a = live.current.answer, steps = a.appeal.steps;
    let lead = appeal ? a.appeal.caution : "";
    await wait(80);
    if (!on()) return;

    if (lists().some(g => g.status === "policy")) return pause("This payer uses its own policy. Paste its link or text in the box on screen.", "Then tap the core, and I'll make the record list.");
    const waiting = lists().filter(g => g.status === "idle" || g.status === "failed");
    if (waiting.length || lists().some(g => g.status === "loading")) {
      waiting.forEach(g => g.load());
      await say(`${lead} Making the record list from the policy. This can take a minute.`.trim()); lead = "";
      if (on()) setStage("working");
      for (let t = 1; on() && lists().some(g => ["idle", "loading"].includes(g.status)) && t < 600; t++) {
        await wait(250);
        if (t % 100 === 0 && on()) { await say("Still reading the policy."); if (on()) setStage("working"); }
      }
      if (!on()) return;
    }
    const ready = () => lists().filter(g => g.status === "ready"), all = () => ready().flatMap(g => g.records);
    if (!all().length) {
      if (lists().some(g => g.status !== "empty")) return pause("The record list didn't load.", "Tap the core to try again.");
      return talkAnswer([lead, a.records, appeal && steps.length ? `${a.fromAi ? "Appeal steps, from the AI" : "Next"}: ${steps.join(" ")}` : ""].filter(Boolean).join(" "), "", true);
    }

    // Asks one question and returns the answer, or null when the conversation went somewhere else.
    async function ask(question, tip, buttons, spoken) {
      for (let quiet = 0, lost = 0, retry = ""; ;) {
        setChoices(buttons);
        await say(retry || question, tip, retry ? speakable(retry) : spoken || speakable(question));
        if (!on()) return null;
        const { guesses, problem } = await listen();
        if (!on()) return null;
        if (problem) { pause(problem, ""); return null; }
        if (!guesses.length) { if (++quiet > 1) { pause("The microphone is off. Your ticks are still there."); return null; } retry = ""; continue; }
        quiet = 0;
        const got = bestReading(guesses, { known: live.current.known }), type = readCommand(guesses[0])?.type, reply = readRecordReply(guesses[0]);
        setChoices([]);
        if (got.claim.code && got.claim.denied) { await startOver(got.claim); return null; }
        if (type === "new") { await startOver(); return null; }
        if (type === "stop" && reply !== "yes") { close(); return null; }
        if (type === "short" || type === "detailed") { talkAnswer("", type); return null; }
        if (type === "verdict") { live.current.onTab("verdict"); talkAnswer(live.current.answer.intro); return null; }
        if (type === "checklist") { live.current.onTab("checklist"); talkAnswer("The policy checklist is on screen.", "", true); return null; }
        if (type === "repeat") { retry = ""; continue; }
        if (reply) return reply;
        if (++lost > 2) { pause("I can't make that out. You can tick the records on screen."); return null; }
        retry = "I'm afraid I didn't understand. Say “yes” or “no”.";
      }
    }

    const stops = live.current.answer.stops;
    if (appeal) for (const stop of stops) {
      const reply = await ask(`${lead} One check first. ${stop} Does that apply?`.trim(), "Say “yes”, “no” or “not sure”.", [["Yes, it applies", "yes"], ["No", "no"], ["Not sure", "not sure"]]);
      if (!reply) return;
      if (reply === "yes") return talkAnswer("Then don't appeal yet. Ask a coder to review it first.", "", true);
      lead = ["no", "skip"].includes(reply) ? "Good. Now the records." : "Check the chart for that before you appeal. Now the records.";
    }
    lead = [lead, ...ready().flatMap(g => g.warnings)].filter(Boolean).join(" ");

    const seen = [];
    for (let first = true; ;) {
      const records = all(), at = records.findIndex(r => !r.have && !seen.includes(r.id)), r = records[at];
      if (!r) break;
      showRecord(r.id);
      let more = "";
      for (;;) {
        const title = `${records.length > 1 ? `Record ${at + 1} of ${records.length}: ` : ""}${r.name}.`;
        const question = more ? `${more} Do you have it?` : [lead, title, r.onlyIf && `Only if ${r.onlyIf}.`, "Do you have it?", first && "Say yes only if it shows what's listed on screen."].filter(Boolean).join(" ");
        first = false;
        const reply = await ask(question, "Say “yes”, “no”, “where is it”, “what must it show” or “go back”.", [["Have it", "yes"], [r.onlyIf ? "No, or doesn't apply" : "Not yet", "no"], ["Where to look", "where"]]);
        if (!reply) return;
        if (reply === "where") { more = `Search for ${r.search}. ${r.open}`; continue; }
        if (reply === "shows") { more = `It must show ${r.either ? "one of these" : "this"}: ${r.shows.map(s => s.replace(/\.$/, "")).join("; ")}.`; continue; }
        if (reply === "back") {
          const last = all().find(x => x.id === seen.pop());
          if (last) { last.tick(false); lead = "Going back."; } else lead = "This is the first one.";
          break;
        }
        seen.push(r.id);
        if (reply === "yes") { r.tick(true); lead = "Ticked."; } else lead = "Left unticked.";
        break;
      }
      await wait(80); // lets the tick reach the page
      if (!on()) return;
    }

    showRecord(null);
    const records = all(), missing = records.filter(r => !r.have && !r.onlyIf), worst = ["bad", "warn", "info", "good"];
    const next = ready().map(g => g.next).sort((x, y) => worst.indexOf(x.tone) - worst.indexOf(y.tone))[0];
    talkAnswer([
      lead, `You have ${records.filter(r => r.have).length} of ${records.length} records.`,
      missing.length ? `Still to find: ${missing.map(r => r.name).join("; ")}. If you can't find one, ask the provider's office before you appeal.` : `${next.title}. ${next.text}`,
      ...ready().flatMap(g => g.also), !appeal && stops.length ? `Before you appeal, check this. ${stops.join(" ")}` : "",
    ].filter(Boolean).join(" "), "", true);
  }

  async function startOver(said) {
    const id = run.current;
    live.current.onReset(); skipped.current.clear(); setFresh([]);
    await wait(80);
    if (run.current !== id) return;
    if (said) { fill(said); await wait(80); if (run.current !== id) return; }
    return talkClaim();
  }

  // One button: start, answer early while it's talking, finish while it's listening, or carry on.
  function press() {
    if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) { setLine("This browser can't listen. Try Chrome, Edge or Safari, or type in the form."); setHint(""); setStage("paused"); return; }
    if (stage === "speaking") { finishSpeech.current?.(); return; }
    if (stage === "listening") { finishEar.current?.(); return; }
    if (stage === "working") return;
    if (stage === "off") skipped.current.clear();
    if (answer && !busy) { silence(); if (stage === "off") step.current = 0; if (stage === "paused" && phase.current === "records") talkRecords(); else talkAnswer(stage === "off" ? answer.intro : ""); } else talkClaim();
  }
  function askSummary(kind) { silence(); setHeard(""); talkAnswer("", kind); }
  function askRecords(appeal) { silence(); setHeard(""); talkRecords(appeal); }
  // A button answers the question that's being asked or listened for.
  function choose(said) { queued.current = said; setHeard(""); if (stage === "speaking") finishSpeech.current?.(); else ear.current?.abort(); }
  async function copySummary() {
    try { await navigator.clipboard.writeText(summary.parts.map(([name, body]) => (name ? `${name}: ${body}` : body)).join("\n")); setCopied(true); } catch {}
  }
  function chooseVoice(uri) {
    setChosen(uri);
    try { localStorage.setItem("jarvis-voice", uri); } catch {}
    const voice = voices.find(v => v.voiceURI === uri) || voices[0], synth = window.speechSynthesis;
    if (!voice) return;
    const u = new SpeechSynthesisUtterance("At your service, sir.");
    u.voice = voice; u.lang = voice.lang; u.rate = 1.04; u.pitch = depth(voice);
    synth.cancel(); synth.speak(u);
  }
  function toggleMuted() {
    const next = !muted;
    setMuted(next); live.current.muted = next;
    try { localStorage.setItem("voice", next ? "muted" : "on"); } catch {}
    if (next) finishSpeech.current?.();
  }

  useEffect(() => { controls.current = { press }; });
  useEffect(() => { onStage(stage); }, [stage]);

  const label = { speaking: "Tap to answer", listening: "Listening", working: "Working", paused: "Carry on" }[stage];
  const shown = key => (key === "date" && claim.date ? longDate(claim.date) : claim[key]);
  const option = "rounded-sm border px-gutter-md py-gutter-xs text-label-sm transition-colors";
  if (stage === "off") return null;

  return (
    <section aria-label="Voice assistant" className={`${s.dock} fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-3xl gap-gutter-lg p-gutter-lg`}>
      <button type="button" onClick={press} disabled={stage === "working"} aria-label={`${label}. Voice assistant`} className={`${s.miniCore} ${s[stage]}`}>
        <Icon name={stage === "listening" ? "graphic_eq" : "mic"} size={24} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-md">
          <div className="flex min-w-0 flex-col gap-gutter-xs">
            <span className={s.tag} aria-hidden="true">{label}</span>
            <p className="max-h-40 overflow-y-auto text-headline-md text-cream" role="status">{line}</p>
            {hint && <p className="text-body-sm text-on-surface-variant">{hint}</p>}
          </div>
          <div className="flex shrink-0 gap-gutter-xs">
            <button type="button" onClick={toggleMuted} aria-pressed={muted} aria-label="Mute the spoken voice" title={muted ? "Turn the voice on" : "Mute the voice"} className="inline-flex rounded p-gutter-xs text-on-surface-variant hover:text-cream"><Icon name={muted ? "volume_off" : "volume_up"} size={20} /></button>
            <button type="button" onClick={close} aria-label="Close the voice assistant" title="Close" className="inline-flex rounded p-gutter-xs text-on-surface-variant hover:text-cream"><Icon name="close" size={20} /></button>
          </div>
        </div>
        {(stage === "listening" || heard) && <p className="min-h-5 text-body-md text-primary">{heard ? `“${heard}”` : "Go ahead, I'm listening."}</p>}
        {summary && (
          <div className="flex flex-col gap-gutter-sm border border-primary/40 bg-primary/10 p-gutter-md">
            <div className="flex items-center justify-between gap-gutter-md">
              <h3 className="text-label-lg text-primary">{summary.kind === "short" ? "Short summary" : "Detailed summary"}</h3>
              <button type="button" onClick={copySummary} className="inline-flex items-center gap-gutter-xs rounded text-label-sm text-primary hover:underline"><Icon name="content_copy" size={15} />{copied ? "Copied" : "Copy"}</button>
            </div>
            <div tabIndex={0} aria-label="Summary text" className="flex max-h-[35vh] flex-col gap-gutter-sm overflow-y-auto text-body-md text-cream">
              {summary.parts.map(([name, body]) => <p key={name}>{name && <strong className="font-semibold">{name}: </strong>}{body}</p>)}
            </div>
          </div>
        )}
        {choices.length > 0 && active && (
          <div className="flex flex-wrap gap-gutter-sm">
            {choices.map(([name, said]) => <button key={name} type="button" onClick={() => choose(said)} className="btn-quiet">{name}</button>)}
          </div>
        )}
        {answer && !busy && !choices.length && stage !== "working" && (
          <div className="flex flex-wrap gap-gutter-sm">
            {[["I want to appeal", true], ["Check my records", false]].map(([name, appeal]) => (
              <button key={name} type="button" onClick={() => askRecords(appeal)} className={`${option} border-primary/55 bg-primary/10 text-cream hover:border-primary`}>{name}</button>
            ))}
            {[["short", "Short summary"], ["detailed", "Detailed summary"]].map(([kind, name]) => (
              <button key={kind} type="button" onClick={() => askSummary(kind)} aria-pressed={summary?.kind === kind} className={`${option} text-cream hover:border-primary ${summary?.kind === kind ? "border-primary bg-primary/15" : "border-white/25"}`}>{name}</button>
            ))}
          </div>
        )}
        {!summary && !choices.length && <ul className="flex flex-wrap gap-gutter-xs">
          {CHIPS.filter(([k]) => claim[k] || ALWAYS.includes(k)).map(([k, name]) => (
            <li key={k} className={`rounded-sm border px-gutter-sm py-gutter-xs text-label-sm transition-colors ${!claim[k] ? "border-dashed border-white/25 text-on-surface-variant" : fresh.includes(k) ? "border-success/60 bg-success/15 text-cream" : "border-white/20 bg-white/[0.04] text-cream"}`}>
              <span className="text-on-surface-variant">{name}</span>{claim[k] && <span className="ml-1.5 font-mono">{shown(k)}</span>}
            </li>
          ))}
        </ul>}
        {voices.length > 1 && (
          <label className="flex items-center gap-gutter-sm text-label-sm text-on-surface-variant">Voice
            <select data-voice-picker="true" value={voices.some(v => v.voiceURI === chosen) ? chosen : ""} onChange={e => chooseVoice(e.target.value)} className="field max-w-xs flex-1 truncate pr-9">
              <option value="">Automatic ({voices[0].name})</option>
              {voices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name}{isMale(v) && !/\bmale\b/i.test(v.name) ? " (male)" : ""}</option>)}
            </select>
          </label>
        )}
        <p className="text-label-sm text-on-surface-variant">Your browser may send audio to its own speech service. Don't say patient names, birth dates or member IDs.</p>
      </div>
    </section>
  );
}
