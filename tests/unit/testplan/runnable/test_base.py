import collections
import os

import psutil
import pytest

from testplan.base import TestplanMock
from testplan.common.report import ReportCategories
from testplan.common.utils.exceptions import RunpathInUseError
from testplan.report import Status
from testplan.report.testing import TestGroupReport
from testplan.runners.pools.tasks import Task, TaskResult
from testplan.runnable.base import (
    result_for_failed_task,
    TestRunner,
)
from testplan.testing.listing import SimpleJsonLister
from testplan.testing.multitest import MultiTest, suite


# Only the fields _is_remote_process_alive() looks at. Declared here rather
# than reusing psutil's own namedtuple, whose location is a private detail
# that has moved between psutil releases.
_Addr = collections.namedtuple("_Addr", ["ip", "port"])
_Conn = collections.namedtuple("_Conn", ["status", "raddr"])


def _established_conn(host: str, port: int) -> _Conn:
    """Build an ESTABLISHED connection record pointing at host:port."""
    return _Conn(
        status=psutil.CONN_ESTABLISHED, raddr=_Addr(ip=host, port=port)
    )


@pytest.mark.parametrize("host", [None, "localhost"])
def test_interactive_handler_host(mocker, host):
    """Only explicitly configured hosts add a new handler argument."""
    pytest.importorskip("flask_restx")
    pytest.importorskip("cheroot")
    handler = mocker.Mock()
    runner = TestRunner(
        name="plan",
        interactive_port=0,
        interactive_host=host,
        interactive_handler=handler,
        interactive_block=False,
    )
    mocker.patch("testplan.common.entity.base.threading")
    runner.run()
    options = {} if host is None else {"http_host": host}
    handler.assert_called_once_with(
        target=runner, http_port=0, pre_start_environments=None, **options
    )


def test_result_for_failed_task():
    task = Task(
        target="dummy_target",
        module="dummy_module",
        path="/dummy/path",
        uid="test_task_uid",
    )

    failed_result = TaskResult(
        task=task,
        status=False,
        reason="Worker crashed unexpectedly",
    )

    result = result_for_failed_task(failed_result)

    assert result.report is not None
    assert result.report.name == "test_task_uid"
    assert result.report.category == ReportCategories.ERROR
    assert result.report.status_override == Status.ERROR


