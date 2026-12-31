import React, { useState, useEffect, type ReactNode } from "react";
import { useRouteMatch } from "react-router-dom";
import axios from "axios";
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  Tooltip,
  Legend,
  CategoryScale,
  LineElement,
  LinearScale,
  PointElement,
  TimeSeriesScale,
  Filler,
  type ChartDataset,
} from "chart.js";
import { format as dateFormat, addMinutes as dateAddMinutes } from "date-fns";
import { Line, Bar } from "react-chartjs-2";
import annotationPlugin from "chartjs-plugin-annotation";
import "chartjs-adapter-date-fns";
import _ from "lodash";
import prettyBytes, { type Options } from "pretty-bytes";
import { getResourceUrl, timeToTimestamp } from "../Common/utils";
import {
  ORANGE,
  LIGHT_ORANGE,
  RED,
  LIGHT_RED,
  GREEN,
  LIGHT_GREEN,
  BLUE,
  DARK_BLUE,
  TEAL,
  DARK_TEAL,
  YELLOW,
  DARK_YELLOW,
  ROSE,
  DARK_ROSE,
  LOCALHOST,
  STATUS_CATEGORY,
} from "../Common/defaults";
import type {
  Interval,
  Status,
  TestplanReport,
  Timer,
} from "../Common/types";

type OldTimer = Partial<Record<string, Interval>>;

type TimeRange = [start: number, end: number];

interface Stage {
  start?: number | null;
  end?: number | null;
}

type NormalizedTimer = Record<"setup" | "run" | "teardown", Stage>;

interface TimerEntry {
  name: string;
  uid: string;
  status: Status;
  timer: NormalizedTimer[];
}

type TimerEntries = Record<string, TimerEntry[]>;

interface HostMeta {
  uid: string;
  hostname?: string;
  is_local?: boolean;
  resource_file?: string | null;
  cpu_count?: number | null;
  memory_size?: number;
  disk_size?: number | null;
  disk_path?: string | null;
  max_cpu?: number | null;
  max_memory?: number | null;
  max_disk?: number | null;
  max_iops?: number | null;
  extra_info?: (string | string[])[];
}

interface ResourceEntry {
  metaData: HostMeta;
  timer: TimerEntry[];
}

interface HostUsage {
  time: number[];
  cpu: number[];
  memory: number[];
  disk: number[];
  iops: number[];
  system_load?: number[];
}

interface GraphPoint {
  x: number;
  y: number;
}

interface ValueTicks {
  format?: Intl.NumberFormatOptions;
  callback?: (value: string | number) => string;
}

interface TestTimes {
  startTime?: number;
  endTime?: number;
}

type ResourceReport = Pick<
  TestplanReport,
  "entries" | "timer" | "resource_meta_path"
>;

interface PanelProps {
  timerEntries: TimerEntries;
  resourceEntries: Record<string, ResourceEntry> | null;
  testStartTime?: number;
  testEndTime?: number;
  showSummary: boolean;
  setShowSummary: (show: boolean) => void;
}

ChartJS.register(
  ArcElement,
  BarElement,
  Tooltip,
  Legend,
  Filler,
  CategoryScale,
  LineElement,
  LinearScale,
  PointElement,
  TimeSeriesScale,
  annotationPlugin
);

const hostEntryPrefix = "hostEntry";
const anchorPrefix = "anchor";

const percentageTicks = (): ValueTicks => {
  return {
    format: {
      style: "percent",
    },
  };
};

const defaultTicks = (): ValueTicks => {
  return {
    format: {
      style: "decimal",
    },
  };
};

const prettySizeTicks = (options?: Options): ValueTicks => {
  return {
    callback: (val) => {
      return prettyBytes(Number(val), options);
    },
  };
};

const normalizeStartEndTime = (timer: NormalizedTimer[]): TimeRange | null => {
  const start = timer[0]?.setup?.start || timer[0]?.run?.start;
  const end = timer[0]?.teardown?.end || timer[0]?.run?.end;
  return start && end ? [start, end] : null;
};

const AnchorDiv = ({ elementIds }: { elementIds: string[] }) => (
  <>
    {elementIds.map((uid) => (
      <div key={uid} id={`${anchorPrefix}${uid}`}></div>
    ))}
  </>
);

