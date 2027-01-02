// Turns spoken answers into claim details. Each reader returns "" when it isn't sure, so the tool asks again.
import { lineText, parseLines } from "./remittance";

const words = (list, from = 0, step = 1) => Object.fromEntries(list.split(" ").map((w, i) => [w, from + i * step]));
const SMALL = { ...words("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen") };
const TENS = words("twenty thirty forty fifty sixty seventy eighty ninety", 20, 10);
const ORDINALS = { ...words("first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth", 1), twentieth: 20, thirtieth: 30 };
const MONTHS = words("january february march april may june july august september october november december", 1);
const LETTERS = {
  bee: "B", see: "C", sea: "C", dee: "D", ee: "E", eff: "F", gee: "G", aitch: "H", jay: "J", kay: "K", el: "L", em: "M", en: "N", pee: "P", cue: "Q", queue: "Q",
  are: "R", ess: "S", tea: "T", tee: "T", you: "U", vee: "V", ex: "X", why: "Y", zee: "Z", zed: "Z",
  alpha: "A", bravo: "B", charlie: "C", delta: "D", echo: "E", foxtrot: "F", golf: "G", hotel: "H", india: "I", juliet: "J", kilo: "K", lima: "L", mike: "M",
  november: "N", oscar: "O", papa: "P", quebec: "Q", romeo: "R", sierra: "S", tango: "T", uniform: "U", victor: "V", whiskey: "W", xray: "X", yankee: "Y", zulu: "Z",
};
const SOUNDS_LIKE = { to: "2", too: "2", for: "4", fore: "4", won: "1", ate: "8" }; // only right after a digit
const IGNORE = new Set("the is it its it's an my was uh um er please okay ok that that's this there code codes number cpt cpts icd diagnosis denial denied remark rarc reason procedure i'd say said with of".split(" "));

