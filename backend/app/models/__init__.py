# Import all models so SQLModel's metadata is populated before init_db
from app.models.user import User  # noqa: F401
from app.models.firm import Firm  # noqa: F401
from app.models.client import Client  # noqa: F401
from app.models.compliance import ComplianceProfile, ComplianceEvent  # noqa: F401
from app.models.task import Task  # noqa: F401
from app.models.document import Document  # noqa: F401
from app.models.invoice import Invoice  # noqa: F401
from app.models.note import Note  # noqa: F401
from app.models.timeline import TimelineEntry  # noqa: F401
from app.models.audit_log import AuditLog  # noqa: F401
from app.models.ai_interaction import AIInteraction  # noqa: F401
from app.models.client_message import ClientMessage  # noqa: F401
from app.models.project import Project  # noqa: F401
from app.models.salary import SalaryRecord  # noqa: F401
from app.models.gst_filing import GSTFilingCycle  # noqa: F401
from app.models.recurring_billing import RecurringBilling  # noqa: F401
from app.models.communication_log import CommunicationLog  # noqa: F401
from app.models.reminder_template import ReminderTemplate  # noqa: F401
from app.models.cycle_document_link import CycleDocumentLink  # noqa: F401
from app.models.document_checklist import DocumentChecklist  # noqa: F401
from app.models.office import Office  # noqa: F401
from app.models.task_template import TaskTemplate  # noqa: F401
from app.models.automation_rule import AutomationRule  # noqa: F401
from app.models.reminder_config import ReminderConfig  # noqa: F401
