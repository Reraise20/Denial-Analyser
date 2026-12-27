#!/usr/bin/env node
/**
 * sync-ncci.js: copies the CMS bundling edits (NCCI procedure-to-procedure, practitioner files) into Supabase.
 *
 *   node sync-ncci.js --check   Reads the first file and reports. Writes nothing.
 *   node sync-ncci.js           Loads the newest version if it isn't loaded yet.
 *
 * Needs Node 18+, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. No packages to install.
 *
 * Licence: CMS shows the AMA licence for CPT before these downloads. A person has to read and accept it once:
 * run the workflow by hand and tick the box (ACCEPT_LICENSE=true). The date is saved, so later runs can go ahead.
 *
 * Safety: the new version goes live only after every file was read and every row was saved. If anything fails,
 * the version that is already live stays in use.
 */
const zlib = require("zlib");
const CHECK = process.argv.includes("--check");
const SITE = process.env.NCCI_SITE || "https://www.cms.gov";
const PAGE = "/medicare/coding-billing/national-correct-coding-initiative-ncci-edits/medicare-ncci-procedure-procedure-ptp-edits";
const LICENSE = "https://www.cms.gov/license/ama";
const DB_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const DB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const MIN_ROWS = Number(process.env.NCCI_MIN_ROWS || 2000000);
const RETRY_MS = Number(process.env.SYNC_RETRY_MS || 3000);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, options = {}, label = url) {
  let last;
  for (let i = 0; i < 5; i++) {
    if (i) await sleep(RETRY_MS * i);
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(180000) });
      if (res.status === 429 || res.status >= 500) { last = new Error(`${label}: HTTP ${res.status}`); continue; }
      if (!res.ok) throw Object.assign(new Error(`${label}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`), { final: true });
      // The body can also break off half-way, so it is read inside the retry.
      return Buffer.from(await res.arrayBuffer());
    } catch (e) { if (e.final) throw e; last = new Error(`${label}: ${e.cause?.code || e.message}`); }
  }
  throw last;
}
const db = async (path, options = {}) => {
  const body = await get(`${DB_URL}/rest/v1/${path}`, { ...options, headers: { apikey: DB_KEY, Authorization: `Bearer ${DB_KEY}`, "Content-Type": "application/json", ...options.headers } }, `Supabase ${path.split("?")[0]}`);
  return body.length ? JSON.parse(body) : null;
};

// Newest complete set of practitioner files on the CMS page.
function newestSet(html) {
  const sets = new Map();
  for (const m of html.matchAll(/href="([^"]*ptp-edits-ccipra-v[^"]*\.zip)"(?=([\s\S]{0,400}))/gi)) {
    const href = decodeURIComponent(m[1].replace(/&amp;/g, "&"));
    const p = href.match(/(\/files\/zip\/[\w.-]*ccipra-v(\d+)r(\d+)-f(\d+)\.zip)$/i);
    if (!p) continue;
    const version = `v${p[2]}r${p[3]}`, set = sets.get(version) || { version, rank: +p[2] * 100 + +p[3], files: new Map() };
    const text = m[2].split(/href=/i)[0].replace(/<[^>]+>/g, " ");
    set.files.set(+p[4], { path: p[1], records: +(text.match(/([\d,]{5,})\s*records/i)?.[1] || "0").replace(/,/g, "") });
    sets.set(version, set);
  }
  const best = [...sets.values()].sort((a, b) => b.rank - a.rank)[0];
  if (!best) throw new Error("No practitioner files were found on the CMS page. CMS may have changed the page.");
  const files = [...best.files].sort((a, b) => a[0] - b[0]);
  if (files.some(([n], i) => n !== i + 1)) throw new Error(`${best.version}: a file is missing from the CMS page (${files.map(f => f[0])}).`);
  return { version: best.version, files: files.map(f => f[1]) };
}

// The text file inside a zip. Reads the zip's own directory, so it needs no package.
// pick: optional, chooses the file by name.
function textFromZip(buf, name, pick) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error(`${name} is not a zip file. It starts with: ${buf.subarray(0, 60).toString("latin1").replace(/\s+/g, " ")}`);
  let at = buf.readUInt32LE(end + 16);
  const names = [], open = new Map();
  for (let i = buf.readUInt16LE(end + 10); i > 0; i--) {
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), len = buf.readUInt16LE(at + 28);
    const file = buf.subarray(at + 46, at + 46 + len).toString("utf8"), local = buf.readUInt32LE(at + 42);
    names.push(file);
    open.set(file, () => {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28), data = buf.subarray(start, start + size);
      return (method === 0 ? data : zlib.inflateRawSync(data)).toString("latin1");
    });
    at += 46 + len + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  const found = pick ? pick(names) : names.find(f => /\.(txt|csv)$/i.test(f) && !/readme|license/i.test(f));
  if (found) return open.get(found)();
  throw new Error(`${name} doesn't have the expected file. It has: ${names.join(", ")}`);
}

