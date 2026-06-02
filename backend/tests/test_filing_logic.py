"""Doc-status ↔ filing-status interdependence logic."""
import pytest

from app.api.gst_filing import (
    _reconcile_filing_status,
    _require_doc_for_status,
    _ALLOWED_FILING_BY_DOC,
    _period_to_labels,
)
from fastapi import HTTPException


class TestReconcile:
    def test_received_jumps_collection_states_to_ready_to_file(self):
        # Docs fully in → collection statuses snap forward to Ready to File.
        for stale in ("pending_data", "data_requested", "data_received"):
            assert _reconcile_filing_status("received", stale) == "data_verified"

    def test_partial_snaps_filing_phase_back_to_data_received(self):
        # Docs only partial → can't be Ready to File / Filing.
        for ahead in ("data_verified", "filing_in_progress"):
            assert _reconcile_filing_status("partially_received", ahead) == "data_received"

    def test_not_received_snaps_back_to_requested(self):
        assert _reconcile_filing_status("not_received", "data_received") == "data_requested"
        assert _reconcile_filing_status("not_received", "data_verified") == "data_requested"

    def test_keeps_already_consistent_status(self):
        assert _reconcile_filing_status("received", "filing_in_progress") == "filing_in_progress"
        assert _reconcile_filing_status("not_received", "pending_data") == "pending_data"

    def test_filed_is_terminal(self):
        assert _reconcile_filing_status("not_received", "filed") == "filed"

    def test_collection_states_hidden_once_received(self):
        # The user's core complaint: no Pending Data / Requested / Data Received
        # offered once docs are received.
        received = _ALLOWED_FILING_BY_DOC["received"]
        assert "pending_data" not in received
        assert "data_requested" not in received
        assert "data_received" not in received
        assert received == ["data_verified", "filing_in_progress", "filed"]


class TestDocGate:
    def test_cannot_file_without_documents(self):
        with pytest.raises(HTTPException) as exc:
            _require_doc_for_status("filed", "not_received")
        assert exc.value.status_code == 422

    def test_can_request_data_without_documents(self):
        # Should not raise.
        _require_doc_for_status("data_requested", "not_received")

    def test_can_verify_when_received(self):
        _require_doc_for_status("data_verified", "received")


class TestPeriodToLabels:
    """Cycle.period -> ComplianceEvent.period_label bridge (SSOT filing sync)."""

    def test_monthly_period_maps_to_month_label(self):
        # gstr1/gstr3b calendar events store "Jan 2026" via strftime("%b %Y").
        assert _period_to_labels("2026-01") == ["Jan 2026"]
        assert _period_to_labels("2026-12") == ["Dec 2026"]

    def test_annual_period_maps_to_fy_label(self):
        # gstr9 stores "FY 2025-26".
        assert _period_to_labels("2025-26") == ["FY 2025-26"]

    def test_quarterly_period_maps_to_its_months(self):
        # QRMP quarter -> its 3 calendar month labels.
        assert _period_to_labels("2026-Q1") == ["Apr 2026", "May 2026", "Jun 2026"]

    def test_garbage_period_returns_empty(self):
        assert _period_to_labels("") == []
        assert _period_to_labels("nonsense") == []
