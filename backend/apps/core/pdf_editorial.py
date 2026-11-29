"""MAMBO CAR HIRE — editorial PDF system.

One visual language for the customer-facing documents (rental voucher and
driving-permit document package):

* Palette sampled from the official logo — royal navy, deep blue, electric
  blue, vibrant orange, golden yellow, black and white. No other hues.
* Outfit for display type, Inter for reading text (embedded via apps.core.pdf).
* Two page templates: a navy cover with the real logo, and inner pages with a
  running header and a "PAGE 02 / 04" folio.
* Every page body is fitted to its frame, so content can never overflow onto
  an extra (blank or orphaned) page.
"""
from __future__ import annotations

from io import BytesIO
from pathlib import Path

from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import (
    BaseDocTemplate, Flowable, Frame, Image, KeepInFrame, NextPageTemplate, PageBreak, PageTemplate, Paragraph,
    Spacer, Table, TableStyle,
)

from .pdf import F, esc, image_reader

# --------------------------------------------------------------------------
# Palette — sampled from frontend/src/images/logo.png
# --------------------------------------------------------------------------
NAVY = colors.HexColor("#041F70")      # royal navy: structure, headers
DEEP = colors.HexColor("#071743")      # deep dark blue: body text, cover depth
ROYAL = colors.HexColor("#0237A4")     # MAMBO letter face
ELECTRIC = colors.HexColor("#1166E5")  # electric blue: secondary detail
ORANGE = colors.HexColor("#FD6603")    # vibrant orange: highlights, accents
ORANGE_DEEP = colors.HexColor("#FD4C02")
GOLD = colors.HexColor("#FCCB03")      # golden yellow: selective highlight
BLACK = colors.HexColor("#030606")
WHITE = colors.white
PAPER = colors.HexColor("#F5F8FD")     # navy-tinted reading surface
TINT = colors.HexColor("#EEF4FD")
LINE = colors.HexColor("#DCE3ED")
MUTED = colors.HexColor("#3C5A8D")     # the logo's muted blue shading
WHITE_70 = colors.Color(1, 1, 1, alpha=0.72)
WHITE_20 = colors.Color(1, 1, 1, alpha=0.2)

PAGE_W, PAGE_H = A4
M = 18 * mm                      # outer margin
CONTENT_W = PAGE_W - 2 * M
FOOT_H = 20 * mm                 # footer zone
HEAD_H = 26 * mm                 # inner running header zone
COVER_H = 122 * mm               # navy cover panel
INNER_FRAME_H = PAGE_H - HEAD_H - FOOT_H - 4 * mm
COVER_FRAME_H = PAGE_H - COVER_H - FOOT_H - 10 * mm


# --------------------------------------------------------------------------
# Type
# --------------------------------------------------------------------------
def _s(name, **kw):
    base = dict(fontName=F["regular"], fontSize=9.2, leading=13.4, textColor=DEEP)
    base.update(kw)
    return ParagraphStyle(name, **base)


