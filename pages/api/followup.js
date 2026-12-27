// pages/api/followup.js
// Two more reasons for an "inclusive" denial, from the CMS physician fee schedule saved in Supabase:
//   1. the service falls in the follow-up (global) period of an earlier surgery
//   2. the code is never paid separately (status B)
// It also decides which headline a bundling denial gets. No AI is used here, and dates are never sent to the AI.
import { parseLines, bundlingVerdict } from "./bundling";

const isVisit = c => /^(99(20[2-5]|21[1-5]|2[2-9]\d|[34]\d\d)|92002|92004|92012|92014)$/.test(c);
const isSurgical = c => /^[1-6]\d{4}$/.test(c);
const time = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") && !Number.isNaN(Date.parse(d)) ? Date.parse(d) : null);
const DECIDED = ["97", "231", "234", "236"]; // CO-59 and B15 often have another cause, so the AI decides those

async function db(path) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NOT_CONFIGURED");
  const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Supabase ${path.split("?")[0]}: ${res.status}`);
  return res.json();
}

// CMS can change a code's follow-up days each year, so the file for that date's year is used.
async function feeSchedule(codes, year) {
  const releases = await db("pfs_releases?select=year,release&order=year.desc");
  if (!releases.length) return null;
  const use = releases.find(r => r.year <= year) || releases[releases.length - 1];
  const rows = await db(`pfs_codes?release=eq.${use.release}&code=in.(${codes.join(",")})&select=code,status,glob`);
  return { release: use.release, year: use.year, codes: new Map(rows.map(r => [r.code, r])) };
}

const label = r => r.release.split("-")[0]; // "RVU26D"

export async function checkFollowUp({ billedStr, deniedStr, dateOfService, rarc, surgeryCpt, surgeryDate }) {
  const denied = parseLines(deniedStr), lines = [...denied, ...parseLines(billedStr)];
  const codes = [...new Set(denied.map(l => l.code))].slice(0, 10);
  const mods = [...new Set(denied.flatMap(l => l.modifiers))];
  const out = {
    code99024: lines.some(l => l.code === "99024"),
    modifiers: mods.filter(m => ["24", "58", "78", "79"].includes(m)),
    remark: String(rarc || "").toUpperCase() === "M144",
    // Modifiers that belong to the other kind of code.
    wrongModifiers: [...new Map(denied.flatMap(l => l.modifiers.filter(m => (isSurgical(l.code) && ["24", "25", "57"].includes(m)) || (isVisit(l.code) && ["58", "78", "79"].includes(m)))
      .map(m => [`${l.code}-${m}`, { code: l.code, modifier: m, forVisits: isSurgical(l.code) }]))).values()],
    neverPaid: [], surgery: null, issue: null, release: null,
  };
  out.signal = out.code99024 || out.modifiers.length > 0 || out.remark;
  if (!codes.length) return out;
  const dos = time(dateOfService), day = time(surgeryDate), surgeries = [...new Set(parseLines(surgeryCpt).map(l => l.code))].slice(0, 6);
  try {
    const now = await feeSchedule(codes, new Date(dos ?? Date.now()).getUTCFullYear());
    if (!now) { out.issue = "NOT_LOADED"; }
    else {
      out.release = label(now);
      out.neverPaid = codes.filter(c => now.codes.get(c)?.status === "B");
    }
    if (surgeries.length || surgeryDate) {
      if (!surgeries.length || day === null) out.surgery = { problem: "INCOMPLETE" };
      else if (dos === null) out.surgery = { problem: "NO_DATE" };
      else if (!now) out.surgery = { problem: "NOT_LOADED" };
      else {
        const days = Math.round((dos - day) / 86400000);
        if (days < -1) out.surgery = { problem: "AFTER", days };
        else {
          const then = await feeSchedule(surgeries, new Date(day).getUTCFullYear());
          out.surgery = { days, date: surgeryDate, release: label(then), yearUsed: then.year, items: surgeries.map(code => {
            const glob = then.codes.get(code)?.glob || null, period = /^0\d0$/.test(glob || "") ? +glob : null;
            // Major surgery (90 days) also covers the day before. Zero-day codes cover only the same day.
            const inside = period === null ? null : days === -1 ? period === 90 : days <= period;
            return { code, glob, period, inside };
          }) };
        }
      }
    }
  } catch (e) {
    console.error("follow-up check:", e.message);
    out.issue = e.message === "NOT_CONFIGURED" ? "NOT_CONFIGURED" : "LOOKUP_FAILED";
    if (surgeries.length || surgeryDate) out.surgery = { problem: "LOOKUP_FAILED" };
  }
  return out;
}

const list = a => a.join(" and ");
// One headline for the denial. CMS facts come first, then the earlier surgery, then the AI's own verdict with its sources.
export function decide({ carc, rarc, bundlingCheck, followUp, deniedStr, ai, sourced }) {
  const own = { bundlingHeadline: null, verdict: ai.verdict, confidence: ai.confidence, verdictSummary: ai.verdictSummary };
  if (!DECIDED.includes(String(carc))) return own;
  const denied = [...new Set(parseLines(deniedStr).map(l => l.code))];
  const head = (bundlingHeadline, verdict, verdictSummary) => ({ bundlingHeadline, verdict, confidence: ["RIGHT", "WRONG"].includes(bundlingHeadline) ? 75 : 0, verdictSummary });
  const f = followUp || {};
  if (denied.length && denied.every(c => f.neverPaid?.includes(c)))
    return head("RIGHT", "LIKELY_TRUE", `Medicare never pays ${list(denied)} separately, so ${denied.length > 1 ? "they are" : "it is"} always included in another service.`);

  const m144 = String(rarc || "").toUpperCase() === "M144"; // the payer itself says it's about surgery care
  const pair = m144 ? null : bundlingVerdict(bundlingCheck);
  if (pair && pair.verdict === "LIKELY_TRUE") return pair;

  const s = f.surgery, inside = s?.items?.filter(i => i.inside) || [], unknown = s?.items?.filter(i => i.inside === null) || [];
  if (inside.length) {
    const top = inside.reduce((a, b) => (b.period > a.period ? b : a));
    return head("NOTES", "CANNOT_DETERMINE", `${list(denied)} falls inside the ${top.period}-day follow-up period of ${top.code}. It's included in that surgery, unless the notes show an exception.`);
  }
  const checked = s?.items && !unknown.length;
  if ((f.signal && !checked) || unknown.length)
    return head("SURGERY", "CANNOT_DETERMINE", "The denial may be about an earlier surgery, because payment for a surgery also covers its normal follow-up care. Find that surgery first.");
  if (pair) return pair;
  if (!bundlingCheck?.results?.length && !checked) return own; // the pair couldn't be checked, so nothing to add
  // No CMS edit: the AI searched the payer's policy. Its verdict counts only if that search returned sources.
  return sourced ? own : head("PAYER", "CANNOT_DETERMINE", "CMS has no bundling edit for these codes, and the search didn't find a payer policy to support a verdict.");
}