// "nine five eight one zero", "ninety five eight ten" and "95810" all become "95810".
function squash(text) {
  const list = String(text || "").toLowerCase()
    .replace(/\bicd[\s-]*(10|ten)\b/g, " ")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/\b(\w{5})-(?=\w\w\b)/g, "$1 modifier ")
    .replace(/\bx[\s-]ray\b/g, "xray")
    .replace(/\b([a-z]) (?:as in|like in) [a-z]+/g, "$1")
    .replace(/\bthank(s| you)\b/g, " ")
    .replace(/\bi (?=think|have|got|had|believe|guess)/g, "")
    .replace(/\b(it's|it is|that's|is|was) a (?=\S)/g, "$1 ")
    .replace(/[-–—/,;:!?"]/g, " ").replace(/\.(?=\s|$)/g, " ").replace(/([\s]|^)\.(?=\d)/g, "$1point ")
    .split(/\s+/).filter(Boolean);
  const small = i => list[i] in TENS
    ? (SMALL[list[i + 1]] > 0 && SMALL[list[i + 1]] < 10 ? [TENS[list[i]] + SMALL[list[i + 1]], i + 2] : [TENS[list[i]], i + 1])
    : list[i] in SMALL ? [SMALL[list[i]], i + 1] : null;
  const rest = i => { // what follows "hundred" or "thousand"
    let n = small(list[i] === "and" ? i + 1 : i);
    if (!n) return [0, i];
    if (list[n[1]] === "hundred") { const more = rest(n[1] + 1); n = [n[0] * 100 + more[0], more[1]]; }
    return n;
  };
  let out = "", repeat = 1;
  for (let i = 0; i < list.length;) {
    const w = list[i], number = small(i);
    let piece = "";
    if (w === "double" || w === "triple") { repeat = w === "double" ? 2 : 3; i++; continue; }
    if (number) {
      let [n, next] = number;
      for (const [word, size] of [["hundred", 100], ["thousand", 1000]]) if (list[next] === word) { const more = rest(next + 1); n = n * size + more[0]; next = more[1]; if (list[next] === "thousand") { const last = rest(next + 1); n = n * 1000 + last[0]; next = last[1]; } break; }
      piece = String(n); i = next;
    } else {
      i++;
      if (w === "point" || w === "dot" || w === "decimal") piece = ".";
      else if (w === "modifier" || w === "modifiers" || w === "dash" || w === "hyphen") piece = "-";
      else if (w === "and" || w === "comma" || w === "plus") piece = ",";
      else if (w === "right") piece = "-RT";
      else if (w === "left") piece = "-LT";
      else if (w in SOUNDS_LIKE) piece = /\d$/.test(out) ? SOUNDS_LIKE[w] : "";
      else if (w === "oh") piece = "O";
      else if (w in LETTERS) piece = LETTERS[w];
      else if (IGNORE.has(w)) piece = "";
      else if (/\d/.test(w) || w.length <= 2) piece = w.toUpperCase();
      else if (out) piece = "?"; // a misheard word inside a code: never guess, ask again
    }
    out += piece.repeat(repeat); repeat = 1;
  }
  return out;
}

const GROUP_WORDS = [[/\bcontractual obligations?\b/g, "co"], [/\bpatient responsibility\b/g, "pr"], [/\bother adjustments?\b/g, "oa"], [/\bpayer initiated\b/g, "pi"], [/\b(?:ceo|seo|coal|seal|sio)\b/g, "co"], [/\bpie\b/g, "pi"]];
export function spokenDenialCode(text) {
  const t = squash(GROUP_WORDS.reduce((s, [from, to]) => s.replace(from, to), String(text || "").toLowerCase()))
    .replace(/[-.,]/g, "").replace(/^C0/, "CO").replace(/(\d)O/g, "$10");
  const m = t.match(/^(CO|PR|OA|PI|CR)?([A-Z]{0,2}\d{1,3})$/);
  return m ? [m[1], m[2]].filter(Boolean).join("-") : "";
}

const SPOKEN_MODIFIER = /^-([A-Z0-9]{2})|^([A-Z][A-Z0-9])(?!\d{3})|^(2[2-7]|5[0-9]|7[6-9]|91)(?!\d{3})/;
function readLines(s) {
  if (!s) return [];
  const m = s.match(/^(\d{5}|\d{4}[A-Z]|[A-Z]\d{4})/);
  if (!m) return null;
  let rest = s.slice(m[0].length), line = m[0], k;
  while ((k = rest.match(SPOKEN_MODIFIER))) { line += `-${k[1] || k[2] || k[3]}`; rest = rest.slice(k[0].length); }
  const more = readLines(rest);
  return more && [line, ...more];
}
export function spokenCpts(text) {
  const found = [];
  for (const part of squash(text).replace(/O/g, "0").split(",").filter(Boolean)) {
    const mod = /^-/.test(part) && found.length; // "and modifier RT" belongs to the code before it
    const lines = mod ? readLines(found.pop() + part) : readLines(part) || readLines(part.replace(/^A/, ""));
    if (!lines) return "";
    found.push(...lines);
  }
  const { lines, error } = parseLines(found.join(", "));
  return error ? "" : lines.map(lineText).join(", ");
}

export function spokenDiagnosis(text) {
  const codes = squash(text).split(",").filter(Boolean).map(part => {
    const t = part.replace(/-/g, ""), m = (t[0] + t.slice(1).replace(/O/g, "0")).match(/^([A-Z]\d[A-Z0-9])\.?([A-Z0-9]{0,4})$/);
    return m ? m[1] + (m[2] ? `.${m[2]}` : "") : "";
  });
  return codes.length && codes.every(Boolean) ? [...new Set(codes)].join(", ") : "";
}

export function spokenRemark(text) {
  const t = squash(text).replace(/[-.,]/g, ""), m = (t[0] + t.slice(1).replace(/O/g, "0")).match(/^(MA|N|M)(\d{1,3})$/);
  return m ? m[1] + m[2].padStart(m[1] === "MA" ? 2 : 1, "0") : "";
}

export function spokenPayer(text) {
  const t = String(text || "").trim().replace(/[.?!]+$/, "").replace(/^(?:(?:um|uh|so|okay|ok|yes|it's|it is|that's|that is|the payer is|the payer's|payer is|the insurance is|insurance is|this is|it was)[\s,]+)+/i, "");
  return /[a-z]{2}/i.test(t) && t.length <= 80 ? t[0].toUpperCase() + t.slice(1) : "";
}

const iso = (y, m, d) => {
  const at = new Date(Date.UTC(y, m - 1, d));
  return at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? at.toISOString().slice(0, 10) : "";
};
export function spokenDate(text, now = new Date()) {
  const t = String(text || "").toLowerCase().replace(/[.,]/g, " "), today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  if (/\btoday\b/.test(t)) return today;
  if (/\byesterday\b/.test(t)) return new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  let m = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/), year, month, day;
  if (m) [month, day, year] = [+m[1], +m[2], m[3]];
  else {
    const list = t.split(/[\s-]+/).filter(Boolean), at = list.findIndex(w => w in MONTHS);
    if (at < 0) return "";
    month = MONTHS[list[at]];
    const n = [];
    for (const w of list.slice(at + 1)) {
      const last = n[n.length - 1], v = /^\d+(st|nd|rd|th)?$/.test(w) ? parseInt(w, 10) : SMALL[w] ?? TENS[w] ?? ORDINALS[w];
      if (w === "thousand" && last) n[n.length - 1] = last * 1000;
      else if (v === undefined) continue;
      else if (last >= 1000 && last % 1000 === 0) n[n.length - 1] += v;
      else if (last % 10 === 0 && last % 1000 >= 20 && v > 0 && v < 10) n[n.length - 1] += v;
      else n.push(v);
    }
    day = n[0];
    year = n.length > 2 ? n[1] * 100 + n[2] : n[1];
  }
  if (!day || month > 12) return "";
  if (year) return (d => (d && d <= today ? d : ""))(iso(+year < 100 ? 2000 + +year : +year, month, day));
  const thisYear = iso(now.getFullYear(), month, day); // no year said: the most recent one
  return thisYear && thisYear <= today ? thisYear : iso(now.getFullYear() - 1, month, day);
}

const PLACES = [[/emergency|\ber\b/, "23"], [/surg/, "24"], [/skilled/, "31"], [/nursing/, "32"], [/hospice/, "34"], [/dialysis|renal/, "65"], [/rural/, "72"], [/birth/, "25"], [/\blab/, "81"], [/rehab/, "61"], [/out ?patient/, "22"], [/in ?patient/, "21"], [/office/, "11"], [/\bhome\b/, "12"]];
export function spokenPlace(text, known) {
  const code = squash(text).replace(/\D/g, "");
  if (known[code]) return code;
  return PLACES.find(([re]) => re.test(String(text).toLowerCase()))?.[1] || "";
}

// Commands work at any question.
const FIELDS = [["code", /\bdenial( code)?\b|\breason code\b/], ["billed", /\bother\b/], ["cpt", /\bcpts?\b|\bprocedure\b/], ["payer", /\bpayer\b|\binsurance\b|\bpayor\b/], ["dx", /\bdiagnosis\b|\bicd\b/], ["date", /\bdate\b/], ["pos", /\bplace\b/], ["rarc", /\bremark\b/]];
export function spokenCommand(text) {
  const t = String(text || "").toLowerCase().replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
  if (/^(please )?(stop|cancel|quit|exit|stop listening)( please)?$/.test(t)) return { type: "stop" };
  if (/^(please )?(skip|skip (it|that|this|this one)|next|i don't know|don't know|i do not know|not sure|i'm not sure|none|no other codes|there are none|nothing)( please)?$/.test(t)) return { type: "skip" };
  if (/^(please )?(repeat|repeat that|say that again|say again|what|pardon|sorry)( please)?$/.test(t)) return { type: "repeat" };
  if (/\b(change|fix|correct|edit|wrong)\b/.test(t) || /^(no|nope|go back|back|undo)$/.test(t)) {
    const field = FIELDS.find(([, re]) => re.test(t));
    if (field) return { type: "change", field: field[0] };
    if (/^(no|nope|go back|back|undo)$/.test(t) || /\b(change|fix|edit) (that|it|this)\b|\b(that's|that is|it's|is) wrong\b|^wrong$/.test(t)) return { type: "back" };
  }
  return null;
}
export const saidYes = text => /^\W*(yes|yeah|yep|yup|sure|correct|that's right|that's correct|right|go|go ahead|check it|check|do it|okay|ok|please do)\b/i.test(String(text || "")) && !/\b(no|not|don't|wait|change|wrong)\b/i.test(text);

// Codes are read back one character at a time: "95810-RT" is said as "9 5 8 1 0, modifier R T".
export const spell = text => String(text).replace(/\[|\]/g, "").split(/,\s*/).map(c => c.split("-").map(p => [...p].map(x => (x === "." ? "point" : x)).join(" ")).join(", modifier ")).join(", and ");

// Free text made easier to follow by ear: codes are spelled out and web addresses are left out.
export const speakable = text => String(text || "")
  .replace(/https?:\/\/\S+/g, "the link on screen").replace(/[*_`#]/g, "").replace(/\be\.g\.,?/gi, "for example").replace(/\bi\.e\.,?/gi, "that is")
  .replace(/\b(?:(CO|PR|OA|PI)-(?:[A-Z]?\d{1,3})|\d{5}(?:-[A-Z0-9]{2})?|\d{4}[A-Z]|[A-Z]\d{4,5}|[A-Z]\d[A-Z0-9]\.[A-Z0-9]{1,4}|MA?\d{2,3}|N\d{2,3})\b/g, (c, group) => spell(group ? c.replace("-", "") : c));

// Some browsers go quiet partway through long text, so it is spoken a sentence or so at a time.
export function inPieces(text, max = 170) {
  const out = [];
  for (const part of String(text).split(/(?<=[.!?;:])\s+/)) {
    let rest = part;
    while (rest.length > max) { const at = rest.lastIndexOf(" ", max); const cut = at > 40 ? at : max; out.push(rest.slice(0, cut)); rest = rest.slice(cut).trim(); }
    if (out.length && (out[out.length - 1] + rest).length < max) out[out.length - 1] += ` ${rest}`; else if (rest) out.push(rest);
  }
  return out;
}

// What the biller can say while the fix is being read.
export function spokenFollowUp(text) {
  const t = String(text || "").toLowerCase().replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
  if (/\b(new|another|next) (claim|denial)\b|\bstart (over|again)\b/.test(t)) return "new";
  if (/\b(records?|documents?|documentation|paperwork)\b/.test(t)) return "records";
  if (/\b(repeat|again|pardon)\b|^(what|sorry)$/.test(t)) return "repeat";
  if (/\b(back|previous)\b/.test(t)) return "back";
  if (/^(no|nope|stop|done|quit|cancel|that's all|that is all|finished|i'm done|no thanks|no thank you|thank you|thanks|stop listening)\b/.test(t)) return "stop";
  if (/\b(next|yes|yeah|yep|sure|continue|go on|go ahead|okay|ok|carry on|more)\b/.test(t)) return "next";
  return "";
}