S = {
    "page_title": _s("page_title", fontName=F["display_xb"], fontSize=25, leading=28, textColor=NAVY),
    "lead": _s("lead", fontSize=10, leading=15, textColor=MUTED),
    "h3": _s("h3", fontName=F["display"], fontSize=11.5, leading=14, textColor=NAVY),
    "body": _s("body"),
    "body_muted": _s("body_muted", textColor=MUTED),
    "small": _s("small", fontSize=7.8, leading=11, textColor=MUTED),
    "small_white": _s("small_white", fontSize=7.8, leading=11, textColor=WHITE_70),
    "label": _s("label", fontName=F["semibold"], fontSize=6.6, leading=9, textColor=MUTED),
    "label_r": _s("label_r", fontName=F["semibold"], fontSize=6.6, leading=9, textColor=MUTED, alignment=TA_RIGHT),
    "label_white": _s("label_white", fontName=F["semibold"], fontSize=6.6, leading=9, textColor=WHITE_70),
    "value": _s("value", fontName=F["medium"], fontSize=9.6, leading=13.4),
    "value_b": _s("value_b", fontName=F["semibold"], fontSize=10, leading=13.6, textColor=NAVY),
    "value_xl": _s("value_xl", fontName=F["display"], fontSize=15, leading=18, textColor=NAVY),
    "value_white": _s("value_white", fontName=F["semibold"], fontSize=10, leading=13.6, textColor=WHITE),
    "cell": _s("cell", fontSize=9, leading=12.6),
    "cell_b": _s("cell_b", fontName=F["semibold"], fontSize=9.2, leading=12.6, textColor=NAVY),
    "cell_sub": _s("cell_sub", fontSize=7.6, leading=10.4, textColor=MUTED),
    "cell_r": _s("cell_r", fontSize=9, leading=12.6, alignment=TA_RIGHT),
    "cell_rb": _s("cell_rb", fontName=F["semibold"], fontSize=9.2, leading=12.6, textColor=NAVY, alignment=TA_RIGHT),
    "th": _s("th", fontName=F["semibold"], fontSize=6.6, leading=9, textColor=MUTED),
    "th_r": _s("th_r", fontName=F["semibold"], fontSize=6.6, leading=9, textColor=MUTED, alignment=TA_RIGHT),
    "num": _s("num", fontName=F["display_xb"], fontSize=19, leading=21, textColor=ORANGE),
    "center_small": _s("center_small", fontSize=7.8, leading=11, textColor=MUTED, alignment=TA_CENTER),
    "closing": _s("closing", fontName=F["display"], fontSize=15, leading=19, textColor=NAVY, alignment=TA_CENTER),
    "tagline": _s("tagline", fontName=F["semibold"], fontSize=7.4, leading=10, textColor=ORANGE_DEEP, alignment=TA_CENTER),
}


def P(text, style="body"):
    return Paragraph(text, S[style] if isinstance(style, str) else style)


def money(value) -> str:
    from decimal import Decimal

    return f"${Decimal(str(value or 0)):,.2f}"


def tracked(c, text, x, y, font, size, space=1.4, align="left"):
    """Draw letter-spaced caps (ReportLab paragraphs have no tracking)."""
    width = stringWidth(text, font, size) + space * max(len(text) - 1, 0)
    if align == "right":
        x -= width
    elif align == "center":
        x -= width / 2
    t = c.beginText(x, y)
    t.setFont(font, size)
    t.setCharSpace(space)
    t.textOut(text)
    t.setCharSpace(0)  # PDF text state persists across text objects
    c.drawText(t)
    return width


