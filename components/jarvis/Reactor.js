import { useEffect, useRef } from "react";

const TAU = Math.PI * 2;
const CYAN = [111, 231, 255], AMBER = [255, 180, 84];
const TONES = { good: [52, 211, 153], bad: [248, 113, 113], warn: [251, 191, 36] };
// How fast the rings turn and how far the sphere moves, for each thing the page can be doing.
const MOODS = { off: [1, 0.02], paused: [0.6, 0.01], listening: [1.6, 0.07], speaking: [2, 0.13], working: [6, 0.05] };

// Points spread evenly over a sphere.
const SPHERE = Array.from({ length: 700 }, (_, i) => {
  const y = 1 - (i / 699) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

// The arc reactor. Its eight outer segments light up as the claim is filled in, and it takes the color of the verdict.
export default function Reactor({ fields, mood, tone, paused }) {
  const ref = useRef(null), live = useRef({}), redraw = useRef(null);
  live.current = { fields, mood, tone };
  useEffect(() => { redraw.current?.(); }, [fields.join(), mood, tone]);

  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext("2d");
    const color = [...CYAN], lit = fields.map(f => (f ? 1 : 0));
    let size = 0, frame = 0, spin = 0, time = 0, last = 0, speed = 1, wave = 0.02;
    const ink = (alpha, c = color) => `rgba(${c.map(Math.round).join(",")},${alpha})`;

    function arc(r, from, to, width, style) {
      ctx.beginPath(); ctx.arc(0, 0, r, from, to);
      ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke();
    }

    function draw() {
      const { fields: now, mood: m } = live.current, R = size / 2, u = size / 480;
      ctx.clearRect(0, 0, size, size);
      ctx.save(); ctx.translate(R, R);

      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      halo.addColorStop(0, ink(0.75)); halo.addColorStop(0.3, ink(0.32)); halo.addColorStop(0.58, ink(0.1)); halo.addColorStop(1, ink(0));
      ctx.fillStyle = halo; ctx.fillRect(-R, -R, size, size);

      // Measuring ring
      for (let i = 0; i < 180; i++) {
        const a = (i / 180) * TAU + spin * 0.05, major = i % 15 === 0, r = R * 0.97;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(a) * (r - (major ? 13 : 6) * u), Math.sin(a) * (r - (major ? 13 : 6) * u));
        ctx.lineWidth = major ? 2 * u : u; ctx.strokeStyle = ink(major ? 0.9 : 0.35); ctx.stroke();
      }
      // Turning arcs
      arc(R * 0.89, 0, TAU, u, ink(0.25));
      for (const [from, length, width] of [[0, 1.3, 5], [1.7, 0.5, 2], [2.6, 1.7, 5], [4.7, 0.25, 8], [5.2, 0.7, 2]])
        arc(R * 0.89, from - spin * 0.16, from + length - spin * 0.16, width * u, ink(0.75));
      arc(R * 0.845, spin * 0.3, spin * 0.3 + 0.55, 3 * u, ink(0.95, AMBER));
      arc(R * 0.845, spin * 0.3 + Math.PI, spin * 0.3 + Math.PI + 0.18, 3 * u, ink(0.95, AMBER));

      // One segment for each claim detail
      now.forEach((_, i) => {
        const a = (i / now.length) * TAU - Math.PI / 2 + 0.035, b = a + TAU / now.length - 0.07;
        arc(R * 0.765, a, b, 15 * u, ink(0.1 + lit[i] * 0.68));
        arc(R * 0.725, a, b, u, ink(0.5));
      });

      // Coils
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + spin * 0.04;
        ctx.save(); ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(R * 0.585, -R * 0.1); ctx.lineTo(R * 0.675, -R * 0.135); ctx.lineTo(R * 0.675, R * 0.135); ctx.lineTo(R * 0.585, R * 0.1); ctx.closePath();
        ctx.fillStyle = ink(0.14 + 0.1 * Math.sin(time * 2 + i * 1.9)); ctx.fill();
        ctx.lineWidth = 1.2 * u; ctx.strokeStyle = ink(0.65); ctx.stroke();
        for (const x of [0.607, 0.63, 0.653]) { ctx.beginPath(); ctx.moveTo(R * x, -R * 0.1); ctx.lineTo(R * x, R * 0.1); ctx.lineWidth = u; ctx.strokeStyle = ink(0.4); ctx.stroke(); }
        ctx.restore();
      }

      if (m === "working") for (let i = 0; i < 26; i++) { // scanning sweep
        const a = time * 3 - i * 0.035;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 0.55, a, a + 0.04); ctx.closePath();
        ctx.fillStyle = ink(0.3 * (1 - i / 26)); ctx.fill();
      }

      // Bright rims, as if lit from inside
      ctx.save(); ctx.shadowColor = ink(1); ctx.shadowBlur = 22 * u;
      arc(R * 0.56, 0, TAU, 2.5 * u, ink(0.95)); arc(R * 0.475, 0, TAU, u, ink(0.5));
      ctx.restore();
      // Lines of longitude, turning with the sphere
      for (let i = 0; i < 6; i++) {
        const turn = Math.cos(spin * 0.35 + (i / 6) * Math.PI);
        ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(turn) * R * 0.44, R * 0.44, 0.2, 0, TAU);
        ctx.lineWidth = u; ctx.strokeStyle = ink(0.24); ctx.stroke();
      }

      // Particle sphere. It ripples while listening or speaking.
      const ry = spin * 0.35, cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(0.42), sx = Math.sin(0.42);
      for (const [x0, y0, z0] of SPHERE) {
        const bump = 1 + wave * (Math.sin(y0 * 7 + time * 6) + Math.sin(x0 * 6 - time * 4.5)) * 0.8;
        const x1 = x0 * cy + z0 * sy, z1 = z0 * cy - x0 * sy, y1 = y0 * cx - z1 * sx, z2 = z1 * cx + y0 * sx;
        const depth = (z2 + 1) / 2, k = R * 0.43 * bump * (0.86 + depth * 0.2);
        ctx.fillStyle = ink(0.12 + depth * 0.85);
        const dot = (0.8 + depth * 2) * u;
        ctx.fillRect(x1 * k - dot / 2, y1 * k - dot / 2, dot, dot);
      }
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.34);
      core.addColorStop(0, "rgba(2,9,16,0.8)"); core.addColorStop(0.55, "rgba(2,9,16,0.6)"); core.addColorStop(1, "rgba(2,9,16,0)");
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, R * 0.34, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // Moves the colors and speeds toward what the page is doing now. With motion off it goes straight there.
    function settle(ease) {
      const { fields: now, mood: m, tone: t } = live.current, want = TONES[t] || CYAN, [s, w] = MOODS[m] || MOODS.off;
      for (let i = 0; i < 3; i++) color[i] += (want[i] - color[i]) * ease;
      now.forEach((f, i) => { lit[i] += ((f ? 1 : 0) - lit[i]) * ease; });
      speed += (s - speed) * ease; wave += (w - wave) * ease;
    }
    function loop(at) {
      const dt = Math.min(0.05, (at - last) / 1000 || 0);
      last = at; time += dt; spin += dt * speed;
      settle(Math.min(1, dt * 4)); draw();
      frame = requestAnimationFrame(loop);
    }
    function still() { settle(1); draw(); }

    const watch = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      size = canvas.clientWidth;
      canvas.width = canvas.height = Math.round(size * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (size) still();
    });
    watch.observe(canvas);
    redraw.current = paused ? still : null;
    if (!paused) frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, [paused]);

  return <canvas ref={ref} aria-hidden="true" className="block aspect-square w-full" />;
}
