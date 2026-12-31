import _ from "lodash";
import React, { useEffect } from "react";
import Dagre from "@dagrejs/dagre";
import ReactFlow, {
    useNodesState,
    useEdgesState,
    getBezierPath,
    EdgeLabelRenderer,
    BaseEdge,
    MarkerType,
    Position,
    type Edge,
    type EdgeProps,
    type Node
} from "reactflow";
import "reactflow/dist/style.css";
import { truncateString } from "../../Common/utils";
import type { AssertionProps } from "../types";

interface EdgeLabels {
  startLabel?: string;
  label?: string;
  endLabel?: string;
}

// Helper component to render edge label
function EdgeLabel({ transform, label }: { transform: string; label: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        background: 'transparent',
        padding: 10,
        color: '#000000',
        fontSize: 12,
        fontWeight: 700,
        transform,
      }}
      className="nodrag nopan"
    >
        {label}
    </div>
  );
};

const customEdge = ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    data,
    selected,
    markerEnd
}: EdgeProps<EdgeLabels>) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge id={id} markerEnd={markerEnd} path={edgePath}/>
      <EdgeLabelRenderer>
        {selected && data?.startLabel && (
            <EdgeLabel
              transform={`translate(-50%, -40%) translate(${sourceX}px,${sourceY}px)`}
              label={data.startLabel}
            />
        )}
        {data?.label && (
            <EdgeLabel
              transform={`translate(-50%, -50%) translate(${labelX}px,${labelY}px)`}
              label={selected ? data.label : truncateString(data.label)}
            />
        )}
        {selected && data?.endLabel && (
            <EdgeLabel
              transform={`translate(-50%, -60%) translate(${targetX}px,${targetY}px)`}
              label={data.endLabel}
            />
        )}
      </EdgeLabelRenderer>
    </>
  );
};

const edgeTypes = {
    custom: customEdge,
};

const dagreGraph = new Dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
dagreGraph.setGraph({});

const getLayoutedElements = (nodes: Node[], edges: Edge[]) => {
  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, {width: 150, height: 40});
  });
  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  Dagre.layout(dagreGraph);

  nodes.forEach((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    node.targetPosition = Position.Top;
    node.sourcePosition = Position.Bottom;

    node.position = {
        x: nodeWithPosition.x - 150 / 2,
        y: nodeWithPosition.y - 40 / 2,
    };
  });
  return { nodes, edges };
};

export default function FlowChartAssertion(
  props: AssertionProps<{ nodes: Node[]; edges: (Edge & EdgeLabels)[] }>
) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const assertion_nodes = props.assertion.nodes;
  const assertion_edges = props.assertion.edges;
  useEffect(() => {
    const initialNodes = assertion_nodes;
    const initialEdges = assertion_edges.map((edge) => ({
      type: "custom",
      data: {
        startLabel: edge.startLabel,
        label: edge.label,
        endLabel: edge.endLabel
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        height: 20,
        width: 20,
      },
      ...edge
    }));
    const [orphanNodes, nodes] = _.partition(initialNodes, (node) => {
      for (const edge of initialEdges) {
        if (node.id === edge.source || node.id === edge.target) {
          return false;
        }
      }
      return true;
    });
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      nodes,
      initialEdges
    );
    // find the leftmost node and start layouting the orphan nodes there
    let positionX = 0;
    if (layoutedNodes.length) {
      let leftmostNode = layoutedNodes.reduce(
        (prev, curr) => 
          prev.position.x < curr.position.x
        ? prev
        : curr
      );
      positionX = leftmostNode.position.x;
    }
    for (let node of orphanNodes) {
      node.position = {
        x: positionX,
        y: -80
      };
      node.width = 150;
      node.height = 40;
      positionX += 175;
    }
    layoutedNodes.push(...orphanNodes);

    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
  },
  // eslint-disable-next-line
  []);

  return (
    <div style={{ width: '100%', height: 800 }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        edgeTypes={edgeTypes}
        fitView
      />
    </div>
  );
}
