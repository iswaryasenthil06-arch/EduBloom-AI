import os
import time

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"), http_options=types.HttpOptions(timeout=30000))

names = []
for m in client.models.list():
    n = m.name.replace("models/", "")
    if "flash" in n and "image" not in n and "tts" not in n and "live" not in n:
        names.append(n)

print("Testing", len(names), "models...\n")
for n in names:
    start = time.time()
    try:
        r = client.models.generate_content(model=n, contents="Say hi in 3 words.")
        print("OK     ", n, round(time.time() - start, 1), "s")
    except Exception as e:
        print("FAILED ", n, str(e)[:70].replace("\n", " "))