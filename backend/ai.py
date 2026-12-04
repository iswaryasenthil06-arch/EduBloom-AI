"""All talking to the Gemini AI lives in this file.

The API key is read from the GEMINI_API_KEY setting (in backend/.env),
so it never appears in the code or in the browser.
"""

import json
import os
import re
import time

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

load_dotenv()

# The first model is tried first. If Google says it is overloaded (503) or no longer
# available (404), the next one is tried. You can put your own first choice in .env:
# GEMINI_MODEL=...
_PREFERRED = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
_custom = os.getenv("GEMINI_MODEL")
MODELS = ([_custom] if _custom else []) + [m for m in _PREFERRED if m != _custom]

LANGUAGES = {
    "en": "English",
    "ta": "Tamil (தமிழ்)",
}

SYSTEM_PROMPT = (
    "You are EduBloom, a friendly study assistant for students. "
    "Use ONLY the study text you are given. Never add facts that are not in it. "
    "Write in simple, clear language. Use plain text only: no markdown symbols "
    "such as ** or #."
)


class AIError(Exception):
    """An error with a message that is safe to show to the student."""

    def __init__(self, message, status=500):
        super().__init__(message)
        self.message = message
        self.status = status


def _generate(prompt, json_mode=False):
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise AIError(
            "The AI key is not set up. Add GEMINI_API_KEY to backend/.env and restart Flask.",
            500,
        )

    # A model that takes longer than 45 seconds is skipped (the time is in milliseconds)
    client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=45000))
    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_PROMPT,
        temperature=0.3,
        response_mime_type="application/json" if json_mode else None,
    )
    busy = False

    # Two rounds: if every model is busy, wait a few seconds and try them all once more
    for attempt in range(2):
        if attempt:
            print("[Gemini] all models busy, trying again in 4 seconds")
            time.sleep(4)
        for model in MODELS:
            try:
                response = client.models.generate_content(model=model, contents=prompt, config=config)
                text = response.text
            except errors.APIError as e:
                code = getattr(e, "code", None)
                # The real reason is printed in the Flask window (never your key)
                print(f"[Gemini] model={model} error {code}: {getattr(e, 'message', e)}")
                if code in (503, 500, 502, 504, 408, 404):
                    busy = busy or code != 404
                    continue  # overloaded or retired: try the next model
                if code == 429:
                    raise AIError("The free limit was reached. Wait a minute and try again.", 429)
                if code in (400, 401, 403):
                    raise AIError(
                        "Google rejected the request. Check your GEMINI_API_KEY. "
                        "The exact reason is printed in the Flask window.",
                        502,
                    )
                raise AIError("The AI service had a problem. Please try again.", 502)
            except Exception as e:
                print(f"[Gemini] model={model} failed: {type(e).__name__}: {e}")
                if "timed out" in str(e).lower() or "timeout" in type(e).__name__.lower():
                    busy = True
                    continue  # too slow: try the next model
                raise AIError("Could not reach the AI service. Check your internet connection.", 502)

            if text and text.strip():
                return text.strip()
            print(f"[Gemini] model={model} returned an empty answer")
        if not busy:
            break  # nothing was busy (for example every model is retired), so waiting will not help

    if busy:
        raise AIError("The AI is very busy right now. Please try again in a minute.", 503)
    raise AIError("No AI model is available for your key. See the Flask window for details.", 502)


def _text(value):
    return value.strip() if isinstance(value, str) else ""


def _page(value):
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if number > 0 else None


def _items(value):
    return value if isinstance(value, list) else []


def parse_summary(raw):
    """Turn the AI's JSON answer into a clean, predictable dictionary."""
    text = raw.strip()
    if text.startswith("```"):  # the AI sometimes adds code fences
        text = text.strip("`").strip()
        if text.lower().startswith("json"):
            text = text[4:]
    try:
        data = json.loads(text)
    except ValueError:
        data = None
    if not isinstance(data, dict):
        raise AIError("The AI answer was not in the expected format. Please try again.", 502)

    points = []
    for item in _items(data.get("key_points")):
        if isinstance(item, str):
            item = {"text": item}
        if isinstance(item, dict) and _text(item.get("text")):
            points.append({"text": _text(item["text"]), "page": _page(item.get("page"))})

    dates = []
    for item in _items(data.get("important_dates")):
        if isinstance(item, dict) and _text(item.get("date")):
            dates.append({
                "date": _text(item["date"]),
                "event": _text(item.get("event")),
                "page": _page(item.get("page")),
            })

    terms = [_text(t) for t in _items(data.get("key_terms")) if _text(t)]
    overview = _text(data.get("overview"))

    if not overview and not points:
        raise AIError("The AI answer was not in the expected format. Please try again.", 502)

    return {
        "overview": overview,
        "key_points": points[:10],
        "important_dates": dates[:15],
        "key_terms": terms[:12],
    }