const ResourceGraph = ({
  data,
  label,
  startTime,
  endTime,
  valueTicks,
  lineColor,
  fillColor,
  cap,
}: TestTimes & {
  data: GraphPoint[];
  label: string;
  valueTicks: () => ValueTicks;
  lineColor: string;
  fillColor: string;
  cap?: number;
}) => {
  const ticks = valueTicks();
  const ticksCallback = ticks.callback;
  const annotation = cap
    ? {
        annotations: {
          total: {
            type: "line" as const,
            yMin: cap,
            yMax: cap,
            borderColor: "rgb(255, 99, 132)",
            borderWidth: 2,
          },
        },
      }
    : {};
  const tickInterval = data.length > 10 ? Math.ceil(data.length / 10) : 1;
  const timezoneOffset = new Date().getTimezoneOffset();
  return (
    <div
      style={{
        height: "150px",
        width: "100%",
      }}
    >
      <Line
        width="100%"
        height="150"
        data={{
          datasets: [
            {
              fill: true,
              data: data,
              borderColor: lineColor,
              backgroundColor: fillColor,
              label: label,
            },
          ],
        }}
        options={{
          maintainAspectRatio: false,
          responsive: true,
          elements: {
            point: {
              radius: 0,
            },
          },
          interaction: {
            intersect: false,
            mode: "index",
          },
          animation: {
            duration: 0, // disable animation
          },
          scales: {
            x: {
              type: "timeseries",
              min: startTime,
              max: endTime,
              ticks: {
                callback: (value, index) => {
                  if (index % tickInterval === 0) {
                    return `${dateFormat(
                      dateAddMinutes(Number(value), timezoneOffset),
                      "HH:mm:ss"
                    )}Z`;
                  }
                  return null;
                },
              },
            },
            y: {
              ticks: ticks,
              beginAtZero: true,
            },
          },
          plugins: {
            tooltip: {
              animation: false,
              callbacks: {
                title: (context) => {
                  return `${dateFormat(
                    dateAddMinutes(
                      (context[0].raw as GraphPoint).x,
                      timezoneOffset
                    ),
                    "HH:mm:ss"
                  )}Z`;
                },
                label: (context) => {
                  if (ticksCallback) {
                    return `${label}: ${ticksCallback(
                      (context.raw as GraphPoint).y
                    )}`;
                  } else {
                    return `${label}: ${context.formattedValue}`;
                  }
                },
              },
            },
            annotation: annotation,
          },
        }}
      />
    </div>
  );
};

const TimerGraph = ({
  timerEntries,
  startTime,
  endTime,
}: TestTimes & { timerEntries: TimerEntry[] }) => {
  const labels = timerEntries.map((entity) => entity.name);
  const timezoneOffset = new Date().getTimezoneOffset();
  const isPassed = ({ status }: TimerEntry) =>
    status === STATUS_CATEGORY.passed;
  const datasets: ChartDataset<"bar", (TimeRange | null)[]>[] = [
    {
      data: timerEntries.map((entity) => normalizeStartEndTime(entity.timer)),
      backgroundColor: timerEntries.map((entity) =>
        isPassed(entity) ? LIGHT_GREEN : LIGHT_RED
      ),
      borderColor: timerEntries.map((entity) =>
        isPassed(entity) ? GREEN : RED
      ),
      borderWidth: 2,
      borderRadius: Number.MAX_VALUE,
      borderSkipped: false,
      barThickness: 6,
      minBarLength: 2,
    },
  ];

  const height = 10 + timerEntries.length * 5;
  return (
    <div
      style={{
        width: "100%",
      }}
    >
      <Bar
        height={height}
        options={{
          indexAxis: "y",
          responsive: true,
          animation: {
            duration: 0, // disable animation
          },
          scales: {
            x: {
              type: "time",
              min: startTime,
              max: endTime,
              time: {
                unit: "second",
              },
              ticks: {
                autoSkip: false,
                maxTicksLimit: 10,
                callback: (value, index) => {
                  return `${dateFormat(
                    dateAddMinutes(Number(value), timezoneOffset),
                    "HH:mm:ss"
                  )}Z`;
                },
              },
            },
            y: {
              ticks: {
                autoSkip: false,
              },
            },
          },
          plugins: {
            legend: {
              display: false,
            },
            tooltip: {
              callbacks: {
                label: (context) => {
                  const [start, end] = context.raw as TimeRange;
                  return [
                    `From: ${dateFormat(
                      dateAddMinutes(start, timezoneOffset),
                      "HH:mm:ss"
                    )}Z`,
                    `To: ${dateFormat(
                      dateAddMinutes(end, timezoneOffset),
                      "HH:mm:ss"
                    )}Z`,
                    `Duration: ${((end - start) / 1000).toFixed(2)}s`,
                  ];
                },
              },
            },
          },
        }}
        data={{
          labels: labels,
          datasets: datasets,
        }}
      />
    </div>
  );
};

