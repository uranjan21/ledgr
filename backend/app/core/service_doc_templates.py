"""
Canonical document requirement templates for Indian CA services.

Structure:
  SERVICE_DOC_TEMPLATES[service_type][frequency] → list of doc dicts

Each doc dict:
  doc_type    : str  — machine key, matches DocumentChecklist.doc_type
  label       : str  — human label shown in UI and reminders
  required    : bool — required (True) vs optional / if-applicable (False)
  description : str  — tooltip / context shown during onboarding

Frequencies used per service:
  gst    → monthly | quarterly | annually
  tds    → quarterly | annually
  itr    → annually
  roc    → annually
  audit  → annually
"""

from typing import TypedDict


class DocTemplate(TypedDict):
    doc_type: str
    label: str
    required: bool
    description: str


SERVICE_DOC_TEMPLATES: dict[str, dict[str, list[DocTemplate]]] = {
    "gst": {
        "label": "GST Filing",
        "monthly": [
            {"doc_type": "sales_register",       "label": "Sales Register",              "required": True,  "description": "Month-wise outward supply register (GSTR-1 source)"},
            {"doc_type": "purchase_register",     "label": "Purchase Register",           "required": True,  "description": "Month-wise inward supply / purchase register (ITC source)"},
            {"doc_type": "bank_statement",        "label": "Bank Statement",              "required": True,  "description": "All operative bank accounts for the month"},
            {"doc_type": "gstr2a_2b",             "label": "GSTR-2A / 2B",               "required": True,  "description": "Auto-drafted ITC statement downloaded from GST portal"},
            {"doc_type": "eway_bills",            "label": "E-way Bills",                "required": False, "description": "If outward or inward movement of goods above ₹50,000"},
            {"doc_type": "credit_debit_notes",    "label": "Credit / Debit Notes",       "required": False, "description": "If any CDNs issued or received during the month"},
            {"doc_type": "cash_book",             "label": "Cash Book",                  "required": False, "description": "Required if significant cash transactions exist"},
        ],
        "quarterly": [
            {"doc_type": "sales_register",        "label": "Sales Register",             "required": True,  "description": "Quarter-wise outward supply register (3 months combined)"},
            {"doc_type": "purchase_register",     "label": "Purchase Register",          "required": True,  "description": "Quarter-wise inward supply register"},
            {"doc_type": "bank_statement",        "label": "Bank Statement (3 months)",  "required": True,  "description": "All bank accounts for all 3 months of the quarter"},
            {"doc_type": "gstr2a_2b",             "label": "GSTR-2A / 2B (Quarterly)",  "required": True,  "description": "Quarterly ITC statement from GST portal"},
            {"doc_type": "eway_bills",            "label": "E-way Bills",               "required": False, "description": "If goods movement above threshold during quarter"},
            {"doc_type": "credit_debit_notes",    "label": "Credit / Debit Notes",      "required": False, "description": "All CDNs for the quarter"},
        ],
        "annually": [
            {"doc_type": "gstr9_workings",        "label": "GSTR-9 Annual Return Workings",        "required": True,  "description": "Reconciliation workings for annual GST return"},
            {"doc_type": "annual_sales_register", "label": "Annual Sales Register",                "required": True,  "description": "Full year outward supply register"},
            {"doc_type": "annual_purchase_register", "label": "Annual Purchase Register",          "required": True,  "description": "Full year inward supply register"},
            {"doc_type": "gstr9c_reconciliation", "label": "GSTR-9C Reconciliation Statement",     "required": False, "description": "Required if turnover > ₹5 Cr — self-certified reconciliation"},
            {"doc_type": "bank_statement_fy",     "label": "Bank Statement (Full Year)",           "required": True,  "description": "All bank accounts for the full financial year"},
        ],
    },

    "tds": {
        "label": "TDS / TCS Returns",
        "quarterly": [
            {"doc_type": "salary_details_24q",    "label": "Salary Details (Form 24Q)",            "required": True,  "description": "Salary, allowances, deductions for each employee"},
            {"doc_type": "vendor_payments_26q",   "label": "Vendor / Non-salary Payments (26Q)",   "required": True,  "description": "Payments to contractors, professionals, rent, etc."},
            {"doc_type": "tds_challans",          "label": "TDS Payment Challans (OLTAS)",         "required": True,  "description": "Bank challans / OLTAS receipts for TDS deposited"},
            {"doc_type": "bank_statement",        "label": "Bank Statement",                       "required": True,  "description": "For cross-verification of TDS payments"},
            {"doc_type": "rent_details_194i",     "label": "Rent Payment Details (194-I)",         "required": False, "description": "If rent paid above threshold to any party"},
            {"doc_type": "professional_fees_194j","label": "Professional Fees Payments (194J)",    "required": False, "description": "Payments to professionals / technical services"},
            {"doc_type": "interest_194a",         "label": "Interest Payments (194A)",             "required": False, "description": "If interest paid on loans / fixed deposits"},
        ],
        "annually": [
            {"doc_type": "form_16_workings",      "label": "Form 16 Workings (Salary employees)",  "required": True,  "description": "Annual salary tax working for each employee"},
            {"doc_type": "form_16a_workings",     "label": "Form 16A Workings (Non-salary)",       "required": True,  "description": "Certificate of TDS for non-salary payments"},
            {"doc_type": "annual_tds_summary",    "label": "Annual TDS Summary",                  "required": True,  "description": "Consolidated summary of all TDS for the year"},
        ],
    },

    "itr": {
        "label": "Income Tax Return",
        "annually": [
            {"doc_type": "form_26as_ais",         "label": "Form 26AS / AIS / TIS",               "required": True,  "description": "Tax credit and income statement from income tax portal"},
            {"doc_type": "pan_card",              "label": "PAN Card Copy",                        "required": True,  "description": "Self-attested PAN card copy"},
            {"doc_type": "aadhaar_card",          "label": "Aadhaar Card Copy",                   "required": True,  "description": "Self-attested Aadhaar copy"},
            {"doc_type": "bank_statement",        "label": "Bank Statement (all accounts)",        "required": True,  "description": "All operative accounts for the full financial year"},
            {"doc_type": "form_16",               "label": "Form 16 / Salary Certificate",         "required": False, "description": "For salaried individuals — issued by employer"},
            {"doc_type": "profit_loss",           "label": "Profit & Loss Statement",              "required": False, "description": "For business / professional income"},
            {"doc_type": "balance_sheet",         "label": "Balance Sheet",                        "required": False, "description": "For business income (mandatory above ₹1 Cr turnover)"},
            {"doc_type": "capital_gains_stmt",    "label": "Capital Gains Statement",              "required": False, "description": "For sale of shares, MFs, property, or other assets"},
            {"doc_type": "investment_proof_80c",  "label": "Investment / Deduction Proofs (80C/80D/80G)", "required": False, "description": "LIC, PPF, ELSS, mediclaim, donations etc."},
            {"doc_type": "hra_rent_receipt",      "label": "Rent Receipts / HRA Proof",           "required": False, "description": "For claiming HRA exemption"},
            {"doc_type": "home_loan_certificate", "label": "Home Loan Interest Certificate",       "required": False, "description": "Issued by lender — for 24(b) deduction"},
            {"doc_type": "foreign_income_dtaa",   "label": "Foreign Income / DTAA Details",       "required": False, "description": "For NRIs or those with foreign assets / income"},
        ],
    },

    "roc": {
        "label": "ROC / MCA Filings",
        "annually": [
            {"doc_type": "board_minutes",         "label": "Board Meeting Minutes",                "required": True,  "description": "All board meeting resolutions for the year"},
            {"doc_type": "agm_minutes",           "label": "AGM / EGM Minutes",                   "required": True,  "description": "Annual General Meeting minutes and attendance"},
            {"doc_type": "audited_financials",    "label": "Audited Financial Statements",         "required": True,  "description": "P&L, Balance Sheet, Cash Flow — signed by auditor"},
            {"doc_type": "directors_report",      "label": "Directors' Report",                   "required": True,  "description": "Board's report as required under Companies Act"},
            {"doc_type": "statutory_registers",   "label": "Statutory Registers",                 "required": True,  "description": "MGT-1 (members), MBP-1 (directors' interests) etc."},
            {"doc_type": "din_dsc_directors",     "label": "DIN / DSC Details of All Directors",  "required": True,  "description": "Valid DIN and DSC for each director who will sign"},
            {"doc_type": "share_register",        "label": "Share Register & Certificates",       "required": False, "description": "Register of members and any share transfer details"},
        ],
    },

    "audit": {
        "label": "Tax Audit",
        "annually": [
            {"doc_type": "profit_loss",           "label": "Profit & Loss Statement",             "required": True,  "description": "Audited / draft P&L for the year"},
            {"doc_type": "balance_sheet",         "label": "Balance Sheet",                       "required": True,  "description": "Audited / draft Balance Sheet"},
            {"doc_type": "bank_statement",        "label": "Bank Statement (all accounts)",       "required": True,  "description": "All bank accounts — full year"},
            {"doc_type": "cash_book",             "label": "Cash Book",                           "required": True,  "description": "Day-wise cash inflow / outflow register"},
            {"doc_type": "sales_register",        "label": "Sales Register",                      "required": True,  "description": "Full year outward supply / sales register"},
            {"doc_type": "purchase_register",     "label": "Purchase Register",                   "required": True,  "description": "Full year purchase / expense register"},
            {"doc_type": "debtors_creditors_list","label": "Debtors / Creditors List",            "required": True,  "description": "Year-end outstanding debtors and creditors"},
            {"doc_type": "fixed_asset_register",  "label": "Fixed Asset Register",                "required": True,  "description": "Block-wise asset schedule with depreciation"},
            {"doc_type": "form_3ca_3cb_workings", "label": "Form 3CA / 3CB Working Papers",      "required": True,  "description": "Audit working papers for tax audit report"},
            {"doc_type": "loan_details",          "label": "Loan Details (all lenders)",          "required": False, "description": "Loan agreements and outstanding balances"},
            {"doc_type": "stock_statement",       "label": "Stock / Inventory Statement",         "required": False, "description": "If trading / manufacturing business"},
        ],
    },
}