def summarize(text, language="en"):
    """Summarise study text (each page is labelled like [Page 3]).

    Returns a dictionary: overview, key_points, important_dates, key_terms.
    """
    language_name = LANGUAGES.get(language, LANGUAGES["en"])
    extra = ""
    if language == "ta":
        extra = (
            "Write the text fields in Tamil (தமிழ்). Keep technical terms "
            "(for example Python, API, database) in English letters, and explain them in Tamil. "
        )

    prompt = (
        f"Summarise the study text below for a student. {extra}"
        f"Language: {language_name}.\n\n"
        "Return ONLY a JSON object (no markdown, no code fences) with exactly this shape:\n"
        "{\n"
        '  "overview": "1 or 2 sentences about what this section is about",\n'
        '  "key_points": [ {"text": "one key point", "page": 3} ],\n'
        '  "important_dates": [ {"date": "05.11.2026", "event": "Online registration starts", "page": 1} ],\n'
        '  "key_terms": ["term one", "term two"]\n'
        "}\n\n"
        "Rules:\n"
        '- "key_points": 5 to 8 items.\n'
        '- "important_dates": EVERY date or deadline in the text: start dates, last dates, '
        "exam dates, result dates and age cut-off dates. Copy each date exactly as it is "
        "written in the text. If the text has no dates, use an empty list.\n"
        '- "page" is the number from the [Page N] label where the information appears, or null if unsure.\n'
        f'- Write "overview", "key_points" and "event" in {language_name}. '
        'Keep "date" and "key_terms" as they appear in the text.\n\n'
        "STUDY TEXT:\n"
        f"{text}"
    )
    return parse_summary(_generate(prompt, json_mode=True))


def answer(question, pages, language="en"):
    """Answer a question using only the given pages.

    Returns a dictionary: answer, pages (page numbers used), found (True/False).
    """
    language_name = LANGUAGES.get(language, LANGUAGES["en"])
    extra = ""
    if language == "ta":
        extra = "Keep technical terms and dates in English letters and numbers. "

    text = "\n\n".join(f"[Page {p['page']}]\n{p['text']}" for p in pages)
    prompt = (
        f"Answer the student's question using ONLY the study text below. {extra}"
        f"Write the answer in {language_name}, in 1 to 4 short sentences, or a short list if the "
        "question asks for several items. Copy dates and numbers exactly as written in the text.\n\n"
        "Return ONLY a JSON object (no markdown, no code fences) with exactly this shape:\n"
        '{"found": true, "answer": "the answer", "pages": [3]}\n\n'
        "Rules:\n"
        '- "pages" lists the page numbers (from the [Page N] labels) that the answer comes from.\n'
        '- If the text does not contain the answer, use {"found": false, "answer": "", "pages": []}. '
        "Never guess.\n\n"
        f"QUESTION: {question}\n\n"
        "STUDY TEXT:\n"
        f"{text}"
    )
    raw = _generate(prompt, json_mode=True).strip()
    if raw.startswith("```"):
        raw = raw.strip("`").strip()
        if raw.lower().startswith("json"):
            raw = raw[4:]
    try:
        data = json.loads(raw)
    except ValueError:
        data = None
    if not isinstance(data, dict):
        raise AIError("The AI answer was not in the expected format. Please try again.", 502)

    allowed = {p["page"] for p in pages}
    used = sorted({n for n in (_page(x) for x in _items(data.get("pages"))) if n in allowed})
    reply = _text(data.get("answer"))
    found = bool(data.get("found")) and bool(reply)
    return {"found": found, "answer": reply if found else "", "pages": used if found else []}


