import re
import sys
import threading
from types import SimpleNamespace

import pytest
import rpyc
from rpyc.core.service import ClassicClient
from rpyc.utils.server import ThreadedServer

from testplan import TestplanMock
from testplan.common.remote.remote_driver import RemoteDriver
from testplan.common.remote.remote_service import RemoteService
from testplan.common.utils.context import context
from testplan.common.utils.match import LogMatcher
from testplan.testing.multitest import MultiTest, testcase, testsuite
from testplan.testing.multitest.driver.app import App
from testplan.testing.multitest.driver.base import Driver, DriverConfig
from testplan.testing.multitest.driver.tcp import TCPClient, TCPServer


@pytest.fixture
def remote_service(tmp_path):
    server = ThreadedServer(
        rpyc.SlaveService, hostname="127.0.0.1", port=0, auto_register=False
    )
    server.listener.listen(5)
    thread = threading.Thread(target=server.start, daemon=True)
    thread.start()
    connection = rpyc.connect(
        "127.0.0.1",
        server.port,
        service=ClassicClient,
        config=RemoteService("svc", "127.0.0.1").rpyc_config,
    )
    yield SimpleNamespace(
        rpyc_connection=connection, _remote_resource_runpath=str(tmp_path)
    )
    connection.close()
    server.close()
    thread.join(timeout=5)


def _assert_passed(plan):
    success = plan.run().success
    assert success, "\n".join(
        log["message"] for log in plan.report.flattened_logs
    )


@testsuite
class TCPSuite:
    @testcase
    def exchange(self, env, result):
        env.server.accept_connection()
        env.client.send_text("hello")
        result.equal(env.server.receive_text(), "hello")
        result.true(env.client.cfg.active_loop_sleep > 0)


@pytest.mark.parametrize("remote", ["server", "client"])
def test_remote_tcp_driver(remote_service, remote):
    def make(cls, **options):
        if options["name"] == remote:
            return RemoteDriver(remote_service, cls, **options)
        return cls(**options)

    server = make(TCPServer, name="server")
    client = make(
        TCPClient,
        name="client",
        host=context("server", "{{host}}"),
        port=context("server", "{{port}}"),
    )
    plan = TestplanMock(name="plan", driver_info=True)
    plan.add(
        MultiTest(
            name="mt",
            suites=[TCPSuite()],
            environment=[server, client],
            dependencies={server: client},
        )
    )
    _assert_passed(plan)


@testsuite
class AppSuite:
    @testcase
    def output(self, env, result):
        result.equal(env.app.extracts["arg"], str(env.server.port))


def test_remote_app_options(remote_service):
    port = context("server", "{{port}}")
    code = "import sys; print('arg=' + sys.argv[1])"
    plan = TestplanMock(name="plan")
    plan.add(
        MultiTest(
            name="mt",
            suites=[AppSuite()],
            environment=[
                TCPServer(name="server"),
                RemoteDriver(
                    remote_service,
                    App,
                    name="app",
                    binary=sys.executable,
                    args=["-c", code, port],
                    stdout_regexps=[re.compile(r"arg=(?P<arg>\d+)")],
                    expected_retcode=0,
                ),
            ],
        )
    )
    _assert_passed(plan)


class EchoConfig(DriverConfig):
    @classmethod
    def get_options(cls):
        return {}


class EchoDriver(Driver):
    CONFIG = EchoConfig

    def read(self, obj):
        return obj.value


def test_script_functions_copied(remote_service):
    driver = RemoteDriver(remote_service, EchoDriver, name="echo")
    holder = SimpleNamespace(value={"convert": lambda text: text.upper()})
    assert driver.read(holder)["convert"]("a") == "A"


class LogDriver(EchoDriver):
    def open_log(self, path):
        self.log_matcher = LogMatcher(path)


@testsuite
class LogSuite:
    @testcase
    def match(self, env, result):
        regex = re.compile(r"HELLO (\w+)", re.IGNORECASE)
        result.logfile.match(env.log.log_matcher, regex, timeout=1)
        env.log.log_matcher.seek_sof()
        result.true(env.log.log_matcher.match(regex, timeout=1))
        env.log.log_matcher.seek_sof()
        env.log.log_matcher.not_match(re.compile("absent"), timeout=0.1)


def test_remote_log_matcher(remote_service, tmp_path):
    log = tmp_path / "app.log"
    log.write_text("hello world\n")
    driver = RemoteDriver(remote_service, LogDriver, name="log")
    driver.open_log(str(log))
    plan = TestplanMock(name="plan")
    plan.add(MultiTest(name="mt", suites=[LogSuite()], environment=[driver]))
    _assert_passed(plan)


def test_peer_cannot_use_controller(remote_service):
    remote = RemoteDriver(remote_service, EchoDriver, name="echo")
    mt = MultiTest(
        name="mt",
        suites=[TCPSuite()],
        environment=[App(name="local", binary=sys.executable), remote],
    )
    mt._build_environment()
    run = remote_service.rpyc_connection.eval

    for obj in (mt, mt.cfg, mt.resources, mt.resources.local):
        for name in ("cfg", "set_local", "start", "local", "parent"):
            with pytest.raises(AttributeError):
                run("getattr")(obj, name)

    assert run("lambda d: d.cfg.parent.name")(remote._handle) == "mt"
    for name in ("set_local", "parent", "_options", "environment", "suites"):
        with pytest.raises(AttributeError):
            run("lambda d, n: getattr(d.cfg.parent, n)")(remote._handle, name)
    run("lambda d: setattr(d.cfg.parent, 'name', 'x')")(remote._handle)
    assert mt.cfg.name == "mt"
