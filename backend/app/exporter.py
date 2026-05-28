import os
import io
import logging
from datetime import datetime
from typing import Any, Dict, List
import pandas as pd
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch

logger = logging.getLogger("Assist-CA.Exporter")
router = APIRouter(prefix="/audit/export", tags=["Export"])

# --- CORE ADMINISTRATIVE BLUEPRINTS (CLEANED BIG-4 SHORT HANDS) ---
STATUTORY_METADATA = {
    "SEC_40_A_IA": {
        "title": "21(g) / 40(a)(ia) – TDS Non-Compliance",
        "clause": "21(g)",
        "shorthand": "21(g) / 40(a)(ia)",
        "name": "TDS Default",
        "desc": "30% disallowance identified on payments where TDS compliance conditions were not satisfied within specified statutory timelines.",
        "rec": "Verify payment status and ensure remittance before Section 139(1) deadline.",
        "priority": "High Risk"
    },
    "SEC_40A3": {
        "title": "21(d) / 40A(3) – Cash Expenditures Excess",
        "clause": "21(d)",
        "shorthand": "21(d) / 40A(3)",
        "name": "Excess Cash",
        "desc": "Disallowance identified on expenditure payments exceeding Rs. 10,000 processed outside specified banking channels.",
        "rec": "Verify applicability of safe harbor provisions under Rule 6DD.",
        "priority": "Moderate Risk"
    },
    "SEC_40A2B": {
        "title": "23 / 40A(2)(b) – Excessive Related Party Considerations",
        "clause": "Clause 23",
        "shorthand": "23 / 40A(2)(b)",
        "name": "Related Party",
        "desc": "Payments flagged under scrutiny for valuation variances relative to prevailing fair market value conditions.",
        "rec": "Obtain comparative justification or valuation documentation.",
        "priority": "Review Recommended"
    },
    "SEC_36_1_VA": {
        "title": "20(b) / 36(1)(va) – Delayed Welfare Deposits",
        "clause": "20(b)",
        "shorthand": "20(b) / 36(1)(va)",
        "name": "Welfare Delay",
        "desc": "Staff welfare fund contributions remitted to institutional accounts past corresponding fund specific due dates.",
        "rec": "Adjust monthly operational timelines to match target deposit windows.",
        "priority": "High Risk"
    },
    "SEC_269SS": {
        "title": "31(a) / 269SS – Loan/Deposit Cash Acceptance",
        "clause": "31(a)",
        "shorthand": "31(a) / 269SS",
        "name": "Loan Inflow",
        "desc": "Acceptance of commercial loans or deposits processed in liquid cash formats aggregating Rs. 20,000 or above.",
        "rec": "Review receipt structure and banking mode compliance.",
        "priority": "High Risk"
    },
    "SEC_269ST": {
        "title": "31(b) / 269ST – High-Value Cash Receipts",
        "clause": "31(b)",
        "shorthand": "31(b) / 269ST",
        "name": "Inflow Excess",
        "desc": "Receipt of liquid cash considerations aggregating Rs. 2,00,000 or above matching single-event or single-day thresholds.",
        "rec": "Review receipt structure and banking mode compliance.",
        "priority": "High Risk"
    },
    "SEC_269T": {
        "title": "31(c) / 269T – Cash Repayments of Loans/Deposits",
        "clause": "31(c)",
        "shorthand": "31(c) / 269T",
        "name": "Loan Outflow",
        "desc": "Settlement or repayment of outstanding loans, deposits, or advances via cash matching or exceeding Rs. 20,000.",
        "rec": "Restrict repayments through banking channels only.",
        "priority": "High Risk"
    }
}

# --- HELPERS: FORMATTING & CONVERSIONS ---

def format_pdf_currency(amount: Any) -> str:
    """Bulletproof format engine for PDF layout tasks to completely avoid ReportLab glyph box bugs"""
    try:
        val = safe_float(amount)
        s = f"{abs(val):.2f}"
        integer_part, decimal_part = s.split('.')
        if len(integer_part) <= 3:
            res = integer_part
        else:
            last_three = integer_part[-3:]
            remaining = integer_part[:-3]
            groups = []
            while remaining:
                groups.insert(0, remaining[-2:])
                remaining = remaining[:-2]
            res = ",".join(groups) + "," + last_three
        final_str = f"Rs. {res}.{decimal_part}"
        return f"-{final_str}" if val < 0 else final_str
    except Exception:
        return f"Rs. {amount}"