def get_docs_for_client(
    gst_applicable: bool = False,
    gst_frequency: str | None = None,
    tds_applicable: bool = False,
    itr_type: str | None = None,
    roc_applicable: bool = False,
    audit_applicable: bool = False,
) -> list[dict]:
    """
    Return the full flat list of applicable doc templates for a client based on
    their compliance profile. Each item includes service_type and frequency so
    it can be stored on DocumentChecklist rows.
    """
    results: list[dict] = []

    if gst_applicable and gst_frequency:
        freq = gst_frequency.replace("ly", "").replace("annual", "annually")
        # normalise: monthly / quarterly / annually
        freq_key = {"month": "monthly", "quarter": "quarterly", "annual": "annually"}.get(freq, freq)
        for doc in SERVICE_DOC_TEMPLATES["gst"].get(freq_key, []):
            results.append({**doc, "service_type": "gst", "frequency": freq_key})

    if tds_applicable:
        for doc in SERVICE_DOC_TEMPLATES["tds"]["quarterly"]:
            results.append({**doc, "service_type": "tds", "frequency": "quarterly"})

    if itr_type:
        for doc in SERVICE_DOC_TEMPLATES["itr"]["annually"]:
            results.append({**doc, "service_type": "itr", "frequency": "annually"})

    if roc_applicable:
        for doc in SERVICE_DOC_TEMPLATES["roc"]["annually"]:
            results.append({**doc, "service_type": "roc", "frequency": "annually"})

    if audit_applicable:
        for doc in SERVICE_DOC_TEMPLATES["audit"]["annually"]:
            results.append({**doc, "service_type": "audit", "frequency": "annually"})

    return results
