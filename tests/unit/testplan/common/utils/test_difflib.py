import pytest

from testplan.common.utils.difflib import context_diff, unified_diff


@pytest.mark.filterwarnings("error::DeprecationWarning")
@pytest.mark.parametrize("diff", [unified_diff, context_diff])
def test_diff_header_has_utc_time(diff):
    header = next(diff(["a\n"], ["b\n"]))
    assert header.startswith("--- a.text\t") and "UTC" in header
