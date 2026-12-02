import { useState } from "react";

export default function AskPanel({ docId }) {
  const [question, setQuestion] = useState("");
  const [language, setLanguage] = useState("en");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function ask() {
    if (!question.trim()) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc_id: docId, question, language }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Question failed (${res.status})`);
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 20 }}>
      <textarea
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="Type your question about the PDF..."
        rows={3}
        style={{ width: "100%", padding: 10, fontSize: 16, boxSizing: "border-box" }}
      />
      <div style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center" }}>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} style={{ padding: 8 }}>
          <option value="en">English</option>
          <option value="ta">தமிழ்</option>
        </select>
        <button
          onClick={ask}
          disabled={loading}
          style={{ padding: "10px 18px", background: "#4f46e5", color: "#fff", border: 0, borderRadius: 6, fontWeight: 600, cursor: "pointer" }}
        >
          {loading ? "Thinking..." : "Ask"}
        </button>
      </div>

      {error && (
        <p style={{ background: "#fee2e2", color: "#b91c1c", padding: 12, borderRadius: 6 }}>{error}</p>
      )}
      {result && (
        <div style={{ marginTop: 16, borderLeft: "4px solid #4f46e5", padding: "8px 14px", background: "#f5f3ff" }}>
          <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{result.answer}</p>
          {result.pages.length > 0 && (
            <p style={{ margin: "8px 0 0", fontSize: 13, color: "#555" }}>
              Found on page {result.pages.join(", ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}