"""
Universal Source Ingestion Adapters.
This module provides adapters for processing various accounting data formats
into a Canonical Audit Model.
"""
from .registry import AdapterRegistry
from .csv_adapter import CsvAdapter
from .excel_adapter import ExcelAdapter
from .xml_adapter import XmlAdapter

# Register supported adapters
AdapterRegistry.register(CsvAdapter)
AdapterRegistry.register(ExcelAdapter)
AdapterRegistry.register(XmlAdapter)
