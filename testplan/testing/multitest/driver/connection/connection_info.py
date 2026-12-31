from dataclasses import dataclass, fields
import re
from typing import Any, Dict, List, Optional

from testplan.testing.multitest.driver.connection.base import (
    Direction,
    BaseConnectionInfo,
    BaseDriverConnectionGroup,
)


class Protocol:
    TCP = "tcp"
    UDP = "udp"
    FILE = "file"


@dataclass
class PortConnectionInfo(BaseConnectionInfo):
    """
    ConnectionInfo for port communication (e.g TCP/UDP) between drivers.
    """

    port: Optional[int] = None  # port the driver is using
    host: Optional[str] = None  # host the driver is using

    def promote_to_connection(self) -> "PortDriverConnectionGroup":
        return PortDriverConnectionGroup.from_connection_info(self)  # type: ignore[no-any-return]


class PortDriverConnectionGroup(BaseDriverConnectionGroup):
    """
    ConnectionGroup for port communication (e.g TCP/UDP) between drivers.

    Stores the drivers involved in the connection as well as the logic of whether to add a driver into the connection.
    """

    def add_driver_if_in_connection(  # type: ignore[override]
        self, driver_name: str, driver_connection_info: PortConnectionInfo
    ) -> bool:
        if self.connection_rep == driver_connection_info.connection_rep:
            port = (
                str(driver_connection_info.port)
                if driver_connection_info.port is not None
                else "Unknown"
            )
            if driver_connection_info.direction == Direction.LISTENING:
                self.in_drivers[driver_name].add(port)
            elif driver_connection_info.direction == Direction.CONNECTING:
                self.out_drivers[driver_name].add(port)
            return True
        return False


@dataclass
class FileConnectionInfo(BaseConnectionInfo):
    """
    ConnectionInfo for file-based communication between drivers.
    """

    def promote_to_connection(self) -> "FileDriverConnectionGroup":
        return FileDriverConnectionGroup.from_connection_info(self)  # type: ignore[no-any-return]


class FileDriverConnectionGroup(BaseDriverConnectionGroup):
    """
    ConnectionGroup for file-based communication between drivers.

    Stores the drivers involved in the connection as well as the logic of whether to add a driver into the connection.
    """

    def add_driver_if_in_connection(  # type: ignore[override]
        self, driver_name: str, driver_connection_info: FileConnectionInfo
    ) -> bool:
        if self.connection_rep == driver_connection_info.connection_rep:
            if driver_connection_info.direction == Direction.LISTENING:
                self.in_drivers[driver_name].add("Read")
            elif driver_connection_info.direction == Direction.CONNECTING:
                self.out_drivers[driver_name].add("Write")
            return True
        return False


def _to_local(conn_info: Any) -> Any:
    # never unpickle data from remote drivers
    for cls in (PortConnectionInfo, FileConnectionInfo):
        if conn_info.__class__.__name__ == cls.__name__:
            values = {f.name: getattr(conn_info, f.name) for f in fields(cls)}
            values["direction"] = Direction[conn_info.direction.name]
            return cls(**values)
    return conn_info


class DriverConnectionGraph:
    def __init__(self, drivers: Any) -> None:
        self.drivers = drivers
        self.connections: List[BaseDriverConnectionGroup] = []
        self._nodes: List[Dict[str, Any]] = []
        self._edges: List[Dict[str, Any]] = []

    @property
    def nodes(self) -> List[Dict[str, Any]]:
        return self._nodes

    @property
    def edges(self) -> List[Dict[str, Any]]:
        return self._edges

    def add_connection(
        self, driver_name: str, conn_info: BaseConnectionInfo
    ) -> None:
        conn_info = _to_local(conn_info)
        added = False
        for existing_connection in self.connections:
            added = existing_connection.add_driver_if_in_connection(
                driver_name, conn_info
            )
            if added:
                break
        if not added:
            new_connection = conn_info.promote_to_connection()
            new_connection.add_driver_if_in_connection(driver_name, conn_info)
            self.connections.append(new_connection)

    def set_nodes_and_edges(self) -> None:
        drivers = set([str(driver) for driver in self.drivers])
        unconnected_drivers = set(drivers)
        for connection in self.connections:
            if connection.should_include():
                for (
                    in_driver,
                    in_driver_identifier,
                ) in connection.in_drivers.items():
                    # in case custom drivers are added in connections
                    drivers.add(in_driver)
                    for (
                        out_driver,
                        out_driver_identifier,
                    ) in connection.out_drivers.items():
                        drivers.add(out_driver)
                        if in_driver == out_driver:
                            continue
                        unconnected_drivers.discard(in_driver)
                        unconnected_drivers.discard(out_driver)
                        self._edges.append(
                            {
                                "id": f"{connection.connection_rep}: {out_driver} -> {in_driver}",
                                "source": out_driver,
                                "target": in_driver,
                                "startLabel": ",".join(out_driver_identifier),
                                "label": connection.connection_rep,
                                "endLabel": ",".join(in_driver_identifier),
                            }
                        )
        self._nodes = [
            {
                "id": driver,
                "data": {
                    "label": re.sub(r"(\w+)(\[\w+\])", r"\1\n\2", driver)
                },
                "style": (
                    {"border": "1px solid #FF0000"}
                    if driver in unconnected_drivers
                    else {}
                ),
            }
            for driver in drivers
        ]
