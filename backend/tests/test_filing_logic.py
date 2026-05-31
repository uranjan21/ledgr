"""Doc-status ↔ filing-status interdependence logic."""
import pytest

from app.api.gst_filing import (
    _reconcile_filing_status,
    _require_doc_for_status,
    _ALLOWED_FILING_BY_DOC,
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
