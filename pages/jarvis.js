import { useState, useRef, useEffect } from "react";
import Head from "next/head";
import Link from "next/link";
import Reactor from "../components/jarvis/Reactor";
import Voice from "../components/jarvis/Voice";
import { Bullets, Callout, Card, Icon, Pill, TEXT } from "../components/ui";
import { AiSections, CodeMeaning, Fold, OfficialSources, SourcesCard } from "../components/Analysis";
import { askSurgery, NO_FOLLOW_UP, BundlingCard, BundlingRecords, bundlingRecords, FollowUpCard, view as bundlingView } from "../components/Bundling";
import { CoverageCard, ScreeningCard } from "../components/Coverage";
import { DocChecklist, PayerPolicyCheck, PolicyView } from "../components/Records";
import { CARC_GROUPS, carcNumber, DENIAL_CODES, lineLabel, loadingSteps, MODIFIER_RARCS, parseEntry, PLACE_OF_SERVICE, RARC_CODES, SAMPLES, splitSummary } from "../lib/jarvis/codes";
import s from "../styles/jarvis.module.css";

// The J.A.R.V.I.S. version of the analyzer, at /jarvis. It uses the same API and result cards as pages/index.js,
// with its own layout, reactor and voice.
const TABS = [["verdict", "gavel", "Verdict"], ["guide", "folder_open", "Record Guide"], ["checklist", "fact_check", "Policy Checklist"]];
const READOUT = [["code", "Denial code"], ["denied", "Denied CPT"], ["billed", "Billed with"], ["payer", "Payer"], ["date", "Date of service"], ["dx", "Diagnosis"], ["pos", "Place of service"], ["rarc", "Remark code"]];

function Clock() {
  const [now, setNow] = useState(null); // set after loading, because the server's clock is in another time zone
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="hidden font-mono text-mono-md tabular-nums text-on-surface-variant sm:inline">{now ? `${now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}  ${now.toLocaleTimeString("en-US")}` : ""}</span>;
}

// What the analysis is checking now, one line at a time.
function Progress({ live, steps }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setAt(n => (n + 1) % steps.length), 3500);
    return () => clearInterval(t);
  }, [steps.length]);
  return <><p role="status" className="text-headline-md text-cream">{steps[at]}</p>{live && <p className="text-body-sm text-on-surface-variant">Live web search is on, so this may take 10–15 seconds.</p>}</>;
}

