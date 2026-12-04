import random
from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.security import hash_password
from app.models.audit_log import AuditLog
from app.models.automation_rule import AutomationRule
from app.models.client import Client
from app.models.client_credential import ClientCredential
from app.models.communication_log import CommunicationLog
from app.models.compliance import ComplianceProfile
from app.models.cycle_document_link import CycleDocumentLink
from app.models.document import Document
from app.models.document_checklist import DocumentChecklist
from app.models.firm import Firm
from app.models.gst_filing import GSTFilingCycle
from app.models.invoice import Invoice
from app.models.note import Note
from app.models.office import Office
from app.models.project import Project
from app.models.recurring_billing import RecurringBilling
from app.models.reminder_config import ReminderConfig
from app.models.reminder_template import ReminderTemplate
from app.models.salary import SalaryRecord
from app.models.task import Task
from app.models.task_template import TaskTemplate
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.models.compliance import ComplianceEvent
from app.services.deadline_engine import generate_deadlines_for_client

DEMO_EMAIL = "demo@ledgr.in"
DEMO_PASSWORD = "demo1234"


def _utc(days_ago: int = 0, hours_ago: int = 0) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=days_ago, hours=hours_ago)


def _rd(lo: int, hi: int) -> int:
    return random.randint(lo, hi)


# Realistic AI-extracted field sets per document class — powers the
# "Extracted data" view in the Document workspace details dialog.
def _extracted_for(doc_class: str, client_name: str, period: str) -> dict:
    table = {
        "sales_register": {
            "Total Invoices": str(_rd(80, 240)), "Taxable Value": f"₹{_rd(8, 22)},{_rd(10,99)},{_rd(100,999)}",
            "CGST": f"₹{_rd(40,95)},{_rd(100,999)}", "SGST": f"₹{_rd(40,95)},{_rd(100,999)}", "IGST": "₹0",
            "Period": period,
        },
        "purchase_register": {
            "Total Bills": str(_rd(40, 160)), "Taxable Value": f"₹{_rd(5, 18)},{_rd(10,99)},{_rd(100,999)}",
            "Input CGST": f"₹{_rd(20,70)},{_rd(100,999)}", "Input SGST": f"₹{_rd(20,70)},{_rd(100,999)}",
            "Period": period,
        },
        "bank_statement": {
            "Account No": f"XXXX{_rd(1000,9999)}", "Opening Balance": f"₹{_rd(2,9)},{_rd(10,99)},{_rd(100,999)}",
            "Closing Balance": f"₹{_rd(2,9)},{_rd(10,99)},{_rd(100,999)}", "Credits": str(_rd(20,90)),
            "Debits": str(_rd(20,120)), "Period": period,
        },
        "gstr2a": {
            "Suppliers": str(_rd(15, 60)), "ITC Available": f"₹{_rd(1,6)},{_rd(10,99)},{_rd(100,999)}",
            "Mismatched": str(_rd(0, 4)), "Period": period,
        },
        "eway_bill": {"Total Bills": str(_rd(10, 50)), "Value": f"₹{_rd(3,15)},{_rd(10,99)},{_rd(100,999)}", "Period": period},
        "credit_note": {"Note No": f"CN{_rd(100,999)}", "Value": f"₹{_rd(10,99)},{_rd(100,999)}", "GST Reversed": f"₹{_rd(1,9)},{_rd(100,999)}"},
        "itc_workings": {"Eligible ITC": f"₹{_rd(1,5)},{_rd(10,99)},{_rd(100,999)}", "Ineligible ITC": f"₹{_rd(10,99)},{_rd(100,999)}", "Net Claimed": f"₹{_rd(1,5)},{_rd(10,99)},{_rd(100,999)}"},
        "tds_certificate": {"Form": "16A", "TDS Deducted": f"₹{_rd(10,99)},{_rd(100,999)}", "Section": "194J", "Quarter": "Q1"},
    }
    return table.get(doc_class, {"Document": doc_class.replace("_", " ").title(), "Client": client_name, "Period": period})


# doc_type → (service_type, frequency) for the onboarding document checklist.
CHECKLIST_SERVICE_MAP = {
    "form_16": ("itr", "annually"),
    "bank_statement": ("gst", "monthly"),
    "pan_card": ("itr", "annually"),
    "investment_proof": ("itr", "annually"),
    "rent_receipt": ("itr", "annually"),
    "loan_statement": ("itr", "annually"),
    "gst_returns": ("gst", "monthly"),
    "balance_sheet": ("audit", "annually"),
}


