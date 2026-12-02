import uuid

import pymupdf  # PyMuPDF
from flask import Flask, jsonify, request

from ai import AIError, LANGUAGES, answer, make_flashcards, make_quiz, summarize
from retrieval import best_pages

app = Flask(__name__)

# Limit uploads to 20 MB
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

# Extracted PDFs are kept in memory for now: doc_id -> {filename, pages}
# (Phase 8 replaces this with MySQL)
DOCUMENTS = {}

# Answers already made, so the same request is instant and uses no AI quota
CACHE = {}

PREVIEW_CHARS = 800
MAX_SUMMARY_CHARS = 40000  # about 15 pages of normal text
MAX_QUESTION_CHARS = 500


@app.get("/api/health")
def health():
    return jsonify(status="ok", app="EduBloom", phase=7)


@app.post("/api/upload")
def upload():
    file = request.files.get("pdf")
    if file is None or file.filename == "":
        return jsonify(error="No file was uploaded."), 400

    data = file.read()
    if not data.startswith(b"%PDF"):
        return jsonify(error="That file is not a valid PDF."), 400

    try:
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if doc.needs_pass:
                return jsonify(error="This PDF is password protected."), 400
            # Keep the page number with every page's text
            pages = [
                {"page": number, "text": page.get_text().strip()}
                for number, page in enumerate(doc, start=1)
            ]
    except Exception:
        return jsonify(error="Could not read this PDF. It may be damaged."), 400

    all_text = "\n\n".join(p["text"] for p in pages if p["text"])
    doc_id = uuid.uuid4().hex
    DOCUMENTS[doc_id] = {"filename": file.filename, "pages": pages}

    return jsonify(
        doc_id=doc_id,
        filename=file.filename,
        page_count=len(pages),
        total_chars=len(all_text),
        has_text=bool(all_text),
        preview=all_text[:PREVIEW_CHARS],
        pages=[{"page": p["page"], "chars": len(p["text"])} for p in pages],
    )


@app.post("/api/summary")
def summary():
    body = request.get_json(silent=True) or {}
    doc = DOCUMENTS.get(body.get("doc_id"))
    if doc is None:
        return jsonify(error="This PDF is no longer loaded. Please upload it again."), 404

    page_count = len(doc["pages"])
    try:
        start = int(body.get("start_page", 1))
        end = int(body.get("end_page", page_count))
    except (TypeError, ValueError):
        return jsonify(error="Page numbers must be numbers."), 400
    if not (1 <= start <= end <= page_count):
        return jsonify(error=f"Choose pages between 1 and {page_count} (From must not be bigger than To)."), 400

    language = body.get("language", "en")
    if language not in LANGUAGES:
        return jsonify(error="Language must be English or Tamil."), 400

    # Label every page so the AI (and the student) can see page numbers
    chosen = [p for p in doc["pages"] if start <= p["page"] <= end and p["text"]]
    text = "\n\n".join(f"[Page {p['page']}]\n{p['text']}" for p in chosen)
    if not text:
        return jsonify(error="These pages have no readable text."), 400
    if len(text) > MAX_SUMMARY_CHARS:
        return jsonify(
            error=f"Those pages have {len(text):,} characters. Please choose fewer pages "
            f"(the limit is {MAX_SUMMARY_CHARS:,} characters at a time)."
        ), 400

    key = ("summary", body.get("doc_id"), start, end, language)
    result = CACHE.get(key)
    if result is None:
        try:
            result = summarize(text, language)
        except AIError as e:
            return jsonify(error=e.message), e.status
        CACHE[key] = result

    return jsonify(summary=result, language=language, start_page=start, end_page=end)