class TestPidFileCheck:
    """Tests for PID file checking functionality"""

    def test_check_pidfile_no_file(self, tmpdir):
        """Test when no PID file exists"""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")
        plan._check_pidfile()

    def test_check_pidfile_empty_file(self, tmpdir):
        """Test when PID file is empty"""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        with open(plan._pidfile_path, "w") as f:
            f.write("")

        plan._check_pidfile()

    def test_check_pidfile_invalid_content(self, tmpdir):
        """Test when PID file contains invalid content"""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        with open(plan._pidfile_path, "w") as f:
            f.write("not_a_number")

        plan._check_pidfile()

    def test_check_pidfile_current_process(self, tmpdir):
        """Test when PID file contains current process PID"""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        current_pid = os.getpid()
        with open(plan._pidfile_path, "w") as f:
            f.write(str(current_pid))

        plan._check_pidfile()

    def test_check_pidfile_stale_pid(self, tmpdir):
        """Test when PID file contains a non-existent PID"""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        fake_pid = 999999
        while psutil.pid_exists(fake_pid):
            fake_pid += 1

        with open(plan._pidfile_path, "w") as f:
            f.write(str(fake_pid))

        plan._check_pidfile()

    def test_check_pidfile_another_process(self, tmpdir):
        """Test when PID file contains another running process PID"""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        current_pid = os.getpid()
        other_pid = None
        for proc in psutil.process_iter(["pid"]):
            if proc.pid != current_pid and proc.pid != 1:
                other_pid = proc.pid
                break

        if other_pid is None:
            pytest.skip("Could not find another running process for testing")

        with open(plan._pidfile_path, "w") as f:
            f.write(str(other_pid))

        with pytest.raises(
            RunpathInUseError,
            match=f"Another testplan instance with PID {other_pid}",
        ):
            plan._check_pidfile()

    def test_check_pidfile_stale_remote_process(self, tmpdir, mocker):
        """
        Test PID file with stale remote process {host}:{port};{pid} format.

        Verifies that when a PID file contains remote process information but
        the SSH connection (identified by host:port) is no longer ESTABLISHED,
        the check passes and allows the new testplan to proceed.
        """
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        # Stub out the connection table rather than reading the real one:
        # enumerating system-wide sockets needs root on macOS, and on any
        # platform the result depends on whatever the host happens to be
        # doing at the time.
        mocker.patch.object(psutil, "net_connections", return_value=[])

        fake_host = "192.0.2.1"
        fake_port = 65432

        fake_pid = 999999
        while psutil.pid_exists(fake_pid):
            fake_pid += 1

        with open(plan._pidfile_path, "w") as f:
            f.write(f"{fake_host}:{fake_port};{fake_pid}")

        plan._check_pidfile()

    def test_check_pidfile_active_remote_process(self, tmpdir, mocker):
        """
        Test PID file with active remote process {host}:{port};{pid} format.

        Verifies that when a PID file contains remote process information and
        an ESTABLISHED TCP connection to the specified host:port exists,
        a RunpathInUseError is raised to prevent concurrent testplan execution
        using the same runpath.
        """
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        # Present a single ESTABLISHED connection to the address recorded in
        # the PID file. Using the real connection table would need root on
        # macOS and would skip entirely on an otherwise idle host.
        active_host, active_port = "192.0.2.1", 65432
        active_conn = _established_conn(active_host, active_port)
        mocker.patch.object(
            psutil, "net_connections", return_value=[active_conn]
        )

        fake_pid = 999999
        while psutil.pid_exists(fake_pid):
            fake_pid += 1

        with open(plan._pidfile_path, "w") as f:
            f.write(
                f"{active_conn.raddr.ip}:{active_conn.raddr.port};{fake_pid}"
            )

        # Should raise because the connection exists
        with pytest.raises(
            RunpathInUseError,
            match=f"Another testplan instance on {active_conn.raddr.ip}",
        ):
            plan._check_pidfile()


class TestRemovePidFile:
    """Tests for PID file removal on testplan exit."""

    def test_remove_pidfile_current_process(self, tmpdir):
        """PID file containing our own PID is deleted."""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        with open(plan._pidfile_path, "w") as f:
            f.write(str(os.getpid()))

        plan._remove_pidfile()
        assert not os.path.exists(plan._pidfile_path)

    def test_remove_pidfile_different_pid_not_removed(self, tmpdir):
        """PID file containing a different PID is left untouched."""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        other_pid = os.getpid() + 1
        with open(plan._pidfile_path, "w") as f:
            f.write(str(other_pid))

        plan._remove_pidfile()
        assert os.path.exists(plan._pidfile_path)

    def test_remove_pidfile_no_file(self, tmpdir):
        """No error when PID file does not exist."""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._runpath = str(tmpdir)
        plan._pidfile_path = os.path.join(plan._runpath, "testplan.pid")

        plan._remove_pidfile()  # must not raise

    def test_remove_pidfile_no_attribute(self):
        """No error when _pidfile_path attribute was never set."""
        plan = TestRunner(name="test", parse_cmdline=False)
        plan._remove_pidfile()  # must not raise


class TestMetadataCollection:
    """Per-test metadata is only accumulated when a metadata-based lister is active."""

    def _build_multitest(self, name="MT"):
        @suite.testsuite
        class Suite:
            @suite.testcase
            def case(self, env, result):
                pass

        return MultiTest(name=name, suites=[Suite()])

    def test_no_lister_skips_metadata(self, mockplan):
        """Without a lister, ``get_test_metadata`` stays empty after ``add``."""
        mockplan.add(self._build_multitest("plain"))
        assert mockplan.runnable.get_test_metadata() == []

    def test_metadata_lister_populates_metadata(self, runpath):
        """A metadata-based lister causes per-test metadata to be collected."""
        plan = TestplanMock(
            "metadata_listing", runpath=runpath, test_lister=SimpleJsonLister()
        )
        plan.add(self._build_multitest("listed"))
        metadata = plan.runnable.get_test_metadata()
        assert len(metadata) == 1
        assert metadata[0].name == "listed"
