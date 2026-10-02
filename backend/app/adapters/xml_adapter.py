import os
import xml.etree.ElementTree as ET
from typing import Any, Dict, Iterable
from .base import BaseIngestionAdapter

class XmlAdapter(BaseIngestionAdapter):
    """
    XmlStructureDetector acts as a gatekeeper for all XML files.
    It does not parse data directly. It inspects the structure and delegates
    or explicitly rejects unknown formats with rich diagnostics.
    """
    
    @classmethod
    def detect_format(cls, file_path: str) -> bool:
        return file_path.lower().endswith(".xml")

    def _detect_structure(self):
        diagnostics = {
            "root_element": None,
            "namespaces": {},
            "is_tally": False
        }
        try:
            # We only need to parse the beginning to find the root
            for event, elem in ET.iterparse(self.file_path, events=('start', 'start-ns')):
                if event == 'start-ns':
                    ns, url = elem
                    diagnostics["namespaces"][ns] = url
                elif event == 'start':
                    diagnostics["root_element"] = elem.tag
                    # Tally XML usually starts with <ENVELOPE>
                    if elem.tag.upper() == "ENVELOPE":
                        diagnostics["is_tally"] = True
                    break
        except Exception as e:
            diagnostics["error"] = str(e)
            
        return diagnostics

    def validate_period(self, test_date: str) -> bool:
        # For XML, the underlying specialized adapter (like Tally) handles this.
        return True

    def peek(self) -> None:
        self.manifest.source_format = "XML"
        structure = self._detect_structure()
        
        if structure.get("error"):
            raise ValueError(
                f"UNKNOWN_XML_FORMAT: Failed to parse XML structure. "
                f"Error: {structure.get('error')}."
            )
            
        if structure.get("is_tally"):
            self.manifest.adapter = "TallyXmlAdapter"
            self.manifest.validation_status = "SUCCESS"
            self.manifest.provenance = "Identified Tally XML via <ENVELOPE> root"
            return
            
        # Hard Reject for Unknown XML
        msg = (
            "UNKNOWN_XML_FORMAT\n"
            f"Detected root: <{structure.get('root_element')}>\n"
            f"Namespaces: {structure.get('namespaces')}\n"
            "Recognized formats: Tally XML\n\n"
            "This file cannot be safely mapped to the audit model. "
            "No accounting data was imported."
        )
        raise ValueError(msg)

    def parse_to_canonical(self) -> Iterable[Dict[str, Any]]:
        self.manifest.source_format = "XML"
        structure = self._detect_structure()
        
        if structure.get("error"):
            raise ValueError(
                f"UNKNOWN_XML_FORMAT: Failed to parse XML structure. "
                f"Error: {structure.get('error')}."
            )
            
        if structure.get("is_tally"):
            self.manifest.adapter = "TallyXmlAdapter"
            # Delegate to specialized tally parser
            # In our architecture, the endpoint will route to Tally worker
            # For the generator, we yield nothing here.
            yield from []
            return
            
        # Hard Reject for Unknown XML
        msg = (
            "UNKNOWN_XML_FORMAT\n"
            f"Detected root: <{structure.get('root_element')}>\n"
            f"Namespaces: {structure.get('namespaces')}\n"
            "Recognized formats: Tally XML\n\n"
            "This file cannot be safely mapped to the audit model. "
            "No accounting data was imported."
        )
        raise ValueError(msg)