def format_indian_currency(amount: Any) -> str:
    try:
        val = safe_float(amount)
        s = f"{abs(val):.2f}"
        integer_part, decimal_part = s.split('.')
        if len(integer_part) <= 3:
            res = integer_part
        else:
            last_three = integer_part[-3:]
            remaining = integer_part[:-3]
            groups = []
            while remaining:
                groups.insert(0, remaining[-2:])
                remaining = remaining[:-2]
            res = ",".join(groups) + "," + last_three
        final_str = f"₹ {res}.{decimal_part}"
        return f"-{final_str}" if val < 0 else final_str
    except Exception:
        return f"Rs. {amount}"

def get_excel_currency_mask() -> str:
    return (
        r'[>=10000000][$-439]"₹ "##\,##\,##\,##0.00;'
        r'[>=100000][$-439]"₹ "##\,##\,##0.00;'
        r'[$-439]"₹ "#,##0.00;'
        r'"Rs. "#,##0.00'
    )

def safe_float(value: Any) -> float:
    try:
        if value is None or str(value).strip() == "": return 0.0
        if isinstance(value, (int, float)): return float(value)
        cleaned = str(value).replace(',', '').replace('₹', '').replace('INR', '').strip()
        return float(cleaned)
    except Exception:
        return 0.0

def format_iso_to_indian(iso_date_str: str) -> str:
    try:
        clean_date = str(iso_date_str).split("T")[0].strip()
        dt = pd.to_datetime(clean_date, errors="coerce")
        if pd.isna(dt): return "01-01-1900"
        return dt.strftime("%d-%m-%Y")
    except Exception:
        return "01-01-1900"

def get_risk_badge_html(severity: str) -> str:
    sev = str(severity).upper()
    if "HIGH RISK" in sev or "CRITICAL" in sev: return '<font color="#b91c1c"><b>High Risk</b></font>'
    if "MODERATE RISK" in sev or "HIGH" in sev: return '<font color="#ea580c"><b>Moderate Risk</b></font>'
    if "REVIEW RECOMMENDED" in sev or "MEDIUM" in sev: return '<font color="#2563eb"><b>Review Recommended</b></font>'
    return '<font color="#16a34a"><b>Exempt</b></font>'

def get_statutory_phrasing(section: str, is_shielded: bool = False, excess_amt: float = 0.0) -> Dict[str, str]:
    if section == "SEC_40A3":
        if is_shielded:
            return {"text": "Cash expenditure matches Rule 6DD criteria. Exempted.", "color": "#16a34a", "sev": "EXEMPT"}
        return {"text": "Disallowance u/s 40A(3) for transaction exceeding Rs. 10,000 threshold.", "color": "#b91c1c", "sev": "MODERATE RISK"}
    if section == "SEC_40A2B":
        return {"text": f"Unreasonable related party excess portion disallowed u/s 40A(2)(b): {format_pdf_currency(excess_amt)}", "color": "#ea580c", "sev": "REVIEW RECOMMENDED"}
    
    defaults = {
        "SEC_40_A_IA": {"text": "TDS default. 30% statutory disallowance applied under section 40(a)(ia).", "color": "#b91c1c", "sev": "HIGH RISK"},
        "SEC_36_1_VA": {"text": "Employee welfare fund deposited post prescribed statutory timeline. Disallowed u/s 36(1)(va).", "color": "#b91c1c", "sev": "HIGH RISK"},
        "SEC_269ST": {"text": "High-value cash receipt exceeding Rs. 2,00,000. Penalty exposure under section 271DA.", "color": "#b91c1c", "sev": "HIGH RISK"},
        "SEC_269SS": {"text": "Cash loan acceptance exceeding Rs. 20,000. Penalty exposure under section 271D.", "color": "#b91c1c", "sev": "HIGH RISK"},
        "SEC_269T": {"text": "Cash loan repayment exceeding Rs. 20,000. Penalty exposure under section 271E.", "color": "#b91c1c", "sev": "HIGH RISK"},
    }
    return defaults.get(section, {"text": "Flagged transaction. Manual verification recommended.", "color": "#1e293b", "sev": "MODERATE RISK"})


