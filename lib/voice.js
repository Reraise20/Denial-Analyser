// Turns what a biller says into claim details. One sentence can hold the whole claim:
// "CO 59, 99214 modifier 25 denied, billed with 30520, Medicare Novitas, December 14".
// Anything that isn't clearly a code is left out, so the tool asks instead of guessing.

const index = (list, from = 0, step = 1) => Object.fromEntries(list.split(" ").map((w, i) => [w, from + i * step]));
const SMALL = index("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen");
const TENS = index("twenty thirty forty fifty sixty seventy eighty ninety", 20, 10);
const ORDINALS = { ...index("first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth", 1), twentieth: 20, thirtieth: 30 };
const MONTHS = index("january february march april may june july august september october november december", 1);
const LETTERS = {
  bee: "b", see: "c", sea: "c", dee: "d", eff: "f", gee: "g", aitch: "h", eye: "i", jay: "j", kay: "k", el: "l", em: "m", en: "n", pee: "p", cue: "q", queue: "q", are: "r", ess: "s", tea: "t", tee: "t", you: "u", vee: "v", ex: "x", why: "y", zee: "z", zed: "z",
  alpha: "a", bravo: "b", charlie: "c", delta: "d", echo: "e", foxtrot: "f", golf: "g", hotel: "h", india: "i", juliet: "j", kilo: "k", lima: "l", mike: "m", november: "n", oscar: "o", papa: "p", quebec: "q", romeo: "r", sierra: "s", tango: "t", uniform: "u", victor: "v", whiskey: "w", yankee: "y", zulu: "z",
};
const SOUNDS_LIKE = { to: "2", too: "2", for: "4", fore: "4", won: "1", ate: "8", o: "0", oh: "0" }; // only between digits
const MODIFIERS = /^(2[1-7]|5[0-9]|6[2-6]|7[36-9]|8[0-2]|9[0159]|RT|LT|TC|X[ESPU]|G[A-Z]|K[X]|L[CDM]|RC|F[A0-9]|T[A0-9]|E[1-4]|Q[0-9A-Z]|A[A-Z]|CS|CR|HO|HN|U[0-9])$/;
const STATES = "west virginia,north carolina,south carolina,north dakota,south dakota,new hampshire,new jersey,new mexico,new york,rhode island,district of columbia,alabama,alaska,arizona,arkansas,california,colorado,connecticut,delaware,florida,georgia,hawaii,idaho,illinois,indiana,iowa,kansas,kentucky,louisiana,maine,maryland,massachusetts,michigan,minnesota,mississippi,missouri,montana,nebraska,nevada,ohio,oklahoma,oregon,pennsylvania,tennessee,texas,utah,vermont,virginia,washington,wisconsin,wyoming".split(",");
const STATE = `(?:${STATES.join("|")})`;
const any = list => `(?:${list.join("|")})`;
const title = s => s.replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Of|The|And)\b/g, w => w.toLowerCase());

/* ── Dates ── */
const DAY = `(?:\\d{1,2}(?:st|nd|rd|th)?(?![\\d/])|(?:twenty|thirty)[ -]${any(Object.keys(ORDINALS).slice(0, 9).concat(Object.keys(SMALL).slice(1, 10)))}|${any(Object.keys(ORDINALS).sort((a, b) => b.length - a.length))}|${any(Object.keys(SMALL).slice(1).concat("twenty", "thirty").sort((a, b) => b.length - a.length))})`;
const YEAR = `(?:20\\d\\d|(?:twenty|two thousand)(?: and)?[ -]${any(Object.keys(TENS))}[ -]${any(Object.keys(SMALL).slice(1, 10))})`;
const SPOKEN_DATE = new RegExp(`\\b(${Object.keys(MONTHS).join("|")})(?: the)? (${DAY})\\b(?:,? (?:of )?(${YEAR})\\b)?`);
const NUMERIC_DATE = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b(?![-/\d])/;
const iso = (y, m, d) => { const at = new Date(Date.UTC(y, m - 1, d)); return at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? at.toISOString().slice(0, 10) : ""; };
const wordNumber = w => w.split(/[ -]/).reduce((n, x) => n + (/^\d/.test(x) ? parseInt(x, 10) : SMALL[x] ?? TENS[x] ?? ORDINALS[x] ?? 0), 0);

