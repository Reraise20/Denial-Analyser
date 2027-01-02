import { Bullets, Callout, Card, Disclosure, ExternalLink, Pill, TEXT } from "./ui";

// Medicare screening services follow national rules, not only the local LCD. Any specialty gets the
// general card; colonoscopy has its own because its billing rules are built in.
export function ScreeningCard({ screening }) {
  const { dx, highRisk, lines } = screening;
  if (screening.service === "GENERAL") return (
    <Card icon="warning" title="Screening diagnosis on this claim">
      <p>{dx.join(", ")} {dx.length > 1 ? "are screening diagnoses" : "is a screening diagnosis"}, and no covered diagnosis was found for {lines.map(l => l.cpt).join(", ")}. Medicare covers screenings under national rules, so the local policy may not settle this denial.</p>
      <Bullets items={[
        "Is this service a Medicare-covered screening, and does the patient meet its age or risk rules?",
        "Has enough time passed since the last one?",
        "Was the screening code billed, not the diagnostic code? Many screenings have their own code.",
        "If symptoms or a known condition prompted it, it's diagnostic: the documented reason should be coded instead.",
      ]} />
      <p className="text-body-sm text-on-surface-variant">Code only what the chart supports. Check the national coverage determination (NCD) and Medicare's preventive services list.</p>
    </Card>
  );
  return (
    <Card icon="warning" title="This looks like a screening colonoscopy">
      <p>{dx.join(", ")} {dx.length > 1 ? "are" : "is"} for screening or cancer risk. A diagnostic colonoscopy LCD doesn't decide screening claims, so a missing diagnosis there doesn't settle this denial. Medicare's national screening rules apply.</p>
      {lines.map(l => (
        <p key={l.cpt} className="font-semibold text-cream">
          {["G0105", "G0121"].includes(l.cpt)
            ? `${l.cpt}: this is the right type of code for a screening with no procedure. Check the frequency limit first.`
            : ["45378", "44388"].includes(l.cpt)
              ? `${l.cpt}: if this was a completed screening with no biopsy or removal, Medicare expects ${highRisk ? "G0105 (high risk)" : "G0121 (average risk) or G0105 (high risk)"} instead.`
              : l.hasPT
                ? `${l.cpt}: modifier PT is already on the line. Check the frequency limit and the diagnosis order.`
                : `${l.cpt}: modifier PT is missing. If the screening turned into this procedure, correct the claim to add PT. An appeal with records usually isn't the first step.`}
        </p>
      ))}
      <p className="text-title-md text-cream">Check in the chart and claim</p>
      <Bullets items={[
        "It was ordered as a screening. If symptoms prompted it, it's diagnostic: the documented symptom or condition should be coded instead.",
        "Z12.11 is listed first for a screening, followed by the finding if the chart documents one.",
        "Date of the last screening: every 24 months for high risk, every 120 months for average risk, or 48 months after a flexible sigmoidoscopy.",
        "If it followed a positive stool test, the frequency limit may not apply. Check Medicare's modifier KX rule.",
      ]} />
      <p className="text-body-sm text-on-surface-variant">Code only what the chart supports. Rules: Medicare NCD 210.3 and your MAC's screening guidance.</p>
    </Card>
  );
}

const ISSUE = c => ({
  NO_PAYER:       "CMS lookup not run: no payer entered. Type the payer with its state, e.g. Medicare of Georgia.",
  NOT_MEDICARE:   "CMS lookup not run: this payer isn't recognized as Medicare, and LCDs/NCDs don't bind other payers. If it is a Medicare plan, include the word Medicare and the state.",
  NO_STATE:       "CMS lookup not run: no state found in the payer name. LCDs vary by state, so type e.g. Medicare of Georgia.",
  NO_CPT:         "CMS lookup not run: no valid CPT/HCPCS code found on the denied line.",
  NOT_CONFIGURED: "CMS lookup not run: the Supabase URL or key is missing from this deployment's environment variables.",
  LOOKUP_FAILED:  "CMS lookup failed: the coverage database returned an error. Check the server logs for coverage_lookup.",
  ONLY_OTHER_MAC: `CMS lookup ran, but found no policy from this state's MAC (${c.stateMac}) for these codes. This does not mean the service is covered or non-covered.`,
  NO_MATCH:       `CMS lookup ran, but found no policy data for CPT ${c.cpt}${c.icd10 ? ` with ICD-10 ${c.icd10}` : ""} in ${c.state}. This does not mean the service is covered or non-covered.`,
}[c.issue]);

