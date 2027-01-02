import { BOX, Callout, Card, Disclosure, ExternalLink, Icon, Pill, TEXT } from "./ui";

const MCD = "https://www.cms.gov/medicare-coverage-database/search.aspx?contractStatus=active";
const NCCI = "https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits";

// Folds the general AI sections away when the CMS sections above should lead.
export function Fold({ on, note = "not from the policy", children }) {
  if (!on) return <>{children}</>;
  return <div className="flex flex-col gap-gutter-lg"><div className="glass-panel p-gutter-lg"><Disclosure title="AI analysis and general guidance" note={note}>{children}</Disclosure></div></div>;
}

// One list from the AI, with a lookup link where a line mentions NCCI or an LCD.
function Section({ icon, title, items, tone, note }) {
  if (!items?.length) return null;
  return (
    <Card icon={icon} title={title}>
      <ul className="flex flex-col gap-gutter-md">
        {items.map((item, i) => {
          const cpts = [...new Set(item.match(/\b\d{5}\b/g) || [])];
          const ncci = /ncci/i.test(item), lcd = /\b(lcd|ncd|local coverage|national coverage|coverage determination)\b/i.test(item);
          return (
            <li key={i} className="flex gap-gutter-sm">
              <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current ${TEXT[tone]}`} aria-hidden="true" />
              <div className="flex min-w-0 flex-col gap-gutter-xs">
                <span>{item}</span>
                {(ncci || lcd) && (
                  <span className="flex flex-wrap gap-x-gutter-lg gap-y-gutter-xs text-label-sm">
                    {ncci && <ExternalLink href={cpts.length ? `https://www.google.com/search?q=${encodeURIComponent(`NCCI edit ${cpts.slice(0, 2).join(" ")}`)}` : `${NCCI}/medicare-ncci-tools`}>
                      {cpts.length >= 2 ? `Look up NCCI edit: ${cpts[0]} vs ${cpts[1]}` : cpts.length ? `Look up NCCI edits for ${cpts[0]}` : "Verify in CMS NCCI edit tables"}</ExternalLink>}
                    {lcd && <ExternalLink href={cpts.length ? `https://www.cms.gov/medicare-coverage-database/search.aspx?keyword=${cpts[0]}&keywordType=code&contractStatus=active&DocType=1&s=50&b=10&page=1` : MCD}>
                      {cpts.length ? `Look up LCD/NCD for CPT ${cpts[0]}` : "Search the CMS LCD/NCD database"}</ExternalLink>}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {note && <p className="border-t border-white/15 pt-gutter-sm text-body-sm text-on-surface-variant">{note}</p>}
    </Card>
  );
}

// Which quarterly NCCI cycle the AI's source reflects.
function NcciCurrency({ c }) {
  const [tone, title, text] = {
    current:  ["good", "Source reflects the current NCCI cycle", `The NCCI source the AI cited is on the ${c.sourceLabel || c.currentLabel} cycle — current as of today (${c.currentLabel}, ${c.currentWindow}).`],
    outdated: ["warn", "Source may reference an older NCCI cycle", `The cited source appears to reference ${c.sourceLabel}. The current cycle is ${c.currentLabel} (${c.currentWindow}). Re-verify this CPT pair against the current NCCI edit file before acting.`],
    ahead:    ["info", "Source references a later NCCI cycle", `The cited source references ${c.sourceLabel}, ahead of the current ${c.currentLabel} cycle (${c.currentWindow}). Confirm the effective date applies to your date of service.`],
    unknown:  ["neutral", "NCCI cycle not stated on the cited source", `The cited source did not state which NCCI cycle it reflects. The current cycle is ${c.currentLabel} (${c.currentWindow}) — verify this CPT pair against the current NCCI edit file.`],
  }[c.status] || [];
  if (!tone) return null;
  return (
    <Card title="NCCI edit currency" aside={<div className="flex flex-wrap gap-gutter-xs"><Pill tone={tone}>Current: {c.currentLabel}</Pill>{c.sourceLabel && <Pill>Source: {c.sourceLabel}</Pill>}</div>}>
      <Callout tone={tone} title={title}><p>{text}</p></Callout>
    </Card>
  );
}

// The LCD/NCD the AI named, checked against the CMS data.
function PolicyReference({ p, check, grounded }) {
  const [tone, label] = {
    VERIFIED: ["good", "Active in CMS data"], INACTIVE: ["bad", `Not active — ${check?.docStatus}`],
    STATUS_UNKNOWN: ["warn", "In CMS data — status unconfirmed"], NOT_FOUND: ["bad", "Not found in CMS data — unverified"],
  }[check?.status] || (grounded ? ["info", "Found via live search"] : ["warn", "Verify article number"]);
  return (
    <Card title={`Governing ${p.type} policy`} aside={<Pill tone={tone}>{label}</Pill>}>
      {(p.articleNumber || p.title) && <p className="text-title-md text-cream">{p.articleNumber && <span className="font-mono">{p.articleNumber}</span>}{p.articleNumber && p.title ? " — " : ""}{p.title}</p>}
      {check?.status === "INACTIVE" && <Callout tone="bad" icon="error"><p>This policy is listed as "{check.docStatus}" in the CMS data. Do not cite it as current policy. Find the version in effect on the date of service.</p></Callout>}
      {check?.status === "NOT_FOUND" && <Callout tone="bad" icon="error"><p>This article number was not found in the CMS coverage database — it may be inaccurate or fabricated by the AI. Do not cite it in an appeal without confirming it directly on CMS.</p></Callout>}
      {p.summary && <p>{p.summary}</p>}
      <div className="flex flex-wrap gap-gutter-sm">
        {p.url && <ExternalLink href={p.url} className="btn-quiet"><Icon name="open_in_new" />View {p.articleNumber || p.type} on CMS</ExternalLink>}
        <ExternalLink href={MCD} className="btn-quiet">Browse active LCDs/NCDs</ExternalLink>
      </div>
    </Card>
  );
}

export function CodeMeaning({ code, children }) {
  return <Card icon="help" title={`What ${code} means`}><p>{children}</p></Card>;
}

export function SourcesCard({ sources }) {
  return (
    <Card icon="link" title="Sources used by the AI" sub="Verify these yourself before you act.">
      <div className="flex flex-col gap-gutter-sm">
        {sources.map((s, i) => (
          <ExternalLink key={i} href={s.url} className="flex min-w-0 flex-col rounded border border-white/20 px-gutter-md py-gutter-sm transition-colors hover:border-primary">
            <span className="truncate text-label-lg text-primary">{s.title}</span>
            <span className="truncate text-label-sm text-on-surface-variant">{s.url}</span>
          </ExternalLink>
        ))}
      </div>
    </Card>
  );
}

// Everything the AI wrote about this denial, apart from the headline.
export function AiSections({ ai, isTrue, isFalse, isUncertain }) {
  const modifier = [].concat(ai.modifierGuidance).filter(x => x && typeof x === "string" && !["null", "none", "n/a", "na"].includes(x.trim().toLowerCase()));
  return (
    <>
      {ai.ncciCurrency && <NcciCurrency c={ai.ncciCurrency} />}
      {ai.lcdNcdReference?.type && ai.lcdNcdReference.type !== "NONE" && <PolicyReference p={ai.lcdNcdReference} check={ai.lcdVerification} grounded={ai.wasGrounded} />}
      {isTrue && <Section icon="error" title="Why this denial is valid" tone="bad" items={ai.whyTrueDenial} />}
      {isFalse && <Section icon="check_circle" title="Why this denial is incorrect" tone="good" items={ai.whyFalseDenial} />}
      {isFalse && <Section icon="warning" title="What the payer may cite" tone="warn" items={ai.whyTrueDenial} />}
      {isTrue && <Section icon="lightbulb" title="Potentially disputable" tone="info" items={ai.whyFalseDenial} />}
      {isUncertain && <Section icon="gavel" title="Factors supporting the denial" tone="warn" items={ai.whyTrueDenial} note="Cannot confirm without payer-specific contract terms or clinical documentation." />}
      {isUncertain && <Section icon="lightbulb" title="Factors supporting a dispute" tone="neutral" items={ai.whyFalseDenial} note="Review against your provider agreement and the actual remittance before acting." />}
      <Section icon="error" title="Billing errors identified" tone="bad" items={ai.billingErrors} note="These are the likely root cause of the denial." />
      <Section icon="sell" title="Modifier analysis" tone="info" items={modifier} />
      <Section icon="build" title={isUncertain ? "What to do next" : "How to correct and resubmit"} tone="info" items={ai.correctiveActions} />
      <Section icon="gavel" title={isFalse ? "Steps to appeal and get paid" : "Appeal steps (if disputing)"} tone={isFalse ? "good" : "info"} items={ai.appealSteps} />
      {(ai.timingAdvice || ai.escalationPath) && (
        <div className="grid grid-cols-1 items-start gap-gutter-lg md:grid-cols-2">
          {ai.timingAdvice && <Card icon="schedule" title="Timing and deadline" sub="Verify with the payer"><p>{ai.timingAdvice}</p></Card>}
          {ai.escalationPath && <Card icon="trending_up" title="Escalation path" sub="Verify with the payer"><p>{ai.escalationPath}</p></Card>}
        </div>
      )}
      <Section icon="shield" title="Prevention tips" tone="good" items={ai.preventionTips} />
    </>
  );
}

// Official pages to check the answer against. Which ones show depends on the kind of denial.
export function OfficialSources({ bundling, category }) {
  const links = [
    bundling && ["CMS NCCI edit tables", "Verify exact CPT code pair bundling edits", NCCI],
    category === "Medical Necessity" && ["CMS LCD/NCD database", "Look up Local and National Coverage Determinations", `${MCD}&DocType=1`],
    category === "Auth/Referral" && ["CMS prior authorization guidelines", "Medicare prior auth requirements by service", "https://www.cms.gov/medicare/prior-authorization-and-pre-claim-review-initiatives"],
    category === "Timely Filing" && ["CMS timely filing guidelines", "Medicare Claims Processing Manual, Chapter 1", "https://www.cms.gov/regulations-and-guidance/guidance/manuals/downloads/clm104c01.pdf"],
    ["CMS coverage database", "Search active LCD, NCD and Article policies", MCD],
    ["NCCI tools and edit files", "Download quarterly NCCI PTP and MUE tables", `${NCCI}/medicare-ncci-tools`],
  ].filter(Boolean);
  return (
    <Card icon="verified" title="Verify against official sources">
      <div className="grid grid-cols-1 gap-gutter-sm sm:grid-cols-2">
        {links.map(([title, sub, href]) => (
          <ExternalLink key={title} href={href} className={`flex flex-col rounded border p-gutter-md transition-colors hover:border-primary ${BOX.neutral}`}>
            <span className="text-label-lg text-primary">{title}</span>
            <span className="text-label-sm text-on-surface-variant">{sub}</span>
          </ExternalLink>
        ))}
      </div>
    </Card>
  );
}
