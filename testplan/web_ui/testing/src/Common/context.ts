import React from "react";
import { atom } from "jotai";
import type { ExpandStatus } from "./defaults";
import type { EnvStatus } from "./types";
import { globalExpandStatus } from "./utils";

interface ExpandState {
  status: ExpandStatus;
  time: number;
}

export interface AssertionStatus {
  globalExpand: ExpandState;
  assertions: Record<string, ExpandState>;
  updateGlobalExpand: (status: ExpandStatus) => void;
  updateAssertionStatus: (uids: string[], status: ExpandStatus) => void;
}

export const defaultAssertionStatus: AssertionStatus = {
  globalExpand: {
    status: globalExpandStatus(),
    time: 0,
  },
  assertions: {},
  updateGlobalExpand: () => {},
  updateAssertionStatus: () => {},
};

export const AssertionContext = React.createContext(defaultAssertionStatus);

/** Empty when no request is pending. */
export type PendingEnvRequest = EnvStatus | "";

export const pendingEnvRequestAtom = atom<PendingEnvRequest>("");
