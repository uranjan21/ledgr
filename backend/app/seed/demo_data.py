from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.security import hash_password
from app.models.client import Client
from app.models.communication_log import CommunicationLog
from app.models.compliance import ComplianceProfile
from app.models.cycle_document_link import CycleDocumentLink
from app.models.document import Document
from app.models.firm import Firm
from app.models.gst_filing import GSTFilingCycle
from app.models.invoice import Invoice
from app.models.note import Note
from app.models.recurring_billing import RecurringBilling
from app.models.reminder_template import ReminderTemplate
from app.models.salary import SalaryRecord
from app.models.document_checklist import DocumentChecklist
from app.models.task import Task
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.services.deadline_engine import generate_deadlines_for_client

DEMO_EMAIL = "demo@cadesk.in"
DEMO_PASSWORD = "demo1234"


def _utc(days_ago: int = 0, hours_ago: int = 0) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=days_ago, hours=hours_ago)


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
    )
    session.add(firm)
    await session.flush()

    owner = User(firm_id=firm.id, name="CA Rajesh Sharma", email=DEMO_EMAIL, role="owner", password_hash=hash_password(DEMO_PASSWORD))
    staff1 = User(firm_id=firm.id, name="Priya Mehta", email="priya@cadesk.in", role="staff", password_hash=hash_password("staff1234"))
    staff2 = User(firm_id=firm.id, name="Amit Verma", email="amit@cadesk.in", role="maintainer", password_hash=hash_password("amit1234"))
    session.add_all([owner, staff1, staff2])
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
            "portal_username": "sharma_gst_user", "portal_password_hint": "TraderName+Year",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": False, "itr_type": "ITR-3", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Gupta Technologies Pvt Ltd", "client_type": "pvt_ltd",
            "pan": "AABCG5678B", "gstin": "29AABCG5678B1Z2", "cin": "U72200KA2020PTC123456",
            "email": "accounts@guptatech.in", "phone": "9876543211", "mobile": "9876543211",
            "gst_frequency": "monthly", "priority": "high",
            "preferred_communication_channel": "email", "communication_notes": "Large client. CC accounts@guptatech.in on all mails. CA handles directly.",
            "billing_amount": 15000, "billing_frequency": "monthly",
            "portal_username": "gupta_gst", "portal_password_hint": "Company+FY",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-6", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Patel & Sons LLP", "client_type": "llp",
            "pan": "AABFP9012C", "gstin": "29AABFP9012C1Z3", "cin": "AAB-1234",
            "email": "patel.llp@example.com", "phone": "9876543212", "mobile": "9876543212",
            "gst_frequency": "monthly", "priority": "medium",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 8000, "billing_frequency": "monthly",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-5", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Ananya Singh", "client_type": "individual",
            "pan": "BKAPS5678D",
            "email": "ananya.singh@example.com", "phone": "9876543213", "mobile": "9876543213",
            "gst_frequency": None, "priority": "low",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 2500, "billing_frequency": "annually",
            "cp": {"gst_applicable": False, "tds_applicable": False, "itr_type": "ITR-1", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Krishna Enterprises", "client_type": "partnership",
            "pan": "AABFK3456E", "gstin": "29AABFK3456E1Z5",
            "email": "krishna.ent@example.com", "phone": "9876543214", "mobile": "9876543214",
            "gst_frequency": "quarterly", "priority": "medium",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 5000, "billing_frequency": "quarterly",
            "cp": {"gst_applicable": True, "gst_scheme": "composition", "tds_applicable": True, "itr_type": "ITR-5", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Lakshmi Trust", "client_type": "trust",
            "pan": "AADTL7890F",
            "email": "lakshmi.trust@example.com", "phone": "9876543215", "mobile": "9876543215",
            "gst_frequency": None, "priority": "medium",
            "preferred_communication_channel": "email", "communication_notes": "Trustee Mr. Ramesh prefers formal email communication.",
            "billing_amount": 10000, "billing_frequency": "annually",
            "cp": {"gst_applicable": False, "tds_applicable": True, "itr_type": "ITR-7", "roc_applicable": False, "audit_applicable": True},
        },
        {
            "name": "Ravi Constructions Pvt Ltd", "client_type": "pvt_ltd",
            "pan": "AABCR2345G", "gstin": "29AABCR2345G1Z6", "cin": "U45200KA2019PTC987654",
            "email": "ravi.const@example.com", "phone": "9876543216", "mobile": "9876543216",
            "gst_frequency": "monthly", "priority": "high",
            "preferred_communication_channel": "phone", "communication_notes": "Owner prefers phone calls. Always call before 6 PM.",
            "billing_amount": 12000, "billing_frequency": "monthly",
            "portal_username": "ravi_const_gst", "portal_password_hint": "RaviConst2019",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-6", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Meera Boutique", "client_type": "proprietorship",
            "pan": "BKBPM6789H", "gstin": "29BKBPM6789H1Z7",
            "email": "meera.boutique@example.com", "phone": "9876543217", "mobile": "9876543217",
            "gst_frequency": "quarterly", "priority": "low",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 2000, "billing_frequency": "quarterly",
            "cp": {"gst_applicable": True, "gst_scheme": "qrmp", "tds_applicable": False, "itr_type": "ITR-3", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Sunrise Pharma Ltd", "client_type": "pvt_ltd",
            "pan": "AABCS9876J", "gstin": "29AABCS9876J1Z8", "cin": "U24200KA2015PTC654321",
            "email": "finance@sunrisepharma.in", "phone": "9876543218", "mobile": "9876543218",
            "gst_frequency": "monthly", "priority": "high",
            "preferred_communication_channel": "email", "communication_notes": "CFO Mr. Desai handles all tax matters. CC cfo@sunrisepharma.in",
            "billing_amount": 20000, "billing_frequency": "monthly",
            "portal_username": "sunrise_gst_main", "portal_password_hint": "Pharma+CIN",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-6", "roc_applicable": True, "audit_applicable": True},
        },
        {
            "name": "Deepak Jewellers", "client_type": "proprietorship",
            "pan": "BKAPD4321K", "gstin": "29BKAPD4321K1Z9",
            "email": "deepak.jewellers@example.com", "phone": "9876543219", "mobile": "9876543219",
            "gst_frequency": "monthly", "priority": "medium",
            "preferred_communication_channel": "whatsapp", "communication_notes": "Slow to respond. Often needs 2-3 follow-ups.",
            "billing_amount": 4000, "billing_frequency": "monthly",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": False, "itr_type": "ITR-3", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "Neha Agarwal", "client_type": "individual",
            "pan": "BKAPA8765L",
            "email": "neha.agarwal@example.com", "phone": "9876543220", "mobile": "9876543220",
            "gst_frequency": None, "priority": "low",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 3000, "billing_frequency": "annually",
            "cp": {"gst_applicable": False, "tds_applicable": False, "itr_type": "ITR-2", "roc_applicable": False, "audit_applicable": False},
        },
        {
            "name": "TechnoServe Solutions", "client_type": "pvt_ltd",
            "pan": "AABCT6543M", "gstin": "29AABCT6543M1Z0", "cin": "U74999KA2022PTC111222",
            "email": "admin@technoserve.in", "phone": "9876543221", "mobile": "9876543221",
            "gst_frequency": "monthly", "priority": "medium",
            "preferred_communication_channel": "whatsapp",
            "billing_amount": 7000, "billing_frequency": "monthly",
            "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-6", "roc_applicable": True, "audit_applicable": False},
        },
    ]

    client_objs: list[Client] = []
    for i, cd in enumerate(clients_data):
        cp_data = cd.pop("cp")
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

        timeline = TimelineEntry(firm_id=firm.id, client_id=client.id, entry_type="system", summary=f"Client '{client.name}' onboarded")
        session.add(timeline)

    await session.commit()

    # Generate compliance deadlines
    for c in client_objs:
        await generate_deadlines_for_client(c.id, firm.id, session)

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

    # Current month cycles — various statuses for monthly clients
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

    # Previous month — all filed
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

    # Quarterly cycles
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
            msg = templates[min(r, 2)].body_template.replace(
                "{client_name}", client.name
            ).replace("{period}", cycle.period).replace(
                "{frequency}", cycle.frequency
            ).replace("{return_type}", cycle.return_type or "GST return")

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
                filename=fname.replace("May2026", cycle.period if cycles else "2026-05"),
                storage_path=f"/uploads/{firm.id}/{client.id}/{fname}",
                mime_type=mime, size=size, doc_class=doc_class,
                uploaded_by=owner.id,
                ai_summary=f"Auto-classified as {doc_class.replace('_', ' ')} for {client.name}",
                ai_analyzed_at=_utc(days_ago=2),
            )
            session.add(doc)
            await session.flush()
            docs.append(doc)

    await session.commit()

    # Link documents to cycles that have received data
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

    # ── Tasks ────────────────────────────────────────────────────────────────
    tasks_data = [
        {"title": "Collect sales data for GSTR-1", "client_idx": 0, "status": "waiting_client", "priority": "high", "due_date": today + timedelta(days=2)},
        {"title": "Prepare GSTR-3B working", "client_idx": 0, "status": "todo", "priority": "high", "due_date": today + timedelta(days=5)},
        {"title": "Review TDS computation", "client_idx": 1, "status": "in_progress", "priority": "med", "due_date": today + timedelta(days=3)},
        {"title": "File Form 16 for employees", "client_idx": 1, "status": "todo", "priority": "high", "due_date": today + timedelta(days=10)},
        {"title": "Prepare audit working papers", "client_idx": 2, "status": "in_progress", "priority": "high", "due_date": today - timedelta(days=2)},
        {"title": "Collect investment proofs", "client_idx": 3, "status": "waiting_client", "priority": "low", "due_date": today + timedelta(days=30)},
        {"title": "Reconcile GST Input Credit", "client_idx": 4, "status": "todo", "priority": "med", "due_date": today + timedelta(days=7)},
        {"title": "Prepare trust accounts", "client_idx": 5, "status": "todo", "priority": "med", "due_date": today + timedelta(days=15)},
        {"title": "File ROC AOC-4", "client_idx": 6, "status": "todo", "priority": "urgent", "due_date": today - timedelta(days=5)},
        {"title": "Quarterly GST return - Meera", "client_idx": 7, "status": "todo", "priority": "med", "due_date": today + timedelta(days=8)},
        {"title": "Bank reconciliation", "client_idx": 1, "status": "done", "priority": "med", "due_date": today - timedelta(days=1)},
        {"title": "Respond to GST notice", "client_idx": 0, "status": "todo", "priority": "urgent", "due_date": today + timedelta(days=1)},
        {"title": "Follow up on pending documents", "client_idx": 9, "status": "todo", "priority": "high", "due_date": today + timedelta(days=2)},
        {"title": "Verify ITC claims Q4", "client_idx": 8, "status": "in_progress", "priority": "high", "due_date": today + timedelta(days=4)},
        {"title": "Prepare ITR-2 for Neha", "client_idx": 10, "status": "waiting_client", "priority": "low", "due_date": today + timedelta(days=45)},
        {"title": "Monthly GST reconciliation", "client_idx": 11, "status": "todo", "priority": "med", "due_date": today + timedelta(days=6)},
    ]

    for td in tasks_data:
        idx = td.pop("client_idx")
        assignee = owner.id if idx % 3 == 0 else (staff1.id if idx % 3 == 1 else staff2.id)
        task = Task(firm_id=firm.id, client_id=client_objs[idx].id, assignee_id=assignee, **td)
        session.add(task)
        timeline = TimelineEntry(firm_id=firm.id, client_id=client_objs[idx].id, entry_type="task", summary=f"Task created: {td['title']}")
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

    # ── Document Checklist (Collection Tracker) ─────────────────────────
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
    import random
    statuses = ["pending", "received", "reminded", "not_applicable"]
    checklist_items = []
    for i, client in enumerate(client_objs):
        # Each client gets 4-6 required doc types
        num_docs = random.randint(4, 6)
        selected_types = random.sample(checklist_doc_types, num_docs)
        for dt, label in selected_types:
            # Mix of statuses: ~40% received, ~30% pending, ~20% reminded, ~10% NA
            r = random.random()
            if r < 0.40:
                status = "received"
            elif r < 0.70:
                status = "pending"
            elif r < 0.90:
                status = "reminded"
            else:
                status = "not_applicable"

            item = DocumentChecklist(
                firm_id=firm.id,
                client_id=client.id,
                doc_type=dt,
                label=label,
                status=status,
                period="FY 2025-26",
                received_date=_utc(random.randint(1, 30)) if status == "received" else None,
                last_reminded_at=_utc(random.randint(1, 10)) if status == "reminded" else None,
            )
            session.add(item)
            checklist_items.append(item)

    await session.commit()

    return {
        "status": "seeded",
        "firm_id": str(firm.id),
        "login": {"email": DEMO_EMAIL, "password": DEMO_PASSWORD},
        "clients_created": len(clients_data),
        "filing_cycles_created": len(cycles),
        "templates_created": len(templates),
        "documents_created": len(docs),
        "checklist_items_created": len(checklist_items),
    }
