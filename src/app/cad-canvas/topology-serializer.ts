import { VisualNode } from "./visual-elements/visual-node";
import { VisualEdge, VisualRouteBlockingConfig } from "./visual-elements/visual-edge";
import { Model } from "../core/model/model";
import { Element, RoutingStrategy } from "../core/elements/element.base";
import { Create, EntityTypeConfig } from "../core/elements/create.element";
import { QueueElement } from "../core/elements/queue.element";
import { Process } from "../core/elements/process.element";
import { Dispose } from "../core/elements/dispose.element";
import { DistributionType } from "../core/sim-math/fun-rand";
import { QueueDiscipline } from "../core/entities/transaction";
import { AllRoutesBlockedPolicy, RouteBlockingConfig } from "../core/elements/route-blocking";

export interface TopologyData {
    version: string;
    timestamp: string;
    nodes: {
        id: string;
        type: "Create" | "Queue" | "Process" | "Dispose";
        name: string;
        x: number;
        y: number;
        params: Record<string, unknown>;
    }[];
    edges: {
        id: string;
        sourceNodeId: string;
        targetNodeId: string;
        sourcePortId: string;
        targetPortId: string;
        probability: number;
        priority: number;
        inputEntitiesCount?: number;
        outputEntitiesCount?: number;
        batchFactor?: number;
        mutateTypeId?: number;
        blocking?: VisualRouteBlockingConfig;
    }[];
}

export class TopologySerializer {
    public static readonly VERSION: string = "1.0.0";

    private static parseFiniteNumber(rawValue: unknown, fallbackValue: number): number {
        if (rawValue === undefined || rawValue === null || rawValue === "") {
            return fallbackValue;
        }

        const numericValue: number = Number(rawValue);

        if (!Number.isFinite(numericValue)) {
            return fallbackValue;
        }

        return numericValue;
    }

    private static parseInputEntitiesCount(rawInputCount: unknown, legacyBatchFactor?: unknown): number {
        if (rawInputCount !== undefined && rawInputCount !== null && rawInputCount !== "") {
            const parsedCount: number = TopologySerializer.parseFiniteNumber(rawInputCount, 1);

            return Math.max(1, Math.floor(parsedCount));
        }

        if (legacyBatchFactor !== undefined && legacyBatchFactor !== null && legacyBatchFactor !== "") {
            const parsedLegacyFactor: number = TopologySerializer.parseFiniteNumber(legacyBatchFactor, 1.0);

            if (parsedLegacyFactor > 1.0) {
                return Math.max(1, Math.round(parsedLegacyFactor));
            }
        }

        return 1;
    }

    private static parseOutputEntitiesCount(rawOutputCount: unknown, legacyBatchFactor?: unknown): number {
        if (rawOutputCount !== undefined && rawOutputCount !== null && rawOutputCount !== "") {
            const parsedCount: number = TopologySerializer.parseFiniteNumber(rawOutputCount, 1);

            return Math.max(1, Math.floor(parsedCount));
        }

        if (legacyBatchFactor !== undefined && legacyBatchFactor !== null && legacyBatchFactor !== "") {
            const parsedLegacyFactor: number = TopologySerializer.parseFiniteNumber(legacyBatchFactor, 1.0);

            if (parsedLegacyFactor > 0 && parsedLegacyFactor < 1.0) {
                return Math.max(1, Math.round(1.0 / parsedLegacyFactor));
            }
        }

        return 1;
    }

    private static parseMaxQueueCapacity(rawMaxQueue: unknown): number {
        if (
            rawMaxQueue === "Infinity" ||
            rawMaxQueue === Infinity ||
            rawMaxQueue === null ||
            rawMaxQueue === undefined
        ) {
            return Infinity;
        }

        const numericCapacity: number = TopologySerializer.parseFiniteNumber(rawMaxQueue, 0);

        return Math.max(0, numericCapacity);
    }

    private static extractPortOrderIndex(portId: string): number {
        const matchedDigits: RegExpMatchArray | null = portId.match(/(\d+)$/);

        if (matchedDigits && matchedDigits[1]) {
            return Number(matchedDigits[1]);
        }

        return 0;
    }

