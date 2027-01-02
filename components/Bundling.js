import { useState } from "react";
import { Bullets, Callout, Card, Icon, Pill, Row, TEXT } from "./ui";
import { RecordCard, useGuide } from "./Records";

const list = a => a.join(" and ");
const indicator = r => ({ 0: "0 (no modifier allowed)", 1: "1 (a modifier is allowed if the notes support it)" }[r.indicator]);

// The card always offers the earlier surgery check, except when CMS data already settles the denial.
// CO-59 and B15 come back without a follow-up result, so they start from an empty one.
export const NO_FOLLOW_UP = { code99024: false, modifiers: [], remark: false, signal: false, wrongModifiers: [], neverPaid: [], surgery: null, release: null };
export const askSurgery = (check, f) => !f.neverPaid.length && !(check.results.length && check.results.every(r => r.outcome === "INCLUDED_NO_MODIFIER"));

// Earlier surgery and never-paid codes. The biller adds the surgery here and the card updates without a new AI run.
export function FollowUpCard({ f, payerName, onSurgery, ask }) {
  const [cpt, setCpt] = useState(f.surgery?.items?.map(i => i.code).join(", ") || "");
  const [date, setDate] = useState(f.surgery?.date || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!ask && !f.neverPaid.length && !f.wrongModifiers.length) return null;
  const medicare = /medicare/i.test(payerName || "");
  const clues = [f.code99024 && "99024, the code for a follow-up visit after surgery", f.modifiers.length > 0 && `modifier ${f.modifiers.join(", ")}, used for care after an earlier surgery`, f.remark && "remark code M144, which is about care before or after surgery"].filter(Boolean);
  const s = f.surgery, inside = s?.items?.filter(i => i.inside) || [];
  const problem = s?.problem && {
    INCOMPLETE: "Enter both the surgery's CPT and its date.",
    NO_DATE: "Enter the date of service in the claim details, then run the analysis again.",
    AFTER: "That surgery was after the denied service. Enter the surgery that came before it.",
    NOT_LOADED: "The follow-up days aren't loaded yet. Look up the surgery's global days in the CMS fee schedule.",
    LOOKUP_FAILED: "The follow-up days couldn't be read this time. Try again in a minute.",
  }[s.problem];
  const verdictLine = i => i.inside === true ? `${i.code} has a ${i.period}-day follow-up period, and this service was ${s.days === -1 ? "the day before" : s.days === 0 ? "on the same day" : `${s.days} day${s.days === 1 ? "" : "s"} after`}. It's inside.`
    : i.inside === false ? (i.period === 0 ? `${i.code} has no follow-up period after the day of surgery, so it doesn't explain this denial.` : `${i.code} has a ${i.period}-day follow-up period, and this service was ${s.days === -1 ? "the day before" : `${s.days} days after`}. It's outside, so it doesn't explain this denial.`)
    : i.glob === "ZZZ" ? `${i.code} is an add-on code. Enter the main surgery it was billed with.`
    : i.glob === "MMM" ? `${i.code} is a maternity code, which has its own rules. Ask a coder.`
    : i.glob === "XXX" ? `${i.code} isn't a surgery with a follow-up period. Check for another one.`
    : i.glob === "YYY" ? `The payer sets the follow-up days for ${i.code}. Ask the payer.`
    : `${i.code} isn't in the CMS fee schedule. Check the code.`;
  async function check() {
    if (!cpt.trim() || !date) { setErr("Enter both the surgery's CPT and its date."); return; }
    setErr(""); setBusy(true);
    try { await onSurgery(cpt, date); } catch { setErr("Couldn't check it. Please try again."); }
    setBusy(false);
  }
  const release = s?.release || f.release;
  return (
    <Card title={ask ? "Earlier Surgery Follow-Up Check" : "CMS Fee Schedule Check"} aside={release && <span className="rounded border border-white/20 px-gutter-sm py-gutter-xs font-mono text-mono-sm text-on-surface-variant">CMS {release}</span>}
      sub={ask ? "Checks whether the denied service falls in the 10-day or 90-day global period of an earlier surgery. It updates without running the AI again." : undefined}>
      {f.neverPaid.length > 0 && <Callout tone="bad" icon="error"><p>Medicare never pays {list(f.neverPaid)} separately, and no modifier changes that.{medicare ? "" : " Other payers may treat it differently."}</p></Callout>}
      {f.wrongModifiers.map(w => <Callout key={w.code + w.modifier} tone="warn" icon="sell"><p>Modifier {w.modifier} is for {w.forVisits ? "visit codes" : "procedures"}, so it doesn't fit {w.code}. Ask a coder to check it.</p></Callout>)}
      {ask && <>
        <div className="flex flex-col gap-gutter-xs">
          <p className={`text-title-md ${clues.length ? "text-warning" : "text-cream"}`}>{clues.length ? "Check the earlier surgery" : "Did the patient have an earlier surgery?"}</p>
          <p>{clues.length ? `This claim has ${list(clues)}. The denial may be about that surgery, because its payment also covers normal follow-up care.` : "Payment for a surgery also covers normal follow-up care, for up to 90 days."}</p>
          <Row label="Search for">surgery codes 10004–69990 in the 90 days before the denied service. Enter what you find:</Row>
        </div>
        <div className="grid grid-cols-1 items-end gap-gutter-md sm:grid-cols-3">
          <label className="flex flex-col gap-gutter-xs text-label-sm text-on-surface-variant">Prior Surgery CPT
            <input type="text" placeholder="e.g. 27447" value={cpt} onChange={e => setCpt(e.target.value)} className="field" />
          </label>
          <label className="flex flex-col gap-gutter-xs text-label-sm text-on-surface-variant">Prior Surgery Date
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className="field" />
          </label>
          <button type="button" onClick={check} disabled={busy} className="btn-quiet"><Icon name="calculate" />{busy ? "Checking…" : "Check Global Days"}</button>
        </div>
        <p className="text-label-sm text-on-surface-variant">More than one surgery that day? Separate the codes with commas.</p>
        <div aria-live="polite" className="flex flex-col gap-gutter-md empty:hidden">
          {(err || problem) && <Callout tone="warn" icon="warning"><p>{err || problem}</p></Callout>}
          {!err && s?.items?.map(i => <Callout key={i.code} tone={i.inside === false ? "good" : "warn"} icon="schedule"><p className="tabular-nums">{verdictLine(i)}</p></Callout>)}
          {!err && clues.length > 0 && s?.items && !inside.length && s.items.every(i => i.inside === false) && <p>The claim still points to an earlier surgery, so check whether there was another one.</p>}
          {!err && inside.length > 0 && <>
            <Row label="Then">Open the surgery report and the note for the denied service.</Row>
            <div><Row label="Must show one of these" /><Bullets items={[
              "The service was for a different problem than the surgery (coders use 79 for a procedure, 24 for a visit)",
              "It was planned at the time of the surgery, or was a bigger procedure (58)",
              "The patient had to go back to the operating room for a problem (78)",
              "A doctor from a different group or specialty did it",
            ]} /></div>
            <Callout tone="warn" title="Next step"><p>{f.modifiers.length ? `Modifier ${f.modifiers.join(", ")} was entered. Ask a coder whether it matches the notes. If it does, appeal with both notes. If another modifier fits, send a corrected claim. If none fits, the denial is right.` : "If the notes show one of these, ask a coder which modifier fits and send a corrected claim. If they don't, the denial is right."}</p></Callout>
          </>}
          {!err && s?.items && <p className="text-label-sm text-on-surface-variant">Source: CMS physician fee schedule {s.release}.{medicare ? "" : " This payer can use different follow-up days."}</p>}
        </div>
      </>}
    </Card>
  );
}

// Who to confirm a bundling denial with when Medicare's rules aren't the payer's own. Original Medicare needs no line.
function bundlingConfirm(payerName) {
  const p = String(payerName || "").toLowerCase(), ask = "ask which code it was included in and which policy they used.";
  const plan = /advantage|\bma\b|\bmapd\b/.test(p);
  if (/medicare/.test(p) && !plan && !/aetna|cigna|united|uhc|humana|blue|bcbs|anthem|wellcare/.test(p)) return null;
  if (!p) return { who: "the payer", text: ask };
  // Aetna's lookup covers its commercial and Medicare plans, but not its Medicaid plans.
  if (/aetna/.test(p) && !/medicaid|better health/.test(p)) return { who: payerName, text: "check this code pair with the code edit lookup on Availity. Aetna uses the CMS edits and adds its own." };
  if (plan || /medicare|medicaid/.test(p)) return { who: payerName, text: ask };
  if (/bcbs|blue ?cross|blue ?shield/.test(p)) return /texas|\btx\b|bcbstx/.test(p)
    ? { who: "BCBS Texas", text: "check this code pair in Clear Claim Connection, its free online lookup. It doesn't show every edit." }
    : { who: payerName, text: `${ask} Rules differ between BCBS plans.` };
  if (/united ?health|\buhc\b/.test(p)) return { who: "UnitedHealthcare", text: "check its CCI Editing and Rebundling policies at uhcprovider.com." };
  if (/cigna/.test(p)) return { who: "Cigna", text: "check its Modifier 59 and Modifier 25 policies. Some code pairs need the notes sent with the claim." };
  return { who: payerName, text: ask };
}

// The notes that can show a bundled code was separate. Only some outcomes need them.
const notesFor = r => ["INCLUDED_CHECK_NOTES", "MODIFIER_ON_CLAIM"].includes(r.outcome) ? {
  search: `${[...new Set([r.code, ...r.with])].join(" and ")}, on the date of the denied service`,
  open: "Open every note for that date. Read the procedure or operative report, or the Assessment/Plan part of a visit note.",
  show: r.visit
    ? ["The visit dealt with more than the usual check before the procedure, such as a separate problem", "What was found and decided for that problem"]
    : ["A different body part, side or lesion", "Or a different time on the same day", "Or a different provider, if that provider bills separately"],
} : null;
export const bundlingRecords = check => (check?.results || []).map(r => ({ code: r.code, visit: r.visit, notes: notesFor(r) })).filter(x => x.notes);

export function BundlingRecords({ check, guides }) {
  const [have, setHave] = useState({});
  const records = bundlingRecords(check), tick = (code, on) => setHave(h => ({ ...h, [code]: on }));
  useGuide(guides, "bundling", {
    status: "ready", warnings: [], also: [],
    records: records.map(({ code, notes }) => ({ id: `bundling|${code}`, name: `Notes for the denied service, ${code}`, onlyIf: "", search: notes.search, open: notes.open, shows: notes.show, either: true, have: !!have[code], tick: on => tick(code, on) })),
    next: { tone: "info", title: "You have the notes", text: [...new Set(check.results.filter(r => notesFor(r)).map(r => view(r).next))].join(" ") },
  });
  return (
    <>
      <p className="self-end text-label-sm tabular-nums text-primary" aria-live="polite">{records.filter(x => have[x.code]).length} of {records.length} records gathered</p>
      {records.map(({ code, notes }) => (
        <RecordCard key={code} id={`bundling|${code}`} name={`Notes for the denied service, ${code}`} badge="Required" checked={!!have[code]} onChange={on => tick(code, on)} search={notes.search} open={notes.open} shows={notes.show} />
      ))}
    </>
  );
}

// What one bundling result means and what to do next. Shown on the card and read out by voice.
export function view(r) {
  if (r.outcome === "INCLUDED_NO_MODIFIER") return { tone: "bad", head: `${r.code} is included in ${list(r.with)}. No modifier can separate them.`,
    next: "The denial is most likely right, so an appeal is unlikely to work. Check that both codes were billed correctly. If they were, follow your write-off process. Don't bill the patient for it unless your supervisor confirms it's allowed." };
  if (r.outcome === "INCLUDED_CHECK_NOTES") return { tone: "warn", head: `${r.code} is included in ${list(r.with)}, unless the notes show it was separate.`,
    next: "If the notes clearly show it, ask a coder which modifier fits and send a corrected claim. If they don't, the denial is right. Never add a modifier only to get paid." };
  if (r.outcome === "MODIFIER_ON_CLAIM") return { tone: "good", head: `${r.code} is normally included in ${list(r.with)}, but modifier ${r.modifiers.join(", ")} was entered.`,
    next: "Check that the modifier was on the claim that was sent. If it was and the notes support it, appeal with those notes. If it wasn't on the claim, ask a coder about a corrected claim." };
  if (r.outcome === "OTHER_CODE_INCLUDED") return { tone: "good", head: `${list(r.with)} is included in ${r.code}, not the other way around.`,
    next: "The payer may have denied the wrong code. Check which code was paid on the EOB, then ask the payer to reprocess the claim. Only one of the two is normally paid." };
  return { tone: "warn", head: `CMS has no bundling edit between ${r.code} and the other codes you entered.`,
    next: "Check for an earlier surgery. If that isn't the reason, ask the payer which code or service it was included in." };
}

function Tile({ label, denied, mono, children }) {
  return (
    <div className={`flex flex-col gap-gutter-xs rounded border p-gutter-md ${denied ? "border-danger/50" : "border-white/20"}`}>
      <span className="text-label-sm text-on-surface-variant">{label}</span>
      <span className={`${mono ? "font-mono text-mono-md" : "text-body-md"} ${denied ? "text-on-danger-container" : "text-cream"}`}>{children}</span>
    </div>
  );
}

// CMS bundling result: is the denied code included in another one, and what should the biller do next?
export function BundlingCard({ check, payerName, followUp, onShowRecords }) {
  const [copied, setCopied] = useState("");
  const title = "CMS NCCI Procedure-to-Procedure Check", sub = "Looked up in the CMS practitioner edits, not by the AI";
  const problem = {
    NO_OTHER_CODE: "Add the other codes billed on the same day, then run it again. The tool needs them to see which code this one was included in.",
    NO_CPT: "No valid CPT code was found on the denied line.",
    NOT_LOADED: "The CMS bundling edits aren't loaded yet, so this answer comes from the AI only. Check the pair on the CMS page.",
    NOT_CONFIGURED: "The CMS bundling edits can't be reached because the Supabase URL or key is missing in Vercel. This answer comes from the AI only.",
    LOOKUP_FAILED: "The CMS bundling edits couldn't be read this time, so this answer comes from the AI only. Try again in a minute.",
  }[check.issue];
  if (problem) return <Card title={title}><Callout tone="warn" icon="warning"><p>{problem}</p></Callout></Card>;

  const confirm = bundlingConfirm(payerName);
  const views = check.results.map(r => ({ r, v: view(r), notes: notesFor(r) }));
  const source = `CMS NCCI practitioner edits ${check.version}, checked for ${check.dateGiven ? check.date : `today (${check.date})`}`;
  async function copy() {
    const text = views.map(({ r, v, notes }) => [`Bundling check: CPT ${r.code}`, v.head, r.reason ? `CMS reason: ${r.reason}` : "", indicator(r) ? `CMS modifier indicator: ${indicator(r)}` : "",
      ...(notes ? [`Search for: ${notes.search}`, `Then: ${notes.open}`, `Must show: ${notes.show.join("; ")}`] : []), `Next step: ${v.next}`].filter(Boolean).join("\n")).join("\n\n")
      + (followUp?.surgery?.items || []).map(i => `\n\nEarlier surgery ${i.code} on ${followUp.surgery.date}: ${i.inside === true ? `inside its ${i.period}-day follow-up period. Included unless the notes show an exception.` : i.inside === false ? "doesn't explain this denial." : "follow-up days not confirmed."}`).join("")
      + (confirm ? `\n\nConfirm with ${confirm.who}: ${confirm.text}` : "");
    try { await navigator.clipboard.writeText(`${text}\n\nSource: ${source}`); setCopied("Copied"); } catch { setCopied("Copy failed"); }
    setTimeout(() => setCopied(""), 2000);
  }
  return (
    <Card title={title} sub={sub} aside={<button type="button" onClick={copy} className="btn-quiet"><Icon name="content_copy" /><span aria-live="polite">{copied || "Copy"}</span></button>}>
      {!check.dateGiven && <Callout tone="warn" icon="schedule"><p>No date of service was entered, so this uses today's edits. For an older claim, enter the date and run it again.</p></Callout>}
      {views.map(({ r, v, notes }, i) => {
        const swapped = r.outcome === "OTHER_CODE_INCLUDED", edit = r.outcome !== "NO_EDIT";
        return (
          <section key={r.code} className={`flex flex-col gap-gutter-md ${i ? "border-t border-white/15 pt-gutter-lg" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
              <p className={`min-w-0 flex-1 text-title-md ${TEXT[v.tone]}`}>{v.head}</p>
              {edit && indicator(r) && <Pill tone="info">{r.indicator === "0" ? "Indicator 0 · No modifier allowed" : "Indicator 1 · Modifier allowed"}</Pill>}
            </div>
            {edit && (
              <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-3">
                <Tile mono denied={swapped} label={`Column 1 (comprehensive)${swapped ? ", denied" : ""}`}>{swapped ? r.code : r.with.join(", ")}</Tile>
                <Tile mono denied={!swapped} label={`Column 2 (included)${swapped ? "" : ", denied"}`}>{swapped ? r.with.join(", ") : r.code}</Tile>
                <Tile label="CMS edit reason">{r.reason || "Not stated"}{r.modifiers.length > 0 && <span className="mt-gutter-xs block text-body-sm text-success">Modifier {r.modifiers.join(", ")} entered</span>}</Tile>
              </div>
            )}
            {r.ended.map(e => <p key={e.other + e.to} className="text-on-surface-variant">CMS lists an edit with {e.other} from {e.from}{e.to ? ` to ${e.to}` : ""}, but it wasn't active on this date.</p>)}
            <Callout tone={v.tone} title="Next step">
              <p>{v.next}</p>
              {notes && <button type="button" onClick={onShowRecords} className="self-start rounded font-semibold text-primary hover:underline">See which notes to pull</button>}
            </Callout>
          </section>
        );
      })}
      {confirm && <Row label={`Confirm with ${confirm.who}`}>{confirm.text} <span className="text-on-surface-variant">This result uses Medicare's rules, and this payer can have its own.</span></Row>}
      <p className="text-label-sm text-on-surface-variant">Source: {source}. CPT is a trademark of the American Medical Association.</p>
    </Card>
  );
}