# --- TWO-PASS CANVAS PATTERN FOR PAGE NUMBERS & CONFIDENTIALITY FOOTERS ---
class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, total_pages):
        self.saveState()
        self.setFont("Helvetica", 7.5)
        self.setFillColor(colors.HexColor("#64748b"))
        
        # Confidentiality footer positioning boundaries
        self.drawString(36, 25, "Confidential – Prepared for Internal Tax Audit Review")
        
        # Page numbering positioning boundaries (A4 printable width offset)
        page_str = f"Page {self._pageNumber} of {total_pages}"
        self.drawRightString(559, 25, page_str)
        self.restoreState()


# --- COMPONENT 1: DATA GRID PDF REPORT ---
def generate_pdf_report(findings: List[Dict[str, Any]], metadata: Dict[str, Any]) -> io.BytesIO:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=40, bottomMargin=50)
    styles = getSampleStyleSheet()
    
    style_normal = ParagraphStyle('ReportNormal', parent=styles['Normal'], fontName='Helvetica', fontSize=8.5, leading=12, textColor=colors.HexColor('#1e293b'))
    style_bold_cell = ParagraphStyle('ReportBoldCell', parent=style_normal, fontName='Helvetica-Bold')
    style_disclaimer = ParagraphStyle('ReportDisclaimer', parent=styles['Normal'], fontName='Helvetica-Oblique', fontSize=7.5, leading=11, textColor=colors.HexColor('#64748b'))
    
    style_title = ParagraphStyle('ReportTitle', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=15, leading=18, alignment=1, textColor=colors.HexColor('#0f172a'), spaceAfter=12)
    style_meta = ParagraphStyle('ReportMeta', parent=styles['Normal'], fontName='Helvetica', fontSize=9, leading=13, textColor=colors.HexColor('#334155'))
    style_meta_right = ParagraphStyle('ReportMetaRight', parent=style_meta, alignment=2)

    elements = []

    elements.append(Paragraph("<b>FORM 3CD RISK REVIEW SUMMARY</b>", style_title))
    
    current_year = datetime.now().year
    ay_str = f"{current_year}-{str(current_year + 1)[2:]}"
    
    header_grid_data = [
        [Paragraph(f"<b>Assessee:</b> {metadata.get('filename', 'Unknown Assessee')}", style_meta),
         Paragraph(f"<b>Ref:</b> {datetime.now().strftime('%Y/%m/%d')}/3CD-REV", style_meta_right)],
        [Paragraph(f"<b>Assessment Year:</b> {ay_str}", style_meta),
         Paragraph(f"<b>Date:</b> {datetime.now().strftime('%d-%m-%Y')}", style_meta_right)]
    ]
    t_header = Table(header_grid_data, colWidths=[4.3 * inch, 3.2 * inch])
    t_header.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('PADDING', (0,0), (-1,-1), 1),
        ('LEFTPADDING', (0,0), (-1,-1), 0),
        ('RIGHTPADDING', (0,0), (-1,-1), 0),
    ]))
    elements.append(t_header)
    
    elements.append(Spacer(1, 0.05 * inch))
    t_div = Table([[""]], colWidths=[7.5 * inch])
    t_div.setStyle(TableStyle([('LINEBELOW', (0,0), (-1,-1), 1, colors.HexColor('#0f172a')), ('PADDING', (0,0), (-1,-1), 0)]))
    elements.append(t_div)
    elements.append(Spacer(1, 0.2 * inch))

    summary_data = [
        [Paragraph("<b>Key Metrics</b>", style_bold_cell), Paragraph("<b>Value (INR)</b>", style_bold_cell), Paragraph("<b>Form 3CD Clause Mapping Context</b>", style_bold_cell)],
        [Paragraph("Total Ledger Value Reviewed", style_normal), Paragraph(format_pdf_currency(metadata.get('total_turnover', 0)), style_normal), Paragraph("Comprehensive Base Scope", style_normal)],
        [Paragraph("Estimated Disallowance Exposure", style_normal), Paragraph(format_pdf_currency(metadata.get('disallowance_estimate', 0)), style_normal), Paragraph("Chapter IV-D Impact (Clause 21)", style_normal)],
        [Paragraph("Indicative Penalty Exposure (Subject to Proceedings)", style_normal), Paragraph(format_pdf_currency(metadata.get('penalty_exposure', 0)), style_normal), Paragraph("Chapter XXI Exposure (Clause 31)", style_normal)],
    ]
    t_summary = Table(summary_data, colWidths=[2.6*inch, 1.4*inch, 3.5*inch])
    t_summary.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#0f172a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.whitesmoke),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('ALIGN', (1,1), (1,-1), 'RIGHT'),
        ('FONTSIZE', (0,0), (-1,-1), 9),
        ('PADDING', (0,0), (-1,-1), 6),
    ]))
    elements.append(t_summary)
    elements.append(Spacer(1, 0.3 * inch))

    detail_data = [[
        Paragraph("<b>Date</b>", style_bold_cell), 
        Paragraph("<b>Clause Reference</b>", style_bold_cell), 
        Paragraph("<b>Particulars / Account</b>", style_bold_cell), 
        Paragraph("<b>Risk Status</b>", style_bold_cell), 
        Paragraph("<b>Impact</b>", style_bold_cell)
    ]]
    
    for f in findings:
        section_id = str(f.get('section', 'N/A'))
        impact_amt = safe_float(f.get('tax_impact', 0.0))
        display_date = format_iso_to_indian(f.get('voucher_date', 'N/A'))
        is_shielded = (impact_amt == 0.0 and section_id == "SEC_40A3") or bool(f.get('is_6dd_exempt', False))
        excess_val = impact_amt if section_id == "SEC_40A2B" else 0.0

        particulars = str(f.get('party_name') or f.get('ledger_name') or 'General Entry')
        meta = get_statutory_phrasing(section_id, is_shielded=is_shielded, excess_amt=excess_val)
        
        shorthand = STATUTORY_METADATA.get(section_id, {}).get("shorthand", "Clause 21")
        badge_html = get_risk_badge_html(meta['sev'])

        detail_data.append([
            Paragraph(display_date, style_normal),
            Paragraph(shorthand, style_normal),
            Paragraph(particulars, style_normal),
            Paragraph(badge_html, style_normal),
            Paragraph(format_pdf_currency(impact_amt), style_normal)
        ])
        
    t_detail = Table(detail_data, colWidths=[65, 110, 150, 95, 120], repeatRows=1)
    t_detail.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1e293b')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.whitesmoke),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#f1f5f9')),
        ('ALIGN', (4,1), (4,-1), 'RIGHT'),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('PADDING', (0,0), (-1,-1), 6),
    ]))
    elements.append(t_detail)
    elements.append(Spacer(1, 0.4 * inch))

    # Interpretational Limitation Disclaimer Block
    elements.append(Paragraph("<b>Interpretational Limitations</b>", style_bold_cell))
    elements.append(Spacer(1, 0.04 * inch))
    disclaimer_text = (
        "1. Data Source: The observations and quantitative values compiled within this risk review report are dependent entirely upon "
        "the ledger and book files provided by the assessee. No independent secondary vouching has been performed.<br/>"
        "2. Scope Limitation: Exposure items are calculated based on regulatory interpretations applicable as of the date of compilation. "
        "Dynamic adjustment parameters or manual entries modified inside the source data sheet layer will change the final figures.<br/>"
        "3. Final Determination: This analysis is compiled solely to assist in reporting for Form 3CD under Section 44AB of the Income "
        "Tax Act, 1961. It does not replace or constitute a formal judicial or legal assessment. Final audit determination remains the "
        "sole professional prerogative of the signing auditor."
    )
    elements.append(Paragraph(disclaimer_text, style_disclaimer))

    # Mount structural flow elements through the numbering canvas wrapper
    doc.build(elements, canvasmaker=NumberedCanvas)
    buffer.seek(0)
    return buffer