// Column 1 | Column 2 | prior to 1996 | effective | deletion (* = none) | modifier 0/1/9 | reason
const ROW = /^"?([A-Z0-9]{5})"?[\t,]\s*"?([A-Z0-9]{5})"?[\t,]\s*"?\*?"?\s*[\t,]\s*"?(\d{8})"?[\t,]\s*"?(\d{8}|\*)?\s*"?[\t,]\s*"?([019])"?(?:[\t,]\s*"?([^"\t]*))?/;
function readEdits(text, edits, reasons) {
  let rows = 0;
  const odd = [];
  for (const line of text.split(/\r?\n/)) {
    const m = ROW.exec(line);
    if (!m) { if (/^"?[A-Z0-9]{5}"?[\t, ]+"?[A-Z0-9]{5}\b/.test(line)) odd.push(line.slice(0, 120)); continue; }
    const why = (m[6] || "").trim();
    if (!reasons.has(why)) reasons.set(why, reasons.size);
    if (!edits.has(m[1])) edits.set(m[1], []);
    edits.get(m[1]).push(`${m[2]},${m[3]},${m[4] && m[4] !== "*" ? m[4] : ""},${m[5]},${reasons.get(why)}`);
    rows++;
  }
  return { rows, odd };
}

// One licence covers both CMS downloads. Returns what is saved, or stops the run.
async function licenceAccepted() {
  if (!DB_URL || !DB_KEY) throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing from the GitHub secrets.");
  const meta = (await db("ncci_meta?id=eq.1&select=*"))?.[0];
  if (!meta) throw new Error("The ncci_meta table is empty. Run ncci-setup.sql in Supabase first.");
  let accepted = meta.license_accepted_at;
  if (!accepted && process.env.ACCEPT_LICENSE === "true") {
    accepted = new Date().toISOString();
    await db("ncci_meta?id=eq.1", { method: "PATCH", body: JSON.stringify({ license_accepted_at: accepted }) });
  }
  if (!accepted) throw new Error(`Licence not accepted yet. Read ${LICENSE}, then use Run workflow and tick the box.`);
  return meta;
}

async function main() {
  const meta = await licenceAccepted();

  const set = newestSet((await get(SITE + PAGE, {}, "CMS page")).toString("utf8"));
  const expected = set.files.reduce((n, f) => n + f.records, 0);
  console.log(`Newest on CMS: ${set.version}, ${set.files.length} files, ${expected.toLocaleString("en-US")} records. Loaded now: ${meta.version || "none"}.`);
  if (!CHECK && meta.version === set.version) return console.log("ALREADY UP TO DATE. Nothing to do.");

  const edits = new Map(), reasons = new Map();
  let total = 0;
  for (const f of CHECK ? set.files.slice(0, 1) : set.files) {
    const name = f.path.split("/").pop(), text = textFromZip(await get(SITE + f.path, {}, name), name);
    const { rows, odd } = readEdits(text, edits, reasons);
    console.log(`${name}: ${rows.toLocaleString("en-US")} edits read${f.records ? ` of ${f.records.toLocaleString("en-US")}` : ""}.`);
    if (!rows || odd.length > rows / 1000 || (f.records && Math.abs(rows - f.records) > f.records / 100)) {
      console.log("First lines of the file:\n" + text.split(/\r?\n/).slice(0, 8).map(l => JSON.stringify(l.slice(0, 160))).join("\n"));
      if (odd.length) console.log("Lines not understood:\n" + odd.slice(0, 5).join("\n"));
      throw new Error(`${name}: the number of edits doesn't match CMS. Nothing was changed.`);
    }
    total += rows;
  }
  if (CHECK) return console.log("CHECK OK. Nothing was written. Now run it again with mode = sync.");
  if (total < MIN_ROWS) throw new Error(`Only ${total} edits were read. Nothing was changed.`);

  // Save under the new version, then switch.
  await db(`ncci_edits?version=eq.${set.version}`, { method: "DELETE" });
  let batch = [], size = 0, saved = 0;
  const flush = async () => {
    if (!batch.length) return;
    await db("ncci_edits?on_conflict=version,col1", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(batch) });
    saved += batch.length; batch = []; size = 0;
  };
  for (const [col1, list] of edits) {
    const text = list.join("|");
    batch.push({ version: set.version, col1, edits: text }); size += text.length;
    if (size > 700000) await flush();
  }
  await flush();
  await db("ncci_meta?id=eq.1", { method: "PATCH", body: JSON.stringify({ version: set.version, reasons: [...reasons.keys()], edit_count: total, loaded_at: new Date().toISOString() }) });
  await db(`ncci_edits?version=neq.${set.version}`, { method: "DELETE" });
  console.log(`SYNC COMPLETE. ${set.version} is live: ${total.toLocaleString("en-US")} edits for ${saved.toLocaleString("en-US")} codes.`);
}
if (require.main === module) main().catch(e => { console.error(`FAILED: ${e.message}`); process.exit(1); });
module.exports = { get, db, licenceAccepted, SITE, newestSet, textFromZip, readEdits };
