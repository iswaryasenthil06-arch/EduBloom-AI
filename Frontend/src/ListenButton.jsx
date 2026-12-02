import { useEffect, useRef, useState } from "react";

function normal(lang) {
  return (lang || "").toLowerCase().replace("_", "-");
}

// Find the best voice for the language. Tamil: any voice that starts with "ta".
function pickVoice(voices, language) {
  if (language === "ta") {
    return voices.find((v) => normal(v.lang).startsWith("ta")) || null;
  }
  return (
    voices.find((v) => normal(v.lang) === "en-in") ||
    voices.find((v) => normal(v.lang).startsWith("en")) ||
    null
  );
}

// Chrome stops reading long text after about 15 seconds, so read it in short pieces.
function splitText(text) {
  const sentences = text.match(/[^.!?।\n]+[.!?।]*/g) || [text];
  const chunks = [];
  let current = "";
  for (const s of sentences) {
    if ((current + s).length > 180 && current) {
      chunks.push(current.trim());
      current = s;
    } else {
      current += s;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export default function ListenButton({ text, language = "en" }) {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState([]);
  const [note, setNote] = useState("");
  const run = useRef(0);

  // Voices load a moment after the page opens, so wait for them
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener("voiceschanged", load);
    return () => synth.removeEventListener("voiceschanged", load);
  }, [supported]);

  // Stop speaking when the user leaves the page or the text changes
  useEffect(() => {
    setNote("");
    return () => {
      run.current += 1;
      if (supported) window.speechSynthesis.cancel();
    };
  }, [text, supported]);

  if (!supported || !text) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    if (speaking) {
      run.current += 1;
      synth.cancel();
      setSpeaking(false);
      return;
    }

    const lang = language === "ta" ? "ta-IN" : "en-IN";
    const voice = pickVoice(synth.getVoices(), language);

    if (language === "ta" && !voice) {
      setNote(
        "No Tamil voice is installed on this device. In Windows, open Speech settings, " +
          "choose Add voices, and add Tamil (India). Or open the app in Microsoft Edge."
      );
      return;
    }
    setNote("");

    const id = ++run.current;
    const chunks = splitText(text);
    synth.cancel();

    chunks.forEach((chunk, i) => {
      const utter = new SpeechSynthesisUtterance(chunk);
      utter.lang = lang;
      if (voice) utter.voice = voice;
      utter.rate = 0.95;
      const finish = () => {
        if (run.current === id && i === chunks.length - 1) setSpeaking(false);
      };
      utter.onend = finish;
      utter.onerror = () => {
        if (run.current === id) setSpeaking(false);
      };
      synth.speak(utter);
    });
    setSpeaking(true);
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 6 }}>
      <button
        type="button"
        onClick={toggle}
        style={{
          padding: "8px 14px",
          background: speaking ? "#dc2626" : "#4f46e5",
          color: "#fff",
          border: 0,
          borderRadius: 6,
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        {speaking ? "⏹ Stop" : "🔊 Listen"}
      </button>
      {note && (
        <small role="alert" style={{ maxWidth: 320, color: "#b3261e", lineHeight: 1.4 }}>
          {note}
        </small>
      )}
    </span>
  );
}