# --- COMPONENT 2: TECHNICAL BRIEFING / EXPLANATORY PDF MEMO ---
def generate_comprehensive_memo_pdf(findings: List[Dict[str, Any]], metadata: Dict[str, Any]) -> io.BytesIO:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=40, bottomMargin=50)
    styles = getSampleStyleSheet()
    
    style_normal = ParagraphStyle('MemoNormal', parent=styles['Normal'], fontName='Helvetica', fontSize=9, leading=13.5, textColor=colors.HexColor('#334155'), spaceAfter=5)
    style_bold_text = ParagraphStyle('MemoBoldText', parent=style_normal, fontName='Helvetica-Bold', textColor=colors.HexColor('#1e293b'))
    
    style_center_title = ParagraphStyle('MemoTitle', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=15, leading=18, alignment=1, textColor=colors.HexColor('#0f172a'))
    style_sub_center = ParagraphStyle('MemoSubTitle', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=9.5, leading=13, alignment=1, textColor=colors.HexColor('#64748b'), spaceAfter=14)
    style_meta = ParagraphStyle('MemoMeta', parent=styles['Normal'], fontName='Helvetica', fontSize=9, leading=13, textColor=colors.HexColor('#475569'))
    style_meta_right = ParagraphStyle('MemoMetaRight', parent=style_meta, alignment=2)
    
    style_section_heading = ParagraphStyle('MemoSecHeading', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=11, leading=15, textColor=colors.HexColor('#0f172a'), spaceBefore=12, spaceAfter=6, keepWithNext=True)
    style_conclusion_heading = ParagraphStyle('MemoConcHeading', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=11, leading=15, textColor=colors.HexColor('#1e3a8a'), spaceBefore=16, spaceAfter=6, keepWithNext=True)
    style_disclaimer = ParagraphStyle('MemoDisclaimer', parent=styles['Normal'], fontName='Helvetica-Oblique', fontSize=7.5, leading=11, textColor=colors.HexColor('#64748b'), spaceAfter=5)

    elements = []

    elements.append(Paragraph("<b>CLAUSE-WISE COMPLIANCE OBSERVATION REPORT</b>", style_center_title))
    elements.append(Paragraph("Supporting Compliance Review for Form 3CD", style_sub_center))
    
    current_year = datetime.now().year
    ay_str = f"{current_year}-{str(current_year + 1)[2:]}"
    
    header_table_data = [
        [Paragraph(f"<b>Assessee Entity:</b> {metadata.get('filename', 'Unknown Corporation')}", style_meta),
         Paragraph(f"<b>Audit Reference ID:</b> {datetime.now().strftime('%Y/%m/%d')}/3CD-TECH", style_meta_right)],
        [Paragraph(f"<b>Assessment Year:</b> {ay_str}", style_meta),
         Paragraph(f"<b>Compilation Date:</b> {datetime.now().strftime('%d-%m-%Y')}", style_meta_right)]
    ]
    t_header = Table(header_table_data, colWidths=[4.3 * inch, 3.2 * inch])
    t_header.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('PADDING', (0,0), (-1,-1), 1),
        ('LEFTPADDING', (0,0), (-1,-1), 0),
        ('RIGHTPADDING', (0,0), (-1,-1), 0),
    ]))
    elements.append(t_header)
    
    elements.append(Spacer(1, 0.05 * inch))
    t_line = Table([[""]], colWidths=[7.5 * inch])
    t_line.setStyle(TableStyle([('LINEBELOW', (0,0), (-1,-1), 1, colors.HexColor('#0f172a')), ('PADDING', (0,0), (-1,-1), 0)]))
    elements.append(t_line)
    elements.append(Spacer(1, 0.15 * inch))

    # Executive Overview Summary Panel Block
    elements.append(Paragraph("<b>I. EXECUTIVE FINANCIAL IMPACT OVERVIEW</b>", style_section_heading))
    summary_card_data = [
        [Paragraph("<b>Key Metrics</b>", style_bold_text), Paragraph("<b>Quantified Value</b>", style_bold_text), Paragraph("<b>Form 3CD Statutory Disclosure Target</b>", style_bold_text)],
        [Paragraph("Total Aggregated Ledger Value Reviewed", style_normal), Paragraph(format_pdf_currency(metadata.get('total_turnover', 0)), style_normal), Paragraph("Comprehensive Audit Base Scope", style_normal)],
        [Paragraph("Proposed Income Add-backs / Disallowances", style_normal), Paragraph(format_pdf_currency(metadata.get('disallowance_estimate', 0)), style_normal), Paragraph("Chapter IV-D Assessment Impact (Clause 21)", style_normal)],
        [Paragraph("Indicative Penalty Exposure (Subject to Proceedings)", style_normal), Paragraph(format_pdf_currency(metadata.get('penalty_exposure', 0)), style_normal), Paragraph("Chapter XXI Structural Penal Liability (Clause 31)", style_normal)]
    ]
    t_summary = Table(summary_card_data, colWidths=[2.6 * inch, 1.4 * inch, 3.5 * inch])
    t_summary.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#0f172a')),
        ('TEXTCOLOR', (0,0), (-1,0), colors.whitesmoke),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
        ('ALIGN', (1,1), (1,-1), 'RIGHT'),
        ('FONTSIZE', (0,0), (-1,-1), 9),
        ('PADDING', (0,0), (-1,-1), 5),
    ]))
    elements.append(t_summary)

    # Clause-Wise Observations Section Block
    elements.append(Paragraph("<b>II. STATUTORY COMPLIANCE EXCEPTIONS ANALYSIS</b>", style_section_heading))
    found_sections = {str(f.get('section', '')) for f in findings}
    
    for sec_code, blueprint in STATUTORY_METADATA.items():
        if sec_code in found_sections:
            sec_instances = [f for f in findings if str(f.get('section', '')) == sec_code]
            
            total_cases = len(sec_instances)
            total_sum = sum(safe_float(inst.get('tax_impact', 0)) for inst in sec_instances)
            
            elements.append(Paragraph(f"<b>{blueprint['title']}</b>", style_section_heading))
            elements.append(Paragraph(blueprint['desc'], style_normal))
            
            # Local segment parameters summary grid
            summary_box_data = [
                [Paragraph("Cases Identified", style_bold_text), Paragraph(str(total_cases), style_normal)],
                [Paragraph("Aggregate Exposure", style_bold_text), Paragraph(format_pdf_currency(total_sum), style_normal)]
            ]
            t_box = Table(summary_box_data, colWidths=[1.8 * inch, 5.7 * inch])
            t_box.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (0,-1), colors.HexColor('#f8fafc')),
                ('LINEBELOW', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
                ('PADDING', (0,0), (-1,-1), 3),
            ]))
            elements.append(t_box)
            elements.append(Spacer(1, 0.05 * inch))
            
            inst_data = [[
                Paragraph("<b>Date</b>", style_bold_text), 
                Paragraph("<b>Account Particulars</b>", style_bold_text), 
                Paragraph("<b>Voucher Base</b>", style_bold_text), 
                Paragraph("<b>Tax Impact</b>", style_bold_text)
            ]]
            for inst in sec_instances:
                inst_data.append([
                    Paragraph(format_iso_to_indian(inst.get('voucher_date', '')), style_normal),
                    Paragraph(str(inst.get('party_name') or inst.get('ledger_name') or 'General Entry'), style_normal),
                    Paragraph(format_pdf_currency(safe_float(inst.get('amount', 0))), style_normal),
                    Paragraph(format_pdf_currency(safe_float(inst.get('tax_impact', 0))), style_normal)
                ])
                
            t_inst = Table(inst_data, colWidths=[1.1 * inch, 3.2 * inch, 1.6 * inch, 1.6 * inch])
            t_inst.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#f8fafc')),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#e2e8f0')),
                ('ALIGN', (2,1), (-1,-1), 'RIGHT'),
                ('FONTSIZE', (0,0), (-1,-1), 8.5),
                ('PADDING', (0,0), (-1,-1), 4),
            ]))
            elements.append(t_inst)
            elements.append(Spacer(1, 0.08 * inch))

    # Actionable Advisory Closing Matrix
    elements.append(Paragraph("<b>III. ACTIONABLE CLOSING RECOMMENDATIONS</b>", style_section_heading))
    adv_data = [[
        Paragraph("<b>Clause</b>", style_bold_text),
        Paragraph("<b>Identified Context</b>", style_bold_text),
        Paragraph("<b>Recommendation Brief</b>", style_bold_text),
        Paragraph("<b>Priority</b>", style_bold_text)
    ]]
    for sec_code in found_sections:
        if sec_code in STATUTORY_METADATA:
            bp = STATUTORY_METADATA[sec_code]
            adv_data.append([
                Paragraph(bp['clause'], style_normal),
                Paragraph(bp['name'], style_normal),
                Paragraph(bp['rec'], style_normal),
                Paragraph(bp['priority'], style_normal)
            ])
    t_adv = Table(adv_data, colWidths=[1.1 * inch, 1.6 * inch, 3.5 * inch, 1.3 * inch])
    t_adv.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#f1f5f9')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1')),
        ('PADDING', (0,0), (-1,-1), 5),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ]))
    elements.append(t_adv)
    elements.append(Spacer(1, 0.15 * inch))
    
    # 🚀 STRATEGIC UPGRADE: EXECUTIVE CONCLUSION STATEMENT
    elements.append(Paragraph("<b>IV. OVERALL CONCLUSION & AUDIT STATEMENT</b>", style_conclusion_heading))
    conclusion_text = (
        "Based on the ledger records reviewed, the following areas require management review prior to finalization "
        "of Form 3CD disclosures:<br/>"
        "• TDS compliance defaults and corresponding cut-off deposit timelines.<br/>"
        "• High-value cash transactions exceeding statutory thresholds.<br/>"
        "• Related party payment justification metrics and market valuation base files.<br/>"
        "• Cash loan, deposit, and advance realization compliance trails.<br/><br/>"
        "Final reporting treatment should be validated with supporting documentation and management representation."
    )
    elements.append(Paragraph(conclusion_text, style_normal))
    elements.append(Spacer(1, 0.2 * inch))
    
    # Interpretational Limitations
    elements.append(Paragraph("<b>Interpretational Limitations</b>", style_section_heading))
    disclaimers = [
        "1. Data Source: This analysis is compiled based exclusively on the books and ledger data provided by the assessee.",
        "2. Scope Limitation: Risk determinations reflect applicable interpretation configurations as of the processing compilation date. Adjustments to structural data mapping or safe harbor documentation changes the outcomes.",
        "3. Professional Limitation: Report metrics serve to simplify Form 3CD preparation parameters under Section 44AB and do not represent absolute guarantees against alternative evaluations by the tax authorities."
    ]
    for d in disclaimers:
        elements.append(Paragraph(d, style_disclaimer))

    doc.build(elements, canvasmaker=NumberedCanvas)
    buffer.seek(0)
    return buffer


