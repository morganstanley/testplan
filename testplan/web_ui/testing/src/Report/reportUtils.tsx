/**
 * Report utility functions.
 */
import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import { TZDate } from "@date-fns/tz";
import _ from "lodash";
import axios, { type AxiosRequestConfig } from "axios";
import AssertionPane from "../AssertionPane/AssertionPane";
import ResourcePanel from "../AssertionPane/ResourcePanel";
import Message from "../Common/Message";
import {
  formatMilliseconds,
  getAttachmentUrl,
  parseToJson,
  decompressGzipToText,
  timeToTimestamp,
} from "./../Common/utils";
import { VIEW_TYPE } from "../Common/defaults";
import { filterEntries } from "./reportFilter";
import type { NavFilter } from "./reportFilter";
import type { ViewType } from "../Common/defaults";
import type {
  Assertion,
  Counter,
  ReportEntry,
  ReportItem,
  Status,
  Tags,
  TestCaseEntry,
  TestGroupEntry,
  TestplanReport,
} from "../Common/types";

/**
 * Test if a given report entry is a leaf node, i.e. there is no report entry
 * among its children.
 *
 * While there is no type attribute on TestGroupReport shallow objects,
 * undefined !== "TestCaseReport" will still make it work here.
 *
 * @param entry - Report entry to be tested.
 * @returns - true if it is such leaf node.
 */
const isReportLeaf = (entry: ReportItem): entry is TestCaseEntry =>
  entry.type === "TestCaseReport";

/**
 * Merge two tag objects into a single tag object.
 *
 * @param tagsA - first tag object, contains simple & named tags.
 * @param tagsB - second tag object, contains simple & named tags.
 * @returns - merged tag object.
 * @private
 */
function _mergeTags(tagsA: Tags, tagsB: Tags) {
  // Don't edit one of the objects in place, copy to new object.
  let mergedTags: Tags = {};
  for (const tagName in tagsA) {
    if (Object.hasOwn(tagsA, tagName)) {
      mergedTags[tagName] = tagsA[tagName];
    }
  }

  // Merge object B into object A.
  for (const tagName in tagsB) {
    if (Object.hasOwn(tagsB, tagName)) {
      const tags = tagsB[tagName];
      if (Object.hasOwn(tagsA, tagName)) {
        let tagsArray = tags.concat(tagsA[tagName]);
        let tagsSet = _.uniq(tagsArray);
        mergedTags[tagName] = [...tagsSet];
      } else {
        mergedTags[tagName] = tags;
      }
    }
  }
  return mergedTags;
}

/**
 * Merge counters from multiple report entries.
 *
 * @param parts - Array of report entries to merge counters from.
 * @returns - Merged counter object.
 * @private
 */
const _mergeCounters = (parts: ReportEntry[]) => {
  const merged: Counter = { passed: 0, failed: 0, total: 0 };
  for (const part of parts) {
    for (const [key, value] of Object.entries(part.counter || {})) {
      if (typeof value === "number") {
        const status = key as keyof Counter;
        merged[status] = (merged[status] || 0) + value;
      }
    }
  }
  return merged;
};

const STATUS_PRECEDENCE: Status[] = [
  "error",
  "incomplete",
  "xpass-strict",
  "failed",
  "unknown",
  "xfail",
  "passed",
  "skipped",
  "xpass",
  "unstable",
];

/**
 * Compute combined status from multiple report entries.
 *
 * @param parts - Array of report entries.
 * @returns - Combined status.
 * @private
 */
const _mergeStatus = (parts: ReportEntry[]): Status => {
  for (const status of STATUS_PRECEDENCE) {
    if (parts.some((p) => p.status === status)) return status;
  }
  return "unknown";
};

/**
 * Build common merged fields from a group of entries.
 *
 * @param group - Array of entries to merge.
 * @returns - Common merged fields.
 * @private
 */
const _mergeCommonFields = (group: ReportEntry[]) => ({
  counter: _mergeCounters(group),
  timer: null,
  status: _mergeStatus(group),
  status_override:
    group.find((e) => e.status_override)?.status_override ?? null,
  tags: group.reduce<Tags>((acc, e) => _mergeTags(acc, e.tags || {}), {}),
  logs: group.flatMap((e) => e.logs || []),
  _allPartUids: [
    ...new Set(
      group.flatMap((e) => (e._allPartUids ? e._allPartUids : [e.uid]))
    ),
  ],
});

