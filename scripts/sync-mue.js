#!/usr/bin/env node
/**
 * sync-mue.js: copies the CMS unit limits (Medically Unlikely Edits, practitioner table) into Supabase.
 *
 *   node sync-mue.js --check   Reads the newest file and reports. Writes nothing.
 *   node sync-mue.js           Loads every quarter that is on the CMS page. Quarters loaded before are kept.
 *
 * Same settings and same AMA licence as sync-ncci.js. Run mue-setup.sql once first.
 * A quarter goes live only after its file was read and saved in full.
 */
const { createHash } = require("crypto");
const { get, db, textFromZip, licenceAccepted, SITE } = require("./sync-ncci.js");
const CHECK = process.argv.includes("--check");
const PAGE = "/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-medically-unlikely-edits-mues";
const MIN_CODES = Number(process.env.MUE_MIN_CODES || 8000);

// Practitioner tables on the CMS page, newest first. CMS has written both "q1-2027" and "2027-q1".
function tables(html) {
  const out = new Map();
  for (const m of html.matchAll(/href="([^"]*\.zip)"/gi)) {
    const path = decodeURIComponent(m[1].replace(/&amp;/g, "&")).match(/\/files\/zip\/[\w.-]+\.zip$/i)?.[0] || "";
    if (!/practitioner/i.test(path) || !/mue/i.test(path) || /addition|deletion|revision|change|dme|outpatient/i.test(path)) continue;
    const a = path.match(/q([1-4])[-_]?(20\d\d)/i), b = path.match(/(20\d\d)[-_]?q([1-4])/i);
    const quarter = a ? `${a[2]}Q${a[1]}` : b ? `${b[1]}Q${b[2]}` : "";
    if (quarter && !out.has(quarter)) out.set(quarter, { quarter, path });
  }
  return [...out.values()].sort((a, b) => b.quarter.localeCompare(a.quarter));
}

// Code | limit | "3 Date of Service Edit: Clinical" | rationale
const ROW = /^"?([A-Z0-9]{5})"?\s*[\t,]\s*"?(\d{1,6})"?\s*[\t,]\s*"?([123])\b[^"\t,]*"?\s*(?:[\t,]\s*"?([^"\t]*))?/;
function readLimits(text) {
  const codes = new Map(), odd = [];
  for (const line of text.split(/\r?\n/)) {
    const m = ROW.exec(line);
    if (m) codes.set(m[1], { code: m[1], units: +m[2], mai: +m[3], why: (m[4] || "").trim().slice(0, 200) });
    else if (/^"?(?=[A-Z0-9]*\d)[A-Z0-9]{5}"?\s*[\t,]/.test(line)) odd.push(line.slice(0, 160));
  }
  return { codes: [...codes.values()], odd };
}

async function main() {
  await licenceAccepted();
  const list = tables((await get(SITE + PAGE, {}, "CMS unit limits page")).toString("utf8"));
  if (!list.length) throw new Error("No practitioner table was found on the CMS page. CMS may have changed the page.");
  const loaded = CHECK ? new Map() : new Map((await db("mue_releases?select=quarter,release")).map(r => [r.quarter, r.release]));
  console.log(`On CMS: ${list.map(t => t.quarter).join(", ")}. Loaded now: ${[...loaded.keys()].join(", ") || "none"}.`);
  for (const t of CHECK ? list.slice(0, 1) : list) {
    const zip = await get(SITE + t.path, {}, t.quarter);
    // CMS can replace a file under the same name, so the contents are compared, not the name.
    const release = `${t.quarter}-${createHash("sha256").update(zip).digest("hex").slice(0, 10)}`;
    if (loaded.get(t.quarter) === release) { console.log(`${t.quarter}: already up to date.`); continue; }
    const text = textFromZip(zip, t.quarter), { codes, odd } = readLimits(text), n = k => codes.filter(c => c.mai === k).length;
    console.log(`${t.quarter}: ${codes.length.toLocaleString("en-US")} codes. Per line: ${n(1)}, per day by policy: ${n(2)}, per day clinical: ${n(3)}.`);
    if (codes.length < MIN_CODES || odd.length > codes.length / 200 || !n(1) || !n(2) || !n(3)) {
      console.log("First lines of the file:\n" + text.split(/\r?\n/).slice(0, 12).map(l => JSON.stringify(l.slice(0, 200))).join("\n"));
      if (odd.length) console.log(`${odd.length} lines not understood, such as:\n` + odd.slice(0, 5).join("\n"));
      throw new Error(`${t.quarter}: the file doesn't look complete. Nothing was changed.`);
    }
    if (CHECK) continue;
    await db(`mue_limits?release=eq.${release}`, { method: "DELETE" });
    for (let i = 0; i < codes.length; i += 4000)
      await db("mue_limits?on_conflict=release,code", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(codes.slice(i, i + 4000).map(c => ({ release, ...c }))) });
    await db("mue_releases?on_conflict=quarter", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ quarter: t.quarter, release, file: t.path, code_count: codes.length, loaded_at: new Date().toISOString() }]) });
    if (loaded.has(t.quarter)) await db(`mue_limits?release=eq.${loaded.get(t.quarter)}`, { method: "DELETE" });
  }
  console.log(CHECK ? "CHECK OK. Nothing was written." : "UNIT LIMITS SYNC COMPLETE.");
}
if (require.main === module) main().catch(e => { console.error(`FAILED: ${e.message}`); process.exit(1); });
module.exports = { tables, readLimits };
