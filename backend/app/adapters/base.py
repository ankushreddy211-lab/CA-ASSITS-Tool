from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional, Iterable
from pydantic import BaseModel, Field
import datetime

class IngestionManifest(BaseModel):
    report_id: str
    client_id: Optional[str] = None
    financial_year: str
    audit_type: str
    source_file: str
    source_hash: str
    source_format: str
    adapter: str
    adapter_version: str
    detected_period: Optional[str] = None
    detected_currency: Optional[str] = "INR"
    record_count: int = 0
    accepted_count: int = 0
    rejected_count: int = 0
    warning_count: int = 0
    validation_status: str = "PENDING"
    provenance: str = "Awaiting execution"

class BaseIngestionAdapter(ABC):
    """
    Abstract Base Class for all ingestion adapters.
    Adapters are responsible for detecting their format, validating source periods,
    and converting raw data into a Canonical Audit Model (RawAuditFact).
    """
    
    def __init__(self, file_path: str, report_context: Dict[str, Any]):
        self.file_path = file_path
        self.report_context = report_context
        self.manifest = IngestionManifest(
            report_id=report_context.get("report_id", ""),
            client_id=report_context.get("client_id", ""),
            financial_year=report_context.get("financial_year", ""),
            audit_type=report_context.get("audit_type", ""),
            source_file=report_context.get("filename", ""),
            source_hash=report_context.get("file_hash", ""),
            source_format="UNKNOWN",
            adapter=self.__class__.__name__,
            adapter_version="1.0"
        )

    @classmethod
    @abstractmethod
    def detect_format(cls, file_path: str) -> bool:
        """
        Returns True if the file at file_path is structurally compatible with this adapter.
        """
        pass

    @abstractmethod
    def validate_period(self) -> bool:
        """
        Validates that the source transaction dates fall within the configured financial year.
        If a mismatch is found, it raises ValueError("SOURCE_PERIOD_MISMATCH: ...")
        """
        pass

    @abstractmethod
    def peek(self) -> None:
        """
        Quickly scans the source file to populate the manifest with:
        - detected_period
        - record_count
        This is used for pre-ingestion verification.
        """
        pass

    @abstractmethod
    def parse_to_canonical(self) -> Iterable[Dict[str, Any]]:
        """
        A generator that yields dictionaries conforming to the Canonical Audit Model.
        For example, yielding 'RawAuditFact' equivalents.
        """
        pass

    def get_manifest(self) -> IngestionManifest:
        return self.manifest