# --- COMPONENT 3: LIVE RE-ROUTED CONTROLLERS ---
@router.post("/pdf")
async def export_pdf(payload: dict):
    try:
        file = generate_pdf_report(payload.get("findings_data", []), payload.get("metadata_data", {}))
        raw_filename = payload.get("metadata_data", {}).get("filename", "Audit_Report")
        base_name = os.path.splitext(raw_filename)[0]
        return StreamingResponse(file, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename={base_name}.pdf"})
    except Exception as e:
        logger.error(f"PDF Export Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/pdf-memo")
async def export_comprehensive_memo(payload: dict):
    try:
        file = generate_comprehensive_memo_pdf(payload.get("findings_data", []), payload.get("metadata_data", {}))
        raw_filename = payload.get("metadata_data", {}).get("filename", "Audit_Report")
        base_name = os.path.splitext(raw_filename)[0]
        return StreamingResponse(file, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename={base_name}_Statutory_Explanation.pdf"})
    except Exception as e:
        logger.error(f"Memo Export Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/excel")
async def export_excel(payload: dict):
    try:
        findings = payload.get("findings_data", [])
        if isinstance(findings, tuple):
            findings = findings[0]
            
        metadata = payload.get("metadata_data", {})
        
        flattened_data = []
        for f in findings:
            section_id = str(f.get('section', 'N/A'))
            impact_amt = safe_float(f.get('tax_impact', 0.0))
            base_amt = safe_float(f.get('amount', 0.0))
            display_date = format_iso_to_indian(f.get('voucher_date', 'N/A'))
            is_shielded = (impact_amt == 0.0 and section_id == "SEC_40A3") or bool(f.get('is_6dd_exempt', False))
            excess_val = impact_amt if section_id == "SEC_40A2B" else 0.0
            
            meta = get_statutory_phrasing(section_id, is_shielded=is_shielded, excess_amt=excess_val)
            custom_reason = f.get('statutory_reasoning') or meta['text']

            flattened_data.append({
                "Date": display_date,
                "Clause Reference": STATUTORY_METADATA.get(section_id, {}).get("clause", "Clause 21"),
                "Statutory Section": shorthand.get(section_id, section_id.replace('SEC_', 'Sec ')),
                "Particulars / Account Description": f.get('party_name') or f.get('ledger_name') or 'General Entry',
                "Voucher Amount (INR)": base_amt,
                "Tax Impact (INR)": impact_amt,
                "Risk Status": meta['sev'],
                "Audit Observation Reasoning Summary": custom_reason
            })

        df = pd.DataFrame(flattened_data)
        output = io.BytesIO()
        
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='Form 3CD Exceptions', index=False, startrow=4)
            worksheet = writer.sheets['Form 3CD Exceptions']
            worksheet.views.sheetView[0].showGridLines = True
            
            header_fill = PatternFill(start_color='1E293B', end_color='1E293B', fill_type='solid')
            header_font = Font(name='Arial', size=10, bold=True, color='FFFFFF')
            data_font = Font(name='Arial', size=9.5)
            
            worksheet['A1'] = "FORM 3CD RISK REVIEW SUMMARY — WORKING PAPERS"
            worksheet['A1'].font = Font(name='Arial', size=13, bold=True, color='0F172A')
            worksheet['A2'] = f"Entity: {metadata.get('filename', 'Unknown Assessee')}  |  AY: {datetime.now().year}-{str(datetime.now().year+1)[2:]}"
            worksheet['A2'].font = Font(name='Arial', size=9.5, bold=True, color='64748B')
            
            for col_num in range(1, len(df.columns) + 1):
                cell = worksheet.cell(row=5, column=col_num)
                cell.fill = header_fill
                cell.font = header_font
                cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
            
            thin_border = Border(
                left=Side(style='thin', color='CBD5E1'), right=Side(style='thin', color='CBD5E1'),
                top=Side(style='thin', color='CBD5E1'), bottom=Side(style='thin', color='CBD5E1')
            )
            
            for row in range(6, worksheet.max_row + 1):
                for col in range(1, worksheet.max_column + 1):
                    cell = worksheet.cell(row=row, column=col)
                    cell.font = data_font
                    cell.border = thin_border
                    cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
                    
                    if col in [5, 6]: 
                        cell.number_format = get_excel_currency_mask()
            
            for col in worksheet.columns:
                max_len = 0
                col_letter = get_column_letter(col[0].column)
                for cell in col:
                    if cell.row > 3 and cell.value:
                        max_len = max(max_len, len(str(cell.value)))
                worksheet.column_dimensions[col_letter].width = max(max_len + 4, 12)
                
            worksheet.column_dimensions['D'].width = 25
            worksheet.column_dimensions['H'].width = 42

        output.seek(0)
        raw_filename = metadata.get("filename", "Audit_Working_Papers")
        base_name = os.path.splitext(raw_filename)[0]
        return StreamingResponse(output, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers={"Content-Disposition": f"attachment; filename={base_name}.xlsx"})
    except Exception as e:
        logger.error(f"Excel Export Failure: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# Shorthand mapping blueprint reference
shorthand = {k: v["shorthand"] for k, v in STATUTORY_METADATA.items()}