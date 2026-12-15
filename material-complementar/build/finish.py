"""Aplica o papel timbrado sob cada página de conteúdo e junta a capa.
Uso: python3 finish.py conteudo.pdf capa.pdf saida.pdf "Título do documento" "Assunto" """
import sys, os
from pypdf import PdfReader, PdfWriter, Transformation
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LH_PDF = os.path.join(HERE, ".cache", "timbrado.pdf")

def letterhead():
    if not os.path.exists(LH_PDF):
        os.makedirs(os.path.dirname(LH_PDF), exist_ok=True)
        c = canvas.Canvas(LH_PDF, pagesize=A4)
        c.drawImage(os.path.join(ROOT, "assets", "timbrado.jpg"), 0, 0, width=A4[0], height=A4[1])
        c.showPage(); c.save()
    return PdfReader(LH_PDF).pages[0]

content, cover, out, title, subject = sys.argv[1:6]
label = sys.argv[6] if len(sys.argv) > 6 else ""
lh = letterhead()
w = PdfWriter(clone_from=content)
n = len(w.pages)

def stamp(i):
    import io
    from reportlab.lib.units import mm
    from reportlab.lib.colors import HexColor
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    y = A4[1] - 259.5 * mm
    c.setStrokeColor(HexColor("#cfd8e3")); c.setLineWidth(0.4)
    c.line(25 * mm, y + 3.6 * mm, A4[0] - 22 * mm, y + 3.6 * mm)
    c.setFont("Helvetica", 7.2); c.setFillColor(HexColor("#5b6577"))
    c.drawString(25 * mm, y, label)
    c.setFont("Helvetica-Bold", 7.2); c.setFillColor(HexColor("#004181"))
    c.drawRightString(A4[0] - 22 * mm, y, f"Página {i} de {n}")
    c.showPage(); c.save(); buf.seek(0)
    return PdfReader(buf).pages[0]

for i, page in enumerate(w.pages, 1):
    page.merge_transformed_page(lh, Transformation(), over=False)
    page.merge_page(stamp(i))
if cover != "-":
    w.insert_page(PdfReader(cover).pages[0], 0)
w.add_metadata({"/Title": title, "/Author": "Prof. Milton Barros — UniFAMESC", "/Subject": subject,
                "/Creator": "Prática Jurídica Simulada IV – Penal · Material complementar 2027/1"})
w.page_mode = "/UseOutlines"
for p in w.pages:
    p.compress_content_streams()
w.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
with open(out, "wb") as f:
    w.write(f)
print(out, len(w.pages), "páginas")
