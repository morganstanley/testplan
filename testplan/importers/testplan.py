"""
Implements one-phase importer for Testplan JSON format.
"""

import os
import pathlib
from typing import Any, Dict, List, Optional

from testplan.common.utils.json import json_loads
from testplan.common.utils.logger import TESTPLAN_LOGGER
from testplan.common.utils.path import path_in_folder
from testplan.defaults import ATTACHMENTS
from testplan.importers import ImportedResult, ResultImporter
from testplan.report import ReportCategories, TestGroupReport, TestReport
from testplan.report.testing.schemas import TestReportSchema


class TestplanImportedResult(ImportedResult):
    """ """

    def __init__(self, result: TestReport):
        """ """
        self.result = result

    def as_test_report(self) -> TestReport:
        """ """
        return self.result

    def category(self) -> str:
        """ """
        return ReportCategories.TESTPLAN

    def results(self) -> List[TestGroupReport]:
        """ """
        return self.result.entries


class TestplanResultImporter(ResultImporter):
    """ """

    schema = TestReportSchema()

    def __init__(self, path: str):
        """ """
        self.path = path

    def import_result(self) -> ImportedResult:
        """ """
        with open(self.path, encoding="utf-8") as fp:
            result_json = json_loads(fp.read())
            self.fix_attachments_path(result_json)
            result = self.schema.load(result_json)

            return TestplanImportedResult(result)

    def fix_attachments_path(
        self,
        report: Dict[str, Any],
        attachment_dir: Optional[pathlib.Path] = None,
    ) -> Dict[str, Any]:
        """
        Point attachments at files in the attachment folder.

        The folder is ``attachment_dir``, or ``_attachments`` next to the
        report file. Paths stored in the report are not used, so a report
        can only refer to files in its own folder. Attachments that are
        missing or outside the folder are removed.
        """
        resolved_dir: str = (
            str(attachment_dir)
            if attachment_dir
            else os.path.join(os.path.dirname(self.path), ATTACHMENTS)
        )
        if report.get("attachments"):
            attachments = {}
            for dst in report["attachments"]:
                path = path_in_folder(resolved_dir, dst)
                if path and os.path.isfile(path):
                    attachments[dst] = path
                else:
                    TESTPLAN_LOGGER.warning(
                        'Attachment "%s" skipped: no file in %s',
                        dst,
                        resolved_dir,
                    )
            report["attachments"] = attachments

        # recursively fix entries
        def _fix_attachments_path(report: Dict[str, Any]) -> None:
            if "source_path" in report:
                path = path_in_folder(resolved_dir, report.get("dst_path"))
                report["source_path"] = path or ""
            for entry in report.get("entries") or []:
                if isinstance(entry, dict):
                    _fix_attachments_path(entry)

        _fix_attachments_path(report)
        return report
