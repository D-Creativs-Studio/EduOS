"""Report cards as PDF (PRD CORE-06), one page per student, laid out from
the school's report card template settings."""

from decimal import Decimal
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from fees.money import naira
# The built-in PDF fonts have no naira sign, so amounts are written "NGN 150,000".

from .compute import ordinal

INK = colors.HexColor("#18231e")
MUTED = colors.HexColor("#6b6f6c")
LINE = colors.HexColor("#d9d4c7")


def _num(value) -> str:
    if value is None:
        return "–"
    value = Decimal(value)
    return f"{value:.0f}" if value == value.to_integral() else f"{value:.1f}"


def _styles(brand):
    base = dict(fontName="Helvetica", textColor=INK, leading=12, fontSize=9)
    return {
        "name": ParagraphStyle("name", **{**base, "fontName": "Helvetica-Bold", "fontSize": 17, "leading": 21, "textColor": brand}),
        "sub": ParagraphStyle("sub", **{**base, "textColor": MUTED, "fontSize": 8.5}),
        "title": ParagraphStyle("title", **{**base, "fontName": "Helvetica-Bold", "fontSize": 11.5, "leading": 15}),
        "h": ParagraphStyle("h", **{**base, "fontName": "Helvetica-Bold", "fontSize": 9.5, "textColor": brand, "spaceBefore": 6}),
        "body": ParagraphStyle("body", **base),
        "small": ParagraphStyle("small", **{**base, "fontSize": 7.5, "textColor": MUTED, "leading": 9.5}),
        "cell": ParagraphStyle("cell", **{**base, "fontSize": 8.5, "leading": 10}),
    }


def _grid(brand, header=True):
    style = [
        ("FONT", (0, 0), (-1, -1), "Helvetica", 8.5),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
    ]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), brand), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                  ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 8)]
    return style


