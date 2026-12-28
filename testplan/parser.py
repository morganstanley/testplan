"""
Classes that parse command-line arguments used to control testplan behaviour.
This module encodes the argument and option names, types, and behaviours.
"""

import argparse
import copy
import sys
import warnings
from typing import Any, Dict, List, NoReturn, Optional, Sequence, Union

import schema

from testplan import defaults
from testplan.common.utils import logger
from testplan.common.utils.json import json_load_from_path
from testplan.report.testing import (
    ReportFilterAction,
    ReportTagsAction,
    styles,
)
from testplan.common.utils.observability import TraceLevel
from testplan.exporters.testing.failed_tests import FailedTestLevel
from testplan.testing import common, filtering, listing, ordering


class HelpParser(argparse.ArgumentParser):
    """
    Extends ``ArgumentParser`` in order to print the help message upon failure.
    """

    def error(self, message: str) -> NoReturn:
        """
        Overrides `error` method to print error and display help message.

        :param message: the parsing error message
        """
        error_header = "=" * 30 + " ERROR " + "=" * 30
        error_ctx = [
            "\n",
            error_header,
            "\n",
            "\n",
            message,
            "\n",
            "=" * len(error_header),
            "\n",
        ]

        self.print_help()
        sys.stderr.writelines(error_ctx)
        sys.exit(2)


