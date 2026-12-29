import React, { useState, type ComponentProps } from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import type {
  ReportEntry,
  ReportItem,
  TestplanReport,
} from "../../Common/types";
import { filterEntries } from "../../Report/reportFilter";
import { PropagateIndices, isReportLeaf } from "../../Report/reportUtils";
import ExtendedSearchDropdown, {
  collectTestcases,
  paramValueToken,
  buildFilterOptions,
  applyParamFilters,
} from "../ExtendedSearchDropdown";

type Props = ComponentProps<typeof ExtendedSearchDropdown>;

function defaultProps(): Props {
  return {
    report: {
      uid: "report-1",
      entries: [
        {
          category: "multitest",
          name: "MyTest",
          uid: "mt1",
          entries: [
            {
              category: "testsuite",
              name: "MySuite",
              uid: "ts1",
              entries: [
                {
                  category: "testcase",
                  name: "case1",
                  uid: "tc1",
                  uids: ["report-1", "mt1", "ts1", "tc1"],
                },
              ],
            },
          ],
        },
      ],
    } as unknown as TestplanReport,
    onNavigate: vi.fn(),
    onClose: vi.fn(),
    handleNavFilter: vi.fn(),
    value: {
      selectedTest: "",
      selectedTestsuite: "",
      selectedTestcase: "",
      selectedParams: {},
      searchText: "",
    },
    onStateChange: vi.fn(),
  };
}

function parametrizedReport(
  version: number,
  testcaseEntries: Partial<ReportEntry>[]
) {
  const reportUid = `report-v${version}`;
  return {
    version,
    uid: reportUid,
    entries: [
      {
        category: "multitest",
        name: "MyTest",
        uid: "mt1",
        entries: [
          {
            category: "testsuite",
            name: "MySuite",
            uid: "ts1",
            entries: [
              {
                category: "parametrization",
                name: "test_order",
                uid: "test_order",
                entries: testcaseEntries.map((entry) => ({
                  ...entry,
                  uids: [reportUid, "mt1", "ts1", "test_order", entry.uid],
                })),
              },
            ],
          },
        ],
      },
    ],
  } as unknown as TestplanReport;
}