interface FlatEntry {
  source: ReportEntry;
  cleaned: ReportEntry;
  sourceParent: ReportEntry | null;
}

/**
 * Flatten a report entry tree pre-order, recording each entry's real
 * parent as we walk. Synthesized entries are skipped.
 *
 * Tracks parentage by object reference.
 *
 * @param entry - The entry to flatten.
 * @param sourceParent - The original parent entry, if any.
 * @returns - Flattened array of {source, cleaned, sourceParent}.
 * @private
 */
const _preOrderFlatten = (
  entry: ReportEntry,
  sourceParent: ReportEntry | null = null
): FlatEntry[] => {
  if (entry.category === "synthesized") return [];

  if (isReportLeaf(entry)) {
    return [{ source: entry, cleaned: { ...entry }, sourceParent }];
  }

  const cleaned = { ...entry, entries: [] };
  const result: FlatEntry[] = [{ source: entry, cleaned, sourceParent }];
  for (const child of entry.entries) {
    result.push(..._preOrderFlatten(child, entry));
  }

  return result;
};

/**
 * Add a flattened item to the merged tree.
 * If a structure entry (suite/parametrization) already exists, merge
 * metadata. If a test case, always append.
 *
 * @param root - The root of the merged tree.
 * @param item - {source, cleaned, sourceParent} from the flatten.
 * @param sourceToMerged - Source group node -> its merged node.
 * @private
 */
const _addEntryToMerged = (
  root: TestGroupEntry,
  item: FlatEntry,
  sourceToMerged: Map<ReportEntry, TestGroupEntry>
) => {
  const { source, cleaned, sourceParent } = item;
  const parent = (sourceParent && sourceToMerged.get(sourceParent)) || root;

  if (isReportLeaf(cleaned)) {
    parent.entries.push(cleaned);
    return;
  }

  const existing = parent.entries.find((e) => e.name === cleaned.name);
  if (existing && !isReportLeaf(existing)) {
    Object.assign(existing, _mergeCommonFields([existing, cleaned]));
    sourceToMerged.set(source, existing);
  } else {
    parent.entries.push(cleaned);
    sourceToMerged.set(source, cleaned);
  }
};

/**
 * Recursively tag all entries with their source multitest UID.
 * This is needed so test cases know which assertion file to look in.
 *
 * @param entries - Array of entries to tag.
 * @param sourceMultitestUid - The UID of the source multitest.
 * @private
 */
const _tagEntriesWithSource = (
  entries: ReportEntry[],
  sourceMultitestUid: string
) => {
  if (!entries) return;
  for (const entry of entries) {
    entry._sourceMultitestUid = sourceMultitestUid;
    if (!isReportLeaf(entry)) {
      _tagEntriesWithSource(entry.entries, sourceMultitestUid);
    }
  }
};

/**
 * Merge multiple multitest parts into a single entry.
 * Uses round-robin insertion: process each part until a testcase is inserted,
 * then move to the next part. This preserves correct test case ordering.
 *
 * @param baseName - The base name (definition_name) for the merged entry.
 * @param parts - Array of part entries to merge.
 * @returns - Merged multitest entry.
 * @private
 */
const _mergeParts = (baseName: string, parts: TestGroupEntry[]) => {
  const sortedParts = _.sortBy(parts, (p) => p.part?.[0]);
  const first = sortedParts[0];

  for (const part of sortedParts) {
    _tagEntriesWithSource(part.entries, part.uid);
  }

  const flattenedParts = sortedParts.map((part) =>
    part.entries.flatMap((child) => _preOrderFlatten(child))
  );

  // [0, 0, 0...] for each part
  const pointers = sortedParts.map(() => 0);

  const merged: TestGroupEntry = {
    ...first,
    name: `${baseName} [Merged]`,
    part: null,
    entries: [],
    ..._mergeCommonFields(sortedParts),
  };

  // Source node -> merged node, shared across parts.
  const sourceToMerged = new Map<ReportEntry, TestGroupEntry>();

  const hasMoreEntries = () =>
    pointers.some((cursor, i) => cursor < flattenedParts[i].length);

  while (hasMoreEntries()) {
    for (let partIdx = 0; partIdx < sortedParts.length; partIdx++) {
      const flat = flattenedParts[partIdx];

      while (pointers[partIdx] < flat.length) {
        const item = flat[pointers[partIdx]];
        pointers[partIdx]++;

        _addEntryToMerged(merged, item, sourceToMerged);

        if (isReportLeaf(item.cleaned)) {
          break;
        }
      }
    }
  }

  return merged;
};

