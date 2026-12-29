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

export type RuntimeStatus =
  | "ready"
  | "waiting"
  | "running"
  | "resetting"
  | "finished"
  | "not_run";

export type EnvStatus = "STOPPED" | "STARTING" | "STARTED" | "STOPPING";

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

/** Fields shared by every serialized assertion. */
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
  counter?: Counter;
  timer: Timer | null;
  logs?: ReportLog[];
  hash?: number;
  parent_uids?: string[];
  tags_index?: Tags;
  /** Added by `PropagateIndices`. */
  name_type_index?: string[];
  uids?: string[];
}

interface EntryNode extends ReportNode {
  tags?: Tags;
  /** Added when multitest parts are merged. */
  _allPartUids?: string[];
  _originalUids?: string[];
  _sourceMultitestUid?: string;
}

export interface TestCaseEntry extends EntryNode {
  type: "TestCaseReport";
  entries: Assertion[];
  parametrization_kwargs?: Record<string, unknown> | null;
}

export interface TestGroupEntry extends EntryNode {
  /** Missing on shallow interactive reports. */
  type?: "TestGroupReport";
  entries: ReportEntry[];
  children?: ReportLink[];
  part?: [number, number] | null;
  env_status?: EnvStatus | null;
  strict_order?: boolean | null;
  timezone?: string;
  host?: string | null;
}

export type ReportEntry = TestGroupEntry | TestCaseEntry;

export interface TestplanReport extends ReportNode {
  type?: "TestReport";
  entries: TestGroupEntry[];
  children?: ReportLink[];
  meta?: Record<string, unknown>;
  label?: string | null;
  information?: [string, string][];
  resource_meta_path?: string | null;
  timezone?: string;
  attachments?: Record<string, string>;
  timeout?: number | null;
  version?: number;
}
