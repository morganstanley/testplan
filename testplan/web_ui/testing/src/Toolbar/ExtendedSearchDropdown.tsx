import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import _ from "lodash";
import { StyleSheet, css } from "aphrodite";

import type {
  ReportEntry,
  TestCaseEntry,
  TestplanReport,
} from "../Common/types";
import type { NavFilter } from "../Report/reportFilter";
import { isReportLeaf } from "../Report/reportUtils";

interface Testcase {
  entry: TestCaseEntry;
  baseName: string;
  parametrizationUid: string;
  testName: string;
  reportTestName: string;
  testsuiteName: string;
}

type TestcaseField = Exclude<keyof Testcase, "entry">;

type Params = Record<string, unknown>;

export interface ExtendedSearch {
  selectedTest: string;
  selectedTestsuite: string;
  selectedTestcase: string;
  selectedParams: Params;
  searchText: string;
}

/**
 * Recursively collect testcases with hierarchy
 * context from the report tree.
 */
const collectTestcases = (
  entries?: ReportEntry[] | null,
  testName = "",
  testsuiteName = "",
  parametrization: ReportEntry | null = null,
  result: Testcase[] = [],
  reportTestName = ""
) => {
  _.forEach(entries || [], (entry) => {
    const curTest =
      entry.category === "multitest"
        ? !isReportLeaf(entry) && Array.isArray(entry.part)
          ? entry.definition_name || entry.name
          : entry.name
        : testName;
    const curReportTest =
      entry.category === "multitest" ? entry.name : reportTestName;
    const curSuite =
      entry.category === "testsuite" ? entry.name : testsuiteName;
    const curParametrization =
      entry.category === "parametrization" ? entry : parametrization;

    if (entry.category === "testcase") {
      result.push({
        entry: entry as TestCaseEntry,
        baseName: curParametrization?.name || entry.name,
        parametrizationUid: curParametrization?.uid || "",
        testName: curTest,
        reportTestName: curReportTest,
        testsuiteName: curSuite,
      });
    }
    if (!isReportLeaf(entry) && !_.isEmpty(entry.entries)) {
      collectTestcases(
        entry.entries,
        curTest,
        curSuite,
        curParametrization,
        result,
        curReportTest
      );
    }
  });
  return result;
};

/**
 * Extract unique sorted values for a field,
 * optionally pre-filtered by other fields.
 */
const getUniqueField = (
  list: Testcase[],
  field: TestcaseField,
  filters: Partial<Record<TestcaseField, string>> = {}
) => {
  const filtered = list.filter((item) =>
    _.every(filters, (value, key) => {
      return !value || item[key as TestcaseField] === value;
    })
  );
  return _(filtered).map(field).compact().uniq().sortBy().value();
};

const paramValueToken = (value: unknown) =>
  `${typeof value}:${JSON.stringify(value)}`;

const formatParamValue = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(value);

/**
 * Build { paramKey: [uniqueValues] } from
 * permutations for dynamic filter dropdowns.
 */
const buildFilterOptions = (
  perms: { params: Params }[]
): Record<string, unknown[]> =>
  _(perms)
    .flatMap((p) => _.toPairs(p.params))
    .groupBy(([key]) => key)
    .mapValues((pairs) =>
      _(pairs)
        .map(([, value]) => value)
        .uniqBy(paramValueToken)
        .sort((left, right) =>
          String(left).localeCompare(String(right), undefined, {
            numeric: true,
          })
        )
        .value()
    )
    .value();

/**
 * Filter permutations by selected param values.
 * A key is present only when that filter is active, so null and empty string
 * remain valid parameter values.
 */
const applyParamFilters = <T extends { params: Params }>(
  perms: T[],
  selected: Params
) =>
  _.filter(perms, (p) =>
    _.every(Object.entries(selected), ([k, v]) => _.isEqual(p.params[k], v))
  );

/**
 * Extended Search Dropdown Component.
 * Allows searching testcases by report hierarchy
 * (Test -> Testsuite -> Testcase) and by
 * structured parameters.
 */