function Match({ m }) {
  const q = m.match_quality, dx = m.icd10 ? `ICD-10 ${m.icd10}` : "No diagnosis entered, so coverage";
  const [tone, label, text] = m.icd_status === "COVERED" ? ["good", "Covered", `${dx} supports medical necessity for CPT ${m.cpt}`]
    : m.icd_status === "NONCOVERED" ? ["bad", "Non-covered", `${dx} does NOT support medical necessity for CPT ${m.cpt}`]
    : q === "DIFFERENT_GROUP" ? ["warn", "Different group", `${dx} appears in this article but under a different procedure group — it does not establish coverage for CPT ${m.cpt}`]
    : ["neutral", "Not linked", `${dx} is not linked to CPT ${m.cpt} in this policy`];
  const note = q === "GROUP" ? "Confirmed in the same coverage group" : q === "DIFFERENT_GROUP" ? "Listed under a different procedure group" : !["COVERED", "NONCOVERED"].includes(m.icd_status) ? (m.icd10 ? "This diagnosis is not listed in the article" : "Enter an ICD-10 code to check coverage") : "Co-listed only — group structure unavailable, verify";
  return (
    <div className="flex flex-col gap-gutter-xs border-t border-white/15 pt-gutter-md text-body-sm">
      <div className="flex flex-wrap items-center gap-gutter-sm">
        <Pill tone={tone}>{label}</Pill>
        {m.url ? <ExternalLink href={m.url} className="font-semibold text-primary hover:underline">{m.doc_type} {m.display_id}</ExternalLink> : <span className="font-semibold text-cream">{m.doc_type} {m.display_id}</span>}
      </div>
      <p>{m.title}</p>
      <p className={TEXT[tone]}>{text}</p>
      <p className="text-on-surface-variant">{note}. Contractor: {m.contractor || "unknown — check it matches the MAC on the remittance"}</p>
    </div>
  );
}

// CMS coverage data (LCD/NCD) for a medical necessity denial.
export function CoverageCard({ c }) {
  const matches = c.matches || [], sync = c.sync, stale = !sync || sync.ageDays > 14;
  const when = sync ? new Date(sync.lastSyncAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;
  const other = c.otherContractors?.length > 0 && <p className="text-body-sm text-warning">Not used, from a different MAC (don't cite): {c.otherContractors.map(o => `${o.display_id} (${o.contractor})`).join("; ")}</p>;
  return (
    <Card icon="verified" title={`CMS Coverage Check${c.state ? ` — ${c.state}` : ""}`} sub="Looked up in the CMS coverage database, not by the AI">
      {c.isMedicareAdvantage && <Callout tone="warn" icon="warning"><p>Medicare Advantage plan — any LCD/NCD shown is a strong reference, not a binding rule (MA plans may set their own policy).</p></Callout>}
      {c.issue && <Callout tone="warn" icon="warning"><p>{ISSUE(c)}</p></Callout>}
      {[...new Set(matches.map(m => m.cpt))].map(cpt => {
        const good = [...new Set(matches.filter(m => m.cpt === cpt && m.icd_status === "COVERED" && m.match_quality === "GROUP").map(m => m.icd10))];
        return <p key={cpt} className={`text-title-md ${good.length ? "text-success" : "text-warning"}`}>{good.length ? `CPT ${cpt}: supported by ${good.join(", ")}. Confirm it was linked to this line on the claim.` : `CPT ${cpt}: no entered diagnosis is confirmed as covered.`}</p>;
      })}
      {[["unmatched", "No policy data found for"], ["failed", "Lookup failed for"], ["skipped", "Too many codes, not checked"]].map(([k, label]) =>
        !c.issue && c[k]?.length > 0 && <p key={k} className="text-body-sm text-on-surface-variant">{label}: {c[k].map(p => p.icd10 ? `${p.cpt} + ${p.icd10}` : p.cpt).join("; ")}</p>)}
      {matches.length > 0
        ? <Disclosure title="Policy details" note={[...new Set(matches.map(m => m.contractor ? `${m.display_id}, ${m.contractor}` : m.display_id))].join("; ")}>
            {[...matches].sort((x, y) => (y.icd_status === "COVERED") - (x.icd_status === "COVERED")).map((m, i) => <Match key={i} m={m} />)}
            {other}
          </Disclosure>
        : other}
      {(matches.length > 0 || ["NO_MATCH", "ONLY_OTHER_MAC"].includes(c.issue)) && (
        <p className={`text-label-sm ${stale ? "text-warning" : "text-on-surface-variant"}`}>
          {stale
            ? `${sync ? `CMS data last synced ${when} (${sync.ageDays} days ago)` : "CMS sync date unknown"}. Policies may have changed: confirm on the CMS page before acting.`
            : `Source: CMS Medicare Coverage Database, synced ${when}. Verify against current CMS coverage.`}
        </p>
      )}
    </Card>
  );
}