    public static exportToJson(nodes: VisualNode[], edges: VisualEdge[]): string {
        const nodeTypeById: Map<string, VisualNode["type"]> = new Map<string, VisualNode["type"]>();

        for (const visualNode of nodes) {
            nodeTypeById.set(visualNode.id, visualNode.type);
        }

        const serializedData: TopologyData = {
            version: this.VERSION,
            timestamp: new Date().toISOString(),
            nodes: nodes.map((visualNode: VisualNode) => {
                const clonedParams: Record<string, unknown> = { ...visualNode.params };

                if (clonedParams["maxqueue"] === Infinity) {
                    clonedParams["maxqueue"] = "Infinity";
                }

                return {
                    id: visualNode.id,
                    type: visualNode.type,
                    name: visualNode.name,
                    x: Math.round(visualNode.x),
                    y: Math.round(visualNode.y),
                    params: clonedParams,
                };
            }),
            edges: edges.map((visualEdge: VisualEdge) => {
                const hasValidMutateType: boolean =
                    visualEdge.mutateTypeId !== undefined &&
                    visualEdge.mutateTypeId !== null &&
                    Number.isFinite(Number(visualEdge.mutateTypeId));
                const isQueueSource: boolean = nodeTypeById.get(visualEdge.sourceNodeId) === "Queue";
                const hasBlocking: boolean =
                    !isQueueSource && Boolean(visualEdge.blocking) && visualEdge.blocking.mode !== "NONE";

                return {
                    id: visualEdge.id,
                    sourceNodeId: visualEdge.sourceNodeId,
                    targetNodeId: visualEdge.targetNodeId,
                    sourcePortId: visualEdge.sourcePortId,
                    targetPortId: visualEdge.targetPortId,
                    probability: TopologySerializer.parseFiniteNumber(visualEdge.probability, 1.0),
                    priority: TopologySerializer.parseFiniteNumber(visualEdge.priority, 1),
                    inputEntitiesCount: isQueueSource
                        ? 1
                        : TopologySerializer.parseInputEntitiesCount(visualEdge.inputEntitiesCount),
                    outputEntitiesCount: isQueueSource
                        ? 1
                        : TopologySerializer.parseOutputEntitiesCount(visualEdge.outputEntitiesCount),
                    mutateTypeId: hasValidMutateType ? Number(visualEdge.mutateTypeId) : undefined,
                    blocking: hasBlocking ? { ...visualEdge.blocking } : undefined,
                };
            }),
        };

        return JSON.stringify(serializedData, null, 2);
    }

    private static isValidNodeType(rawType: unknown): rawType is TopologyData["nodes"][number]["type"] {
        return rawType === "Create" || rawType === "Queue" || rawType === "Process" || rawType === "Dispose";
    }