# --------------------------------------------------------------------------
# Icons — one consistent 1pt line style
# --------------------------------------------------------------------------
def draw_icon(c, kind, x, y, s, color):
    """Draw a line icon with its lower-left corner at (x, y) in an s×s box."""
    c.saveState()
    c.setStrokeColor(color)
    c.setFillColor(color)
    c.setLineWidth(max(0.8, s / 14))
    c.setLineCap(1)
    c.setLineJoin(1)
    u = s / 12
    if kind == "search":
        c.circle(x + 5 * u, y + 7 * u, 3.6 * u, stroke=1, fill=0)
        c.line(x + 7.6 * u, y + 4.4 * u, x + 10.6 * u, y + 1.4 * u)
    elif kind == "camera":
        c.roundRect(x + 1 * u, y + 2 * u, 10 * u, 7 * u, 1.4 * u, stroke=1, fill=0)
        c.line(x + 4 * u, y + 9 * u, x + 5 * u, y + 10.4 * u)
        c.line(x + 5 * u, y + 10.4 * u, x + 7 * u, y + 10.4 * u)
        c.line(x + 7 * u, y + 10.4 * u, x + 8 * u, y + 9 * u)
        c.circle(x + 6 * u, y + 5.5 * u, 2.1 * u, stroke=1, fill=0)
    elif kind == "fuel":
        c.roundRect(x + 1.6 * u, y + 1.2 * u, 6 * u, 9.6 * u, 1 * u, stroke=1, fill=0)
        c.line(x + 2.8 * u, y + 7.4 * u, x + 6.4 * u, y + 7.4 * u)
        c.line(x + 7.6 * u, y + 8 * u, x + 9.6 * u, y + 6.6 * u)
        c.line(x + 9.6 * u, y + 6.6 * u, x + 9.6 * u, y + 3 * u)
        c.line(x + 9.6 * u, y + 3 * u, x + 8.6 * u, y + 2.4 * u)
    elif kind == "wallet":
        c.roundRect(x + 1 * u, y + 2 * u, 10 * u, 7.6 * u, 1.4 * u, stroke=1, fill=0)
        c.roundRect(x + 7 * u, y + 4.4 * u, 4 * u, 2.8 * u, 0.8 * u, stroke=1, fill=0)
        c.circle(x + 8.6 * u, y + 5.8 * u, 0.45 * u, stroke=0, fill=1)
    elif kind == "doc":
        p = c.beginPath()
        p.moveTo(x + 2.4 * u, y + 0.8 * u)
        p.lineTo(x + 9.6 * u, y + 0.8 * u)
        p.lineTo(x + 9.6 * u, y + 8.4 * u)
        p.lineTo(x + 6.8 * u, y + 11.2 * u)
        p.lineTo(x + 2.4 * u, y + 11.2 * u)
        p.close()
        c.drawPath(p, stroke=1, fill=0)
        c.line(x + 6.8 * u, y + 11.2 * u, x + 6.8 * u, y + 8.4 * u)
        c.line(x + 6.8 * u, y + 8.4 * u, x + 9.6 * u, y + 8.4 * u)
        for row in (6.2, 4.4, 2.6):
            c.line(x + 4 * u, y + row * u, x + 8 * u, y + row * u)
    elif kind == "check":
        c.circle(x + 6 * u, y + 6 * u, 5.2 * u, stroke=1, fill=0)
        c.line(x + 3.6 * u, y + 6.2 * u, x + 5.4 * u, y + 4.4 * u)
        c.line(x + 5.4 * u, y + 4.4 * u, x + 8.6 * u, y + 7.8 * u)
    elif kind == "dash":
        c.circle(x + 6 * u, y + 6 * u, 5.2 * u, stroke=1, fill=0)
        c.line(x + 3.8 * u, y + 6 * u, x + 8.2 * u, y + 6 * u)
    elif kind == "clock":
        c.circle(x + 6 * u, y + 6 * u, 5.2 * u, stroke=1, fill=0)
        c.line(x + 6 * u, y + 6 * u, x + 6 * u, y + 9 * u)
        c.line(x + 6 * u, y + 6 * u, x + 8.2 * u, y + 4.8 * u)
    elif kind == "pin":
        p = c.beginPath()
        p.moveTo(x + 6 * u, y + 0.8 * u)
        p.curveTo(x + 2 * u, y + 5.4 * u, x + 1.8 * u, y + 7.4 * u, x + 2.4 * u, y + 8.6 * u)
        p.curveTo(x + 3.6 * u, y + 11.6 * u, x + 8.4 * u, y + 11.6 * u, x + 9.6 * u, y + 8.6 * u)
        p.curveTo(x + 10.2 * u, y + 7.4 * u, x + 10 * u, y + 5.4 * u, x + 6 * u, y + 0.8 * u)
        c.drawPath(p, stroke=1, fill=0)
        c.circle(x + 6 * u, y + 7.6 * u, 1.6 * u, stroke=1, fill=0)
    elif kind == "calendar":
        c.roundRect(x + 1 * u, y + 1 * u, 10 * u, 9 * u, 1.2 * u, stroke=1, fill=0)
        c.line(x + 1 * u, y + 7.2 * u, x + 11 * u, y + 7.2 * u)
        c.line(x + 4 * u, y + 9 * u, x + 4 * u, y + 11.2 * u)
        c.line(x + 8 * u, y + 9 * u, x + 8 * u, y + 11.2 * u)
    elif kind == "phone":
        c.roundRect(x + 3.2 * u, y + 0.8 * u, 5.6 * u, 10.4 * u, 1.2 * u, stroke=1, fill=0)
        c.line(x + 5.2 * u, y + 2.2 * u, x + 6.8 * u, y + 2.2 * u)
    elif kind == "chat":
        c.roundRect(x + 1 * u, y + 3 * u, 10 * u, 7.6 * u, 2.4 * u, stroke=1, fill=0)
        c.line(x + 3.4 * u, y + 3 * u, x + 2.4 * u, y + 0.8 * u)
        c.line(x + 2.4 * u, y + 0.8 * u, x + 5.6 * u, y + 3 * u)
    elif kind == "mail":
        c.roundRect(x + 1 * u, y + 2.4 * u, 10 * u, 7.2 * u, 1 * u, stroke=1, fill=0)
        c.line(x + 1.4 * u, y + 9 * u, x + 6 * u, y + 5.4 * u)
        c.line(x + 6 * u, y + 5.4 * u, x + 10.6 * u, y + 9 * u)
    elif kind == "plane":
        p = c.beginPath()
        p.moveTo(x + 6 * u, y + 11.2 * u)
        p.lineTo(x + 6.9 * u, y + 7.4 * u)
        p.lineTo(x + 11.2 * u, y + 5 * u)
        p.lineTo(x + 6.9 * u, y + 5.6 * u)
        p.lineTo(x + 6.6 * u, y + 2.6 * u)
        p.lineTo(x + 8 * u, y + 1 * u)
        p.lineTo(x + 4 * u, y + 1 * u)
        p.lineTo(x + 5.4 * u, y + 2.6 * u)
        p.lineTo(x + 5.1 * u, y + 5.6 * u)
        p.lineTo(x + 0.8 * u, y + 5 * u)
        p.lineTo(x + 5.1 * u, y + 7.4 * u)
        p.close()
        c.drawPath(p, stroke=1, fill=0)
    elif kind == "shield":
        p = c.beginPath()
        p.moveTo(x + 6 * u, y + 11.2 * u)
        p.lineTo(x + 10.4 * u, y + 9.4 * u)
        p.lineTo(x + 10.4 * u, y + 5.6 * u)
        p.curveTo(x + 10.4 * u, y + 3 * u, x + 8.4 * u, y + 1.4 * u, x + 6 * u, y + 0.6 * u)
        p.curveTo(x + 3.6 * u, y + 1.4 * u, x + 1.6 * u, y + 3 * u, x + 1.6 * u, y + 5.6 * u)
        p.lineTo(x + 1.6 * u, y + 9.4 * u)
        p.close()
        c.drawPath(p, stroke=1, fill=0)
    c.restoreState()


