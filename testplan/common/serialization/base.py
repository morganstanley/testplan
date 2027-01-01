import builtins
import io
import pickle
import warnings
from abc import ABC, abstractmethod
from typing import Any, Dict, FrozenSet, Iterable, Tuple

import dill

from typing_extensions import Self

FIFTY_MEGA = 52428800

_RESTRICTED_BUILTINS: FrozenSet[str] = frozenset(
    {
        "bool",
        "bytearray",
        "bytes",
        "complex",
        "dict",
        "float",
        "frozenset",
        "int",
        "list",
        "object",
        "range",
        "set",
        "slice",
        "str",
        "tuple",
    }
)

# Classes (and the ALL_CASES marker) that a worker may send to its pool.
_RESTRICTED_GLOBALS: FrozenSet[Tuple[str, str]] = frozenset(
    {
        ("collections", "OrderedDict"),
        ("datetime", "date"),
        ("datetime", "datetime"),
        ("datetime", "time"),
        ("datetime", "timedelta"),
        ("datetime", "timezone"),
        ("testplan.common.entity.base", "ReportLink"),
        ("testplan.common.entity.base", "RunnableResult"),
        ("testplan.common.report.base", "RuntimeStatus"),
        ("testplan.common.report.base", "Status"),
        ("testplan.common.utils.timing", "Interval"),
        ("testplan.common.utils.timing", "Timer"),
        ("testplan.report.testing.base", "TestCaseReport"),
        ("testplan.report.testing.base", "TestGroupReport"),
        ("testplan.runners.pools.communication", "Message"),
        ("testplan.runners.pools.tasks.base", "Task"),
        ("testplan.runners.pools.tasks.base", "TaskResult"),
        ("testplan.testing.base", "ResourceHooks"),
        ("testplan.testing.base", "TestResult"),
        ("testplan.testing.common", "ALL_CASES"),
        ("testplan.testing.multitest.entries.base", "Attachment"),
        ("testplan.testing.multitest.entries.base", "Directory"),
        ("testplan.testing.multitest.entries.base", "MatPlot"),
        ("testplan.testing.multitest.entries.base", "Plotly"),
    }
)


class SerializationError(Exception):
    """general serialization error"""


class DeserializationError(Exception):
    """general deserialization error"""


def serialize(obj: Any) -> bytes:
    try:
        data: bytes = dill.dumps(obj)
        if len(data) > FIFTY_MEGA:
            warnings.warn(
                f"Too big object {obj} of type {type(obj)} after serialization."
            )
        return data
    except TypeError as exc:
        raise SerializationError(
            f"{str(exc).capitalize()}, unexpected type within {obj} of type {type(obj)}."
        )
    except dill.PickleError as exc:
        raise SerializationError(
            f"Failed to serialize {obj} of type {type(obj)}."
        ) from exc


def deserialize(data: bytes) -> Any:
    try:
        return dill.loads(data)
    except EOFError:
        raise DeserializationError("No data input for deserialization.")
    except TypeError as exc:
        raise DeserializationError(f"{str(exc).capitalize()}.")
    except Exception as exc:
        raise DeserializationError(
            f"Failed to deserialize {_describe(data)}: {exc}"
        ) from exc


def _allowed_builtin(name: str) -> Any:
    if name == "NoneType":
        return type(None)
    obj = getattr(builtins, name, None)
    if name in _RESTRICTED_BUILTINS or (
        isinstance(obj, type) and issubclass(obj, BaseException)
    ):
        return obj
    raise pickle.UnpicklingError(f"builtins.{name} is not allowed")


class _RestrictedUnpickler(pickle.Unpickler):
    def find_class(self, module: str, name: str) -> Any:
        if module in ("builtins", "__builtin__"):
            return _allowed_builtin(name)
        if (module, name) == ("dill._dill", "_load_type"):
            # dill refers to some builtin types and exceptions by name.
            return _allowed_builtin
        if (module, name) in _RESTRICTED_GLOBALS:
            return super().find_class(module, name)
        raise pickle.UnpicklingError(f"{module}.{name} is not allowed")


def deserialize_restricted(data: bytes) -> Any:
    """
    Deserialize data that a worker sent to its pool. Only builtin types and
    exceptions and the Testplan message, result and report classes listed
    in ``_RESTRICTED_GLOBALS`` can be loaded, so the data cannot construct
    other objects or call functions.

    :raises DeserializationError: on any failure, including a global that
        is not allowed.
    """
    try:
        return _RestrictedUnpickler(io.BytesIO(data)).load()
    except Exception as exc:
        raise DeserializationError(
            f"Failed to deserialize {_describe(data)}: {exc}"
        ) from exc


def _describe(data: Any) -> str:
    # Never echo the data, it may be large or hold secrets.
    if isinstance(data, (bytes, bytearray, memoryview)):
        return f"{len(data)} bytes"
    return f"object of type {type(data).__name__}"


class SelectiveSerializable(ABC):
    @property
    @abstractmethod
    def serializable_attrs(self) -> Iterable[str]:
        """Attributes to be included in serialization."""

    def dumps(self) -> bytes:
        """serialize"""
        data = {}
        for attr in self.serializable_attrs:
            data[attr] = getattr(self, attr)
        return serialize(data)

    def loads(self, obj: bytes) -> Self:
        """deserialize"""
        data: Dict[str, Any] = deserialize(obj)
        for attr, value in data.items():
            setattr(self, attr, value)

        return self
