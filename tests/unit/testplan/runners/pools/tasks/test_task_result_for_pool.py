"""Tests for TaskResult.for_pool, the copy a worker sends to its pool."""

from collections import OrderedDict
from dataclasses import dataclass

from testplan.common.serialization import deserialize_restricted, serialize
from testplan.report import TestGroupReport
from testplan.runners.pools.tasks import Task, TaskResult
from testplan.testing.base import TestResult


class _CustomError(Exception):
    pass


class _Custom:
    def __str__(self):
        return "custom value"


@dataclass
class _DuckResult:
    report: object


def _test_result():
    result = TestResult()
    result.report = TestGroupReport(name="group")
    result.run = True
    return result


def _task():
    return Task(
        target="make_test", module="some.module", args=(lambda: 1,), kwargs={}
    )


def test_sends_only_the_task_uid():
    task = _task()
    original = TaskResult(task=task, result=_test_result(), status=True)

    sent = original.for_pool()

    assert sent.task.uid() == task.uid()
    assert sent.task._target is None
    assert sent.task.args == ()
    assert sent.uid() == original.uid()
    assert sent.status is True
    assert sent.result.report.name == "group"
    assert original.task is task
    loaded = deserialize_restricted(serialize(sent))
    assert loaded.task.uid() == task.uid()


def test_unaccepted_step_results_and_errors_are_replaced():
    result = _test_result()
    result.step_results = OrderedDict(
        none=None,
        number=3,
        error=ValueError("bad"),
        custom_error=_CustomError("worse"),
        other=_Custom(),
    )
    result.run = _CustomError("boom")
    original = TaskResult(task=_task(), result=result, status=True)

    sent = original.for_pool()

    steps = sent.result.step_results
    assert list(steps) == ["none", "number", "error", "custom_error", "other"]
    assert steps["none"] is None and steps["number"] == 3
    assert type(steps["error"]) is ValueError
    assert steps["error"].args == ("bad",)
    assert type(steps["custom_error"]) is RuntimeError
    assert str(steps["custom_error"]) == "_CustomError: worse"
    assert steps["other"] == "custom value"
    assert type(sent.result.run) is RuntimeError
    assert str(sent.result.run) == "_CustomError: boom"
    assert isinstance(result.step_results["custom_error"], _CustomError)
    assert isinstance(result.run, _CustomError)
    deserialize_restricted(serialize(sent))


def test_unsendable_result_becomes_a_failure():
    task = _task()
    original = TaskResult(
        task=task, result=_DuckResult(report=None), status=True
    )

    sent = original.for_pool()

    assert sent.status is False
    assert sent.result is None
    assert "cannot be sent to the pool" in sent.reason
    assert "_DuckResult" in sent.reason
    assert sent.task.uid() == task.uid()
    assert sent.uid() == original.uid()
    deserialize_restricted(serialize(sent))


class _BadText:
    def __str__(self):
        raise RuntimeError("no text")


class _BadTextError(Exception):
    def __str__(self):
        raise RuntimeError("no text")


class _FailsToSerialize:
    def __reduce__(self):
        raise ValueError("cannot reduce")

    def __str__(self):
        return "unserializable"


def test_step_results_that_break_serialization_or_text_do_not_raise():
    result = _test_result()
    result.step_results = OrderedDict(
        bad_text=_BadText(),
        bad_error=_BadTextError("x"),
        fails=_FailsToSerialize(),
    )
    original = TaskResult(task=_task(), result=result, status=True)

    sent = original.for_pool()

    steps = sent.result.step_results
    assert steps["bad_text"] == "<_BadText object>"
    assert type(steps["bad_error"]) is RuntimeError
    assert str(steps["bad_error"]) == "_BadTextError: <_BadTextError object>"
    assert steps["fails"] == "unserializable"
    deserialize_restricted(serialize(sent))


def test_result_that_fails_to_serialize_becomes_a_failure():
    task = _task()
    original = TaskResult(task=task, result=_FailsToSerialize(), status=True)

    sent = original.for_pool()

    assert sent.status is False
    assert sent.result is None
    assert "cannot be sent to the pool" in sent.reason
    assert sent.task.uid() == task.uid()
    deserialize_restricted(serialize(sent))


def test_result_without_task():
    sent = TaskResult(status=False, reason="setup failed").for_pool()

    assert sent.task is None
    assert sent.reason == "setup failed"