/**
 * Merge multitest parts that share the same definition_name.
 * Parts are identified by having a non-null `part` field (e.g., [0, 2]).
 * Synthesized entries are discarded during merge.
 *
 * @param entries - Array of report entries at the same level.
 * @returns - Entries with parts merged.
 * @private
 */
const mergeMultitestParts = (entries: TestGroupEntry[]) => {
  if (!entries || entries.length === 0) return entries;

  const partGroups: Record<
    string,
    { index: number; entries: TestGroupEntry[] }
  > = {};
  const result: TestGroupEntry[] = [];

  for (const entry of entries) {
    if (Array.isArray(entry.part)) {
      const key = entry.definition_name || entry.name;
      if (!partGroups[key]) {
        partGroups[key] = { index: result.length, entries: [] };
        result.push(entry);
      }
      partGroups[key].entries.push(entry);
    } else {
      result.push(entry);
    }
  }

  for (const [baseName, { index, entries: group }] of Object.entries(
    partGroups
  )) {
    const merged = _mergeParts(baseName, group);
    result[index] = merged;
  }

  return result;
};

/**
 * Merge assertions and structure into main report.
 *
 * @param mainReport - Main report with meta data.
 * @param assertions - An object which contains all assertions.
 * @param structure - Report structure.
 * @returns - Merged report.
 * @private
 */
const MergeSplittedReport = (
  mainReport: TestplanReport,
  assertions: Record<string, Assertion[]> | null,
  structure: TestGroupEntry[]
) => {
  const _mergeStructure = (
    _structure: ReportEntry[],
    _assertions: Record<string, Assertion[]>
  ) => {
    _structure.forEach((element) => {
      if (isReportLeaf(element)) {
        element.entries = _assertions[element.uid] || [];
      } else {
        _mergeStructure(element.entries, _assertions);
      }
    });
  };
  if (assertions) {
    _mergeStructure(structure, assertions);
  }
  mainReport.entries = structure;
  return mainReport;
};

/**
 * Update uids to reflect merged tree structure while preserving originals.
 * Stores current uids as _originalUids, then sets new uids based on parent path.
 * The new uids field is for tree view node structure
 * the _originalUids is for url generation in the node
 *
 * @param entries - Array of report entries.
 * @param parentUids - Parent's uid path.
 * @private
 */
const _updateUidsForMergedTree = (
  entries: ReportEntry[],
  parentUids: string[]
) => {
  if (!entries) return;
  for (const entry of entries) {
    if (entry.uids) {
      entry._originalUids = entry.uids;
    }
    entry.uids = [...parentUids, entry.uid];
    if (!isReportLeaf(entry)) {
      _updateUidsForMergedTree(entry.entries, entry.uids);
    }
  }
};

/**
 * Apply multitest parts merging to a report.
 * Creates a deep copy to avoid mutating the original.
 * Updates uids after merging so tree structure is consistent.
 *
 * @param report - The report to process.
 * @returns - Report with merged multitest parts.
 */
const applyPartsMerge = <T extends TestplanReport | null>(report: T): T => {
  if (!report) return report;
  const cloned = _.cloneDeep(report);
  cloned.entries = mergeMultitestParts(cloned.entries);
  _updateUidsForMergedTree(cloned.entries, [cloned.uid]);
  return cloned;
};

interface Indices {
  tags_index: Tags;
  name_type_index: string[];
}

/**
 * Propagate indices through report to be utilised by filter box. A single entry
 * will contain:
 *   * tags - its & its ancestors tags.
 *   * tags_index - its, its ancestors & its descendents tags.
 *   * name_type_index - its, its ancestors & its descendents names & types.
 *   * uids - the entity uids from root to this entity
 *
 * @param entries - Array of Testplan report entries.
 * @param parentIndices - An entry's parent's tags_index &
 * name_type_index.
 * @returns - The indices for all of the entries in the "entries"
 * Array.
 * @private
 */