async def seed_demo_data(session: AsyncSession) -> dict:
    existing = await session.execute(select(User).where(User.email == DEMO_EMAIL))
    if existing.scalar_one_or_none():
        return {"status": "already_seeded"}

    today = date.today()

    # ── Firm & Users ─────────────────────────────────────────────────────────
    firm = Firm(
        name="Sharma & Associates",
        ca_name="CA Rajesh Sharma",
        membership_no="123456",
        gstin="29AABCS1234A1Z5",
        address="101 MG Road, Bengaluru 560001",
        upi_id="sharma.associates@okaxis",
        phone="+91 80 4123 5678",
    )
    session.add(firm)
    await session.flush()

    owner = User(firm_id=firm.id, name="CA Rajesh Sharma", email=DEMO_EMAIL, role="owner", password_hash=hash_password(DEMO_PASSWORD))
    staff1 = User(firm_id=firm.id, name="Priya Mehta", email="priya@ledgr.in", role="staff", password_hash=hash_password("staff1234"))
    staff2 = User(firm_id=firm.id, name="Amit Verma", email="amit@ledgr.in", role="maintainer", password_hash=hash_password("amit1234"))
    session.add_all([owner, staff1, staff2])
    await session.flush()

    # ── Offices / Branches ────────────────────────────────────────────────────
    office_hq = Office(
        firm_id=firm.id,
        name="Sharma & Associates — HQ",
        address="101 MG Road, Bengaluru 560001",
        city="Bengaluru",
        phone="9876543200",
        gstin="29AABCS1234A1Z5",
        is_primary=True,
    )
    office_branch = Office(
        firm_id=firm.id,
        name="Whitefield Branch",
        address="42 Prestige Tech Park, Whitefield, Bengaluru 560066",
        city="Bengaluru",
        phone="9876543201",
        gstin=None,
        is_primary=False,
    )
    office_mysore = Office(
        firm_id=firm.id,
        name="Mysore Liaison Office",
        address="18 Sayyaji Rao Road, Mysore 570001",
        city="Mysore",
        phone="9876543202",
        gstin=None,
        is_primary=False,
    )
    session.add_all([office_hq, office_branch, office_mysore])
    await session.flush()

    # ── Clients (12 diverse clients) ─────────────────────────────────────────
    clients_data = [
        {
            "name": "Sharma Traders", "client_type": "proprietorship",
            "pan": "ABCPS1234A", "gstin": "29ABCPS1234A1Z1",
            "email": "sharma.traders@example.com", "phone": "9876543210", "mobile": "9876543210",
            "gst_frequency": "monthly", "priority": "high",
            "preferred_communication_channel": "whatsapp", "communication_notes": "Responds quickly on WhatsApp. Best time: 10 AM - 1 PM.",
            "billing_amount": 3000, "billing_frequency": "monthly",
            "portal_credential": {"username": "sharma_gst_user", "password": "TraderName+2026"},
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": False, "itr_type": "non_audited", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Gupta Technologies Pvt Ltd", "client_type": "pvt_ltd",
            "pan": "AABCG5678B", "gstin": "29AABCG5678B1Z2", "cin": "U72200KA2020PTC123456",
            "email": "accounts@guptatech.in", "phone": "9876543211", "mobile": "9876543211",
            "gst_frequency": "monthly", "priority": "high",
            "preferred_communication_channel": "email", "communication_notes": "Large client. CC accounts@guptatech.in on all mails. CA handles directly.",
            "billing_amount": 15000, "billing_frequency": "monthly",
            "portal_credential": {"username": "gupta_gst", "password": "GuptaTech+FY26"},
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "audited", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Patel & Sons LLP", "client_type": "llp",
            "pan": "AABFP9012C", "gstin": "29AABFP9012C1Z3", "cin": "AAB-1234",
            "email": "patel.llp@example.com", "phone": "9876543212", "mobile": "9876543212",
            "gst_frequency": "monthly", "priority": "medium",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 8000, "billing_frequency": "monthly",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "audited", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Ananya Singh", "client_type": "individual",
            "pan": "BKAPS5678D",
            "email": "ananya.singh@example.com", "phone": "9876543213", "mobile": "9876543213",
            "gst_frequency": None, "priority": "low",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 2500, "billing_frequency": "annually",
            "cp": {"gst_applicable": False, "tds_applicable": False, "itr_type": "salaried", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Krishna Enterprises", "client_type": "partnership",
            "pan": "AABFK3456E", "gstin": "29AABFK3456E1Z5",
            "email": "krishna.ent@example.com", "phone": "9876543214", "mobile": "9876543214",
            "gst_frequency": "quarterly", "priority": "medium",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 5000, "billing_frequency": "quarterly",
            "cp": {"gst_applicable": True, "gst_scheme": "composition", "tds_applicable": True, "itr_type": "non_audited", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Lakshmi Trust", "client_type": "trust",
            "pan": "AADTL7890F",
            "email": "lakshmi.trust@example.com", "phone": "9876543215", "mobile": "9876543215",
            "gst_frequency": None, "priority": "medium",
            "preferred_communication_channel": "email", "communication_notes": "Trustee Mr. Ramesh prefers formal email communication.",
            "billing_amount": 10000, "billing_frequency": "annually",
            "cp": {"gst_applicable": False, "tds_applicable": True, "itr_type": "audited", "roc_applicable": False, "audit_applicable": True},
        },
        {
            "name": "Ravi Constructions Pvt Ltd", "client_type": "pvt_ltd",
            "pan": "AABCR2345G", "gstin": "29AABCR2345G1Z6", "cin": "U45200KA2019PTC987654",
            "email": "ravi.const@example.com", "phone": "9876543216", "mobile": "9876543216",
            "gst_frequency": "monthly", "priority": "high",
            "preferred_communication_channel": "phone", "communication_notes": "Owner prefers phone calls. Always call before 6 PM.",
            "billing_amount": 12000, "billing_frequency": "monthly",
            "portal_credential": {"username": "ravi_const_gst", "password": "RaviConst2026"},
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "audited", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Meera Boutique", "client_type": "proprietorship",
            "pan": "BKBPM6789H", "gstin": "29BKBPM6789H1Z7",
            "email": "meera.boutique@example.com", "phone": "9876543217", "mobile": "9876543217",
            "gst_frequency": "quarterly", "priority": "low",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 2000, "billing_frequency": "quarterly",
            "cp": {"gst_applicable": True, "gst_scheme": "qrmp", "tds_applicable": False, "itr_type": "non_audited", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Sunrise Pharma Ltd", "client_type": "pvt_ltd",
            "pan": "AABCS9876J", "gstin": "29AABCS9876J1Z8", "cin": "U24200KA2015PTC654321",
            "email": "finance@sunrisepharma.in", "phone": "9876543218", "mobile": "9876543218",
            "gst_frequency": "monthly", "priority": "high",
            "preferred_communication_channel": "email", "communication_notes": "CFO Mr. Desai handles all tax matters. CC cfo@sunrisepharma.in",
            "billing_amount": 20000, "billing_frequency": "monthly",
            "portal_credential": {"username": "sunrise_gst_main", "password": "SunrisePharma+2026"},
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "audited", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Deepak Jewellers", "client_type": "proprietorship",
            "pan": "BKAPD4321K", "gstin": "29BKAPD4321K1Z9",
            "email": "deepak.jewellers@example.com", "phone": "9876543219", "mobile": "9876543219",
            "gst_frequency": "monthly", "priority": "medium",
            "preferred_communication_channel": "whatsapp", "communication_notes": "Slow to respond. Often needs 2-3 follow-ups.",
            "billing_amount": 4000, "billing_frequency": "monthly",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": False, "itr_type": "non_audited", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Neha Agarwal", "client_type": "individual",
            "pan": "BKAPA8765L",
            "email": "neha.agarwal@example.com", "phone": "9876543220", "mobile": "9876543220",
            "gst_frequency": None, "priority": "low",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 3000, "billing_frequency": "annually",
            "cp": {"gst_applicable": False, "tds_applicable": False, "itr_type": "non_audited", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "TechnoServe Solutions", "client_type": "pvt_ltd",
            "pan": "AABCT6543M", "gstin": "29AABCT6543M1Z0", "cin": "U74999KA2022PTC111222",
            "email": "admin@technoserve.in", "phone": "9876543221", "mobile": "9876543221",
            "gst_frequency": "monthly", "priority": "medium",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 7000, "billing_frequency": "monthly",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "audited", "roc_applicable": True, "audit_applicable": False},
        },
    ]

    client_objs: list[Client] = []
    for i, cd in enumerate(clients_data):
        cp_data = cd.pop("cp")
        portal_credential = cd.pop("portal_credential", None)
        assigned = owner.id if i % 3 == 0 else (staff1.id if i % 3 == 1 else staff2.id)
        client = Client(
            firm_id=firm.id, status="active",
            onboarded_on=today - timedelta(days=180 + i * 15),
            assigned_user_id=assigned,
            **cd,
        )
        session.add(client)
        await session.flush()
        client_objs.append(client)

        cp = ComplianceProfile(client_id=client.id, **cp_data)
        session.add(cp)

        if portal_credential:
            from app.core.crypto import encrypt_secret
            session.add(ClientCredential(
                firm_id=firm.id, client_id=client.id, label="GST Portal",
                username=portal_credential["username"],
                password_encrypted=encrypt_secret(portal_credential["password"]),
            ))

        timeline = TimelineEntry(firm_id=firm.id, client_id=client.id, entry_type="system", summary=f"Client '{client.name}' onboarded")
        session.add(timeline)

    await session.commit()

    # Generate compliance deadlines
    for c in client_objs:
        await generate_deadlines_for_client(c.id, firm.id, session)

    await _settle_historic_deadlines(firm.id, session)

    # ── Projects ──────────────────────────────────────────────────────────────
    project_gst = Project(
        firm_id=firm.id,
        name="GST FY 2025-26",
        description="Monthly GSTR-3B & GSTR-1 filings for all GST-registered clients for the financial year 2025-26.",
        color="#114b3f",
        status="active",
    )
    project_audit = Project(
        firm_id=firm.id,
        name="Tax Audit Season 2025-26",
        description="Statutory and tax audit engagements for all applicable clients — Gupta Tech, Patel LLP, Ravi Constructions, Sunrise Pharma.",
        color="#c8a449",
        status="active",
    )
    project_roc = Project(
        firm_id=firm.id,
        name="ROC Annual Compliance Q1",
        description="ROC filings: AOC-4, MGT-7 and DIR-3 KYC for all Pvt Ltd and LLP clients.",
        color="#3d7a5f",
        status="active",
    )
    project_itr = Project(
        firm_id=firm.id,
        name="ITR Filing Season AY 2025-26",
        description="Income Tax Return filings for all individual and non-corporate clients for AY 2025-26.",
        color="#b5532a",
        status="active",
    )
    session.add_all([project_gst, project_audit, project_roc, project_itr])
    await session.flush()

    # ── Reminder Templates ───────────────────────────────────────────────────
    templates = [
        ReminderTemplate(
            firm_id=firm.id, name="First Reminder", channel="whatsapp",
            body_template="Hi {client_name},\n\nThis is a reminder to submit your {frequency} GST documents for {period}.\n\nPlease send them at your earliest convenience.\n\nRegards,\nSharma & Associates",
        ),
        ReminderTemplate(
            firm_id=firm.id, name="Second Reminder - Urgent", channel="whatsapp",
            body_template="URGENT: {client_name},\n\nYour {frequency} {return_type} for {period} is overdue. Please submit documents TODAY to avoid penalties.\n\nThank you!\nSharma & Associates",
        ),
        ReminderTemplate(
            firm_id=firm.id, name="Final Notice", channel="whatsapp",
            body_template="FINAL NOTICE: {client_name},\n\nWe have not received your {return_type} documents for {period} despite multiple reminders. Please respond urgently or call us at 9876543210.\n\nSharma & Associates",
        ),
        ReminderTemplate(
            firm_id=firm.id, name="Email - Formal Request", channel="email",
            body_template="Dear {client_name},\n\nWe request you to kindly submit the necessary documents for your {frequency} {return_type} filing for {period}.\n\nPlease find attached the checklist of required documents.\n\nWarm regards,\nCA Rajesh Sharma\nSharma & Associates",
        ),
    ]
    session.add_all(templates)
    await session.flush()

    # ── GST Filing Cycles — varied statuses ──────────────────────────────────
    monthly_clients = [c for c in client_objs if c.gst_frequency == "monthly"]
    quarterly_clients = [c for c in client_objs if c.gst_frequency == "quarterly"]

    current_period = f"{today.year}-{str(today.month).zfill(2)}"
    prev_period = f"{today.year}-{str(today.month - 1).zfill(2)}" if today.month > 1 else f"{today.year - 1}-12"
    q = f"{today.year}-Q{(today.month - 1) // 3 + 1}"

    cycles: list[GSTFilingCycle] = []

    status_sequence = ["pending_data", "data_requested", "data_received", "data_verified", "filing_in_progress", "filed", "pending_data", "data_requested"]
    doc_sequence = ["not_received", "not_received", "received", "received", "received", "received", "not_received", "partially_received"]
    for i, client in enumerate(monthly_clients):
        st = status_sequence[i % len(status_sequence)]
        ds = doc_sequence[i % len(doc_sequence)]
        cycle = GSTFilingCycle(
            firm_id=firm.id, client_id=client.id,
            period=current_period, frequency="monthly", return_type="GSTR-3B",
            status=st, doc_status=ds,
            reminder_count=min(i, 4),
            last_reminder_at=_utc(days_ago=i) if i > 0 else None,
            assigned_to=owner.id if i % 2 == 0 else staff1.id,
            portal_opened_at=_utc(days_ago=1) if st == "filing_in_progress" else None,
            filed_at=_utc(days_ago=0) if st == "filed" else None,
            confirmation_email_received_at=_utc(days_ago=0) if st == "filed" else None,
            gst_portal_url="https://www.gst.gov.in/" if st in ("filing_in_progress", "filed") else None,
            escalation_status="escalated" if i >= 3 and st in ("pending_data", "data_requested") else "normal",
        )
        session.add(cycle)
        await session.flush()
        cycles.append(cycle)

    for client in monthly_clients:
        cycle = GSTFilingCycle(
            firm_id=firm.id, client_id=client.id,
            period=prev_period, frequency="monthly", return_type="GSTR-3B",
            status="filed", doc_status="received",
            reminder_count=1, last_reminder_at=_utc(days_ago=35),
            assigned_to=owner.id,
            filed_at=_utc(days_ago=25),
            confirmation_email_received_at=_utc(days_ago=25),
            escalation_status="normal",
        )
        session.add(cycle)
        await session.flush()
        cycles.append(cycle)

    q_statuses = ["data_received", "pending_data"]
    for i, client in enumerate(quarterly_clients):
        cycle = GSTFilingCycle(
            firm_id=firm.id, client_id=client.id,
            period=q, frequency="quarterly", return_type="GSTR-3B",
            status=q_statuses[i % 2], doc_status="received" if i == 0 else "not_received",
            reminder_count=i + 1,
            last_reminder_at=_utc(days_ago=3) if i > 0 else None,
            assigned_to=staff2.id,
            escalation_status="escalated" if i == 1 else "normal",
        )
        session.add(cycle)
        await session.flush()
        cycles.append(cycle)

    await session.commit()

    # ── Communication Logs ───────────────────────────────────────────────────
    for cycle in cycles:
        if cycle.reminder_count == 0:
            continue
        client = next(c for c in client_objs if c.id == cycle.client_id)
        for r in range(min(cycle.reminder_count, 3)):
            days_back = (cycle.reminder_count - r) * 5
            responded = (cycle.status in ("data_received", "data_verified", "filing_in_progress", "filed") and r == cycle.reminder_count - 1)
            msg = templates[min(r, 2)].body_template.replace("{client_name}", client.name).replace("{period}", cycle.period).replace("{frequency}", cycle.frequency).replace("{return_type}", cycle.return_type or "GST return")
            log = CommunicationLog(
                firm_id=firm.id, cycle_id=cycle.id, client_id=client.id,
                channel=client.preferred_communication_channel or "whatsapp",
                message_body=msg,
                sent_at=_utc(days_ago=days_back),
                sent_by=owner.id,
                response_received=responded,
                response_date=_utc(days_ago=days_back - 1) if responded else None,
                response_content="Documents sent via WhatsApp" if responded else None,
                is_escalated=(r >= 2 and not responded),
            )
            session.add(log)

    await session.commit()

    # ── Documents & Cycle Links ──────────────────────────────────────────────
    doc_names = [
        ("Sales_Register_May2026.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 45000, "sales_register"),
        ("Purchase_Register_May2026.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 38000, "purchase_register"),
        ("Bank_Statement_May2026.pdf", "application/pdf", 120000, "bank_statement"),
        ("GSTR2A_May2026.json", "application/json", 8500, "gstr2a"),
        ("E-Way_Bills_May2026.pdf", "application/pdf", 67000, "eway_bill"),
        ("Credit_Note_CN001.pdf", "application/pdf", 15000, "credit_note"),
        ("Input_Tax_Credit_Workings.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 22000, "itc_workings"),
        ("TDS_Certificates_Q1.pdf", "application/pdf", 95000, "tds_certificate"),
    ]

    docs: list[Document] = []
    for i, client in enumerate(client_objs[:8]):
        for j, (fname, mime, size, doc_class) in enumerate(doc_names[:3 if i < 4 else 2]):
            doc = Document(
                firm_id=firm.id, client_id=client.id,
                filename=fname.replace("May2026", current_period),
                storage_path=f"/uploads/{firm.id}/{client.id}/{fname}",
                mime_type=mime, size=size, doc_class=doc_class,
                uploaded_by=owner.id,
                ai_summary=f"Auto-classified as {doc_class.replace('_', ' ')} for {client.name}. Key figures extracted below.",
                extracted_fields=_extracted_for(doc_class, client.name, current_period),
                ai_analyzed_at=_utc(days_ago=2),
            )
            session.add(doc)
            await session.flush()
            docs.append(doc)

    await session.commit()

    doc_idx = 0
    for cycle in cycles:
        if cycle.doc_status in ("received", "partially_received") and doc_idx < len(docs):
            for _ in range(min(2, len(docs) - doc_idx)):
                link = CycleDocumentLink(
                    firm_id=firm.id, cycle_id=cycle.id, document_id=docs[doc_idx].id,
                    is_relevant=True,
                    notes="Verified and linked to filing cycle",
                )
                session.add(link)
                doc_idx += 1

    await session.commit()

    # ── Recurring Billing ────────────────────────────────────────────────────
    for client in client_objs:
        if not client.billing_amount:
            continue
        freq = client.billing_frequency or "monthly"
        delta = {"monthly": 30, "quarterly": 90, "annually": 365}[freq]
        rb = RecurringBilling(
            firm_id=firm.id, client_id=client.id,
            service_name=f"{'GST Filing' if client.gst_frequency else 'ITR Filing'} — {client.name}",
            amount=client.billing_amount, frequency=freq,
            next_billing_date=today + timedelta(days=delta - (today.day % delta)),
            last_billed_date=today - timedelta(days=today.day) if freq == "monthly" else None,
            last_invoice_date=today - timedelta(days=today.day) if freq == "monthly" else None,
            invoice_auto_enabled=True,
        )
        session.add(rb)

    await session.commit()

    # ── Tasks (rich: all 5 statuses, checklists, tags, multi-assignee, projects) ──
    tasks_data = [
        # GST Project tasks
        {
            "title": "Collect sales data for GSTR-1 — Sharma Traders",
            "client_idx": 0, "project": project_gst,
            "status": "waiting_client", "priority": "high",
            "due_date": today + timedelta(days=2),
            "tags": ["GST", "monthly"],
            "assignee_ids": [str(owner.id), str(staff1.id)],
            "checklist": [
                {"id": "1", "text": "Sales register for the month", "done": False},
                {"id": "2", "text": "B2B invoices above ₹2.5L", "done": True},
                {"id": "3", "text": "Credit notes issued", "done": False},
            ],
        },
        {
            "title": "Prepare GSTR-3B working — Sharma Traders",
            "client_idx": 0, "project": project_gst,
            "status": "todo", "priority": "high",
            "due_date": today + timedelta(days=5),
            "tags": ["GST", "filing"],
            "checklist": [
                {"id": "1", "text": "Verify ITC from GSTR-2B", "done": False},
                {"id": "2", "text": "Reconcile with books", "done": False},
                {"id": "3", "text": "Prepare tax computation sheet", "done": False},
                {"id": "4", "text": "Get CA review sign-off", "done": False},
            ],
        },
        {
            "title": "File GSTR-3B — Gupta Technologies",
            "client_idx": 1, "project": project_gst,
            "status": "in_progress", "priority": "high",
            "due_date": today + timedelta(days=3),
            "tags": ["GST", "filing", "urgent"],
            "assignee_ids": [str(owner.id)],
            "checklist": [
                {"id": "1", "text": "Login to GST portal", "done": True},
                {"id": "2", "text": "Fill GSTR-3B values", "done": True},
                {"id": "3", "text": "Submit and pay tax", "done": False},
                {"id": "4", "text": "Download ARN", "done": False},
            ],
        },
        {
            "title": "Monthly GST reconciliation — TechnoServe",
            "client_idx": 11, "project": project_gst,
            "status": "in_review", "priority": "med",
            "due_date": today + timedelta(days=6),
            "tags": ["GST", "review"],
            "assignee_ids": [str(staff1.id), str(staff2.id)],
            "checklist": [
                {"id": "1", "text": "Compare GSTR-2B vs books", "done": True},
                {"id": "2", "text": "Flag mismatches", "done": True},
                {"id": "3", "text": "Send mismatch report to client", "done": False},
            ],
        },
        # Audit Project tasks
        {
            "title": "Prepare audit working papers — Patel & Sons LLP",
            "client_idx": 2, "project": project_audit,
            "status": "in_progress", "priority": "high",
            "due_date": today - timedelta(days=2),  # OVERDUE
            "tags": ["Audit", "overdue"],
            "assignee_ids": [str(staff2.id)],
            "checklist": [
                {"id": "1", "text": "Obtain trial balance", "done": True},
                {"id": "2", "text": "Physical stock verification", "done": True},
                {"id": "3", "text": "Review fixed asset register", "done": False},
                {"id": "4", "text": "Verify debtors/creditors", "done": False},
                {"id": "5", "text": "Draft audit report", "done": False},
            ],
        },
        {
            "title": "Tax audit — Ravi Constructions Pvt Ltd",
            "client_idx": 6, "project": project_audit,
            "status": "todo", "priority": "urgent",
            "due_date": today - timedelta(days=5),  # OVERDUE
            "tags": ["Audit", "tax-audit", "urgent"],
            "assignee_ids": [str(owner.id), str(staff2.id)],
            "checklist": [
                {"id": "1", "text": "Collect Form 3CA/3CD documents", "done": False},
                {"id": "2", "text": "Review project-wise P&L", "done": False},
                {"id": "3", "text": "Verify WIP calculations", "done": False},
                {"id": "4", "text": "Upload on income tax portal", "done": False},
            ],
        },
        {
            "title": "Verify ITC claims Q4 — Sunrise Pharma",
            "client_idx": 8, "project": project_audit,
            "status": "in_review", "priority": "high",
            "due_date": today + timedelta(days=4),
            "tags": ["Audit", "ITC"],
            "checklist": [
                {"id": "1", "text": "Cross-check GSTR-2B", "done": True},
                {"id": "2", "text": "Verify drug license numbers", "done": True},
                {"id": "3", "text": "Calculate proportionate ITC", "done": False},
            ],
        },
        # ROC Project tasks
        {
            "title": "File ROC AOC-4 — Ravi Constructions",
            "client_idx": 6, "project": project_roc,
            "status": "todo", "priority": "urgent",
            "due_date": today - timedelta(days=3),  # OVERDUE
            "tags": ["ROC", "AOC-4", "urgent"],
            "assignee_ids": [str(staff2.id)],
            "checklist": [
                {"id": "1", "text": "Obtain audited financials", "done": True},
                {"id": "2", "text": "Prepare XBRL filing", "done": False},
                {"id": "3", "text": "File on MCA portal", "done": False},
                {"id": "4", "text": "Download SRN", "done": False},
            ],
        },
        {
            "title": "MGT-7 Annual Return — Gupta Technologies",
            "client_idx": 1, "project": project_roc,
            "status": "waiting_client", "priority": "high",
            "due_date": today + timedelta(days=10),
            "tags": ["ROC", "MGT-7"],
            "checklist": [
                {"id": "1", "text": "Collect shareholder details", "done": False},
                {"id": "2", "text": "Obtain board resolution", "done": False},
                {"id": "3", "text": "Verify registered office address", "done": True},
            ],
        },
        {
            "title": "DIR-3 KYC for all directors — Gupta Technologies",
            "client_idx": 1, "project": project_roc,
            "status": "done", "priority": "high",
            "due_date": today - timedelta(days=15),
            "tags": ["ROC", "KYC"],
            "checklist": [
                {"id": "1", "text": "Collect DSC from directors", "done": True},
                {"id": "2", "text": "File DIR-3 KYC form", "done": True},
                {"id": "3", "text": "Download acknowledgement", "done": True},
            ],
        },
        # ITR Project tasks
        {
            "title": "Review TDS computation — Gupta Technologies",
            "client_idx": 1, "project": project_itr,
            "status": "in_progress", "priority": "med",
            "due_date": today + timedelta(days=3),
            "tags": ["TDS", "ITR"],
            "checklist": [
                {"id": "1", "text": "Extract Form 26AS", "done": True},
                {"id": "2", "text": "Verify TDS deducted vs books", "done": False},
                {"id": "3", "text": "Reconcile mismatches", "done": False},
            ],
        },
        {
            "title": "Collect investment proofs — Ananya Singh",
            "client_idx": 3, "project": project_itr,
            "status": "waiting_client", "priority": "low",
            "due_date": today + timedelta(days=30),
            "tags": ["ITR", "80C"],
            "checklist": [
                {"id": "1", "text": "LIC premium receipts", "done": False},
                {"id": "2", "text": "PPF statement", "done": True},
                {"id": "3", "text": "Home loan certificate", "done": False},
                {"id": "4", "text": "Rent receipts for HRA", "done": False},
            ],
        },
        {
            "title": "Prepare ITR-2 — Neha Agarwal",
            "client_idx": 10, "project": project_itr,
            "status": "waiting_client", "priority": "low",
            "due_date": today + timedelta(days=45),
            "tags": ["ITR", "individual"],
            "checklist": [
                {"id": "1", "text": "Form 16 from employer", "done": False},
                {"id": "2", "text": "Capital gains statement", "done": False},
                {"id": "3", "text": "Form 26AS reconciliation", "done": False},
                {"id": "4", "text": "Demat account statement", "done": False},
            ],
        },
        # Standalone tasks (no project, at-risk client scenarios)
        {
            "title": "Respond to GST notice — Sharma Traders",
            "client_idx": 0, "project": None,
            "status": "todo", "priority": "urgent",
            "due_date": today + timedelta(days=1),
            "tags": ["notice", "urgent", "GST"],
            "checklist": [
                {"id": "1", "text": "Review notice details", "done": True},
                {"id": "2", "text": "Prepare reply document", "done": False},
                {"id": "3", "text": "Submit on GST portal", "done": False},
            ],
        },
        {
            "title": "Follow up on pending documents — Deepak Jewellers",
            "client_idx": 9, "project": None,
            "status": "todo", "priority": "high",
            "due_date": today + timedelta(days=2),
            "tags": ["documents", "follow-up"],
        },
        {
            "title": "Prepare trust accounts — Lakshmi Trust",
            "client_idx": 5, "project": None,
            "status": "todo", "priority": "med",
            "due_date": today + timedelta(days=15),
            "tags": ["trust", "accounts"],
        },
        {
            "title": "Bank reconciliation — Gupta Technologies",
            "client_idx": 1, "project": None,
            "status": "done", "priority": "med",
            "due_date": today - timedelta(days=1),
            "tags": ["reconciliation"],
        },
        {
            "title": "File Form 16 for employees — Gupta Technologies",
            "client_idx": 1, "project": project_itr,
            "status": "todo", "priority": "high",
            "due_date": today + timedelta(days=10),
            "tags": ["TDS", "Form-16"],
            "checklist": [
                {"id": "1", "text": "Collect salary details for all employees", "done": False},
                {"id": "2", "text": "Generate Form 16 Part A from TRACES", "done": False},
                {"id": "3", "text": "Prepare Form 16 Part B", "done": False},
                {"id": "4", "text": "Distribute to employees", "done": False},
            ],
        },
        {
            "title": "Reconcile GST Input Credit — Krishna Enterprises",
            "client_idx": 4, "project": project_gst,
            "status": "todo", "priority": "med",
            "due_date": today + timedelta(days=7),
            "tags": ["GST", "ITC"],
        },
        {
            "title": "Quarterly GST return — Meera Boutique",
            "client_idx": 7, "project": project_gst,
            "status": "todo", "priority": "med",
            "due_date": today + timedelta(days=8),
            "tags": ["GST", "quarterly"],
        },
    ]

    task_objs = []
    for td in tasks_data:
        idx = td.pop("client_idx")
        project_obj = td.pop("project")
        assignee_ids_override = td.pop("assignee_ids", None)
        assignee = owner.id if idx % 3 == 0 else (staff1.id if idx % 3 == 1 else staff2.id)
        if assignee_ids_override:
            primary_id = assignee_ids_override[0]
            import uuid as _uuid
            assignee = _uuid.UUID(primary_id)

        task = Task(
            firm_id=firm.id,
            client_id=client_objs[idx].id,
            project_id=project_obj.id if project_obj else None,
            assignee_id=assignee,
            assignee_ids=assignee_ids_override or [str(assignee)],
            **td,
        )
        session.add(task)
        task_objs.append(task)
        timeline = TimelineEntry(
            firm_id=firm.id,
            client_id=client_objs[idx].id,
            entry_type="task",
            summary=f"Task created: {td['title']}",
        )
        session.add(timeline)

    await session.commit()

    # ── Invoices ─────────────────────────────────────────────────────────────
    invoices_data = [
        {"client_idx": 0, "number": "INV-2026-001", "line_items": [{"description": "Monthly GST Filing - Apr 2026", "quantity": 1, "rate": 3000, "amount": 3000}], "subtotal": 3000, "gst_amount": 540, "total": 3540, "status": "paid", "issued_on": today - timedelta(days=30), "due_on": today - timedelta(days=15), "paid_on": today - timedelta(days=10)},
        {"client_idx": 0, "number": "INV-2026-006", "line_items": [{"description": "Monthly GST Filing - May 2026", "quantity": 1, "rate": 3000, "amount": 3000}], "subtotal": 3000, "gst_amount": 540, "total": 3540, "status": "sent", "issued_on": today - timedelta(days=5), "due_on": today + timedelta(days=10)},
        {"client_idx": 1, "number": "INV-2026-002", "line_items": [{"description": "Tax Audit FY 2025-26", "quantity": 1, "rate": 25000, "amount": 25000}, {"description": "Monthly GST Filing", "quantity": 3, "rate": 15000, "amount": 45000}], "subtotal": 70000, "gst_amount": 12600, "total": 82600, "status": "sent", "issued_on": today - timedelta(days=5), "due_on": today + timedelta(days=10)},
        {"client_idx": 2, "number": "INV-2026-003", "line_items": [{"description": "LLP Compliance (Annual)", "quantity": 1, "rate": 15000, "amount": 15000}], "subtotal": 15000, "gst_amount": 2700, "total": 17700, "status": "draft"},
        {"client_idx": 3, "number": "INV-2026-004", "line_items": [{"description": "ITR Filing - Individual", "quantity": 1, "rate": 2500, "amount": 2500}], "subtotal": 2500, "gst_amount": 450, "total": 2950, "status": "paid", "issued_on": today - timedelta(days=60), "due_on": today - timedelta(days=45), "paid_on": today - timedelta(days=40)},
        {"client_idx": 6, "number": "INV-2026-005", "line_items": [{"description": "Monthly GST + TDS - Apr 2026", "quantity": 1, "rate": 12000, "amount": 12000}], "subtotal": 12000, "gst_amount": 2160, "total": 14160, "status": "paid", "issued_on": today - timedelta(days=25), "due_on": today - timedelta(days=10), "paid_on": today - timedelta(days=8)},
        {"client_idx": 8, "number": "INV-2026-007", "line_items": [{"description": "Monthly GST Filing - Apr/May 2026", "quantity": 2, "rate": 20000, "amount": 40000}], "subtotal": 40000, "gst_amount": 7200, "total": 47200, "status": "sent", "issued_on": today - timedelta(days=3), "due_on": today + timedelta(days=12)},
        {"client_idx": 9, "number": "INV-2026-008", "line_items": [{"description": "Monthly GST Filing - May 2026", "quantity": 1, "rate": 4000, "amount": 4000}], "subtotal": 4000, "gst_amount": 720, "total": 4720, "status": "overdue", "issued_on": today - timedelta(days=45), "due_on": today - timedelta(days=30)},
        # Extra at-risk scenario: Ravi Constructions has overdue invoice
        {"client_idx": 6, "number": "INV-2026-009", "line_items": [{"description": "ROC Filing AOC-4 + MGT-7", "quantity": 1, "rate": 8000, "amount": 8000}], "subtotal": 8000, "gst_amount": 1440, "total": 9440, "status": "overdue", "issued_on": today - timedelta(days=40), "due_on": today - timedelta(days=25)},
        # Krishna Enterprises — overdue
        {"client_idx": 4, "number": "INV-2026-010", "line_items": [{"description": "Quarterly GST Filing Q1", "quantity": 1, "rate": 5000, "amount": 5000}], "subtotal": 5000, "gst_amount": 900, "total": 5900, "status": "overdue", "issued_on": today - timedelta(days=50), "due_on": today - timedelta(days=35)},
    ]

    for inv in invoices_data:
        idx = inv.pop("client_idx")
        invoice = Invoice(firm_id=firm.id, client_id=client_objs[idx].id, **inv)
        session.add(invoice)

    await session.commit()

    # ── Salary Records ───────────────────────────────────────────────────────
    for user in [staff1, staff2]:
        for m_offset in range(3):
            m = today.month - m_offset
            y = today.year
            if m <= 0:
                m += 12
                y -= 1
            sal = SalaryRecord(
                firm_id=firm.id, user_id=user.id,
                month=f"{y}-{str(m).zfill(2)}",
                gross_salary=45000 if user == staff1 else 55000,
                deductions=5000 if user == staff1 else 6000,
                net_salary=40000 if user == staff1 else 49000,
                status="paid" if m_offset > 0 else "pending",
                paid_on=date(y, m, 28) if m_offset > 0 else None,
                created_by=owner.id,
            )
            session.add(sal)

    await session.commit()

    # ── Notes ────────────────────────────────────────────────────────────────
    notes_data = [
        {"client_idx": 0, "body": "Client prefers WhatsApp. Send reminders to 9876543210. Always responds within 24 hours."},
        {"client_idx": 1, "body": "Board meeting scheduled for next month. May need help with minutes and resolutions. Large client — handle with priority."},
        {"client_idx": 2, "body": "Partners considering converting to Pvt Ltd. Discussed timeline — likely next FY."},
        {"client_idx": 3, "body": "Salaried + rental income. Has HRA exemption claim — need rent receipts from landlord."},
        {"client_idx": 6, "body": "Construction project in progress. May need project-wise accounting next quarter. New site started in Whitefield."},
        {"client_idx": 8, "body": "Pharma company with complex ITC claims. Drug license renewal pending — may affect GST registration."},
        {"client_idx": 9, "body": "Jeweller — high-value transactions need special attention for TCS compliance. Often delays document submission."},
        {"client_idx": 11, "body": "New client — IT services company. Still setting up accounting systems. Need to configure Tally integration."},
    ]

    for nd in notes_data:
        idx = nd.pop("client_idx")
        note = Note(firm_id=firm.id, client_id=client_objs[idx].id, body=nd["body"], created_by=owner.id)
        session.add(note)
        timeline = TimelineEntry(firm_id=firm.id, client_id=client_objs[idx].id, entry_type="note", summary=f"Note added: {nd['body'][:60]}...")
        session.add(timeline)

    await session.commit()

    # ── Document Checklist ───────────────────────────────────────────────────
    checklist_doc_types = [
        ("form_16", "Form 16"),
        ("bank_statement", "Bank Statement"),
        ("pan_card", "PAN Card Copy"),
        ("investment_proof", "Investment Proofs (80C/80D)"),
        ("rent_receipt", "Rent Receipts"),
        ("loan_statement", "Loan Interest Certificate"),
        ("gst_returns", "GST Returns"),
        ("balance_sheet", "Balance Sheet"),
    ]
    # Map each client to the documents already seeded for them, so a "received"
    # checklist item can point at a real file (demonstrates auto-tick on analyze).
    docs_by_client: dict = {}
    for d in docs:
        docs_by_client.setdefault(d.client_id, []).append(d)

    checklist_items = []
    for i, client in enumerate(client_objs):
        num_docs = _rd(4, 6)
        selected_types = random.sample(checklist_doc_types, num_docs)
        client_docs = list(docs_by_client.get(client.id, []))
        for dt, label in selected_types:
            r = random.random()
            if r < 0.40:
                status = "received"
            elif r < 0.70:
                status = "pending"
            elif r < 0.90:
                status = "reminded"
            else:
                status = "not_applicable"

            service_type, frequency = CHECKLIST_SERVICE_MAP.get(dt, ("gst", "monthly"))
            period = "May 2026" if frequency == "monthly" else "FY 2025-26"

            # Link a real document to ~half of the received items (auto-tick demo).
            linked_doc_id = None
            if status == "received" and client_docs and random.random() < 0.6:
                linked_doc_id = client_docs.pop().id

            item = DocumentChecklist(
                firm_id=firm.id,
                client_id=client.id,
                doc_type=dt,
                label=label,
                service_type=service_type,
                frequency=frequency,
                status=status,
                period=period,
                document_id=linked_doc_id,
                received_date=_utc(_rd(1, 30)) if status == "received" else None,
                last_reminded_at=_utc(_rd(1, 10)) if status == "reminded" else None,
            )
            session.add(item)
            checklist_items.append(item)

    await session.commit()

    # ── Task Templates ────────────────────────────────────────────────────────
    task_templates = [
        TaskTemplate(
            firm_id=firm.id,
            name="Monthly GSTR-3B Filing",
            description="Standard monthly GST return filing workflow for regular scheme clients",
            compliance_type="GST",
            default_priority="high",
            default_tags=["GST", "monthly", "filing"],
            is_recurring=True,
            recurrence_period="monthly",
            checklist=[
                {"id": "1", "text": "Collect sales register from client", "done": False},
                {"id": "2", "text": "Download GSTR-2B from portal", "done": False},
                {"id": "3", "text": "Reconcile ITC with books", "done": False},
                {"id": "4", "text": "Prepare GSTR-3B working sheet", "done": False},
                {"id": "5", "text": "Get CA review & sign-off", "done": False},
                {"id": "6", "text": "File on GST portal and pay tax", "done": False},
                {"id": "7", "text": "Download ARN confirmation", "done": False},
            ],
            created_by=owner.id,
        ),
        TaskTemplate(
            firm_id=firm.id,
            name="Quarterly TDS Return (Form 24Q/26Q)",
            description="TDS return filing for salary and non-salary payments",
            compliance_type="TDS",
            default_priority="high",
            default_tags=["TDS", "quarterly"],
            is_recurring=True,
            recurrence_period="quarterly",
            checklist=[
                {"id": "1", "text": "Collect all TDS deduction details", "done": False},
                {"id": "2", "text": "Download Form 26AS for cross-check", "done": False},
                {"id": "3", "text": "Prepare Form 24Q/26Q data", "done": False},
                {"id": "4", "text": "Validate on TRACES", "done": False},
                {"id": "5", "text": "File return and pay challan", "done": False},
                {"id": "6", "text": "Download Form 16/16A acknowledgement", "done": False},
            ],
            created_by=owner.id,
        ),
        TaskTemplate(
            firm_id=firm.id,
            name="Annual ITR Filing",
            description="Income Tax Return filing for individuals and HUFs",
            compliance_type="ITR",
            default_priority="med",
            default_tags=["ITR", "annual"],
            is_recurring=True,
            recurrence_period="yearly",
            checklist=[
                {"id": "1", "text": "Collect Form 16 from employer(s)", "done": False},
                {"id": "2", "text": "Download Form 26AS and AIS", "done": False},
                {"id": "3", "text": "Collect investment proof documents (80C/80D)", "done": False},
                {"id": "4", "text": "Verify bank account details for refund", "done": False},
                {"id": "5", "text": "Prepare and review ITR computation", "done": False},
                {"id": "6", "text": "E-file return on income tax portal", "done": False},
                {"id": "7", "text": "E-verify ITR (Aadhaar OTP or Net Banking)", "done": False},
            ],
            created_by=owner.id,
        ),
        TaskTemplate(
            firm_id=firm.id,
            name="ROC Annual Compliance (Pvt Ltd)",
            description="Annual ROC filing for Private Limited Companies",
            compliance_type="ROC",
            default_priority="high",
            default_tags=["ROC", "annual"],
            is_recurring=True,
            recurrence_period="yearly",
            checklist=[
                {"id": "1", "text": "Complete statutory audit", "done": False},
                {"id": "2", "text": "File AOC-4 (Financial Statements)", "done": False},
                {"id": "3", "text": "File MGT-7 (Annual Return)", "done": False},
                {"id": "4", "text": "DIR-3 KYC for all directors", "done": False},
                {"id": "5", "text": "Update registered office if changed", "done": False},
            ],
            created_by=owner.id,
        ),
        TaskTemplate(
            firm_id=firm.id,
            name="GST Annual Return (GSTR-9)",
            description="Annual GST return reconciliation and filing",
            compliance_type="GST",
            default_priority="high",
            default_tags=["GST", "annual", "GSTR-9"],
            is_recurring=True,
            recurrence_period="yearly",
            checklist=[
                {"id": "1", "text": "Reconcile all monthly GSTR-3B with books", "done": False},
                {"id": "2", "text": "Compile annual HSN summary", "done": False},
                {"id": "3", "text": "Verify ITC claimed vs available", "done": False},
                {"id": "4", "text": "Prepare GSTR-9 working", "done": False},
                {"id": "5", "text": "Get CA certification for GSTR-9C if applicable", "done": False},
                {"id": "6", "text": "File GSTR-9 and GSTR-9C on GST portal", "done": False},
            ],
            created_by=owner.id,
        ),
        TaskTemplate(
            firm_id=firm.id,
            name="Advance Tax Computation",
            description="Quarterly advance tax calculation and payment reminder",
            compliance_type="ITR",
            default_priority="high",
            default_tags=["advance-tax", "quarterly"],
            is_recurring=True,
            recurrence_period="quarterly",
            checklist=[
                {"id": "1", "text": "Estimate current year income", "done": False},
                {"id": "2", "text": "Calculate tax liability", "done": False},
                {"id": "3", "text": "Deduct TDS already paid", "done": False},
                {"id": "4", "text": "Pay advance tax via Challan 280", "done": False},
                {"id": "5", "text": "Update payment record in files", "done": False},
            ],
            created_by=owner.id,
        ),
    ]
    session.add_all(task_templates)
    await session.flush()

    # ── Automation Rules ──────────────────────────────────────────────────────
    automation_rules = [
        AutomationRule(
            firm_id=firm.id,
            name="Auto-remind overdue tasks",
            trigger="task_overdue",
            condition={"priority": ["high", "urgent"]},
            action="send_reminder",
            action_config={"channel": "whatsapp", "template": "Second Reminder - Urgent"},
            is_enabled=True,
            run_count=12,
            last_run_at=_utc(days_ago=1),
            created_by=owner.id,
        ),
        AutomationRule(
            firm_id=firm.id,
            name="Alert CA on invoice overdue >30 days",
            trigger="invoice_unpaid",
            condition={"days_overdue": 30},
            action="notify_owner",
            action_config={"method": "email", "subject": "Invoice overdue alert"},
            is_enabled=True,
            run_count=3,
            last_run_at=_utc(days_ago=5),
            created_by=owner.id,
        ),
        AutomationRule(
            firm_id=firm.id,
            name="Create GST task on cycle start",
            trigger="gst_cycle_started",
            condition={"frequency": "monthly"},
            action="create_task",
            action_config={"template": "Monthly GSTR-3B Filing", "assign_to": "assigned_staff"},
            is_enabled=True,
            run_count=8,
            last_run_at=_utc(days_ago=3),
            created_by=owner.id,
        ),
        AutomationRule(
            firm_id=firm.id,
            name="Send portal invite on onboarding",
            trigger="client_onboarded",
            condition={},
            action="send_portal_invite",
            action_config={"channel": "email", "include_checklist": True},
            is_enabled=False,
            run_count=0,
            created_by=owner.id,
        ),
    ]
    session.add_all(automation_rules)
    await session.flush()

    # ── Reminder Config ───────────────────────────────────────────────────────
    reminder_cfg = ReminderConfig(
        firm_id=firm.id,
        reminder_days_before=[7, 3, 1],
        default_channel="whatsapp",
        escalation_after_days=3,
        auto_send_enabled=False,
        working_hours_start="09:30",
        working_hours_end="18:00",
    )
    session.add(reminder_cfg)
    await session.flush()

    # ── Audit Logs (realistic history) ───────────────────────────────────────
    audit_entries = [
        AuditLog(firm_id=firm.id, actor_user_id=owner.id, action="client_created", target_type="client", target_id=client_objs[0].id, detail={"client_name": "Sharma Traders", "client_type": "proprietorship"}, created_at=_utc(days_ago=180)),
        AuditLog(firm_id=firm.id, actor_user_id=owner.id, action="client_created", target_type="client", target_id=client_objs[1].id, detail={"client_name": "Gupta Technologies Pvt Ltd"}, created_at=_utc(days_ago=175)),
        AuditLog(firm_id=firm.id, actor_user_id=staff1.id, action="invoice_sent", target_type="invoice", detail={"number": "INV-2026-001", "client": "Sharma Traders", "amount": 3540}, created_at=_utc(days_ago=30)),
        AuditLog(firm_id=firm.id, actor_user_id=owner.id, action="invoice_paid", target_type="invoice", detail={"number": "INV-2026-001", "amount": 3540, "paid_by": "Sharma Traders"}, created_at=_utc(days_ago=10)),
        AuditLog(firm_id=firm.id, actor_user_id=staff2.id, action="task_status_changed", target_type="task", detail={"title": "DIR-3 KYC for all directors", "from": "in_progress", "to": "done"}, created_at=_utc(days_ago=15)),
        AuditLog(firm_id=firm.id, actor_user_id=owner.id, action="gst_cycle_filed", target_type="gst_cycle", detail={"client": client_objs[0].name, "period": prev_period, "return_type": "GSTR-3B"}, created_at=_utc(days_ago=25)),
        AuditLog(firm_id=firm.id, actor_user_id=staff1.id, action="document_uploaded", target_type="document", target_id=docs[0].id if docs else None, detail={"filename": "Sales_Register.xlsx", "client": client_objs[0].name}, created_at=_utc(days_ago=2)),
        AuditLog(firm_id=firm.id, actor_user_id=owner.id, action="staff_added", target_type="user", target_id=staff1.id, detail={"name": "Priya Mehta", "role": "staff", "email": "priya@ledgr.in"}, created_at=_utc(days_ago=200)),
        AuditLog(firm_id=firm.id, actor_user_id=owner.id, action="staff_added", target_type="user", target_id=staff2.id, detail={"name": "Amit Verma", "role": "maintainer", "email": "amit@ledgr.in"}, created_at=_utc(days_ago=200)),
        AuditLog(firm_id=firm.id, actor_user_id=staff2.id, action="task_status_changed", target_type="task", detail={"title": "Prepare audit working papers", "from": "todo", "to": "in_progress"}, created_at=_utc(days_ago=3)),
        AuditLog(firm_id=firm.id, actor_user_id=owner.id, action="reminder_sent", target_type="client", target_id=client_objs[9].id, detail={"client": "Deepak Jewellers", "channel": "whatsapp", "count": 2}, created_at=_utc(days_ago=5)),
        AuditLog(firm_id=firm.id, actor_user_id=staff1.id, action="invoice_sent", target_type="invoice", detail={"number": "INV-2026-002", "client": "Gupta Technologies Pvt Ltd", "amount": 82600}, created_at=_utc(days_ago=5)),
    ]
    session.add_all(audit_entries)
    await session.commit()

    # ── WhatsApp integration: config + review queue + conversation ───────────
    from app.models.whatsapp import WhatsAppConfig, WhatsAppMessage

    session.add(WhatsAppConfig(
        firm_id=firm.id, enabled=True, provider="mock",
        business_number="+91 80 4123 5678", auto_send_reminders=True,
    ))

    wa_samples = [
        (client_objs[0], "Sales_Register_May2026.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "pending", None),
        (client_objs[0], "Purchase_Register_May2026.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "pending", None),
        (client_objs[1], "Bank_Statement_Apr2026.pdf", "application/pdf", "pending", None),
        (client_objs[4], "Expense_Bills_Q1.pdf", "application/pdf", "accepted", None),
        (client_objs[9], "GST_Invoice_scan.jpg", "image/jpeg", "rejected", "Blurry scan — please re-send a clear photo of the full invoice."),
    ]
    wa_messages = []
    for cl, fname, mime, rstatus, reason in wa_samples:
        is_accepted = rstatus == "accepted"
        d = Document(
            firm_id=firm.id, client_id=cl.id, filename=fname,
            storage_path=f"local/{firm.id}/{cl.id}/seed_{fname}", mime_type=mime,
            size=random.randint(45_000, 240_000), source="whatsapp",
            review_status=rstatus, review_reason=reason,
            # An accepted WhatsApp doc has been classified + analyzed like any uploaded file.
            doc_class="expense_bill" if is_accepted else None,
            ai_summary=f"Received via WhatsApp from {cl.name}; classified and analyzed." if is_accepted else None,
            extracted_fields=_extracted_for("expense_bill", cl.name, current_period) if is_accepted else None,
            ai_analyzed_at=_utc(hours_ago=1) if is_accepted else None,
            wa_message_id=f"seed-in-{uuid4().hex[:10]}",
            created_at=_utc(days_ago=random.randint(0, 3), hours_ago=random.randint(0, 12)),
        )
        session.add(d)
        await session.flush()
        wa_messages.append(WhatsAppMessage(
            firm_id=firm.id, client_id=cl.id, direction="inbound", wa_message_id=d.wa_message_id,
            from_number=cl.mobile, msg_type="document", body=None, document_id=d.id,
            status="received", created_at=d.created_at,
        ))
        if rstatus == "rejected":
            wa_messages.append(WhatsAppMessage(
                firm_id=firm.id, client_id=cl.id, direction="outbound", wa_message_id=f"seed-out-{uuid4().hex[:10]}",
                to_number=cl.mobile, msg_type="text",
                body=f"❌ Document {fname} could not be accepted.\n\nReason: {reason}\n\nPlease re-share the corrected document. — verified by your CA",
                status="sent", created_at=_utc(days_ago=0, hours_ago=2),
            ))
    session.add_all(wa_messages)
    await session.commit()

    return {
        "status": "seeded",
        "firm_id": str(firm.id),
        "login": {"email": DEMO_EMAIL, "password": DEMO_PASSWORD},
        "whatsapp_docs_created": len(wa_samples),
        "clients_created": len(client_objs),
        "projects_created": 4,
        "tasks_created": len(tasks_data),
        "task_templates_created": len(task_templates),
        "automation_rules_created": len(automation_rules),
        "offices_created": 3,
        "filing_cycles_created": len(cycles),
        "reminder_templates_created": len(templates),
        "documents_created": len(docs),
        "checklist_items_created": len(checklist_items),
        "audit_entries_created": len(audit_entries),
    }


# How many past-due deadlines a demo firm should still be carrying. The engine
# generates a full financial year per client, so without this every historic
# obligation reads as overdue: a 13-client firm opened on "280 overdue" and
# "1% filed overall", which describes a practice in collapse rather than one
# worth buying. A real firm files nearly everything on time and carries a short,
# recent chase-list.
_DEMO_OVERDUE_TARGET = 9


async def _settle_historic_deadlines(firm_id, session: AsyncSession) -> dict:
    """Mark past-due demo deadlines as filed, leaving a credible overdue tail.

    Deterministic: the same seed run always leaves the same deadlines overdue,
    so a rehearsed demo matches the live one. The ones left open are the most
    recent, spread across different clients, because a stale 211-day-overdue
    TDS payment reads as abandonment rather than as work in hand.
    """
    past = (
        await session.execute(
            select(ComplianceEvent)
            .where(
                ComplianceEvent.firm_id == firm_id,
                ComplianceEvent.due_date < date.today(),
                ComplianceEvent.status.not_in(["filed", "na"]),
            )
            .order_by(ComplianceEvent.due_date.desc())
        )
    ).scalars().all()

    # Walk newest-first and keep at most one open item per client until the
    # target is met, so the chase-list looks spread rather than one client's mess.
    keep_open: list[ComplianceEvent] = []
    seen_clients: set = set()
    for ev in past:
        if len(keep_open) >= _DEMO_OVERDUE_TARGET:
            break
        if ev.client_id in seen_clients:
            continue
        seen_clients.add(ev.client_id)
        keep_open.append(ev)

    open_ids = {ev.id for ev in keep_open}
    filed = 0
    for ev in past:
        if ev.id in open_ids:
            ev.status = "overdue"
            continue
        # Filed a little before or after the statutory date, never in the future.
        offset = (ev.due_date.toordinal() % 5) - 3          # -3..+1 days
        filed_on = min(ev.due_date + timedelta(days=offset), date.today())
        ev.status = "filed"
        ev.filed_on = filed_on
        session.add(ev)
        filed += 1

    await session.commit()
    return {"deadlines_filed": filed, "deadlines_left_overdue": len(keep_open)}


async def reset_demo_data(session: AsyncSession) -> dict:
    """Delete the seeded demo firm so the next seed rebuilds it from scratch.

    Scoped deliberately: only rows belonging to the firm that owns DEMO_EMAIL
    are removed, so running this against a database that also holds real
    tenants cannot touch them. Tables are emptied in reverse foreign-key order
    (SQLAlchemy's own dependency sort) so the deletes are valid on PostgreSQL,
    which enforces the constraints SQLite does not.
    """
    from sqlmodel import SQLModel, delete

    owner = (
        await session.execute(select(User).where(User.email == DEMO_EMAIL))
    ).scalar_one_or_none()
    if owner is None:
        return {"status": "nothing_to_reset"}

    firm_id = owner.firm_id
    removed: dict[str, int] = {}

    for table in reversed(SQLModel.metadata.sorted_tables):
        if "firm_id" in table.c:
            result = await session.execute(
                delete(table).where(table.c.firm_id == firm_id)
            )
            if result.rowcount:
                removed[table.name] = result.rowcount

    # The firm row itself has no firm_id column.
    result = await session.execute(delete(Firm.__table__).where(Firm.__table__.c.id == firm_id))
    if result.rowcount:
        removed["firms"] = result.rowcount

    await session.commit()
    return {"status": "reset", "rows_deleted": removed}
