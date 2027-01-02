#!/usr/bin/env node
/**
 * sync-pfs.js: copies a few columns of the CMS physician fee schedule into Supabase:
 *   glob   follow-up days after a surgery (GLOB DAYS)
 *   status payment status (B = never paid separately)
 *   na     settings where CMS says the code is rarely or never performed: N = non-facility (office),
 *          F = facility (hospital, surgery center), NF = both, empty = neither
 *   na26   the same for the row with modifier 26. Null when the code has no such row.
 *   pctc   professional/technical indicator (1 = splits into 26 and TC, 5 = incident-to, ...)
 *
 *   node sync-pfs.js --check   Reads the newest file and reports. Writes nothing.
 *   node sync-pfs.js           Loads the newest file of each of the last 3 years, if not loaded yet.
 *
 * Same settings and same AMA licence as sync-ncci.js. A release goes live only after it was read and saved in full.
 */
const { get, db, textFromZip, licenceAccepted, SITE } = require("./sync-ncci.js");
const CHECK = process.argv.includes("--check");
const PAGE = "/medicare/payment/fee-schedules/physician/pfs-relative-value-files";
const MIN_CODES = Number(process.env.PFS_MIN_CODES || 9000);

// "RVU26D" links on the CMS page. The newest letter of each year wins.
function newestPerYear(html) {
  const best = new Map();
  for (const m of html.matchAll(/href="([^"]*\/pfs-relative-value-files\/rvu(\d\d)([a-d])[\w-]*)"/gi)) {
    const year = 2000 + +m[2], letter = m[3].toUpperCase();
    if (!best.has(year) || letter > best.get(year).letter) best.set(year, { year, letter, release: `RVU${m[2]}${letter}`, page: m[1].replace(/^https?:\/\/[^/]+/, "") });
  }
  return [...best.values()].sort((a, b) => b.year - a.year);
}

function csvRow(line) {
  const out = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) { if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { out.push(cell); cell = ""; }
    else cell += c;
  }
  out.push(cell);
  return out.map(x => x.trim());
}

// CMS moves columns between years and splits their names over several rows, so columns are found by name.
function readCodes(text) {
  const rows = text.split(/\r?\n/).map(csvRow), at = rows.findIndex(r => /^HCPCS$/i.test(r[0]));
  if (at < 0) throw new Error("The heading row (HCPCS) wasn't found.");
  const names = rows[at].map((_, i) => rows.slice(Math.max(0, at - 5), at + 1).map(r => r[i] || "").join(" ").replace(/\s+/g, " ").toUpperCase());
  const status = names.findIndex(n => /STATUS( CODE)?$/.test(n)), glob = names.findIndex(n => /GLOB(AL)? DAYS$/.test(n)), mod = names.findIndex(n => /\bMOD$/.test(n));
  // Two columns end in "NA INDICATOR": non-facility first, then facility.
  const naCols = names.map((n, i) => /\bNA INDICATOR$/.test(n) ? i : -1).filter(i => i >= 0), pctc = names.findIndex(n => /PC ?\/? ?TC IND(ICATOR)?$/.test(n));
  const naOk = naCols.length === 2 && /NON-? ?FAC/.test(names[naCols[0]]) && !/NON-? ?FAC/.test(names[naCols[1]]);
  if (status < 0 || glob < 0 || mod < 0 || pctc < 0 || !naOk) throw new Error(`A column is missing. Headings: ${names.join(" | ").slice(0, 1500)}`);
  const na = r => (r[naCols[0]] === "NA" ? "N" : "") + (r[naCols[1]] === "NA" ? "F" : "");
  const codes = new Map(), prof = new Map();
  for (const r of rows.slice(at + 1)) {
    if (!/^[A-Z0-9]{5}$/.test(r[0] || "")) continue;
    let g = (r[glob] || "").toUpperCase();
    if (/^\d{1,2}$/.test(g)) g = g.padStart(3, "0"); // a spreadsheet can drop the leading zeros
    if (!/^[A-Z]$/.test(r[status] || "") || !/^(000|010|090|XXX|YYY|ZZZ|MMM)$/.test(g)) continue;
    if (r[mod] === "26") prof.set(r[0], na(r));
    // Rows with a modifier (26, TC, 53) repeat the code. The row without one counts.
    if (!r[mod] || !codes.has(r[0])) codes.set(r[0], { code: r[0], status: r[status], glob: g, na: na(r), pctc: /^\d$/.test(r[pctc] || "") ? r[pctc] : null });
  }
  return [...codes.values()].map(c => ({ ...c, na26: prof.has(c.code) ? prof.get(c.code) : null }));
}