const ExtendedSearchDropdown = ({
  report,
  onNavigate,
  onClose,
  handleNavFilter,
  value,
  onStateChange,
  triggerRef,
}: {
  /** The testplan report object */
  report?: TestplanReport | null;
  /** Callback when navigating to a permutation */
  onNavigate: (uids: string[]) => void;
  /** Callback to close the dropdown */
  onClose: () => void;
  /** Callback to filter report (like search) */
  handleNavFilter?: (filter: NavFilter) => void;
  /** Current selection state */
  value: ExtendedSearch;
  /** Callback to update selection state */
  onStateChange: (changes: Partial<ExtendedSearch>) => void;
  /** Ref to the button that toggles the dropdown */
  triggerRef?: RefObject<HTMLElement>;
}) => {
  const testcaseOptionsId = "ext-search-tc-list";
  const {
    selectedTest,
    selectedTestsuite,
    selectedTestcase,
    selectedParams,
    searchText,
  } = value;
  const [showTestcaseOptions, setShowTestcaseOptions] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const reportUid = report?.uid;
  const reportIdentity = report?.hash || report;

  const allTestcases = useMemo(() => {
    if (!report || !report.entries) return [];
    return collectTestcases(report.entries);
    // Interactive polling creates new report objects even when hash is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportIdentity]);

  const uniqueTestNames = useMemo(
    () => getUniqueField(allTestcases, "testName"),
    [allTestcases]
  );

  const uniqueTestsuiteNames = useMemo(
    () =>
      getUniqueField(allTestcases, "testsuiteName", { testName: selectedTest }),
    [allTestcases, selectedTest]
  );

  const uniqueTestcaseNames = useMemo(
    () =>
      getUniqueField(allTestcases, "baseName", {
        testName: selectedTest,
        testsuiteName: selectedTestsuite,
      }),
    [allTestcases, selectedTest, selectedTestsuite]
  );

  const filteredTestcaseNames = searchText.trim()
    ? _.filter(uniqueTestcaseNames, (name) =>
        name.toLowerCase().includes(searchText.toLowerCase())
      )
    : uniqueTestcaseNames;

  const permutations = useMemo(() => {
    if (!selectedTestcase) return [];
    return _(allTestcases)
      .filter(
        (testcase) =>
          (!selectedTest || testcase.testName === selectedTest) &&
          (!selectedTestsuite ||
            testcase.testsuiteName === selectedTestsuite) &&
          testcase.baseName === selectedTestcase
      )
      .map((testcase) => ({
        ...testcase,
        params: testcase.entry.parametrization_kwargs || {},
      }))
      .value();
  }, [allTestcases, selectedTest, selectedTestsuite, selectedTestcase]);

  const filterOptions = useMemo(
    () => buildFilterOptions(permutations),
    [permutations]
  );

  const filteredPermutations = useMemo(
    () => applyParamFilters(permutations, selectedParams),
    [permutations, selectedParams]
  );

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        !triggerRef?.current?.contains(target)
      ) {
        onClose();
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose, triggerRef]);

  const handleTestChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setShowTestcaseOptions(false);
    onStateChange({
      selectedTest: value,
      selectedTestsuite: "",
      selectedTestcase: "",
      selectedParams: {},
      searchText: "",
    });
  };

  const handleTestsuiteChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setShowTestcaseOptions(false);
    onStateChange({
      selectedTestsuite: value,
      selectedTestcase: "",
      selectedParams: {},
      searchText: "",
    });
  };

  const handleTestcaseSearch = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (_.includes(uniqueTestcaseNames, value)) {
      setShowTestcaseOptions(false);
      onStateChange({
        selectedTestcase: value,
        selectedParams: {},
        searchText: value,
      });
    } else {
      setShowTestcaseOptions(true);
      onStateChange({
        selectedTestcase: "",
        selectedParams: {},
        searchText: value,
      });
    }
  };

  const handleTestcaseFocus = () => {
    setShowTestcaseOptions(true);
  };

  const handleTestcaseSelect = (value: string) => {
    setShowTestcaseOptions(false);
    onStateChange({
      selectedTestcase: value,
      selectedParams: {},
      searchText: value,
    });
  };

  const handleParamChange = (key: string, token: string) => {
    const newParams = { ...selectedParams };
    if (token === "") {
      delete newParams[key];
    } else {
      newParams[key] = _.find(
        filterOptions[key],
        (value) => paramValueToken(value) === token
      );
    }
    onStateChange({ selectedParams: newParams });
  };

  /**
   * Navigate to a specific permutation.
   * Replaces any existing filter text with a
   * targeted suite+case filter for the selected
   * permutation, then navigates via UID path.
   */
  const handleResultClick = (permutation: Testcase) => {
    if (!reportUid) return;

    if (handleNavFilter) {
      const name = permutation.entry.name;
      const test = permutation.reportTestName || permutation.testName;
      const suite = permutation.testsuiteName;
      const filters: NonNullable<NavFilter["filters"]> = [];
      const textTerms: string[] = [];
      if (test) {
        filters.push({
          type: "regexp",
          search: `^${_.escapeRegExp(test)}$`,
        });
        if (!test.includes('"')) {
          textTerms.push(`re:"^${_.escapeRegExp(test)}$"`);
        }
      }
      if (suite) {
        filters.push({
          type: "regexp",
          search: `^${_.escapeRegExp(suite)}$`,
        });
        if (!suite.includes('"')) {
          textTerms.push(`re:"^${_.escapeRegExp(suite)}$"`);
        }
      }
      filters.push({
        type: "regexp",
        search: `^${_.escapeRegExp(name)}$`,
      });
      if (!name.includes('"')) {
        textTerms.push(`re:"^${_.escapeRegExp(name)}$"`);
      }
      handleNavFilter({
        text: textTerms.length === filters.length ? textTerms.join(" ") : "",
        filters,
      });
    }

    onNavigate(permutation.entry.uids || []);
    onClose();
  };

  const handleResultKeyDown = (e: ReactKeyboardEvent, perm: Testcase) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleResultClick(perm);
    }
  };

  const paramKeys = _.keys(filterOptions);
  const hasTestcases = uniqueTestcaseNames.length > 0;
  const isParametrized = _.some(
    permutations,
    (permutation) => permutation.parametrizationUid
  );

  return (
    <div
      ref={dropdownRef}
      className={css(styles.dropdown)}
      role="dialog"
      aria-label="Extended Search"
    >
      {/* Test/Multitest (Optional) */}
      <div className={css(styles.section)}>
        <label className={css(styles.label)}>Test (Optional)</label>
        <select
          className={css(styles.select)}
          value={selectedTest}
          onChange={handleTestChange}
        >
          <option value="">-- All Tests --</option>
          {uniqueTestNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Testsuite (Optional) */}
      <div className={css(styles.section)}>
        <label className={css(styles.label)}>Testsuite (Optional)</label>
        <select
          className={css(styles.select)}
          value={selectedTestsuite}
          onChange={handleTestsuiteChange}
        >
          <option value="">-- All Testsuites --</option>
          {uniqueTestsuiteNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Testcase (Mandatory) */}
      <div className={css(styles.section)}>
        <label className={css(styles.label)}>Testcase</label>
        <div>
          <input
            type="text"
            className={css(styles.select)}
            placeholder="Type to search or select..."
            value={searchText}
            onChange={handleTestcaseSearch}
            onFocus={handleTestcaseFocus}
            onClick={handleTestcaseFocus}
            autoComplete="off"
            role="combobox"
            aria-expanded={showTestcaseOptions}
            aria-controls={testcaseOptionsId}
          />
          {showTestcaseOptions && (
            <div
              id={testcaseOptionsId}
              className={css(styles.testcaseOptions)}
              role="listbox"
            >
              {filteredTestcaseNames.length === 0 ? (
                <div className={css(styles.noResults)}>
                  No matching testcases found
                </div>
              ) : (
                filteredTestcaseNames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className={css(
                      styles.testcaseOption,
                      name === selectedTestcase && styles.selectedOption
                    )}
                    role="option"
                    aria-selected={name === selectedTestcase}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleTestcaseSelect(name)}
                  >
                    {name}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Parameter Filters */}
      {selectedTestcase && paramKeys.length > 0 && (
        <div className={css(styles.section)}>
          <label className={css(styles.label)}>Filter by Parameters</label>
          <div className={css(styles.paramsGrid)}>
            {paramKeys.map((key) => (
              <div key={key} className={css(styles.paramItem)}>
                <label className={css(styles.paramLabel)}>
                  {key.replace(/_/g, " ")}
                </label>
                <select
                  className={css(styles.select, styles.paramSelect)}
                  value={
                    key in selectedParams
                      ? paramValueToken(selectedParams[key])
                      : ""
                  }
                  onChange={(e) => handleParamChange(key, e.target.value)}
                >
                  <option value="">Any</option>
                  {filterOptions[key].map((val) => (
                    <option
                      key={paramValueToken(val)}
                      value={paramValueToken(val)}
                    >
                      {formatParamValue(val)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* No params message */}
      {selectedTestcase && paramKeys.length === 0 && (
        <div className={css(styles.section)}>
          <div className={css(styles.noResults)}>
            {isParametrized
              ? "Parameter data is unavailable in this report. "
              : "No parameters found. "}
            Showing all matching testcases.
          </div>
        </div>
      )}

      {/* Results */}
      {selectedTestcase && (
        <div className={css(styles.section, styles.lastSection)}>
          <label className={css(styles.label)}>
            Permutations ({filteredPermutations.length})
          </label>
          <div
            className={css(styles.results)}
            role="listbox"
            aria-label="Matching permutations"
          >
            {filteredPermutations.length === 0 ? (
              <div className={css(styles.noResults)}>
                No matching permutations found
              </div>
            ) : (
              filteredPermutations.map((perm, index) => (
                <div
                  key={perm.entry.uids?.join("/")}
                  className={css(
                    styles.resultItem,
                    index === filteredPermutations.length - 1 &&
                      styles.lastResultItem
                  )}
                  role="option"
                  aria-selected={false}
                  tabIndex={0}
                  onClick={() => handleResultClick(perm)}
                  onKeyDown={(e) => handleResultKeyDown(e, perm)}
                  title={`Navigate to ${perm.entry.name}`}
                >
                  {perm.entry.name}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Prompt when no testcase selected */}
      {!selectedTestcase && hasTestcases && (
        <div className={css(styles.noResults)}>
          Select a testcase to see permutations
        </div>
      )}

      {/* Loading or empty */}
      {!report && (
        <div className={css(styles.noResults)}>Loading report data...</div>
      )}
      {report && !hasTestcases && (
        <div className={css(styles.noResults)}>
          No testcases found in report
        </div>
      )}
    </div>
  );
};

const styles = StyleSheet.create({
  dropdown: {
    position: "absolute",
    top: "100%",
    left: 0,
    marginTop: "8px",
    width: "100%",
    minWidth: "min(400px, 100%)",
    maxWidth: "500px",
    maxHeight: "550px",
    overflowY: "auto",
    backgroundColor: "#ffffff",
    border: "1px solid #d0d0d0",
    borderRadius: "6px",
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.15)",
    zIndex: 1000,
    padding: "16px",
  },
  select: {
    width: "100%",
    padding: "8px 12px",
    marginBottom: "8px",
    border: "1px solid #c0c0c0",
    borderRadius: "4px",
    fontSize: "14px",
    backgroundColor: "#fff",
    cursor: "pointer",
    ":focus": {
      outline: "none",
      borderColor: "#007bff",
      boxShadow: "0 0 0 2px rgba(0, 123, 255, 0.25)",
    },
  },
  testcaseOptions: {
    maxHeight: "220px",
    overflowY: "auto",
    border: "1px solid #ddd",
    borderRadius: "4px",
    backgroundColor: "#fff",
  },
  testcaseOption: {
    display: "block",
    width: "100%",
    padding: "8px 12px",
    border: "none",
    borderBottom: "1px solid #e8e8e8",
    backgroundColor: "#fff",
    color: "#333",
    fontSize: "13px",
    textAlign: "left",
    cursor: "pointer",
    ":last-child": { borderBottom: "none" },
    ":hover": { backgroundColor: "#1976d2", color: "#fff" },
  },
  selectedOption: { backgroundColor: "#1976d2", color: "#fff" },
  label: {
    display: "block",
    marginBottom: "6px",
    fontWeight: 600,
    fontSize: "13px",
    color: "#333",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  section: {
    marginBottom: "16px",
    paddingBottom: "12px",
    borderBottom: "1px solid #eee",
  },
  lastSection: { borderBottom: "none", marginBottom: 0, paddingBottom: 0 },
  results: {
    maxHeight: "220px",
    overflowY: "auto",
    border: "1px solid #ddd",
    borderRadius: "4px",
    backgroundColor: "#fafafa",
  },
  resultItem: {
    padding: "10px 12px",
    cursor: "pointer",
    borderBottom: "1px solid #e8e8e8",
    fontSize: "13px",
    fontFamily: "monospace",
    backgroundColor: "#fff",
    color: "#333",
    transition: "background-color 0.15s ease, color 0.15s ease",
    ":hover": { backgroundColor: "#1976d2", color: "#ffffff" },
  },
  lastResultItem: { borderBottom: "none" },
  noResults: {
    padding: "16px",
    color: "#888",
    fontStyle: "italic",
    textAlign: "center",
    backgroundColor: "#f9f9f9",
    borderRadius: "4px",
  },
  paramsGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "12px",
  },
  paramItem: { marginBottom: 0 },
  paramLabel: {
    display: "block",
    marginBottom: "4px",
    fontWeight: 500,
    fontSize: "11px",
    color: "#666",
    textTransform: "capitalize",
  },
  paramSelect: { marginBottom: 0 },
});

export default ExtendedSearchDropdown;

export {
  collectTestcases,
  paramValueToken,
  getUniqueField,
  buildFilterOptions,
  applyParamFilters,
};
