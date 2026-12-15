"""Localiza em que página do PDF de conteúdo cada título de seção aparece.
Uso: python3 find_pages.py arquivo.pdf '["TITULO 1","TITULO 2"]'  -> imprime JSON com números de página (1-based)."""
import sys, json, re, unicodedata
from pypdf import PdfReader

def norm(s):
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^A-Z0-9]", "", s.upper())

pdf, heads = sys.argv[1], json.loads(sys.argv[2])
first = int(sys.argv[3]) if len(sys.argv) > 3 else 0
raw = [p.extract_text() or "" for p in PdfReader(pdf).pages]
pages = [norm(t) for t in raw]
lines = [set(norm(l) for l in t.splitlines()) for t in raw]
out, start = [], first
for h in heads:
    key = norm(h)[:40]
    found = None
    full = norm(h)
    for i in range(start, len(pages)):
        if full in lines[i]:
            found = i
            break
    if found is None:
        for i in range(start, len(pages)):
            if key and key in pages[i]:
                found = i
                break
    if found is None:
        out.append(None)
    else:
        out.append(found + 1)
        start = found
print(json.dumps({"pages": out, "total": len(pages)}))