    public static importFromJson(jsonString: string): TopologyData {
        const parsedData: TopologyData = JSON.parse(jsonString) as TopologyData;

        if (!parsedData || !Array.isArray(parsedData.nodes) || !Array.isArray(parsedData.edges)) {
            throw new Error("Invalid topology JSON: missing nodes or edges array");
        }

        const nodeTypeById: Map<string, TopologyData["nodes"][number]["type"]> = new Map<
            string,
            TopologyData["nodes"][number]["type"]
        >();

        for (const nodeEntry of parsedData.nodes) {
            if (!nodeEntry || typeof nodeEntry !== "object") {
                throw new Error("Invalid topology JSON: malformed node entry");
            }

            if (typeof nodeEntry.id !== "string" || nodeEntry.id.trim().length === 0) {
                throw new Error("Invalid topology JSON: node id must be a non-empty string");
            }

            if (nodeTypeById.has(nodeEntry.id)) {
                throw new Error(`Invalid topology JSON: duplicate node id "${nodeEntry.id}"`);
            }

            if (!TopologySerializer.isValidNodeType(nodeEntry.type)) {
                throw new Error(`Invalid topology JSON: unsupported node type "${String(nodeEntry.type)}"`);
            }

            nodeTypeById.set(nodeEntry.id, nodeEntry.type);

            nodeEntry.name =
                typeof nodeEntry.name === "string" && nodeEntry.name.trim().length > 0
                    ? nodeEntry.name
                    : nodeEntry.type;
            nodeEntry.x = TopologySerializer.parseFiniteNumber(nodeEntry.x, 0);
            nodeEntry.y = TopologySerializer.parseFiniteNumber(nodeEntry.y, 0);

            if (!nodeEntry.params || typeof nodeEntry.params !== "object") {
                nodeEntry.params = {};
            }

            if (nodeEntry.params["maxqueue"] === "Infinity" || nodeEntry.params["maxqueue"] === null) {
                nodeEntry.params["maxqueue"] = Infinity;
            } else if (
                nodeEntry.type === "Queue" &&
                typeof nodeEntry.params["maxqueue"] === "number" &&
                Number.isFinite(nodeEntry.params["maxqueue"])
            ) {
                nodeEntry.params["maxqueue"] = Math.max(1, Math.floor(nodeEntry.params["maxqueue"]));
            }
        }

        const sanitizedEdges: TopologyData["edges"] = [];
        const seenDirectedPairs: Set<string> = new Set<string>();
        const connectedQueueIds: Set<string> = new Set<string>();

        for (let edgeIndex: number = 0; edgeIndex < parsedData.edges.length; edgeIndex++) {
            const edgeEntry: TopologyData["edges"][number] = parsedData.edges[edgeIndex];

            if (!edgeEntry || typeof edgeEntry !== "object") {
                continue;
            }

            const sourceType: TopologyData["nodes"][number]["type"] | undefined = nodeTypeById.get(
                edgeEntry.sourceNodeId,
            );
            const targetType: TopologyData["nodes"][number]["type"] | undefined = nodeTypeById.get(
                edgeEntry.targetNodeId,
            );

            if (!sourceType || !targetType || edgeEntry.sourceNodeId === edgeEntry.targetNodeId) {
                continue;
            }

            if (sourceType === "Dispose" || targetType === "Create") {
                continue;
            }

            const directedPairKey: string = `${edgeEntry.sourceNodeId}->${edgeEntry.targetNodeId}`;

            if (seenDirectedPairs.has(directedPairKey)) {
                continue;
            }

            const isQueueSource: boolean = sourceType === "Queue";

            if (isQueueSource) {
                if (targetType !== "Process" || connectedQueueIds.has(edgeEntry.sourceNodeId)) {
                    continue;
                }

                connectedQueueIds.add(edgeEntry.sourceNodeId);
            }

            seenDirectedPairs.add(directedPairKey);

            edgeEntry.id =
                typeof edgeEntry.id === "string" && edgeEntry.id.trim().length > 0
                    ? edgeEntry.id
                    : `edge-imported-${edgeIndex + 1}`;
            edgeEntry.sourcePortId =
                typeof edgeEntry.sourcePortId === "string" && edgeEntry.sourcePortId.trim().length > 0
                    ? edgeEntry.sourcePortId
                    : "out-0";
            edgeEntry.targetPortId =
                typeof edgeEntry.targetPortId === "string" && edgeEntry.targetPortId.trim().length > 0
                    ? edgeEntry.targetPortId
                    : "in-0";
            edgeEntry.probability = Math.max(0, TopologySerializer.parseFiniteNumber(edgeEntry.probability, 1.0));
            edgeEntry.priority = TopologySerializer.parseFiniteNumber(edgeEntry.priority, 1);
            edgeEntry.inputEntitiesCount = isQueueSource
                ? 1
                : TopologySerializer.parseInputEntitiesCount(edgeEntry.inputEntitiesCount, edgeEntry.batchFactor);
            edgeEntry.outputEntitiesCount = isQueueSource
                ? 1
                : TopologySerializer.parseOutputEntitiesCount(edgeEntry.outputEntitiesCount, edgeEntry.batchFactor);

            if (isQueueSource) {
                edgeEntry.blocking = { mode: "NONE" };
            }

            sanitizedEdges.push(edgeEntry);
        }

        parsedData.edges = sanitizedEdges;

        return parsedData;
    }

