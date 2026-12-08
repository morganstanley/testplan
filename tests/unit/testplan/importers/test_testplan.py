"""Tests for attachment paths in the Testplan JSON importer."""

import json
import os
from unittest import mock

import pytest

from testplan.importers.testplan import TestplanResultImporter
from testplan.report import TestReport
from testplan.report.testing.schemas import TestReportSchema


@pytest.fixture
def run_dir(tmp_path):
    """Report folder with attachments, and a secret."""
    att_dir = tmp_path / "run" / "_attachments"
    (att_dir / "sub").mkdir(parents=True)
    (att_dir / "a.log").write_text("log")
    (att_dir / "sub" / "b.txt").write_text("sub")
    (tmp_path / "secret").write_text("key")
    return tmp_path


def fix(run_dir, attachments):
    """Return attachments after the fix."""
    importer = TestplanResultImporter(str(run_dir / "run" / "report.json"))
    report = {"attachments": attachments}
    importer.fix_attachments_path(report)
    return report["attachments"]


def test_uses_files_in_folder(run_dir):
    att_dir = run_dir / "run" / "_attachments"
    assert fix(run_dir, {"a.log": "/old/a.log", "sub/b.txt": "x"}) == {
        "a.log": os.path.realpath(att_dir / "a.log"),
        "sub/b.txt": os.path.realpath(att_dir / "sub" / "b.txt"),
    }


@pytest.mark.parametrize("name", ["notes.txt", "sub", "../../secret"])
def test_ignores_stored_path(run_dir, name):
    # Stored path points at an existing secret
    with mock.patch(
        "testplan.importers.testplan.TESTPLAN_LOGGER"
    ) as test_logger:
        assert fix(run_dir, {name: str(run_dir / "secret")}) == {}
    test_logger.warning.assert_called_once()
    assert test_logger.warning.call_args[0][1] == name


def test_fixes_entry_paths(run_dir):
    importer = TestplanResultImporter(str(run_dir / "run" / "report.json"))
    inside = {"source_path": str(run_dir / "secret"), "dst_path": "a.log"}
    outside = {"source_path": "/x", "dst_path": "../../secret"}
    # Children must not skip the check
    parent = {**outside, "entries": [{}, "x"]}
    report = {"entries": [{"entries": [inside, outside, parent]}]}
    importer.fix_attachments_path(report)
    att_dir = run_dir / "run" / "_attachments"
    assert inside["source_path"] == os.path.realpath(att_dir / "a.log")
    assert outside["source_path"] == ""
    assert parent["source_path"] == ""


def bad_names(run_dir):
    """Names that resolve() cannot handle."""
    names = ["a\x00.log"]
    if os.name != "nt":
        loop = run_dir / "run" / "_attachments" / "loop"
        loop.symlink_to(loop)
        names.append("loop")
    return names


def test_import_bad_names(run_dir):
    data = TestReportSchema().dump(TestReport(name="plan"))
    data["attachments"] = {"a.log": "x"}
    data["attachments"].update({n: "y" for n in bad_names(run_dir)})
    report_file = run_dir / "run" / "report.json"
    report_file.write_text(json.dumps(data))

    importer = TestplanResultImporter(str(report_file))
    report = importer.import_result().as_test_report()
    att_dir = run_dir / "run" / "_attachments"
    assert report.attachments == {"a.log": os.path.realpath(att_dir / "a.log")}


@pytest.mark.parametrize("entry", [{"dst_path": ""}, {}])
def test_entry_without_dst(run_dir, entry):
    importer = TestplanResultImporter(str(run_dir / "run" / "report.json"))
    entry["source_path"] = str(run_dir / "secret")
    importer.fix_attachments_path({"entries": [entry]})
    assert entry["source_path"] == ""
