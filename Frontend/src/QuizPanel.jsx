import { useEffect, useMemo, useState } from "react";

const COLORS = ["#4f46e5", "#16a34a", "#f59e0b", "#ef4444", "#06b6d4", "#ec4899"];

export default function QuizPanel({ doc }) {
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(Math.min(doc.page_count, 15));
  const [count, setCount] = useState(5);
  const [language, setLanguage] = useState("en");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [questions, setQuestions] = useState(null);
  const [picked, setPicked] = useState({}); // question number -> option number
  const [showConfetti, setShowConfetti] = useState(false);

  async function makeQuiz() {
    setLoading(true);
    setError("");
    setQuestions(null);
    setPicked({});
    setShowConfetti(false);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_id: doc.doc_id,
          start_page: Number(start),
          end_page: Number(end),
          count: Number(count),
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Quiz failed (${res.status})`);
      setQuestions(data.questions);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const answered = questions ? Object.keys(picked).length : 0;
  const score = questions ? questions.filter((q, i) => picked[i] === q.answer).length : 0;
  const finished = questions && answered === questions.length;
  const perfect = finished && score === questions.length;
  const percent = finished ? score / questions.length : 0;

  // Confetti for 4 seconds when the score is perfect
  useEffect(() => {
    if (perfect) {
      setShowConfetti(true);
      const t = setTimeout(() => setShowConfetti(false), 4000);
      return () => clearTimeout(t);
    }
  }, [perfect]);

  // Random confetti pieces, made once
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        duration: 2.2 + Math.random() * 1.8,
        size: 6 + Math.random() * 8,
        color: COLORS[i % COLORS.length],
        round: i % 3 === 0,
      })),
    []
  );

  let emoji = "😊";
  let title = "Good job!";
  let message = "You are doing well. Try a new quiz to improve even more.";
  let barColor = "#4f46e5";
  let barBg = "#f5f3ff";
  if (perfect) {
    emoji = "🎉";
    title = "Perfect score!";
    message = "You got every answer right. Excellent work!";
    barColor = "#16a34a";
    barBg = "#f0fdf4";
  } else if (finished && percent < 0.6) {
    emoji = "😢";
    title = "Don't give up!";
    message = "Read the explanations above, then click New quiz and try again.";
    barColor = "#dc2626";
    barBg = "#fef2f2";
  }

  const box = { padding: 8, width: 70 };

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 20 }}>
      <style>{`
        @keyframes eb-fall {
          0%   { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(105vh) rotate(720deg); opacity: 0.9; }
        }
        @keyframes eb-pop {
          0%   { transform: scale(0.3); opacity: 0; }
          60%  { transform: scale(1.3); opacity: 1; }
          100% { transform: scale(1); }
        }
      `}</style>

      {showConfetti && (
        <div style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 9999 }}>
          {pieces.map((p) => (
            <span
              key={p.id}
              style={{
                position: "absolute",
                top: 0,
                left: `${p.left}%`,
                width: p.size,
                height: p.size * (p.round ? 1 : 1.6),
                background: p.color,
                borderRadius: p.round ? "50%" : 2,
                animation: `eb-fall ${p.duration}s ${p.delay}s linear forwards`,
              }}
            />
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label>
          From page<br />
          <input type="number" min="1" max={doc.page_count} value={start} onChange={(e) => setStart(e.target.value)} style={box} />
        </label>
        <label>
          To page<br />
          <input type="number" min="1" max={doc.page_count} value={end} onChange={(e) => setEnd(e.target.value)} style={box} />
        </label>
        <label>
          Questions<br />
          <select value={count} onChange={(e) => setCount(e.target.value)} style={{ padding: 8 }}>
            <option value="5">5</option>
            <option value="8">8</option>
            <option value="10">10</option>
          </select>
        </label>
        <label>
          Language<br />
          <select value={language} onChange={(e) => setLanguage(e.target.value)} style={{ padding: 8 }}>
            <option value="en">English</option>
            <option value="ta">தமிழ்</option>
          </select>
        </label>
        <button
          onClick={makeQuiz}
          disabled={loading}
          style={{ padding: "10px 18px", background: "#4f46e5", color: "#fff", border: 0, borderRadius: 6, fontWeight: 600, cursor: "pointer" }}
        >
          {loading ? "Making quiz..." : questions ? "New quiz" : "Make quiz"}
        </button>
      </div>

      {error && (
        <p style={{ background: "#fee2e2", color: "#b91c1c", padding: 12, borderRadius: 6 }}>{error}</p>
      )}

      {questions && (
        <div style={{ marginTop: 20 }}>
          {questions.map((q, i) => {
            const chosen = picked[i];
            const done = chosen !== undefined;
            return (
              <div key={i} style={{ marginBottom: 22 }}>
                <p style={{ fontWeight: 600, margin: "0 0 8px" }}>
                  {i + 1}. {q.question}
                </p>
                {q.options.map((opt, j) => {
                  let bg = "#fff";
                  let border = "#d1d5db";
                  if (done && j === q.answer) { bg = "#dcfce7"; border = "#16a34a"; }
                  else if (done && j === chosen) { bg = "#fee2e2"; border = "#dc2626"; }
                  return (
                    <button
                      key={j}
                      disabled={done}
                      onClick={() => setPicked({ ...picked, [i]: j })}
                      style={{
                        display: "block", width: "100%", textAlign: "left", padding: "10px 12px",
                        marginBottom: 6, background: bg, border: `1px solid ${border}`,
                        borderRadius: 6, fontSize: 15, cursor: done ? "default" : "pointer", color: "#111",
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
                {done && (
                  <p style={{ margin: "6px 0 0", fontSize: 14, color: "#444" }}>
                    {chosen === q.answer ? "Correct. " : "Not quite. "}
                    {q.explanation} {q.page ? `(page ${q.page})` : ""}
                  </p>
                )}
              </div>
            );
          })}

          {finished && (
            <div
              style={{
                background: barBg,
                borderLeft: `4px solid ${barColor}`,
                padding: 16,
                display: "flex",
                alignItems: "center",
                gap: 14,
              }}
            >
              <span style={{ fontSize: 44, lineHeight: 1, animation: "eb-pop 0.6s ease-out" }}>{emoji}</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>
                  {title} Your score: {score} out of {questions.length}
                </div>
                <div style={{ fontSize: 14, color: "#444", marginTop: 4 }}>{message}</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}