const HostResourceGraphContainer = ({
  time,
  cpu,
  memory,
  disk,
  iops,
  startTime,
  endTime,
  memorySize,
  system_load,
}: TestTimes & HostUsage & { memorySize?: number }) => {
  const cpuData: GraphPoint[] = [];
  const memoryData: GraphPoint[] = [];
  const diskData: GraphPoint[] = [];
  const iopsData: GraphPoint[] = [];
  const systemLoadData: GraphPoint[] = [];

  for (let t in time) {
    // cpu is on the "one busy core equals 100%" scale, dividing by 100 turns
    // it into cores so the percent formatter renders e.g. 340%.
    cpuData.push({ x: time[t] * 1000, y: cpu[t] / 100 });
    memoryData.push({ x: time[t] * 1000, y: memory[t] });
    diskData.push({ x: time[t] * 1000, y: disk[t] });
    // systemLoad is optional, only push data when it's available
    if (system_load) {
      systemLoadData.push({ x: time[t] * 1000, y: system_load[t] });
    }
    iopsData.push({
      x: time[t] * 1000,
      y: iops[t],
    });
  }
  const systemLoadGraph = system_load ? (
    <ResourceGraph
      data={systemLoadData}
      label="System Load"
      startTime={startTime}
      endTime={endTime}
      valueTicks={defaultTicks}
      lineColor={ORANGE}
      fillColor={LIGHT_ORANGE}
    />
  ) : null;

  const cpuGraph = (
    <ResourceGraph
      data={cpuData}
      label="CPU"
      startTime={startTime}
      endTime={endTime}
      valueTicks={percentageTicks}
      lineColor={DARK_BLUE}
      fillColor={BLUE}
    />
  );
  const memoryGraph = (
    <ResourceGraph
      data={memoryData}
      label="Memory"
      startTime={startTime}
      endTime={endTime}
      valueTicks={() => {
        return prettySizeTicks({ binary: true });
      }}
      lineColor={DARK_TEAL}
      fillColor={TEAL}
      cap={memorySize}
    />
  );
  const diskGraph = (
    <ResourceGraph
      data={diskData}
      label="Disk"
      startTime={startTime}
      endTime={endTime}
      valueTicks={prettySizeTicks}
      lineColor={DARK_YELLOW}
      fillColor={YELLOW}
    />
  );

  const iopsGraph = (
    <ResourceGraph
      data={iopsData}
      label="IOPS"
      startTime={startTime}
      endTime={endTime}
      valueTicks={defaultTicks}
      lineColor={DARK_ROSE}
      fillColor={ROSE}
    />
  );

  return (
    <>
      {systemLoadGraph}
      {cpuGraph}
      {memoryGraph}
      {diskGraph}
      {iopsGraph}
    </>
  );
};

