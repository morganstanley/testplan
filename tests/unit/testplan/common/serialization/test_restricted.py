"""Tests for deserialize_restricted and the errors of deserialize."""

import datetime
import pickle
from collections import OrderedDict

import pytest

from testplan.common.report import Status
from testplan.common.serialization import (
    DeserializationError,
    deserialize,
    deserialize_restricted,
    serialize,
)
from testplan.common.utils.timing import Timer
from testplan.report import ReportCategories, TestCaseReport, TestGroupReport
from testplan.runners.pools.communication import Message
from testplan.runners.pools.tasks import Task, TaskResult
from testplan.testing.base import TestResult

CALLS = []


def _mark_called(*args):
    CALLS.append(args)


class _CallsMarker:
    def __reduce__(self):
        return _mark_called, ("loaded",)


class _PlainData:
    def __init__(self):
        self.value = 1


@pytest.fixture(autouse=True)
def _reset_calls():
    CALLS.clear()
    yield
    assert CALLS == []


def _task_results_message():
    case = TestCaseReport(name="case")
    case.timer.start("run")
    case.timer.end("run")
    group = TestGroupReport(name="group", category=ReportCategories.MULTITEST)
    group.append(case)
    group.status_override = Status.PASSED
    result = TestResult()
    result.report = group
    result.run = True
    result.step_results = OrderedDict(step="done")
    task_result = TaskResult(
        task=Task(uid="task-uid"), result=result, status=True
    )
    return Message(index="0").make(Message.TaskResults, data=[task_result])


def test_loads_task_results_message():
    loaded = deserialize_restricted(serialize(_task_results_message()))

    assert loaded.cmd == Message.TaskResults
    task_result = loaded.data[0]
    assert task_result.task.uid() == "task-uid"
    assert task_result.result.report.name == "group"
    assert task_result.result.report.entries[0].name == "case"
    assert isinstance(task_result.result.report.entries[0].timer, Timer)


@pytest.mark.parametrize(
    "value",
    [
        None,
        "text",
        b"bytes",
        bytearray(b"bytes"),
        1.5,
        complex(1, 2),
        {1, 2},
        frozenset({3}),
        datetime.datetime.now(datetime.timezone.utc),
        datetime.timedelta(seconds=3),
        RuntimeError("failed"),
        Status.FAILED,
    ],
    ids=lambda value: type(value).__name__,
)
def test_loads_allowed_types(value):
    loaded = deserialize_restricted(serialize(value))
    if isinstance(value, BaseException):
        assert type(loaded) is type(value) and loaded.args == value.args
    else:
        assert loaded == value


@pytest.mark.parametrize(
    "value, name",
    [
        (_CallsMarker(), "_mark_called"),
        (_PlainData(), "_PlainData"),
        (lambda: None, "dill._dill"),
        (len, "builtins.len"),
        (range(3), "dill._dill._eval_repr"),
        (type(_mark_called), "LambdaType"),
        (Message(index="0").make(Message.Ack, _PlainData()), "_PlainData"),
    ],
    ids=[
        "callable",
        "class",
        "lambda",
        "builtin-function",
        "eval-repr",
        "function-type",
        "nested",
    ],
)
def test_refuses_other_globals(value, name):
    with pytest.raises(DeserializationError, match="is not allowed") as exc:
        deserialize_restricted(serialize(value))
    assert name in str(exc.value)


def test_refuses_global_before_calling_it():
    data = pickle.dumps(_CallsMarker())
    with pytest.raises(DeserializationError):
        deserialize_restricted(data)
    # the autouse fixture asserts that _mark_called was never called


@pytest.mark.parametrize(
    "data",
    [b"", b"not a pickle", b"\x80\x05\x95", None],
    ids=["empty", "garbage", "truncated", "none"],
)
def test_bad_input_raises_deserialization_error(data):
    with pytest.raises(DeserializationError):
        deserialize_restricted(data)


def test_error_does_not_echo_data():
    data = b"secret-value-" * 4
    with pytest.raises(DeserializationError) as exc:
        deserialize_restricted(data)
    assert "secret" not in str(exc.value)
    assert f"{len(data)} bytes" in str(exc.value)


def test_deserialize_wraps_import_errors():
    # A protocol 0 GLOBAL opcode naming a module that does not exist.
    data = b"cno_such_module_for_testplan\nThing\n."
    with pytest.raises(DeserializationError):
        deserialize(data)
