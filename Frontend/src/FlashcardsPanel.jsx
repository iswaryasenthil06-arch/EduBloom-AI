import { useState } from "react";
import { makeFlashcards } from "./api.js";
import "./flashcards.css";

export default function FlashcardsPanel({ doc }) {
  const lastPage = doc.page_count;
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(Math.min(lastPage, 5));
  const [count, setCount] = useState(10);
  const [language, setLanguage] = useState("en");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deck, setDeck] = useState(null); // { cards, language }
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState([]); // card numbers marked "I know this"

  async function onMake(e) {
    e.preventDefault();
    setError("");
    setDeck(null);

    const s = Number(start);
    const t = Number(end);
    if (!Number.isInteger(s) || !Number.isInteger(t) || s < 1 || t > lastPage || s > t) {
      setError("Choose pages between 1 and " + lastPage + ". The first page must not be after the last page.");
      return;
    }

    setBusy(true);
    try {
      const data = await makeFlashcards({
        docId: doc.doc_id,
        startPage: s,
        endPage: t,
        count: Number(count),
        language,
      });
      setDeck({ cards: data.cards, language: data.language });
      setIndex(0);
      setFlipped(false);
      setKnown([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const cards = deck ? deck.cards : [];
  const card = cards[index];
  const finished = deck && known.length === cards.length;

  function go(step) {
    setFlipped(false);
    setIndex((index + step + cards.length) % cards.length);
  }

  function mark(isKnown) {
    const next = isKnown ? [...new Set([...known, index])] : known.filter((n) => n !== index);
    setKnown(next);
    if (next.length < cards.length) {
      // jump to the next card that is not known yet
      for (let step = 1; step <= cards.length; step++) {
        const n = (index + step) % cards.length;
        if (!next.includes(n)) {
          setFlipped(false);
          setIndex(n);
          break;
        }
      }
    }
  }

  function restart() {
    setKnown([]);
    setIndex(0);
    setFlipped(false);
  }

  return (
    <div className="cards-panel">
      <form className="controls" onSubmit={onMake} noValidate>
        <label className="field">
          From page
          <input type="number" min="1" max={lastPage} value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          To page
          <input type="number" min="1" max={lastPage} value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="field">
          Cards
          <select value={count} onChange={(e) => setCount(e.target.value)}>
            <option value="8">8</option>
            <option value="10">10</option>
            <option value="15">15</option>
          </select>
        </label>
        <div className="field">
          <span id="cards-lang">Language</span>
          <div className="seg" role="radiogroup" aria-labelledby="cards-lang">
            <button type="button" role="radio" aria-checked={language === "en"} onClick={() => setLanguage("en")}>
              English
            </button>
            <button type="button" role="radio" aria-checked={language === "ta"} lang="ta" onClick={() => setLanguage("ta")}>
              தமிழ்
            </button>
          </div>
        </div>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Making cards…" : deck ? "New cards" : "Make flashcards"}
        </button>
      </form>
      <p className="hint">Pick 3 to 10 pages for the best cards.</p>

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <div className="skel" role="status" aria-live="polite">
          <p className="muted">Writing your flashcards…</p>
          <i style={{ width: "70%" }} />
          <i style={{ width: "50%" }} />
        </div>
      )}

      {deck && !busy && (
        <div className="fc-deck" lang={deck.language}>
          <div className="fc-top">
            <span className="fc-chip">
              Card {index + 1} of {cards.length}
            </span>
            <span className="fc-chip fc-chip-green">✓ {known.length} known</span>
          </div>
          <div className="fc-meter" aria-hidden="true">
            <i style={{ width: (known.length / cards.length) * 100 + "%" }} />
          </div>

          {finished ? (
            <div className="fc-done" role="status">
              <div className="fc-done-emoji" aria-hidden="true">
                🎉
              </div>
              <strong>You know all {cards.length} cards. Well done!</strong>
              <button type="button" className="fc-btn fc-btn-main" onClick={restart}>
                Study again
              </button>
            </div>
          ) : (
            <>
              <div className="fc-stage">
                <button
                  type="button"
                  className={"fc-card" + (flipped ? " is-flipped" : "") + (known.includes(index) ? " is-known" : "")}
                  onClick={() => setFlipped(!flipped)}
                  aria-label={flipped ? "Answer shown. Click to show the question" : "Question shown. Click to show the answer"}
                >
                  {known.includes(index) && <span className="fc-known">✓ Known</span>}
                  <span className="fc-inner">
                    <span className="fc-face fc-front">
                      <span className="fc-tag">Question</span>
                      <span className="fc-text">{card.front}</span>
                      <span className="fc-flip">Tap to flip ↻</span>
                    </span>
                    <span className="fc-face fc-back">
                      <span className="fc-tag">Answer</span>
                      <span className="fc-text">{card.back}</span>
                      {card.page ? <span className="fc-page">Page {card.page}</span> : null}
                    </span>
                  </span>
                </button>
              </div>

              <div className="fc-actions">
                <button type="button" className="fc-btn" onClick={() => go(-1)}>
                  ← Previous
                </button>
                <button type="button" className="fc-btn fc-btn-warn" onClick={() => mark(false)}>
                  ↺ Review again
                </button>
                <button type="button" className="fc-btn fc-btn-main" onClick={() => mark(true)}>
                  ✓ I know this
                </button>
                <button type="button" className="fc-btn" onClick={() => go(1)}>
                  Next →
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}