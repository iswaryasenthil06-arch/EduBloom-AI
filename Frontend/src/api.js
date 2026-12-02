// All calls to the Flask backend live here.

export async function checkHealth() {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("Backend returned " + res.status);
  return res.json();
}

export async function uploadPdf(file) {
  const form = new FormData();
  form.append("pdf", file);

  let res;
  try {
    res = await fetch("/api/upload", { method: "POST", body: form });
  } catch {
    throw new Error("Could not reach the backend. Is Flask running?");
  }

  let data = {};
  try {
    data = await res.json();
  } catch {
    /* response was not JSON */
  }
  if (!res.ok) throw new Error(data.error || "Upload failed (" + res.status + ")");
  return data;
}

export async function getSummary({ docId, startPage, endPage, language }) {
  let res;
  try {
    res = await fetch("/api/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doc_id: docId,
        start_page: startPage,
        end_page: endPage,
        language,
      }),
    });
  } catch {
    throw new Error("Could not reach the backend. Is Flask running?");
  }

  let data = {};
  try {
    data = await res.json();
  } catch {
    /* response was not JSON */
  }
  if (!res.ok) throw new Error(data.error || "Summary failed (" + res.status + ")");
  return data;
}
export async function makeFlashcards({ docId, startPage, endPage, count, language }) {
  let res;
  try {
    res = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doc_id: docId,
        start_page: startPage,
        end_page: endPage,
        count,
        language,
      }),
    });
  } catch {
    throw new Error("Could not reach the backend. Is Flask running?");
  }

  let data = {};
  try {
    data = await res.json();
  } catch {
    /* response was not JSON */
  }
  if (!res.ok) throw new Error(data.error || "Flashcards failed (" + res.status + ")");
  return data;
}