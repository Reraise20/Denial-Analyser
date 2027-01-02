import { useEffect, useRef, useState } from "react";

// The footage behind the diagram, and the still shown until it plays. Both are files in /public.
// The still is the footage's first frame, so the switch doesn't show.
const VIDEO = "/rcm-lifecycle.mp4", POSTER = "/rcm-backdrop.jpg";

const STAGES = [
  ["01", 110, 150, "ELIGIBILITY"], ["02", 450, 150, "ENCOUNTER & DOCS"], ["03", 800, 150, "CPT / ICD-10 CODING"], ["04", 1130, 150, "837 CLAIM SCRUB"],
  ["05", 1020, 350, "835 ADJUDICATION"], ["06", 640, 350, "DENIAL TRIAGE"], ["07", 260, 350, "APPEAL & RECOVERY"],
];
const COLOR = { "05": "#FFB86E", "06": "#FFB86E", "07": "#34D399" };

function Particles({ paused }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext("2d");
    const dots = Array.from({ length: 28 }, (_, i) => ({
      t: (i / 28) * Math.PI * 2, speed: 0.004 + (i % 5) * 0.0012, lane: (i % 3) - 1, radius: 1.6 + (i % 3) * 0.8,
      color: i % 4 === 0 ? "#FFB86E" : i % 3 === 0 ? "#34D399" : "#89CEFF",
    }));
    let tick = 0, frame = 0;
    function draw() {
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      for (const p of dots) {
        const progress = (p.t % (Math.PI * 2)) / (Math.PI * 2);
        const x = progress * (w + 80) - 40, y = h * (0.48 + p.lane * 0.14) + Math.sin(progress * Math.PI * 3 + tick) * 28;
        ctx.fillStyle = ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(tick * 2 + p.t);
        ctx.beginPath(); ctx.arc(x, y, p.radius, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.22;
        ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x, y); ctx.stroke();
      }
    }
    function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; draw(); }
    function loop() {
      tick += 0.016;
      for (const p of dots) p.t += p.speed;
      draw();
      frame = requestAnimationFrame(loop);
    }
    resize();
    window.addEventListener("resize", resize);
    if (!paused) frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", resize); };
  }, [paused]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full opacity-80" />;
}

// The revenue cycle behind the workspace. Decoration only, so screen readers skip it.
export default function Backdrop({ paused }) {
  const [stage, setStage] = useState(6);
  const [showVideo, setShowVideo] = useState(false);
  const svg = useRef(null), video = useRef(null);
  // Phones keep the still to save data, and nothing downloads while motion is off.
  useEffect(() => {
    if (!paused && window.matchMedia("(min-width: 1024px)").matches) setShowVideo(true);
  }, [paused]);
  useEffect(() => { if (showVideo && !paused) video.current?.play().catch(() => {}); }, [showVideo, paused]);
  useEffect(() => {
    if (paused) { svg.current?.pauseAnimations(); video.current?.pause(); return; }
    svg.current?.unpauseAnimations();
    const t = setInterval(() => setStage(s => (s % 7) + 1), 3200);
    return () => clearInterval(t);
  }, [paused]);

  return (
    <div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-0 flex select-none flex-col overflow-hidden ${paused ? "motion-paused" : ""}`}>
      <div className="cinema-video-layer absolute inset-0 opacity-90">
        <img src={POSTER} alt="" className="absolute inset-0 h-full w-full object-cover" />
        {showVideo && <video ref={video} loop muted playsInline src={VIDEO} className="absolute inset-0 h-full w-full object-cover" />}
      </div>
      <Particles paused={paused} />
      <div className="cinema-sweep-layer absolute -inset-1/4 bg-[radial-gradient(ellipse_at_center,rgba(137,206,255,0.18)_0%,rgba(52,211,153,0.08)_40%,transparent_72%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-surface/55 via-surface/15 to-surface/70" />

      <div className="absolute inset-x-0 top-0 hidden justify-between px-6 pt-16 font-mono text-[11px] uppercase tracking-widest text-primary lg:flex">
        <span>RCM lifecycle</span>
        <span>Stage {String(stage).padStart(2, "0")}/07 · {paused ? "Paused" : "Playing"}</span>
      </div>
      <svg ref={svg} viewBox="0 0 1280 520" fill="none" className="relative z-10 mx-auto my-auto w-full max-w-[1440px] opacity-85">
        <path id="rcm-loop" d="M90 150 H1190 C1235 150 1235 350 1190 350 H90 C45 350 45 150 90 150" stroke="#3E4850" strokeOpacity="0.55" strokeWidth="2" />
        <path d="M90 150 H1190" stroke="#89CEFF" strokeWidth="2" className="rcm-stream-line" />
        <path d="M1190 150 C1235 150 1235 350 1190 350 H90 C45 350 45 150 90 150" stroke="#34D399" strokeWidth="1.5" className="rcm-stream-line" />
        <circle r="4.5" fill="#89CEFF" opacity="0.9"><animateMotion dur="14s" repeatCount="indefinite"><mpath href="#rcm-loop" /></animateMotion></circle>
        {STAGES.map(([n, x, y, name]) => {
          const active = +n === stage, color = COLOR[n] || "#89CEFF";
          return (
            <g key={n} transform={`translate(${x}, ${y})`}>
              <circle r={active ? 30 : 22} fill="#0B1321" fillOpacity="0.65" stroke={color} strokeWidth={active ? 2 : 1.5} className={active ? "rcm-node-active" : undefined} />
              <text y="4" textAnchor="middle" fill={color} className="font-mono" fontSize="11">{n}</text>
              <text y={active ? 50 : 42} textAnchor="middle" fill="#DBE2F7" className="font-label" fontSize="12" letterSpacing="1">{name}</text>
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-0 hidden justify-between px-6 pb-4 font-mono text-[11px] uppercase tracking-widest text-secondary lg:flex">
        <span>CARC / RARC deterministic engine</span>
        <span>CMS NCCI · LCD · Global surgery</span>
      </div>
    </div>
  );
}
