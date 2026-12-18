"""TODO."""

import os
import queue
import random
import time
from unittest import mock

import pytest
import zmq

from testplan import Task
from testplan.common.serialization import deserialize, serialize
from testplan.common.utils.path import default_runpath
from testplan.runners.pools import base as pools_base
from testplan.runners.pools import communication, connection
from testplan.runners.pools.base import TaskQueue
from testplan.testing.common import SkipStrategy
from tests.unit.testplan.runners.pools.tasks.data.sample_tasks import Runnable


def test_task_queue():
    task_queue = TaskQueue()
    uids = [
        "abc",
        "def",
        "xyz",
    ]
    random.shuffle(uids)

    for uid in uids:
        for priority in [3, 2, 1]:
            task_queue.put(priority, uid)

    for priority in [1, 2, 3]:
        for uid in uids:
            assert task_queue.get() == (priority, uid)


def test_pool_basic():
    dirname = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(dirname, "tasks", "data", "relative")

    task1 = Task(target=Runnable(5))
    task2 = Task(
        target="Runnable",
        module="sample_tasks",
        path=path,
        args=(10,),
        kwargs=dict(multiplier=3),
    )

    assert task1.materialize().run().report.val == 10
    assert task2.materialize().run().report.val == 30

    pool = pools_base.Pool(
        name="MyPool", size=4, runpath=default_runpath, allow_task_rerun=False
    )
    pool.cfg.set_local("skip_strategy", SkipStrategy.noop())
    pool.add(task1, uid=task1.uid())
    pool.add(task2, uid=task2.uid())
    assert pool._input[task1.uid()] is task1
    assert pool._input[task2.uid()] is task2

    with pool:
        while pool.ongoing:
            pass

    assert (
        pool.get(task1.uid()).result.report.val
        == pool.results[task1.uid()].result.report.val
        == 10
    )
    assert (
        pool.get(task2.uid()).result.report.val
        == pool.results[task2.uid()].result.report.val
        == 30
    )


class ControllableWorker(pools_base.Worker):
    """
    Custom worker tweaked to give the testbed fine-grained control of messages
    sent to the pool.
    """

    def __init__(self, **kwargs):
        self._is_alive = False
        self._restart_count = 0
        super(ControllableWorker, self).__init__(**kwargs)

    def starting(self):
        """Override starting() so that no work loop is started."""
        self._is_alive = True
        self.status.change(self.STATUS.STARTED)

    def stopping(self):
        """
        Override stopping() so that it doesn't attempt to stop the work loop.
        """
        self._is_alive = False
        self.status.change(self.STATUS.STOPPED)

    def restart(self):
        self._restart_count += 1
        self._is_alive = True

    @property
    def is_alive(self):
        """We control whether the Worker is alive."""
        return self._is_alive