class Icon(Flowable):
    def __init__(self, kind, size=5 * mm, color=ORANGE, ring=None):
        super().__init__()
        self.kind, self.size, self.color, self.ring = kind, size, color, ring
        self.width = self.height = size + (3 * mm if ring else 0)

    def draw(self):
        pad = 1.5 * mm if self.ring else 0
        if self.ring:
            self.canv.setFillColor(self.ring)
            self.canv.circle(self.width / 2, self.height / 2, self.width / 2, stroke=0, fill=1)
        draw_icon(self.canv, self.kind, pad, pad, self.size, self.color)


# --------------------------------------------------------------------------
# Flowables
# --------------------------------------------------------------------------
class Eyebrow(Flowable):
    """Orange rule + letter-spaced caps — the recurring section opener."""

    def __init__(self, text, color=ORANGE, width=CONTENT_W):
        super().__init__()
        self.text, self.color, self.width, self.height = text.upper(), color, width, 4.2 * mm

    def draw(self):
        c = self.canv
        c.setFillColor(self.color)
        c.rect(0, 1.25 * mm, 7 * mm, 0.7 * mm, stroke=0, fill=1)
        c.setFillColor(self.color)
        tracked(c, self.text, 9.5 * mm, 0.6 * mm, F["semibold"], 7, 1.6)


