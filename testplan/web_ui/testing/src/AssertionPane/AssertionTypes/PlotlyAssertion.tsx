import React, { useState, useEffect } from "react";
import axios from "axios";
import Plot, { type PlotParams } from "react-plotly.js";
import CircularProgress from "@material-ui/core/CircularProgress";
import { makeStyles } from "@material-ui/core/styles";
import { getAttachmentUrl } from "../../Common/utils";
import { GREEN, RED } from "../../Common/defaults";
import type { AssertionProps } from "../types";

type PlotlyFigure = Pick<PlotParams, "data" | "layout">;

const useStyle = makeStyles({
  circular: {
    color: GREEN,
  },
});

export default function PlotlyAssertion(
  props: AssertionProps<{
    dst_path: string;
    style?: React.CSSProperties | null;
  }>
) {
  const [plotlyData, setPlotlyData] = useState<PlotlyFigure | null>(null);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);
  const styles = useStyle();
  const dataUrl = getAttachmentUrl(props.assertion.dst_path, props.reportUid);

  useEffect(() => {
    axios
      .get<PlotlyFigure>(dataUrl)
      .then((response) => {
        setPlotlyData(response.data);
      })
      .catch((error) => {
        setErrorInfo(error.message);
      });
  }, [dataUrl]);

  if (plotlyData) {
    return (
      <Plot
        data={plotlyData.data}
        layout={plotlyData.layout}
        useResizeHandler={true}
        style={props.assertion.style || { width: "100%" }}
      />
    );
  } else if (errorInfo) {
    return <span style={{ color: RED }}>{errorInfo}</span>;
  } else {
    return (
      <div>
        <CircularProgress className={styles.circular} />
      </div>
    );
  }
}
