import pytest
from schema import SchemaError

from testplan import TestplanMock
from testplan.common.utils.testing import argv_overridden
from testplan.testing.listing import SimpleJsonLister, NameLister


def test_info_output_parsing(runpath):
    # we let the mockplan to create the parser as the plan:
    # populate an insane number of defaults, which the parser
    # rely on.
    mockplan = TestplanMock("plan", runpath=runpath, parse_cmdline=False)
    parser = mockplan.parser.generate_parser()
    args = parser.parse_args(["--info", "json"])

    assert isinstance(args.test_lister, SimpleJsonLister)
    assert args.test_lister_output is None

    args = parser.parse_args(["--info", "json:/tmp/a.json"])

    assert isinstance(args.test_lister, SimpleJsonLister)
    assert args.test_lister_output == "/tmp/a.json"


@pytest.mark.parametrize(
    "args, configured_host, expected_port, expected_host",
    [
        ([], None, None, None),
        (["-i"], None, 0, None),
        (["--interactive-host", "localhost"], None, None, "localhost"),
        (["--interactive", "4000"], "localhost", 4000, "localhost"),
        (["-i", "--interactive-host", "0.0.0.0"], "localhost", 0, "0.0.0.0"),
    ],
)
def test_interactive_host(args, configured_host, expected_port, expected_host):
    with argv_overridden(*args):
        plan = TestplanMock(
            "plan", interactive_host=configured_host, parse_cmdline=True
        )
    assert plan.cfg.interactive_port == expected_port
    assert plan.cfg.interactive_host == expected_host


def test_interactive_host_rejects_empty_address():
    with pytest.raises(SchemaError, match="interactive_host"):
        TestplanMock("plan", interactive_host="")