// Returns [date, text without it]. A date of service can't be in the future, so those aren't used.
function takeDate(text, now) {
  const today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const near = text.match(/\b(today|yesterday)\b/);
  if (near) return [near[1] === "today" ? today : new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10), text.replace(near[0], " , ")];
  const m = text.match(SPOKEN_DATE) || text.match(NUMERIC_DATE);
  if (!m) return ["", text];
  const month = MONTHS[m[1]] || +m[1], day = wordNumber(m[2]);
  let year = m[3] && (/^\d/.test(m[3]) ? +m[3] : 2000 + wordNumber(m[3].replace(/^(twenty|two thousand)( and)?[ -]/, "")));
  if (year && year < 100) year += 2000;
  let date = iso(year || now.getFullYear(), month, day);
  if (!year && date > today) date = iso(now.getFullYear() - 1, month, day); // no year said: the most recent one
  return [date && date <= today ? date : "", text.replace(m[0], " , ")];
}

/* ── Payers ── */
const PAYERS = [
  ["aetna|edna|etna", "Aetna"], ["cigna|signa", "Cigna"], ["united ?health ?care|united health|u ?h ?c|united", "UnitedHealthcare"], ["humana", "Humana"], ["anthem", "Anthem"], ["blue cross(?: and)?(?: blue shield)?|bcbs|b c b s", "Blue Cross Blue Shield"],
  ["tri ?care", "Tricare"], ["kaiser(?: permanente)?", "Kaiser Permanente"], ["ambetter", "Ambetter"], ["molina", "Molina"], ["well ?care", "WellCare"], ["oscar health", "Oscar Health"], ["medicaid", "Medicaid"],
].map(([re, name]) => [new RegExp(`\\b(?:${re})\\b( medicare(?: advantage)?)?(?: (?:of|in) (${STATE}))?`), name]);
const MEDICARE = new RegExp(`\\b(?:original )?medicare\\b( advantage)?(?: part b)?(?:,? (?:of|in|for|from)?(?: the state of)? ?(${STATE}|novitas|noridian|palmetto(?: gba)?|first coast|cgs|c g s|wps|w p s|ngs|n g s|wellpoint(?: federal)?)\\b)?`);
function takePayer(text, step) {
  for (const [re, name] of PAYERS) {
    const m = text.match(re);
    if (m) return [`${name}${m[1] ? " Medicare Advantage" : ""}${m[2] ? ` of ${title(m[2])}` : ""}`, text.replace(m[0], " , ")];
  }
  const m = text.match(MEDICARE);
  if (m) {
    const where = (m[2] || "").replace(/^([a-z]) ([a-z]) ([a-z])$/, "$1$2$3");
    return [`Medicare${m[1] ? " Advantage" : ""}${!where ? "" : STATES.includes(where) ? ` of ${title(where)}` : ` (${/^(cgs|wps|ngs)$/.test(where) ? where.toUpperCase() : title(where).replace("Gba", "GBA")})`}`, text.replace(m[0], " , ")];
  }
  if (step === "state") { const s = text.match(new RegExp(`\\b${STATE}\\b`)); if (s) return [`Medicare of ${title(s[0])}`, text.replace(s[0], " , ")]; }
  const named = text.match(/\b(?:payer|payor|insurance|carrier)(?: name)?(?: is| was|'s) ([a-z][a-z &]{2,40}?)(?=\s*(?:,|\.|$|\b(?:denial|denied|date|diagnosis|cpt|billed|remark)\b))/);
  return named ? [title(named[1].trim()), text.replace(named[0], " , ")] : ["", text];
}

/* ── Place of service ── */
const PLACES = [["emergency(?: room| department)?|e ?r", "23"], ["ambulatory surg\\w*(?: center)?|surg\\w* center|a ?s ?c", "24"], ["skilled nursing(?: facility)?", "31"], ["nursing (?:home|facility)", "32"], ["hospice", "34"], ["dialysis(?: center)?", "65"], ["rural(?: health)? clinic", "72"], ["lab\\w*|independent lab\\w*", "81"],
  ["(?:hospital )?out ?patient(?: hospital)?", "22"], ["(?:hospital )?in ?patient(?: hospital)?", "21"], ["(?:doctor'?s )?office", "11"], ["(?:patient'?s )?home", "12"]];
function takePlace(text, step) {
  const lead = step === "pos" ? "" : "(?:\\b(?:place of service|p ?o ?s)(?: code)?(?: is| was)?|\\b(?:in|at))(?: the| an| a| their)? ";
  const number = text.match(/\b(?:place of service|p ?o ?s)(?: code)?(?: is| was)? (\d\d)\b/) || (step === "pos" && text.match(/^\D*(\d\d)\D*$/));
  if (number) return [number[1], text.replace(number[0], " , ")];
  for (const [re, code] of PLACES) { const m = text.match(new RegExp(`${lead}\\b(?:${re})\\b(?! visit)`)); if (m) return [code, text.replace(m[0], " , ")]; }
  return ["", text];
}

/* ── Codes ── */
// Splits speech into words and groups of digits. "ninety nine two fourteen" gives 99, 2, 14.
function tokens(text) {
  const list = text
    .replace(/\bcontractual obligations?\b/g, "co").replace(/\bpatient responsibility\b/g, "pr").replace(/\bother adjustments?\b/g, "oa")
    .replace(/\b(?:ceo|seo|coal|sio|cielo)(?=[\s-]*(?:\d|[a-z]+ty\b|[a-z]+een\b))/g, "co").replace(/\bc ?\/ ?o\b/g, "co")
    .replace(/\bi ?c ?d[\s-]*(?:10|ten)?\b/g, " diagnosis ").replace(/\bdx\b/g, " diagnosis ").replace(/\bx[\s-]ray\b/g, "xray")
    .replace(/\b([a-z]) (?:as in|like in|for) [a-z]+/g, "$1")
    .replace(/\b([a-z])\.(?=\s?[a-z]\b)/g, "$1 ").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\b(\d), (?=\d\b)/g, "$1 ")
    .replace(/(\d)\.(?=\d)/g, "$1 point ").replace(/([a-z])(?=\d)/g, "$1 ").replace(/(\d)(?=[a-z])/g, "$1 ")
    .replace(/[–—-]/g, " - ").replace(/[,;:.!?]/g, " , ").replace(/[^a-z0-9 ,'-]/g, " ").split(/\s+/).filter(Boolean);
  const out = [], last = () => out[out.length - 1] || {};
  const small = i => list[i] in TENS ? (SMALL[list[i + 1]] > 0 && SMALL[list[i + 1]] < 10 ? [TENS[list[i]] + SMALL[list[i + 1]], i + 2] : [TENS[list[i]], i + 1]) : list[i] in SMALL ? [SMALL[list[i]], i + 1] : null;
  const isDigit = w => /^\d+$/.test(w || "") || w in SMALL || w in TENS;
  for (let i = 0; i < list.length;) {
    const w = list[i], n = small(i);
    if ((w === "double" || w === "triple") && small(i + 1)) { const m = small(i + 1); out.push({ d: String(m[0]).repeat(w === "double" ? 2 : 3) }); i = m[1]; }
    else if ((w === "double" || w === "triple") && /^\d$/.test(list[i + 1])) { out.push({ d: list[i + 1].repeat(w === "double" ? 2 : 3) }); i += 2; }
    else if (n) {
      let [v, next] = n;
      if (list[next] === "hundred") { const more = small(list[next + 1] === "and" ? next + 2 : next + 1); v = v * 100 + (more ? more[0] : 0); next = more ? more[1] : next + 1; }
      out.push({ d: String(v) }); i = next;
    }
    else if (/^\d+$/.test(w)) { out.push({ d: w }); i++; }
    else if (w in SOUNDS_LIKE && last().d && last().d.length < 5 && (!list[i + 1] || isDigit(list[i + 1]) || ((w === "o" || w === "oh") && !/^[a-z]$/.test(list[i + 1] || "")))) { out.push({ d: SOUNDS_LIKE[w] }); i++; }
    else { out.push({ w: LETTERS[w] && (isDigit(list[i + 1]) || /^(oh?|[a-z])$/.test(list[i + 1] || "")) ? LETTERS[w] : w === "dot" || w === "decimal" ? "point" : w }); i++; }
  }
  return out;
}

const FILLER = /^(cpt|cpts|code|codes|procedure|procedures|hcpcs|line|lines|the|was|were|is|are|for|of|number|a|an|it's|also|and|same|day|other|with|claim|service|on)$/;

function takeCodes(text, step, known) {
  const t = tokens(text), cpts = [], dx = [];
  let code = "", rarc = "", mode = null, dxMode = step === "dx", justModified = false;
  // Digits that follow each other from token i.
  const run = i => { let s = "", ends = []; while (t[i] && (t[i].d || (t[i].w === "-" && t[i + 1]?.d && s.length % 5))) { if (t[i].d) { s += t[i].d; ends.push([s.length, i + 1]); } i++; } return { s, ends }; };
  // Takes min to max digits. Where more digits follow, whole CPTs (5 digits) should be what's left.
  const pick = (i, min, max, prefer) => {
    const { s, ends } = run(i), fit = ends.filter(([n]) => n >= min && n <= max);
    if (!fit.length) return null;
    const clean = fit.filter(([n]) => (s.length - n) % 5 === 0), pool = clean.length ? clean : fit;
    const best = (prefer && [...pool].reverse().find(([n]) => prefer(s.slice(0, n)))) || pool[pool.length - 1];
    return [s.slice(0, best[0]), best[1]];
  };
  const skipDash = i => (t[i]?.w === "-" ? i + 1 : i);
  const cptAhead = i => { while (t[i] && t[i].w && FILLER.test(t[i].w)) i++; const r = run(i).s; return r.length >= 5 || (/^[a-v]$/.test(t[i]?.w || "") && run(i + 1).s.length === 4); };
  const addCpt = c => { cpts.push({ cpt: c, mods: [], role: mode, paid: false }); justModified = false; };
  const addModifier = i => {
    const line = cpts[cpts.length - 1]; if (!line) return 0;
    const a = t[i] || {}, b = t[i + 1] || {};
    const side = { right: "RT", left: "LT" }[a.w];
    const [m, next] = side ? [side, i + 1] : a.d?.length === 2 ? [a.d, i + 1] : a.d?.length === 1 && b.d?.length === 1 ? [a.d + b.d, i + 2] : /^[a-z]{2}$/.test(a.w || "") ? [a.w.toUpperCase(), i + 1] : /^[a-z]$/.test(a.w || "") && (/^[a-z]$/.test(b.w || "") || b.d?.length === 1) ? [`${a.w}${b.w || b.d}`.toUpperCase(), i + 2] : ["", 0];
    if (!MODIFIERS.test(m)) return 0;
    if (!line.mods.includes(m)) line.mods.push(m);
    justModified = true; return next;
  };

  for (let i = 0; i < t.length;) {
    const { w, d } = t[i], two = `${w}${t[i + 1]?.w || ""}`;
    if (d) {
      if (d.length === 10) { addCpt(d.slice(0, 5)); addCpt(d.slice(5)); i++; continue; }
      if (d.length === 7 && MODIFIERS.test(d.slice(5))) { addCpt(d.slice(0, 5)); cpts[cpts.length - 1].mods.push(d.slice(5)); i++; continue; }
      if (/^\d{4}$/.test(d) && /^[tfu]$/.test(t[i + 1]?.w || "")) { addCpt(d + t[i + 1].w.toUpperCase()); i += 2; continue; }
      if (step === "code" && !code) { const c = pick(i, 1, 3, s => known(`CO-${+s}`)); if (c && run(i).s.length !== 5) { code = `CO-${+c[0]}`; i = c[1]; continue; } }
      const c = pick(i, 5, 5) || (() => { const r = run(i).ends.find(([n]) => n === 5); return r && [run(i).s.slice(0, 5), r[1]]; })();
      if (c) { addCpt(c[0]); i = c[1]; const m = t[i]?.d && run(i).s.length % 5 === 2 ? addModifier(i) : 0; if (m) i = m; continue; }
      if (justModified && d.length === 2) { const m = addModifier(i); if (m) { i = m; continue; } }
      i++; continue;
    }
    if (/^(modifiers?|mod)$/.test(w)) { const m = addModifier(t[i + 1]?.w === "is" ? i + 2 : i + 1); i = m || i + 1; continue; }
    if (w === "-" && cpts.length && !t[i - 1]?.w) { const m = addModifier(i + 1); i = m || i + 1; continue; }
    if (w === "diagnosis" || w === "diagnoses") { dxMode = true; i++; continue; }
    // Denial code, with its group or after the words "denial code"
    if (step === "code" && /^[abpwy]$/.test(w) && t[i + 1]?.d) { const c = pick(i + 1, 1, 2); if (c && known(`CO-${w.toUpperCase()}${c[0]}`)) { code = `CO-${w.toUpperCase()}${c[0]}`; i = c[1]; continue; } }
    const group = /^(co|pr|oa|pi|cr)$/.test(w) ? [w, i + 1] : /^(co|pr|oa|pi|cr)$/.test(two) && /^[a-z]$/.test(w) ? [two, i + 2] : w === "pie" ? ["pi", i + 1] : null;
    const named = !group && /^(denial|reason|carc)$/.test(w) ? i + 1 + (/^codes?$/.test(t[i + 1]?.w || "") ? 1 : 0) + (/^(is|was|number)$/.test(t[i + (/^codes?$/.test(t[i + 1]?.w || "") ? 2 : 1)]?.w || "") ? 1 : 0) : 0;
    if (group || (named && t[named]?.d && run(named).s.length % 5)) {
      const from = skipDash(group ? group[1] : named), g = (group ? group[0] : "co").toUpperCase();
      const letter = /^[abpwy]$/.test(t[from]?.w || "") && t[from + 1]?.d ? t[from].w.toUpperCase() : "";
      const long = t[from]?.d?.match(/^(\d{1,3})(\d{5})$/); // "5999214" is 59 and 99214 said without a pause
      if (long) { code = `${g}-${+long[1]}`; addCpt(long[2]); i = from + 1; continue; }
      const c = pick(letter ? from + 1 : from, 1, 3, s => known(`${g}-${letter}${+s}`));
      if (c) { code = `${g}-${letter}${letter ? c[0] : +c[0]}`; i = c[1]; dxMode = false; continue; }
    }
    // Remark code: N 56, M 144, MA 130
    const afterRemark = /^(remark|rarc)$/.test(w) ? i + 1 + (/^codes?$/.test(t[i + 1]?.w || "") ? 1 : 0) + (t[i + (/^codes?$/.test(t[i + 1]?.w || "") ? 2 : 1)]?.w === "is" ? 1 : 0) : 0;
    const at = afterRemark || i, rw = t[at]?.w || "", r2 = `${rw}${t[at + 1]?.w || ""}`;
    const remark = r2 === "ma" && rw === "m" ? ["MA", at + 2] : rw === "ma" ? ["MA", at + 1] : rw === "m" || rw === "n" ? [rw.toUpperCase(), at + 1] : afterRemark && /^(and|an|in)$/.test(rw) ? ["N", at + 1] : null;
    if (remark && (afterRemark || !dxMode)) {
      const c = pick(remark[1], 1, 3);
      if (c && t[c[1]]?.w !== "point") { rarc = remark[0] + (remark[0] === "MA" ? c[0].padStart(2, "0") : String(+c[0])); i = c[1]; dxMode = false; continue; }
    }
    if (afterRemark) { i = afterRemark; continue; }
    // A letter and digits: a diagnosis (J34.2) or a HCPCS code (G0439)
    if (/^[a-z]$/.test(w) && t[i + 1]?.d) {
      const first = pick(i + 1, 2, 2) || (run(i + 1).ends.find(([n]) => n === 2) ? [run(i + 1).s.slice(0, 2), run(i + 1).ends.find(([n]) => n === 2)[1]] : null);
      if (first && t[first[1]]?.w === "point") {
        const tail = pick(first[1] + 1, 1, 4);
        if (tail) { let c = `${w.toUpperCase()}${first[0]}.${tail[0]}`, next = tail[1]; if (tail[0].length === 3 && /^[ads]$/.test(t[next]?.w || "") && !t[next + 1]?.d) { c += t[next].w.toUpperCase(); next++; } dx.push(c); i = next; continue; }
      }
      const whole = run(i + 1).s;
      if (!dxMode && whole.length === 4 && /^[a-v]$/.test(w)) { addCpt(w.toUpperCase() + whole); i = run(i + 1).ends.slice(-1)[0][1]; continue; }
      const c = dxMode ? pick(i + 1, 2, 6) : whole.length <= 3 ? pick(i + 1, 2, 3) : null;
      if (c) { dx.push(`${w.toUpperCase()}${c[0].slice(0, 2)}${c[0].length > 2 ? `.${c[0].slice(2)}` : ""}`); i = c[1]; continue; }
    }
    // Which codes were denied and which were only billed
    const ahead = cptAhead(i + 1), after = /^(was|were|got|is|are|been|being|getting)$/.test(t[i - 1]?.w || "");
    const role = /^(denied|rejected)$/.test(w) ? "denied" : /^(paid|allowed)$/.test(w) ? "billed" : "";
    if (role) {
      const open = cpts.filter(c => !c.role);
      if (cpts.length && (after || !ahead) && !(mode === "denied" && !open.length && role === "denied")) { for (const c of open.length && role === "denied" ? open : [cpts[cpts.length - 1]]) c.role = role; mode = null; }
      else if (ahead) mode = role;
      dxMode = false;
    } else if (ahead && /^(billed|along|other|others|also|bill)$/.test(w)) mode = "billed";
    else if (ahead && cpts.length && /^(with|into|in|against)$/.test(w)) mode = "billed";
    if (/^(cpt|cpts|procedure|payer|date|remark)$/.test(w)) dxMode = false;
    if (w !== "and") justModified = false;
    i++;
  }

  // Codes said without "denied" or "billed"
  const open = cpts.filter(c => !c.role), hasDenied = cpts.some(c => c.role === "denied");
  let unsure = false;
  if (step === "cpt") open.forEach(c => { c.role = "denied"; });
  else if (step === "billed" || hasDenied) open.forEach(c => { c.role = "billed"; });
  else if (open.length === 1) open[0].role = "denied";
  else if (open.length) { open.forEach(c => { c.role = "billed"; }); unsure = true; }
  const lines = role => [...new Map(cpts.filter(c => c.role === role).map(c => [c.cpt, [c.cpt, ...c.mods].join("-")])).values()];
  return { code, rarc, dx: [...new Set(dx)].join(", "), denied: lines("denied"), billed: lines("billed").filter(l => !cpts.some(c => c.role === "denied" && l.startsWith(c.cpt))), unsure };
}

// Reads one sentence. Only the details that were heard are returned.
// step: the question that was just asked, which settles bare answers like "59" or "Texas".
export function readClaim(said, { step = "", known = () => false, now = new Date() } = {}) {
  let text = ` ${String(said || "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim()} `;
  let date, payer, pos;
  [date, text] = takeDate(text, now);
  [payer, text] = takePayer(text, step);
  [pos, text] = takePlace(text, step);
  const codes = takeCodes(text, step, known), out = {};
  for (const [k, v] of Object.entries({ date, payer, pos, ...codes })) if (Array.isArray(v) ? v.length : v) out[k] = v;
  if (step === "payer" && !Object.keys(out).length) {
    const name = String(said).trim().replace(/[.?!]+$/, "").replace(/^(?:(?:um|uh|so|okay|ok|it's|it is|that's|the payer is|payer is|the insurance is|insurance is|this is|it was)[\s,]+)+/i, "");
    if (/^[a-z][a-z &.'-]{2,50}$/i.test(name) && !readCommand(name)) out.payer = name[0].toUpperCase() + name.slice(1);
  }
  return out;
}

/* ── Commands ── */
const FIELDS = [["code", /\bdenial( code)?\b|\breason code\b/], ["billed", /\bother (codes?|cpts?)\b|\bbilled\b/], ["cpt", /\bcpts?\b|\bprocedure\b/], ["payer", /\bpayer\b|\binsurance\b|\bpayor\b/], ["dx", /\bdiagnosis\b|\bicd\b/], ["date", /\bdate\b/], ["pos", /\bplace\b/], ["rarc", /\bremark\b/]];
export function readCommand(said) {
  const t = String(said || "").toLowerCase().replace(/[^a-z' ]/g, " ").replace(/\b(please|um|uh|hey|just|can you|could you)\b/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (/^(stop|cancel|quit|exit|close|stop listening|that's all|that is all|i'm done|done|no thanks|no thank you|thank you|thanks|goodbye|bye)$/.test(t)) return { type: "stop" };
  if (/\b(clear|reset|start over|start again|new claim|new denial|another claim|another denial|next claim|next denial)\b/.test(t)) return { type: "new" };
  if (/\b(change|fix|correct the|edit|wrong)\b/.test(t)) return { type: "change", field: FIELDS.find(([, re]) => re.test(t))?.[0] || "" };
  if (/^(skip|skip (it|that|this|this one)|i don't know|don't know|don't have (it|one|that)|i don't have (it|one|that)|not sure|i'm not sure|none|no other codes?|no others|nothing else|there are none|there isn't one|nothing)$/.test(t)) return { type: "skip" };
  if (/\b(summar(y|i[sz]e|ies)|sum (it|this|that) up|in short|in brief|briefly|short version|in (more )?detail|detailed|more details?|explain (it|this|that|more)|full (version|answer|explanation)|quick version)\b/.test(t))
    return { type: /\b(detail|details|detailed|full|explain|long|complete)\b/.test(t) ? "detailed" : "short" };
  if (/\b(repeat|say (that|it) again|say again|pardon)\b|^(what|sorry|again)$/.test(t)) return { type: "repeat" };
  if (/\b(not|don't|do not|never|won't|no) (want to |going to |need to )?appeal/.test(t)) return { type: "no" };
  if (/\b(appeal\w*|dispute|fight (it|this)|reconsideration|challenge (it|this))\b/.test(t)) return { type: "appeal" };
  if (/\b(records?|documents?|documentation|paperwork|record guide)\b/.test(t)) return { type: "records" };
  if (/\b(checklist|policy)\b/.test(t)) return { type: "checklist" };
  if (/\b(verdict|result|results|answer)\b/.test(t)) return { type: "verdict" };
  if (/\b(analy[sz]e|check (it|this|the claim)|run it|go ahead|do it)\b|^(run|check|go)$/.test(t)) return { type: "analyze" };
  if (/^(no|nope|nah|no it's not|not yet|wait)$/.test(t)) return { type: "no" };
  if (/^(yes|yeah|yep|yup|sure|correct|right|that's right|that's correct|okay|ok|sounds good|looks good|next|next steps?|continue|go on|carry on|more|what's next|what do i do|what should i do)\b/.test(t)) return { type: "yes" };
  return null;
}

// Answers while going through the record list. "No" is checked first, so an unclear answer never ticks a record.
export function readRecordReply(said) {
  const t = String(said || "").toLowerCase().replace(/’/g, "'").replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (/\b(go back|back|previous|undo|untick|uncheck)\b/.test(t)) return "back";
  if (/\b(not sure|don't know|do not know|unsure|maybe)\b/.test(t)) return "unsure";
  if (/\b(skip|next( one| record)?|leave it|later|doesn't apply|does not apply|not applicable)\b/.test(t)) return "skip";
  if (/^no\b|\b(nope|nah|not|missing|don't|didn't|doesn't|haven't|hasn't|isn't|can't|cannot|couldn't|without|none|nothing|never)\b/.test(t)) return "no";
  if (/\b(must|should|need to|have to|has to|does it|supposed to) (it )?(show|say|include|contain|see|be in it)\b|\bwhat('s| is) in it\b|\bwhat do i (check|look) for\b/.test(t)) return "shows";
  if (/\b(where|search|how do i (find|get)|find it|locate)\b/.test(t)) return "where";
  if (/^(yes|yeah|yep|yup|sure|correct|right|okay|ok|done|ready|got it|found it|i do|it does|it applies|tick|check)\b|\b(i have|i've got|we have|have it|got it|found it|it's there|tick it|it applies)\b/.test(t)) return "yes";
  return "";
}

// Browsers return several guesses. The one that gives the most claim details wins, and a denial code that exists counts extra.
export function bestReading(guesses, options) {
  const all = guesses.map((said, i) => {
    const claim = readClaim(said, options), fields = Object.keys(claim).filter(k => k !== "unsure");
    return { said, claim, fields, score: fields.length + (claim.code && options.known(claim.code) ? 1 : 0) + (claim.code && !options.known(claim.code) ? -0.5 : 0) - i * 0.1 };
  });
  return all.sort((a, b) => b.score - a.score)[0] || { said: "", claim: {}, fields: [] };
}

/* ── Speaking ── */
export const spell = text => String(text).split(/,\s*/).map(c => c.split("-").map(p => [...p].map(x => (x === "." ? "point" : x)).join(" ")).join(", modifier ")).join(", and ");
// Codes are said one character at a time. Links are left out.
export const speakable = text => String(text || "")
  .replace(/https?:\/\/\S+/g, "the link on screen").replace(/[*_`#]/g, "").replace(/\b(\d{5})[-–](?=\d{5}\b)/g, "$1 to ").replace(/\be\.g\.,?/gi, "for example").replace(/\bi\.e\.,?/gi, "that is")
  .replace(/\b(?:(CO|PR|OA|PI|CR)-[A-Z]?\d{1,3}|\d{5}(?:-[A-Z0-9]{2})?|\d{4}[A-Z]|[A-Z]\d{4,5}|[A-Z]\d[A-Z0-9]\.[A-Z0-9]{1,4}|MA?\d{2,3}|N\d{2,3})\b/g, (c, group) => spell(group ? c.replace("-", "") : c));

// Some browsers go quiet partway through long text, so it is spoken a sentence or so at a time.
export function inPieces(text, max = 170) {
  const out = [];
  for (const part of String(text).replace(/([.!?;])\s+/g, "$1\n").split("\n")) {
    let rest = part.trim();
    while (rest.length > max) { const at = rest.lastIndexOf(" ", max), cut = at > 40 ? at : max; out.push(rest.slice(0, cut)); rest = rest.slice(cut).trim(); }
    if (rest && out.length && (out[out.length - 1] + rest).length < max) out[out.length - 1] += ` ${rest}`; else if (rest) out.push(rest);
  }
  return out;
}

// The browser's first voice is often its most robotic, so prefer the natural ones by name.
export function bestVoice(voices) {
  const english = voices.filter(v => /^en[-_]US/i.test(v.lang)), order = [/natural/i, /google us english/i, /\b(ava|samantha|allison|zoe|evan|nathan)\b.*(premium|enhanced)/i, /premium|enhanced/i, /samantha|ava|allison|zoe/i, /aria|jenny|zira/i];
  for (const re of order) { const v = english.find(x => re.test(x.name)); if (v) return v; }
  return english.find(v => v.default) || english[0] || null;
}
