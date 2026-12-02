import { useEffect, useRef, useState } from "react";
import { checkHealth, uploadPdf } from "./api.js";
import AskPanel from "./AskPanel.jsx";
import FlashcardsPanel from "./FlashcardsPanel.jsx";
import QuizPanel from "./QuizPanel.jsx";
import SummaryPanel from "./SummaryPanel.jsx";

const TOOLS = [
  { id: "summary", title: "Summary", text: "Key points and important dates, in English or Tamil.", ready: true },
  { id: "ask", title: "Ask your PDF", text: "Ask a question and get an answer with page numbers.", ready: true },
  { id: "quiz", title: "Quiz", text: "Test yourself on what you just read.", ready: true },
  { id: "cards", title: "Flashcards", text: "Remember the important concepts.", ready: true },
];

const FEATURES = [
  { id: "summary", title: "Summary", text: "Key points, key terms and every important date, with page numbers." },
  { id: "ask", title: "Ask your PDF", text: "Ask a question and get the answer from your own pages." },
  { id: "quiz", title: "Quiz", text: "Multiple-choice questions with the reason for each answer." },
  { id: "cards", title: "Flashcards", text: "Flip cards to remember terms, rules and numbers." },
];

const ICONS = {
  summary: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 9h3M9 13h7M9 17h7" />
    </>
  ),
  ask: <path d="M4 5h16v11H10l-4 4v-4H4z" />,
  quiz: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7" />
      <path d="M12 17h.01" />
    </>
  ),
  cards: (
    <>
      <rect x="3" y="8" width="14" height="11" rx="2" />
      <path d="M7 5h12a2 2 0 0 1 2 2v9" />
    </>
  ),
};

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export default function App() {
  const [backend, setBackend] = useState("checking"); // checking | online | offline
  const [file, setFile] = useState(null);
  const [doc, setDoc] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(null);
  const [over, setOver] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    checkHealth()
      .then(() => setBackend("online"))
      .catch(() => setBackend("offline"));
  }, []);

  async function processFile(picked) {
    setActive(null);
    setDoc(null);
    setError("");
    if (picked.type !== "application/pdf" && !picked.name.toLowerCase().endsWith(".pdf")) {
      setFile(null);
      setError("This is not a PDF. Choose a file that ends with .pdf.");
      return;
    }

    setFile({ name: picked.name, size: picked.size });
    setBusy(true);
    try {
      const result = await uploadPdf(picked);
      setDoc(result);
      setBackend("online");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function onPick(e) {
    const picked = e.target.files[0];
    e.target.value = ""; // lets the student choose the same file again
    if (picked) processFile(picked);
  }

  function onDrop(e) {
    e.preventDefault();
    setOver(false);
    const dropped = e.dataTransfer.files && e.dataTransfer.files[0];
    if (dropped && !busy) processFile(dropped);
  }

  function openPicker() {
    if (!busy) fileInput.current.click();
  }

  const ready = Boolean(doc) && !busy;
  const canStudy = ready && doc.has_text;

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#top">
          <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21v-8" />
            <path d="M12 13c0-4 2.5-6 6-6 0 4-2.5 6-6 6z" />
            <path d="M12 15c0-3-2-5-5-5 0 3 2 5 5 5z" />
          </svg>
          EduBloom
        </a>
        <nav className="nav" aria-label="Main">
          <a href="#features">Features</a>
          <a href="#upload">Start</a>
        </nav>
        <span className={"status " + backend} role="status">
          {backend === "checking" && "Connecting…"}
          {backend === "online" && "Backend connected"}
          {backend === "offline" && "Backend offline"}
        </span>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <h1>Study any PDF in English or Tamil.</h1>
            <p className="lead">
              Upload a textbook or a job notification. EduBloom writes the summary, marks every
              important date, answers your questions, and makes quizzes and flashcards.
            </p>
            <div className="cta-row">
              <a className="btn" href="#upload">
                Upload a PDF
              </a>
              <a className="btn-line" href="#features">
                See what it does
              </a>
            </div>
            <ul className="facts-row">
              <li>English and தமிழ்</li>
              <li>Page numbers on every answer</li>
              <li>PDFs up to 20 MB</li>
            </ul>
          </div>

          <figure className="preview" aria-label="Example of a summary">
            <div className="preview-bar" aria-hidden="true">
              <i /><i /><i />
              <span>Sample notes.pdf</span>
            </div>
            <div className="preview-body">
              <h3>Dates to remember</h3>
              <ul>
                <li>
                  <mark className="hl sweep" style={{ "--i": 0 }}>05.01.2027</mark>
                  <span>Registration starts</span>
                  <em>p. 1</em>
                </li>
                <li>
                  <mark className="hl sweep" style={{ "--i": 1 }}>25.01.2027</mark>
                  <span>Last date to apply</span>
                  <em>p. 1</em>
                </li>
                <li>
                  <mark className="hl sweep" style={{ "--i": 2 }}>10.02.2027</mark>
                  <span>Exam date</span>
                  <em>p. 2</em>
                </li>
              </ul>
              <p lang="ta" className="preview-ta">
                <mark className="hl term sweep" style={{ "--i": 3 }}>கடைசி நாள்</mark>{" "}
                <mark className="hl sweep" style={{ "--i": 4 }}>25.01.2027</mark>
              </p>
            </div>
            <figcaption>An example of what you get</figcaption>
          </figure>
        </section>

        <section className="features" id="features" aria-labelledby="features-title">
          <h2 id="features-title">Four ways to learn from one PDF</h2>
          <ul>
            {FEATURES.map((f) => (
              <li key={f.id}>
                <Icon name={f.id} />
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <h2 className="start-title">Start here</h2>

        <ol className="steps">
          <li className="step" id="upload">
            <span className={"step-num" + (doc ? " done" : "")}>1</span>
            <h2>Upload your PDF</h2>

            <input ref={fileInput} type="file" accept="application/pdf,.pdf" onChange={onPick} hidden />

            {!file && (
              <div
                className={"drop" + (over ? " over" : "")}
                role="button"
                tabIndex={0}
                onClick={openPicker}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openPicker();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={onDrop}
              >
                <strong>Drop a PDF here, or click to choose one</strong>
                <small>Up to 20 MB. The PDF needs text you can select, not a photo or scan.</small>
              </div>
            )}

            {file && (
              <div className="panel filebar">
                <div className="filemeta">
                  <strong>{file.name}</strong>
                  <div className="facts">
                    <span>{formatSize(file.size)}</span>
                    {doc && (
                      <>
                        <span>{doc.page_count} {doc.page_count === 1 ? "page" : "pages"}</span>
                        <span>{doc.total_chars.toLocaleString()} characters</span>
                      </>
                    )}
                  </div>
                </div>
                <button className="ghost" type="button" disabled={busy} onClick={openPicker}>
                  Change PDF
                </button>
              </div>
            )}

            {busy && (
              <p className="muted" role="status">
                Reading your PDF…
              </p>
            )}
            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            {ready && !doc.has_text && (
              <p className="alert warn" role="alert">
                No selectable text was found. This looks like a scanned or photographed PDF, which
                EduBloom cannot read yet. Try a PDF where you can select the text with your mouse.
              </p>
            )}
            {ready && doc.has_text && (
              <details className="preview-box">
                <summary>Show a text preview</summary>
                <pre>
                  {doc.preview}
                  {doc.total_chars > doc.preview.length ? " …" : ""}
                </pre>
              </details>
            )}
          </li>

          <li className="step">
            <span className={"step-num" + (active ? " done" : "")}>2</span>
            <h2>Choose what to do</h2>
            <div className="tools">
              {TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={"tool" + (active === t.id ? " on" : "")}
                  disabled={!t.ready || !canStudy}
                  aria-pressed={active === t.id}
                  onClick={() => setActive(active === t.id ? null : t.id)}
                >
                  <Icon name={t.id} />
                  <strong>{t.title}</strong>
                  <span>{t.text}</span>
                  {!t.ready && <em className="soon">Coming soon</em>}
                </button>
              ))}
            </div>
            {!canStudy && !busy && <p className="hint">Upload a PDF with readable text to start.</p>}
          </li>

          {canStudy && active === "summary" && (
            <li className="step">
              <span className="step-num">3</span>
              <h2>Summarise</h2>
              <div className="panel">
                <SummaryPanel key={doc.doc_id} doc={doc} />
              </div>
            </li>
          )}

          {canStudy && active === "ask" && (
            <li className="step">
              <span className="step-num">3</span>
              <h2>Ask your PDF</h2>
              <div className="panel">
                <AskPanel key={doc.doc_id} doc={doc} />
              </div>
            </li>
          )}

          {canStudy && active === "quiz" && (
            <li className="step">
              <span className="step-num">3</span>
              <h2>Take a quiz</h2>
              <div className="panel">
                <QuizPanel key={doc.doc_id} doc={doc} />
              </div>
            </li>
          )}

          {canStudy && active === "cards" && (
            <li className="step">
              <span className="step-num">3</span>
              <h2>Study flashcards</h2>
              <div className="panel">
                <FlashcardsPanel key={doc.doc_id} doc={doc} />
              </div>
            </li>
          )}
        </ol>
      </main>

      <footer className="footer">
        <strong>EduBloom</strong>
        <span>An AI study assistant for students. Text from your PDF is sent to Google Gemini to make the answers.</span>
      </footer>
    </div>
  );
}