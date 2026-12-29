#!/usr/bin/env python

import os
import re
import subprocess
import sys

from testplan import test_plan
from testplan.common.remote.remote_driver import RemoteDriver
from testplan.common.remote.remote_runtime import PipBasedBuilder
from testplan.common.remote.remote_service import RemoteService
from testplan.common.utils.context import context
from testplan.testing.multitest import MultiTest, testcase, testsuite
from testplan.testing.multitest.driver.app import App
from testplan.testing.multitest.driver.tcp import TCPClient, TCPServer

REMOTE_HOST = os.environ["TESTPLAN_REMOTE_HOST"]
APP_CODE = (
    "import os, sys;"
    "print('env=' + os.environ['SERVER_PORT'], 'arg=' + sys.argv[1])"
)


@testsuite
class ContextSuite:
    @testcase
    def send_and_receive(self, env, result):
        env.server.accept_connection()
        env.client.send_text("hello")
        result.equal(env.server.receive_text(), "hello", "Server received")

    @testcase
    def app_context(self, env, result):
        port = str(env.server.port)
        result.equal(env.app.extracts["env"], port, "Port in env")
        result.equal(env.app.extracts["arg"], port, "Port in args")


@test_plan(
    name="RemoteDriverContext", json_path="report.json", driver_info=True
)
def main(plan):
    remote_service = RemoteService(
        "rmt_svc",
        REMOTE_HOST,
        clean_remote=True,
        remote_runtime_builder=PipBasedBuilder(
            python_base_bin=sys.base_prefix + "/bin/python3",
            overridden_deps=[
                p
                for p in subprocess.check_output(
                    [sys.executable, "-m", "uv", "pip", "freeze"]
                )
                .decode()
                .splitlines()
                if "sphinx" not in p
            ],
            transfer_exclude=["*.venv*", "*node_modules*", "*.git*", "*doc/*"],
        ),
    )
    plan.add_remote_service(remote_service)

    port = context("server", "{{port}}")
    plan.add(
        MultiTest(
            name="Remote Context Test",
            suites=ContextSuite(),
            environment=[
                RemoteDriver(
                    remote_service=remote_service,
                    driver_cls=TCPServer,
                    name="server",
                    host=REMOTE_HOST,
                ),
                RemoteDriver(
                    remote_service=remote_service,
                    driver_cls=TCPClient,
                    name="client",
                    host=context("server", "{{host}}"),
                    port=port,
                ),
                RemoteDriver(
                    remote_service=remote_service,
                    driver_cls=App,
                    name="app",
                    binary=sys.base_prefix + "/bin/python3",
                    args=["-c", APP_CODE, port],
                    env={"SERVER_PORT": port},
                    stdout_regexps=[
                        re.compile(r"env=(?P<env>\d+) arg=(?P<arg>\d+)")
                    ],
                    expected_retcode=0,
                ),
            ],
        )
    )


if __name__ == "__main__":
    sys.exit(main().exit_code)
