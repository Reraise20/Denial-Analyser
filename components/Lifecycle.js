import { useEffect, useRef, useState } from "react";

// The revenue cycle, drawn faintly around the edge of the page with a claim travelling through it.
// Decoration only: it is hidden from screen readers, can be paused, and stays still under Reduce Motion.
const RING = "M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z";
export const STAGES = [
  ["Scheduling", "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"],
  ["Eligibility", "M3 6h18v13H3zM3 10h18M12 15l2 2 4-4"],
  ["Authorization", "M12 3l7 3v5c0 5-3 8-7 10c-4-2-7-5-7-10V6zM9 12l2 2 4-4"],
  ["Visit", "M6 4v5a4 4 0 0 0 8 0V4M10 13v3a4 4 0 0 0 8 0v-2M18 14a2 2 0 1 0 0-4a2 2 0 0 0 0 4z"],
  ["Coding", "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"],
  ["Claim sent", "M21 3L10 14M21 3l-7 18-4-7-7-4z"],
  ["Payer review", "M10.5 17a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13zM15.5 15.5l5 5"],
  ["Denied", RING + "M9 9l6 6M15 9l-6 6"],
  ["Fix or appeal", "M6 3h9l4 4v14H6zM12.5 17v-7M9.5 13l3-3 3 3"],
  ["Payment", "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6z"],
  ["Patient bill", "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
  ["Balance cleared", RING + "M8 12l3 3 5-6"],
];
const DENIED = 7, LAP_MS = 45000, TRAIL = 240;

// Four stages along the top and four down each side, so the work area never covers the sides.
function layout(w, h) {
  const content = Math.min(940, w - 300), gap = (w - content) / 2, left = gap / 2, right = w - left;
  const top = 126, bottom = h - 34, c = 56, r = Math.max(26, Math.min(40, (h - 330) * 0.075));
  const across = i => gap + content * (i + 0.5) / 4, down = i => 236 + (h - 236 - 112) * i / 3;
  const at = [0, 1, 2, 3].map(i => [across(i), top]).concat([0, 1, 2, 3].map(i => [right, down(i)]), [3, 2, 1, 0].map(i => [left, down(i)]));
  const path = `M${across(0)} ${top}H${right - c}a${c} ${c} 0 0 1 ${c} ${c}V${bottom - c}a${c} ${c} 0 0 1 ${-c} ${c}H${left + c}a${c} ${c} 0 0 1 ${-c} ${-c}V${top + c}a${c} ${c} 0 0 1 ${c} ${-c}z`;
  return { w, h, r, at, path };
}

export default function Lifecycle({ calm, paused, jump, tag }) {
  const [box, setBox] = useState(null);
  const [now, setNow] = useState(DENIED);
  const track = useRef(null), claim = useRef(null);
  const m = useRef({ at: 0, len: 0, marks: [] }).current;
  m.calm = calm; m.paused = paused;

  const place = () => {
    const stage = m.marks.reduce((s, d, i) => (m.at >= d - 46 ? i : s), 0);
    setNow(m.at > m.len - 46 ? 0 : stage);
    if (!track.current || !claim.current) return;
    const p = track.current.getPointAtLength(m.at);
    claim.current.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    track.current.setAttribute("stroke-dashoffset", (TRAIL - m.at).toFixed(1));
  };
  const goTo = i => { if (m.len) { m.at = m.marks[i]; place(); } };

  useEffect(() => {
    const fit = () => setBox(layout(document.documentElement.clientWidth, window.innerHeight));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // Find how far along the track each stage sits, and keep the claim's place when the window changes size.
  useEffect(() => {
    if (!box || !track.current) return;
    const el = track.current, len = el.getTotalLength(), share = m.len ? m.at / m.len : null;
    const points = Array.from({ length: 600 }, (_, i) => { const d = len * i / 600, p = el.getPointAtLength(d); return [d, p.x, p.y]; });
    m.marks = box.at.map(([x, y]) => points.reduce((a, b) => (Math.hypot(b[1] - x, b[2] - y) < Math.hypot(a[1] - x, a[2] - y) ? b : a))[0]);
    m.len = len;
    m.at = share === null ? m.marks[DENIED] : share * len;
    place();
  }, [box]);

  useEffect(() => { if (jump) goTo(jump.stage); }, [jump]);

  useEffect(() => {
    let frame, last = 0;
    const tick = t => {
      const dt = Math.min(t - (last || t), 60);
      last = t;
      if (!m.paused && m.len && dt) { m.at = (m.at + m.len * dt / LAP_MS * (m.calm ? 0.45 : 1)) % m.len; place(); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const glow = now === DENIED ? "#ff9466" : "#e8ff47";
  return (
    <div aria-hidden="true">
      {box && (
        <svg className={`cycle${calm ? " calm" : ""}`} viewBox={`0 0 ${box.w} ${box.h}`}>
          <path d={box.path} fill="none" stroke="#7f8fff" strokeWidth="3" />
          <path ref={track} d={box.path} fill="none" stroke={glow} strokeWidth="7" strokeDasharray={`${TRAIL} 99999`} />
          {STAGES.map(([name, icon], i) => {
            const on = i === now, ink = i === DENIED ? "#ff9466" : on ? "#e8ff47" : "#aab5ff";
            return (
              <g key={name} transform={`translate(${box.at[i][0]} ${box.at[i][1]})`}>
                <circle r={box.r} fill={on ? "#0c1a8c" : "#1a2fd6"} stroke={ink} strokeWidth="3" />
                <path d={icon} transform={`scale(${box.r / 23}) translate(-12 -12)`} fill="none" stroke={ink} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <text y={box.r + 23} className="cycle-name" fill={on ? "#ffffff" : "#c3cbff"}>{name}</text>
              </g>
            );
          })}
          <g ref={claim}>
            <g transform="rotate(-8)">
              <rect x="-20" y="-26" width="40" height="52" rx="5" fill="#ffffff" />
              <path d="M-11 -14H11M-11 -5H11M-11 4H3" stroke="#1a2fd6" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="11" cy="17" r="9" fill={glow} />
            </g>
            <text y="-36" className="cycle-tag" fill="#ffffff">{tag}</text>
          </g>
        </svg>
      )}
      <div className={`cycle-strip${calm ? " calm" : ""}`}>
        <div className="cycle-dots">{STAGES.map(([name], i) => <i key={name} style={{ background: i === now ? glow : i === DENIED ? "#ff9466" : "#7f8fff", height: i === now ? 14 : 6 }} />)}</div>
        <span>{STAGES[now][0]}</span>
      </div>
    </div>
  );
}