function Gauge({ value, tone }) {
  const length = 2 * Math.PI * 54;
  return (
    <div className={`${s.gauge} ${TEXT[tone]}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="54" strokeWidth="6" strokeDasharray="2 4" opacity="0.4" />
        <circle cx="60" cy="60" r="54" strokeWidth="6" strokeDasharray={length} strokeDashoffset={length * (1 - value / 100)} />
      </svg>
      <div><b>{value}%</b>confidence</div>
    </div>
  );
}

function LineChips({ label, lines, denied, onRemove }) {
  return (
    <div className="flex flex-wrap items-center gap-gutter-xs">
      <span className="text-label-sm text-on-surface-variant">{label}:</span>
      {!lines.length && <span className="text-label-sm text-on-surface-variant">none yet</span>}
      {lines.map(l => (
        <span key={l.id} className={`inline-flex items-center gap-gutter-xs border px-gutter-sm py-gutter-xs font-mono text-mono-sm ${denied ? "border-danger/50 bg-danger/15 text-danger" : "border-white/25 bg-white/[0.04] text-cream"}`}>
          {lineLabel(l)}
          <button type="button" onClick={() => onRemove(l.id)} aria-label={`Remove ${label.toLowerCase()} ${lineLabel(l)}`} className="inline-flex hover:opacity-75"><Icon name="close" size={14} /></button>
        </span>
      ))}
    </div>
  );
}

const RINGS = (
  <svg viewBox="0 0 400 400">
    <circle cx="200" cy="200" r="198" /><circle cx="200" cy="200" r="184" strokeWidth="7" strokeDasharray="2 5" />
    <circle cx="200" cy="200" r="166" strokeWidth="3" strokeDasharray="190 40 60 30" /><circle cx="200" cy="200" r="140" strokeDasharray="1 3" strokeWidth="4" />
  </svg>
);

export default function Jarvis() {
  const [denialCode, setDenialCode]       = useState("");
  const [denialSearch, setDenialSearch]   = useState("");
  const [billedLines, setBilledLines]     = useState([]);
  const [deniedLines, setDeniedLines]     = useState([]);
  const [inputVal, setInputVal]           = useState("");
  const [mode, setMode]                   = useState("billed");
  const [additionalContext, setAdditionalContext] = useState("");
  const [policyInput, setPolicyInput]     = useState("");
  const [rarcCode, setRarcCode]           = useState("");
  const [icd10Codes, setIcd10Codes]       = useState("");
  const [payerName, setPayerName]         = useState("");
  const [placeOfService, setPlaceOfService] = useState("");
  const [dateOfService, setDateOfService] = useState("");
  const [result, setResult]               = useState(null);
  const [loading, setLoading]             = useState(false);
  const [error, setError]                 = useState("");
  const [entryError, setEntryError]       = useState("");
  const [showDropdown, setShowDropdown]   = useState(false);
  const [sample, setSample]               = useState("");
  const [tab, setTab]                     = useState("verdict");
  const [policies, setPolicies]           = useState({}); // policies loaded in the Record Guide tab, by key
  const [paused, setPaused]               = useState(true);

  const inputRef  = useRef(null);
  const resultRef = useRef(null), coreRef = useRef(null);
  const voice     = useRef(null); // starts the voice assistant
  const [stage, setStage] = useState("off"); // what the voice assistant is doing
  const guides = useRef(new Map()).current; // the record lists on screen, for the voice assistant
  const tabRefs   = useRef({});

  useEffect(() => {
    let saved = null;
    try { saved = localStorage.getItem("jarvis-motion"); } catch {}
    setPaused(saved ? saved === "paused" : window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  function togglePaused() {
    try { localStorage.setItem("jarvis-motion", paused ? "live" : "paused"); } catch {}
    setPaused(!paused);
  }

  // Bundling edits change every quarter, so the date of service is sent only for these denials.
  const askDate = [...CARC_GROUPS.ncci, "234"].includes(carcNumber(denialCode)) || rarcCode.trim().toUpperCase() === "M15";
  const selectedCode   = DENIAL_CODES[denialCode.toUpperCase()] || null;
  const search = denialSearch.trim().toLowerCase();
  const filteredCodes  = search.length >= 1
    ? Object.entries(DENIAL_CODES).filter(([k, v]) => [k, v.label, v.description, v.category].some(x => x.toLowerCase().includes(search)))
        .sort(([a], [b]) => (b.toLowerCase() === search) - (a.toLowerCase() === search)).slice(0, 12)
    : [];

  // Allow any denial code that isn't in the dictionary to be used as a custom code (AI-analyzed).
  const typedCode = denialSearch.trim().toUpperCase();
  const looksLikeCustomCode =
    !DENIAL_CODES[typedCode] &&
    typedCode.length >= 2 &&
    /^([A-Z]{2}-)?[A-Z]?\d{1,3}[A-Z]?$/.test(typedCode);
  const rarc = rarcCode.trim().toUpperCase(), rarcInfo = RARC_CODES[rarc];

  function scrollTo(ref) {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => ref.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" }), 50);
  }

  function pickCode(code) { setDenialCode(code); setDenialSearch(code); setShowDropdown(false); setError(""); }

  function handleAdd() {
    setEntryError(""); setError("");
    if (!inputVal.trim()) return;
    const parsed = parseEntry(inputVal);
    if (parsed.error) { setEntryError(parsed.error); return; }
    if (mode === "billed") setBilledLines(l => [...l, parsed]);
    else setDeniedLines(l => [...l, parsed]);
    setInputVal("");
    inputRef.current?.focus();
  }

  async function runAnalysis() {
    setError("");
    if (!denialCode)          { setError("Please select a denial code first."); return; }
    if (deniedLines.length === 0) { setError("Please add at least one denied CPT code."); return; }
    setLoading(true);
    setResult(null); setPolicies({}); setTab("verdict");
    scrollTo(coreRef);

    const codeInfo   = DENIAL_CODES[denialCode.toUpperCase()];
    const billedStr  = billedLines.length > 0 ? billedLines.map(lineLabel).join(", ") : "Not provided";
    const deniedStr  = deniedLines.map(lineLabel).join(", ");

    // Structured modifier summary so the AI reliably sees every modifier on every line.
    const modLine = (label, lines) => lines
      .filter(l => l.modifiers?.length)
      .map(l => `${label} ${l.cpt}: ${l.modifiers.join(", ")}`);
    const modifierDetail = [...modLine("Denied", deniedLines), ...modLine("Billed", billedLines)].join(" | ") || null;

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          denialCode,
          denialCategory:   codeInfo?.category,
          denialDescription: codeInfo?.description,
          billedStr,
          deniedStr,
          additionalContext,
          rarcCode:        rarc || null,
          rarcDescription: rarcInfo?.description || null,
          icd10Codes:      icd10Codes.trim() || null,
          payerName:       payerName.trim() || null,
          placeOfService:  placeOfService || null,
          modifierDetail,
          dateOfService:   askDate ? dateOfService || null : null,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Analysis failed");
      setResult({ ai: data, codeInfo, denialCode, rarcCode: rarc || null, payerName: payerName.trim(), policyInput, claim: { billedStr, deniedStr, dateOfService: askDate ? dateOfService || null : null } });
      scrollTo(resultRef);
    } catch (err) {
      setError(err.message || "Analysis failed. Please try again.");
    }

    setLoading(false);
  }

  // Adds an earlier surgery to a bundling result. Only the CMS check runs again, not the AI.
  async function checkSurgery(surgeryCpt, surgeryDate) {
    const at = result;
    const r = await fetch("/api/followup", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({
      ...at.claim, carc: carcNumber(at.denialCode), rarc: at.rarcCode, surgeryCpt, surgeryDate, bundlingCheck: at.ai.bundlingCheck, ai: at.ai.aiVerdict, sourced: at.ai.wasGrounded }) });
    if (!r.ok) throw new Error("follow-up check failed");
    const update = await r.json();
    setResult(now => (now === at ? { ...at, ai: { ...at.ai, ...update } } : now));
  }

  function reset() {
    setDenialCode(""); setDenialSearch(""); setBilledLines([]); setDeniedLines([]);
    setInputVal(""); setResult(null); setError(""); setEntryError(""); setAdditionalContext(""); setMode("billed");
    setRarcCode(""); setIcd10Codes(""); setPayerName(""); setPlaceOfService(""); setDateOfService("");
    setPolicyInput(""); setPolicies({}); setTab("verdict"); setSample("");
  }

  function loadSample(s) {
    reset();
    pickCode(s.code); setRarcCode(s.rarc); setBilledLines(s.billed.map(parseEntry)); setDeniedLines(s.denied.map(parseEntry));
    setPayerName(s.payer); setDateOfService(s.dos); setIcd10Codes(s.icd); setPlaceOfService(s.pos); setSample(s.id);
  }

  // What was said goes into the same boxes the biller can type in.
  function fillByVoice(f) {
    const lines = list => list.map(parseEntry).filter(l => !l.error);
    setSample("");
    if (f.code) pickCode(f.code);
    if (f.rarc) setRarcCode(f.rarc);
    if (f.denied) setDeniedLines(lines(f.denied));
    if (f.billed) setBilledLines(lines(f.billed));
    if (f.payer) setPayerName(f.payer);
    if (f.dx) setIcd10Codes(f.dx);
    if (f.date) setDateOfService(f.date);
    if (f.pos && PLACE_OF_SERVICE[f.pos]) setPlaceOfService(f.pos);
  }
  const spokenClaim = { code: denialCode, rarc, denied: deniedLines.map(l => [l.cpt, ...l.modifiers].join("-")).join(", "), billed: billedLines.map(l => [l.cpt, ...l.modifiers].join("-")).join(", "),
    payer: payerName.trim(), dx: icd10Codes.trim() || deniedLines.map(l => l.dx).filter(Boolean).join(", "), date: dateOfService, pos: placeOfService };
  const denialGroup = askDate ? "ncci" : Object.keys(CARC_GROUPS).find(g => CARC_GROUPS[g].includes(carcNumber(denialCode))) || "";

  const ai          = result?.ai;
  const isFalse     = ai?.verdict === "FALSE" || ai?.verdict === "LIKELY_FALSE";
  const isTrue      = ai?.verdict === "TRUE"  || ai?.verdict === "LIKELY_TRUE";
  const isUncertain = ai?.verdict === "CANNOT_DETERMINE";
  const coverage    = ai?.coverageCheck;
  // Medicare medical necessity with CMS data: the CMS sections lead and the AI sections fold away.
  const screening = coverage?.screening || null;
  // Medical necessity denial from a payer that isn't Medicare: ask for the payer's own policy.
  const medNec = CARC_GROUPS.medNec.includes(carcNumber(result?.denialCode));
  const payerPolicyBox = medNec && coverage?.issue === "NOT_MEDICARE" && !!coverage.cpt;
  const cmsLeads = medNec && (coverage?.matches?.length > 0 || screening?.service === "COLONOSCOPY");
  // The CMS data decides the headline, or the AI does and its sources are shown right below it.
  const bundlingLeads = !!ai?.bundlingHeadline;
  const aiLeads = !!ai?.bundlingCheck && !ai.bundlingHeadline;
  const sourcesCard = ai?.sources?.length > 0 && <SourcesCard sources={ai.sources} />;
  // Bundling results decided by the CMS data get plain-language headlines. With a modifier allowed but none
  // entered, the answer is in the notes, so there is no verdict or score.
  const [verdictLabel, tone, verdictIcon] = {
    NOTES: ["Check the notes first", "warn", "clinical_notes"], RIGHT: ["The denial looks right", "bad", "error"], WRONG: ["The denial looks wrong", "good", "check_circle"],
    SURGERY: ["Check the earlier surgery first", "warn", "schedule"], PAYER: ["Ask the payer first", "warn", "help"],
  }[ai?.bundlingHeadline] || {
    TRUE: ["True denial", "bad", "error"], LIKELY_TRUE: ["Likely true denial", "warn", "error"],
    FALSE: ["False denial", "good", "check_circle"], LIKELY_FALSE: ["Likely false denial", "good", "check_circle"],
  }[ai?.verdict] || ["Cannot determine", "neutral", "help"];
  const scored = !["NOTES", "SURGERY", "PAYER"].includes(ai?.bundlingHeadline);
  const [basisTone, basis] = bundlingLeads ? ["good", "Checked against CMS data"]
    : (coverage?.matches || []).some(m => m.match_quality === "GROUP") ? ["good", "CMS coverage data, group-confirmed"]
    : ai?.wasGrounded ? ["info", aiLeads ? "AI verdict, based on the sources below" : "Web search of CMS and payer pages"]
    : ["neutral", "AI knowledge only, verify with CMS"];
  const { headline, rest } = splitSummary(ai?.verdictSummary);

  // One record list per policy from the state's MAC.
  const policyLists = [...new Set((coverage?.matches || []).map(m => m.display_id))].slice(0, 3).map(id => {
    const rows = coverage.matches.filter(m => m.display_id === id);
    const uniq = list => [...new Set(list.filter(Boolean))];
    const cpts = uniq(rows.map(m => m.cpt)), icds = uniq(rows.map(m => m.icd10));
    const covered = uniq(rows.filter(m => m.icd_status === "COVERED" && m.match_quality === "GROUP").map(m => m.icd10));
    if (screening?.service === "COLONOSCOPY" && cpts.every(c => screening.lines.some(l => l.cpt === c))) return null; // screening rules apply instead
    return { id, cpts, icds, covered, key: `${id}|${cpts}|${icds}` };
  }).filter(Boolean);
  const onPolicy = key => policy => setPolicies(p => ({ ...p, [key]: policy }));
  const loaded = Object.entries(policies).filter(([, p]) => p);
  const stops = [...new Set(loaded.map(([, p]) => p.stop).filter(Boolean))];
  const bundled = bundlingRecords(ai?.bundlingCheck);
  const documents = !cmsLeads && ai?.documentationNeeded?.length > 0 ? ai.documentationNeeded : [];
  // The same answer for voice: the verdict, then the steps one at a time.
  const cmsSteps = bundlingLeads ? (ai.bundlingCheck?.results || []).map(r => bundlingView(r).next) : [];
  const text = list => [].concat(list || []).filter(x => typeof x === "string" && x.trim()).map(x => x.trim().replace(/([^.!?])$/, "$1."));
  const cmsFound = [
    ...(ai?.bundlingCheck?.results || []).map(r => bundlingView(r).head),
    ...[...new Set((coverage?.matches || []).map(m => m.cpt))].map(cpt => {
      const good = [...new Set(coverage.matches.filter(m => m.cpt === cpt && m.icd_status === "COVERED" && m.match_quality === "GROUP").map(m => m.icd10))];
      return good.length ? `The CMS policy supports ${good.join(" and ")} for CPT ${cpt}.` : `The CMS data doesn't confirm the diagnosis for CPT ${cpt}.`;
    }),
    ...(["NOT_CONFIGURED", "LOOKUP_FAILED"].includes(coverage?.issue || ai?.bundlingCheck?.issue) ? ["The CMS lookup didn't run, so this answer comes from the AI only."] : []),
  ];
  const spokenAnswer = ai && {
    stops,
    appeal: {
      caution: ai.bundlingHeadline === "RIGHT" ? "The denial looks right, so an appeal is unlikely to work." : ["NOTES", "SURGERY", "PAYER"].includes(ai.bundlingHeadline) ? `${verdictLabel}, before you appeal.`
        : ai.bundlingHeadline === "WRONG" || isFalse ? "" : isTrue ? "The check says this is likely a true denial, so an appeal may not work." : "The check couldn't tell whether this denial is right.",
      steps: cmsSteps.length ? text(cmsSteps) : text(ai.appealSteps),
    },
    intro: [`${verdictLabel}.`, headline || rest, ...stops].filter(Boolean).join(" "),
    fromAi: !cmsSteps.length,
    // Built from the answer that's already on screen, so a summary can't add anything new.
    get short() {
      const [first] = text(this.steps);
      return [["", [`${result.denialCode} on ${result.claim.deniedStr}: ${verdictLabel.toLowerCase()}.`, headline || text(rest)[0]].filter(Boolean).join(" ")], ...(first ? [[this.fromAi ? "Next, from the AI" : "Next", first]] : []), ...(stops.length ? [["Before you appeal", stops[0]]] : [])];
    },
    get detailed() {
      return [
        ["Claim", `${result.denialCode}${result.codeInfo ? `, ${result.codeInfo.label}` : ""}${result.rarcCode ? `, with remark code ${result.rarcCode}` : ""}. Denied: ${result.claim.deniedStr}. ${/not provided/i.test(result.claim.billedStr) ? "" : `Billed: ${result.claim.billedStr}. `}${result.payerName ? `Payer: ${result.payerName}.` : ""}`.trim()],
        ["Verdict", [`${verdictLabel}${scored && ai.confidence ? `, ${ai.confidence}% confidence` : ""}.`, headline, rest].filter(Boolean).join(" ")],
        ["What CMS data shows", cmsFound.join(" ")],
        ["Why, from the AI", text(isFalse ? ai.whyFalseDenial : ai.whyTrueDenial).slice(0, 3).join(" ")],
        [this.fromAi ? "What to do, from the AI" : "What to do", text(this.steps).slice(0, 5).map((s, i, all) => (all.length > 1 ? `${i + 1}. ${s}` : s)).join(" ")],
        ["Records", this.records],
        ["Before you appeal", stops.join(" ")],
        ["Deadline, check with the payer", text(ai.timingAdvice).join(" ")],
      ].filter(([, body]) => body);
    },
    steps: (cmsSteps.length ? cmsSteps : [...(ai.correctiveActions || []), ...(isFalse ? ai.appealSteps || [] : [])]).filter(x => typeof x === "string" && x.trim()),
    records: bundled.length ? bundled.map(({ code, notes }) => `For ${code}, search for ${notes.search}. ${notes.open}`).join(" ")
      : documents.length ? `You need: ${documents.join("; ")}.` : policyLists.length > 0 || payerPolicyBox ? "The record list comes from the policy, in the Record Guide." : "No records are listed for this one.",
  };
  const canLoadPolicy = policyLists.length > 0 || payerPolicyBox;
  const counts = { guide: loaded.reduce((n, [, p]) => n + p.records, 0) + bundled.length, checklist: loaded.reduce((n, [, p]) => n + p.data.items.length, 0) };

  function onTabKey(e) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = TABS[(TABS.findIndex(t => t[0] === tab) + step + TABS.length) % TABS.length][0];
    setTab(next); tabRefs.current[next]?.focus();
  }

  const label = "flex min-w-0 flex-col gap-gutter-xs text-label-sm text-on-surface-variant";
  const mood = loading ? "working" : stage;
  const filled = READOUT.map(([key]) => !!spokenClaim[key]);
  const coreWord = loading ? "Analyzing" : { speaking: "Tap to answer", listening: "Listening", working: "Working", paused: "Carry on" }[stage] || "Tap to speak";

  return (
    <>
      <Head>
        <title>J.A.R.V.I.S. | Denial Analyzer</title>
        <meta name="description" content="The J.A.R.V.I.S. version of the medical billing denial analyzer." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link key="jarvis-fonts" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Michroma&family=Saira+Semi+Condensed:wght@400;500;600;700&display=swap" />
      </Head>

      <div className={`${s.root} ${paused ? s.still : ""} flex flex-col`}>
        <div className={s.space} aria-hidden="true">{RINGS}{RINGS}</div>

        <header className={`${s.bar} relative z-30 px-gutter-lg py-gutter-md sm:px-page-margin lg:sticky lg:top-0`}>
          <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-x-gutter-xl gap-y-gutter-sm">
            <h1 className="flex flex-wrap items-baseline gap-x-gutter-lg"><span className={s.wordmark}>J.A.R.V.I.S.</span><span className="text-label-lg text-on-surface-variant">Medical Billing Denial Analyzer</span></h1>
            <div className="flex flex-wrap items-center gap-gutter-lg">
              <Clock />
              <button type="button" onClick={togglePaused} className="inline-flex items-center gap-gutter-xs rounded-sm text-label-lg text-cream hover:text-primary">
                <Icon name={paused ? "play_circle" : "pause_circle"} size={18} className="text-primary" />{paused ? "Turn motion on" : "Turn motion off"}
              </button>
              <Link href="/" className="rounded-sm text-label-lg text-cream hover:text-primary">Classic view</Link>
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto flex w-full max-w-[1560px] flex-1 flex-col gap-gutter-xl px-gutter-lg py-gutter-xl sm:px-page-margin">
          <div ref={coreRef} className={`${s.cockpit} scroll-mt-4 lg:scroll-mt-20`}>

            {/* ── Claim ── */}
            <section aria-labelledby="claim-title" className={`${s.form} glass-panel relative flex flex-col gap-gutter-md p-gutter-lg sm:p-gutter-xl`}>
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 id="claim-title" className="text-headline-md text-cream">Claim details</h2>
                <button type="button" onClick={reset} disabled={loading} className="rounded-sm text-label-sm text-on-surface-variant hover:text-cream">Clear</button>
              </div>
              <div className="relative grid grid-cols-2 gap-gutter-md">
                <label className={label}>Denial code (CARC)
                  <input type="text" value={denialSearch} autoComplete="off" placeholder="CO-59, auth" className="field"
                    onChange={e => { setDenialSearch(e.target.value); setDenialCode(""); setShowDropdown(true); setSample(""); }}
                    onFocus={() => setShowDropdown(true)}
                    onBlur={() => { setShowDropdown(false); if (!denialCode && (DENIAL_CODES[typedCode] || looksLikeCustomCode)) pickCode(typedCode); }}
                    onKeyDown={e => {
                      if (e.key === "Escape") setShowDropdown(false);
                      if (e.key === "Enter" && typedCode) { const code = DENIAL_CODES[typedCode] || looksLikeCustomCode ? typedCode : filteredCodes[0]?.[0]; if (code) pickCode(code); }
                    }} />
                </label>
                <label className={label}>Remark code (RARC)
                  <input type="text" value={rarcCode} onChange={e => setRarcCode(e.target.value)} placeholder="M144, N115" className="field uppercase placeholder:normal-case" />
                </label>
              {showDropdown && !denialCode && (filteredCodes.length > 0 || looksLikeCustomCode) && (
                // Keeps the focus in the input, so a click isn't lost to the blur.
                <div onMouseDown={e => e.preventDefault()} className="absolute left-0 right-0 top-16 z-20 max-h-72 overflow-y-auto rounded border border-white/25 bg-surface-container shadow-2xl">
                  {[...filteredCodes, ...(looksLikeCustomCode ? [[typedCode, { label: "Use as custom code", description: "Not in the dictionary. The AI will define and analyze it.", category: "Custom" }]] : [])].map(([key, val]) => (
                    <button key={key} type="button" tabIndex={-1} onClick={() => pickCode(key)} className="flex w-full flex-col gap-0.5 border-b border-white/10 px-gutter-md py-gutter-sm text-left last:border-0 hover:bg-surface-container-highest">
                      <span className="flex w-full items-baseline gap-gutter-sm">
                        <span className="font-mono text-mono-md text-primary">{key}</span>
                        <span className="min-w-0 flex-1 truncate text-body-sm text-cream">{val.label}</span>
                        <span className="shrink-0 text-label-sm text-on-surface-variant">{val.category}</span>
                      </span>
                      <span className="w-full truncate text-label-sm text-on-surface-variant">{val.description}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-end justify-between gap-gutter-sm">
                  <label htmlFor="cpt" className="text-label-sm text-on-surface-variant">CPT / HCPCS codes</label>
                  <div className="inline-flex border border-white/20">
                    {[["billed", "Billed", "bg-primary/20 text-primary"], ["denied", "Denied", "bg-danger/20 text-danger"]].map(([m, text, on]) => (
                      <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={`px-gutter-md py-gutter-xs text-label-sm transition-colors ${mode === m ? on : "text-on-surface-variant hover:text-cream"}`}>{text}</button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <input id="cpt" type="text" ref={inputRef} value={inputVal} onChange={e => setInputVal(e.target.value)} onKeyDown={e => e.key === "Enter" && handleAdd()} placeholder="99214-25 or 30520" className="field flex-1" />
                  <button type="button" onClick={handleAdd} className="btn-accent"><Icon name="add" />Add</button>
                </div>
                {entryError && <p role="alert" className="text-body-sm text-danger">{entryError}</p>}
                <p className="text-label-sm text-on-surface-variant">One CPT at a time, then modifiers, then a diagnosis: 73030-26-RT or 99213-25 E11.9</p>
                <LineChips label="Billed" lines={billedLines} onRemove={id => setBilledLines(ls => ls.filter(x => x.id !== id))} />
                <LineChips label="Denied" denied lines={deniedLines} onRemove={id => setDeniedLines(ls => ls.filter(x => x.id !== id))} />
              </div>
              <div className="grid grid-cols-2 gap-gutter-md">
                <label className={label}>Payer name
                  <input type="text" value={payerName} onChange={e => setPayerName(e.target.value)} placeholder="Medicare of Georgia" className="field font-body" />
                </label>
                <label className={label}>Date of service
                  <input type="date" value={dateOfService} onChange={e => setDateOfService(e.target.value)} className="field" />
                </label>
                {askDate && <p className="col-span-2 text-label-sm text-on-surface-variant">Bundling rules change every quarter, so enter the date. Also add every other code billed that day under Billed.</p>}
                <label className={label}>Diagnosis (ICD-10)
                  <input type="text" value={icd10Codes} onChange={e => setIcd10Codes(e.target.value)} placeholder="J34.2, E11.9" className="field uppercase placeholder:normal-case" />
                </label>
                <label className={label}>Place of service
                  <select value={placeOfService} onChange={e => setPlaceOfService(e.target.value)} className="field truncate pr-9">
                    <option value="">Select…</option>
                    {Object.entries(PLACE_OF_SERVICE).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
                  </select>
                </label>
              </div>
              <details className="group">
                <summary className="flex cursor-pointer items-center justify-between rounded-sm text-label-sm text-on-surface-variant hover:text-cream">
                  <span>Policy link and notes{(policyInput.trim() || additionalContext.trim()) && <span className="text-primary"> (added)</span>}</span>
                  <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-gutter-md flex flex-col gap-gutter-md">
                  <label className={label}>Payer policy link or pasted text
                    <textarea rows={2} value={policyInput} onChange={e => setPolicyInput(e.target.value)} placeholder="https://…  or the policy text" className="field resize-y font-body" />
                    <span>Used for medical necessity denials from payers other than Medicare.</span>
                  </label>
                  <label className={label}>Additional context
                    <textarea rows={2} value={additionalContext} onChange={e => setAdditionalContext(e.target.value)} placeholder="Auth was obtained, modifier 25 was on the claim…" className="field resize-y font-body" />
                  </label>
                </div>
              </details>
              {error && <p role="alert" className="border border-danger/50 bg-danger/10 p-gutter-md text-body-sm text-on-danger-container">{error}</p>}
              <button type="button" onClick={runAnalysis} disabled={loading} className={s.launch}><Icon name="bolt" size={20} />{loading ? "Analyzing…" : "Analyze denial"}</button>
              <p className="text-body-sm text-on-surface-variant">Don't enter patient names, birth dates or member IDs. What you type is sent to the AI.</p>
            </section>

            {/* ── Reactor: the microphone, the progress and the verdict ── */}
            <section aria-label="Assistant" className={`${s.core} flex flex-col items-center gap-gutter-lg text-center`}>
              <button type="button" onClick={() => voice.current?.press()} disabled={mood === "working"} aria-label={`${coreWord}. Voice assistant`} className={s.reactor}>
                <Reactor fields={filled} mood={mood} tone={!loading && ai ? tone : ""} paused={paused} />
                <span className={s.reactorText} aria-hidden="true">
                  {!loading && ai && scored && stage === "off" ? <><b>{ai.confidence ?? 0}%</b>confidence</> : <><Icon name={stage === "listening" ? "graphic_eq" : loading ? "bolt" : "mic"} size={30} />{coreWord}</>}
                </span>
              </button>
              <div className="flex min-h-20 max-w-md flex-col items-center gap-gutter-sm">
                {loading ? <Progress {...loadingSteps({ denialCode, rarcCode, payerName, icd10Codes, deniedLines })} />
                  : ai ? <>
                    <p className={`${s.display} ${TEXT[tone]}`}>{verdictLabel}</p>
                    <button type="button" onClick={() => scrollTo(resultRef)} className="btn-quiet">See the full analysis</button>
                  </> : <>
                    <p className={`${s.display} text-cream`}>Is this denial right or wrong?</p>
                    <p className="text-body-md">Tap the core and tell me about the claim, or fill in the details. The outer ring lights up as I get each one.</p>
                  </>}
              </div>
            </section>

            {/* ── Readout ── */}
            <section aria-labelledby="readout-title" className={`${s.data} glass-panel flex flex-col gap-gutter-xl self-start p-gutter-lg sm:p-gutter-xl`}>
              <div className="flex flex-col gap-gutter-sm">
                <h2 id="readout-title" className="flex items-baseline justify-between text-headline-md text-cream">Claim readout<span className={s.tag}>{filled.filter(Boolean).length} of {READOUT.length}</span></h2>
                <dl className={s.readout}>
                  {READOUT.map(([key, name]) => [<dt key={`${key}-t`}>{name}</dt>, <dd key={key} className={spokenClaim[key] ? undefined : s.empty}>{key === "pos" ? PLACE_OF_SERVICE[placeOfService] || "Not given" : spokenClaim[key] || "Not given"}</dd>])}
                </dl>
              </div>
              {(denialCode || rarc) && (
                <div className="flex flex-col gap-gutter-sm text-body-md">
                  <h3 className="text-title-md text-cream">What the codes mean</h3>
                  {denialCode && <p><span className="font-mono text-primary">{denialCode}</span> {selectedCode ? `${selectedCode.label}. ${selectedCode.description}` : "Not in the dictionary. The AI will look up its official meaning."}</p>}
                  {rarc && <p><span className="font-mono text-primary">{rarc}</span> {rarcInfo?.description || "Not in the dictionary. The AI will look up its official meaning."}</p>}
                </div>
              )}
              <div className="flex flex-col gap-gutter-sm">
                <h3 className="text-title-md text-cream">Try a sample claim</h3>
                {SAMPLES.map(x => <button key={x.id} type="button" onClick={() => loadSample(x)} disabled={loading} aria-pressed={sample === x.id} className={s.scenario}>{x.label}</button>)}
              </div>
            </section>
          </div>

          {/* ── Results ── */}
          <section ref={resultRef} aria-label="Analysis" className="flex min-w-0 scroll-mt-4 flex-col gap-gutter-lg lg:scroll-mt-20">
            {!loading && ai && <>
              <article className="glass-panel flex flex-wrap items-center gap-gutter-xl p-gutter-lg sm:p-gutter-xl">
                {scored && <Gauge value={ai.confidence ?? 0} tone={tone} />}
                <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-gutter-md">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <Pill tone={tone} icon={verdictIcon}>{verdictLabel}</Pill>
                    <Pill>{result.denialCode}{result.rarcCode ? ` + ${result.rarcCode}` : ""}{result.claim.dateOfService ? ` · DOS ${result.claim.dateOfService.replace(/(\d+)-(\d+)-(\d+)/, "$2/$3/$1")}` : ""}</Pill>
                    <Pill tone={basisTone}>{basis}</Pill>
                  </div>
                  <h2 className={`${s.display} text-cream`}>{headline || verdictLabel}</h2>
                  {rest && <p className="max-w-prose text-pretty text-body-md">{rest}</p>}
                  {stops.map(x => <Callout key={x} tone="bad" icon="warning" title="When not to appeal"><p>{x}</p></Callout>)}
                </div>
              </article>

              <div role="tablist" aria-label="Denial analysis sections" onKeyDown={onTabKey} className="flex flex-wrap border-b border-primary/40">
                {TABS.map(([id, icon, text]) => (
                  <button key={id} ref={el => { tabRefs.current[id] = el; }} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} className={s.tab}>
                    <Icon name={icon} />{id === "verdict" && ai.bundlingCheck ? "Verdict & NCCI" : text}
                    {counts[id] > 0 && <span className="font-mono text-mono-sm text-primary">{counts[id]}</span>}
                  </button>
                ))}
              </div>

              {/* All three panels stay mounted, so ticks and loaded policies survive a tab change. */}
              <div role="tabpanel" id="panel-verdict" aria-labelledby="tab-verdict" tabIndex={0} hidden={tab !== "verdict"} className="flex flex-col gap-gutter-lg rounded-md">
                {/* Two cards side by side. A card on its own takes the full width. */}
                {ai.bundlingCheck && <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-2 lg:[&>:only-child]:col-span-2">
                  <BundlingCard check={ai.bundlingCheck} payerName={result.payerName} followUp={ai.followUp} onShowRecords={() => setTab("guide")} />
                  <FollowUpCard key={JSON.stringify([ai.bundlingCheck, result.claim])} f={ai.followUp || NO_FOLLOW_UP} payerName={result.payerName} onSurgery={checkSurgery} ask={askSurgery(ai.bundlingCheck, ai.followUp || NO_FOLLOW_UP)} />
                </div>}
                {coverage && !payerPolicyBox && (coverage.matches?.length > 0 || coverage.isMedicareAdvantage || coverage.issue) && <CoverageCard c={coverage} />}
                {payerPolicyBox && (
                  <Callout tone="info" icon="fact_check" title="This payer uses its own policy">
                    <p>Check the chart against {result.payerName || "the payer"}'s medical policy before you appeal.</p>
                    <button type="button" onClick={() => setTab("guide")} className="self-start rounded font-semibold text-primary hover:underline">Open the Record Guide</button>
                  </Callout>
                )}
                {screening && <ScreeningCard screening={screening} />}
                {aiLeads && sourcesCard}
                {!cmsLeads && ai.denialRuleExplained && <CodeMeaning code={result.denialCode}>{ai.denialRuleExplained}</CodeMeaning>}
                {ai.denialCodeDefinition && !result.codeInfo && <CodeMeaning code={`${result.denialCode} (custom code)`}>{ai.denialCodeDefinition}</CodeMeaning>}
                {ai.rarcDefinition && result.rarcCode && <CodeMeaning code={`remark code ${result.rarcCode}`}>{ai.rarcDefinition}</CodeMeaning>}
                <Fold on={cmsLeads || bundlingLeads} note={bundlingLeads ? "not from CMS" : undefined}>
                  {cmsLeads && ai.denialRuleExplained && <CodeMeaning code={result.denialCode}>{ai.denialRuleExplained}</CodeMeaning>}
                  <AiSections ai={ai} isTrue={isTrue} isFalse={isFalse} isUncertain={isUncertain} />
                  {!aiLeads && sourcesCard}
                </Fold>
                <OfficialSources category={result.codeInfo?.category} bundling={[...CARC_GROUPS.ncci, ...CARC_GROUPS.modifier].includes(carcNumber(result.denialCode)) || result.codeInfo?.category === "NCCI Bundling" || MODIFIER_RARCS.includes(result.rarcCode)} />
              </div>

              <div role="tabpanel" id="panel-guide" aria-labelledby="tab-guide" tabIndex={0} hidden={tab !== "guide"} className="flex flex-col gap-gutter-lg rounded-md">
                {policyLists.map(p => <DocChecklist key={p.key} articleId={p.id} cpts={p.cpts} icds={p.icds} coveredDx={p.covered} onPolicy={onPolicy(p.key)} onShowPolicy={() => setTab("checklist")} guides={guides} />)}
                {payerPolicyBox && (
                  <PayerPolicyCheck key={`${result.payerName}|${coverage.cpt}|${coverage.icd10}`} payerName={result.payerName} initial={result.policyInput}
                    cpts={coverage.cpt.split(", ")} icds={coverage.icd10 ? coverage.icd10.split(", ") : []} onPolicy={onPolicy("payer")} onShowPolicy={() => setTab("checklist")} guides={guides} />
                )}
                {bundled.length > 0 && <BundlingRecords guides={guides} key={JSON.stringify(ai.bundlingCheck)} check={ai.bundlingCheck} />}
                {documents.length > 0 && <Card icon="folder_open" title="Documentation to gather" sub="Suggested by the AI, not taken from a policy"><Bullets items={documents} /></Card>}
                {!canLoadPolicy && !bundled.length && !documents.length && <Card title="No record list for this denial"><p>See the next steps in the Verdict tab.</p></Card>}
              </div>

              <div role="tabpanel" id="panel-checklist" aria-labelledby="tab-checklist" tabIndex={0} hidden={tab !== "checklist"} className="flex flex-col gap-gutter-lg rounded-md">
                {loaded.map(([key, p]) => <PolicyView key={key} policy={p} />)}
                {!loaded.length && (
                  <Card title={canLoadPolicy ? "No policy loaded yet" : "No policy checklist for this denial"}>
                    <p>{canLoadPolicy ? "Make the record list first. The policy's conditions and exact wording then appear here." : "Policy checklists are for medical necessity denials, where a CMS or payer policy decides coverage."}</p>
                    {canLoadPolicy && <button type="button" onClick={() => setTab("guide")} className="btn-accent self-start"><Icon name="folder_open" />Open the Record Guide</button>}
                  </Card>
                )}
              </div>

              <div className="glass-panel flex flex-col gap-gutter-md p-gutter-lg">
                <p className="text-body-sm text-on-surface-variant"><strong className="text-warning">Important:</strong> This analysis is AI-generated based on general CARC/RARC knowledge and billing guidelines. It is not a substitute for official CMS NCCI edit tables, LCD/NCD policies, or payer-specific contracts. Always verify bundling decisions against the current quarterly NCCI edit files and applicable MAC LCD before submitting appeals. Results may not reflect payer-specific policies or the most recent CMS quarterly updates.</p>
                <button type="button" onClick={() => { reset(); scrollTo(coreRef); }} className="btn-quiet self-start"><Icon name="restart_alt" />Analyze another denial</button>
              </div>
            </>}
          </section>
        </main>

        <footer className="relative z-10 px-page-margin pb-gutter-xl text-center text-label-sm text-on-surface-variant">For revenue cycle use only. Not a legal opinion.</footer>
        <Voice claim={spokenClaim} group={denialGroup} known={code => !!DENIAL_CODES[code]} busy={loading} answer={spokenAnswer} error={error} onFill={fillByVoice} onAnalyze={runAnalysis} onReset={reset} onTab={setTab} guides={guides} controls={voice} onStage={setStage} />
      </div>
    </>
  );
}
