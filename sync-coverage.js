#!/usr/bin/env node
/**
 * sync-coverage.js — copies the CMS Medicare Coverage Database into Supabase.
 *
 *   node sync-coverage.js --check   Reads a few Texas documents and reports. Writes nothing.
 *   node sync-coverage.js           Full sync.
 *
 * Needs Node 18+ and SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY. No packages to install.
 * Run coverage-upgrade.sql once in Supabase first.
 *   (optional) SYNC_STATES=GA,TX  only those states; never retires anything
 *   (optional) SYNC_FULL=1        re-pull documents that are already up to date
 *
 * Safety rules:
 *   - A new policy version goes live only after ALL of its codes were saved.
 *   - A policy is retired only after a complete, error-free scan of every state.
 *   - If a new version fails, the previous version stays live.
 *   - If only the links to related policies fail, the policy is saved and its links are retried next run.
 *   - Up to MAX_FAILURES failed documents are reported as warnings. More than that fails the run.
 */
const CHECK = process.argv.includes("--check");
const BASE = process.env.COVERAGE_API_BASE || "https://api.coverage.cms.gov";
const DB_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const DB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const SYNC_REV = 2;        // raise this when the sync starts saving new fields
const CONCURRENCY = 5;
const MAX_FAILURES = 10;   // out of about 2,800
const RETRY_MS = Number(process.env.SYNC_RETRY_MS || 1500);
const ONLY_STATES = (process.env.SYNC_STATES || "").split(",").map(s => s.trim().toUpperCase()).filter(Boolean);

const STATE_ABBREV = {
  alabama:"AL",alaska:"AK",arizona:"AZ",arkansas:"AR",california:"CA",colorado:"CO",
  connecticut:"CT",delaware:"DE","district of columbia":"DC",florida:"FL",georgia:"GA",
  hawaii:"HI",idaho:"ID",illinois:"IL",indiana:"IN",iowa:"IA",kansas:"KS",kentucky:"KY",
  louisiana:"LA",maine:"ME",maryland:"MD",massachusetts:"MA",michigan:"MI",minnesota:"MN",
  mississippi:"MS",missouri:"MO",montana:"MT",nebraska:"NE",nevada:"NV","new hampshire":"NH",
  "new jersey":"NJ","new mexico":"NM","new york":"NY","north carolina":"NC","north dakota":"ND",
  ohio:"OH",oklahoma:"OK",oregon:"OR",pennsylvania:"PA","rhode island":"RI","south carolina":"SC",
  "south dakota":"SD",tennessee:"TN",texas:"TX",utah:"UT",vermont:"VT",virginia:"VA",
  washington:"WA","west virginia":"WV",wisconsin:"WI",wyoming:"WY","puerto rico":"PR",
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

// fetch with retries on network errors, 429 and 5xx. Returns the final response or throws.
async function fetchRetry(url, makeOptions, label) {
  let last;
  for (let attempt = 0; attempt < 7; attempt++) {
    if (attempt) await sleep(RETRY_MS * attempt);
    try {
      const res = await fetch(url, await makeOptions(attempt));
      if (res.status === 429 || res.status >= 500 || (res.status === 401 && label.startsWith("CMS") && attempt < 2)) {
        last = new Error(`${label}: HTTP ${res.status}`);
        if (res.status === 401) token = null;
        continue;
      }
      return res;
    } catch (e) { last = new Error(`${label}: ${e.cause?.code || e.message}`); }
  }
  throw last;
}

async function mapLimit(items, limit, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const item = items[i++]; await fn(item); }
  }));
}

// ── CMS API ──
let token = null, tokenAt = 0, tokenPromise = null;
function findToken(o) {
  if (!o || typeof o !== "object") return null;
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === "string" && /token/i.test(k) && v.length > 10) return v;
    const inner = findToken(v);
    if (inner) return inner;
  }
  return null;
}
async function getToken() {
  if (token && Date.now() - tokenAt < 50 * 60 * 1000) return token;
  tokenPromise ||= (async () => {
    const res = await fetchRetry(`${BASE}/v1/metadata/license-agreement/`, () => ({}), "License token");
    if (!res.ok) throw new Error(`License token: HTTP ${res.status}`);
    const found = findToken(await res.json());
    if (!found) throw new Error("License token: no token in the CMS response");
    token = found; tokenAt = Date.now();
    return found;
  })().finally(() => { tokenPromise = null; });
  return tokenPromise;
}

