import os
from typing import Type, Optional, Dict, Any
from .base import BaseIngestionAdapter

class AdapterRegistry:
    """
    Registry for source data adapters.
    Detects format based on file structure and routes to the appropriate adapter.
    """
    _adapters: list[Type[BaseIngestionAdapter]] = []

    @classmethod
    def register(cls, adapter: Type[BaseIngestionAdapter]):
        if adapter not in cls._adapters:
            cls._adapters.append(adapter)
            
    @classmethod
    def get_adapter(cls, file_path: str, report_context: Dict[str, Any]) -> BaseIngestionAdapter:
        """
        Iterates over registered adapters and asks each to detect the format.
        Returns the first adapter that claims compatibility.
        """
        for adapter_class in cls._adapters:
            if adapter_class.detect_format(file_path):
                return adapter_class(file_path, report_context)
                
        # If no adapter matches, raise an error
        ext = file_path.split(".")[-1].lower() if "." in file_path else "unknown"
        raise ValueError(f"UNSUPPORTED_FORMAT: Cannot process file '{os.path.basename(file_path)}' (ext: {ext}). No compatible adapter found.")