class SectionRule(Flowable):
    """Numbered section heading: "01  CUSTOMER" with a hairline and an orange lead segment."""

    def __init__(self, number, title, width=CONTENT_W):
        super().__init__()
        self.number, self.title, self.width, self.height = number, title.upper(), width, 9 * mm

    def draw(self):
        c = self.canv
        c.setFillColor(ORANGE)
        c.setFont(F["display_xb"], 10)
        c.drawString(0, 3.2 * mm, self.number)
        c.setFillColor(NAVY)
        tracked(c, self.title, 9 * mm, 3.2 * mm, F["display"], 9.6, 1.2)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.6)
        c.line(0, 0.4 * mm, self.width, 0.4 * mm)
        c.setStrokeColor(ORANGE)
        c.setLineWidth(1.6)
        c.line(0, 0.4 * mm, 14 * mm, 0.4 * mm)


class Band(Flowable):
    """A full-width solid band (used for totals and closing contact blocks)."""

    def __init__(self, height, fill=NAVY, accent=ORANGE, width=CONTENT_W, content=None):
        super().__init__()
        self.width, self.height, self.fill, self.accent, self.content = width, height, fill, accent, content

    def draw(self):
        c = self.canv
        c.setFillColor(self.fill)
        c.rect(0, 0, self.width, self.height, stroke=0, fill=1)
        if self.accent:
            c.setFillColor(self.accent)
            c.rect(0, 0, 2.2 * mm, self.height, stroke=0, fill=1)
        if self.content:
            self.content(c, self.width, self.height)


def pill(c, text, x, y, *, fill=None, stroke=None, color=WHITE, size=7.4, align="left", pad=3.2 * mm, h=6.6 * mm):
    """Draw a status pill whose baseline-centred label is letter-spaced caps."""
    text = text.upper()
    width = stringWidth(text, F["semibold"], size) + 1.2 * max(len(text) - 1, 0) + 2 * pad
    if align == "right":
        x -= width
    c.saveState()
    if fill is not None:
        c.setFillColor(fill)
    if stroke is not None:
        c.setStrokeColor(stroke)
        c.setLineWidth(0.9)
    c.roundRect(x, y, width, h, h / 2, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)
    c.setFillColor(color)
    tracked(c, text, x + pad, y + h / 2 - size * 0.36, F["semibold"], size, 1.2)
    c.restoreState()
    return width


def rows_table(pairs, *, label_w=38 * mm, width=CONTENT_W, value_style="value"):
    """Label/value rows separated by hairlines — the core information panel."""
    data = [[P(esc(label).upper(), "label"), value if isinstance(value, Flowable) else P(esc(value) or "—", value_style)]
            for label, value in pairs]
    t = Table(data, colWidths=[label_w, width - label_w], hAlign="LEFT")
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 2 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 2.4 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.4 * mm),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
        ("TOPPADDING", (0, 0), (0, -1), 2.9 * mm),
    ]))
    return t


def columns(cells, widths, gap=0, valign="TOP"):
    t = Table([cells], colWidths=widths, hAlign="LEFT")
    style = [("VALIGN", (0, 0), (-1, -1), valign), ("LEFTPADDING", (0, 0), (-1, -1), 0),
             ("RIGHTPADDING", (0, 0), (-1, -1), gap), ("TOPPADDING", (0, 0), (-1, -1), 0),
             ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]
    t.setStyle(TableStyle(style))
    return t