// Throws on any error, so missing data is never mistaken for "no data".
// allow404: CMS may answer 404 for a document that has no rows in a sub-list.
async function cms(path, params = {}, { paginate = false, auth = true, allow404 = false } = {}) {
  const rows = [], seen = new Set();
  let next = null;
  do {
    const qs = new URLSearchParams(params);
    if (paginate) qs.set("page_size", "5000");
    if (next) qs.set("next_token", next);
    const query = qs.toString();
    const res = await fetchRetry(`${BASE}${path}${query ? `?${query}` : ""}`,
      async () => (auth ? { headers: { Authorization: `Bearer ${await getToken()}` } } : {}), `CMS ${path}`);
    if (res.status === 404 && allow404) return rows;
    if (!res.ok) throw new Error(`CMS ${path}: HTTP ${res.status}`);
    const json = await res.json();
    rows.push(...(json?.data || []));
    next = json?.meta?.next_token || null;
    if (next && seen.has(next)) next = null;
    if (next) seen.add(next);
    await sleep(CHECK ? 0 : 50);
  } while (next);
  return rows;
}

// ── Supabase REST ──
async function dbFetch(path, options = {}) {
  const res = await fetchRetry(`${DB_URL}/rest/v1/${path}`, () => ({
    ...options,
    headers: { apikey: DB_KEY, Authorization: `Bearer ${DB_KEY}`, "Content-Type": "application/json", ...options.headers },
  }), `Supabase ${path.split("?")[0]}`);
  if (!res.ok) throw new Error(`Supabase ${path.split("?")[0]}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res;
}
async function upsert(table, rows, conflict) {
  for (let i = 0; i < rows.length; i += 500) {
    await dbFetch(`${table}?on_conflict=${conflict}`, {
      method: "POST", body: JSON.stringify(rows.slice(i, i + 500)),
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    });
  }
}
async function selectAll(path) {
  const out = [];
  for (;;) {
    const page = await (await dbFetch(`${path}&limit=1000&offset=${out.length}`)).json();
    out.push(...page);
    if (!page.length) return out;
  }
}

// ── Helpers ──
const upper = c => String(c || "").toUpperCase().trim();
const normIcd = c => upper(c).replace(/\./g, "");
const ids = m => ({ doc_type: m.doc_type, doc_id: m.doc_id, doc_version: m.doc_version });
const keyOf = d => `${d.doc_type}:${d.doc_id}:${d.doc_version}`;
const policyOf = d => `${d.doc_type}:${d.doc_id}`;
const DOC_KEY = "doc_type,doc_id,doc_version";
function pickGroup(row) {
  for (const [k, v] of Object.entries(row)) if (/group/i.test(k) && v != null && String(v).trim() !== "") return String(v).trim();
  return "";
}
function dedupe(rows, ...keys) {
  const seen = new Set();
  return rows.filter(r => {
    const k = keys.map(x => r[x]).join("|");
    return r[keys[0]] && !seen.has(k) && seen.add(k);
  });
}
const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: "-", mdash: "-", bull: "•", ge: "≥", le: "≤" };
const codePoint = n => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ");
const decode = s => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => codePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, n) => codePoint(+n))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
// CMS stores text as HTML, sometimes escaped. Keep the paragraph and list structure as plain text.
function plain(html) {
  if (!html) return null;
  let s = String(html);
  if (/&lt;\/?[a-z]/i.test(s)) s = decode(s);
  s = decode(s.replace(/<li[^>]*>/gi, "\n• ").replace(/<(br|\/p|\/div|\/tr|\/h\d|\/ul|\/ol)[^>]*>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, " "));
  return s.replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim() || null;
}
const isFuture = d => { const t = Date.parse(d || ""); return Number.isFinite(t) && t > Date.now(); };

// ── Read one document completely. Throws if any part fails. ──
async function pullDocument(meta) {
  const isLcd = meta.doc_type === "LCD";
  const base = isLcd ? "/v1/data/lcd" : "/v1/data/article";
  const param = isLcd ? { lcdid: meta.doc_id, ver: meta.doc_version } : { articleid: meta.doc_id, ver: meta.doc_version };
  const list = { paginate: true, allow404: true };

  const core = (await cms(`${base}/`, param))[0];
  if (!core) throw new Error("CMS returned no document text");
  const text = isLcd
    ? { indication: core.indication || null, coding_guidelines: plain(core.coding_guidelines), doc_reqs: plain(core.doc_reqs),
        associated_info: plain(core.associated_info), util_guide: plain(core.util_guide), cms_cov_policy: core.cms_cov_policy || null }
    : { article_text: plain(core.description), other_comments: plain(core.other_comments), cms_cov_policy: core.cms_cov_policy || null };

  let linksError = null;
  const relatedRows = await cms(`${base}/related-documents`, param, { allow404: true }).catch(e => { linksError = e.message; return []; });
  const related = relatedRows.flatMap(r => [
    { ...ids(meta), related_type: "LCD", related_id: parseInt(r.r_lcd_id, 10) },
    { ...ids(meta), related_type: "ARTICLE", related_id: parseInt(r.r_article_id, 10) },
  ]).filter(r => r.related_id > 0);

  const cpts = (await cms(`${base}/hcpc-code`, param, list)).map(c => ({ ...ids(meta), hcpc_code: upper(c.hcpc_code_id), cpt_group: pickGroup(c) }));
  let icds = [], mods = [];
  if (!isLcd) {
    for (const [path, coverage] of [["icd10-covered", "COVERED"], ["icd10-noncovered", "NONCOVERED"]]) {
      icds.push(...(await cms(`${base}/${path}`, param, list)).map(c => ({ ...ids(meta), icd10_code: normIcd(c.icd10_code_id), coverage, icd10_group: pickGroup(c) })));
    }
    mods = (await cms(`${base}/hcpc-modifier`, param, list)).map(m => ({ ...ids(meta), modifier_code: upper(m.hcpc_modifier_code_id) }));
  }
  return {
    core, text, linksError,
    related: dedupe(related, "related_id", "related_type"),
    cpts: dedupe(cpts, "hcpc_code", "cpt_group"),
    icds: dedupe(icds, "icd10_code", "coverage", "icd10_group"),
    mods: dedupe(mods, "modifier_code"),
  };
}

async function scanStates(states) {
  const docs = new Map();
  await mapLimit(states, CONCURRENCY, async s => {
    for (const [type, path] of [["ARTICLE", "/v1/reports/local-coverage-articles/"], ["LCD", "/v1/reports/local-coverage-final-lcds/"]]) {
      for (const d of await cms(path, { state_id: s.state_id, status: "A" }, { auth: false })) {
        const meta = {
          doc_type: type, doc_id: parseInt(d.document_id, 10), doc_version: d.document_version,
          display_id: d.document_display_id, title: d.title, effective_date: d.effective_date,
          retirement_date: d.retirement_date, url: d.url,
        };
        const key = keyOf(meta);
        if (!docs.has(key)) docs.set(key, { meta, stateIds: new Set(), contractor: d.contractor_name_type });
        docs.get(key).stateIds.add(s.state_id);
      }
    }
  });
  return docs;
}

async function loadStates() {
  const rows = (await cms("/v1/metadata/states/", {}, { auth: false })).map(s => ({
    state_id: s.state_id, description: s.description,
    abbrev: STATE_ABBREV[String(s.description || "").split(" - ")[0].toLowerCase()] || null,
  }));
  if (rows.length < 50) throw new Error(`CMS returned only ${rows.length} states`);
  return rows;
}

async function check() {
  console.log("CHECK MODE: nothing will be written.\n");
  const problems = [];
  const texas = (await loadStates()).filter(s => s.abbrev === "TX");
  console.log("CMS connection: OK");
  const docs = [...(await scanStates(texas)).values()];
  const articles = docs.filter(d => d.meta.doc_type === "ARTICLE"), lcds = docs.filter(d => d.meta.doc_type === "LCD");
  console.log(`Texas: ${articles.length} articles, ${lcds.length} LCDs`);
  const article = articles.find(d => d.meta.display_id === "A58428") || articles[0];
  if (!article || !lcds.length) throw new Error("No Texas documents found");
  const a = await pullDocument(article.meta);
  const links = a.related.filter(r => r.related_type === "LCD").map(r => r.related_id);
  const lcd = lcds.find(d => links.includes(d.meta.doc_id)) || lcds[0];
  const l = await pullDocument(lcd.meta);
  const len = s => (s ? `${s.length} characters` : "empty");
  console.log(`\n${article.meta.display_id} v${article.meta.doc_version} ${article.meta.title}`);
  console.log(`  article text: ${len(a.text.article_text)} | CPTs: ${a.cpts.length} | ICD-10s: ${a.icds.length} | linked LCDs: ${links.map(x => `L${x}`).join(", ") || "none"}`);
  console.log(`${lcd.meta.display_id} v${lcd.meta.doc_version} ${lcd.meta.title}`);
  console.log(`  indication: ${len(l.text.indication)} | associated info: ${len(l.text.associated_info)} | documentation requirements: ${len(l.text.doc_reqs)}`);
  if (!a.text.article_text) problems.push(`article text is empty. Fields returned: ${Object.keys(a.core).join(", ")}`);
  if (!a.cpts.length || !a.icds.length) problems.push("no CPT or ICD-10 codes on the test article");
  if (!links.length) problems.push("the test article has no linked LCD");
  try { await preflight(); console.log("\nSupabase connection and upgrade: OK"); } catch (e) { problems.push(e.message); }
  if (problems.length) throw new Error(`Check found problems:\n  - ${problems.join("\n  - ")}`);
  console.log("\nCHECK PASSED. It is safe to run the full sync.");
}

async function preflight() {
  try {
    await dbFetch("coverage_documents?select=article_text,sync_rev&limit=1");
    await dbFetch("coverage_related?select=doc_id&limit=1");
  } catch (e) {
    throw new Error(`Supabase isn't ready. Check the URL and key, and that coverage-upgrade.sql was run. (${e.message})`);
  }
}