async function main() {
  await licenceAccepted();
  const years = newestPerYear((await get(SITE + PAGE, {}, "CMS fee schedule page")).toString("utf8")).slice(0, 3);
  if (!years.length) throw new Error("No fee schedule files were found on the CMS page. CMS may have changed the page.");
  const loaded = new Map((await db("pfs_releases?select=year,release,file")).map(r => [r.year, r]));
  console.log(`Newest on CMS: ${years.map(y => y.release).join(", ")}. Loaded now: ${[...loaded.values()].map(r => r.release.split("-")[0]).join(", ") || "none"}.`);
  const load = async y => {
    const html = (await get(SITE + y.page, {}, y.release)).toString("utf8");
    const link = [...html.matchAll(/href="([^"]*\.zip)"/gi)].map(m => decodeURIComponent(m[1].replace(/&amp;/g, "&")).match(/\/files\/zip\/[\w.\/-]+\.zip$/i)?.[0]).find(l => l && l.toLowerCase().includes(y.release.toLowerCase()));
    if (!link) throw new Error(`${y.release}: no download link on its CMS page.`);
    // CMS can publish a corrected file under the same release, so the file name is compared too.
    // A copy saved before the place-of-service columns existed is loaded again.
    const have = loaded.get(y.year);
    if (!CHECK && have?.release.startsWith(`${y.release}-`) && have.file === link && (await db(`pfs_codes?release=eq.${encodeURIComponent(have.release)}&na=not.is.null&select=code&limit=1`)).length) { console.log(`${y.release}: already up to date.`); return; }
    const text = textFromZip(await get(SITE + link, {}, `${y.release} download`), y.release, names =>
      names.find(n => /PPRRVU[^/]*non-?QP[^/]*\.csv$/i.test(n)) || names.find(n => /PPRRVU[^/]*\.csv$/i.test(n) && !/QP/i.test(n)));
    let codes;
    try { codes = readCodes(text); } catch (e) { console.log("First lines of the file:\n" + text.split(/\r?\n/).slice(0, 12).map(l => JSON.stringify(l.slice(0, 200))).join("\n")); throw new Error(`${y.release}: ${e.message} Nothing was changed.`); }
    const n = f => codes.filter(f).length;
    console.log(`${y.release}: ${codes.length.toLocaleString("en-US")} codes. 90 days: ${n(c => c.glob === "090")}, 10 days: ${n(c => c.glob === "010")}, never paid separately: ${n(c => c.status === "B")}. Not for office: ${n(c => c.na.includes("N"))}, not for facility: ${n(c => c.na.includes("F"))}.`);
    if (codes.length < MIN_CODES || !n(c => c.glob === "090") || !n(c => c.status === "B") || n(c => c.na.includes("N")) < 1000 || n(c => c.na.includes("F")) < 500) throw new Error(`${y.release}: the file doesn't look complete. Nothing was changed.`);
    if (CHECK) {
      // Codes with a known setting, so a person can see that the columns were read correctly.
      const show = (process.env.PFS_SHOW || "99213 99223 99284 30520 31231 45378 43239 91110 88305 94010 96372 27447 47562 69210 11042").split(" ");
      for (const c of codes.filter(c => show.includes(c.code))) console.log(JSON.stringify(c));
      const t = {}; for (const c of codes) { const k = `${c.status} pctc=${c.pctc} na=${c.na || "-"} na26=${c.na26 === null ? "none" : c.na26 || "-"}`; t[k] = (t[k] || 0) + 1; }
      console.log(Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v}  ${k}`).join("\n"));
      return;
    }
    // Saved under its own key first. pfs_releases then switches this year to it.
    const key = `${y.release}-${Date.now().toString(36)}`;
    for (let i = 0; i < codes.length; i += 4000)
      await db("pfs_codes", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(codes.slice(i, i + 4000).map(c => ({ release: key, ...c }))) });
    await db("pfs_releases?on_conflict=year", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ year: y.year, release: key, file: link, code_count: codes.length, loaded_at: new Date().toISOString() }]) });
  };
  // The current and newest year must load. An older year only gives a note, and the other years stay in use.
  for (const [i, y] of (CHECK ? years.slice(0, 1) : years).entries()) {
    try { await load(y); } catch (e) { if (i < 2) throw e; console.log(`NOTE: ${e.message} Skipped, because it's an older year.`); }
  }
  if (CHECK) return console.log("CHECK OK. Nothing was written.");
  const live = (await db("pfs_releases?select=release")).map(r => r.release);
  await db(`pfs_codes?release=not.in.(${live.join(",")})`, { method: "DELETE" });
  console.log("FEE SCHEDULE SYNC COMPLETE.");
}
if (require.main === module) main().catch(e => { console.error(`FAILED: ${e.message}`); process.exit(1); });
module.exports = { newestPerYear, readCodes };