def boxed(flowables, width, *, bg=PAPER, pad=5 * mm, border=None, accent=None, height=None):
    t = Table([[flowables]], colWidths=[width], rowHeights=[height] if height else None, hAlign="LEFT")
    style = [("BACKGROUND", (0, 0), (-1, -1), bg), ("VALIGN", (0, 0), (-1, -1), "TOP"),
             ("LEFTPADDING", (0, 0), (-1, -1), pad), ("RIGHTPADDING", (0, 0), (-1, -1), pad),
             ("TOPPADDING", (0, 0), (-1, -1), pad), ("BOTTOMPADDING", (0, 0), (-1, -1), pad)]
    if border:
        style.append(("BOX", (0, 0), (-1, -1), 0.6, border))
    if accent:
        style.append(("LINEABOVE", (0, 0), (-1, 0), 1.8, accent))
    t.setStyle(TableStyle(style))
    return t


def page_heading(eyebrow, title, lead=None):
    out = [Eyebrow(eyebrow), Spacer(1, 3 * mm), P(esc(title), "page_title")]
    if lead:
        out += [Spacer(1, 2.5 * mm), P(lead, "lead")]
    out.append(Spacer(1, 5.5 * mm))
    return out


def fit_page(flowables, height=INNER_FRAME_H):
    """Fit one designed page into its frame (shrinks rather than spilling over)."""
    return KeepInFrame(CONTENT_W, height - 1 * mm, flowables, mode="shrink", vAlign="TOP")


# --------------------------------------------------------------------------
# Images
# --------------------------------------------------------------------------
def picture(source, max_w, max_h, *, dpi=220, quality=90):
    """Fit an image inside max_w × max_h without stretching or cropping.

    ``source`` may be a path / storage name or a PIL image. The embedded copy is
    resampled to ``dpi`` at its printed size (never upscaled) to stay sharp on A4.
    """
    from PIL import Image as PILImage

    if isinstance(source, PILImage.Image):
        pil = source
    else:
        reader = image_reader(source)
        if reader is None:
            return None
        pil = reader._image
    iw, ih = pil.size
    scale = min(max_w / iw, max_h / ih)
    w, h = iw * scale, ih * scale
    target = (max(1, round(w / 72 * dpi)), max(1, round(h / 72 * dpi)))
    pil = pil.copy()
    if pil.size[0] > target[0]:
        pil = pil.resize(target, PILImage.LANCZOS)
    buf = BytesIO()
    if "A" in pil.getbands() or pil.mode == "P":
        pil.convert("RGBA").save(buf, format="PNG", optimize=True)
    else:
        pil.convert("RGB").save(buf, format="JPEG", quality=quality, optimize=True)
    buf.seek(0)
    return Image(buf, width=w, height=h)


def vehicle_photo_path(snapshot: dict) -> str | None:
    """Locate the catalogue photo for a booked vehicle (frontend/public/images/cars)."""
    public = Path(settings.BASE_DIR).parent / "frontend" / "public"
    main = str(snapshot.get("main_image") or snapshot.get("image") or "")
    if main.startswith("/images/"):
        candidate = public / main.lstrip("/")
        if candidate.is_file():
            return str(candidate)
    slug = snapshot.get("slug") or snapshot.get("id")
    if slug:
        for ext in ("png", "jpeg", "jpg", "webp"):
            candidate = public / "images" / "cars" / f"{slug}.{ext}"
            if candidate.is_file():
                return str(candidate)
    media_url = getattr(settings, "MEDIA_URL", "/media/")
    if main.startswith(media_url):
        return main[len(media_url):]
    return None


def _sized_reader(source, max_px):
    """Open an image and downsample it once, so a large logo is not embedded at full size."""
    reader = image_reader(source)
    if reader is None:
        return None
    pil = reader._image
    if max(pil.size) > max_px:
        pil = pil.copy()
        pil.thumbnail((max_px, max_px))
    buf = BytesIO()
    if "A" in pil.getbands() or pil.mode == "P":
        pil.save(buf, format="PNG", optimize=True)
    else:
        pil.convert("RGB").save(buf, format="JPEG", quality=92, optimize=True)
    buf.seek(0)
    return ImageReader(buf)


