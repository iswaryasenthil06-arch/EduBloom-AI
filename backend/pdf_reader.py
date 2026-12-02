
import fitz


def extract_pdf_pages(file_path):
    """
    Extract text from a PDF page by page.
    """

    pages = []

    with fitz.open(file_path) as pdf:

        for page_number, page in enumerate(pdf, start=1):

            text = page.get_text("text").strip()

            pages.append({
                "page": page_number,
                "text": text
            })

    return pages
