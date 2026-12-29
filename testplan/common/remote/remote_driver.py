import inspect

import dill
from rpyc.core import brine
from rpyc.core.netref import BaseNetref

from testplan.common.utils.context import is_context


class RemoteDriver:
    """
    A proxy object that forwards access of itself to the actual driver that
    runs on remote host via the remote_service's rpyc connection.

    Driver options and method arguments are copied to the remote host, as the
    remote side cannot access attributes of controller objects.

    :param remote_service: the remote_service object to use
    :type remote_service: ``RemoteService``
    :param driver_class: the class of the driver to instantiate on remote host
    :type driver_class: ``class``

    Also takes all driver_class's options.
    """

    def __init__(self, remote_service, driver_cls, **options):
        self.__dict__["_remote_service"] = remote_service
        self.__dict__["_driver_cls"] = driver_cls
        self.__dict__["_options"] = options
        self.__dict__["_handle"] = None
        self.__dict__["parent"] = None

    def _init_handle(self):
        rmt_driver_cls = getattr(
            self._remote_service.rpyc_connection.modules[
                self._driver_cls.__module__
            ],
            self._driver_cls.__name__,
        )
        self._options["runpath"] = "/".join(
            [
                self._remote_service._remote_resource_runpath,
                self._options["name"],
            ]
        )
        self.__dict__["_handle"] = rmt_driver_cls(
            **{key: self._send(val) for key, val in self._options.items()}
        )

    def _send(self, value):
        """
        Copy value to the remote host. Functions, context values and
        objects that cannot be copied are sent as references.
        """
        if (
            brine.dumpable(value)
            or issubclass(type(value), BaseNetref)
            or inspect.isroutine(value)
            or is_context(value)
        ):
            return value
        conn = self._remote_service.rpyc_connection
        if type(value) in (list, tuple, set, dict):
            items = value.items() if type(value) is dict else value
            copied = tuple(self._send(item) for item in items)
            if type(value) is tuple:
                return copied
            return getattr(conn.builtins, type(value).__name__)(copied)
        try:
            return conn.modules.dill.loads(dill.dumps(value, recurse=True))
        except Exception:
            return value

    def _set_parent(self, parent):
        """Copy plain parent options to the remote driver."""
        self.__dict__["parent"] = parent
        parent.report.children.append(self._handle.report)
        options = parent.cfg.effective_options().items()
        conn = self._remote_service.rpyc_connection
        self._handle.cfg.parent = conn.modules.types.SimpleNamespace(
            **{key: val for key, val in options if brine.dumpable(val)}
        )

    def __getattr__(self, name):
        """Copy arguments of remote method calls."""
        if self._handle is None:
            self._init_handle()
        attr = getattr(self._handle, name)
        if issubclass(type(attr), BaseNetref) and inspect.isroutine(attr):
            return lambda *args, **kwargs: attr(
                *map(self._send, args),
                **{key: self._send(val) for key, val in kwargs.items()},
            )
        return attr

    def __setattr__(self, name, value):
        if self._handle is None:
            self._init_handle()
        if name == "parent":
            self._set_parent(value)
        elif name == "context":
            self._handle.context = value
        else:
            setattr(self._handle, name, self._send(value))