class TestplanParser:
    """
    Wrapper around `argparse.ArgumentParser`, adds extra step for processing
    arguments, useful when there are cross-dependencies between them.
    """

    def __init__(self, name: str, default_options: Dict) -> None:
        self.cmd_line = copy.copy(sys.argv)
        self.name = name
        self._default_options = default_options

    def add_arguments(self, parser: HelpParser) -> None:
        """
        Virtual method to be overridden by custom parsers.

        :param parser: parser instance
        """
        pass

    def generate_parser(self) -> HelpParser:
        """Generates an `argparse.ArgumentParser` instance."""
        epilog = ""
        parser = HelpParser(
            "Test Plan ({})".format(self.name),
            epilog,
            formatter_class=argparse.RawTextHelpFormatter,
        )

        parser.add_argument(
            "--info",
            dest="test_lister",
            metavar="TEST_INFO",
            **listing.listing_registry.to_arg().get_parser_context(
                default=self._default_options["test_lister"]
            ),
        )

        parser.add_argument(
            "--list",
            action="store_true",
            default=False,
            help="Shortcut for `--info name`.",
        )

        general_group = parser.add_argument_group("General")

        general_group.add_argument(
            "--runpath",
            type=str,
            metavar="DIRECTORY",
            default=self._default_options["runpath"],
            help="Directory path under which all temp files and logs will be created.",
        )

        general_group.add_argument(
            "--archive-runpath",
            type=str,
            metavar="PATH",
            help="Archive runpath to a user specified path.",
        )

        general_group.add_argument(
            "--rerun-limit",
            type=int,
            choices=range(4),
            default=self._default_options.get("rerun_limit", 0),
            help="Maximum additional runs for pool tasks (default: %(default)s).",
        )
        general_group.add_argument(
            "--rerun-entire-task",
            action=argparse.BooleanOptionalAction,
            default=self._default_options.get("rerun_entire_task", False),
            help="Rerun all originally selected cases in a pool task. "
            "When disabled, rerun only failed or unexecuted cases where "
            "supported. Existing filters still apply. Default: %(default)s. "
            "Explicit Task settings take precedence.",
        )
        general_group.add_argument(
            "--rerun-on-different-runner",
            action=argparse.BooleanOptionalAction,
            default=self._default_options.get(
                "rerun_on_different_runner", False
            ),
            help="Rerun a pool task only on workers where it has not failed. "
            "If no eligible worker remains, stop rerunning even if the rerun "
            "limit has not been reached. Default: %(default)s. "
            "Explicit Task settings take precedence.",
        )

        general_group.add_argument(
            "--timeout",
            metavar="TIMEOUT",
            default=self._default_options["timeout"],
            type=int,
            help="Timeout value in seconds to kill Testplan and all child "
            "processes. Defaults to 14400s (4h). Set to 0 to disable.",
        )

        general_group.add_argument(
            "--testcase-timeout",
            metavar="TESTCASE_TIMEOUT",
            default=self._default_options.get(
                "testcase_timeout", defaults.TESTCASE_TIMEOUT
            ),
            type=int,
            help="Default timeout value in seconds for testcases that don't "
            "have an explicit timeout set. Set to 0 or omit to disable default timeout.",
        )

        general_group.add_argument(
            "-i",
            "--interactive",
            dest="interactive_port",
            nargs="?",
            default=self._default_options["interactive_port"],
            const=defaults.WEB_SERVER_PORT,
            type=int,
            help="Enables interactive mode. A port may be specified, otherwise"
            " the port defaults to {}.".format(defaults.WEB_SERVER_PORT),
        )

        general_group.add_argument(
            "--interactive-host",
            metavar="HOST",
            default=self._default_options.get("interactive_host"),
            help="Bind the interactive server to this address "
            f"(default {defaults.INTERACTIVE_HOST}). "
            "Use -i to enable interactive mode.",
        )

        general_group.add_argument(
            "--pre-start-environments",
            dest="pre_start_environments",
            type=str,
            default=None,
            nargs="*",
            help="Enables pre-start of environments corresponding to the "
            "MultiTest names passed. Defaults to no environment pre-started.",
        )

        general_group.add_argument(
            "--trace-tests",
            metavar="FILE",
            type=json_load_from_path,
            dest="tracing_tests",
            help="Enable the tracing tests feature. A JSON file containing "
            "file names and line numbers to be watched by the tracer must be "
            "specified.",
        )

        general_group.add_argument(
            "--trace-tests-output",
            metavar="FILE",
            default="-",
            type=str,
            dest="tracing_tests_output",
            help="Specify output file for tests impacted by change in "
            'Testplan pattern format (see "--trace-tests"). Will be ignored '
            'if "--trace-tests" is not specified. Default to standard output.',
        )

        general_group.add_argument(
            "--xfail-tests",
            metavar="FILE",
            type=json_load_from_path,
            help="""
Read a list of testcase name patterns from a JSON files, and mark matching testcases as xfail.
This feature works for MultiTest, GTest and CPPUnit.
A typical input JSON looks like below:
{
    "Fatal GTest:*:*": {
        "reason": "test known to crash",
        "strict": true
    },
    "Flaky GTest:SuiteName:CaseName": {
        "reason": "test not stable",
        "strict": false
    },
    "Fatal MultiTest:Environment Start:Starting": {
        "reason": "env does not start",
        "strict": true,
        "condition": {"error": "While starting driver MyApp\\[app1\\]"}
    },
    "Flaky MultiTest:Suite Name:*": {
        "reason": "everything under that suite flaky",
        "strict": true
    },
    "Flaky MultiTest:Suite Name:Case 1": {
        "reason": "test not stable",
        "strict": false,
        "condition": {
            "failed": {
                "type": "Equal",
                "description": "pattern with number \\d+"
            }
        }
    },
    "Flaky MultiTest:Suite Name:Case 2": {
        "reason": "test not stable",
        "strict": false,
        "condition": {
            "failed": {
                "type": "DictMatch",
                "description": null
            }
        }
    },
}

with each entry looks like:
'{"<Multitest>:<TestSuite>:<testcase>": {"reason": <value>, "strict": <value>[, "condition": <value>]} }'
""",
        )

        general_group.add_argument(
            "--runtime-data",
            metavar="FILE",
            type=_runtime_json_file,
            help="Historical runtime data which will be used for Multitest "
            "auto-part and weight-based Task smart-scheduling with "
            "entries looks like: "
            """
{
    "<Multitest>": {
        "execution_time": 199.99,
        "setup_time": 39.99,
        "teardown_time": 39.99,
        "testcase_count": 10
    },
    ......
}""",
        )

        general_group.add_argument(
            "-r",
            "--resource-monitor",
            dest="resource_monitor",
            default=self._default_options["resource_monitor"],
            action="store_true",
            help="Enables resource monitor",
        )

        general_group.add_argument(
            "--skip-remaining",
            default=self._default_options["skip_strategy"],
            choices=common.SkipStrategy.all_options(),
            dest="skip_strategy",
            help="Make Testplan break from the current execution flow and skip remaining "
            'iterations at certain level (choose one from all the options). "on-error" '
            'make this skip upon exception raised, and "on-failed" make this skip upon '
            'both exception raised and test failure. In other words, "on-failed" has higher '
            "precedence.\n"
            'Use "cases-on-failed"/"cases-on-error" to skip remaining testcases in the '
            "same testsuite when condition is met, execution will resume from the next "
            "testsuite.\n"
            'Use "suites-on-failed"/"suites-on-error" to skip remaining testsuites as '
            "well in the same Multitest when condition is met, execution will resume "
            "from the next Multitest/GTest etc.\n"
            'Use "tests-on-failed"/"tests-on-error" to skip remaining Multitests/GTests '
            "etc. as well (i.e. everything remaining) in the current Testplan when "
            "condition is met.\n"
            'To skip everything and stop executing all further tests use "tests-on-failed".\n',
        )

        filter_group = parser.add_argument_group("Filtering")

        filter_pattern_group = filter_group.add_mutually_exclusive_group()

        filter_pattern_group.add_argument(
            "--patterns",
            action=filtering.PatternAction,
            default=[],
            nargs="+",
            metavar="TEST_FILTER",
            type=str,
            help="""\
Test filter, supports glob notation & multiple arguments.

--patterns <Multitest Name>
--patterns <Multitest Name 1> <Multitest Name 2>
--patterns <Multitest Name 1> --patterns <Multitest Name 2>
--patterns <Multitest Name>:<Suite Name>
--patterns <Multitest Name>:<Suite Name>:<Testcase name>
--patterns <Multitest Name>:*:<Testcase name>
--patterns *:<Suite Name>:<Testcase name>""",
        )

        # NOTE: custom type is applied before custom action
        filter_pattern_group.add_argument(
            "--patterns-file",
            metavar="FILE",
            dest="patterns",
            type=_read_text_file,
            action=filtering.PatternAction,
            help="""\
Test filter supplied in a file, with one pattern per line.

--patterns-file <File>
""",
        )

        filter_group.add_argument(
            "--tags",
            action=filtering.TagsAction,
            default=[],
            nargs="+",
            metavar="TEST_FILTER",
            help="""\
Test filter, runs tests that match ANY of the given tags.

--tags <tag_name_1> --tags <tag_name 2>
--tags <tag_name_1> <tag_category_1>=<tag_name_2>""",
        )

        filter_group.add_argument(
            "--tags-all",
            action=filtering.TagsAllAction,
            default=[],
            nargs="+",
            metavar="TEST_FILTER",
            help="""\
Test filter, runs tests that match ALL of the given tags.

--tags-all <tag_name_1> --tags <tag_name 2>
--tags-all <tag_name_1> <tag_category_1>=<tag_name_2>""",
        )

        ordering_group = parser.add_argument_group("Ordering")

        ordering_group.add_argument(
            "--shuffle",
            nargs="+",
            type=str,
            default=self._default_options["shuffle"],
            choices=[enm.value for enm in ordering.SortType],
            help="Shuffle execution order",
        )

        ordering_group.add_argument(
            "--shuffle-seed",
            metavar="SEED",
            type=float,
            default=self._default_options["shuffle_seed"],
            help="Seed shuffle with a specific value, useful to "
            "reproduce a particular order.",
        )

        report_group = parser.add_argument_group("Reporting")

        report_group.add_argument(
            "--stdout-style",
            **styles.StyleArg.get_parser_context(
                default=self._default_options["stdout_style"]
            ),
        )

        mutex_report_group = report_group.add_mutually_exclusive_group()

        mutex_report_group.add_argument(
            "--report-exclude",
            metavar="{E,F,I,P,S,U,X,A,B,C,e,f,i,p,s,u,x,a,b,c...}",
            dest="reporting_exclude_filter",
            type=str,
            help="Filter out testcases with result status Error (E), "
            "Failed (F), Incomplete (I), Passed (P), Skipped (S), "
            "Unstable (U), Unknown (X), XFail (A), XPass (B) and "
            "XPass-Strict (C) in Testplan report. Use lower-case characters "
            "to only remove assertions while preserving testcase report "
            'entries. E.g. "PS" will remove both passed and skipped testcases, '
            '"ps" will remove assertions of passed and skipped testcases.',
        )

        mutex_report_group.add_argument(
            "--omit-passed",
            nargs=0,
            action=ReportFilterAction.use_filter("p"),
            help='Equivalent to "--report-exclude=p", '
            'cannot be used with "--report-exclude" together.',
        )

        report_group.add_argument(
            "--pdf",
            dest="pdf_path",
            default=self._default_options["pdf_path"],
            metavar="FILE",
            help="File path for PDF report.",
        )

        report_group.add_argument(
            "--pdf-style",
            **styles.StyleArg.get_parser_context(
                default=self._default_options["pdf_style"]
            ),
        )

        report_group.add_argument(
            "--json",
            dest="json_path",
            default=self._default_options["json_path"],
            metavar="FILE",
            help="File path for JSON report.",
        )

        report_group.add_argument(
            "--xml",
            dest="xml_dir",
            default=self._default_options["xml_dir"],
            metavar="DIRECTORY",
            help="Directory path for XML reports.",
        )

        report_group.add_argument(
            "--http",
            dest="http_url",
            default=self._default_options["http_url"],
            metavar="URL",
            help="Web URL for posting report.",
        )

        report_group.add_argument(
            "--dump-failed-tests",
            dest="dump_failed_tests",
            default=self._default_options["dump_failed_tests"],
            metavar="FILE",
            help="File path for storing failed tests.",
        )

        report_group.add_argument(
            "--failed-tests-level",
            default=self._default_options["failed_tests_level"],
            type=lambda s: FailedTestLevel[s.upper()],
            choices=list(FailedTestLevel),
            help="Level of failed tests to be exported.",
        )

        report_group.add_argument(
            "--report-dir",
            default=self._default_options["report_dir"],
            metavar="DIRECTORY",
            help="Target directory for tag filtered report output.",
        )

        report_group.add_argument(
            "-v",
            "--verbose",
            action="store_true",
            default=self._default_options["verbose"],
            help="Enables verbose mode that will also set the stdout-style "
            'option to "detailed".',
        )

        report_group.add_argument(
            "-d",
            "--debug",
            action="store_true",
            default=self._default_options["debug"],
            help="Enables debug mode.",
        )

        report_group.add_argument(
            "-b",
            "--browse",
            action="store_true",
            default=self._default_options["browse"],
            help="Automatically opens report to browse. Must be specified "
            'with "--ui" to open it locally, or upload it to a web server '
            "with a customized exporter which has a `report_url`, or there "
            "will be nothing to open.",
        )

        report_group.add_argument(
            "-u",
            "--ui",
            dest="ui_port",
            nargs="?",
            default=self._default_options["ui_port"],
            const=defaults.WEB_SERVER_PORT,
            type=int,
            help="Starts the web server for the Testplan UI. A port can be "
            "specified, otherwise defaults to {}. A JSON report will be "
            "saved locally.".format(self._default_options["ui_port"]),
        )

        report_group.add_argument(
            "--report-tags",
            nargs="+",
            action=ReportTagsAction,
            default=self._default_options["report_tags"],
            metavar="REPORT_FILTER",
            help="""\
Report filter, generates a separate report (PDF by default)
that match ANY of the given tags.

--report-tags <tag_name_1> --report-tags <tag_name 2>
--report-tags <tag_name_1> <tag_category_1>=<tag_name_2>""",
        )

        report_group.add_argument(
            "--report-tags-all",
            nargs="+",
            action=ReportTagsAction,
            default=self._default_options["report_tags_all"],
            metavar="REPORT_FILTER",
            help="""\
Report filter, generates a separate report (PDF by default)
that match ALL of the given tags.

--report-tags-all <tag_name_1> --report-tags-all <tag_name 2>
--report-tags-all <tag_name_1> <tag_category_1>=<tag_name_2>""",
        )

        report_group.add_argument(
            "--file-log-level",
            choices=LogLevelAction.LEVELS.keys(),
            default=self._default_options["file_log_level"],
            action=LogLevelAction,
            help="Specifies log level for file logs. Set to None to disable "
            "file logging.",
        )

        report_group.add_argument(
            "--label",
            default=self._default_options["label"],
            help="Labels the test report with the given name, "
            'useful to categorize or classify similar reports (aka "run-id").',
        )

        report_group.add_argument(
            "--driver-info",
            action="store_true",
            default=self._default_options["driver_info"],
            help="Display drivers setup / teardown timing and interconnection information in UI report.",
        )

        report_group.add_argument(
            "--code",
            dest="collect_code_context",
            action="store_true",
            default=self._default_options["collect_code_context"],
            help="Collects file path, line number and code context of the assertions.",
        )

        report_group.add_argument(
            "--otel-traces",
            type=lambda s: TraceLevel[s.upper()],
            choices=list(TraceLevel),
            default=self._default_options["otel_traces"],
            help="Enable OpenTelemetry tracing at specified level.",
        )

        report_group.add_argument(
            "--otel-traceparent",
            default=self._default_options["otel_traceparent"],
            help="Optional traceparent for OpenTelemetry traces.",
        )

        report_group.add_argument(
            "--otel-logs",
            action="store_true",
            default=self._default_options["otel_logs"],
            help="Enable OpenTelemetry logging.",
        )

        self.add_arguments(parser)
        return parser

    def parse_args(self) -> argparse.Namespace:
        """
        Generates the parser & return parsed command line args.
        """
        return self.generate_parser().parse_args()

    def process_args(self, namespace: argparse.Namespace) -> Dict:
        """
        Overrides this method to add extra argument processing logic.

        Can be used for interdependent argument processing.

        Testplan uses the result dictionary to initialize the configuration.

        :param namespace: namespace of parsed arguments
        :return: initial configuration
        """
        args = dict(**vars(namespace))

        filter_args = filtering.parse_filter_args(
            parsed_args=args, arg_names=("tags", "tags_all", "patterns")
        )

        if filter_args:
            args["test_filter"] = filter_args

        # Cmdline supports shuffle ordering only for now
        if args.get("shuffle"):
            args["test_sorter"] = ordering.ShuffleSorter(
                seed=args["shuffle_seed"], shuffle_type=args["shuffle"]
            )

        # Set stdout style and logging level options according to
        # verbose/debug parameters. Debug output should be a superset of
        # verbose output, i.e. running with just "-d" should automatically
        # give you all "-v" output plus extra DEBUG logs.
        if args["verbose"] or args["debug"]:
            args["stdout_style"] = styles.Style(
                styles.StyleEnum.ASSERTION_DETAIL,
                styles.StyleEnum.ASSERTION_DETAIL,
            )
            if args["debug"]:
                args["logger_level"] = logger.DEBUG
            elif args["verbose"]:
                args["logger_level"] = logger.INFO

        if args["list"] and not args["test_lister"]:
            args["test_lister"] = listing.NameLister()

        if (
            args["interactive_port"] is not None
            and args["tracing_tests"] is not None
        ):
            warnings.warn(
                "Tracing tests feature not available in interactive mode."
            )
            args["tracing_tests"] = None

        return args


