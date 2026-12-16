import { Create } from "../elements/create.element";
import { QueueElement } from "../elements/queue.element";
import { Process } from "../elements/process.element";
import { Dispose } from "../elements/dispose.element";
import { Model } from "../model/model";
import { VisualRouteBlockingConfig } from "../../cad-canvas/visual-elements/visual-edge";

export interface AnalyticalReference {
    elementName: string;
    expectedMeanQueue: number;
    expectedUtilization: number;
}

export const LECTURE_5_ANALYTICAL_RESULTS: Record<string, AnalyticalReference> = {
    "SMO 1": {
        elementName: "SMO 1",
        expectedMeanQueue: 1.786,
        expectedUtilization: 0.714,
    },
    "SMO 2": {
        elementName: "SMO 2",
        expectedMeanQueue: 0.003,
        expectedUtilization: 0.054,
    },
    "SMO 3": {
        elementName: "SMO 3",
        expectedMeanQueue: 0.004,
        expectedUtilization: 0.062,
    },
    "SMO 4": {
        elementName: "SMO 4",
        expectedMeanQueue: 0.0013,
        expectedUtilization: 0.036,
    },
};

export interface BenchmarkTopologyData {
    model: Model;
    visualNodes: {
        id: string;
        modelId: number;
        type: "Create" | "Queue" | "Process" | "Dispose";
        name: string;
        x: number;
        y: number;
        params: Record<string, unknown>;
    }[];
    visualEdges: {
        id: string;
        sourceNodeId: string;
        targetNodeId: string;
        sourcePortId: string;
        targetPortId: string;
        probability?: number;
        priority?: number;
        inputEntitiesCount?: number;
        outputEntitiesCount?: number;
        mutateTypeId?: number;
        blocking?: VisualRouteBlockingConfig;
    }[];
}