class TestPoolIsolated:
    """
    Test the Pool class in isolation, using a custom testbed worker that allows
    us to send in individual worker requests and check their responses.
    """

    def test_mainline(self):
        """
        Test mainline message flow between a worker and its Pool. The worker
        polls for a task and when one is received, the worker sends back the
        results of executing that task.
        """
        pool = pools_base.Pool(
            name="MyPool", size=1, worker_type=ControllableWorker
        )
        pool.cfg.set_local("skip_strategy", SkipStrategy.noop())

        # Start the pool via its context manager - this starts the Pool's main
        # work loop in a separate thread.
        with pool:
            assert pool.is_alive and pool.active
            assert pool.status == pool.status.STARTED

            # Retrieve the only worker assigned to this pool.
            assert len(pool._workers) == 1
            worker = pool._workers["0"]
            assert worker.is_alive and worker.active
            assert worker.status == worker.status.STARTED

            msg_factory = communication.Message(**worker.metadata)

            # Send a TaskPullRequest from the worker to the Pool. The Pool
            # should respond with an Ack since no Tasks have been added yet.
            received = worker.transport.send_and_receive(
                msg_factory.make(msg_factory.TaskPullRequest, data=1)
            )
            assert received.cmd == communication.Message.Ack

            # Add a task to the pool.
            task1 = Task(target=Runnable(5))
            pool.add(task1, uid=task1.uid())

            # Send in another TaskPullRequest - the Pool should respond with
            # the task we just added.
            received = worker.transport.send_and_receive(
                msg_factory.make(msg_factory.TaskPullRequest, data=1)
            )
            assert received.cmd == communication.Message.TaskSending
            assert len(received.data) == 1
            assert received.data[0] == task1

            # Execute the task and send back the TaskResults.
            task_result = worker.execute(task1)
            results = [task_result]
            received = worker.transport.send_and_receive(
                msg_factory.make(msg_factory.TaskResults, data=results)
            )
            assert received.cmd == communication.Message.Ack

            # Check that the pool now has the results stored.
            assert pool._results[task1.uid()] == task_result

        # The Pool and its work loop should be stopped on exiting the context
        # manager.
        assert pool.status == pool.status.STOPPED

    def test_restart_worker_inactive(self):
        pool = pools_base.Pool(
            name="MyPool", size=1, worker_type=ControllableWorker
        )
        pool._start_monitor_thread = False

        with pool:
            worker = pool._workers["0"]
            assert pool._query_worker_status(worker) == ("active", None)

            worker._is_alive = False
            assert pool._query_worker_status(worker) == (
                "inactive",
                "Decommission {}, handler no longer alive".format(worker),
            )

            assert pool._handle_inactive(worker, "test restart") == True
            assert worker._restart_count == 1

    def test_restart_pool_stopping(self):
        pool = pools_base.Pool(
            name="MyPool", size=1, worker_type=ControllableWorker
        )
        pool._start_monitor_thread = False

        with pool:
            worker = pool._workers["0"]

        assert worker._restart_count == 0

    def test_inactive_worker_message_replies_stop(self):
        """
        A message from an inactive worker must not reach any _handle_* —
        the pool must immediately reply Stop and leave scheduler state
        intact.
        """
        pool = pools_base.Pool(
            name="MyPool", size=1, worker_type=ControllableWorker
        )
        pool.cfg.set_local("skip_strategy", SkipStrategy.noop())
        pool._start_monitor_thread = False

        with pool:
            worker = pool._workers["0"]
            task = Task(target=Runnable(5))
            pool.add(task, uid=task.uid())

            # Flip the worker into the same state as a treadmill-aborted
            # worker: entity.active returns False.
            worker._should_abort = True
            assert not worker.active

            msg_factory = communication.Message(**worker.metadata)

            # Heartbeat from inactive worker → expect Stop, last_heartbeat
            # unchanged.
            prev_hb = worker.last_heartbeat
            received = worker.transport.send_and_receive(
                msg_factory.make(msg_factory.Heartbeat, data=time.time())
            )
            assert received.cmd == communication.Message.Stop
            assert worker.last_heartbeat == prev_hb

            # TaskPullRequest from inactive worker → expect Stop, task
            # stays in unassigned (i.e. not orphaned).
            unassigned_before = pool.unassigned.size()
            received = worker.transport.send_and_receive(
                msg_factory.make(msg_factory.TaskPullRequest, data=1)
            )
            assert received.cmd == communication.Message.Stop
            assert pool.unassigned.size() == unassigned_before

    def test_inactive_worker_with_disconnected_transport(self):
        """
        If the worker's transport is already disconnected when the pool
        processes a late message, ``worker.respond`` is a silent no-op
        on ``QueueClient`` (and unwedges the REP on ``ZMQClientProxy``).
        ``handle_request`` must complete normally and leave scheduler
        state intact.
        """
        pool = pools_base.Pool(
            name="MyPool", size=1, worker_type=ControllableWorker
        )
        pool.cfg.set_local("skip_strategy", SkipStrategy.noop())
        pool._start_monitor_thread = False

        with pool:
            worker = pool._workers["0"]
            task = Task(target=Runnable(5))
            pool.add(task, uid=task.uid())

            # Both entity and transport inactive — matches state after
            # _decommission_worker + worker.abort().
            worker._should_abort = True
            worker.transport.disconnect()
            assert not worker.active
            assert not worker.transport.active

            msg_factory = communication.Message(**worker.metadata)
            request = msg_factory.make(msg_factory.TaskPullRequest, data=1)

            unassigned_before = pool.unassigned.size()

            # Drive handle_request directly — exceptions would propagate
            # here (the _loop try/except would otherwise swallow them).
            pool.handle_request(request)

            assert pool.unassigned.size() == unassigned_before

    def test_handle_request_handler_raises_with_disconnected_transport(self):
        """
        Handler raises and disconnects mid-flight; handle_request must
        swallow and the silent-drop in QueueClient.respond must leave
        no stale response queued.
        """
        pool = pools_base.Pool(
            name="MyPool", size=1, worker_type=ControllableWorker
        )
        pool.cfg.set_local("skip_strategy", SkipStrategy.noop())
        pool._start_monitor_thread = False

        with pool:
            worker = pool._workers["0"]

            def evil_handler(w, req, resp):
                w.transport.disconnect()
                raise RuntimeError("simulated handler failure")

            pool._request_handlers[communication.Message.ConfigRequest] = (
                evil_handler
            )

            msg_factory = communication.Message(**worker.metadata)
            request = msg_factory.make(msg_factory.ConfigRequest, data=None)

            pool.handle_request(request)

            assert worker.transport.responses == []


