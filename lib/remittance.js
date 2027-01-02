// Reads claim lines typed by the biller and remittance text (835 segments or plain EOB wording).
// Runs in the browser only: the pasted text itself is never sent anywhere.

const CPT = /^(\d{5}|\d{4}[A-Z]|[A-Z]\d{4}|\d{4})$/;
const CPT_MID = /^(\d{5}|\d{4}[A-Z])$/; // after the first code, E1165 is read as a diagnosis
const MODIFIER = /^[A-Z0-9]{2}$/;
const DX = /^[A-Z]\d[A-Z0-9](\.?[A-Z0-9]{1,4})?$/;

export const lineText = l => `${l.cpt}${l.modifier ? "-" + l.modifier : ""}${l.dx ? " [" + l.dx + "]" : ""}`;

// "73030-26-RT, 99213-25 E11.9" becomes two lines. Anything not understood gives an error, so nothing is dropped silently.
export function parseLines(text) {
  const lines = [];
  let cur = null;
  for (const chunk of String(text || "").toUpperCase().split(/[,;\n]+/)) {
    const tokens = chunk.replace(/[[\]]/g, " ").split(/[\s\-\u2010-\u2015]+/).filter(Boolean);
    for (let i = 0; i < tokens.length; i++) {
      const x = tokens[i];
      if ((i === 0 ? CPT : CPT_MID).test(x)) { cur = { cpt: x, modifiers: [], dx: "" }; lines.push(cur); }
      else if (!cur) return { lines: [], error: "Start with the CPT, then the modifiers, then the diagnosis. Example: 99213-25 E11.9" };
      else if (MODIFIER.test(x)) {
        if (cur.modifiers.length === 4) return { lines: [], error: `${cur.cpt} has more than 4 modifiers. A claim line can have up to 4.` };
        cur.modifiers.push(x);
      }
      else if (DX.test(x)) {
        if (cur.dx) return { lines: [], error: `${cur.cpt} has more than one diagnosis here. Put the others in the Diagnosis box.` };
        cur.dx = x;
      }
      else return { lines: [], error: `"${x}" wasn't recognized. A CPT has 5 characters and a modifier has 2, like 59 or RT.` };
    }
  }
  return { lines: lines.map(l => ({ ...l, modifier: l.modifiers.join("-") })), error: "" };
}

const ROUTINE = ["1", "2", "3", "23", "45", "253"]; // patient share, prior payer, contract and sequestration amounts
const isRoutine = code => ROUTINE.includes(code.split("-")[1]);
const payerCase = t => t.trim().split(/\s+/).map(w => w === "OF" ? "of" : (w === "NEW" || w.length > 3) && /[AEIOUY]/.test(w) ? w[0] + w.slice(1).toLowerCase() : w).join(" ");
// Keeps what was typed, unless it is all capitals.
const nameOf = t => (t === t.toUpperCase() ? payerCase(t) : t);

function read835(text) {
  const claims = [{ lines: [], adj: [], rarc: "", date: "", pos: "" }];
  let payer = "", line = null;
  for (const seg of text.toUpperCase().split(/[~\r\n]+/)) {
    const e = seg.trim().split("*"), claim = claims[claims.length - 1];
    if (e[0] === "N1" && e[1] === "PR" && e[2]) payer = payerCase(e[2]);
    else if (e[0] === "CLP") { claims.push({ lines: [], adj: [], rarc: "", date: "", pos: e[8] || "" }); line = null; }
    else if (e[0] === "SVC") {
      const [, cpt, ...rest] = (e[1] || "").split(/[:>^]/);
      line = null;
      if (CPT.test(cpt || "")) { line = { text: [cpt, ...rest.filter(m => MODIFIER.test(m))].join("-"), adj: [], rarc: "", date: "" }; claim.lines.push(line); }
    }
    else if (e[0] === "CAS") for (let i = 2; i < e.length; i += 3) { if (e[i]) (line || claim).adj.push(`${e[1]}-${e[i].replace(/^0+(?=\d)/, "")}`); }
    else if (e[0] === "LQ" && e[1] === "HE" && e[2]) { const at = line || claim; at.rarc = at.rarc || e[2]; }
    else if (e[0] === "DTM" && ["472", "150", "232"].includes(e[1]) && /^\d{8}$/.test(e[2] || "")) (line || claim).date = e[2].replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3");
  }
  const denials = c => [...new Set([...c.lines.flatMap(l => l.adj), ...c.adj].filter(a => !isRoutine(a)))];
  const denied = claims.filter(c => denials(c).length);
  const claim = denied[0] || claims.find(c => c.lines.length) || claims[0];
  const codes = denials(claim), code = codes[0] || "", notes = [];
  const hit = claim.lines.filter(l => l.adj.includes(code)), lines = !code ? [] : hit.length ? hit : claim.lines;
  if (!code && claims.some(c => c.adj.length || c.lines.some(l => l.adj.length))) notes.push("Only normal payment adjustments were found, not a denial.");
  if (codes.length > 1) notes.push(`This claim also has ${codes.slice(1).join(", ")}. Check each one separately.`);
  if (denied.length > 1) notes.push(`${denied.length} denied claims were pasted. This is the first one.`);
  return {
    code, payer, notes, dx: "",
    denied: lines.map(l => l.text).join(", "),
    billed: claim.lines.filter(l => !lines.includes(l)).map(l => l.text).join(", "),
    rarc: lines.find(l => l.rarc)?.rarc || claim.rarc, pos: claim.pos,
    date: lines.find(l => l.date)?.date || claim.date,
  };
}

function readPlain(text) {
  const t = text.toUpperCase(), notes = [];
  const code = t.match(/\b(CO|PR|OA|PI)[\s-]*(\d{1,3}|[A-Z]\d{1,2})\b/);
  const cpts = [...new Set([...t.matchAll(/(?:^|[\s,:(])((?:\d{5}|\d{4}[A-Z]|[A-CEGHJ-MP-V]\d{4})(?:-[A-Z0-9]{2})*)(?![\w.-])/g)].map(m => m[1]))];
  const dx = [...new Set([...t.matchAll(/\b([A-Z]\d[A-Z0-9]\.[A-Z0-9]{1,4})\b/g)].map(m => m[1]))];
  const payer = text.match(/\bmedicare of (?:(?:north|south|west|new|rhode|district of) )?[a-z]+/i) || text.match(/\b(?:payer|payor|insurance)\s*:\s*([^\n,;]+)/i)
    || text.match(/\b(aetna|cigna|humana|united ?healthcare|uhc|anthem|medicaid|bcbs(?: of [a-z]+)?|blue cross(?: blue shield)?(?: of [a-z]+)?)\b/i);
  const rarc = t.match(/\b(MA?\d{2,3}|N\d{2,3})\b(?!\.)/);
  if (cpts.length > 1) notes.push("More than one CPT was found. Keep only the denied ones in Denied CPT.");
  return { code: code ? `${code[1]}-${code[2]}` : "", denied: cpts.join(", "), billed: "", dx: dx.join(", "), payer: payer ? nameOf((payer[1] || payer[0]).trim()) : "", rarc: rarc ? rarc[1] : "", pos: "", date: "", notes };
}

export function readRemittance(text) {
  const t = String(text || "");
  return /(^|[\s~])(SVC|CAS|CLP|N1)\*/i.test(t) ? read835(t) : readPlain(t);
}
