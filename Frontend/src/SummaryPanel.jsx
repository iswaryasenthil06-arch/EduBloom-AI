import { useState } from "react";
import { getSummary } from "./api.js";
import ListenButton from "./ListenButton.jsx";

// Finds dates such as 05.11.2026, 25/11/2026, 5 November 2026, November 5, 2026
const MONTHS =
  "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";
const DATE_RE = new RegExp(
  "\\b\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}\\b" +
    "|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:" + MONTHS + ")\\.?,?\\s+\\d{4}\\b" +
    "|\\b(?:" + MONTHS + ")\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b",
  "gi"
);

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const IS_DATE = new RegExp("^(?:" + DATE_RE.source + ")$", "i");

// Marks every date (yellow) and every key term (violet) like a highlighter pen
function Highlighted({ text, terms = [], from = 0 }) {
  const list = terms.filter((t) => t && t.length > 2).sort((a, b) => b.length - a.length);
  const source = list.length ? DATE_RE.source + "|" + list.map(escapeRe).join("|") : DATE_RE.source;
  const re = new RegExp(source, "gi");
  const parts = [];
  let last = 0;
  let count = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const kind = IS_DATE.test(m[0]) ? "hl sweep" : "hl term sweep";
    parts.push(
      <mark key={"d" + m.index} className={kind} style={{ "--i": from + count }}>
        {m[0]}
      </mark>
    );
    count += 1;
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function normalize(summary) {
  if (typeof summary === "string") {
    return { overview: summary, key_points: [], important_dates: [], key_terms: [] };
  }
  return {
    overview: summary.overview || "",
    key_points: summary.key_points || [],
    important_dates: summary.important_dates || [],
    key_terms: summary.key_terms || [],
  };
}

function toPlainText(s) {
  const lines = [];
  if (s.overview) lines.push(s.overview, "");
  if (s.important_dates.length) {
    lines.push("Dates to remember");
    s.important_dates.forEach((d) =>
      lines.push("- " + d.date + (d.event ? ": " + d.event : "") + (d.page ? " (p. " + d.page + ")" : ""))
    );
    lines.push("");
  }
  if (s.key_points.length) {
    lines.push("Key points");
    s.key_points.forEach((p) => lines.push("- " + p.text + (p.page ? " (p. " + p.page + ")" : "")));
    lines.push("");
  }
  if (s.key_terms.length) lines.push("Key terms: " + s.key_terms.join(", "));
  return lines.join("\n").trim();
}

// Text for the voice: no dashes or page marks, so it sounds natural
function toSpeechText(s) {
  const parts = [];
  if (s.overview) parts.push(s.overview);
  if (s.important_dates.length) {
    parts.push(
      s.important_dates.map((d) => d.date + (d.event ? ": " + d.event : "")).join(". ")
    );
  }
  if (s.key_points.length) {
    parts.push(s.key_points.map((p) => p.text).join(". "));
  }
  return parts.join(". ");
}

function Skeleton({ label }) {
  return (
    <div className="skel" role="status" aria-live="polite">
      <p className="muted">{label}</p>
      <i style={{ width: "92%" }} />
      <i style={{ width: "78%" }} />
      <i style={{ width: "86%" }} />
      <i style={{ width: "58%" }} />
    </div>
  );
}

function Result({ data, copied, onCopy }) {
  const s = data.summary;
  const lang = data.language === "ta" ? "ta" : "en";
  const after = s.important_dates.length; // text highlights start after the dates list

  return (
    <article className="result">
      <header className="result-head">
        <h3>Summary of pages {data.start_page}–{data.end_page}</h3>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <ListenButton text={toSpeechText(s)} language={lang} />
          <button className="ghost" type="button" onClick={onCopy}>
            {copied ? "Copied" : "Copy summary"}
          </button>
        </div>
      </header>

      {s.overview && (
        <p className="overview" lang={lang}>
          <Highlighted text={s.overview} terms={s.key_terms} from={after} />
        </p>
      )}

      <section className="block dates-block" aria-labelledby="dates-title">
        <h4 id="dates-title">Dates to remember</h4>
        {s.important_dates.length ? (
          <ul className="dates">
            {s.important_dates.map((d, i) => (
              <li key={i}>
                <span className="when">
                  <mark className="hl sweep" style={{ "--i": i }}>{d.date}</mark>
                </span>
                <span className="what" lang={lang}>{d.event}</span>
                {d.page ? <span className="pg">p. {d.page}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No dates were found in these pages.</p>
        )}
      </section>

      {s.key_points.length > 0 && (
        <section className="block" aria-labelledby="points-title">
          <h4 id="points-title">Key points</h4>
          <ul className="points">
            {s.key_points.map((p, i) => (
              <li key={i}>
                <span lang={lang}>
                  <Highlighted text={p.text} terms={s.key_terms} from={after} />
                </span>
                {p.page ? <span className="pg">p. {p.page}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {s.key_terms.length > 0 && (
        <section className="block" aria-labelledby="terms-title">
          <h4 id="terms-title">Key terms</h4>
          <ul className="terms">
            {s.key_terms.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function SummaryPanel({ doc }) {
  const lastPage = doc.page_count;
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(Math.min(5, lastPage));
  const [language, setLanguage] = useState("en");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  async function onGenerate(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    setCopied(false);

    const start = Number(startPage);
    const end = Number(endPage);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > lastPage || start > end) {
      setError("Choose pages between 1 and " + lastPage + ". The first page must not be after the last page.");
      return;
    }

    setBusy(true);
    try {
      const data = await getSummary({ docId: doc.doc_id, startPage: start, endPage: end, language });
      setResult({ ...data, summary: normalize(data.summary) });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(toPlainText(result.summary));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy. Select the text and copy it with Ctrl + C.");
    }
  }

  return (
    <div className="summary-panel">
      <form className="controls" onSubmit={onGenerate} noValidate>
        <label className="field">
          From page
          <input
            type="number"
            min="1"
            max={lastPage}
            value={startPage}
            onChange={(e) => setStartPage(e.target.value)}
          />
        </label>
        <label className="field">
          To page
          <input
            type="number"
            min="1"
            max={lastPage}
            value={endPage}
            onChange={(e) => setEndPage(e.target.value)}
          />
        </label>
        <div className="field">
          <span id="lang-label">Language</span>
          <div className="seg" role="radiogroup" aria-labelledby="lang-label">
            <button type="button" role="radio" aria-checked={language === "en"} onClick={() => setLanguage("en")}>
              English
            </button>
            <button type="button" role="radio" aria-checked={language === "ta"} lang="ta" onClick={() => setLanguage("ta")}>
              தமிழ்
            </button>
          </div>
        </div>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Summarising…" : "Summarise pages"}
        </button>
      </form>
      <p className="hint">This PDF has {lastPage} pages. Summarising 5 to 15 pages at a time works best.</p>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {busy && <Skeleton label={"Reading pages " + startPage + "–" + endPage + "…"} />}
      {result && !busy && <Result data={result} copied={copied} onCopy={onCopy} />}
    </div>
  );
}