def test_loop_survives_failed_requests():
    """
    An exception from accept() or handle_request() is logged, the request
    is answered with Stop and the loop goes on serving.
    """
    pool = pools_base.Pool(name="MyPool", size=1)
    pool._start_monitor_thread = False
    pool._exit_loop = False
    pool.cfg.set_local("active_loop_sleep", 0)
    good = communication.Message(index="0").make(
        communication.Message.Heartbeat
    )
    events = iter([RuntimeError("accept failed"), good, good])

    def accept():
        event = next(events, None)
        if event is None:
            pool._exit_loop = True
            return None
        if isinstance(event, Exception):
            raise event
        return event

    pool._conn = mock.MagicMock()
    pool._conn.accept.side_effect = accept
    handled = []

    def handle_request(msg):
        handled.append(msg)
        if len(handled) == 1:
            raise KeyError("unknown worker")

    with mock.patch.object(pool, "handle_request", side_effect=handle_request):
        pool._loop()

    assert handled == [good, good]
    assert pool._conn.abandon_request.call_count == 2


def test_zmq_proxy_respond_disconnected_sends_stop():
    """
    Disconnected proxy: respond unwedges the REP by sending Stop on
    the retained socket instead of raising.
    """
    server = connection.ZMQServer()
    server._sock = mock.MagicMock()
    server._address = "127.0.0.1:0"

    proxy = connection.ZMQClientProxy()
    proxy.connect(server)
    proxy.disconnect()

    msg = communication.Message().make(
        communication.Message.TaskSending, data=["task"]
    )
    proxy.respond(msg)

    server._sock.send.assert_called_once()
    decoded = deserialize(server._sock.send.call_args[0][0])
    assert decoded.cmd == communication.Message.Stop


def test_zmq_proxy_respond_after_disconnect_unwedges_real_rep():
    """
    Real REP/REQ pair: after recv, REP is in must-send-next. Disconnect +
    respond must put the REP back into recv-state — a second cycle would
    EFSM otherwise.
    """
    ctx = zmq.Context()
    rep = ctx.socket(zmq.REP)
    rep.RCVTIMEO = 1000
    port = rep.bind_to_random_port("tcp://127.0.0.1")
    req = ctx.socket(zmq.REQ)
    req.RCVTIMEO = 1000
    req.connect(f"tcp://127.0.0.1:{port}")
    try:
        heartbeat = communication.Message().make(
            communication.Message.Heartbeat, data=1
        )
        req.send(serialize(heartbeat))
        assert deserialize(rep.recv()).cmd == communication.Message.Heartbeat

        proxy = connection.ZMQClientProxy()
        proxy.connection = rep
        proxy.active = True
        proxy.disconnect()
        proxy.respond(
            communication.Message().make(
                communication.Message.TaskSending, data=["task"]
            )
        )

        # Drain the substituted Stop so REQ is back in send-state.
        assert deserialize(req.recv()).cmd == communication.Message.Stop

        # If REP weren't unwedged, this recv would raise EFSM.
        req.send(serialize(heartbeat))
        assert deserialize(rep.recv()).cmd == communication.Message.Heartbeat
    finally:
        req.close()
        rep.close()
        ctx.destroy()


