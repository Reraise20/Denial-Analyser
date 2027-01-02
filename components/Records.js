import { useEffect, useRef, useState } from "react";
import { Bullets, Callout, Card, Disclosure, ExternalLink, Icon, Pill, Row, TEXT } from "./ui";

// Lets the voice assistant use a record list: load it, read it and tick it.
export function useGuide(guides, id, value) {
  useEffect(() => { if (guides && value) guides.set(id, value); });
  useEffect(() => () => { guides?.delete(id); }, [guides, id]);
}

// One record the biller has to find in the chart.
export function RecordCard({ id, name, badge, checked, onChange, search, onlyIf, open, words, shows }) {
  return (
    <div data-record={id} className="scroll-mt-4 rounded-md data-[current]:ring-2 data-[current]:ring-primary lg:scroll-mt-24"><Card>
      <div className="flex items-start justify-between gap-gutter-md">
        <label className="flex min-w-0 cursor-pointer items-start gap-gutter-md">
          <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 rounded-xs border-white/40 bg-white/[0.04] text-primary-container focus:ring-primary focus:ring-offset-0" />
          <span className="flex min-w-0 flex-col gap-gutter-xs">
            <span className="font-headline text-headline-md text-cream">{name}</span>
            <span className="font-mono text-mono-sm text-primary">Search for: {search}</span>
          </span>
        </label>
        <Pill tone={onlyIf ? "neutral" : "info"}>{badge}</Pill>
      </div>
      <div className="flex flex-col gap-gutter-sm sm:pl-8">
        {onlyIf && <p className="text-warning">Only if {onlyIf}</p>}
        <Row label="Where to read">{open}</Row>
        <div><Row label="Must show" /><Bullets items={shows} /></div>
        {words?.length > 0 && (
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <span className="text-label-sm text-on-surface-variant">Words to look for:</span>
            {words.map(w => <span key={w} className="rounded-xs border border-white/20 bg-white/[0.04] px-gutter-sm py-gutter-xs font-mono text-mono-sm text-cream">{w}</span>)}
          </div>
        )}
      </div>
    </Card></div>
  );
}

// Ticks live only in this page: nothing about the patient is typed, saved or sent.
function recordsNextStep(coveredDx, payer) {
  if (payer?.negativeCode) return { tone: "bad", title: "Ask a coder before you appeal", text: `The policy lists ${payer.negativeCode} under a not-covered or experimental heading.` };
  if (payer?.dxMismatch || payer?.dxMissing || (!payer && !coveredDx.length)) return { tone: "warn", title: "You have the records. Ask a coder to check the diagnosis next", text: "The diagnosis on this claim isn't confirmed for this service. It should only change if the chart supports it." };
  if (payer) return { tone: "good", title: "Ready to appeal", text: "Check that this policy applied on the date of service. Then send these records with the denial (EOB) and an appeal letter that quotes the policy wording." };
  return { tone: "good", title: "Ready to send", text: `Check that ${coveredDx.join(" or ")} was linked to this line on the claim. If it was, appeal with these records, the denial (EOB) and a letter that quotes the policy wording. If it wasn't, ask for a corrected claim.` };
}

export function DocChecklist({ articleId, cpts, icds, coveredDx, onPolicy, onShowPolicy, guides }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const id = `${articleId}|${cpts}`;

  async function load() {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/checklist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ articleId, cpts, icds }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The checklist couldn't be loaded. Please try again.");
      setData(body);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  useGuide(guides, id, data ? null : { status: busy ? "loading" : err ? "failed" : "idle", load });

  if (!data) return (
    <Card title={`Which records do I need to send for CPT ${cpts.join(", ")}?`} sub={`Reads CMS policy ${articleId} and turns it into a short list of records to pull from the chart.`}>
      <button type="button" onClick={load} disabled={busy} className="btn-accent self-start"><Icon name="folder_open" />{busy ? "Reading the policy…" : "Make the record list"}</button>
      {err && <p role="alert" className="text-body-sm text-danger">{err}</p>}
    </Card>
  );
  return <RecordGuide id={id} guides={guides} data={data} cpts={cpts} coveredDx={coveredDx} noLcd={!data.hasLcd && articleId.startsWith("A")} onPolicy={onPolicy} onShowPolicy={onShowPolicy} />;
}

