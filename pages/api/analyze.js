import { checkBundling, bundlingBlock } from "./bundling";
import { checkFollowUp, followUpBlock, decide } from "./followup";

// ── CMS coverage lookup helpers (medical-necessity / LCD-NCD denials) ──
const US_STATES = {
  AL:"alabama",AK:"alaska",AZ:"arizona",AR:"arkansas",CA:"california",CO:"colorado",CT:"connecticut",
  DE:"delaware",DC:"district of columbia",FL:"florida",GA:"georgia",HI:"hawaii",ID:"idaho",IL:"illinois",
  IN:"indiana",IA:"iowa",KS:"kansas",KY:"kentucky",LA:"louisiana",ME:"maine",MD:"maryland",MA:"massachusetts",
  MI:"michigan",MN:"minnesota",MS:"mississippi",MO:"missouri",MT:"montana",NE:"nebraska",NV:"nevada",
  NH:"new hampshire",NJ:"new jersey",NM:"new mexico",NY:"new york",NC:"north carolina",ND:"north dakota",
  OH:"ohio",OK:"oklahoma",OR:"oregon",PA:"pennsylvania",RI:"rhode island",SC:"south carolina",
  SD:"south dakota",TN:"tennessee",TX:"texas",UT:"utah",VT:"vermont",VA:"virginia",WA:"washington",
  WV:"west virginia",WI:"wisconsin",WY:"wyoming",PR:"puerto rico",
};

// State abbreviations that are also ordinary words or billing shorthand.
const WORDLIKE_ABBR = new Set(["IN","OR","ME","HI","OK","OH","LA","DE","CO","ID","PA","AL"]);

function resolveState(payerName) {
  const p = payerName.toLowerCase();
  if (/\bwashington,?\s+d\.?\s?c\b/.test(p)) return "district of columbia";
  // Longest name first, whole words only, so "west virginia" never resolves to "virginia".
  const names = Object.values(US_STATES).sort((a, b) => b.length - a.length);
  const byName = names.find(n => new RegExp(`\\b${n}\\b`).test(p));
  if (byName) return byName;
  const tokens = payerName.split(/[^A-Za-z]+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const ab = tokens[i].toUpperCase();
    if (!US_STATES[ab] || ab === "MA") continue; // "MA" usually means Medicare Advantage
    if (WORDLIKE_ABBR.has(ab) && (tokens[i] !== ab || i !== tokens.length - 1)) continue;
    return US_STATES[ab];
  }
  return null;
}

// Read the state and Medicare type off a free-text payer name.
// LCD/NCD data is only applied when the payer is identifiably Medicare: a bare "Aetna" or
// "BCBS of Georgia" is NOT, and neither is Medicaid.
function resolvePayerJurisdiction(payerName) {
  const raw = String(payerName || "").trim();
  const p = raw.toLowerCase();
  if (!p) return { state: null, isMedicare: false, isMedicareAdvantage: false, isRailroad: false };
  const isRailroad = /\brailroad\b/.test(p);
  const saysMedicare = /\bmedicare\b/.test(p) || isRailroad || /\b(palmetto gba|novitas|noridian|first coast|national government services|ngs|cgs)\b/.test(p);
  const isSupplement = /\b(supplement|supplemental|medigap)\b/.test(p); // follows Original Medicare rules
  const isMedicareAdvantage = !isSupplement && !isRailroad && (
    /\bmedicare\s+(advantage|ma|part c|hmo|ppo)\b/.test(p) ||
    /\b(devoted|humana gold|humanachoice)\b/.test(p) ||
    (saysMedicare && /\b(advantage|part c|hmo|ppo|humana|aetna|cigna|healthspring|wellcare|elevance|anthem|bcbs|blue\s*cross|uhc|aarp|united\s*health\s*care|united\s*health)\b/.test(p))
  );
  return { state: resolveState(raw), isMedicare: saysMedicare || isMedicareAdvantage, isMedicareAdvantage, isRailroad };
}

const MAX_COVERAGE_LOOKUPS = 40;

// Every CPT/HCPCS code on the denied lines, de-duplicated (covers 45380, J1234, 0275T, 0001U).
function allCpts(deniedStr) {
  const text = String(deniedStr || "").toUpperCase().replace(/\[[^\]]*\]/g, " ");
  return [...new Set(text.match(/\b(?:[A-Z]\d{4}|\d{4}[A-Z0-9])\b/g) || [])];
}

// Every ICD-10 code in a string, in dotted form (K921 -> K92.1), de-duplicated.
function allIcds(str) {
  const found = String(str || "").toUpperCase().match(/\b[A-Z]\d[0-9A-Z](?:\.?[0-9A-Z]{1,4})?\b/g) || [];
  return [...new Set(found.map(c => {
    const bare = c.replace(".", "");
    return bare.length > 3 ? `${bare.slice(0, 3)}.${bare.slice(3)}` : bare;
  }))];
}

// Diagnoses typed on the denied CPT line ("45380-59 [K92.1]") plus the ICD-10 field, de-duplicated.
function mergeDiagnoses(deniedStr, icdField) {
  const fromLines = [...String(deniedStr || "").matchAll(/\[([^\]]+)\]/g)].map(m => m[1]);
  const all = [...fromLines, ...String(icdField || "").split(/[,;\s]+/)].map(c => c.trim().toUpperCase()).filter(Boolean);
  return [...new Set(all)].join(", ") || null;
}

// Existing in the CMS table is not enough: a retired policy must never show as verified.
function classifyDocStatus(status) {
  const s = String(status || "").trim().toLowerCase();
  if (/retired|withdrawn|superseded|replaced|proposed|draft|inactive/.test(s)) return "INACTIVE";
  if (/\b(active|final|effective)\b/.test(s) || s === "a") return "VERIFIED";
  return "STATUS_UNKNOWN";
}

// Fail-soft: never throws. Returns { rows, issue }; `issue` says why there are no rows,
// so the UI can explain a missing CMS result instead of silently hiding the card.
async function coverageLookup(state, cpt, icd10) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return { rows: null, issue: "NOT_CONFIGURED" };
  try {
    const res = await fetch(`${url}/rest/v1/rpc/coverage_lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ p_state: state, p_cpt: cpt, p_icd10: icd10 || "" }),
    });
    if (!res.ok) {
      console.error("coverage_lookup failed:", res.status, await res.text());
      return { rows: null, issue: "LOOKUP_FAILED" };
    }
    const rows = await res.json();
    return Array.isArray(rows) && rows.length ? { rows, issue: null } : { rows: null, issue: "NO_MATCH" };
  } catch (e) {
    console.error("coverage_lookup error:", e);
    return { rows: null, issue: "LOOKUP_FAILED" };
  }
}

// Part B MAC for each state. A policy only applies if it comes from the MAC that processes the
// claim; some MACs also list institutional policies in states where they are not the Part B MAC.
// Checked against CMS MAC jurisdiction lists, Dec 2026. Update when CMS re-awards a jurisdiction.
const STATE_MACS = [
  ["Noridian", /noridian/i, ["california","hawaii","nevada","alaska","arizona","idaho","montana","north dakota","oregon","south dakota","utah","washington","wyoming"]],
  ["WPS", /\bwps\b|wisconsin physicians/i, ["iowa","kansas","missouri","nebraska","indiana","michigan"]],
  ["Wellpoint Federal (formerly NGS)", /wellpoint federal|national government services|\bngs\b/i, ["illinois","minnesota","wisconsin","connecticut","maine","massachusetts","new hampshire","new york","rhode island","vermont"]],
  // Virginia is Palmetto, except Arlington, Fairfax and Alexandria, which are Novitas.
  ["Novitas", /novitas/i, ["arkansas","colorado","louisiana","mississippi","new mexico","oklahoma","texas","delaware","district of columbia","maryland","new jersey","pennsylvania","virginia"]],
  ["Palmetto GBA", /palmetto/i, ["alabama","georgia","tennessee","north carolina","south carolina","virginia","west virginia"]],
  ["First Coast", /first coast/i, ["florida","puerto rico"]],
  ["CGS", /\bcgs\b/i, ["kentucky","ohio"]],
];
function macsForState(state, isRailroad) {
  // Railroad Medicare is handled by Palmetto GBA in every state.
  return isRailroad ? STATE_MACS.filter(m => m[0] === "Palmetto GBA") : STATE_MACS.filter(m => m[2].includes(state));
}

// display_id -> contractor name. Fail-soft: returns {} so rows show as "contractor unknown".
async function fetchContractors(displayIds) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  const ids = [...new Set(displayIds)].filter(id => /^[A-Z]*\d+$/i.test(id || ""));
  if (!url || !key || !ids.length) return {};
  const get = async path => {
    const res = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!res.ok) throw new Error(`contractor lookup ${res.status}`);
    return res.json();
  };
  try {
    const docs = await get(`coverage_documents?display_id=in.(${ids.join(",")})&status=eq.A&select=display_id,doc_type,doc_id,doc_version`);
    const out = {};
    await Promise.all(docs.map(async d => {
      const j = await get(`coverage_jurisdictions?doc_type=eq.${encodeURIComponent(d.doc_type)}&doc_id=eq.${encodeURIComponent(d.doc_id)}&doc_version=eq.${encodeURIComponent(d.doc_version)}&select=contractor_name&limit=1`);
      const name = String(j[0]?.contractor_name || "").replace(/<br\s*\/?>/gi, " ").split("(MAC")[0].replace(/\s+/g, " ").trim();
      if (name) out[d.display_id] = name;
    }));
    return out;
  } catch (e) {
    console.error("fetchContractors:", e);
    return {};
  }
}

// When the CMS data was last synced, so the card can show its real age. Fail-soft.
async function fetchSyncInfo() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/coverage_sync_meta?id=eq.1&select=last_sync_at`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    const at = res.ok ? Date.parse((await res.json())[0]?.last_sync_at) : NaN;
    return Number.isFinite(at) ? { lastSyncAt: new Date(at).toISOString(), ageDays: Math.floor((Date.now() - at) / 86400000) } : null;
  } catch { return null; }
}