@app.post("/api/ask")
def ask():
    body = request.get_json(silent=True) or {}
    doc = DOCUMENTS.get(body.get("doc_id"))
    if doc is None:
        return jsonify(error="This PDF is no longer loaded. Please upload it again."), 404

    question = body.get("question")
    question = question.strip() if isinstance(question, str) else ""
    if not question:
        return jsonify(error="Type a question first."), 400
    if len(question) > MAX_QUESTION_CHARS:
        return jsonify(error=f"Please keep the question under {MAX_QUESTION_CHARS} characters."), 400

    language = body.get("language", "en")
    if language not in LANGUAGES:
        return jsonify(error="Language must be English or Tamil."), 400

    pages = best_pages(question, doc["pages"])
    if not pages:
        return jsonify(error="This PDF has no readable text."), 400

    key = ("ask", body.get("doc_id"), question.lower(), language)
    result = CACHE.get(key)
    if result is None:
        try:
            result = answer(question, pages, language)
        except AIError as e:
            return jsonify(error=e.message), e.status
        CACHE[key] = result

    return jsonify(question=question, language=language, **result)


@app.post("/api/quiz")
def quiz():
    body = request.get_json(silent=True) or {}
    doc = DOCUMENTS.get(body.get("doc_id"))
    if doc is None:
        return jsonify(error="This PDF is no longer loaded. Please upload it again."), 404

    page_count = len(doc["pages"])
    try:
        start = int(body.get("start_page", 1))
        end = int(body.get("end_page", page_count))
        count = int(body.get("count", 5))
    except (TypeError, ValueError):
        return jsonify(error="Page numbers and question count must be numbers."), 400
    if not (1 <= start <= end <= page_count):
        return jsonify(error=f"Choose pages between 1 and {page_count} (From must not be bigger than To)."), 400
    if not (3 <= count <= 10):
        return jsonify(error="Choose between 3 and 10 questions."), 400

    language = body.get("language", "en")
    if language not in LANGUAGES:
        return jsonify(error="Language must be English or Tamil."), 400

    chosen = [p for p in doc["pages"] if start <= p["page"] <= end and p["text"]]
    text = "\n\n".join(f"[Page {p['page']}]\n{p['text']}" for p in chosen)
    if not text:
        return jsonify(error="These pages have no readable text."), 400
    if len(text) > MAX_SUMMARY_CHARS:
        return jsonify(
            error=f"Those pages have {len(text):,} characters. Please choose fewer pages "
            f"(the limit is {MAX_SUMMARY_CHARS:,} characters at a time)."
        ), 400

    try:
        questions = make_quiz(text, count, language)
    except AIError as e:
        return jsonify(error=e.message), e.status

    return jsonify(questions=questions, language=language, start_page=start, end_page=end)


@app.post("/api/flashcards")
def flashcards():
    body = request.get_json(silent=True) or {}
    doc = DOCUMENTS.get(body.get("doc_id"))
    if doc is None:
        return jsonify(error="This PDF is no longer loaded. Please upload it again."), 404

    page_count = len(doc["pages"])
    try:
        start = int(body.get("start_page", 1))
        end = int(body.get("end_page", page_count))
        count = int(body.get("count", 10))
    except (TypeError, ValueError):
        return jsonify(error="Page numbers and card count must be numbers."), 400
    if not (1 <= start <= end <= page_count):
        return jsonify(error=f"Choose pages between 1 and {page_count} (From must not be bigger than To)."), 400
    if not (5 <= count <= 15):
        return jsonify(error="Choose between 5 and 15 flashcards."), 400

    language = body.get("language", "en")
    if language not in LANGUAGES:
        return jsonify(error="Language must be English or Tamil."), 400

    chosen = [p for p in doc["pages"] if start <= p["page"] <= end and p["text"]]
    text = "\n\n".join(f"[Page {p['page']}]\n{p['text']}" for p in chosen)
    if not text:
        return jsonify(error="These pages have no readable text."), 400
    if len(text) > MAX_SUMMARY_CHARS:
        return jsonify(
            error=f"Those pages have {len(text):,} characters. Please choose fewer pages "
            f"(the limit is {MAX_SUMMARY_CHARS:,} characters at a time)."
        ), 400

    try:
        cards = make_flashcards(text, count, language)
    except AIError as e:
        return jsonify(error=e.message), e.status

    return jsonify(cards=cards, language=language, start_page=start, end_page=end)


@app.errorhandler(404)
def not_found(_e):
    return jsonify(error="Not found"), 404


@app.errorhandler(413)
def too_large(_e):
    return jsonify(error="File is too large (max 20 MB)."), 413


if __name__ == "__main__":
    app.run(debug=True, port=5000)