describe("ExtendedSearchDropdown", () => {
  let props: Props;

  const Dropdown = () => {
    const [value, setValue] = useState(props.value);
    const onStateChange: Props["onStateChange"] = (patch) => {
      props.onStateChange(patch);
      setValue((prev) => ({ ...prev, ...patch }));
    };
    return (
      <ExtendedSearchDropdown
        {...props}
        value={value}
        onStateChange={onStateChange}
      />
    );
  };
  const renderDropdown = () => render(<Dropdown />).container;
  const input = () => screen.getByPlaceholderText(/^Type to search/);
  const labels = (container: HTMLElement) =>
    Array.from(container.querySelectorAll("label"), (l) => l.textContent);
  const options = (container: HTMLElement) =>
    container.querySelectorAll('button[role="option"]');
  const results = () => screen.queryAllByTitle(/^Navigate to/);

  beforeEach(() => {
    props = defaultProps();
  });

  it("renders test, testsuite, and testcase sections", () => {
    expect(labels(renderDropdown())).toEqual([
      "Test (Optional)",
      "Testsuite (Optional)",
      "Testcase",
    ]);
  });

  it("does not close when the trigger is clicked", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    props.triggerRef = { current: trigger };
    render(<ExtendedSearchDropdown {...props} />);

    fireEvent.mouseDown(trigger);

    expect(props.onClose).not.toHaveBeenCalled();
    trigger.remove();
  });

  it("closes when clicking outside the dropdown and trigger", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    props.triggerRef = { current: trigger };
    render(<ExtendedSearchDropdown {...props} />);

    fireEvent.mouseDown(document.body);

    expect(props.onClose).toHaveBeenCalledTimes(1);
    trigger.remove();
  });

  it("persists clearing the selected testcase", () => {
    props.value.selectedTestcase = "case1";
    props.value.selectedParams = { quantity: 1000 };
    props.value.searchText = "case1";
    renderDropdown();

    fireEvent.change(input(), { target: { value: "" } });

    expect(props.onStateChange).toHaveBeenLastCalledWith({
      selectedTestcase: "",
      selectedParams: {},
      searchText: "",
    });
  });

  it("keeps the selected testcase and opens all options on focus", () => {
    props.value.selectedTestcase = "case1";
    props.value.selectedParams = { quantity: 1000 };
    props.value.searchText = "case1";
    const dropdown = renderDropdown();

    fireEvent.focus(input());

    expect(input()).toHaveValue("case1");
    expect(options(dropdown)).toHaveLength(1);
    expect(props.onStateChange).not.toHaveBeenCalled();
  });

  it("selects a testcase from the dropdown", () => {
    props.value.selectedTestcase = "case1";
    props.value.selectedParams = { quantity: 1000 };
    props.value.searchText = "case1";
    const dropdown = renderDropdown();

    fireEvent.click(input());
    fireEvent.click(options(dropdown)[0]);

    expect(props.onStateChange).toHaveBeenLastCalledWith({
      selectedTestcase: "case1",
      selectedParams: {},
      searchText: "case1",
    });
  });

  it("allows editing a selected testcase as a normal combobox", () => {
    props.value.selectedTestcase = "case1";
    props.value.searchText = "case1";
    const dropdown = renderDropdown();

    fireEvent.change(input(), {
      target: { value: "case" },
    });

    expect(input()).toHaveValue("case");
    expect(options(dropdown)).toHaveLength(1);
    expect(props.onStateChange).toHaveBeenLastCalledWith({
      selectedTestcase: "",
      selectedParams: {},
      searchText: "case",
    });
  });

  it("keeps the testcase name when typing an exact match", () => {
    renderDropdown();

    fireEvent.change(input(), {
      target: { value: "case1" },
    });

    expect(input()).toHaveValue("case1");
    expect(props.onStateChange).toHaveBeenLastCalledWith({
      selectedTestcase: "case1",
      selectedParams: {},
      searchText: "case1",
    });
  });

  it("does not infer parameters when structured data is absent", () => {
    props.report = parametrizedReport(4, [
      {
        category: "testcase",
        name: "test_order <quantity=1000>",
        uid: "test_order__quantity_1000",
      },
      {
        category: "testcase",
        name: "test_order <quantity=5000>",
        uid: "test_order__quantity_5000",
      },
    ]);
    props.value.selectedTestcase = "test_order";
    props.value.searchText = "test_order";

    const dropdown = renderDropdown();

    expect(dropdown).not.toHaveTextContent("Filter by Parameters");
    expect(results()).toHaveLength(2);
  });

  it("uses structured parameters when they are available", () => {
    props.report = parametrizedReport(4, [
      {
        category: "testcase",
        name: "test_order 0",
        uid: "test_order__0",
        parametrization_kwargs: {
          quantity: 1000,
          side: "Buy",
        },
      },
      {
        category: "testcase",
        name: "test_order 1",
        uid: "test_order__1",
        parametrization_kwargs: {
          quantity: 5000,
          side: "Sell",
        },
      },
    ]);
    props.value.selectedTestcase = "test_order";
    props.value.searchText = "test_order";

    const dropdown = renderDropdown();

    expect(labels(dropdown)).toEqual([
      "Test (Optional)",
      "Testsuite (Optional)",
      "Testcase",
      "Filter by Parameters",
      "quantity",
      "side",
      "Permutations (2)",
    ]);
    expect(results()).toHaveLength(2);
  });

  it("navigates using the propagated UID chain", () => {
    props.report = parametrizedReport(4, [
      {
        category: "testcase",
        name: "test_order 0",
        uid: "test_order__0",
        parametrization_kwargs: { quantity: 1000 },
      },
    ]);
    Object.assign(props.report.entries[0], {
      name: "MyTest - part(7/10)",
      definition_name: "MyTest",
      part: [7, 10],
    });
    props.value.selectedTestcase = "test_order";
    props.value.searchText = "test_order";

    renderDropdown();
    fireEvent.click(results()[0]);

    expect(props.onNavigate).toHaveBeenCalledWith([
      "report-v4",
      "mt1",
      "ts1",
      "test_order",
      "test_order__0",
    ]);
    expect(props.handleNavFilter).toHaveBeenCalledWith({
      text:
        're:"^MyTest - part\\(7/10\\)$" ' +
        're:"^MySuite$" re:"^test_order 0$"',
      filters: [
        {
          type: "regexp",
          search: "^MyTest - part\\(7/10\\)$",
        },
        { type: "regexp", search: "^MySuite$" },
        { type: "regexp", search: "^test_order 0$" },
      ],
    });
  });

  it("keeps filters valid for testcase names containing quotes", () => {
    props.report = parametrizedReport(4, [
      {
        category: "testcase",
        name: 'test_order "quoted"',
        uid: "test_order__quoted",
        parametrization_kwargs: { quantity: 1000 },
      },
    ]);
    props.value.selectedTestcase = "test_order";
    props.value.searchText = "test_order";

    renderDropdown();
    fireEvent.click(results()[0]);

    expect(props.handleNavFilter).toHaveBeenCalledWith({
      text: "",
      filters: [
        { type: "regexp", search: "^MyTest$" },
        { type: "regexp", search: "^MySuite$" },
        {
          type: "regexp",
          search: '^test_order "quoted"$',
        },
      ],
    });
  });

  it("uses full UID keys and exactly filters multitests sharing a prefix", () => {
    const handleNavFilter = vi.fn<NonNullable<Props["handleNavFilter"]>>();
    props.handleNavFilter = handleNavFilter;
    const report = parametrizedReport(4, [
      {
        category: "testcase",
        name: "test_order 0",
        uid: "test_order__0",
        parametrization_kwargs: { quantity: 1000 },
      },
    ]);
    const secondMultitest = JSON.parse(JSON.stringify(report.entries[0]));
    secondMultitest.name = "MyTest2";
    secondMultitest.uid = "mt2";
    secondMultitest.entries[0].entries[0].entries[0].uids[1] = "mt2";
    report.entries.push(secondMultitest);
    const addLogs = (entry: ReportItem) => {
      entry.logs = [];
      if (entry.category === "testcase") {
        entry.type = "TestCaseReport";
      }
      if (!isReportLeaf(entry)) {
        entry.entries.forEach(addLogs);
      }
    };
    addLogs(report);
    props.report = PropagateIndices(report);
    props.value.selectedTestcase = "test_order";
    props.value.searchText = "test_order";

    renderDropdown();
    expect(results()).toHaveLength(2);
    results().forEach((item) => fireEvent.click(item));
    expect(vi.mocked(props.onNavigate).mock.calls).toEqual([
      [["report-v4", "mt1", "ts1", "test_order", "test_order__0"]],
      [["report-v4", "mt2", "ts1", "test_order", "test_order__0"]],
    ]);

    const { filters } = handleNavFilter.mock.calls[0][0];
    const filtered = filterEntries(report.entries, filters || []);

    expect(filtered.map((entry) => entry.name)).toEqual(["MyTest"]);
  });
});