def make_quiz(text, count=5, language="en"):
    """Make multiple-choice questions from study text (pages are labelled [Page N]).

    Returns a list of dictionaries: question, options (4), answer (0-3), explanation, page.
    """
    language_name = LANGUAGES.get(language, LANGUAGES["en"])
    extra = ""
    if language == "ta":
        extra = "Keep technical terms, names, dates and numbers in English letters and numbers. "

    prompt = (
        f"Make exactly {count} multiple-choice questions to test a student on the study text below. "
        f"{extra}Write everything in {language_name}.\n\n"
        "Return ONLY a JSON object (no markdown, no code fences) with exactly this shape:\n"
        '{"questions": [ {"question": "...", "options": ["A", "B", "C", "D"], '
        '"answer": 0, "explanation": "one short sentence", "page": 3} ]}\n\n'
        "Rules:\n"
        "- Each question has exactly 4 options and only ONE correct option.\n"
        '- "answer" is the position (0, 1, 2 or 3) of the correct option. Spread the correct '
        "answers across all four positions.\n"
        "- Ask only about facts that are written in the text. Make the wrong options believable.\n"
        '- "page" is the number from the [Page N] label where the fact appears, or null if unsure.\n\n'
        "STUDY TEXT:\n"
        f"{text}"
    )
    raw = _generate(prompt, json_mode=True).strip()
    if raw.startswith("```"):
        raw = raw.strip("`").strip()
        if raw.lower().startswith("json"):
            raw = raw[4:]
    try:
        data = json.loads(raw)
    except ValueError:
        data = None
    items = data.get("questions") if isinstance(data, dict) else data

    questions = []
    for item in _items(items):
        if not isinstance(item, dict):
            continue
        options = [_text(o) for o in _items(item.get("options"))]
        correct = item.get("answer")
        if (
            _text(item.get("question"))
            and len(options) == 4
            and all(options)
            and isinstance(correct, int)
            and not isinstance(correct, bool)
            and 0 <= correct <= 3
        ):
            questions.append({
                "question": _text(item["question"]),
                "options": options,
                "answer": correct,
                "explanation": _text(item.get("explanation")),
                "page": _page(item.get("page")),
            })
    if not questions:
        raise AIError("The AI could not make a quiz this time. Please try again.", 502)
    return questions[:count]


def make_flashcards(text, count=10, language="en"):
    """Make study flashcards from study text (pages are labelled [Page N]).

    Returns a list of dictionaries: front (a question), back (the answer), page.
    """
    language_name = LANGUAGES.get(language, LANGUAGES["en"])
    extra = ""
    if language == "ta":
        extra = "Keep technical terms, names, dates and numbers in English letters and numbers. "

    prompt = (
        f"Make exactly {count} high-quality flashcards from the study text below. "
        f"{extra}Write everything in {language_name}.\n\n"
        "Return ONLY a JSON object (no markdown, no code fences) with exactly this shape:\n"
        '{"cards": [ {"front": "a clear question", "back": "the direct answer", "page": 3} ]}\n\n'
        "Rules for the FRONT (the question):\n"
        "- Each card tests exactly ONE fact.\n"
        "- The question must make sense on its own, without seeing the text. Include the "
        'context. Bad: "Last date?". Good: "What is the last date to apply for the post?".\n'
        "- Keep it under 15 words.\n\n"
        "Rules for the BACK (the answer):\n"
        "- Start with the direct answer. Add at most one short sentence of explanation.\n"
        "- Under 30 words. Copy dates, numbers, names and amounts exactly as written in the text.\n\n"
        "Rules for choosing cards:\n"
        "- Pick the facts a student is most likely to be tested on: definitions, key terms, "
        "dates and deadlines, eligibility rules, numbers, steps and processes.\n"
        "- Mix different kinds of facts. Skip trivial details. Never repeat the same fact.\n"
        "- Use ONLY the text. Never add outside facts.\n"
        '- "page" is the number from the [Page N] label where the fact appears. '
        "Give a page for every card whenever you can.\n\n"
        "STUDY TEXT:\n"
        f"{text}"
    )
    raw = _generate(prompt, json_mode=True).strip()
    if raw.startswith("```"):
        raw = raw.strip("`").strip()
        if raw.lower().startswith("json"):
            raw = raw[4:]
    try:
        data = json.loads(raw)
    except ValueError:
        data = None
    items = data.get("cards") if isinstance(data, dict) else data

    # Only accept page numbers that really exist in the text we sent
    allowed = {int(n) for n in re.findall(r"\[Page (\d+)\]", text)}

    cards = []
    seen = set()
    for item in _items(items):
        if not isinstance(item, dict):
            continue
        front = _text(item.get("front"))
        back = _text(item.get("back"))
        if not front or not back:
            continue
        key = front.lower()
        if key in seen:  # skip repeated questions
            continue
        seen.add(key)
        page = _page(item.get("page"))
        cards.append({
            "front": front,
            "back": back,
            "page": page if page in allowed else None,
        })
    if not cards:
        raise AIError("The AI could not make flashcards this time. Please try again.", 502)

    # Put the cards in page order, so studying follows the document
    cards.sort(key=lambda c: (c["page"] is None, c["page"] or 0))
    return cards[:count]
