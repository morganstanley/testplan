import type { CSSProperties } from "react";

/**
 * Shape of the report JSON, see testplan/report/testing/schemas.py.
 */

export type Status =
  | "error"
  | "failed"
  | "incomplete"
  | "passed"
  | "skipped"
  | "unknown"
  | "unstable"
  | "xfail"
  | "xpass"
  | "xpass-strict";

export type StatusCategory = Exclude<Status, "incomplete" | "xpass-strict">;

export type RuntimeStatus =
  | "ready"
  | "waiting"
  | "running"
  | "resetting"
  | "finished"
  | "not_run";

export type EnvStatus = "STOPPED" | "STARTING" | "STARTED" | "STOPPING";

export type NavAction = "play" | "open" | "prohibit";

/** Seconds since epoch, or ISO string in old reports. */
export type Timestamp = number | string;

export interface Interval {
  start: Timestamp;
  end: Timestamp | null;
}

export type Timer = Partial<Record<string, Interval[]>>;

export type Tags = Record<string, string[]>;

export type Counter = { total: number } & Partial<Record<Status, number>>;

export interface ReportLog {
  message: string;
  levelname: string;
  levelno: number;
  created: Timestamp;
  funcName: string;
  lineno: number;
  uid: string;
}

export interface ReportLink {
  name: string;
  timer: Timer;
  children: ReportLink[];
}

/** Fields shared by the assertion types. */
export interface Assertion {
  type: string;
  meta_type?: string;
  category?: string;
  description?: string | null;
  passed?: boolean;
  machine_time?: string;
  utc_time?: string;
  timestamp?: number;
  line_no?: number;
  file_path?: string;
  code_context?: string;
  custom_style?: CSSProperties;
  /** Only on graphs. */
  graph_type?: string;
  discrete_chart?: boolean;
  /** Children of a group or summary. */
  entries?: Assertion[];
  /** Index, start time and duration, added by the UI. */
  timeInfoArray?: (string | number)[];
  inGroup?: boolean;
}

interface ReportNode {
  name: string;
  uid: string;
  description?: string | null;
  definition_name?: string | null;
  category: string;
  status: Status;
  status_override?: Status | null;
  status_reason?: string | null;
  runtime_status?: RuntimeStatus | null;
  env_status?: EnvStatus | null;
  counter?: Counter;
  timer: Timer | null;
  logs?: ReportLog[];
  hash?: number | null;
  parent_uids?: string[];
  tags_index?: Tags;
  timezone?: string;
  /** Added by `PropagateIndices`. */
  name_type_index?: string[];
  uids?: string[];
  tags?: Tags;
  /** Play button state, added by the UI. */
  action?: NavAction;
  /** Added when multitest parts are merged. */
  _allPartUids?: string[];
  _originalUids?: string[];
  _sourceMultitestUid?: string;
}

export interface TestCaseEntry extends ReportNode {
  type: "TestCaseReport";
  entries: Assertion[];
  parametrization_kwargs?: Record<string, unknown> | null;
}

export interface TestGroupEntry extends ReportNode {
  /** Missing on shallow interactive reports. */
  type?: "TestGroupReport";
  entries: ReportEntry[];
  children?: ReportLink[];
  part?: [number, number] | null;
  strict_order?: boolean | null;
  host?: string | null;
  /** Only in old reports. */
  fix_spec_path?: string | null;
  extra_attributes?: Record<string, unknown>;
}

export type ReportEntry = TestGroupEntry | TestCaseEntry;

/** Any node that can be selected. */
export type ReportItem = TestplanReport | ReportEntry;

export interface TestplanReport extends Omit<ReportNode, "category"> {
  /** Missing in old reports. */
  category?: string;
  type?: "TestReport";
  entries: TestGroupEntry[];
  children?: ReportLink[];
  meta?: Record<string, unknown>;
  label?: string | null;
  information?: [string, string][];
  resource_meta_path?: string | null;
  attachments?: Record<string, string>;
  timeout?: number | null;
  version?: number;
}
