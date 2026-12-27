// pages/api/bundling.js
// Bundling (NCCI) check from the CMS edits saved in Supabase. No AI is used here: the pair, the modifier
// indicator and the dates come straight from the CMS files. The date of service is used only for this lookup.
const CODE = /^(?:[A-Z]\d{4}|\d{4}[A-Z0-9])$/;
// Modifiers CMS accepts for getting past an edit when the indicator is 1.
const NCCI_MODIFIERS = new Set("E1 E2 E3 E4 FA F1 F2 F3 F4 F5 F6 F7 F8 F9 TA T1 T2 T3 T4 T5 T6 T7 T8 T9 LT RT LC LD RC LM RI 24 25 27 57 58 59 78 79 91 XE XS XP XU".split(" "));
const isVisit = c => /^(99(20[2-5]|21[1-5]|2[2-9]\d|[34]\d\d)|92002|92004|92012|92014)$/.test(c);

// "12345-59-RT [K92.1], 67890" -> [{ code, modifiers }]
export function parseLines(str) {
  return String(str || "").toUpperCase().replace(/\[[^\]]*\]/g, " ").split(/[,;\s]+/).map(x => x.split("-"))
    .filter(p => CODE.test(p[0])).map(([code, ...m]) => ({ code, modifiers: m.filter(x => /^[A-Z0-9]{2}$/.test(x)) }));
}
const day = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") && !Number.isNaN(Date.parse(d)) ? d.replace(/-/g, "") : null);
const show = d => (d ? `${d.slice(4, 6)}/${d.slice(6)}/${d.slice(0, 4)}` : null);

