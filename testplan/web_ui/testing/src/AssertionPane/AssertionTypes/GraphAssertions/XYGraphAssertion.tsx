import { useRef } from "react";
import {
  Chart as ChartJS,
  LineController,
  BarController,
  ScatterController,
  LineElement,
  PointElement,
  BarElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import zoomPlugin from "chartjs-plugin-zoom";
import { Chart } from "react-chartjs-2";
import * as GraphUtil from "./graphUtils";

ChartJS.register(
  LineController,
  BarController,
  ScatterController,
  LineElement,
  PointElement,
  BarElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  zoomPlugin
);

const CHART_TYPES: Record<string, "line" | "scatter" | "bar"> = {
  Line: "line",
  Scatter: "scatter",
  Bar: "bar",
};

const ZOOM_OPTIONS: NonNullable<ChartOptions["plugins"]>["zoom"] = {
  zoom: {
    drag: { enabled: true },
    mode: "xy",
  },
};

interface XYPoint {
  x: string | number;
  y: number;
}

/**
 * Component that are used to render a Graph (Data visualisations that require
 * an XY axis).
 */
function XYGraphAssertion({
  assertion,
}: GraphUtil.GraphProps<XYPoint>) {
  const chartRef = useRef<ChartJS<"line" | "scatter" | "bar", XYPoint[]>>(null);

  const data = assertion.graph_data;
  const seriesColour = GraphUtil.returnColour(assertion.series_options, data);
  const graph_options = assertion.graph_options;
  const graph_type = assertion.graph_type;
  const chartType = CHART_TYPES[graph_type];

  if (!chartType) {
    return (
      <div>
        Graph type "{graph_type}" is removed and is no longer rendered
        in the web report.
      </div>
    );
  }

  const datasets = Object.entries(data).map(([series, values]) => ({
    label: series,
    data: values,
    borderColor: seriesColour[series],
    backgroundColor: seriesColour[series],
    tension: 0,
  }));

  const xAxisTitle = GraphUtil.returnXAxisTitle(graph_options);
  const yAxisTitle = GraphUtil.returnYAxisTitle(graph_options);

  return (
    <div
      style={{ width: 750, height: 500 }}
      onDoubleClick={() => chartRef.current?.resetZoom?.()}
    >
      <Chart
        type={chartType}
        ref={chartRef}
        data={{ datasets }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              type: graph_type === "Bar" ? "category" : "linear",
              title: {
                display: Boolean(xAxisTitle),
                text: xAxisTitle,
              },
            },
            y: {
              title: {
                display: Boolean(yAxisTitle),
                text: yAxisTitle,
              },
            },
          },
          plugins: {
            legend: {
              display: Boolean(graph_options?.legend),
            },
            zoom: ZOOM_OPTIONS,
          },
        }}
      />
    </div>
  );
}

export default XYGraphAssertion;