class LogLevelAction(argparse.Action):
    """
    Custom parser action to convert from a string log level to its int value,
    e.g. "DEBUG" -> 10. The level can also be specified as "NONE", which will
    be stored internally as None.
    """

    # Copy our logger levels but add a special-case value NONE to disable
    # file logging entirely.
    LEVELS = logger.TestplanLogger.LEVELS.copy()
    LEVELS["NONE"] = None

    def __call__(
        self,
        parser: argparse.ArgumentParser,
        namespace: argparse.Namespace,
        values: Union[str, Sequence[Any], None],
        option_string: Optional[str] = None,
    ) -> None:
        """Store the log level value corresponding to the level's name."""
        setattr(namespace, self.dest, self.LEVELS[values])  # type: ignore[index]


def _read_text_file(file: str) -> List[str]:
    with open(file, "r") as fp:
        return fp.read().splitlines()


runtime_schema = schema.Schema(
    {
        str: {
            "execution_time": schema.Or(int, float),
            "setup_time": schema.Or(int, float),
            "teardown_time": schema.Or(int, float),
            schema.Optional("testcase_count"): int,
        }
    }
)


def _runtime_json_file(file: str) -> Dict[str, Any]:
    runtime_info = json_load_from_path(file)
    if runtime_schema.is_valid(runtime_info):
        return runtime_info
    raise RuntimeError("Unexpected runtime file format!")
