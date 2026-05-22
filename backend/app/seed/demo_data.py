from datetime import date, timedelta
from uuid import uuid4

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.security import hash_password
from app.models.client import Client
from app.models.compliance import ComplianceProfile
from app.models.firm import Firm
from app.models.invoice import Invoice
from app.models.note import Note
from app.models.task import Task
from app.models.timeline import TimelineEntry
from app.models.user import User
from app.services.deadline_engine import generate_deadlines_for_client

DEMO_EMAIL = "demo@cadesk.in"
DEMO_PASSWORD = "demo1234"


async def seed_demo_data(session: AsyncSession) -> dict:
    existing = await session.execute(select(User).where(User.email == DEMO_EMAIL))
    if existing.scalar_one_or_none():
        return {"status": "already_seeded"}

    firm = Firm(name="Sharma & Associates", ca_name="CA Rajesh Sharma", membership_no="123456", gstin="29AABCS1234A1Z5", address="101 MG Road, Bengaluru 560001")
    session.add(firm)
    await session.flush()

    owner = User(firm_id=firm.id, name="CA Rajesh Sharma", email=DEMO_EMAIL, role="owner", password_hash=hash_password(DEMO_PASSWORD))
    staff = User(firm_id=firm.id, name="Priya Mehta", email="priya@cadesk.in", role="staff", password_hash=hash_password("staff1234"))
    session.add_all([owner, staff])
    await session.flush()

    today = date.today()
    clients_data = [
        {"name": "Sharma Traders", "client_type": "proprietorship", "pan": "ABCPS1234A", "gstin": "29ABCPS1234A1Z1", "email": "sharma.traders@example.com", "phone": "9876543210",
         "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": False, "itr_type": "ITR-3", "roc_applicable": False, "audit_applicable": False}},
        {"name": "Gupta Technologies Pvt Ltd", "client_type": "pvt_ltd", "pan": "AABCG5678B", "gstin": "29AABCG5678B1Z2", "cin": "U72200KA2020PTC123456", "email": "accounts@guptatech.in", "phone": "9876543211",
         "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-6", "roc_applicable": True, "audit_applicable": True}},
        {"name": "Patel & Sons LLP", "client_type": "llp", "pan": "AABFP9012C", "gstin": "29AABFP9012C1Z3", "cin": "AAB-1234", "email": "patel.llp@example.com", "phone": "9876543212",
         "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-5", "roc_applicable": True, "audit_applicable": True}},
        {"name": "Ananya Singh", "client_type": "individual", "pan": "BKAPS5678D", "email": "ananya.singh@example.com", "phone": "9876543213",
         "cp": {"gst_applicable": False, "tds_applicable": False, "itr_type": "ITR-1", "roc_applicable": False, "audit_applicable": False}},
        {"name": "Krishna Enterprises", "client_type": "partnership", "pan": "AABFK3456E", "gstin": "29AABFK3456E1Z5", "email": "krishna.ent@example.com", "phone": "9876543214",
         "cp": {"gst_applicable": True, "gst_scheme": "composition", "tds_applicable": True, "itr_type": "ITR-5", "roc_applicable": False, "audit_applicable": False}},
        {"name": "Lakshmi Trust", "client_type": "trust", "pan": "AADTL7890F", "email": "lakshmi.trust@example.com", "phone": "9876543215",
         "cp": {"gst_applicable": False, "tds_applicable": True, "itr_type": "ITR-7", "roc_applicable": False, "audit_applicable": True}},
        {"name": "Ravi Constructions Pvt Ltd", "client_type": "pvt_ltd", "pan": "AABCR2345G", "gstin": "29AABCR2345G1Z6", "cin": "U45200KA2019PTC987654", "email": "ravi.const@example.com", "phone": "9876543216",
         "cp": {"gst_applicable": True, "gst_scheme": "regular", "tds_applicable": True, "itr_type": "ITR-6", "roc_applicable": True, "audit_applicable": True}},
        {"name": "Meera Boutique", "client_type": "proprietorship", "pan": "BKBPM6789H", "gstin": "29BKBPM6789H1Z7", "email": "meera.boutique@example.com", "phone": "9876543217",
         "cp": {"gst_applicable": True, "gst_scheme": "qrmp", "tds_applicable": False, "itr_type": "ITR-3", "roc_applicable": False, "audit_applicable": False}},
    ]

    client_ids = []
    for cd in clients_data:
        cp_data = cd.pop("cp")
        client = Client(
            firm_id=firm.id,
            status="active",
            onboarded_on=today - timedelta(days=180),
            assigned_user_id=owner.id if cd["name"] in ("Sharma Traders", "Gupta Technologies Pvt Ltd", "Ananya Singh", "Ravi Constructions Pvt Ltd") else staff.id,
            **cd,
        )
        session.add(client)
        await session.flush()
        client_ids.append(client.id)

        cp = ComplianceProfile(client_id=client.id, **cp_data)
        session.add(cp)

        timeline = TimelineEntry(firm_id=firm.id, client_id=client.id, entry_type="system", summary=f"Client '{client.name}' onboarded")
        session.add(timeline)

    await session.commit()

    for cid in client_ids:
        await generate_deadlines_for_client(cid, firm.id, session)

    tasks_data = [
        {"title": "Collect sales data for GSTR-1", "client_idx": 0, "status": "waiting_client", "priority": "high", "due_date": today + timedelta(days=2)},
        {"title": "Prepare GSTR-3B working", "client_idx": 0, "status": "todo", "priority": "high", "due_date": today + timedelta(days=5)},
        {"title": "Review TDS computation", "client_idx": 1, "status": "in_progress", "priority": "med", "due_date": today + timedelta(days=3)},
        {"title": "File Form 16 for employees", "client_idx": 1, "status": "todo", "priority": "high", "due_date": today + timedelta(days=10)},
        {"title": "Prepare audit working papers", "client_idx": 2, "status": "in_progress", "priority": "high", "due_date": today - timedelta(days=2)},
        {"title": "Collect investment proofs", "client_idx": 3, "status": "waiting_client", "priority": "low", "due_date": today + timedelta(days=30)},
        {"title": "Reconcile GST Input Credit", "client_idx": 4, "status": "todo", "priority": "med", "due_date": today + timedelta(days=7)},
        {"title": "Prepare trust accounts", "client_idx": 5, "status": "todo", "priority": "med", "due_date": today + timedelta(days=15)},
        {"title": "File ROC AOC-4", "client_idx": 6, "status": "overdue", "priority": "urgent", "due_date": today - timedelta(days=5)},
        {"title": "Quarterly GST return", "client_idx": 7, "status": "todo", "priority": "med", "due_date": today + timedelta(days=8)},
        {"title": "Bank reconciliation", "client_idx": 1, "status": "done", "priority": "med", "due_date": today - timedelta(days=1)},
        {"title": "Respond to GST notice", "client_idx": 0, "status": "todo", "priority": "urgent", "due_date": today + timedelta(days=1)},
    ]

    for td in tasks_data:
        idx = td.pop("client_idx")
        task = Task(firm_id=firm.id, client_id=client_ids[idx], assignee_id=owner.id, **td)
        session.add(task)
        timeline = TimelineEntry(firm_id=firm.id, client_id=client_ids[idx], entry_type="task", summary=f"Task created: {td['title']}")
        session.add(timeline)

    invoices_data = [
        {"client_idx": 0, "number": "INV-2026-001", "line_items": [{"description": "GST Return Filing (Apr-Jun)", "quantity": 3, "rate": 2000, "amount": 6000}], "subtotal": 6000, "gst_amount": 1080, "total": 7080, "status": "paid", "issued_on": today - timedelta(days=30), "due_on": today - timedelta(days=15), "paid_on": today - timedelta(days=10)},
        {"client_idx": 1, "number": "INV-2026-002", "line_items": [{"description": "Tax Audit FY 2025-26", "quantity": 1, "rate": 25000, "amount": 25000}, {"description": "ITR Filing", "quantity": 1, "rate": 5000, "amount": 5000}], "subtotal": 30000, "gst_amount": 5400, "total": 35400, "status": "sent", "issued_on": today - timedelta(days=5), "due_on": today + timedelta(days=10)},
        {"client_idx": 2, "number": "INV-2026-003", "line_items": [{"description": "LLP Compliance (Annual)", "quantity": 1, "rate": 15000, "amount": 15000}], "subtotal": 15000, "gst_amount": 2700, "total": 17700, "status": "draft"},
        {"client_idx": 3, "number": "INV-2026-004", "line_items": [{"description": "ITR Filing - Individual", "quantity": 1, "rate": 2500, "amount": 2500}], "subtotal": 2500, "gst_amount": 450, "total": 2950, "status": "paid", "issued_on": today - timedelta(days=60), "due_on": today - timedelta(days=45), "paid_on": today - timedelta(days=40)},
    ]

    for inv in invoices_data:
        idx = inv.pop("client_idx")
        invoice = Invoice(firm_id=firm.id, client_id=client_ids[idx], **inv)
        session.add(invoice)

    notes_data = [
        {"client_idx": 0, "body": "Client prefers communication via WhatsApp. Send reminders to 9876543210."},
        {"client_idx": 1, "body": "Board meeting scheduled for next month. May need help with minutes and resolutions."},
        {"client_idx": 2, "body": "Partners considering converting to Pvt Ltd. Discussed timeline — likely next FY."},
        {"client_idx": 3, "body": "Salaried + rental income. Has HRA exemption claim — need rent receipts."},
        {"client_idx": 6, "body": "Construction project in progress. May need project-wise accounting next quarter."},
    ]

    for nd in notes_data:
        idx = nd.pop("client_idx")
        note = Note(firm_id=firm.id, client_id=client_ids[idx], body=nd["body"], created_by=owner.id)
        session.add(note)
        timeline = TimelineEntry(firm_id=firm.id, client_id=client_ids[idx], entry_type="note", summary=f"Note added: {nd['body'][:60]}...")
        session.add(timeline)

    await session.commit()

    return {
        "status": "seeded",
        "firm_id": str(firm.id),
        "login": {"email": DEMO_EMAIL, "password": DEMO_PASSWORD},
        "clients_created": len(clients_data),
    }