def _card(card, st, brand):
    school, s, show = card["school"], card["student"], card["settings"]["show"]
    align = TA_LEFT if card["settings"]["header"] == "left" else TA_CENTER
    out = []
    for key in ("name", "sub", "title"):
        st[key].alignment = align
    out.append(Paragraph(school.name, st["name"]))
    place = ", ".join(p for p in (school.street, school.city, school.state) if p)
    line = " · ".join(p for p in (school.motto and f"<i>{school.motto}</i>", place, school.phone, school.email) if p)
    if line:
        out.append(Paragraph(line, st["sub"]))
    out.append(Spacer(1, 3 * mm))
    out.append(Paragraph(f"{card['settings']['title']} · {card['term']}", st["title"]))
    out.append(Spacer(1, 3 * mm))

    info = [
        ["Name", s.full_name, "Admission no.", s.admission_number],
        ["Class", str(card["class_arm"]), "Gender", s.get_gender_display() or "–"],
        ["Age", str(card["age"]) if card["age"] is not None else "–", "Session", card["term"].session.name],
    ]
    if show.get("position") and card["position"]:
        info.append(["Position", f"{ordinal(card['position'])} of {card['in_class']}", "Average",
                     f"{_num(card['average'])}%"])
    else:
        info.append(["Average", f"{_num(card['average'])}%", "Subjects", str(len(card["subjects"]))])
    t = Table(info, colWidths=[24 * mm, 66 * mm, 28 * mm, 62 * mm])
    t.setStyle(TableStyle(_grid(brand, header=False) + [("FONT", (0, 0), (0, -1), "Helvetica-Bold", 8.5),
                                                         ("FONT", (2, 0), (2, -1), "Helvetica-Bold", 8.5),
                                                         ("TEXTCOLOR", (0, 0), (0, -1), MUTED),
                                                         ("TEXTCOLOR", (2, 0), (2, -1), MUTED)]))
    out += [t, Spacer(1, 3 * mm)]

    comps = card["components"]
    head = ["Subject"] + [f"{c.name.split(' (')[0]}\n({c.max_score})" for c in comps] + ["Total", "Grade"]
    if show.get("subjectPosition"):
        head.append("Pos.")
    if show.get("classAverage"):
        head.append("Class\navg.")
    head.append("Remark")
    rows = [head]
    for sub in card["subjects"]:
        row = [Paragraph(sub["subject"], st["cell"])] + [_num(sub["scores"].get(c.pk)) for c in comps] + [
            _num(sub["total"]), sub["grade"]]
        if show.get("subjectPosition"):
            row.append(ordinal(sub["position"]) if sub["position"] else "–")
        if show.get("classAverage"):
            row.append(_num(sub["class_average"]))
        row.append(sub["remark"])
        rows.append(row)
    rows.append([Paragraph("<b>Total</b>", st["cell"])] + [""] * len(comps) + [_num(card["total"]), ""] +
                [""] * (len(head) - len(comps) - 3))
    fixed = 66 * mm
    rest = (180 * mm - fixed) / (len(head) - 1)
    t = Table(rows, colWidths=[fixed] + [rest] * (len(head) - 1), repeatRows=1)
    t.setStyle(TableStyle(_grid(brand) + [("ALIGN", (1, 0), (-1, -1), "CENTER"),
                                          ("FONT", (0, -1), (-1, -1), "Helvetica-Bold", 8.5)]))
    out += [t, Spacer(1, 3 * mm)]

    side = []
    if show.get("attendance"):
        a = card["attendance"]
        side.append(Paragraph(f"<b>Attendance:</b> present {a['present']} of {a['days'] - a['excused']} days"
                              + (f" ({a['percent']}%)" if a["percent"] is not None else ""), st["body"]))
    blocks = []
    for key, label in (("affective", "Behaviour"), ("psychomotor", "Skills")):
        if show.get(key) and card[key]:
            data = [[label, "Rating (1–5)"]] + [[t_, str(v) if v else "–"] for t_, v in card[key]]
            tbl = Table(data, colWidths=[58 * mm, 26 * mm])
            tbl.setStyle(TableStyle(_grid(brand) + [("ALIGN", (1, 0), (1, -1), "CENTER")]))
            blocks.append(tbl)
    if blocks:
        if len(blocks) == 2:
            pair = Table([blocks], colWidths=[90 * mm, 90 * mm])
            pair.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
            side.append(pair)
        else:
            side.append(blocks[0])
    out += side + [Spacer(1, 3 * mm)]

    comments = []
    if card["teacher_comment"]:
        who = f" ({card['teacher']})" if card["teacher"] else ""
        comments.append(Paragraph(f"<b>Form teacher{who}:</b> {card['teacher_comment']}", st["body"]))
    if card["principal_comment"]:
        name = card["settings"].get("principalName")
        comments.append(Paragraph(f"<b>Principal{f' ({name})' if name else ''}:</b> {card['principal_comment']}", st["body"]))
    if show.get("fees") and card["fees_owed"] > 0:
        comments.append(Paragraph(f"<b>Fees outstanding:</b> {naira(card['fees_owed']).replace('₦', 'NGN ')}", st["body"]))
    if show.get("nextTerm") and card["next_term"]:
        comments.append(Paragraph(f"<b>Next term begins:</b> {card['next_term']:%A %d %B %Y}", st["body"]))
    if comments:
        out.append(KeepTogether([c for p in comments for c in (p, Spacer(1, 1.5 * mm))]))
    if show.get("gradeKey") and card["bands"]:
        bands = card["bands"]
        parts = []
        for i, b in enumerate(bands):
            top = 100 if i == 0 else bands[i - 1].min_score - 1
            parts.append(f"{b.grade} {b.min_score}–{top}")
        out += [Spacer(1, 2 * mm), Paragraph("Grade key: " + " · ".join(parts), st["small"])]
    if card["settings"].get("footer"):
        out += [Spacer(1, 2 * mm), Paragraph(card["settings"]["footer"], st["small"])]
    return out


def render(cards: list[dict]) -> bytes:
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=12 * mm,
                            bottomMargin=12 * mm, title="Report cards", author="EduOS")
    story = []
    for i, card in enumerate(cards):
        brand = (colors.HexColor(card["school"].brand_colour) if card["settings"]["colour"] == "brand" else INK)
        if i:
            story.append(PageBreak())
        story += _card(card, _styles(brand), brand)
    if not story:
        story = [Paragraph("No report cards to show.", _styles(INK)["body"])]
    doc.build(story)
    return buffer.getvalue()
