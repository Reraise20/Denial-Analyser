import { useEffect, useRef, useState } from "react";
import { Icon } from "./ui";

const BARS = [8, 14, 20, 12, 20, 16, 20, 12, 8];

// Speech to text runs in the browser. Chrome sends the audio to Google, so the tooltip asks for codes only.
export default function VoiceButton({ onCommand }) {
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const recognition = useRef(null), latest = useRef(onCommand);
  useEffect(() => { latest.current = onCommand; });
  useEffect(() => () => recognition.current?.abort(), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4000);
    return () => clearTimeout(t);
  }, [message]);

  function toggle() {
    if (listening) { recognition.current?.stop(); return; }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) { setMessage("Not supported in this browser"); return; }
    const r = new Speech();
    r.lang = "en-US";
    r.onresult = e => setMessage(latest.current(e.results[0][0].transcript || ""));
    r.onerror = e => { if (e.error !== "aborted") setMessage({ "not-allowed": "Microphone is blocked", "no-speech": "Didn't hear anything" }[e.error] || "Voice didn't work"); };
    r.onend = () => setListening(false);
    recognition.current = r;
    setMessage("");
    try { r.start(); setListening(true); } catch { setMessage("Voice didn't work"); }
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={listening}
      title={"Say a code or a command, such as “CO 59”, “M 144”, “analyze” or “record guide”. Your browser may send the audio to its speech service, so don't say patient details."}
      className={`inline-flex items-center gap-gutter-sm rounded-full border bg-primary/10 px-gutter-md py-gutter-xs text-cream shadow-[0_0_24px_rgba(137,206,255,0.28)] transition-colors hover:border-primary hover:bg-primary/15 ${listening ? "voice-listening border-primary" : "border-primary/55"}`}>
      <Icon name={listening ? "graphic_eq" : "mic"} size={18} className="text-primary" />
      <span className="inline-flex h-5 items-center gap-1" aria-hidden="true">
        {BARS.map((h, i) => <span key={i} className={`voice-wave-bar w-1 rounded-full ${h === 20 ? "bg-cream" : "bg-primary"}`} style={{ height: h, animationDelay: `${(i * 120) % 500}ms` }} />)}
      </span>
      <span className="font-mono text-mono-sm" aria-live="polite">{listening ? "Listening…" : message || "Voice"}</span>
    </button>
  );
}