// The record list. The policy itself goes up to the page through onPolicy, which shows it in the Policy Checklist tab.
function RecordGuide({ id, guides, data, cpts, coveredDx = [], noLcd = false, payer = null, payerName = "", onPolicy, onShowPolicy, children }) {
  const [guide, setGuide] = useState(null);
  const [state, setState] = useState("loading");
  const [have, setHave] = useState({});
  const [copied, setCopied] = useState("");
  async function loadGuide(alive = () => true) {
    setState("loading");
    try {
      const res = await fetch("/api/record-guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cpts, icds: data.icds, payer: payerName, items: data.items.map(({ id, kind, check, quote, need, group }) => ({ id, kind, check, quote, need, group })) }) });
      const body = await res.json();
      if (!alive()) return;
      if (!res.ok || !body.records?.length) throw new Error();
      setGuide(body); setState("ready");
    } catch { if (alive()) setState("failed"); }
  }
  useEffect(() => {
    if (!data.items.length) return;
    let on = true;
    loadGuide(() => on);
    return () => { on = false; };
  }, [data]);
  useEffect(() => { onPolicy({ data, cpts, coveredDx, noLcd, payer, records: guide?.records.length || 0, stop: guide?.stop || "" }); }, [data, guide]);

  const records = guide?.records || [];
  const needed = records.filter(x => !x.onlyIf), sometimes = records.filter(x => x.onlyIf);
  const left = needed.filter(x => !have[x.name]);
  const step = left.length === 0 ? recordsNextStep(coveredDx, payer) : null;
  const shows = x => [].concat(x.mustShow);
  useGuide(guides, id, {
    status: !data.items.length ? "empty" : state, load: () => loadGuide(),
    records: [...needed, ...sometimes].map(x => ({ id: `${id}|${x.name}`, name: x.name, onlyIf: x.onlyIf, search: x.search, open: x.open, shows: shows(x), have: !!have[x.name], tick: on => setHave(h => ({ ...h, [x.name]: on })) })),
    warnings: [data.appliesToCodes === false && "This policy looks like it's for a different service. Check you have the right one.", data.ended && `This policy ended on ${data.ended}. Use it only if the service was on or before that day.`].filter(Boolean),
    also: [data.ageGroup && `Is the patient ${data.ageGroup}? This policy has a separate rule for that age, so ask a coder before you appeal.`, guide?.missed.length > 0 && "There's also a short “Also check” list on screen."].filter(Boolean),
    next: recordsNextStep(coveredDx, payer),
  });
  const ageLine = `Is the patient ${data.ageGroup}? This policy has a separate rule for that age. Ask a coder before you appeal.`;
  async function copy() {
    const line = x => `[${have[x.name] ? "x" : " "}] ${x.name}${x.onlyIf ? ` (only if ${x.onlyIf})` : ""}\n    Search for: ${x.search}\n    Then: ${x.open}${x.words?.length ? ` Words to look for: ${x.words.join(", ")}.` : ""}\n    Must show: ${shows(x).map(s => s.replace(/\.$/, "")).join("; ")}`;
    const text = [
      `Records to send: CPT ${cpts.join(", ")}`, `Policy: ${data.policies.map(p => payer && p.url ? `${p.display_id}, ${p.url}` : p.display_id).join(", ")}`, ...(data.ageGroup ? [ageLine] : []), "",
      ...records.map(line), ...(guide?.missed.length ? ["", "Also check:", ...guide.missed.map(m => `- ${m}`)] : []), ...(guide?.stop ? ["", guide.stop] : []),
      "", step ? `Next step: ${step.title}. ${step.text}` : `Still to find: ${left.map(x => x.name).join("; ")}. Ask the provider before you appeal.`,
    ].join("\n");
    try { await navigator.clipboard.writeText(text); setCopied("Copied"); } catch { setCopied("Copy failed"); }
    setTimeout(() => setCopied(""), 2000);
  }

  return (
    <section className="flex flex-col gap-gutter-md">
      <Card title={`Records to send: CPT ${cpts.join(", ")}`} sub="Tick each record when you have it. Nothing you tick is saved or sent."
        aside={state === "ready" && <div className="flex flex-wrap items-center gap-gutter-md">
          <span className="text-label-sm tabular-nums text-primary" aria-live="polite">{records.filter(x => have[x.name]).length} of {records.length} records gathered</span>
          <button type="button" onClick={copy} className="btn-quiet"><Icon name="content_copy" />{copied || "Copy list"}</button>
        </div>}>
        {children}
        {data.ageGroup && <Callout tone="warn" icon="warning"><p>{ageLine}</p></Callout>}
        {data.items.length > 0 && state === "loading" && <p role="status">Policy found. Making your record list…</p>}
        {state === "failed" && <>
          <Callout tone="warn" icon="warning"><p>The simple list didn't load. <button type="button" onClick={() => loadGuide()} className="font-semibold text-primary underline">Try again</button>. Until then, this is what the policy asks for:</p></Callout>
          <Bullets items={[...data.items.filter(i => i.kind !== "limit").map(i => `${i.check || i.quote}${i.need > 0 ? ` (only ${i.need} of these is needed)` : ""}`), `The report for the denied service (search for ${cpts.join(", ")}), with the date and signature`]} />
        </>}
        {data.items.length > 0 && <button type="button" onClick={onShowPolicy} className="self-start rounded text-label-lg text-primary hover:underline">See the policy wording for the appeal letter</button>}
      </Card>
      {state === "ready" && <>
        {[...needed, ...sometimes].map(x => (
          <RecordCard key={x.name} id={`${id}|${x.name}`} name={x.name} badge={x.onlyIf ? "Conditional" : "Required"} checked={!!have[x.name]} onChange={on => setHave(h => ({ ...h, [x.name]: on }))}
            search={x.search} onlyIf={x.onlyIf} open={x.open} words={x.words} shows={shows(x)} />
        ))}
        {guide.missed.length > 0 && <Card title="Also check"><Bullets items={guide.missed} /></Card>}
        <div aria-live="polite" className="glass-panel">
          <Callout tone={step ? step.tone : "info"} icon={step ? "check_circle" : "help"} title={step ? step.title : "Can't find one of these records?"}><p>{step ? step.text : "It may be with another provider. Ask the provider's office before you appeal."}</p></Callout>
        </div>
        {records.some(x => x.suggested) && <p className="text-label-sm text-on-surface-variant">Codes with a name in brackets help you search. If the name doesn't match the record, ask a coder.</p>}
      </>}
    </section>
  );
}

// ── Commercial payers: the biller supplies the policy (link or text) ──
const PAYER_POLICY_PAGES = [
  [/aetna/i, "Aetna", "https://www.aetna.com/health-care-professionals/clinical-policy-bulletins.html"],
  [/cigna|evernorth/i, "Cigna", "https://static.cigna.com/assets/chcp/resourceLibrary/coveragePolicies/index.html"],
  [/\buhc\b|united\s*health/i, "UnitedHealthcare", "https://www.uhcprovider.com/en/policies-protocols/commercial-policies/commercial-medical-drug-policies.html"],
  [/humana/i, "Humana", "https://mcp.humana.com/tad/TAD_New/Home.aspx"],
  [/anthem/i, "Anthem", "https://www.anthem.com/provider/policies/clinical-guidelines/search"],
  [/(bcbs|blue\s*cross).*(\btx\b|texas)|bcbstx/i, "BCBS of Texas", "https://www.bcbstx.com/provider/standards/standards-requirements/manual"],
  [/(bcbs|blue\s*cross).*(\bil\b|illinois)|bcbsil/i, "BCBS of Illinois", "https://medicalpolicy.bcbsil.com"],
  [/(bcbs|blue\s*cross).*(\bok\b|oklahoma)|bcbsok/i, "BCBS of Oklahoma", "https://medicalpolicy.bcbsok.com"],
  [/(bcbs|blue\s*cross).*(\bnc\b|north carolina)|bcbsnc/i, "Blue Cross NC", "https://www.bluecrossnc.com/providers/policies-guidelines-codes"],
  [/(bcbs|blue\s*cross).*(\bmi\b|michigan)|bcbsm\b/i, "BCBS of Michigan", "https://www.bcbsm.com/providers/mpradmin/"],
];

function CodeLine({ c, label }) {
  const bad = c.under.some(u => u.negative), good = c.listed && !bad;
  return (
    <div className={TEXT[bad ? "bad" : good ? "good" : "warn"]}>
      <strong>{label} {c.code}:</strong> {c.listed ? (c.how === "range" ? "inside a code range in this policy" : "found in this policy") : "not found in this policy"}
      {c.under.map(u => <div key={u.text} className={`text-body-sm ${u.negative ? "text-danger" : "text-on-surface-variant"}`}>Under: “{u.text}”</div>)}
    </div>
  );
}

// initial: the policy link or text from the claim form. When it is there, the checklist is built straight away.
export function PayerPolicyCheck({ payerName, cpts, icds, initial = "", onPolicy, onShowPolicy, guides }) {
  const [input, setInput] = useState(initial);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const started = useRef(false);
  const page = PAYER_POLICY_PAGES.find(([re]) => re.test(payerName || ""));
  const isBlue = /bcbs|blue\s*(cross|shield)/i.test(payerName || "");

  async function load() {
    if (!input.trim()) { setErr("Paste the policy link or its text first."); return; }
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/payer-policy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ policy: input.trim(), payer: payerName, cpts, icds }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The policy couldn't be read. Try again, or paste its text instead.");
      setData(body);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  useGuide(guides, "payer", data ? null : { status: busy ? "loading" : err && input.trim() ? "failed" : input.trim() ? "idle" : "policy", load });
  useEffect(() => {
    if (!initial.trim() || started.current) return;
    started.current = true;
    load();
  }, []);

  if (data) {
    const negative = [...data.cptCheck, ...data.icdCheck].find(c => c.listed && c.under.length > 0 && c.under.every(u => u.negative));
    const payer = { negativeCode: negative?.code || null, dxMismatch: data.diagnosisFits === "no", dxMissing: data.hasIcdList && data.icdCheck.length > 0 && !data.icdCheck.some(c => c.listed) };
    return (
      <>
        <RecordGuide id="payer" guides={guides} data={data} cpts={cpts} payer={payer} payerName={payerName} onPolicy={onPolicy} onShowPolicy={onShowPolicy}>
          {!data.appliesToCodes && <Callout tone="bad" icon="error"><p>This policy looks like it's for a different service. Check you have the right one.</p></Callout>}
          {data.cptCheck.filter(c => !c.listed || c.under.some(u => u.negative)).map(c => <CodeLine key={c.code} c={c} label="CPT" />)}
          {data.icdCheck.filter(c => (data.hasIcdList && !c.listed) || c.under.some(u => u.negative)).map(c => <CodeLine key={c.code} c={c} label="ICD-10" />)}
          {data.diagnosisFits === "no" && <Callout tone="warn" icon="warning"><p>{icds.join(", ")} looks like a different condition. {data.policyCondition ? `This policy covers the service for: ${data.policyCondition}. ` : ""}Ask a coder to check it against the chart.</p></Callout>}
          <p className="text-body-sm text-on-surface-variant">Policy: {data.policies[0].display_id}. {data.dates.length ? `${data.dates.find(d => /effective/i.test(d)) || data.dates[0]}.` : "No effective date found."}</p>
          {data.ended && <Callout tone="warn" icon="schedule"><p>This is an old version. It ended on {data.ended}. Use it only if the date of service was on or before that day. Otherwise paste the current policy.</p></Callout>}
          {data.items.length === 0 && <p className="text-warning">No criteria for these codes were found in this policy. Check that it's the right one.</p>}
        </RecordGuide>
        <button type="button" onClick={() => { setData(null); setErr(""); onPolicy(null); }} className="btn-quiet self-start">Use a different policy</button>
      </>
    );
  }
  return (
    <Card title={`Check the chart against ${payerName ? `${payerName}'s` : "the payer's"} policy`}>
      <p className="text-on-surface-variant">
        Paste the link to the medical policy for CPT {cpts.join(", ")}. If the link doesn't work, paste the policy's text. Policy text only, no patient details.
        {page && <> <ExternalLink href={page[2]}>Find it on the {page[1]} site</ExternalLink>.</>}
        {isBlue && !page && " Each Blue plan has its own policies, so use the one for the plan on the patient's card."}
      </p>
      <p className="text-body-sm text-on-surface-variant">Is this a Medicare plan? Add the word Medicare and the state to the payer name, then analyze again.</p>
      <textarea aria-label="Policy link or text" value={input} onChange={e => setInput(e.target.value)} rows={3} placeholder="https://…  or the policy text" className="field resize-y font-body" />
      {err && <p role="alert" className="text-body-sm text-danger">{err}</p>}
      <button type="button" onClick={load} disabled={busy} className="btn-accent self-start"><Icon name="fact_check" />{busy ? "Reading the policy… this can take up to a minute" : "Build the checklist"}</button>
    </Card>
  );
}

// ── Policy Checklist tab: every condition with its exact wording ──
const KIND = { must: ["Must meet", "info"], record: ["Record", "info"], indication: ["Covered reason", "good"], limit: ["Limit", "warn"] };

export function PolicyView({ policy }) {
  const { data, cpts, coveredDx, noLcd, payer } = policy;
  const listed = c => c.listed && !c.under.some(u => u.negative);
  const chips = payer
    ? [...data.cptCheck.filter(listed).map(c => `CPT ${c.code} listed`), ...data.icdCheck.filter(listed).map(c => `ICD-10 ${c.code} listed`)]
    : [`CPT ${cpts.join(", ")} listed`, ...coveredDx.map(d => `ICD-10 ${d} covered`)];
  return (
    <section className="flex flex-col gap-gutter-md">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex min-w-0 flex-col gap-gutter-xs">
            <span className="text-label-sm text-on-surface-variant">Policy source</span>
            {data.policies.map(p => <span key={p.display_id} className="text-title-md text-cream">{p.url ? <ExternalLink href={p.url} className="hover:underline">{p.display_id}</ExternalLink> : p.display_id}{p.title && p.title !== p.display_id ? ` — ${p.title}` : ""}</span>)}
          </div>
          <div className="flex flex-wrap gap-gutter-xs">{chips.map(c => <Pill key={c} tone="good">{c}</Pill>)}</div>
        </div>
        {noLcd && <p className="text-body-sm text-warning">No linked LCD was found, so some reasons and limits may be missing.</p>}
      </Card>
      {data.items.map(i => {
        const [label, tone] = KIND[i.kind] || KIND.record;
        return (
          <Card key={i.id}>
            <div className="flex flex-col items-start gap-gutter-sm sm:flex-row sm:gap-gutter-md">
              <Pill tone={tone}>{label}</Pill>
              <p className="min-w-0 flex-1 text-cream">{i.check || i.quote}{i.need > 0 ? ` (only ${i.need} of these is needed)` : ""}</p>
              {!payer && <span className="shrink-0 font-mono text-mono-sm text-on-surface-variant">{i.source}</span>}
            </div>
            {i.check && <Disclosure title="Exact policy wording"><blockquote className="rounded border border-white/20 p-gutter-md text-body-sm text-on-surface-variant">“{i.quote}”</blockquote></Disclosure>}
          </Card>
        );
      })}
    </section>
  );
}
