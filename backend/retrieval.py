"""Finds the pages of a PDF that are most likely to answer a question.

No AI is used here: pages are scored by how many of the question's words they contain.
"""

import math
import re

STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "am", "of", "in", "on", "at",
    "to", "for", "from", "by", "with", "and", "or", "not", "what", "which", "who", "whom",
    "when", "where", "why", "how", "does", "do", "did", "can", "could", "should", "would",
    "will", "shall", "this", "that", "these", "those", "it", "its", "as", "about", "me",
    "tell", "give", "please", "any", "there", "their", "they", "i", "you", "my", "your",
}


def _words(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOPWORDS and len(w) > 1]


def _stem(word):
    for ending in ("ing", "es", "s", "ed"):
        if word.endswith(ending) and len(word) - len(ending) >= 3:
            return word[: -len(ending)]
    return word


def best_pages(question, pages, limit=4, max_chars=24000):
    """Return up to `limit` pages (in page order) that best match the question.

    Falls back to the first pages when nothing matches (for example a Tamil question
    about an English PDF), so the AI still has something to read.
    """
    pages = [p for p in pages if p["text"]]
    if not pages:
        return []

    query = {_stem(w) for w in _words(question)}
    tokenised = [[_stem(w) for w in _words(p["text"])] for p in pages]

    # How rare each word is across the pages: rare words count for more
    doc_freq = {}
    for tokens in tokenised:
        for w in set(tokens):
            doc_freq[w] = doc_freq.get(w, 0) + 1

    scored = []
    for page, tokens in zip(pages, tokenised):
        score = 0.0
        for w in query:
            count = tokens.count(w)
            if count:
                idf = math.log(1 + len(pages) / doc_freq[w])
                score += idf * (1 + math.log(count))
        scored.append((score, page))

    if not any(s > 0 for s, _ in scored):
        chosen = pages[:limit]
    else:
        top = sorted(scored, key=lambda item: item[0], reverse=True)[:limit]
        chosen = [p for s, p in top if s > 0]

    chosen.sort(key=lambda p: p["page"])

    result, used = [], 0
    for page in chosen:
        if used + len(page["text"]) > max_chars and result:
            break
        result.append(page)
        used += len(page["text"])
    return result