// For the AI: what the claim itself shows, and where to search. No dates.
export function followUpBlock(f, { bundlingCheck, payerName, deniedStr }) {
  let text = "";
  if (f?.neverPaid.length) text += `CMS FEE SCHEDULE: ${f.neverPaid.join(", ")} has status B, so Medicare never pays it separately. No modifier changes that.\n`;
  if (f?.signal) text += `EARLIER SURGERY: this claim shows ${[f.code99024 && "99024 (follow-up visit already covered by a surgery's payment)", f.modifiers.length && `modifier ${f.modifiers.join(", ")} on the denied line (used after an earlier surgery)`, f.remark && "remark code M144 (care before or after surgery is included)"].filter(Boolean).join(" and ")}. The most likely cause is the follow-up period of an earlier surgery that isn't on this claim. Say so FIRST. Do not call the denial incorrect before that surgery's CPT, date and follow-up days are known.\n`;
  if (bundlingCheck?.results.some(r => r.outcome === "NO_EDIT")) text += `PAYER POLICY SEARCH: CMS has no edit for this pair, so search ${payerName ? `${payerName}'s` : "the payer's"} OWN current bundling, rebundling, global surgery or reimbursement policy for ${deniedStr.replace(/\s*\[[^\]]*\]/g, "")} first. Prefer the payer's own website over billing blogs. Base the verdict only on what you find in this session and name the document. If you find no policy from this payer, say that plainly in verdictSummary and return CANNOT_DETERMINE. The absence of a CMS edit alone does not prove the denial wrong.\n`;
  return text && `${text}\n`;
}

// The biller adds the earlier surgery on the result card. The answer is updated without running the AI again.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const b = req.body || {}, text = (v, n = 2000) => String(v || "").slice(0, n);
  const input = { billedStr: text(b.billedStr), deniedStr: text(b.deniedStr), dateOfService: text(b.dateOfService, 10), rarc: text(b.rarc, 10), surgeryCpt: text(b.surgeryCpt, 100), surgeryDate: text(b.surgeryDate, 10) };
  const followUp = await checkFollowUp(input), ai = b.ai || {};
  return res.status(200).json({ followUp, ...decide({ ...input, carc: text(b.carc, 5), bundlingCheck: b.bundlingCheck || null, followUp, sourced: !!b.sourced,
    ai: { verdict: text(ai.verdict, 20), confidence: Number(ai.confidence) || 0, verdictSummary: text(ai.verdictSummary) } }) });
}