async function db(path) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NOT_CONFIGURED");
  const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Supabase ${path.split("?")[0]}: ${res.status}`);
  return res.json();
}

// Every edit in a saved row for one column 2 code. A pair can be listed more than once over the years.
const editsFor = (text, col2) => String(text || "").split("|").filter(e => e.startsWith(`${col2},`)).map(e => {
  const [, from, to, indicator, why] = e.split(",");
  return { from, to: to || null, indicator, why: +why };
});
// An edit whose end date equals its start date was withdrawn and never applied.
const activeOn = (e, date) => e.indicator !== "9" && e.to !== e.from && e.from <= date && (!e.to || date <= e.to);

export async function checkBundling({ billedStr, deniedStr, dateOfService }) {
  const denied = parseLines(deniedStr), billed = parseLines(billedStr);
  const dos = day(dateOfService), date = dos || new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const out = { issue: null, date: show(date), dateGiven: !!dos, version: null, results: [] };
  const all = [...new Set([...denied, ...billed].map(l => l.code))].slice(0, 25);
  if (!denied.length) return { ...out, issue: "NO_CPT" };
  if (all.length < 2) return { ...out, issue: "NO_OTHER_CODE" };
  let rows, meta;
  try {
    meta = (await db("ncci_meta?id=eq.1&select=version,reasons"))[0];
    if (!meta?.version) return { ...out, issue: "NOT_LOADED" };
    rows = new Map((await db(`ncci_edits?version=eq.${meta.version}&col1=in.(${all.join(",")})&select=col1,edits`)).map(r => [r.col1, r.edits]));
  } catch (e) {
    console.error("bundling check:", e.message);
    return { ...out, issue: e.message === "NOT_CONFIGURED" ? "NOT_CONFIGURED" : "LOOKUP_FAILED" };
  }
  out.version = meta.version;
  const mods = code => [...new Set([...denied, ...billed].filter(l => l.code === code).flatMap(l => l.modifiers))];
  for (const code of [...new Set(denied.map(l => l.code))].filter(c => all.includes(c))) {
    const pairs = [], ended = [];
    for (const other of all.filter(c => c !== code)) {
      for (const [col1, col2] of [[other, code], [code, other]]) {
        const found = editsFor(rows.get(col1), col2), live = found.find(e => activeOn(e, date));
        const row = e => ({ other, deniedIsIncluded: col2 === code, indicator: e.indicator, reason: meta.reasons?.[e.why] || "" });
        if (live) pairs.push(row(live));
        else for (const e of found.filter(e => e.indicator !== "9" && e.to !== e.from)) ended.push({ ...row(e), from: show(e.from), to: show(e.to) });
      }
    }
    const inside = pairs.filter(p => p.deniedIsIncluded), locked = inside.filter(p => p.indicator === "0"), open = inside.filter(p => p.indicator === "1");
    // The modifier has to be on this code or on the code it is paired with.
    for (const p of open) p.modifiers = [...mods(code), ...mods(p.other)].filter((m, i, a) => NCCI_MODIFIERS.has(m) && a.indexOf(m) === i);
    const outcome = locked.length ? "INCLUDED_NO_MODIFIER" : open.some(p => !p.modifiers.length) ? "INCLUDED_CHECK_NOTES"
      : open.length ? "MODIFIER_ON_CLAIM" : pairs.length ? "OTHER_CODE_INCLUDED" : "NO_EDIT";
    const lead = locked.length ? locked : open.some(p => !p.modifiers.length) ? open.filter(p => !p.modifiers.length) : open.length ? open : pairs;
    out.results.push({ code, outcome, with: lead.map(p => p.other), reason: lead[0]?.reason || "", indicator: lead[0]?.indicator ?? null, modifiers: outcome === "MODIFIER_ON_CLAIM" ? [...new Set(open.flatMap(p => p.modifiers))] : [],
      visit: isVisit(code), ended: pairs.length ? [] : ended.slice(0, 2) });
  }
  return out;
}

const SENTENCE = {
  INCLUDED_NO_MODIFIER: r => `CMS includes ${r.code} in ${r.with.join(" and ")}, and no modifier can separate them.`,
  INCLUDED_CHECK_NOTES: r => `CMS includes ${r.code} in ${r.with.join(" and ")} unless the notes show it was separate. No modifier that separates them was entered.`,
  MODIFIER_ON_CLAIM: r => `CMS includes ${r.code} in ${r.with.join(" and ")}, but modifier ${r.modifiers.join(", ")} can separate them if the notes support it.`,
  OTHER_CODE_INCLUDED: r => `In the CMS edits, ${r.with.join(" and ")} is included in ${r.code}, not the other way around. The payer may have denied the wrong code.`,
  NO_EDIT: r => `CMS has no active bundling edit between ${r.code} and the other codes entered.`,
};

// Facts for the AI, so its explanation can't contradict the CMS data.
export function bundlingBlock(check) {
  if (!check?.results.length) return "";
  return `OFFICIAL CMS NCCI RESULT (version ${check.version}, checked for ${check.dateGiven ? "the date of service" : "today's edits"}). Treat it as ground truth. Do NOT contradict it with web results or memory, and do not name any other column 1/column 2 pair:
${check.results.map(r => `- ${SENTENCE[r.outcome](r)}${r.reason ? ` CMS reason: ${r.reason}.` : ""}`).join("\n")}
For a payer other than Medicare, NCCI is a strong reference but the payer can have its own bundling rules. Where there is no CMS edit, possible causes are a surgery's follow-up (global) period, a service that is never paid separately, or the payer's own rule: say these must be checked, not which one it is. Never advise adding a modifier only to get paid.

`;
}

// The verdict follows the CMS data, not the AI, when every denied code has the same clear result.
export function bundlingVerdict(check) {
  const kinds = [...new Set((check?.results || []).map(r => r.outcome))];
  const included = kinds.length > 0 && kinds.every(k => k.startsWith("INCLUDED"));
  const verdict = included ? "LIKELY_TRUE" : kinds.length === 1 && ["MODIFIER_ON_CLAIM", "OTHER_CODE_INCLUDED"].includes(kinds[0]) ? "LIKELY_FALSE" : null;
  const headline = kinds.includes("INCLUDED_CHECK_NOTES") ? "NOTES" : included ? "RIGHT" : "WRONG";
  return verdict && { bundlingHeadline: headline, verdict, confidence: 75, verdictSummary: check.results.map(r => SENTENCE[r.outcome](r)).join(" ") };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { billedStr, deniedStr, dateOfService } = req.body || {};
  return res.status(200).json(await checkBundling({ billedStr: String(billedStr || "").slice(0, 2000), deniedStr: String(deniedStr || "").slice(0, 2000), dateOfService }));
}