async function sync() {
  await preflight();
  const states = await loadStates();
  await upsert("states", states, "state_id");
  const sched = (await cms("/v1/metadata/local-data-schedule/", {}, { auth: false }))[0] || {};
  const chosen = ONLY_STATES.length ? states.filter(s => ONLY_STATES.includes(s.abbrev)) : states;
  if (!chosen.length) throw new Error(`No states match SYNC_STATES=${ONLY_STATES}`);

  console.log(`Scanning ${chosen.length} states...`);
  const docs = await scanStates(chosen);   // throws if any state fails, so nothing below runs on a partial list
  const before = await selectAll(`coverage_documents?select=${DOC_KEY},status,sync_rev&status=eq.A&order=${DOC_KEY}`);
  const live = new Map(before.map(d => [keyOf(d), d]));
  const livePolicies = new Set(before.map(policyOf)).size, foundPolicies = new Set([...docs.values()].map(d => policyOf(d.meta))).size;
  if (!ONLY_STATES.length && foundPolicies < livePolicies * 0.85) {
    throw new Error(`CMS listed ${foundPolicies} policies but ${livePolicies} are live. That drop is too large to trust, so nothing was changed.`);
  }

  const waiting = [...docs.values()].filter(d => isFuture(d.meta.effective_date));
  const current = [...docs.values()].filter(d => !isFuture(d.meta.effective_date));
  const todo = current.filter(d => process.env.SYNC_FULL === "1" || !((live.get(keyOf(d.meta))?.sync_rev || 0) >= SYNC_REV));
  console.log(`${docs.size} documents found: ${todo.length} to pull, ${current.length - todo.length} already up to date, ${waiting.length} not in effect yet`);

  const keep = new Set(waiting.map(d => policyOf(d.meta)));  // policies whose older version must stay live
  const failures = [], linkWarnings = [];
  let done = 0, withText = 0, withLinks = 0, articles = 0;
  await mapLimit(todo, CONCURRENCY, async ({ meta, stateIds, contractor }) => {
    try {
      const d = await pullDocument(meta);
      // A new version is saved as pending ("P") and only goes live ("A") once its codes are in.
      if (!live.has(keyOf(meta))) await upsert("coverage_documents", [{ ...meta, status: "P" }], DOC_KEY);
      await upsert("coverage_jurisdictions", [...stateIds].map(state_id => ({ ...ids(meta), state_id, contractor_name: contractor })), `${DOC_KEY},state_id`);
      await upsert("coverage_cpt", d.cpts, `${DOC_KEY},hcpc_code,cpt_group`);
      await upsert("coverage_icd10", d.icds, `${DOC_KEY},icd10_code,coverage,icd10_group`);
      await upsert("coverage_modifiers", d.mods, `${DOC_KEY},modifier_code`);
      await upsert("coverage_related", d.related, `${DOC_KEY},related_type,related_id`);
      await upsert("coverage_documents", [{ ...meta, ...d.text, status: "A", sync_rev: d.linksError ? 1 : SYNC_REV, last_synced: new Date().toISOString() }], DOC_KEY);
      if (d.linksError) linkWarnings.push(`${meta.display_id} v${meta.doc_version}: ${d.linksError}`);
      if (meta.doc_type === "ARTICLE") { articles++; if (d.text.article_text) withText++; if (d.related.length) withLinks++; }
    } catch (e) {
      failures.push(`${meta.display_id} v${meta.doc_version}: ${e.message}`);
      keep.add(policyOf(meta));
    }
    if (++done % 100 === 0) console.log(`  ${done}/${todo.length}`);
  });

  let retired = 0;
  if (!ONLY_STATES.length) {
    const gone = before.filter(d => !docs.has(keyOf(d)) && !keep.has(policyOf(d)));
    await mapLimit(gone, CONCURRENCY, async d => {
      await dbFetch(`coverage_documents?doc_type=eq.${d.doc_type}&doc_id=eq.${d.doc_id}&doc_version=eq.${d.doc_version}`, {
        method: "PATCH", body: JSON.stringify({ status: "R" }), headers: { Prefer: "return=minimal" },
      });
      retired++;
    });
  }

  console.log(`\nPulled ${todo.length - failures.length} documents. Retired ${retired} old or withdrawn versions.`);
  console.log(`Articles pulled: ${articles}, with text: ${withText}, with links: ${withLinks}`);
  if (linkWarnings.length) console.log(`::warning::Saved without links to related policies, will retry next run (${linkWarnings.length}): ${linkWarnings.slice(0, 20).join("; ")}`);
  if (failures.length > MAX_FAILURES) {
    console.error(`\n${failures.length} documents failed:\n  ${failures.slice(0, 20).join("\n  ")}`);
    throw new Error("Too many documents failed. Run it again: finished documents are skipped. The sync date was not updated.");
  }
  if (failures.length) console.log(`::warning::Not updated, previous version kept if there was one, will retry next run (${failures.length}): ${failures.join("; ")}`);
  if (articles > 50 && (!withText || !withLinks)) throw new Error("No article text or links came back. The CMS field names may have changed.");
  if (!ONLY_STATES.length) {
    await upsert("coverage_sync_meta", [{
      id: 1, data_captured_through: sched.data_captured_through || null, refreshed_on_date: sched.refreshed_on_date || null,
      last_sync_at: new Date().toISOString(), documents_synced: current.length - failures.length,
    }], "id");
  }
  console.log(`SYNC COMPLETE. CMS data through ${sched.data_captured_through || "unknown"}.`);
}

if (!DB_URL || !DB_KEY) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
(CHECK ? check() : sync()).catch(e => { console.error(`\nSTOPPED: ${e.message}`); process.exitCode = 1; });