describe("ExtendedSearchDropdown helpers", () => {
  const collect = (entries: unknown[] | null) =>
    collectTestcases(entries as ReportEntry[] | null);

  describe("collectTestcases", () => {
    it.each([null, []])("returns an empty array for %p", (entries) => {
      expect(collect(entries)).toEqual([]);
    });

    it("collects testcases from nested report structure", () => {
      const entries = [
        {
          category: "multitest",
          name: "MyTest",
          uid: "mt1",
          entries: [
            {
              category: "testsuite",
              name: "MySuite",
              uid: "ts1",
              entries: [
                {
                  category: "testcase",
                  name: "case1",
                  uid: "tc1",
                },
              ],
            },
          ],
        },
      ];

      const result = collect(entries);
      expect(result).toHaveLength(1);
      expect(result[0].entry.name).toBe("case1");
      expect(result[0].testName).toBe("MyTest");
      expect(result[0].testsuiteName).toBe("MySuite");
      expect(result[0].baseName).toBe("case1");
    });

    it("groups testcases from all parts under the multitest definition", () => {
      const makePart = (index: number) => ({
        category: "multitest",
        name: `MyTest - part(${index}/2)`,
        definition_name: "MyTest",
        part: [index, 2],
        uid: `mt${index}`,
        entries: [
          {
            category: "testsuite",
            name: "MySuite",
            uid: `ts${index}`,
            entries: [
              {
                category: "parametrization",
                name: "case1",
                uid: `params${index}`,
                entries: [
                  {
                    category: "testcase",
                    name: `case1__${index}`,
                    uid: `tc${index}`,
                  },
                ],
              },
            ],
          },
        ],
      });

      const result = collect([makePart(0), makePart(1)]);

      expect(result.map((testcase) => testcase.testName)).toEqual([
        "MyTest",
        "MyTest",
      ]);
      expect(result.map((testcase) => testcase.testsuiteName)).toEqual([
        "MySuite",
        "MySuite",
      ]);
    });

    it("does not recurse into testcase assertion entries", () => {
      const entries = [
        {
          category: "testcase",
          type: "TestCaseReport",
          name: "case1",
          uid: "tc1",
          entries: [
            {
              category: "testcase",
              name: "assertion-like entry",
              uid: "nested",
            },
          ],
        },
      ];

      const result = collect(entries);

      expect(result).toHaveLength(1);
      expect(result[0].entry.uid).toBe("tc1");
    });

    it("groups permutations using their parent report", () => {
      const entries = [
        {
          category: "parametrization",
          name: "test_order",
          uid: "test_order",
          entries: [
            {
              category: "testcase",
              name: "test_order 0",
              uid: "test_order__0",
            },
            {
              category: "testcase",
              name: "test_order 1",
              uid: "test_order__1",
            },
          ],
        },
      ];

      const result = collect(entries);

      expect(result).toHaveLength(2);
      expect(result[0].baseName).toBe("test_order");
      expect(result[1].baseName).toBe("test_order");
      expect(result[0].parametrizationUid).toBe("test_order");
    });

    it("handles a report subtree with more than 100000 testcases", () => {
      const entries = [
        {
          category: "multitest",
          name: "large",
          entries: Array.from({ length: 125000 }, (_, index) => ({
            category: "testcase",
            name: `case${index}`,
            uid: `case${index}`,
          })),
        },
      ];

      expect(collect(entries)).toHaveLength(125000);
    });
  });

  describe("parameter value tokens", () => {
    it("uses type-aware tokens", () => {
      expect(paramValueToken(1)).not.toBe(paramValueToken("1"));
      expect(paramValueToken(false)).not.toBe(paramValueToken("false"));
    });
  });

  describe("buildFilterOptions", () => {
    it("builds unique sorted values per param key", () => {
      const perms = [
        { params: { side: "BUY", market: "PS" } },
        { params: { side: "SELL", market: "PS" } },
        { params: { side: "BUY", market: "HK" } },
      ];
      const result = buildFilterOptions(perms);
      expect(result.side).toEqual(["BUY", "SELL"]);
      expect(result.market).toEqual(["HK", "PS"]);
    });

    it("preserves types and sorts numeric values numerically", () => {
      const perms = [
        { params: { quantity: 10, value: 1 } },
        { params: { quantity: 9, value: "1" } },
        { params: { quantity: 100, value: 1 } },
      ];

      const result = buildFilterOptions(perms);

      expect(result.quantity).toEqual([9, 10, 100]);
      expect(result.value).toEqual([1, "1"]);
    });

    it("sorts mixed parameter values consistently", () => {
      const perms = [
        { params: { value: 1000 } },
        { params: { value: "1000" } },
        { params: { value: true } },
        { params: { value: null } },
        { params: { value: "" } },
        { params: { value: 2.5 } },
        { params: { value: 500 } },
      ];

      expect(buildFilterOptions(perms).value).toEqual([
        "",
        2.5,
        500,
        1000,
        "1000",
        null,
        true,
      ]);
    });
  });

  describe("applyParamFilters", () => {
    const perms = [
      { params: { side: "BUY", qty: "100" } },
      { params: { side: "SELL", qty: "100" } },
      { params: { side: "BUY", qty: "200" } },
    ];

    it("returns all when no filters selected", () => {
      expect(applyParamFilters(perms, {})).toHaveLength(3);
    });

    it("filters by multiple params", () => {
      const result = applyParamFilters(perms, { side: "BUY", qty: "100" });
      expect(result).toHaveLength(1);
    });

    it("treats empty string and null as real parameter values", () => {
      const nullable = [
        { params: { note: null } },
        { params: { note: "" } },
        { params: { note: "hello" } },
      ];

      expect(applyParamFilters(nullable, { note: null })).toEqual([
        nullable[0],
      ]);
      expect(applyParamFilters(nullable, { note: "" })).toEqual([nullable[1]]);
    });

    it("distinguishes structured values by type", () => {
      const typed = [
        { params: { value: 1, enabled: false } },
        { params: { value: "1", enabled: "false" } },
      ];

      expect(applyParamFilters(typed, { value: 1 })).toEqual([typed[0]]);
      expect(applyParamFilters(typed, { enabled: false })).toEqual([typed[0]]);
    });
  });
});