const propagateIndicesRecur = (
  entries: ReportItem[],
  parentIndices: Indices & { uids: string[] } = {
    tags_index: {},
    name_type_index: [],
    uids: [],
  }
) => {
  let indices: Indices = {
    tags_index: {},
    name_type_index: [],
  };

  for (let entry of entries) {
    let entryType = entry.category;
    // Initialize indices.
    let tagsIndex: Tags = {};
    const entryNameType = entry.name + "|" + entryType;
    let nameTypeIndex = _.uniq([
      entryNameType,
      ...parentIndices.name_type_index,
    ]);

    let tags = parentIndices.tags_index;
    if (entry.tags) {
      entry.tags = _mergeTags(entry.tags, parentIndices.tags_index);
      tags = entry.tags;
    }

    const uids = [...parentIndices.uids, entry.uid];
    if (!isReportLeaf(entry)) {
      // Propagate indices to children.
      let descendantsIndices = propagateIndicesRecur(entry.entries, {
        tags_index: tags,
        name_type_index: nameTypeIndex,
        uids,
      });
      tagsIndex = _mergeTags(tagsIndex, descendantsIndices.tags_index);
      nameTypeIndex = _.uniq([
        ...nameTypeIndex,
        ...descendantsIndices.name_type_index,
      ]);
    }

    // Set entry's indices.
    tagsIndex = _mergeTags(tagsIndex, tags);
    entry.tags_index = tagsIndex;
    entry.name_type_index = nameTypeIndex;
    entry.uids = uids;

    // Update Array of entries indices.
    indices.tags_index = _mergeTags(indices.tags_index, tagsIndex);
    indices.name_type_index = _.uniq([
      ...indices.name_type_index,
      ...nameTypeIndex,
    ]);
  }
  return indices;
};

/**
 * Propagate indices through report to be utilised by filter box. A single entry
 * will contain:
 *   * tags - its & its ancestors tags.
 *   * tags_index - its, its ancestors & its descendents tags.
 *   * name_type_index - its, its ancestors & its descendents names & types.
 *   * uids - the entity uids from root to this entity
 *
 * @param entries - A single Testplan report in an Array.
 * @returns - The Testplan report with indices, in an Array.
 */
const PropagateIndices = (report: TestplanReport) => {
  propagateIndicesRecur([report]);
  return report;
};

/**
 * Get the current report data, status and fetch message as required.
 */
const GetReportState = (state: {
  report: TestplanReport | null;
  loading: boolean;
}) => {
  // Handle the Testplan report if it has been fetched.
  if (!state.report) {
    // The Testplan report hasn't been fetched yet.
    return {
      reportStatus: null,
      reportFetchMessage: getReportFetchMessage(state),
    };
  } else {
    // The Testplan report has been fetched.
    return {
      reportStatus: state.report.status,
      reportFetchMessage: null,
    };
  }
};

// TODO: use TanStack Query
let assertionsCache: Record<string, Record<string, Assertion[]>> = {};

/**
 * Get the component to display in the centre pane.
 */