# --------------------------------------------------------------------------
# Document template
# --------------------------------------------------------------------------
class EditorialDocument:
    """Builds a branded A4 PDF: one cover page then designed inner pages."""

    def __init__(self, *, title, running_title, reference, logo, contact_line, cover_painter, author="Mambo Car Hire"):
        self.title, self.running_title, self.reference = title, running_title, reference
        self.logo_reader = _sized_reader(logo, 520) if logo else None
        self.contact_line, self.cover_painter, self.author = contact_line, cover_painter, author

    # -- painters ----------------------------------------------------------
    def _logo(self, c, x, y, size, tile=True):
        if tile:
            c.setFillColor(WHITE)
            c.roundRect(x, y, size, size, 2.2 * mm, stroke=0, fill=1)
        if self.logo_reader is not None:
            pad = 1.4 * mm if tile else 0
            c.drawImage(self.logo_reader, x + pad, y + pad, size - 2 * pad, size - 2 * pad,
                        preserveAspectRatio=True, anchor="c", mask="auto")

    def _paint_cover(self, c, doc):
        c.saveState()
        top = PAGE_H - COVER_H
        c.setFillColor(NAVY)
        c.rect(0, top, PAGE_W, COVER_H, stroke=0, fill=1)
        c.setFillColor(DEEP)
        c.rect(0, top, PAGE_W, 16 * mm, stroke=0, fill=1)
        # Signature road lines, echoing the swooshes under the logo lettering.
        for offset, color, width in ((0, ELECTRIC, 1.1), (3.2 * mm, ORANGE, 1.6), (6.4 * mm, GOLD, 0.9)):
            c.setStrokeColor(color)
            c.setLineWidth(width)
            p = c.beginPath()
            p.moveTo(PAGE_W * 0.56 + offset, PAGE_H)
            p.curveTo(PAGE_W * 0.72 + offset, PAGE_H - 40 * mm, PAGE_W * 0.86 + offset, PAGE_H - 62 * mm,
                      PAGE_W + 4 * mm, PAGE_H - 70 * mm - offset)
            c.drawPath(p, stroke=1, fill=0)
        self._logo(c, M, PAGE_H - M - 30 * mm, 30 * mm)
        c.setFillColor(WHITE)
        tracked(c, "MAMBO CAR HIRE", M + 35 * mm, PAGE_H - M - 13 * mm, F["display_xb"], 13, 2.2)
        c.setFillColor(GOLD)
        tracked(c, "DRIVE ZANZIBAR WITH CONFIDENCE", M + 35 * mm, PAGE_H - M - 19 * mm, F["semibold"], 6.6, 1.6)
        self.cover_painter(c, top)
        c.restoreState()
        self._paint_footer(c)

    def _paint_inner(self, c, doc):
        c.saveState()
        y = PAGE_H - 15 * mm
        self._logo(c, M, y - 3.2 * mm, 10 * mm, tile=False)
        c.setFillColor(NAVY)
        tracked(c, "MAMBO CAR HIRE", M + 13 * mm, y + 1.6 * mm, F["display_xb"], 8.6, 1.6)
        c.setFillColor(MUTED)
        tracked(c, "DRIVE ZANZIBAR WITH CONFIDENCE", M + 13 * mm, y - 2.2 * mm, F["semibold"], 5.4, 1.2)
        c.setFillColor(NAVY)
        tracked(c, self.running_title.upper(), PAGE_W - M, y + 1.6 * mm, F["semibold"], 6.8, 1.4, align="right")
        c.setFillColor(MUTED)
        tracked(c, self.reference, PAGE_W - M, y - 2.2 * mm, F["medium"], 6.8, 1.0, align="right")
        c.setStrokeColor(LINE)
        c.setLineWidth(0.6)
        c.line(M, y - 6.4 * mm, PAGE_W - M, y - 6.4 * mm)
        c.setStrokeColor(ORANGE)
        c.setLineWidth(1.6)
        c.line(M, y - 6.4 * mm, M + 22 * mm, y - 6.4 * mm)
        c.restoreState()
        self._paint_footer(c)

    def _paint_footer(self, c):
        c.saveState()
        c.setStrokeColor(LINE)
        c.setLineWidth(0.6)
        c.line(M, 13 * mm, PAGE_W - M, 13 * mm)
        c.setFillColor(MUTED)
        c.setFont(F["regular"], 6.9)
        c.drawString(M, 8.4 * mm, self.contact_line[:150])
        c.restoreState()

    # -- build -------------------------------------------------------------
    def build(self, cover_body, pages):
        """``cover_body``: flowables under the cover panel; ``pages``: list of flowable lists."""
        buf = BytesIO()
        doc = BaseDocTemplate(buf, pagesize=A4, leftMargin=M, rightMargin=M, topMargin=HEAD_H,
                              bottomMargin=FOOT_H, title=self.title, author=self.author, creator=self.author,
                              subject=self.title)
        cover_frame = Frame(M, FOOT_H, CONTENT_W, COVER_FRAME_H, 0, 0, 0, 0, id="cover")
        inner_frame = Frame(M, FOOT_H + 2 * mm, CONTENT_W, INNER_FRAME_H, 0, 0, 0, 0, id="inner")
        doc.addPageTemplates([PageTemplate("cover", [cover_frame], onPage=self._paint_cover),
                              PageTemplate("inner", [inner_frame], onPage=self._paint_inner)])
        story = [fit_page(cover_body, COVER_FRAME_H), NextPageTemplate("inner")]
        for page in pages:
            story += [PageBreak(), fit_page(page)]
        doc.build(story, canvasmaker=_folio_canvas())
        return buf.getvalue()