// Keep only policies from the state's own MAC. Policies from other MACs are listed separately
// and never support a verdict. Rows with an unknown contractor are kept and labelled.
async function applyMacFilter(lookup, state, isRailroad) {
  if (!lookup.matches.length) return lookup;
  const macs = macsForState(state, isRailroad);
  const names = await fetchContractors(lookup.matches.map(m => m.display_id));
  const tagged = lookup.matches.map(m => ({ ...m, contractor: names[m.display_id] || null }));
  const isOther = m => m.contractor && macs.length > 0 && !macs.some(x => x[1].test(m.contractor));
  const matches = tagged.filter(m => !isOther(m));
  const others = tagged.filter(isOther);
  const unmatched = [...lookup.unmatched];
  for (const o of others) {
    const same = p => p.cpt === o.cpt && p.icd10 === o.icd10;
    if (!matches.some(same) && !unmatched.some(same)) unmatched.push({ cpt: o.cpt, icd10: o.icd10 });
  }
  const otherContractors = [...new Map(others.map(o => [o.display_id, { doc_type: o.doc_type, display_id: o.display_id, title: o.title, url: o.url, contractor: o.contractor }])).values()];
  return { ...lookup, matches, unmatched, otherContractors, stateMac: macs.map(m => m[0]).join(" or ") || null, issue: matches.length ? null : "ONLY_OTHER_MAC" };
}

// Look up every diagnosis against every denied CPT, so a covered diagnosis is found
// wherever it sits in the list.
async function coverageLookupAll(state, cpts, icds) {
  const allPairs = cpts.flatMap(cpt => (icds.length ? icds : [null]).map(icd10 => ({ cpt, icd10 })));
  const pairs = allPairs.slice(0, MAX_COVERAGE_LOOKUPS);
  const results = await Promise.all(pairs.map(async p => ({ ...p, ...(await coverageLookup(state, p.cpt, p.icd10)) })));
  const matches = results.flatMap(x => (x.rows || []).map(row => ({ ...row, cpt: x.cpt, icd10: x.icd10 })));
  const pick = issue => results.filter(x => x.issue === issue).map(({ cpt, icd10 }) => ({ cpt, icd10 }));
  const failed = pick("LOOKUP_FAILED");
  let issue = null;
  if (!matches.length) issue = results.some(x => x.issue === "NOT_CONFIGURED") ? "NOT_CONFIGURED" : failed.length ? "LOOKUP_FAILED" : "NO_MATCH";
  return { matches, issue, unmatched: pick("NO_MATCH"), failed, skipped: allPairs.slice(MAX_COVERAGE_LOOKUPS) };
}

// Enforce the confidence rules in code; the prompt alone does not guarantee them.
const CONFIDENCE_CAPS = { TRUE: 85, FALSE: 85, LIKELY_TRUE: 75, LIKELY_FALSE: 75, CANNOT_DETERMINE: 0 };
function enforceVerdictRules(parsed) {
  const v = String(parsed.verdict ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  const verdict = v in CONFIDENCE_CAPS ? v : "CANNOT_DETERMINE";
  const n = parseFloat(parsed.confidence);
  const confidence = Math.round(Math.min(Math.max(Number.isFinite(n) ? n : 0, 0), CONFIDENCE_CAPS[verdict]));
  return { ...parsed, verdict, confidence };
}

// Screening diagnoses on a Medicare claim. Medicare covers screenings under national rules (who
// qualifies, how often, which code), so a missing diagnosis on a local LCD may not settle the denial.
// Works for any specialty. SCREENING_SERVICES adds detail where the exact billing rules are known.
const SCREENING_SERVICES = [{
  service: "COLONOSCOPY",
  cpt: /^(4537[89]|4538\d|4539[0-8]|4438[89]|4439\d|4440[0-8]|G0105|G0121)$/,
  dx: /^(Z12\.1[12]|Z80\.0|Z83\.71\d?|Z85\.0[34]8|Z86\.010\d?)$/,
}];
const SCREENING_DX = /^Z1[123](\.|$)/; // encounters for screening
function detectScreening(deniedStr, icds, matches) {
  const covered = new Set(matches.filter(m => m.icd_status === "COVERED").map(m => m.cpt));
  const lines = new Map();
  for (const part of String(deniedStr || "").toUpperCase().replace(/\[[^\]]*\]/g, " ").split(/[,;]/)) {
    const [cpt, ...mods] = part.trim().split(/[\s-]+/).filter(Boolean);
    if (/^(?:[A-Z]\d{4}|\d{4}[A-Z0-9])$/.test(cpt || "") && !covered.has(cpt)) lines.set(cpt, { cpt, hasPT: mods.includes("PT") || !!lines.get(cpt)?.hasPT });
  }
  for (const s of SCREENING_SERVICES) {
    const dx = icds.filter(c => s.dx.test(c)), own = [...lines.values()].filter(l => s.cpt.test(l.cpt));
    if (dx.length && own.length) return { service: s.service, dx, highRisk: dx.some(c => !c.startsWith("Z12")), lines: own };
  }
  const dx = icds.filter(c => SCREENING_DX.test(c));
  return dx.length && lines.size ? { service: "GENERAL", dx, highRisk: false, lines: [...lines.values()] } : null;
}