const CenterPane = ({
  reportState,
  reportFetchMessage,
  reportUid,
  selectedEntries,
  displayTime,
  UTCTime,
  reportVersion = 0,
}: {
  reportState: {
    report: TestplanReport | null;
    error: { message: string } | null;
    filter?: string[] | null;
    currentPanelView?: ViewType;
  };
  reportFetchMessage: string | null;
  reportUid?: string | null;
  selectedEntries: ReportItem[];
  displayTime: boolean;
  UTCTime: boolean;
  reportVersion?: number;
}) => {
  const [assertions, setAssertions] = useState<Assertion[] | null>(null);
  const selectedEntry = _.last(selectedEntries);
  useEffect(() => {
    if (!selectedEntry || reportFetchMessage) {
      return;
    }

    if (assertions === null) {
      if (
        selectedEntry.entries.length === 0 &&
        selectedEntry.counter &&
        selectedEntry.counter.total > 0 &&
        reportUid !== null &&
        selectedEntries.length > 1
      ) {
        // version 3 report structure
        // Use _sourceMultitestUid if available (merged multitest parts)
        const multitestUid =
          selectedEntry._sourceMultitestUid || selectedEntries[1].uid;
        const assertionFileName =
          reportVersion >= 4
            ? `assertions_${multitestUid}.gz`
            : `assertions_${multitestUid}`;
        if (Object.hasOwn(assertionsCache, assertionFileName)) {
          const _assertions = getAssertions(
            selectedEntries,
            assertionsCache[assertionFileName][selectedEntry.uid],
            displayTime,
            UTCTime
          );
          setAssertions(_assertions);
        } else {
          const fetchUrl = getAttachmentUrl(assertionFileName, reportUid);
          const axiosConfig: AxiosRequestConfig =
            reportVersion >= 4
              ? { responseType: "arraybuffer" }
              : { transformResponse: (d: string) => d };
          axios
            .get(fetchUrl, axiosConfig)
            .then(async (response) => {
              let assertions: Record<string, Assertion[]>;
              if (reportVersion >= 4) {
                const text = await decompressGzipToText(response.data);
                assertions = parseToJson(text);
              } else {
                assertions = parseToJson(response.data);
              }
              const _assertions = getAssertions(
                selectedEntries,
                assertions[selectedEntry.uid],
                displayTime,
                UTCTime
              );

              // TODO: Improve caching strategy. Currently only one assertion file is cached.
              assertionsCache = {
                [assertionFileName]: assertions,
              };
              setAssertions(_assertions);
            })
            .catch((error) => {
              console.error("Error fetching assertions:", error);
              setAssertions([]);
            });
        }
      } else {
        // version 1&2 report structure
        const _assertions = getAssertions(
          selectedEntries,
          isReportLeaf(selectedEntry) ? selectedEntry.entries : [],
          displayTime,
          UTCTime
        );
        setAssertions(_assertions);
      }
    }
  }, [
    selectedEntry,
    reportFetchMessage,
    reportUid,
    selectedEntries,
    displayTime,
    UTCTime,
    assertions,
    reportVersion,
  ]);

  const logs = selectedEntry?.logs || [];
  const selectedDescription = selectedEntries
    .slice(-1)
    .flatMap(({ description }) => description || []);

  if (reportState.error) {
    return <Message message={`Error: ${reportState.error.message}`} />;
  }

  if (reportFetchMessage !== null) {
    return <Message message={reportFetchMessage} />;
  }

  if (
    reportState.currentPanelView === VIEW_TYPE.RESOURCE &&
    reportState.report
  ) {
    return <ResourcePanel key="resourcePanel" report={reportState.report} />;
  }

  if (assertions === null && reportUid !== null) {
    return <Message message="Loading assertions" />;
  }

  if (
    selectedEntry &&
    ((assertions !== null && assertions.length > 0) ||
      logs.length > 0 ||
      selectedDescription.length > 0)
  ) {
    return (
      <AssertionPane
        key={selectedEntry.hash || selectedEntry.uid}
        assertions={assertions || []}
        logs={logs}
        descriptionEntries={selectedDescription}
        testcaseUid={selectedEntry.uid}
        filter={reportState.filter}
        reportUid={reportUid}
      />
    );
  }
  if (selectedEntry && selectedEntry.entries.length > 0) {
    return <Message message="Please select an entry." />;
  } else {
    return <Message message="No entries to be displayed." />;
  }
};