const HostMetaTitle = ({
  uid,
  hostname,
  cpuCount,
  diskSize,
  diskPath,
  memorySize,
  extraInfo,
  isLocal,
}: {
  uid: string;
  hostname?: string;
  cpuCount?: number | null;
  diskSize?: number | null;
  diskPath?: string | null;
  memorySize?: number;
  extraInfo?: (string | string[])[];
  isLocal?: boolean;
}) => {
  let uidDiv;
  if (isLocal) {
    uidDiv = (
      <>
        {hostname}
        <span style={{ marginLeft: "5px", fontSize: "10px", color: "gray" }}>
          {LOCALHOST}
        </span>
      </>
    );
  } else if (hostname !== uid) {
    uidDiv = (
      <>
        {hostname}
        <span style={{ marginLeft: "5px", fontSize: "10px", color: "gray" }}>
          {uid}
        </span>
      </>
    );
  } else {
    uidDiv = <>{hostname}</>;
  }
  const cpuInfo = _.isNil(cpuCount) ? null : (
    <span>CPU: {cpuCount * 100}%</span>
  );
  const memoryInfo = _.isNil(memorySize) ? null : (
    <span>Memory Size: {prettyBytes(memorySize, { binary: true })}</span>
  );
  const diskInfo = _.isNil(diskSize) ? null : (
    <span>Disk Size: {prettyBytes(diskSize)}</span>
  );
  const diskPathInfo = _.isNil(diskPath) ? null : (
    <span>Disk Path: {diskPath}</span>
  );
  return (
    <div
      style={{ width: "100%", textAlign: "left" }}
      id={`resource-host-${uid}`}
    >
      <div style={{ fontSize: "24px" }}>{uidDiv}</div>
      <div style={{ fontSize: "12px", color: "gray" }}>
        {cpuInfo} {memoryInfo} {diskInfo} {diskPathInfo}
      </div>
      {extraInfo?.length ? (
        <div style={{ fontSize: "12px", color: "gray" }}>
          {extraInfo.map((item, index) => {
            return _.isArray(item) ? (
              <div>
                <a
                  key={index}
                  href={item[1]}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item[0]}
                </a>
              </div>
            ) : (
              <div>{item}</div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

const HostResource = ({
  entryTag,
  resourceMetaPath,
  resourceEntry,
  startTime,
  endTime,
}: TestTimes & {
  entryTag: string;
  resourceMetaPath?: string | null;
  resourceEntry: ResourceEntry;
}) => {
  const [hostResourceGraph, setHostResourceGraph] = useState<ReactNode>(null);

  useEffect(() => {
    const resourceFile = resourceEntry.metaData.resource_file;
    if (!resourceMetaPath || !resourceFile) {
      setHostResourceGraph(<>{null}</>);
    } else {
      const hostResourceUrl = getResourceUrl(resourceMetaPath, resourceFile);
      axios
        .get<HostUsage>(hostResourceUrl)
        .then((response) => {
          setHostResourceGraph(
            <>
              <HostResourceGraphContainer
                {...response.data}
                startTime={startTime}
                endTime={endTime}
                memorySize={resourceEntry.metaData.memory_size}
              />
            </>
          );
        })
        .catch((error) => {
          console.error(error);
          setHostResourceGraph(<div>{error.message}</div>);
        });
    }
  }, [resourceMetaPath, resourceEntry, startTime, endTime]);

  let timerGraph = undefined;
  let anchorDiv = undefined;
  if (!_.isNil(resourceEntry.timer)) {
    anchorDiv = (
      <AnchorDiv elementIds={resourceEntry.timer.map((e) => e.uid)} />
    );

    timerGraph = (
      <TimerGraph
        timerEntries={resourceEntry.timer}
        startTime={startTime}
        endTime={endTime}
      />
    );
  }

  return (
    <div
      style={{
        padding: "20px 40px",
        marginBottom: "10px",
        backgroundColor: "#f8f9fa",
        borderRadius: "4px",
        width: "100%",
      }}
      id={entryTag}
    >
      {anchorDiv}
      <HostMetaTitle
        uid={resourceEntry.metaData.uid}
        hostname={resourceEntry.metaData.hostname}
        cpuCount={resourceEntry.metaData.cpu_count}
        diskSize={resourceEntry.metaData.disk_size}
        diskPath={resourceEntry.metaData.disk_path}
        memorySize={resourceEntry.metaData.memory_size}
        extraInfo={resourceEntry.metaData.extra_info}
        isLocal={resourceEntry.metaData.is_local}
      />
      {hostResourceGraph}
      {timerGraph}
    </div>
  );
};

const TopBanner = ({
  maxCPU,
  maxMemory,
  maxDisk,
  maxIOPS,
  showSummary,
  setShowSummary,
}: Pick<PanelProps, "showSummary" | "setShowSummary"> & {
  maxCPU?: number | null;
  maxMemory?: number | null;
  maxDisk?: number | null;
  maxIOPS?: number | null;
}) => {
  const itemStyle = {
    padding: "8px",
    borderRadius: "2px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: "pointer",
  };
  const itemBlueStyle = {
    ...itemStyle,
    border: "1px solid #0597ff",
    backgroundColor: "#e5f0f9",
    color: "#115598",
  };
  const itemGreenStyle = {
    ...itemStyle,
    border: "1px solid #00875a",
    backgroundColor: "#bcefc8",
    color: "#0a5b19",
  };

  const cpuDiv = _.isNil(maxCPU) ? null : (
    <div style={itemBlueStyle}>
      Max CPU Usage: {maxCPU.toFixed(2)}%
    </div>
  );

  const memDiv = _.isNil(maxMemory) ? null : (
    <div style={itemBlueStyle}>
      Max Memory Usage: {prettyBytes(maxMemory, { binary: true })}
    </div>
  );

  const diskDiv = _.isNil(maxDisk) ? null : (
    <div style={itemBlueStyle}>
      Max Disk Usage: {prettyBytes(maxDisk)}
    </div>
  );

  const iopsDiv = _.isNil(maxIOPS) ? null : (
    <div style={itemBlueStyle}>
      Max IOPS: {maxIOPS.toFixed(2)}
    </div>
  );
  const showSummaryDiv = (
    <div
      style={itemGreenStyle}
      onClick={() => {
        setShowSummary(!showSummary);
      }}
    >
      {showSummary ? "Show Detail" : "Show Resource"}
    </div>
  );
  return (
    <div
      style={{
        width: "100%",
        gap: "8px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <div style={{ display: "flex", gap: "8px" }}>
        {cpuDiv}
        {memDiv}
        {diskDiv}
        {iopsDiv}
      </div>
      <div>{showSummaryDiv}</div>
    </div>
  );
};

const HeaderPanelMargin = () => {
  return (
    <div
      key="panel-blank-header-margin"
      style={{ height: "20px", width: "100%" }}
    ></div>
  );
};

const ResourceContainer = ({
  resourceMetaPath,
  resourceEntries,
  timerEntries,
  testStartTime,
  testEndTime,
  showSummary,
  setShowSummary,
}: PanelProps & { resourceMetaPath?: string | null }) => {
  const routeMatch = useRouteMatch<{ selection?: string }>();

  useEffect(() => {
    const selection = routeMatch.params?.selection;
    if (selection) {
      const selectedDiv = document.getElementById(
        `${anchorPrefix}${selection}`
      );
      if (selectedDiv) {
        selectedDiv.scrollIntoView?.({ behavior: "smooth", block: "start" });
      }
    }
  }, [routeMatch]);

  const hostContent: ReactNode[] = [];
  let hostIndex = 0;
  const maxOf = (key: "max_cpu" | "max_memory" | "max_disk" | "max_iops") =>
    _.max(_.map(resourceEntries, ({ metaData }) => metaData[key]));

  if (resourceEntries) {
    for (let host in resourceEntries) {
      hostIndex++;
      const hostMeta = resourceEntries[host].metaData;
      const hostTag = `${hostEntryPrefix}${hostIndex}`;
      const hostDiv = (
        <HostResource
          key={hostMeta.uid}
          entryTag={hostTag}
          resourceMetaPath={resourceMetaPath}
          resourceEntry={resourceEntries[host]}
          startTime={testStartTime}
          endTime={testEndTime}
        />
      );
      if (host === LOCALHOST) {
        hostContent.unshift(hostDiv); // insert to first
      } else {
        hostContent.push(hostDiv);
      }
    }
  }
  const usageBanner = (
    <TopBanner
      maxCPU={maxOf("max_cpu")}
      maxMemory={maxOf("max_memory")}
      maxDisk={maxOf("max_disk")}
      maxIOPS={maxOf("max_iops")}
      showSummary={showSummary}
      setShowSummary={setShowSummary}
    />
  );

  const timerContent: ReactNode[] = [];
  if (!_.isEmpty(timerEntries)) {
    for (let hostId in timerEntries) {
      hostIndex++;
      const hostTag = `${hostEntryPrefix}${hostIndex}`;
      timerContent.push(
        <HostResource
          key={hostId}
          entryTag={hostTag}
          resourceMetaPath={null}
          resourceEntry={{
            metaData: { uid: hostId },
            timer: timerEntries[hostId],
          }}
          startTime={testStartTime}
          endTime={testEndTime}
        />
      );
    }
  }

  return (
    <>
      {usageBanner}
      <HeaderPanelMargin />
      {hostContent}
      {timerContent}
    </>
  );
};

const SummaryContainer = ({
  resourceEntries,
  timerEntries,
  testStartTime,
  testEndTime,
  showSummary,
  setShowSummary,
}: PanelProps) => {
  const labels: (string | undefined)[] = [];
  const datasets: ChartDataset<"bar", (TimeRange | null)[]>[] = [];
  for (const hostId in resourceEntries) {
    resourceEntries[hostId].timer.forEach((entity) => {
      const timeInfo = normalizeStartEndTime(entity.timer);
      if (timeInfo) {
        datasets.push({
          label: entity.name,
          data: [...Array(labels.length).fill(null), timeInfo],
          borderColor: entity.status === STATUS_CATEGORY.passed ? GREEN : RED,
          borderWidth: 2,
          borderRadius: Number.MAX_VALUE,
          borderSkipped: false,
          backgroundColor:
            entity.status === STATUS_CATEGORY.passed ? LIGHT_GREEN : LIGHT_RED,
          barThickness: 6,
          minBarLength: 2,
        });
      }
    });
    labels.push(resourceEntries[hostId].metaData.hostname);
  }
  for (const hostName in timerEntries) {
    timerEntries[hostName].forEach((entity) => {
      const timeInfo = normalizeStartEndTime(entity.timer);
      if (timeInfo) {
        datasets.push({
          label: entity.name,
          data: [...Array(labels.length).fill(null), timeInfo],
          borderColor: entity.status === STATUS_CATEGORY.passed ? GREEN : RED,
          borderWidth: 2,
          borderRadius: Number.MAX_VALUE,
          borderSkipped: false,
          backgroundColor:
            entity.status === STATUS_CATEGORY.passed ? LIGHT_GREEN : LIGHT_RED,
          barThickness: 6,
          minBarLength: 2,
        });
      }
    });
    labels.push(hostName);
  }

  const height = 10 + labels.length * 5;
  const timezoneOffset = new Date().getTimezoneOffset();
  const summaryGraph = (
    <Bar
      height={height}
      options={{
        indexAxis: "y",
        responsive: true,
        animation: {
          duration: 0, // disable animation
        },
        scales: {
          x: {
            type: "time",
            min: testStartTime,
            max: testEndTime,
            time: {
              unit: "second",
            },
            ticks: {
              autoSkip: false,
              maxTicksLimit: 10,
              callback: (value, index) => {
                return `${dateFormat(
                  dateAddMinutes(Number(value), timezoneOffset),
                  "HH:mm:ss"
                )}Z`;
              },
            },
          },
          y: {
            stacked: true,
          },
        },
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            callbacks: {
              label: (context) => {
                const [start, end] = context.raw as TimeRange;
                return [
                  context.dataset.label ?? "",
                  `From: ${dateFormat(
                    dateAddMinutes(start, timezoneOffset),
                    "HH:mm:ss"
                  )}Z To: ${dateFormat(
                    dateAddMinutes(end, timezoneOffset),
                    "HH:mm:ss"
                  )}Z`,
                  `Duration: ${((end - start) / 1000).toFixed(2)}s`,
                ];
              },
            },
          },
        },
      }}
      data={{
        labels: labels,
        datasets: datasets,
      }}
    />
  );

  return (
    <>
      <TopBanner {...{ showSummary, setShowSummary }} />
      <HeaderPanelMargin />
      <div
        style={{
          padding: "20px 40px",
          marginBottom: "10px",
          backgroundColor: "#f8f9fa",
          borderRadius: "4px",
          width: "100%",
        }}
      >
        {summaryGraph}
      </div>
    </>
  );
};

const normalizeTimer = (timer: Timer | OldTimer | null): NormalizedTimer[] => {
  const run = timer?.run;
  const count = Array.isArray(run) ? run.length : run ? 1 : 0;
  const stageAt = (name: keyof NormalizedTimer, index: number) => {
    const stage = timer?.[name];
    const interval = Array.isArray(stage) ? stage[index] : stage;
    return {
      start: timeToTimestamp(interval?.start),
      end: timeToTimestamp(interval?.end),
    };
  };
  return _.times(count, (index) => ({
    setup: stageAt("setup", index),
    run: stageAt("run", index),
    teardown: stageAt("teardown", index),
  }));
};

const extractTimeInfo = (report: ResourceReport) => {
  const timeInfo: TimerEntries = {};
  if (Array.isArray(report.entries)) {
    for (let mtIndex in report.entries) {
      const timer = normalizeTimer(report.entries[mtIndex].timer);
      let host = report.entries[mtIndex].host
        ? report.entries[mtIndex].host
        : LOCALHOST;
      if (_.isNil(timeInfo[host])) {
        timeInfo[host] = [];
      }
      timeInfo[host].push({
        name: report.entries[mtIndex].name,
        uid: report.entries[mtIndex].uid,
        status: report.entries[mtIndex].status,
        timer: timer,
      });
    }
  }
  return timeInfo;
};

/**
 * Render the Resource monitor and event data.
 */
const ResourcePanel = ({ report }: { report: ResourceReport }) => {
  const [resourceMeta, setResourceMeta] = useState<Pick<
    PanelProps,
    "resourceEntries" | "timerEntries"
  > | null>(null);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  useEffect(() => {
    if (resourceMeta || errorInfo) {
      return;
    }

    const timerEntries = extractTimeInfo(report);

    if (!report.resource_meta_path) {
      setResourceMeta({
        resourceEntries: null,
        timerEntries: timerEntries,
      });
      return;
    } else {
      const resourceUrl = getResourceUrl(report.resource_meta_path);
      axios
        .get<{ entries: HostMeta[] }>(resourceUrl)
        .then((response) => {
          const resourceEntries: Record<string, ResourceEntry> = {};
          for (let resourceIndex in response.data.entries) {
            const hostEntry = response.data.entries[resourceIndex];
            if (hostEntry.is_local && !_.isNil(timerEntries[LOCALHOST])) {
              resourceEntries[LOCALHOST] = {
                metaData: hostEntry,
                timer: timerEntries[LOCALHOST],
              };
              delete timerEntries[LOCALHOST];
            } else if (!_.isNil(timerEntries[hostEntry.uid])) {
              resourceEntries[hostEntry.uid] = {
                metaData: hostEntry,
                timer: timerEntries[hostEntry.uid],
              };
              delete timerEntries[hostEntry.uid];
            }
          }

          setResourceMeta({
            resourceEntries: resourceEntries,
            timerEntries: timerEntries,
          });
        })
        .catch((error) => {
          console.error(error);
          setErrorInfo(error.message);
        });
    }
  }, [resourceMeta, report, errorInfo]);

  let content;

  if (errorInfo) {
    content = <div style={{ color: RED }}>{errorInfo}</div>;
  } else if (!resourceMeta) {
    content = <div>Resource data was not collected for this test report.</div>;
  } else {
    const { resourceEntries, timerEntries } = resourceMeta;
    const testRun = normalizeTimer(report.timer)[0]?.run;
    const testStartTime = testRun?.start ?? undefined;
    const testEndTime = testRun?.end ?? undefined;

    if (showSummary) {
      content = (
        <SummaryContainer
          resourceEntries={resourceEntries}
          timerEntries={timerEntries}
          testStartTime={testStartTime}
          testEndTime={testEndTime}
          showSummary={showSummary}
          setShowSummary={setShowSummary}
        />
      );
    } else {
      content = (
        <ResourceContainer
          key={`resource-container`}
          resourceMetaPath={report.resource_meta_path}
          resourceEntries={resourceEntries}
          timerEntries={timerEntries}
          testStartTime={testStartTime}
          testEndTime={testEndTime}
          showSummary={showSummary}
          setShowSummary={setShowSummary}
        />
      );
    }
  }

  return (
    <div
      style={{
        padding: "20px",
        flex: "1",
        overflowY: "auto",
        minWidth: "800px",
      }}
    >
      {content}
    </div>
  );
};

export default ResourcePanel;