// Verify an AI-cited LCD/Article number against the authoritative coverage_documents
// table. Returns the real row if it exists, {notFound:true} if the query ran but the
// ID isn't in CMS data (likely fabricated), or null if we can't check (no config / NCD / error).
async function verifyCmsDocument(displayId) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key || !displayId) return null;
  const id = String(displayId).toUpperCase().replace(/\s+/g, "");
  if (!/^[AL]\d+$/.test(id)) return null;  // only L####/A#### style; NCD numbers (###.#) aren't in this table
  try {
    const res = await fetch(`${url}/rest/v1/coverage_documents?display_id=eq.${encodeURIComponent(id)}&select=display_id,title,url,status&limit=50`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return { notFound: true };
    // Older versions are kept as "R" (retired or replaced). The policy is active if any version is.
    const best = rows.find(r => r.status === "A") || rows[0];
    return best.status === "R" ? { ...best, status: "Retired or replaced" } : best;
  } catch { return null; }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { denialCode, denialCategory, denialDescription, billedStr, deniedStr, additionalContext, rarcCode, rarcDescription, icd10Codes: icd10Field, payerName, placeOfService, modifierDetail, dateOfService } = req.body;

  if (!denialCode || !deniedStr) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const icd10Codes = mergeDiagnoses(deniedStr, icd10Field);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "API key not configured" });
  }

  const systemInstruction = `You are a senior certified medical billing compliance specialist with deep expertise in CARC/RARC denial codes, NCCI edits, payer policies, and appeals.

VERDICT CRITERIA — YOU MUST FOLLOW THESE EXACTLY:
- Use "TRUE" ONLY when: a universally applicable, well-established CMS or AMA rule clearly supports the denial AND you can cite the exact rule in whyTrueDenial. Examples: confirmed NCCI PTP bundle with no modifier, patient responsibility codes (CO-1/2/3) which are always valid, timely filing clearly exceeded under Medicare's standard 12-month rule.
- Use "LIKELY_TRUE" when: general billing guidelines support the denial but payer-specific contract terms, documentation review, or modifier usage could change the outcome.
- Use "LIKELY_FALSE" when: there is a documentable, rule-based reason the denial appears incorrect, but full confirmation requires payer verification or claim detail you do not have.
- Use "FALSE" ONLY when: a clear, universally applicable rule makes the denial definitively incorrect AND you can cite it precisely. This is rare without full claim and contract details.
- Use "CANNOT_DETERMINE" when: the verdict fundamentally depends on payer-specific contract terms, clinical documentation content, or current quarterly NCCI edit tables that you cannot access. Do not guess in these cases.

CONFIDENCE SCORE RULES:
- TRUE or FALSE verdict: max confidence 85 — you never have full claim context
- LIKELY_TRUE or LIKELY_FALSE: max confidence 75
- CANNOT_DETERMINE: confidence must be 0
- Never return confidence above 85 under any circumstance

ANTI-HALLUCINATION RULES — FOLLOW STRICTLY:
1. Do NOT fabricate payer-specific phone numbers, fax numbers, portal URLs, or mailing addresses. If you do not know them with certainty, omit them entirely.
2. For "timingAdvice": if you are not certain of the exact timely filing or appeal deadline for this specific payer and denial type, respond with "Verify the exact deadline directly with the payer or in your provider agreement — do not rely on this estimate." Do NOT invent a specific number of days.
3. For "escalationPath": describe the general escalation process (e.g., internal appeal → external review → state insurance commissioner) without fabricating specific contacts, case numbers, or addresses.
4. For "appealSteps": provide general procedurally accurate steps. Do not cite specific payer portal URLs or phone numbers unless you are certain they are correct.
5. For "modifierGuidance": only reference CMS-defined modifiers (e.g., -59, -25, -26, -RT/-LT, -76). Do not invent modifier rules.
6. If you are unsure about any claim, say so explicitly rather than guessing with false confidence.
7. For Medical Necessity denials (CARC 50, 167): you MUST populate the lcdNcdReference object in your JSON response.
   - If grounding/search found a real LCD article number (format L#####) or NCD number (format ###.#): use it ONLY if the policy status is "Active" or "Final" — it is real, not fabricated.
   - CRITICAL — NEVER cite a retired, withdrawn, superseded, or replaced LCD/NCD. These are void and citing them is incorrect. If your search returns a retired policy, search for its active replacement and use that instead. If no active replacement exists, set articleNumber to null.
   - If grounding did NOT find a confirmed active article number: set articleNumber to null. Do NOT guess or invent article numbers or contractor names.
   - Always set the type field to "LCD", "NCD", or "NONE" based on what you found.
   - For well-known NCDs (colonoscopy, sleep studies, CPAP, mammography, etc.) you may include the NCD number from your training knowledge ONLY if you are highly certain the NCD is still active — flag it as "verify active status" in the summary.
   - Always set the url field to the direct active article link (https://www.cms.gov/medicare-coverage-database/view/lcd.aspx?lcdId=XXXXX), never to a retired document.
8. For Auth denials (CARC 15, 197, 198): you are ONLY permitted to state that a specific payer requires authorization for a specific CPT code if your Google Search tool returned a real policy document confirming it in this session. If you did not perform a search, or your search returned no usable policy document, you MUST set verdict to CANNOT_DETERMINE — never state what a specific payer "requires" or "does not require" based on training knowledge alone. Training data about payer policies is outdated and unreliable.
9. For Coverage Denials (CARC 96, 204, 55, 56): When a payer name and ICD-10 codes are provided, you MUST search for the payer's Clinical Policy Bulletin (CPB) for the denied CPT code. Many CO-96 denials are misclassified medical necessity denials — the service IS covered when medically necessary with the right documentation. If the CPB confirms coverage when medically necessary AND the ICD-10 supports medical necessity, return LIKELY_FALSE. If it is a confirmed hard plan exclusion with no coverage pathway, return LIKELY_TRUE. If no CPB is found for smaller or regional payers, return CANNOT_DETERMINE and instruct the biller to request the CPB directly. Do NOT fabricate CPB numbers, policy titles, or effective dates.
10. RARC DEFINITION INTEGRITY — STRICTEST RULE — READ CAREFULLY:
    - If a RARC code was provided AND its official CMS/X12 description was supplied to you in the user prompt under "RARC Description": you MUST use that exact description verbatim as the rarcDefinition. Do not paraphrase, do not extend, do not "interpret."
    - If a RARC code was provided but NO description was supplied AND Google Search grounding is active in this session: you MUST search authoritative sources (x12.org/codes/remittance-advice-remark-codes, cms.gov, washington publishing wpc-edi.com) and use ONLY the exact text returned. Mark the rarcDefinition with the suffix " [verified via X12/CMS]".
    - If a RARC code was provided, NO description was supplied, AND grounding did not return an authoritative result: set rarcDefinition to "RARC meaning could not be verified — manual lookup required at x12.org/codes/remittance-advice-remark-codes" AND set verdict to CANNOT_DETERMINE. Do NOT invent a meaning. Do NOT pattern-match from the CARC. Plausible-sounding guesses about RARC meaning are the #1 source of incorrect verdicts in this tool.
    - NEVER state a RARC meaning that contradicts or modifies the official X12 definition. If you are uncertain whether your knowledge of a RARC is current, treat it as unverified and follow the rule above.
11. CARC DEFINITION INTEGRITY:
    - If the CARC description was supplied in the prompt: use it verbatim. Do not paraphrase.
    - If the CARC was not described and grounding is active: search and use the exact X12 definition.
    - If neither: set denialCodeDefinition to null and lower verdict confidence by 20 points.
12. VERDICT GUARDRAIL FOR UNVERIFIED CODES:
    - If either the CARC or the RARC meaning is unverified (no description supplied AND grounding did not return authoritative results), you MUST default to CANNOT_DETERMINE with confidence 0. The verdict downstream of a wrong code meaning is worthless. Better to tell the biller "I couldn't verify the codes — please look them up" than to produce a confident wrong answer.`;

  // ── Declare all flags BEFORE the prompt so they can be referenced inside it ──
  // Match on the CARC itself, so OA-97 or PR-96 follows the same rules as CO-97 or CO-96.
  // Keep these lists in sync with CARC_GROUPS in pages/index.js.
  const carc = String(denialCode).toUpperCase().replace(/^(CO|PR|OA|PI|CR)-/, "");
  const isMedicalNecessity = ["50","167"].includes(carc);
  const isNcci = ["97","59","231","236","B15"].includes(carc);
  const isAuth = ["15","197","198"].includes(carc);
  const isCoverageDenial = ["96","204","55","56"].includes(carc);

  // Modifier / coding-consistency denials (CO-4 "procedure inconsistent with the modifier",
  // or any denial carrying a modifier-specific RARC). These get the grounded path + the
  // dedicated modifier verdict logic below — previously they fell through to the weak default path.
  // N822 = "Missing procedure modifier(s)", N823 = "Incomplete/Invalid procedure modifier(s)" —
  // both are modifier-specific RARCs that often pair with CO-16 on drug claims (JW/JZ for J-codes).
  const MODIFIER_RARCS = ["N56","N519","M78","N822","N823"];
  const isCodingModifier =
    ["4","182"].includes(carc) ||
    MODIFIER_RARCS.includes(rarcCode?.toUpperCase());

  // True when NCCI quarterly-cycle currency is meaningful for this denial type.
  const ncciRelevant = isNcci || isCodingModifier;

  // Bundling denials: look the pair up in the CMS edits first, so the answer doesn't depend on the AI.
  // The date of service is used only for this lookup. It is not sent to the AI.
  const isBundling = isNcci || carc === "234" || rarcCode?.toUpperCase() === "M15";
  const bundlingCheck = isBundling ? await checkBundling({ billedStr, deniedStr, dateOfService }) : null;
  const followUp = isBundling && !["59", "B15"].includes(carc) ? await checkFollowUp({ billedStr, deniedStr, dateOfService, rarc: rarcCode }) : null;

  // True when ANY modifier is present on the denied/billed lines (any denial type).
  // Prefer the structured detail from the client; fall back to scanning the CPT strings.
  const hasModifier =
    !!modifierDetail ||
    /-[A-Z0-9]{2}(?:-[A-Z0-9]{2})*(?=[\s,\[]|$)/.test(`${deniedStr || ""} ${billedStr || ""}`);

  // ── Authoritative CMS coverage check (medical-necessity / LCD-NCD denials) ──
  // Resolve jurisdiction from the payer name, look up the real covered/non-covered
  // ICD-10 list from the synced CMS data, and hand it to the model as ground truth.
  // Fail-soft: if anything is missing it stays null and we fall back to grounded search.
  const coverageRelevant = isMedicalNecessity || isCoverageDenial;
  let coverageCheck = null, coverageBlock = "";
  if (coverageRelevant) {
    const jur = resolvePayerJurisdiction(payerName);
    const cpts = allCpts(deniedStr), icds = allIcds(icd10Codes);
    let lookup = { matches: [], issue: null, unmatched: [], failed: [], skipped: [] };
    if (!payerName) lookup.issue = "NO_PAYER";
    else if (!jur.isMedicare) lookup.issue = "NOT_MEDICARE";
    else if (!jur.state) lookup.issue = "NO_STATE";
    else if (!cpts.length) lookup.issue = "NO_CPT";
    else lookup = await applyMacFilter(await coverageLookupAll(jur.state, cpts, icds), jur.state, jur.isRailroad);
    const rows = lookup.matches.length ? lookup.matches : null;
    coverageCheck = {
      state: jur.state, cpt: cpts.join(", "), icd10: icds.join(", ") || null,
      isMedicareAdvantage: jur.isMedicareAdvantage,
      isRailroad: jur.isRailroad,
      ...lookup,
      screening: jur.isMedicare ? detectScreening(deniedStr, icds, lookup.matches) : null,
      sync: jur.isMedicare ? await fetchSyncInfo() : null,
      snapshotNote: "Verify against current CMS coverage; data is a periodic snapshot.",
    };
    if (lookup.issue === "ONLY_OTHER_MAC") {
      coverageBlock = `NOTE ON CMS DATA: the synced data has no policy from this state's Part B MAC (${lookup.stateMac}) for the denied code(s). Do NOT cite ${lookup.otherContractors.map(o => `${o.display_id} (${o.contractor})`).join(", ")}, which belong to a different MAC. Missing data is not evidence of non-coverage.

`;
    }
    if (payerName && !jur.isMedicare) {
      coverageBlock = `NOTE ON PAYER: "${payerName}" is not identified as Medicare. Medicare LCD/NCD policies do NOT bind this payer. Search for this payer's own medical policy first, base the verdict on it, and describe any LCD/NCD you cite as a reference only.

`;
    }
    if (rows || jur.isMedicareAdvantage) {
      if (rows) {
        const pairList = list => list.map(p => `CPT ${p.cpt} + ${p.icd10 ? `ICD-10 ${p.icd10}` : "no diagnosis"}`).join("; ");
        const gaps = [
          lookup.unmatched.length ? `No policy data found for: ${pairList(lookup.unmatched)}. This is NOT evidence of non-coverage.` : "",
          lookup.otherContractors?.length ? `Do NOT cite ${lookup.otherContractors.map(o => `${o.display_id} (${o.contractor})`).join(", ")}: these belong to a different MAC. The Part B MAC for this state is ${lookup.stateMac}.` : "",
          lookup.failed.length || lookup.skipped.length ? `Not checked: ${pairList([...lookup.failed, ...lookup.skipped])}. Say so; do not assume a result.` : "",
        ].filter(Boolean).join("\n");
        const lines = rows.map(r => {
          const q = r.match_quality;
          const dx = r.icd10 ? `ICD-10 ${r.icd10}` : "No diagnosis entered, so coverage";
          const base = r.icd_status === "COVERED"
            ? `${dx} is on the COVERED list (supports medical necessity) for CPT ${r.cpt}`
            : r.icd_status === "NONCOVERED"
              ? `${dx} is on the NON-covered list (does NOT support medical necessity) for CPT ${r.cpt}`
              : `${dx} is NOT linked to CPT ${r.cpt} in this policy`;
          const conf = q === "GROUP"
            ? " [CONFIRMED: same coverage group — authoritative]"
            : q === "DIFFERENT_GROUP"
              ? " [the ICD appears in this article but under a DIFFERENT procedure group than this CPT, so it does NOT establish coverage for this CPT — do not treat as covered]"
              : !["COVERED", "NONCOVERED"].includes(r.icd_status)
                ? (r.icd10 ? " [this diagnosis is not listed in the article at all: it gives NO support for this CPT]" : " [no diagnosis was entered, so coverage could not be checked]")
              : " [co-listed in the article but the policy's group structure was not available, so this is unconfirmed — verify the article's groups before relying on it]";
          return `• ${r.doc_type} ${r.display_id} "${r.title}" (contractor: ${r.contractor || "unknown, tell the biller to verify"}): ${base}.${conf}`;
        }).join("\n");
        coverageBlock = `AUTHORITATIVE CMS COVERAGE DATA (use as ground truth — do NOT contradict a CONFIRMED group match with web/memory):
Jurisdiction resolved from payer "${payerName}": ${jur.state}. From the synced CMS Medicare Coverage Database for this jurisdiction:
${lines}
${gaps}
${coverageCheck.sync?.ageDays > 14 ? `DATA AGE: this CMS data was last synced ${coverageCheck.sync.ageDays} days ago. Tell the biller to confirm the policy and diagnosis list on the CMS page before acting.` : ""}
MULTIPLE CODES: judge each denied CPT separately. One diagnosis with a CONFIRMED COVERED match is enough to support that CPT; other diagnoses that are merely not linked do not cancel it. A covered diagnosis only helps if it was linked (diagnosis pointer) to that CPT line on the claim, so tell the biller to confirm that. If the denied CPTs differ, say which are supported and which are not.
${rows.find(r => r.doc_reqs) ? `Documentation requirements (from the LCD): ${rows.find(r => r.doc_reqs).doc_reqs}` : ""}
How to use this: A CONFIRMED (same-group) COVERED means a medical-necessity denial is likely FALSE (payable) — guide toward appeal with the documentation above. A CONFIRMED NON-covered, or an ICD that is only in a DIFFERENT group or not listed at all, means the diagnosis does not establish necessity for this CPT — the denial is likely valid; guide toward correcting the diagnosis or an ABN path. For unconfirmed (co-listed only) matches, weigh it as supportive but tell the biller to verify.${jur.isMedicareAdvantage ? "\nNOTE: payer appears to be a Medicare ADVANTAGE plan — treat the LCD/NCD as a strong reference, NOT a binding rule." : ""}

`;
      } else if (jur.isMedicareAdvantage) {
        coverageBlock += `NOTE ON PAYER: "${payerName}" appears to be a Medicare Advantage plan (not fee-for-service Medicare). LCD/NCD coverage rules are a strong reference but are not strictly binding on MA plans — frame coverage guidance accordingly.

`;
      }
    }
  }

  if (coverageCheck?.screening?.service === "GENERAL") {
    const s = coverageCheck.screening;
    coverageBlock += `SCREENING DIAGNOSIS: ${s.dx.join(", ")} is a screening diagnosis on ${s.lines.map(l => l.cpt).join(", ")}. Medicare covers screenings only under specific national rules (eligibility, frequency and the correct screening code). Tell the biller to check those rules. If symptoms or a known condition prompted the service, it is diagnostic and the documented reason should be coded. State a frequency or eligibility limit only if live search confirmed it.

`;
  }
  if (coverageCheck?.screening?.service === "COLONOSCOPY") {
    const s = coverageCheck.screening;
    coverageBlock += `SCREENING COLONOSCOPY: ${s.dx.join(", ")} is a screening or risk diagnosis on ${s.lines.map(l => `${l.cpt}${l.hasPT ? " (modifier PT present)" : " (no modifier PT)"}`).join(", ")}. A diagnostic colonoscopy LCD does not decide a screening service, so do NOT call the diagnosis unsupported because it is missing from that LCD.
Medicare rules: a screening that became therapeutic is billed with the procedure code plus modifier PT, Z12.11 first, then any documented finding. A screening with no procedure is billed as G0121 (average risk, every 120 months, or 48 months after a flexible sigmoidoscopy) or G0105 (high risk, every 24 months). If the visit was prompted by symptoms, it is diagnostic, not screening.
${s.lines.some(l => !l.hasPT) ? "The likely fix is a corrected claim or reopening, not a medical necessity appeal." : "PT is already present, so focus on frequency, diagnosis order and the documented finding."}

`;
  }

  const prompt = `${coverageBlock}${bundlingBlock(bundlingCheck)}${followUpBlock(followUp, { bundlingCheck, payerName, deniedStr })}DENIAL INFORMATION:
- CARC (Denial Code): ${denialCode}
- Denial Category: ${denialCategory || "Unknown"}
- Denial Description: ${denialDescription || "Unknown"}
${rarcCode ? `- RARC (Remark Code): ${rarcCode}${rarcDescription ? ` — ${rarcDescription}` : " (not in local dictionary — interpret based on your knowledge)"}` : "- RARC: Not provided"}
- Payer: ${payerName || "Not provided"}
- Place of Service (POS): ${placeOfService ? `POS ${placeOfService}` : "Not provided"}
- All Billed CPT Codes: ${billedStr || "Not provided"}
- Denied CPT Code(s): ${deniedStr}
${icd10Codes ? `- ICD-10 Diagnosis Code(s): ${icd10Codes}` : "- ICD-10 Diagnosis Code(s): Not provided"}
${additionalContext ? `- Additional Context: ${additionalContext}` : ""}

RARC INTERPRETATION RULE:
When a RARC is provided alongside the CARC, the RARC defines the SPECIFIC reason for the denial. The CARC is the category — the RARC is the detail. Your entire analysis must be based on the CARC + RARC combination, not the CARC alone. For example: CO-16 alone means "claim lacks information" (vague). CO-16 + M76 means "claim denied specifically because diagnosis code is missing or invalid" — treat this as a diagnosis coding error, not a generic submission issue.

${hasModifier ? `MODIFIER RECOGNITION & VALIDITY — APPLIES TO EVERY DENIAL TYPE WHEN MODIFIERS ARE PRESENT:
The denied/billed lines carry one or more 2-character modifiers appended after the CPT, hyphen-separated. A single line may carry MULTIPLE modifiers — e.g. "12345-59-RT-51" = CPT 12345 with THREE modifiers: 59, RT, and 51. You must treat every modifier, not just the first.
${modifierDetail ? `Modifiers on this claim: ${modifierDetail}` : ""}

REQUIRED — do all of the following regardless of the denial code:
1. ENUMERATE every modifier on each line individually. Never stop at the first one.
2. DEFINE each modifier in plain terms (e.g. 59 = distinct procedural service; 26 = professional component; TC = technical component; 50 = bilateral; 51 = multiple procedures; PT = screening colonoscopy converted to diagnostic/therapeutic; 33 = preventive; RT/LT = anatomic side; XE/XS/XP/XU = specific subsets of 59; 22 = increased procedural services).
3. ASSESS each modifier's appropriateness for its CPT and for this denial — state whether each one looks VALID or QUESTIONABLE and why.
4. CHECK THE COMBINATION: flag conflicting modifiers (two pricing modifiers such as 26 + TC on one line; 51 together with 59), redundant pairs (59 alongside an X{EPSU} modifier), or any invalid HCPCS modifier combination — this is exactly what RARC N519 ("invalid combination of modifiers") describes.
5. CHECK SEQUENCE: pricing/payment modifiers (26, TC, 50, 51, 59, 22, X{EPSU}) should be listed before informational/anatomic ones (e.g. GA, GY, PT, RT, LT). Note if the order looks wrong, since some payers deny on sequence.
6. OUTPUT: populate "modifierGuidance" as an ARRAY with one entry per modifier in the format "<MODIFIER> — valid/questionable: <one-line reason>", plus a final entry for any combination or sequence issue. If there is only a single modifier, a single-string value is acceptable.

For modifier DEFINITIONS and COMBINATION/SEQUENCE rules you may rely on your knowledge — these are stable and do not change quarterly. BUT if confirming a modifier's validity requires a CURRENT code-specific indicator (the NCCI PTP modifier indicator for a code pair, the MPFS bilateral surgery indicator, or the MPFS PC/TC indicator) and you do NOT have live search available for this denial, state which specific indicator the biller must verify rather than asserting its value from memory.` : ""}

${isMedicalNecessity ? `MEDICAL NECESSITY VERDICT RULES:
${icd10Codes
  ? `ICD-10 codes ARE provided (${icd10Codes}). You MUST assess whether these diagnosis codes represent a covered indication for the denied CPT code under general Medicare or commercial payer LCD/NCD standards. Provide a LIKELY_TRUE or LIKELY_FALSE verdict based on whether the diagnosis-to-procedure pairing is clinically appropriate and typically covered. Do not default to CANNOT_DETERMINE when ICD-10 codes are available — make a reasoned assessment and flag what documentation would confirm it.

LCD/NCD LOOKUP — MANDATORY:
You MUST search for the ACTIVE, CURRENT governing LCD or NCD for CPT ${deniedStr}. Use these search queries in order:
1. "active LCD CPT ${deniedStr} medicare coverage database site:cms.gov"
2. "active NCD ${deniedStr} medicare national coverage determination current"
3. "CMS active LCD article CPT ${deniedStr} ${icd10Codes} final"

CRITICAL — LCD/NCD CURRENCY CHECK (must be applied before using any result):
- CMS retires, supersedes, and replaces LCDs regularly (often quarterly). A retired LCD is legally void — citing it in an appeal or denial analysis is incorrect and misleading.
- Before accepting any LCD or NCD from your search results, verify the document's STATUS field:
  · ONLY accept policies with status: "Active", "Final", or "Effective"
  · REJECT and DISCARD any policy with status: "Retired", "Withdrawn", "Superseded", "Replaced", or "Proposed"
- If the first result is a retired LCD, continue searching for its active replacement. CMS typically links to the superseding document within the retired policy's record.
- If multiple LCDs exist for the same CPT, use ONLY the one with the most recent effective date AND an Active status.
- Set url to the direct CMS Medicare Coverage Database link for the ACTIVE article only (format: https://www.cms.gov/medicare-coverage-database/view/lcd.aspx?lcdId=XXXXX). Never link to a retired article.
- If you find only retired policies and no active replacement, set articleNumber to null and write in summary: "No active LCD/NCD found — prior policy may have been retired without replacement; check CMS coverage database for current status."

From your search results (active policies only), extract:
- The article number (L##### for LCD, or ###.# for NCD — e.g. L33626 or NCD 210.1)
- The full policy title
- The direct CMS URL to that active article
- Whether the ICD-10 code(s) ${icd10Codes} appear in the covered diagnosis list for CPT ${deniedStr}

Populate the lcdNcdReference object with everything you find. If the search returns a real active article number, use it — it is not fabricated. If no active article number is found, set articleNumber to null.`
  : `ICD-10 codes are NOT provided. You cannot assess medical necessity without knowing what diagnosis was billed. Return CANNOT_DETERMINE and clearly explain that the verdict requires ICD-10 diagnosis codes to evaluate coverage criteria. List in correctiveActions what the biller should do: retrieve the diagnosis codes from the claim and re-run the analysis.

Set lcdNcdReference to: {"type":"NONE","articleNumber":null,"title":null,"url":null,"summary":"ICD-10 codes required to look up applicable LCD/NCD coverage criteria."}`
}` : ""}

${isNcci ? `NCCI BUNDLING VERDICT RULES — CRITICAL, READ CAREFULLY:
In CMS NCCI PTP (Procedure-to-Procedure) edits, there are two columns:
- COLUMN 1 = the comprehensive procedure (the one that is PAID — typically the higher/more complex code)
- COLUMN 2 = the component procedure (the one that is BUNDLED/DENIED — typically the lesser code)

When a payer denies the Column 2 code via CO-97 or CO-236 because Column 1 was paid, that is CORRECT bundling per NCCI rules.

YOUR PRIMARY TASK FOR NCCI DENIALS:
1. Identify which billed code is Column 1 (paid/comprehensive) and which is Column 2 (denied/component).
2. If the DENIED code is Column 2 to the PAID code's Column 1 → the payer is CORRECTLY bundling → return LIKELY_TRUE.
3. If the DENIED code is actually Column 1 and a lesser Column 2 code was paid → the payer bundled in the WRONG direction → return LIKELY_FALSE.

CRITICAL TRAP TO AVOID — THIS IS THE MOST COMMON AI MISTAKE:
A simpler/lesser procedure being denied when a more complex procedure was paid does NOT mean the denial is false. That is EXACTLY what NCCI bundling is designed to do — the comprehensive Column 1 code absorbs the component Column 2 code. Do NOT assume the denial is wrong just because the denied code seems "less comprehensive."

EXAMPLE (the correct logic):
- Comprehensive procedure paid (Column 1) + component procedure at the same site and session denied (Column 2) → LIKELY_TRUE denial. The component is considered part of the comprehensive service.
- The fact that the denied code is "less comprehensive" is the REASON it is bundled, not a reason to dispute it.
- Work out the relationship for the codes on THIS claim. Never assume a pair is bundled because the codes look similar.

MODIFIER EXCEPTION — the ONE valid reason to dispute an NCCI bundle:
An NCCI-associated modifier on the original claim can show the services were distinct. Which one fits depends on the codes: -59 or -XE/-XS/-XP/-XU (separate encounter, site, practitioner or unusual service); anatomic modifiers (-RT/-LT, eyelids -E1 to -E4, fingers -FA/-F1 to -F9, toes -TA/-T1 to -T9, coronary arteries); -25 or -57 on an E/M service; -58, -78 or -79 in a global period; -91 for repeat lab tests. A modifier only works when the pair's NCCI modifier indicator is 1. In that case:
- If a suitable modifier IS present and the indicator is 1 (or can't be confirmed) → return LIKELY_FALSE, explain what the modifier signals, and advise confirming the indicator and that the documentation supports it. If the indicator is 0 → the modifier cannot bypass the edit → return LIKELY_TRUE.
- If modifier is NOT present and the Column 1/2 relationship is confirmed → return LIKELY_TRUE and advise the biller to check whether a separate site was documented before deciding to appeal.

For this specific case:
- Billed/Paid CPT(s): ${billedStr}
- Denied CPT(s): ${deniedStr}
Determine the Column 1/Column 2 relationship, check if any modifier is present, and return the correct verdict with a clear explanation of the NCCI logic.` : ""}

${isCodingModifier ? `MODIFIER / CODING-CONSISTENCY VERDICT RULES (CO-4, CO-182 and modifier RARCs) — READ CAREFULLY:
CO-4 means "the procedure code is inconsistent with the modifier used, OR a required modifier is missing." CO-182 means the modifier itself was invalid on the date of service. This is fundamentally a MODIFIER question — your entire analysis must center on the modifier, not the CPT alone.

STEP 1 — ISOLATE THE MODIFIER(S):
- Denied line(s): ${deniedStr}
- Billed/paid line(s): ${billedStr || "Not provided"}
Modifiers are appended to the CPT after hyphens, and a line may carry SEVERAL (e.g. "12345-59-RT-51" = modifiers 59, RT, and 51). Follow the MODIFIER RECOGNITION rules above to enumerate and evaluate EVERY modifier — do not analyze only the first. If NO modifier is present on the denied line, the denial likely means a REQUIRED modifier is MISSING — handle that under branch C below.

STEP 2 — LOOK UP THE GOVERNING INDICATORS (you MUST search; do not assert from memory — these change quarterly/annually):
1. "NCCI PTP modifier indicator ${deniedStr} ${billedStr || ""} current quarter"  (is a -59/-X{EPSU} bypass even allowed? indicator 0 = NOT allowed, 1 = allowed)
2. "CPT ${deniedStr} MPFS bilateral surgery indicator"  (relevant if modifier 50/RT/LT used; indicator 0/2/9 means bilateral billing is NOT appropriate)
3. "CPT ${deniedStr} MPFS PC TC indicator professional technical component"  (relevant if modifier 26/TC used; indicator 0 = global only, no PC/TC split exists)
4. "CPT ${deniedStr} appropriate modifiers ${rarcCode || ""}"  (general CPT-to-modifier compatibility)

STEP 3 — VERDICT LOGIC (apply in order):
A. MODIFIER PRESENT BUT INVALID FOR THE CODE → the denial is VALID → return LIKELY_TRUE. Examples:
   · Modifier 50 (bilateral) on a code whose MPFS bilateral indicator is 0, 2, or 9.
   · Modifier 26 or TC on a code with PC/TC indicator 0 (no professional/technical split exists).
   · Modifier 59 / XE / XS / XP / XU appended where the NCCI PTP modifier indicator for the pair is 0 (the edit cannot be bypassed by a modifier).
   · Two conflicting payment modifiers on the same line (e.g. 51 + 59), or a duplicate modifier.
   · An anatomic or device modifier the code does not recognize.
   → The correct action is CORRECT THE MODIFIER AND REBILL, not appeal. Put concrete fix steps in correctiveActions. Only populate appealSteps if documentation might justify the modifier as billed.

B. MODIFIER PRESENT AND VALID/APPROPRIATE, denial still issued → likely a payer edit error → return LIKELY_FALSE. Action = appeal with documentation showing the modifier was correct. Populate appealSteps.

C. REQUIRED MODIFIER MISSING (no modifier, or wrong one, where one is needed) → the claim is correctable → return LIKELY_FALSE (disputable/correctable). Examples: a significant, separately identifiable E/M on a procedure day billed without -25; a diagnostic test in a facility (POS ${placeOfService || "21/22/23"}) billed without -26; a bilateral procedure billed without -50 or -RT/-LT. → Action = ADD/CORRECT the modifier and RESUBMIT (put in correctiveActions), not a formal appeal.

D. Cannot confirm the indicator from search → return CANNOT_DETERMINE and tell the biller exactly which indicator to check (NCCI PTP modifier indicator for the pair, or the MPFS bilateral / PC-TC indicator for the code).

CRITICAL FRAMING — DO NOT MISS THIS:
CO-4 is usually a CORRECT-AND-RESUBMIT denial, not a true/false appeal question. Lead the biller toward fixing the modifier and rebilling. Reserve appealSteps for when the modifier as billed was actually correct (branch B) or when documentation supports it. Always state the SPECIFIC modifier you analyzed and the SPECIFIC indicator value you found (or could not find) in verdictSummary.

MODIFIER NOTES BY SERVICE TYPE — this tool is used by every specialty. Infer the service type from the billed codes and use ONLY the notes that fit them. Do not mention other specialties:
- E/M with a procedure: -25 (minor procedure, same day), -57 (decision for major surgery), -24 (unrelated E/M in a global period).
- Surgery and global periods: -50, -RT/-LT, -51, -58, -78, -79, -53 (discontinued; facility -73/-74), -62/-80/-82/-AS (co-surgeon or assistants).
- Anatomic sites: eyelids -E1 to -E4, fingers -FA/-F1 to -F9, toes -TA/-T1 to -T9.
- Imaging, pathology and diagnostic tests: -26/-TC, -76/-77 (repeat procedure), -91 (repeat lab).
- Drugs: -JW/-JZ (discarded amount or none discarded) on single-dose container drugs.
- Therapy: -GP/-GO/-GN, -KX. Anesthesia: -AA/-QK/-QX/-QY/-QZ.
- Preventive: -33 (mostly commercial payers), -PT (Medicare colorectal screening that became a procedure).
- Distinct services: -59 / -X{EPSU}, only valid where the NCCI modifier indicator is 1.` : ""}

${isAuth ? `PRIOR AUTHORIZATION VERDICT RULES:
${payerName
  ? `Payer IS provided (${payerName}). Use your search capability to look up ${payerName}'s current prior authorization requirements for the denied CPT code(s).

${placeOfService
  ? `Place of Service IS provided (POS ${placeOfService}). This is critical for auth verdicts — many payers require auth for a procedure in one setting but NOT in another (e.g. auth required for inpatient hospital POS 21 but not for office POS 11). Your search MUST be POS-specific.

Use these search queries:
1. "${payerName} prior authorization requirements CPT ${deniedStr} place of service ${placeOfService}"
2. "${payerName} auth required POS ${placeOfService} CPT ${deniedStr}"
3. "${payerName} clinical policy bulletin ${deniedStr} outpatient inpatient"

In your verdict, explicitly state whether auth is required for CPT ${deniedStr} at POS ${placeOfService} under ${payerName}'s policy. If the policy differs by setting, note what POS codes DO require auth vs which do not.`
  : `Place of Service is NOT provided. This limits auth verdict accuracy since many payers have POS-specific auth requirements. Use these search queries:
1. "${payerName} prior authorization requirements CPT ${deniedStr}"
2. "${payerName} clinical policy bulletin ${deniedStr}"

In correctiveActions, instruct the biller to re-run with POS code selected for a more precise verdict.`
}

Based on what you find: if the CPT code IS on ${payerName}'s auth required list for the given POS and no auth was obtained, return LIKELY_TRUE. If the CPT code does NOT require auth under ${payerName}'s policy for this setting, return LIKELY_FALSE — this is a disputable denial. Cite the specific policy document found in your verdict reasoning.`
  : `Payer name is NOT provided. You cannot search for payer-specific auth requirements without knowing the payer. Return CANNOT_DETERMINE and instruct the biller to re-run the analysis with the payer name entered — this will enable a targeted search of that payer's clinical policies and auth requirement lists.`
}` : ""}

${isCoverageDenial && payerName && icd10Codes ? `COVERAGE DENIAL VERDICT RULES:
CARC 96 (and similar coverage denials: 204, 55, 56) may be a TRUE
benefits exclusion OR a misclassified medical necessity denial. This distinction drives the
entire verdict — do not assume it is a hard exclusion without searching first.

Payer IS provided (${payerName}). ICD-10 IS provided (${icd10Codes}).

STEP 1 — Search for ${payerName}'s Clinical Policy Bulletin (CPB) for CPT ${deniedStr}:
1. "${payerName} clinical policy bulletin CPT ${deniedStr} medically necessary covered"
2. "${payerName} coverage policy ${deniedStr} ${icd10Codes} criteria indication"
3. "${payerName} CPB ${deniedStr} exclusion covered medical necessity"

STEP 2 — From your search results, answer all three questions:
- Is CPT ${deniedStr} covered at all under ${payerName}'s plan when medically necessary?
- Does ICD-10 ${icd10Codes} meet the covered indications listed in the CPB?
- Is this a TRUE hard exclusion (plan never covers this procedure regardless of diagnosis)
  or a soft denial (covered when medically necessary with supporting documentation)?

STEP 3 — Verdict logic:
- CPB confirms CPT ${deniedStr} IS covered when medically necessary AND ICD-10 ${icd10Codes}
  is a listed covered indication → return LIKELY_FALSE. The denial is disputable. Populate
  appealSteps with specific steps to appeal using the CPB and medical necessity documentation.
  Cite the CPB by name/number in verdictSummary.
- CPB confirms CPT ${deniedStr} is a hard plan exclusion regardless of diagnosis, with no
  pathway to coverage → return LIKELY_TRUE.
- No CPB found (smaller/regional payer with no public policy) OR policy is ambiguous →
  return CANNOT_DETERMINE. In correctiveActions, instruct the biller to: (1) call
  ${payerName}'s provider line and request the specific CPB for CPT ${deniedStr},
  (2) ask whether there is any coverage pathway (medical necessity exception, appeals
  pathway, or formulary exception process), (3) re-run the analysis once the CPB is obtained.

PAYER NOTES BY TYPE:
- Major commercial payers (Aetna, UnitedHealthcare, BCBS, Cigna, Humana, Anthem): publish
  CPBs publicly — your search should find the current policy document.
- Medicare: CO-96 typically indicates a true non-covered service. Check for applicable ABN
  (Advance Beneficiary Notice) and whether the patient was informed. LCD/NCD path (CO-50)
  is more appropriate for medical necessity disputes under Medicare.
- Medicaid: policies vary by state. Search "[State] Medicaid fee schedule CPT ${deniedStr}"
  if the state is known.
- Regional/smaller payers: CPBs may not be publicly available. Return CANNOT_DETERMINE
  if no policy document is found.

ANTI-HALLUCINATION: Cite only the CPB you actually found via live search in this session.
Do not fabricate CPB numbers, effective dates, or policy titles from training knowledge.` : ""}

${isCoverageDenial && payerName && !icd10Codes ? `COVERAGE DENIAL — MISSING ICD-10:
Payer IS provided (${payerName}) but ICD-10 codes are NOT provided. Without a diagnosis code
you cannot determine whether the service meets the payer's medical necessity criteria for
CPT ${deniedStr}. Return CANNOT_DETERMINE. In correctiveActions, instruct the biller to:
1. Retrieve the ICD-10 diagnosis code(s) from the original claim or medical record.
2. Re-run this analysis with the ICD-10 code(s) entered — this enables a CPB search.
3. Confirm the diagnosis accurately reflects the clinical reason for the procedure.` : ""}

${isCoverageDenial && !payerName ? `COVERAGE DENIAL — MISSING PAYER:
Payer name is NOT provided. Without the payer name you cannot search for their Clinical
Policy Bulletin to determine if this is a true exclusion or a disputable medical necessity
denial. Return CANNOT_DETERMINE and instruct the biller to re-run with the payer name
entered.` : ""}

${!denialDescription ? `CUSTOM DENIAL CODE — the denial code "${denialCode}" was entered without a dictionary description (a custom code). FIRST establish the official standardized meaning of this exact CARC, populate "denialCodeDefinition" with it, and base your entire analysis on that correct meaning. Do not treat it as generic — identify what this specific code actually means.

` : ""}${rarcCode ? `RARC DEFINITION — a remark code (${rarcCode}) was provided: populate "rarcDefinition" with the official standardized meaning of this exact remark code, and treat that specific meaning as the precise reason for the denial when forming your verdict.${!rarcDescription ? " This code was not in the local dictionary, so use the standardized X12 definition you know for it — do not leave it unexplained." : ""}

` : ""}${ncciRelevant ? `NCCI SOURCE-CYCLE REPORTING — IMPORTANT:
NCCI edit files are released quarterly (effective Jan 1, Apr 1, Jul 1, Oct 1). When you cite an NCCI source, report which quarterly cycle that SOURCE reflects, so the biller can tell whether it is current.
- Populate the "ncciSourceCycle" field with the effective date or quarter STATED ON the NCCI source you actually used — e.g. "Q1 2026", "effective January 1, 2026", "April 2026 quarterly update" — copied from the page.
- If the source you cited does NOT explicitly state an effective date or quarter, set "ncciSourceCycle" to null. DO NOT infer, estimate, or guess a date — a wrong currency date is worse than none.
- If you did not use any NCCI source, set it to null.

` : ""}Determine if this is a TRUE denial (valid) or FALSE denial (should be paid). Provide specific actionable guidance.

DETAIL REQUIREMENTS — every array field must have at least 2–4 substantive items. Do not leave whyTrueDenial, whyFalseDenial, correctiveActions, appealSteps, documentationNeeded, or preventionTips as empty arrays unless there is a genuine reason. Each item should be a complete, actionable sentence specific to this denial — not a generic placeholder.

Respond ONLY in this exact JSON structure:
{"verdict":"TRUE|FALSE|LIKELY_TRUE|LIKELY_FALSE|CANNOT_DETERMINE","confidence":0-85 (max 85 if TRUE or FALSE; max 75 if LIKELY_TRUE or LIKELY_FALSE; must be 0 if CANNOT_DETERMINE),"verdictSummary":"one clear sentence explaining the verdict or why it cannot be determined","denialRuleExplained":"plain english explanation of ${denialCode}${rarcCode ? ` with remark code ${rarcCode}` : ""}","whyTrueDenial":[],"whyFalseDenial":[],"billingErrors":[],"correctiveActions":[],"appealSteps":[],"modifierGuidance":"null, OR a single advice string, OR (preferred when modifiers are present) an array of per-modifier strings each formatted '<MODIFIER> — valid/questionable: <reason>', with a final entry for any combination or sequence issue","documentationNeeded":[],"preventionTips":[],"timingAdvice":"deadline note or uncertainty disclaimer per rules","escalationPath":"general escalation process without fabricated contacts","lcdNcdReference":{"type":"LCD|NCD|NONE","articleNumber":"L##### or ###.# or null","title":"full policy title or null","url":"direct CMS URL to article or null","summary":"one sentence: does ICD-10 support coverage for this CPT under this policy, and what documentation is required"},"ncciSourceCycle":"the NCCI quarterly cycle or effective date STATED on the NCCI source you cited (e.g. 'Q1 2026' or 'effective January 1, 2026'), or null if no source states one — never guess","rarcDefinition":"STRICT RULES (Anti-Hallucination Rule 10): If a RARC description was supplied in the user prompt, output that exact text verbatim. If not supplied AND grounding returned an authoritative source (x12.org, cms.gov, wpc-edi.com), output the exact text from the source with suffix ' [verified via X12/CMS]'. If neither, output exactly 'RARC ${rarcCode || "XXX"} meaning could not be verified — manual lookup required at x12.org/codes/remittance-advice-remark-codes' and set verdict to CANNOT_DETERMINE. Null only if no RARC was provided.","denialCodeDefinition":"STRICT RULES (Anti-Hallucination Rule 11): If the CARC was described in the input, leave null. If the CARC was NOT described and grounding returned an authoritative source, output the exact X12 definition. If neither, output 'CARC ${denialCode} meaning could not be verified — manual lookup required at x12.org/codes/claim-adjustment-reason-codes' and lower confidence by 20."}`;

  // ── Grounding fires for:
  // - Medical necessity when ICD-10 codes provided (reads live LCD/NCD from CMS)
  // - NCCI bundling always (reads live quarterly CMS edit tables for the CPT pair)
  // - Auth denials when payer name is provided (searches payer's public clinical policy/auth list)
  // - Coverage denials (CO-96 etc.) when payer name AND ICD-10 are both provided (searches payer CPB)
  // - ANY denial where the RARC was provided but is unknown to the local dictionary — this is the
  //   critical anti-hallucination fix. Without grounding, the model invents RARC meanings that
  //   plausibly fit the context but are factually wrong (e.g., guessing CO-16 + unknown RARC = "missing
  //   diagnosis" when the real meaning could be "missing modifier"). Forcing grounding routes the
  //   lookup to authoritative X12/CMS sources.
  // - ANY denial where the CARC was not described by the front-end dictionary (custom/uncommon code).
  // NOTE: grounding is incompatible with response_mime_type JSON mode — extract JSON from text response
  const rarcUnverified = !!rarcCode && !rarcDescription;
  const carcUnverified = !!denialCode && !denialDescription;
  const useGrounding =
    (isMedicalNecessity && !!icd10Codes) ||
    isNcci ||
    isCodingModifier ||
    (isAuth && !!payerName) ||
    (isCoverageDenial && !!payerName && !!icd10Codes) ||
    rarcUnverified ||
    carcUnverified;

  // Use Pro for grounding cases (auth, NCCI, med necessity, coverage denial) — reliably supports Google Search.
  // Use Flash Lite for non-grounding cases (coding errors, timely filing, etc.) — fast and cheap.
  const modelEndpoint = useGrounding ? "gemini-2.5-pro" : "gemini-2.5-flash-lite";
  const maxTokens     = useGrounding ? 16000 : 4000; // thinking tokens count toward this limit
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelEndpoint}:generateContent?key=${apiKey}`;

  const requestBody = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: maxTokens,
      ...(useGrounding ? {} : { response_mime_type: "application/json" }),
    },
    ...(useGrounding ? { tools: [{ googleSearch: {} }] } : {}),
  };

  async function callGemini(body) {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const errText = await r.text();
      console.error("Gemini API error:", r.status, errText);
      if (r.status === 429) throw { status: 429, message: "Gemini rate limit reached. Wait a minute and try again. If it keeps happening, the daily quota may be used up." };
      throw { status: 502, message: `Gemini returned an error (${r.status}). Please try again shortly.` };
    }
    return r.json();
  }

  function extractJson(text) {
    // 1. Try markdown-fenced JSON block first (grounded responses often wrap in ```json ... ```)
    const fenced = text.match(/```json\s*([\s\S]*?)```/);
    if (fenced) {
      try { return JSON.parse(fenced[1].trim()); } catch {}
    }
    // 2. Try plain ``` block (no language tag)
    const plainFenced = text.match(/```\s*([\s\S]*?)```/);
    if (plainFenced) {
      try { return JSON.parse(plainFenced[1].trim()); } catch {}
    }
    // 3. Fall back to first { ... last } span
    const start = text.indexOf("{");
    const end   = text.lastIndexOf("}");
    if (start === -1 || end === -1) return null;
    try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  }

  // ── NCCI quarterly cycle helpers ──
  // The current cycle is derived deterministically from the date (NCCI releases Jan 1 / Apr 1 / Jul 1 / Oct 1).
  // The source cycle is parsed from whatever the AI reported off the page it cited. We compare the two.
  function currentNcciCycle(d = new Date()) {
    const y = d.getFullYear();
    const qIdx = Math.floor(d.getMonth() / 3); // 0..3
    const windows = ["Jan 1 – Mar 31", "Apr 1 – Jun 30", "Jul 1 – Sep 30", "Oct 1 – Dec 31"];
    return { year: y, q: qIdx + 1, label: `Q${qIdx + 1} ${y}`, window: `${windows[qIdx]}, ${y}` };
  }

  function parseCycleFromText(text) {
    if (!text || typeof text !== "string") return null;
    const t = text.toLowerCase();
    const yearMatch = t.match(/20\d{2}/);
    if (!yearMatch) return null;
    const year = parseInt(yearMatch[0], 10);

    const qMatch = t.match(/q([1-4])/);
    if (qMatch) return { year, q: parseInt(qMatch[1], 10) };

    const months = {
      january:1, february:2, march:3, april:4, may:5, june:6, july:7, august:8,
      september:9, october:10, november:11, december:12, jan:1, feb:2, mar:3,
      apr:4, jun:6, jul:7, aug:8, sept:9, sep:9, oct:10, nov:11, dec:12,
    };
    for (const name of Object.keys(months)) {
      if (t.includes(name)) return { year, q: Math.floor((months[name] - 1) / 3) + 1 };
    }

    const numDate = t.match(/(\d{1,2})[\/\-]\d{1,2}[\/\-]20\d{2}/);
    if (numDate) {
      const m = parseInt(numDate[1], 10);
      if (m >= 1 && m <= 12) return { year, q: Math.floor((m - 1) / 3) + 1 };
    }
    const iso = t.match(/20\d{2}[\/\-](\d{1,2})/);
    if (iso) {
      const m = parseInt(iso[1], 10);
      if (m >= 1 && m <= 12) return { year, q: Math.floor((m - 1) / 3) + 1 };
    }
    return null;
  }

  function buildNcciCurrency(sourceCycleText) {
    const cur = currentNcciCycle();
    const parsed = parseCycleFromText(sourceCycleText);
    let status = "unknown"; // unknown | current | outdated | ahead
    if (parsed) {
      const curRank = cur.year * 4 + cur.q;
      const srcRank = parsed.year * 4 + parsed.q;
      status = srcRank === curRank ? "current" : srcRank < curRank ? "outdated" : "ahead";
    }
    return {
      currentLabel: cur.label,
      currentWindow: cur.window,
      sourceCycleRaw: sourceCycleText || null,
      sourceLabel: parsed ? `Q${parsed.q} ${parsed.year}` : null,
      status,
    };
  }

  try {
    let geminiData;
    let usedGrounding = useGrounding;

    try {
      geminiData = await callGemini(requestBody);
    } catch (apiErr) {
      // If grounding call fails (e.g. flash-lite doesn't support it), retry without grounding
      if (useGrounding) {
        console.warn("Grounding call failed — retrying without grounding:", apiErr);
        usedGrounding = false;
        const fallbackBody = {
          ...requestBody,
          generationConfig: { temperature: 0.1, maxOutputTokens: maxTokens, response_mime_type: "application/json" },
        };
        delete fallbackBody.tools;
        try {
          geminiData = await callGemini(fallbackBody);
        } catch (fallbackErr) {
          return res.status(fallbackErr.status || 502).json({ error: fallbackErr.status ? fallbackErr.message : "Could not reach Gemini. Please try again." });
        }
      } else {
        return res.status(apiErr.status || 502).json({ error: apiErr.status ? apiErr.message : "Could not reach Gemini. Please try again." });
      }
    }

    // Auth denials REQUIRE live grounding to give a verdict.
    // If grounding was intended but fell back, returning a payer-specific verdict
    // would be hallucination — return CANNOT_DETERMINE immediately instead.
    if (useGrounding && !usedGrounding && isAuth) {
      return res.status(200).json({
        verdict: "CANNOT_DETERMINE",
        confidence: 0,
        verdictSummary: `Live search of ${payerName || "payer"} authorization policy was unavailable. Prior auth requirements are payer-specific and cannot be reliably verified from AI training data. Verify directly with ${payerName || "the payer"}.`,
        denialRuleExplained: `${denialCode}: ${denialDescription || "authorization-related denial"}. Whether this denial is valid depends entirely on ${payerName || "the payer"}'s current authorization requirements for CPT ${deniedStr}${placeOfService ? ` at POS ${placeOfService}` : ""} — this cannot be confirmed without live policy data.`,
        whyTrueDenial: [],
        whyFalseDenial: [],
        billingErrors: [],
        correctiveActions: [
          `Call ${payerName || "the payer"}'s provider line and ask specifically: does CPT ${deniedStr} require prior authorization at ${placeOfService ? `POS ${placeOfService}` : "the billed place of service"}?`,
          "Request a copy of the current authorization requirements list for this CPT and setting.",
          "Check the payer's provider portal for a real-time auth requirement lookup.",
          "If authorization was actually obtained, locate the auth number and resubmit with it on the claim.",
        ],
        appealSteps: [
          "Pull the original remittance advice and confirm the authorization denial is the only reason listed.",
          "If auth was obtained prior to service, submit first-level appeal with the authorization number and approval documentation.",
          "If auth was not obtained, check whether the payer allows retrospective authorization for this CPT code.",
          "Submit a written appeal explaining the clinical urgency if retrospective auth is denied.",
        ],
        modifierGuidance: null,
        documentationNeeded: [
          "Prior authorization number (if obtained)",
          `${payerName || "Payer"}'s current auth requirement list for CPT ${deniedStr}`,
          placeOfService ? `Confirmation that POS ${placeOfService} requires auth for this CPT` : "Place of service documentation",
        ],
        preventionTips: [
          `Verify ${payerName || "payer"} auth requirements for CPT ${deniedStr} at every place of service before scheduling.`,
          "Use the payer's provider portal or call the auth line at least 3–5 business days before the procedure.",
          "Document the auth number, approval date, and approving agent name on every case.",
        ],
        timingAdvice: "Verify the exact appeal deadline directly with the payer — do not rely on an estimate.",
        escalationPath: "First-level internal appeal → second-level appeal or peer-to-peer review → external independent review → state insurance commissioner if applicable.",
        lcdNcdReference: { type: "NONE", articleNumber: null, title: null, url: null, summary: null },
        wasGrounded: false,
        sources: null,
      });
    }

    // Coverage denials also need live grounding to determine if it's a true exclusion.
    // If grounding falls back, provide a CANNOT_DETERMINE with clear biller instructions.
    if (useGrounding && !usedGrounding && isCoverageDenial) {
      return res.status(200).json({
        verdict: "CANNOT_DETERMINE",
        confidence: 0,
        verdictSummary: `Live search of ${payerName || "payer"} clinical policy was unavailable. Cannot determine whether CPT ${deniedStr} is a true plan exclusion or a disputable medical necessity denial without reviewing the payer's Clinical Policy Bulletin.`,
        denialRuleExplained: `${denialCode}: ${denialDescription || "coverage denial"}. This may be a true exclusion or a misclassified medical necessity denial — the distinction requires reviewing ${payerName || "the payer"}'s Clinical Policy Bulletin for CPT ${deniedStr}.`,
        whyTrueDenial: [],
        whyFalseDenial: [],
        billingErrors: [],
        correctiveActions: [
          `Call ${payerName || "the payer"}'s provider line and request the Clinical Policy Bulletin (CPB) for CPT ${deniedStr}.`,
          "Ask specifically: is this a hard plan exclusion, or is there a coverage pathway if medical necessity is documented?",
          "Retrieve the ICD-10 diagnosis code from the claim and confirm it accurately reflects the clinical indication.",
          "Re-run this analysis once the CPB is obtained for a specific verdict.",
        ],
        appealSteps: [
          "Submit a first-level appeal with the medical record documenting the clinical necessity for the procedure.",
          "Include the treating provider's letter of medical necessity citing the diagnosis and clinical findings.",
          "Reference any applicable CPB language that supports coverage under medical necessity criteria.",
          "If the first appeal is denied, request an external independent review.",
        ],
        modifierGuidance: null,
        documentationNeeded: [
          `${payerName || "Payer"}'s Clinical Policy Bulletin for CPT ${deniedStr}`,
          "ICD-10 diagnosis code(s) from the original claim",
          "Letter of medical necessity from the treating provider",
          "Clinical documentation supporting medical necessity (operative notes, office notes, imaging reports)",
        ],
        preventionTips: [
          `Before scheduling CPT ${deniedStr}, verify coverage under the patient's specific ${payerName || "payer"} plan benefit.`,
          "Obtain the payer's CPB for procedures that are commonly denied as non-covered.",
          "Ensure the diagnosis code accurately and specifically reflects the medical indication.",
        ],
        timingAdvice: "Verify the exact appeal deadline directly with the payer — do not rely on an estimate.",
        escalationPath: "First-level internal appeal → second-level appeal → external independent review → state insurance commissioner if applicable.",
        lcdNcdReference: { type: "NONE", articleNumber: null, title: null, url: null, summary: null },
        wasGrounded: false,
        sources: null,
      });
    }

    // ── ANTI-HALLUCINATION GUARD: unverified RARC + grounding fallback ──
    // If grounding was triggered specifically because the RARC was unknown to the local
    // dictionary, but grounding failed and fell back to no-search mode, the model has no
    // authoritative source for the RARC meaning. Returning a verdict here would be
    // hallucination (this is exactly what produced "N822 = missing diagnosis" before).
    // Return CANNOT_DETERMINE with a clear instruction to look up the code manually.
    if (useGrounding && !usedGrounding && rarcUnverified && !isAuth && !isCoverageDenial) {
      return res.status(200).json({
        verdict: "CANNOT_DETERMINE",
        confidence: 0,
        verdictSummary: `RARC ${rarcCode} is not in the local dictionary and live verification via X12/CMS was unavailable. A verdict based on guessed RARC meaning would be unreliable. Look up ${rarcCode} at x12.org/codes/remittance-advice-remark-codes before deciding next action.`,
        denialRuleExplained: `${denialCode}${denialDescription ? ` (${denialDescription})` : ""} was reported alongside remark code ${rarcCode}. Because ${rarcCode} could not be verified against an authoritative source in this session, the specific reason for the denial cannot be stated.`,
        whyTrueDenial: [],
        whyFalseDenial: [],
        billingErrors: [],
        correctiveActions: [
          `Manually verify the official meaning of RARC ${rarcCode} at https://x12.org/codes/remittance-advice-remark-codes`,
          `Cross-check with your MAC or payer remittance code reference for ${rarcCode}`,
          "Once the RARC meaning is confirmed, re-run this analysis with the description filled in, or apply the correction directly.",
        ],
        appealSteps: [
          "Do not file an appeal until the RARC meaning is confirmed — appeals based on misunderstood codes typically fail.",
          "If the verified RARC indicates a billing error (missing modifier, missing info), submit a corrected claim instead of an appeal.",
          "If the verified RARC indicates a coverage or medical-necessity issue, follow your standard appeal workflow with supporting documentation.",
        ],
        modifierGuidance: null,
        documentationNeeded: [
          `Official X12/CMS definition of RARC ${rarcCode}`,
          "Original EOB/ERA showing the CARC + RARC combination",
          "Claim line detail (CPT, modifiers, units, charge, paid amount)",
        ],
        preventionTips: [
          "Maintain an up-to-date internal RARC reference — X12 updates the master list at least three times per year (Jan/Jun/Oct).",
          "When a new RARC appears, document its meaning in your team knowledge base before working the denial.",
        ],
        timingAdvice: "Verify the exact appeal deadline directly with the payer — do not rely on an estimate.",
        escalationPath: "Resolve the code-meaning lookup first; escalation path depends on the verified denial reason.",
        lcdNcdReference: { type: "NONE", articleNumber: null, title: null, url: null, summary: null },
        rarcDefinition: `RARC ${rarcCode} meaning could not be verified — manual lookup required at x12.org/codes/remittance-advice-remark-codes`,
        wasGrounded: false,
        sources: null,
      });
    }

    // Safety check first
    if (!geminiData?.candidates?.length) {
      return res.status(500).json({ error: "The AI blocked this response due to safety filters. Try simplifying your context." });
    }

    // Gemini can split one answer across several parts; join them and skip any thinking parts.
    const rawText = (geminiData.candidates[0]?.content?.parts || []).filter(p => p?.text && !p.thought).map(p => p.text).join("");
    const cutOff = geminiData.candidates[0]?.finishReason === "MAX_TOKENS";
    const cutOffError = "The AI's answer was cut off before it finished. Please try again, or shorten the additional context.";
    if (!rawText) {
      return res.status(500).json({ error: cutOff ? cutOffError : "AI returned an empty response. Please try again." });
    }

    // Parse JSON — for grounded calls extract from prose, for JSON-mode parse directly
    let parsed = usedGrounding ? extractJson(rawText) : (() => { try { return JSON.parse(rawText); } catch { return null; } })();

    if (!parsed) {
      // Last resort: try extractJson even on non-grounded responses
      parsed = extractJson(rawText);
      if (!parsed) {
        console.error("Failed to parse Gemini output:", rawText.slice(0, 500));
        return res.status(500).json({ error: cutOff ? cutOffError : "AI returned an unreadable format. Please try again." });
      }
    }

    parsed = { ...enforceVerdictRules(parsed), bundlingHeadline: null }; // set only from the CMS data below

    // Extract grounding source links if present
    const groundingChunks = geminiData.candidates[0]?.groundingMetadata?.groundingChunks || [];
    const sources = groundingChunks
      .filter(c => c?.web?.uri && c?.web?.title)
      .map(c => ({ url: c.web.uri, title: c.web.title }))
      .filter((s, i, arr) => arr.findIndex(x => x.url === s.url) === i)
      .slice(0, 5);

    // The AI's own verdict is kept, so the card can go back to it after an earlier surgery is ruled out.
    const aiVerdict = { verdict: parsed.verdict, confidence: parsed.confidence, verdictSummary: parsed.verdictSummary };
    if (isBundling) parsed = { ...parsed, ...decide({ carc, rarc: rarcCode, bundlingCheck, followUp, deniedStr, ai: aiVerdict, sourced: usedGrounding && sources.length > 0 }) };

    // Verify any LCD/Article number the model cited against the authoritative table,
    // so fabricated "governing policy" numbers get flagged instead of trusted.
    let lcdVerification = null;
    const citedLcd = parsed?.lcdNcdReference?.articleNumber;
    if (citedLcd && parsed?.lcdNcdReference?.type && parsed.lcdNcdReference.type !== "NONE") {
      const v = await verifyCmsDocument(citedLcd);
      if (v && v.notFound) lcdVerification = { cited: citedLcd, status: "NOT_FOUND" };
      else if (v)          lcdVerification = { cited: citedLcd, status: classifyDocStatus(v.status), title: v.title, url: v.url, docStatus: v.status };
    }

    return res.status(200).json({
      ...parsed,
      sources: sources.length > 0 ? sources : null,
      wasGrounded: usedGrounding && sources.length > 0,
      bundlingCheck,
      followUp,
      aiVerdict,
      ncciCurrency: ncciRelevant && !bundlingCheck?.results.length ? buildNcciCurrency(parsed.ncciSourceCycle) : null,
      coverageCheck,
      lcdVerification,
    });

  } catch (err) {
    console.error("Critical server error:", err);
    return res.status(500).json({ error: "Internal server error. Please try again later." });
  }
}
