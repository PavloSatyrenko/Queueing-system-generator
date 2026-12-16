import { describe, it, expect } from "vitest";
import { TopologySerializer, TopologyData } from "./topology-serializer";
import { VisualNode } from "./visual-elements/visual-node";
import { VisualEdge } from "./visual-elements/visual-edge";
import { Model } from "../core/model/model";
import { Element } from "../core/elements/element.base";
import { SimulationReport } from "../core/model/simulation-stats";

describe("TopologySerializer", (): void => {
    it("should round-trip visual nodes and edges via JSON while normalizing Infinity capacity", (): void => {
        const createNode: VisualNode = new VisualNode("node-c", 1, "Create", "Generator", 10, 20, {
            distribution: "const",
            delayMean: 2,
            delayDev: 0,
        });
        const queueNode: VisualNode = new VisualNode("node-q", 2, "Queue", "InfiniteQueue", 210, 20, {
            maxqueue: Infinity,
            queueDiscipline: "FIFO",
        });
        const processNode: VisualNode = new VisualNode("node-p", 3, "Process", "Worker", 410, 20, {
            distribution: "const",
            delayMean: 1,
            channelsCount: 1,
        });
        const disposeNode: VisualNode = new VisualNode("node-d", 4, "Dispose", "Sink", 610, 20);

        const firstEdge: VisualEdge = new VisualEdge("edge-1", "node-c", "node-q", "out-0", "in-0", 1, 1, 2);
        const secondEdge: VisualEdge = new VisualEdge("edge-2", "node-q", "node-p");
        const thirdEdge: VisualEdge = new VisualEdge(
            "edge-3",
            "node-p",
            "node-d",
            "out-0",
            "in-0",
            1,
            1,
            1,
            undefined,
            5,
        );
        thirdEdge.mutateTypeId = 5;

        const exportedJson: string = TopologySerializer.exportToJson(
            [createNode, queueNode, processNode, disposeNode],
            [firstEdge, secondEdge, thirdEdge],
        );

        // eslint-disable-next-line quotes
        expect(exportedJson).toContain('"Infinity"');

        const importedTopology: TopologyData = TopologySerializer.importFromJson(exportedJson);

        expect(importedTopology.nodes.length).toBe(4);
        expect(importedTopology.edges.length).toBe(3);
        expect(importedTopology.nodes[1].params["maxqueue"]).toBe(Infinity);
        expect(importedTopology.edges[0].outputEntitiesCount).toBe(2);
        expect(importedTopology.edges[2].inputEntitiesCount).toBe(5);
        expect(importedTopology.edges[2].mutateTypeId).toBe(5);
    });

    it("should throw on invalid JSON structure and compile valid visual topology to runnable Model", (): void => {
        expect((): void => {
            // eslint-disable-next-line quotes
            TopologySerializer.importFromJson('{"invalid": true}');
        }).toThrow();

        const createNode: VisualNode = new VisualNode("node-c", 1, "Create", "Arrivals", 0, 0, {
            distribution: "const",
            delayMean: 2,
        });
        const queueNode: VisualNode = new VisualNode("node-q", 2, "Queue", "Buffer", 200, 0, {
            maxqueue: 10,
            queueDiscipline: "FIFO",
        });
        const processNode: VisualNode = new VisualNode("node-p", 3, "Process", "Server", 400, 0, {
            distribution: "const",
            delayMean: 1,
            channelsCount: 1,
        });
        const disposeNode: VisualNode = new VisualNode("node-d", 4, "Dispose", "Exit", 600, 0);

        const edgesList: VisualEdge[] = [
            new VisualEdge("e1", "node-c", "node-q"),
            new VisualEdge("e2", "node-q", "node-p"),
            new VisualEdge("e3", "node-p", "node-d"),
        ];

        const compiledResult: { model: Model; elementMap: Map<string, Element> } =
            TopologySerializer.compileToDomainModel([createNode, queueNode, processNode, disposeNode], edgesList);

        expect(compiledResult.elementMap.size).toBe(4);

        const simulationReport: SimulationReport = compiledResult.model.simulate(20, 5);

        expect(simulationReport.totalEventsProcessed).toBeGreaterThan(5);
        expect(simulationReport.overallThroughput).toBeGreaterThan(0);
    });

    it("should compile and simulate grouping (k) and ungrouping (1/k) arcs accurately", (): void => {
        const createNode: VisualNode = new VisualNode("node-c", 1, "Create", "Source", 0, 0, {
            distribution: "const",
            delayMean: 10,
            initialDelay: 0,
        });
        const firstQueueNode: VisualNode = new VisualNode("node-q1", 2, "Queue", "Q1", 150, 0, {
            maxqueue: 50,
            queueDiscipline: "FIFO",
        });
        const firstProcessNode: VisualNode = new VisualNode("node-p1", 3, "Process", "P1", 300, 0, {
            distribution: "const",
            delayMean: 1,
            channelsCount: 3,
        });
        const secondQueueNode: VisualNode = new VisualNode("node-q2", 4, "Queue", "Q2", 450, 0, {
            maxqueue: 50,
            queueDiscipline: "FIFO",
        });
        const secondProcessNode: VisualNode = new VisualNode("node-p2", 5, "Process", "P2", 600, 0, {
            distribution: "const",
            delayMean: 1,
            channelsCount: 1,
        });
        const disposeNode: VisualNode = new VisualNode("node-d", 6, "Dispose", "Exit", 750, 0);

        const ungroupEdge: VisualEdge = new VisualEdge("e-ungroup", "node-c", "node-q1", "out-0", "in-0", 1, 1, 3);
        const q1p1Edge: VisualEdge = new VisualEdge("e-q1p1", "node-q1", "node-p1");
        const groupEdge: VisualEdge = new VisualEdge(
            "e-group",
            "node-p1",
            "node-q2",
            "out-0",
            "in-0",
            1,
            1,
            1,
            undefined,
            3,
        );
        const q2p2Edge: VisualEdge = new VisualEdge("e-q2p2", "node-q2", "node-p2");
        const exitEdge: VisualEdge = new VisualEdge("e-exit", "node-p2", "node-d");

        const compiledResult: { model: Model; elementMap: Map<string, Element> } =
            TopologySerializer.compileToDomainModel(
                [createNode, firstQueueNode, firstProcessNode, secondQueueNode, secondProcessNode, disposeNode],
                [ungroupEdge, q1p1Edge, groupEdge, q2p2Edge, exitEdge],
            );

        const report: SimulationReport = compiledResult.model.simulate(25, 5);
        const sourceStats = report.elements.find((item) => item.name === "Source");
        const firstProcessStats = report.elements.find((item) => item.name === "P1");
        const secondProcessStats = report.elements.find((item) => item.name === "P2");
        const exitStats = report.elements.find((item) => item.name === "Exit");

        expect(sourceStats?.quantity).toBe(3);
        expect(firstProcessStats?.quantity).toBe(9);
        expect(secondProcessStats?.quantity).toBe(3);
        expect(exitStats?.quantity).toBe(3);
    });

    it("should reject unsupported node types and sanitize invalid edges during JSON import", (): void => {
        expect((): void => {
            TopologySerializer.importFromJson(
                JSON.stringify({
                    version: "1.0.0",
                    timestamp: "",
                    nodes: [{ id: "n1", type: "UnknownType", name: "Bad", x: 0, y: 0, params: {} }],
                    edges: [],
                }),
            );
        }).toThrow();

        const importedData: TopologyData = TopologySerializer.importFromJson(
            JSON.stringify({
                version: "1.0.0",
                timestamp: "",
                nodes: [
                    { id: "c1", type: "Create", name: "Src", x: 0, y: 0, params: {} },
                    { id: "d1", type: "Dispose", name: "Sink", x: 200, y: 0, params: {} },
                ],
                edges: [
                    {
                        id: "e-valid",
                        sourceNodeId: "c1",
                        targetNodeId: "d1",
                        sourcePortId: "out-0",
                        targetPortId: "in-0",
                        probability: 1,
                        priority: 1,
                    },
                    {
                        id: "e-dup",
                        sourceNodeId: "c1",
                        targetNodeId: "d1",
                        sourcePortId: "out-0",
                        targetPortId: "in-0",
                        probability: 1,
                        priority: 1,
                    },
                    {
                        id: "e-rev",
                        sourceNodeId: "d1",
                        targetNodeId: "c1",
                        sourcePortId: "out-0",
                        targetPortId: "in-0",
                        probability: 1,
                        priority: 1,
                    },
                    {
                        id: "e-ghost",
                        sourceNodeId: "c1",
                        targetNodeId: "missing",
                        sourcePortId: "out-0",
                        targetPortId: "in-0",
                        probability: 1,
                        priority: 1,
                    },
                ],
            }),
        );

        expect(importedData.edges.length).toBe(1);
        expect(importedData.edges[0].id).toBe("e-valid");
    });
});