export function createLecture5Benchmark(): BenchmarkTopologyData {
    const arrivalGenerator: Create = new Create("Генератор", 2.0);
    arrivalGenerator.distribution = "exp";

    const firstQueue: QueueElement = new QueueElement("Queue 1", Infinity);
    const firstProcessor: Process = new Process("SMO 1", 0.6, 1);
    firstProcessor.distribution = "exp";
    firstProcessor.routingStrategy = "PROBABILISTIC";

    const secondQueue: QueueElement = new QueueElement("Queue 2", Infinity);
    const secondProcessor: Process = new Process("SMO 2", 0.3, 1);
    secondProcessor.distribution = "exp";

    const thirdQueue: QueueElement = new QueueElement("Queue 3", Infinity);
    const thirdProcessor: Process = new Process("SMO 3", 0.4, 1);
    thirdProcessor.distribution = "exp";

    const fourthQueue: QueueElement = new QueueElement("Queue 4", Infinity);
    const fourthProcessor: Process = new Process("SMO 4", 0.1, 1);
    fourthProcessor.distribution = "exp";

    const systemExit: Dispose = new Dispose("Вихід із системи");

    arrivalGenerator.connectTo(firstQueue, 1.0, 1, 1, "out-0", "in-0");
    firstQueue.connectTo(firstProcessor, 1.0, 1, 1, "out-0", "in-0");

    firstProcessor.connectTo(secondQueue, 0.15, 1, 1, "out-0", "in-0");
    firstProcessor.connectTo(thirdQueue, 0.13, 1, 1, "out-0", "in-0");
    firstProcessor.connectTo(fourthQueue, 0.3, 1, 1, "out-0", "in-0");
    firstProcessor.connectTo(systemExit, 0.42, 1, 1, "out-0", "in-0");

    secondQueue.connectTo(secondProcessor, 1.0, 1, 1, "out-0", "in-0");
    thirdQueue.connectTo(thirdProcessor, 1.0, 1, 1, "out-0", "in-0");
    fourthQueue.connectTo(fourthProcessor, 1.0, 1, 1, "out-0", "in-0");

    secondProcessor.connectTo(firstQueue, 1.0, 1, 1, "out-0", "in-0");
    thirdProcessor.connectTo(firstQueue, 1.0, 1, 1, "out-0", "in-0");
    fourthProcessor.connectTo(firstQueue, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        arrivalGenerator,
        firstQueue,
        firstProcessor,
        secondQueue,
        secondProcessor,
        thirdQueue,
        thirdProcessor,
        fourthQueue,
        fourthProcessor,
        systemExit,
    ]);

    const visualNodes: BenchmarkTopologyData["visualNodes"] = [
        {
            id: "node-gen",
            modelId: arrivalGenerator.id,
            type: "Create",
            name: "Генератор",
            x: 40,
            y: 228,
            params: { delayMean: 2.0, delayDev: 0, distribution: "exp" },
        },
        {
            id: "node-q1",
            modelId: firstQueue.id,
            type: "Queue",
            name: "Queue 1",
            x: 300,
            y: 222,
            params: { maxqueue: Infinity, queueDiscipline: "FIFO" },
        },
        {
            id: "node-p1",
            modelId: firstProcessor.id,
            type: "Process",
            name: "SMO 1",
            x: 520,
            y: 221,
            params: {
                delayMean: 0.6,
                delayDev: 0,
                distribution: "exp",
                channelsCount: 1,
                routingStrategy: "PROBABILISTIC",
            },
        },
        {
            id: "node-q2",
            modelId: secondQueue.id,
            type: "Queue",
            name: "Queue 2",
            x: 780,
            y: 52,
            params: { maxqueue: Infinity, queueDiscipline: "FIFO" },
        },
        {
            id: "node-p2",
            modelId: secondProcessor.id,
            type: "Process",
            name: "SMO 2",
            x: 1000,
            y: 51,
            params: { delayMean: 0.3, delayDev: 0, distribution: "exp", channelsCount: 1 },
        },
        {
            id: "node-q3",
            modelId: thirdQueue.id,
            type: "Queue",
            name: "Queue 3",
            x: 780,
            y: 392,
            params: { maxqueue: Infinity, queueDiscipline: "FIFO" },
        },
        {
            id: "node-p3",
            modelId: thirdProcessor.id,
            type: "Process",
            name: "SMO 3",
            x: 1000,
            y: 391,
            params: { delayMean: 0.4, delayDev: 0, distribution: "exp", channelsCount: 1 },
        },
        {
            id: "node-q4",
            modelId: fourthQueue.id,
            type: "Queue",
            name: "Queue 4",
            x: 780,
            y: 552,
            params: { maxqueue: Infinity, queueDiscipline: "FIFO" },
        },
        {
            id: "node-p4",
            modelId: fourthProcessor.id,
            type: "Process",
            name: "SMO 4",
            x: 1000,
            y: 551,
            params: { delayMean: 0.1, delayDev: 0, distribution: "exp", channelsCount: 1 },
        },
        {
            id: "node-dispose",
            modelId: systemExit.id,
            type: "Dispose",
            name: "Вихід із системи",
            x: 1280,
            y: 226,
            params: {},
        },
    ];

    const visualEdges: BenchmarkTopologyData["visualEdges"] = [
        {
            id: "edge-gen-q1",
            sourceNodeId: "node-gen",
            targetNodeId: "node-q1",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
        {
            id: "edge-q1-p1",
            sourceNodeId: "node-q1",
            targetNodeId: "node-p1",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
        {
            id: "edge-p1-q2",
            sourceNodeId: "node-p1",
            targetNodeId: "node-q2",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 0.15,
        },
        {
            id: "edge-q2-p2",
            sourceNodeId: "node-q2",
            targetNodeId: "node-p2",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
        {
            id: "edge-p1-q3",
            sourceNodeId: "node-p1",
            targetNodeId: "node-q3",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 0.13,
        },
        {
            id: "edge-q3-p3",
            sourceNodeId: "node-q3",
            targetNodeId: "node-p3",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
        {
            id: "edge-p1-q4",
            sourceNodeId: "node-p1",
            targetNodeId: "node-q4",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 0.3,
        },
        {
            id: "edge-q4-p4",
            sourceNodeId: "node-q4",
            targetNodeId: "node-p4",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
        {
            id: "edge-p1-dispose",
            sourceNodeId: "node-p1",
            targetNodeId: "node-dispose",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 0.42,
        },
        {
            id: "edge-p2-q1",
            sourceNodeId: "node-p2",
            targetNodeId: "node-q1",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
        {
            id: "edge-p3-q1",
            sourceNodeId: "node-p3",
            targetNodeId: "node-q1",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
        {
            id: "edge-p4-q1",
            sourceNodeId: "node-p4",
            targetNodeId: "node-q1",
            sourcePortId: "out-0",
            targetPortId: "in-0",
            probability: 1.0,
        },
    ];

    return {
        model: simulationModel,
        visualNodes,
        visualEdges,
    };
}