    public static compileToDomainModel(
        nodes: VisualNode[],
        edges: VisualEdge[],
    ): { model: Model; elementMap: Map<string, Element> } {
        Element.resetIdSequence();

        const elementMap: Map<string, Element> = new Map<string, Element>();
        const domainElements: Element[] = [];

        for (const visualNode of nodes) {
            let domainElement: Element;
            const nodeParams: Record<string, unknown> = visualNode.params;

            switch (visualNode.type) {
                case "Create": {
                    const meanDelay: number = Math.max(
                        0,
                        TopologySerializer.parseFiniteNumber(nodeParams["delayMean"], 2.0),
                    );
                    const createElement: Create = new Create(visualNode.name, meanDelay);
                    createElement.delayDev = Math.max(
                        0,
                        TopologySerializer.parseFiniteNumber(nodeParams["delayDev"], 0.0),
                    );
                    createElement.distribution = (nodeParams["distribution"] as DistributionType) ?? "exp";

                    if (nodeParams["erlangK"] !== undefined && nodeParams["erlangK"] !== null) {
                        createElement.erlangK = Math.max(
                            1,
                            Math.floor(TopologySerializer.parseFiniteNumber(nodeParams["erlangK"], 1)),
                        );
                    }

                    createElement.maxQuantity = Math.max(
                        0,
                        Math.floor(TopologySerializer.parseFiniteNumber(nodeParams["maxQuantity"], 0)),
                    );
                    createElement.entityTypeLabel = (nodeParams["entityTypeLabel"] as string) ?? "Job";

                    if (
                        nodeParams["initialDelay"] !== undefined &&
                        nodeParams["initialDelay"] !== null &&
                        nodeParams["initialDelay"] !== ""
                    ) {
                        const parsedInitialDelay: number = Number(nodeParams["initialDelay"]);

                        if (Number.isFinite(parsedInitialDelay)) {
                            createElement.initialDelay = Math.max(0, parsedInitialDelay);
                        }
                    }

                    if (Array.isArray(nodeParams["typeDistribution"])) {
                        createElement.typeDistribution = (nodeParams["typeDistribution"] as EntityTypeConfig[]).map(
                            (entry: EntityTypeConfig) => ({ ...entry }),
                        );
                    }

                    if (
                        nodeParams["allRoutesBlockedPolicy"] === "BLOCK" ||
                        nodeParams["allRoutesBlockedPolicy"] === "DROP"
                    ) {
                        createElement.allRoutesBlockedPolicy = nodeParams[
                            "allRoutesBlockedPolicy"
                        ] as AllRoutesBlockedPolicy;
                    }

                    domainElement = createElement;
                    break;
                }

                case "Queue": {
                    const parsedCapacity: number = TopologySerializer.parseMaxQueueCapacity(nodeParams["maxqueue"]);
                    const maxCapacity: number = Number.isFinite(parsedCapacity)
                        ? Math.max(1, Math.floor(parsedCapacity))
                        : Infinity;
                    const queueElement: QueueElement = new QueueElement(visualNode.name, maxCapacity);
                    queueElement.queueDiscipline = (nodeParams["queueDiscipline"] as QueueDiscipline) ?? "FIFO";

                    if (nodeParams["initialQueueCount"] !== undefined && nodeParams["initialQueueCount"] !== null) {
                        queueElement.initialQueueCount = Math.max(
                            0,
                            Math.floor(TopologySerializer.parseFiniteNumber(nodeParams["initialQueueCount"], 0)),
                        );
                    }

                    queueElement.enableJockeying = Boolean(nodeParams["enableJockeying"]);
                    domainElement = queueElement;
                    break;
                }

                case "Process": {
                    const channelsCount: number = Math.max(
                        1,
                        Math.floor(TopologySerializer.parseFiniteNumber(nodeParams["channelsCount"], 1)),
                    );
                    const meanServiceDelay: number = Math.max(
                        0,
                        TopologySerializer.parseFiniteNumber(nodeParams["delayMean"], 1.0),
                    );
                    const processElement: Process = new Process(visualNode.name, meanServiceDelay, channelsCount);
                    processElement.delayDev = Math.max(
                        0,
                        TopologySerializer.parseFiniteNumber(nodeParams["delayDev"], 0.0),
                    );
                    processElement.distribution = (nodeParams["distribution"] as DistributionType) ?? "exp";

                    if (nodeParams["erlangK"] !== undefined && nodeParams["erlangK"] !== null) {
                        processElement.erlangK = Math.max(
                            1,
                            Math.floor(TopologySerializer.parseFiniteNumber(nodeParams["erlangK"], 1)),
                        );
                    }

                    if (
                        nodeParams["initialBusyChannelsCount"] !== undefined &&
                        nodeParams["initialBusyChannelsCount"] !== null
                    ) {
                        processElement.initialBusyChannelsCount = Math.max(
                            0,
                            Math.floor(TopologySerializer.parseFiniteNumber(nodeParams["initialBusyChannelsCount"], 0)),
                        );
                    }

                    if (nodeParams["delayByType"] && typeof nodeParams["delayByType"] === "object") {
                        processElement.delayByType = {
                            ...(nodeParams["delayByType"] as Record<number, number>),
                        };
                    }

                    if (
                        nodeParams["allRoutesBlockedPolicy"] === "BLOCK" ||
                        nodeParams["allRoutesBlockedPolicy"] === "DROP"
                    ) {
                        processElement.allRoutesBlockedPolicy = nodeParams[
                            "allRoutesBlockedPolicy"
                        ] as AllRoutesBlockedPolicy;
                    }

                    domainElement = processElement;
                    break;
                }

                case "Dispose": {
                    domainElement = new Dispose(visualNode.name);
                    break;
                }

                default: {
                    throw new Error(`Unsupported visual node type "${String(visualNode.type)}"`);
                }
            }

            domainElement.routingStrategy = (nodeParams["routingStrategy"] as RoutingStrategy) ?? "PROBABILISTIC";

            visualNode.modelId = domainElement.id;
            visualNode.elementRef = domainElement;
            elementMap.set(visualNode.id, domainElement);
            domainElements.push(domainElement);
        }

        for (const visualNode of nodes) {
            const targetNodeId: unknown = visualNode.params["jockeyingTargetNodeId"];

            if (typeof targetNodeId === "string" && targetNodeId.length > 0) {
                const sourceElement: Element | undefined = elementMap.get(visualNode.id);
                const targetElement: Element | undefined = elementMap.get(targetNodeId);

                if (sourceElement instanceof QueueElement && targetElement instanceof QueueElement) {
                    sourceElement.jockeyingTarget = targetElement;
                }
            }
        }

        const sortedEdges: VisualEdge[] = [...edges].sort(
            (firstEdge: VisualEdge, secondEdge: VisualEdge) =>
                TopologySerializer.extractPortOrderIndex(firstEdge.sourcePortId) -
                TopologySerializer.extractPortOrderIndex(secondEdge.sourcePortId),
        );
        const connectedQueueNodeIds: Set<string> = new Set<string>();

        for (const visualEdge of sortedEdges) {
            const sourceElement: Element | undefined = elementMap.get(visualEdge.sourceNodeId);
            const targetElement: Element | undefined = elementMap.get(visualEdge.targetNodeId);

            if (sourceElement instanceof QueueElement) {
                if (!(targetElement instanceof Process) || connectedQueueNodeIds.has(visualEdge.sourceNodeId)) {
                    continue;
                }

                connectedQueueNodeIds.add(visualEdge.sourceNodeId);
            }

            if (sourceElement && targetElement) {
                const hasValidMutateType: boolean =
                    visualEdge.mutateTypeId !== undefined &&
                    visualEdge.mutateTypeId !== null &&
                    Number.isFinite(Number(visualEdge.mutateTypeId));

                let blockingConfig: RouteBlockingConfig | undefined = undefined;

                if (
                    !(sourceElement instanceof QueueElement) &&
                    visualEdge.blocking &&
                    visualEdge.blocking.mode !== "NONE"
                ) {
                    const resolvedTargetElement: Element | null = visualEdge.blocking.targetNodeId
                        ? (elementMap.get(visualEdge.blocking.targetNodeId) ?? null)
                        : null;

                    blockingConfig = {
                        mode: visualEdge.blocking.mode,
                        targetNodeId: visualEdge.blocking.targetNodeId,
                        targetElement: resolvedTargetElement,
                        operator: visualEdge.blocking.operator,
                        threshold: visualEdge.blocking.threshold,
                        useTargetMaxQueue: visualEdge.blocking.useTargetMaxQueue,
                        expression: visualEdge.blocking.expression,
                    };
                }

                sourceElement.connectTo(
                    targetElement,
                    TopologySerializer.parseFiniteNumber(visualEdge.probability, 1.0),
                    TopologySerializer.parseFiniteNumber(visualEdge.priority, 1),
                    sourceElement instanceof QueueElement
                        ? 1
                        : TopologySerializer.parseOutputEntitiesCount(visualEdge.outputEntitiesCount),
                    visualEdge.sourcePortId,
                    visualEdge.targetPortId,
                    hasValidMutateType ? Number(visualEdge.mutateTypeId) : undefined,
                    blockingConfig,
                    sourceElement instanceof QueueElement
                        ? 1
                        : TopologySerializer.parseInputEntitiesCount(visualEdge.inputEntitiesCount),
                );
            }
        }

        const compiledModel: Model = new Model(domainElements);
        compiledModel.setElements(domainElements);

        return {
            model: compiledModel,
            elementMap,
        };
    }
}