def _folio_canvas():
    """Canvas that adds "PAGE 02 / 04" once the total page count is known."""

    class FolioCanvas(rl_canvas.Canvas):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self._pages = []

        def showPage(self):
            self._pages.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total = len(self._pages)
            for state in self._pages:
                self.__dict__.update(state)
                self.saveState()
                current = f"{self._pageNumber:02d}"
                total_s = f"{total:02d}"
                x = PAGE_W - M
                self.setFillColor(MUTED)
                w_total = tracked(self, total_s, x, 8.2 * mm, F["display"], 8.2, 0.6, align="right")
                x -= w_total + 1.6 * mm
                self.setFillColor(ORANGE)
                self.setFont(F["display"], 8.2)
                self.drawRightString(x, 8.2 * mm, "/")
                x -= stringWidth("/", F["display"], 8.2) + 1.6 * mm
                self.setFillColor(NAVY)
                w_cur = tracked(self, current, x, 8.2 * mm, F["display_xb"], 8.2, 0.6, align="right")
                x -= w_cur + 2.4 * mm
                self.setFillColor(MUTED)
                tracked(self, "PAGE", x, 8.2 * mm, F["semibold"], 5.8, 1.4, align="right")
                self.restoreState()
                rl_canvas.Canvas.showPage(self)
            rl_canvas.Canvas.save(self)

    return FolioCanvas


__all__ = [
    "NAVY", "DEEP", "ROYAL", "ELECTRIC", "ORANGE", "ORANGE_DEEP", "GOLD", "BLACK", "WHITE", "PAPER", "TINT", "LINE",
    "MUTED", "WHITE_70", "WHITE_20", "M", "CONTENT_W", "COVER_H", "PAGE_W", "PAGE_H", "S", "P", "money", "tracked",
    "draw_icon", "Icon", "Eyebrow", "SectionRule", "Band", "pill", "rows_table", "columns", "boxed", "page_heading",
    "picture", "vehicle_photo_path", "EditorialDocument", "Spacer", "Table", "TableStyle", "mm", "esc", "F",
    "TA_LEFT", "TA_RIGHT", "TA_CENTER",
]