def test_rerun_exclusion_does_not_block_other_tasks():
    pool = pools_base.Pool(
        name="MyPool", size=1, worker_type=ControllableWorker
    )
    pool.cfg.set_local("skip_strategy", SkipStrategy.noop())
    with pool:
        worker = pool._workers["0"]
        blocked = Task(target=Runnable(5), rerun_on_different_runner=True)
        blocked._failed_runners.add((pool.uid(), worker.uid()))
        available = Task(target=Runnable(10))
        pool.add(blocked, blocked.uid())
        pool.add(available, available.uid())
        msg = communication.Message(**worker.metadata)
        response = worker.transport.send_and_receive(
            msg.make(msg.TaskPullRequest, data=1)
        )
        assert response.cmd == msg.TaskSending
        assert response.data == [available]
        assert pool.unassigned.size() == 1
        assert pool._task_reassign_cnt[blocked.uid()] == 0
        assert blocked.rerun_cnt == 0


@pytest.mark.parametrize("eligible", [False, True])
def test_queued_rerun_after_worker_availability_changes(eligible):
    from testplan import TestplanMock
    from testplan.common.report import RuntimeStatus, Status
    from testplan.report import (
        ReportCategories,
        TestCaseReport,
        TestGroupReport,
    )
    from testplan.runners.pools.tasks import TaskResult
    from testplan.testing.base import TestResult

    plan = TestplanMock("rerun-report")
    pool = pools_base.Pool(name="pool", size=2)
    plan.add_resource(pool)
    task = Task(
        target=Runnable(5), rerun_limit=2, rerun_on_different_runner=True
    )
    uid = plan.schedule(task=task, resource="pool")
    # Drive pool handlers directly, without worker threads or transport.
    pool.status.change(pool.status.STARTING)
    pool.status.change(pool.status.STARTED)
    assert pool.unassigned.get()[1] == uid
    worker = mock.Mock()
    worker.uid.return_value = "first"
    worker.host = "host"
    worker.assigned = {uid}

    report = TestGroupReport(
        name="attempt", category=ReportCategories.MULTITEST
    )
    suite = TestGroupReport(name="suite", category=ReportCategories.TESTSUITE)
    suite.append(TestCaseReport(name="case", status_override=Status.FAILED))
    report.append(suite)
    with report.timer.record("run"):
        pass
    result = TestResult()
    result.run = True
    result.report = report
    failed = TaskResult(task=task, result=result, status=True)
    message = communication.Message()
    with mock.patch.object(pool, "_has_rerun_worker", return_value=True):
        pool._handle_taskresults(
            worker,
            message.make(message.TaskResults, data=[failed]),
            communication.Message(),
        )
    assert pool._pending_reruns == {uid}
    assert task.rerun_cnt == 0
    assert pool.unassigned.size() == 1
    history = list(pool.results.values())
    assert len(history) == 1
    historical_report = history[0].result.report
    before = historical_report.serialize()

    worker.uid.return_value = "second"
    with mock.patch.object(pool, "_has_rerun_worker", return_value=eligible):
        pool._handle_taskpull_request(
            worker,
            message.make(message.TaskPullRequest, data=1),
            communication.Message(),
        )
    assert not pool._pending_reruns
    assert historical_report.serialize() == before
    if eligible:
        assert task.rerun_cnt == 1
        assert uid not in pool.results
        assert uid in worker.assigned
        assert worker.respond.call_args.args[0].data == [task]
    else:
        assert task.rerun_cnt == 0
        assert uid not in pool.ongoing
        assert pool.unassigned.size() == 0
        assert len(pool.results) == 2
        final = pool.results[uid]
        assert final is not failed
        assert not final.status
        assert not final.result.run
        assert final.result.report.status == Status.INCOMPLETE
        assert final.result.report.runtime_status == RuntimeStatus.NOT_RUN
        assert not final.result.report.entries
        assert not final.result.report.timer
        assert "Rerun not started: no eligible runner remains" in final.reason