const getAssertions = (
  selectedEntries: ReportItem[],
  assertions: Assertion[] = [],
  displayTime: boolean,
  UTCTime: boolean
) => {
  // get timezone from nearest (test-level) report (defaults to utc)
  const IANAtz = selectedEntries.find((e) => e.timezone)?.timezone || "UTC";

  // get all assertions from groups and list them sequentially in an array
  const getAssertionsRecursively = (
    links: Assertion[],
    entries: Assertion[]
  ) => {
    for (let i = 0; i < entries.length; ++i) {
      if (entries[i].type === "Group") {
        getAssertionsRecursively(links, entries[i].entries || []);
      } else {
        links.push(entries[i]);
      }
    }
  };

  const createTimeInfoString = (entry: Assertion, UTCTime: boolean) => {
    // new entry structure
    if (entry.timestamp) {
      let d = new TZDate(entry.timestamp * 1000, IANAtz);
      return UTCTime
        ? format(d.withTimeZone("UTC"), "HH:mm:ss.SSSXXX")
        : format(d, "HH:mm:ss.SSSxxx");
    }

    // old entry structure
    let timestamp = UTCTime ? entry.utc_time : entry.machine_time;
    if (!timestamp) {
      return "";
    }
    let label = UTCTime ? "Z" : timestamp.substring(26, 32);
    timestamp = timestamp.substring(0, 26);
    return format(new Date(timestamp), "HH:mm:ss.SSS") + label;
  };

  const getTimeDelta = (prevEntry: Assertion, currentEntry: Assertion) => {
    if (prevEntry.utc_time && currentEntry.utc_time) {
      const previousEntryTime = new Date(prevEntry.utc_time).getTime();
      const currentEntryTime = new Date(currentEntry.utc_time).getTime();
      return formatMilliseconds(currentEntryTime - previousEntryTime);
    } else if (prevEntry.timestamp && currentEntry.timestamp) {
      return formatMilliseconds(
        (currentEntry.timestamp - prevEntry.timestamp) * 1000
      );
    }
    return "Unknown";
  };

  const selectedEntry = selectedEntries[selectedEntries.length - 1];
  if (selectedEntry && isReportLeaf(selectedEntry)) {
    let links: Assertion[] = [];
    getAssertionsRecursively(links, assertions);

    // get time information of each assertion if needed
    if (displayTime) {
      // add time information to the array in a human readable format
      for (let i = 0; i < links.length; ++i) {
        // links[i].timeInfoArray = [index, start_time, duration]
        links[i].timeInfoArray = [i, createTimeInfoString(links[i], UTCTime)];
      }
      // calculate the time elapsed between assertions
      for (let i = links.length - 1; i > 0; --i) {
        let duration = `(+${getTimeDelta(links[i - 1], links[i])})`;
        links[i].timeInfoArray?.push(duration);
      }
      if (links.length > 0) {
        let duration = "Unknown";
        const runStart = timeToTimestamp(
          selectedEntry.timer?.run?.at(-1)?.start
        );
        const firstTime = timeToTimestamp(
          links[0].utc_time || links[0].timestamp
        );
        if (runStart && firstTime) {
          duration = formatMilliseconds(firstTime - runStart);
        }
        duration = "(+" + duration + ")";
        links[0].timeInfoArray?.push(duration);
      }
    } else {
      for (let i = 0; i < links.length; ++i) {
        links[i].timeInfoArray = [];
      }
    }
    return assertions;
  } else {
    return [];
  }
};

/**
 * Get a message relating to the progress of fetching the testplan report.
 */
const getReportFetchMessage = (state: { loading: boolean }) => {
  if (state.loading) {
    return "Fetching Testplan report...";
  } else {
    return "Waiting to fetch Testplan report...";
  }
};

/**
 * Get the selected entries in the report, from their UIDs.
 */
const GetSelectedEntries = (
  selectedUIDs: (string | undefined)[],
  report?: ReportItem | null
): ReportItem[] => {
  const [headSelectedUID, ...tailSelectedUIDs] = selectedUIDs;
  if (!headSelectedUID || !report) {
    return [];
  }

  const targetUid = tailSelectedUIDs[0];
  if (targetUid && !isReportLeaf(report)) {
    const childEntry = report.entries.find(
      (entry) =>
        entry.uid === targetUid ||
        (entry._allPartUids && entry._allPartUids.includes(targetUid))
    );
    return [report, ...GetSelectedEntries(tailSelectedUIDs, childEntry)];
  } else {
    return [report];
  }
};

/**
 * Auto-select the first failed entry in the report when it is first loaded.
 * @param reportEntry - the current report entry to select from.
 * @return List of UIDs of the currently selected entries.
 */
const findFirstFailure = (reportEntry: ReportItem): string[] => {
  if (!isReportLeaf(reportEntry)) {
    for (const entry of reportEntry.entries) {
      if (entry.status === "failed" || entry.status === "error") {
        return [reportEntry.uid, ...findFirstFailure(entry)];
      }
    }
  }
  return [reportEntry.uid];
};

const filterReport = (report: TestplanReport, filter: NavFilter) => {
  if (filter.filters === null) {
    return { filter, report };
  }

  return {
    filter,
    report: {
      ...report,
      entries: filterEntries(report.entries, filter.filters),
    },
  };
};

const getSelectedUIDsFromPath = (
  { uid, selection }: { uid?: string; selection?: string },
  uidDecoder?: (uid: string) => string
) => {
  const uids = [uid, ...(selection ? selection.split("/") : [])];
  return uidDecoder ? uids.map((uid) => (uid ? uidDecoder(uid) : uid)) : uids;
};

export {
  isReportLeaf,
  PropagateIndices,
  GetReportState,
  CenterPane,
  GetSelectedEntries,
  MergeSplittedReport,
  findFirstFailure,
  filterReport,
  getSelectedUIDsFromPath,
  applyPartsMerge,
};
