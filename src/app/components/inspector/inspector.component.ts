import { Component, Signal, WritableSignal, inject, computed } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { CanvasStateService } from "../../services/canvas-state.service";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import { SelectionTarget } from "../../cad-canvas/canvas-manager";
import { VisualNode } from "../../cad-canvas/visual-elements/visual-node";
import { VisualEdge } from "../../cad-canvas/visual-elements/visual-edge";
import { Process } from "../../core/elements/process.element";
import { Create, EntityTypeConfig } from "../../core/elements/create.element";
import { QueueElement } from "../../core/elements/queue.element";
import { Dispose } from "../../core/elements/dispose.element";
import { RouteConnection, RoutingStrategy } from "../../core/elements/element.base";
import {
    AllRoutesBlockedPolicy,
    BlockingComparisonOperator,
    BlockingConditionMode,
    ExpressionValidationResult,
    RouteBlockingConfig,
    RouteBlockingEvaluator
} from "../../core/elements/route-blocking";
import { DistributionType } from "../../core/sim-math/fun-rand";
import { QueueDiscipline } from "../../core/entities/transaction";

export type ArcNumericParameterMode = "NONE" | "GROUP" | "UNGROUP";

@Component({
    selector: "app-inspector",
    imports: [FormsModule],
    templateUrl: "./inspector.component.html",
    styleUrl: "./inspector.component.css"
})
export class InspectorComponent {
    public readonly INFINITY: number = Infinity;
    public readonly canvasState: CanvasStateService = inject(CanvasStateService);
    public readonly simService: SimulationControllerService = inject(SimulationControllerService);

    public readonly selectedTarget: WritableSignal<SelectionTarget> = this.canvasState.selectedTarget;

    public readonly selectedNode: Signal<VisualNode | null> = computed<VisualNode | null>((): VisualNode | null => {
        const currentSelection: SelectionTarget = this.selectedTarget();

        return currentSelection?.type === "node" ? currentSelection.node : null;
    });

    public readonly selectedNodes: Signal<VisualNode[]> = computed<VisualNode[]>((): VisualNode[] => {
        const currentSelection: SelectionTarget = this.selectedTarget();

        return currentSelection?.type === "nodes" ? currentSelection.nodes : [];
    });

    public readonly selectedEdge: Signal<VisualEdge | null> = computed<VisualEdge | null>((): VisualEdge | null => {
        const currentSelection: SelectionTarget = this.selectedTarget();

        return currentSelection?.type === "edge" ? currentSelection.edge : null;
    });

    public readonly outgoingEdges: Signal<VisualEdge[]> = computed<VisualEdge[]>((): VisualEdge[] => {
        this.canvasState.edgesCount();
        this.canvasState.edgeParamsRevision();

        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode) {
            return [];
        }

        return this.canvasState.canvasManager.edges
            .filter((visualEdge: VisualEdge) => visualEdge.sourceNodeId === currentNode.id)
            .sort(
                (firstEdge: VisualEdge, secondEdge: VisualEdge) =>
                    this.extractPortOrderIndex(firstEdge.sourcePortId) -
                    this.extractPortOrderIndex(secondEdge.sourcePortId)
            );
    });

    public readonly outgoingProbabilitiesSum: Signal<number> = computed<number>((): number => {
        this.canvasState.edgeParamsRevision();

        const edgesList: VisualEdge[] = this.outgoingEdges();

        return edgesList.reduce(
            (accumulator: number, visualEdge: VisualEdge) =>
                accumulator + (Number(visualEdge.probability) || 0),
            0
        );
    });

    public readonly otherQueueNodes: Signal<VisualNode[]> = computed<VisualNode[]>((): VisualNode[] => {
        this.canvasState.nodesCount();
        this.canvasState.edgeParamsRevision();

        const currentNode: VisualNode | null = this.selectedNode();

        return this.canvasState.canvasManager.nodes.filter(
            (candidateNode: VisualNode) =>
                candidateNode.type === "Queue" && (!currentNode || candidateNode.id !== currentNode.id)
        );
    });

    public readonly conditionTargetNodes: Signal<VisualNode[]> = computed<VisualNode[]>((): VisualNode[] => {
        this.canvasState.nodesCount();
        this.canvasState.edgeParamsRevision();

        return this.canvasState.canvasManager.nodes.filter(
            (candidateNode: VisualNode) =>
                candidateNode.type === "Queue" || candidateNode.type === "Process"
        );
    });

    private extractPortOrderIndex(portId: string): number {
        const matchedDigits: RegExpMatchArray | null = portId.match(/(\d+)$/);

        if (matchedDigits && matchedDigits[1]) {
            return Number(matchedDigits[1]);
        }

        return 0;
    }

    private parseFiniteNumber(rawValue: unknown, fallbackValue: number): number {
        if (rawValue === undefined || rawValue === null || rawValue === "") {
            return fallbackValue;
        }

        const numericValue: number = Number(rawValue);

        if (!Number.isFinite(numericValue)) {
            return fallbackValue;
        }

        return numericValue;
    }

    public getTargetNodeName(targetNodeId: string): string {
        const targetNode: VisualNode | undefined = this.canvasState.canvasManager.nodesMap.get(targetNodeId);

        return targetNode ? targetNode.name : targetNodeId;
    }

    public selectEdgeFromNodeList(edge: VisualEdge): void {
        this.canvasState.canvasManager.selectEdge(edge);
    }

    public selectSingleNodeFromGroup(node: VisualNode): void {
        this.canvasState.canvasManager.selectNode(node);
    }

    public getNodeTypeLabel(nodeType: VisualNode["type"]): string {
        if (nodeType === "Create") {
            return "Джерело";
        }

        if (nodeType === "Queue") {
            return "Черга";
        }

        if (nodeType === "Process") {
            return "Пристрій";
        }

        return "Вихід";
    }

    public hasEdgeBlockingRule(edge: VisualEdge): boolean {
        return this.isEdgeBlockingAllowed(edge) && Boolean(edge.blocking && edge.blocking.mode !== "NONE");
    }

    public isEdgeBlockingAllowed(edge: VisualEdge): boolean {
        const sourceVisualNode: VisualNode | undefined =
            this.canvasState.canvasManager.nodesMap.get(edge.sourceNodeId);

        if (sourceVisualNode?.type === "Queue") {
            return false;
        }

        return true;
    }

    public isDirectedArc(edge: VisualEdge): boolean {
        return this.isEdgeBlockingAllowed(edge);
    }

    public getArcParameterMode(edge: VisualEdge): ArcNumericParameterMode {
        if (!this.isDirectedArc(edge)) {
            return "NONE";
        }

        if (edge.inputEntitiesCount > 1) {
            return "GROUP";
        }

        if (edge.outputEntitiesCount > 1) {
            return "UNGROUP";
        }

        return "NONE";
    }

    public getArcParameterValue(edge: VisualEdge): number {
        if (edge.inputEntitiesCount > 1) {
            return edge.inputEntitiesCount;
        }

        if (edge.outputEntitiesCount > 1) {
            return edge.outputEntitiesCount;
        }

        return 1;
    }

    public onArcParameterModeChange(edge: VisualEdge, selectedMode: ArcNumericParameterMode): void {
        if (!this.isDirectedArc(edge) || selectedMode === "NONE") {
            edge.inputEntitiesCount = 1;
            edge.outputEntitiesCount = 1;
            this.onEdgeParamChange(edge);
            return;
        }

        const existingFactor: number =
            edge.inputEntitiesCount > 1
                ? edge.inputEntitiesCount
                : edge.outputEntitiesCount > 1
                  ? edge.outputEntitiesCount
                  : 2;
        const sanitizedFactor: number = Math.max(2, Math.floor(existingFactor));

        if (selectedMode === "GROUP") {
            edge.inputEntitiesCount = sanitizedFactor;
            edge.outputEntitiesCount = 1;
        } else {
            edge.inputEntitiesCount = 1;
            edge.outputEntitiesCount = sanitizedFactor;
        }

        this.onEdgeParamChange(edge);
    }

    public onArcParameterFactorChange(edge: VisualEdge, rawFactor: number | string): void {
        const currentMode: ArcNumericParameterMode = this.getArcParameterMode(edge);

        if (currentMode === "NONE") {
            return;
        }

        const parsedFactor: number = Math.max(2, Math.floor(this.parseFiniteNumber(rawFactor, 2)));

        if (currentMode === "GROUP") {
            edge.inputEntitiesCount = parsedFactor;
            edge.outputEntitiesCount = 1;
        } else {
            edge.inputEntitiesCount = 1;
            edge.outputEntitiesCount = parsedFactor;
        }

        this.onEdgeParamChange(edge);
    }

    public getEdgeAccumulatedGroupCount(edge: VisualEdge): number {
        this.simService.totalEvents();

        return edge.getAccumulatedGroupCount(this.canvasState.canvasManager.nodesMap);
    }

    public getNodeChannelsCount(node: VisualNode): number {
        return Math.max(1, Math.floor(this.parseFiniteNumber(node.params["channelsCount"], 1)));
    }

    public onNormalizeProbabilities(): void {
        const edgesList: VisualEdge[] = this.outgoingEdges();

        if (edgesList.length === 0) {
            return;
        }

        const currentSum: number = this.outgoingProbabilitiesSum();
        let accumulatedRoundedSum: number = 0;

        for (let edgeIndex: number = 0; edgeIndex < edgesList.length; edgeIndex++) {
            const currentEdge: VisualEdge = edgesList[edgeIndex];
            const isLastEdge: boolean = edgeIndex === edgesList.length - 1;

            if (isLastEdge) {
                const remainingProbability: number = Math.max(
                    0,
                    Math.round((1.0 - accumulatedRoundedSum) * 1000) / 1000
                );
                currentEdge.probability = remainingProbability;
            } else {
                const rawNormalizedValue: number =
                    currentSum <= 0
                        ? 1.0 / edgesList.length
                        : (Number(currentEdge.probability) || 0) / currentSum;
                const roundedProbability: number = Math.round(rawNormalizedValue * 1000) / 1000;
                currentEdge.probability = roundedProbability;
                accumulatedRoundedSum += roundedProbability;
            }

            this.syncEdgeToDomainRoute(currentEdge);
        }

        if (!this.simService.isRunning() && this.simService.tcurr() === 0) {
            this.simService.compileModel();
        } else {
            this.simService.markParametersModifiedDuringRun();
        }

        this.canvasState.notifyTopologyDataChanged();
        this.canvasState.canvasManager.requestRender();
    }

    public onParamChange(isCosmeticOnly: boolean = false): void {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode) {
            return;
        }

        currentNode.height = currentNode.calculateInitialHeight();
        this.canvasState.canvasManager.markRoutingDirty();

        if (currentNode.elementRef) {
            currentNode.elementRef.name = currentNode.name;
            currentNode.elementRef.routingStrategy = (currentNode.params["routingStrategy"] ??
                "PROBABILISTIC") as RoutingStrategy;

            if (
                currentNode.params["allRoutesBlockedPolicy"] === "BLOCK" ||
                currentNode.params["allRoutesBlockedPolicy"] === "DROP"
            ) {
                currentNode.elementRef.allRoutesBlockedPolicy =
                    currentNode.params["allRoutesBlockedPolicy"] as AllRoutesBlockedPolicy;
            }

            currentNode.elementRef.delayMean = Math.max(
                0,
                this.parseFiniteNumber(
                    currentNode.params["delayMean"],
                    currentNode.type === "Create" ? 2.0 : 1.0
                )
            );
            currentNode.elementRef.delayDev = Math.max(
                0,
                this.parseFiniteNumber(currentNode.params["delayDev"], 0.0)
            );
            currentNode.elementRef.distribution = (currentNode.params["distribution"] ??
                "exp") as DistributionType;

            if (currentNode.params["erlangK"] !== undefined) {
                currentNode.elementRef.erlangK = Math.max(
                    1,
                    Math.floor(this.parseFiniteNumber(currentNode.params["erlangK"], 1))
                );
            }

            if (currentNode.elementRef instanceof QueueElement) {
                const rawMaxQueue: unknown = currentNode.params["maxqueue"];
                const sanitizedMaxQueue: number = this.isBufferUnbounded(rawMaxQueue)
                    ? Infinity
                    : Math.max(1, Math.floor(this.parseFiniteNumber(rawMaxQueue, 1)));

                if (rawMaxQueue !== null && rawMaxQueue !== "" && !this.isBufferUnbounded(rawMaxQueue)) {
                    currentNode.params["maxqueue"] = sanitizedMaxQueue;
                }

                currentNode.elementRef.maxqueue = sanitizedMaxQueue;
                currentNode.elementRef.queueDiscipline = (currentNode.params["queueDiscipline"] ??
                    "FIFO") as QueueDiscipline;

                if (currentNode.params["initialQueueCount"] !== undefined) {
                    currentNode.elementRef.initialQueueCount = Math.max(
                        0,
                        Math.floor(this.parseFiniteNumber(currentNode.params["initialQueueCount"], 0))
                    );
                }

                currentNode.elementRef.enableJockeying = Boolean(currentNode.params["enableJockeying"]);

                const targetQueueNodeId: unknown = currentNode.params["jockeyingTargetNodeId"];

                if (
                    currentNode.elementRef.enableJockeying &&
                    typeof targetQueueNodeId === "string" &&
                    targetQueueNodeId.length > 0
                ) {
                    const targetVisualNode: VisualNode | undefined =
                        this.canvasState.canvasManager.nodesMap.get(targetQueueNodeId);

                    if (targetVisualNode?.elementRef instanceof QueueElement) {
                        currentNode.elementRef.jockeyingTarget = targetVisualNode.elementRef;
                    } else {
                        currentNode.elementRef.jockeyingTarget = null;
                    }
                } else {
                    currentNode.elementRef.jockeyingTarget = null;
                }
            } else if (currentNode.elementRef instanceof Process) {
                const requestedChannels: number = Math.max(
                    1,
                    Math.floor(this.parseFiniteNumber(currentNode.params["channelsCount"], 1))
                );

                if (currentNode.elementRef.channelsCount !== requestedChannels) {
                    currentNode.elementRef.setChannelsCount(requestedChannels);
                }

                if (currentNode.params["initialBusyChannelsCount"] !== undefined) {
                    currentNode.elementRef.initialBusyChannelsCount = Math.max(
                        0,
                        Math.floor(this.parseFiniteNumber(currentNode.params["initialBusyChannelsCount"], 0))
                    );
                }

                if (currentNode.params["delayByType"]) {
                    currentNode.elementRef.delayByType = {
                        ...(currentNode.params["delayByType"] as Record<number, number>)
                    };
                }
            } else if (currentNode.elementRef instanceof Create) {
                currentNode.elementRef.maxQuantity = Math.max(
                    0,
                    Math.floor(this.parseFiniteNumber(currentNode.params["maxQuantity"], 0))
                );
                currentNode.elementRef.entityTypeLabel = (currentNode.params["entityTypeLabel"] ??
                    "Job") as string;

                const rawInitialDelay: unknown = currentNode.params["initialDelay"];

                if (rawInitialDelay === undefined || rawInitialDelay === null || rawInitialDelay === "") {
                    currentNode.elementRef.initialDelay = null;
                } else {
                    const parsedInitialDelay: number = Number(rawInitialDelay);
                    currentNode.elementRef.initialDelay = Number.isFinite(parsedInitialDelay)
                        ? Math.max(0, parsedInitialDelay)
                        : null;
                }

                if (Array.isArray(currentNode.params["typeDistribution"])) {
                    currentNode.elementRef.typeDistribution = (
                        currentNode.params["typeDistribution"] as EntityTypeConfig[]
                    ).map((entry: EntityTypeConfig) => ({ ...entry }));
                }
            }
        }

        if (!this.simService.isRunning() && this.simService.tcurr() === 0) {
            this.simService.compileModel();
        } else if (!isCosmeticOnly) {
            this.simService.markParametersModifiedDuringRun();
        }

        this.canvasState.notifyTopologyDataChanged();
        this.canvasState.canvasManager.requestRender();
    }

    public onEdgeBlockingModeChange(edge: VisualEdge): void {
        if (!this.isEdgeBlockingAllowed(edge)) {
            edge.blocking = { mode: "NONE" };
            this.onEdgeParamChange(edge);
            return;
        }

        if (!edge.blocking) {
            edge.blocking = { mode: "NONE" };
        }

        const selectedMode: BlockingConditionMode = edge.blocking.mode;

        if (selectedMode === "QUEUE_COMPARE") {
            edge.blocking.targetNodeId = edge.blocking.targetNodeId || edge.targetNodeId;
            edge.blocking.operator = edge.blocking.operator || "<";
            edge.blocking.threshold = edge.blocking.threshold ?? 1;
            edge.blocking.useTargetMaxQueue = edge.blocking.useTargetMaxQueue ?? false;
        } else if (selectedMode === "CHANNEL_COMPARE") {
            edge.blocking.targetNodeId = edge.blocking.targetNodeId || edge.targetNodeId;
            edge.blocking.operator = edge.blocking.operator || ">=";
            edge.blocking.threshold = edge.blocking.threshold ?? 1;
            edge.blocking.useTargetMaxQueue = edge.blocking.useTargetMaxQueue ?? true;
        } else if (selectedMode === "ENTITY_TYPE") {
            edge.blocking.operator = edge.blocking.operator || "!=";
            edge.blocking.threshold = edge.blocking.threshold ?? 1;
        } else if (selectedMode === "EXPRESSION") {
            edge.blocking.expression = edge.blocking.expression ?? "Q() < max()";
        }

        this.onEdgeParamChange(edge);
    }

    public getBlockingExpressionError(edge: VisualEdge): string | null {
        if (!edge.blocking || edge.blocking.mode !== "EXPRESSION") {
            return null;
        }

        const validationResult: ExpressionValidationResult = RouteBlockingEvaluator.validateExpression(
            edge.blocking.expression ?? ""
        );

        return validationResult.valid ? null : (validationResult.errorMessage ?? "Некоректний вираз");
    }

    private syncEdgeToDomainRoute(targetEdge: VisualEdge): void {
        targetEdge.probability = Math.max(0, this.parseFiniteNumber(targetEdge.probability, 1.0));
        targetEdge.priority = this.parseFiniteNumber(targetEdge.priority, 1);

        if (!this.isDirectedArc(targetEdge)) {
            targetEdge.inputEntitiesCount = 1;
            targetEdge.outputEntitiesCount = 1;
        } else {
            targetEdge.inputEntitiesCount = Math.max(
                1,
                Math.floor(this.parseFiniteNumber(targetEdge.inputEntitiesCount, 1))
            );
            targetEdge.outputEntitiesCount = Math.max(
                1,
                Math.floor(this.parseFiniteNumber(targetEdge.outputEntitiesCount, 1))
            );
        }

        if (!this.isEdgeBlockingAllowed(targetEdge)) {
            targetEdge.blocking = { mode: "NONE" };
        } else if (!targetEdge.blocking) {
            targetEdge.blocking = { mode: "NONE" };
        }

        if (targetEdge.blocking.threshold !== undefined) {
            targetEdge.blocking.threshold = this.parseFiniteNumber(targetEdge.blocking.threshold, 0);
        }

        const rawMutateTypeId: unknown = targetEdge.mutateTypeId;

        if (
            rawMutateTypeId !== undefined &&
            rawMutateTypeId !== null &&
            rawMutateTypeId !== "" &&
            Number.isFinite(Number(rawMutateTypeId))
        ) {
            targetEdge.mutateTypeId = Number(rawMutateTypeId);
        } else {
            targetEdge.mutateTypeId = undefined;
        }

        const sourceVisualNode: VisualNode | undefined =
            this.canvasState.canvasManager.nodesMap.get(targetEdge.sourceNodeId);

        if (sourceVisualNode?.elementRef) {
            const targetModelId: number | undefined =
                this.canvasState.canvasManager.nodesMap.get(targetEdge.targetNodeId)?.modelId;

            const matchingRoute: RouteConnection | undefined =
                sourceVisualNode.elementRef.outgoingRoutes.find(
                    (route: RouteConnection) =>
                        route.targetElement.id === targetModelId &&
                        route.sourcePortId === targetEdge.sourcePortId &&
                        route.targetPortId === targetEdge.targetPortId
                ) ??
                sourceVisualNode.elementRef.outgoingRoutes.find(
                    (route: RouteConnection) => route.targetElement.id === targetModelId
                );

            if (matchingRoute) {
                matchingRoute.probability = targetEdge.probability;
                matchingRoute.priority = targetEdge.priority;
                matchingRoute.inputEntitiesCount = targetEdge.inputEntitiesCount;
                matchingRoute.outputEntitiesCount = targetEdge.outputEntitiesCount;
                matchingRoute.mutateTypeId = targetEdge.mutateTypeId;

                if (targetEdge.blocking.mode === "NONE") {
                    matchingRoute.blocking = undefined;
                } else {
                    const conditionTargetNode: VisualNode | undefined = targetEdge.blocking.targetNodeId
                        ? this.canvasState.canvasManager.nodesMap.get(targetEdge.blocking.targetNodeId)
                        : undefined;

                    const domainBlockingConfig: RouteBlockingConfig = {
                        mode: targetEdge.blocking.mode,
                        targetNodeId: targetEdge.blocking.targetNodeId,
                        targetElement: conditionTargetNode?.elementRef ?? null,
                        operator: (targetEdge.blocking.operator ?? "<") as BlockingComparisonOperator,
                        threshold: targetEdge.blocking.threshold,
                        useTargetMaxQueue: Boolean(targetEdge.blocking.useTargetMaxQueue),
                        expression: targetEdge.blocking.expression
                    };

                    matchingRoute.blocking = domainBlockingConfig;
                }
            }
        }
    }

    public onEdgeParamChange(edge?: VisualEdge | null): void {
        const targetEdge: VisualEdge | null = edge || this.selectedEdge();

        if (targetEdge) {
            this.syncEdgeToDomainRoute(targetEdge);
        }

        if (!this.simService.isRunning() && this.simService.tcurr() === 0) {
            this.simService.compileModel();
        } else {
            this.simService.markParametersModifiedDuringRun();
        }

        this.canvasState.notifyTopologyDataChanged();
        this.canvasState.canvasManager.requestRender();
    }

    public getTypeDistributions(): EntityTypeConfig[] {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode || currentNode.type !== "Create") {
            return [];
        }

        if (!currentNode.params["typeDistribution"]) {
            currentNode.params["typeDistribution"] = [];
        }

        return currentNode.params["typeDistribution"] as EntityTypeConfig[];
    }

    public addTypeDistributionEntry(): void {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode || currentNode.type !== "Create") {
            return;
        }

        if (!currentNode.params["typeDistribution"]) {
            currentNode.params["typeDistribution"] = [];
        }

        const currentDistributionList: EntityTypeConfig[] =
            currentNode.params["typeDistribution"] as EntityTypeConfig[];
        const nextTypeId: number =
            currentDistributionList.length > 0
                ? Math.max(...currentDistributionList.map((item: EntityTypeConfig) => item.typeId)) + 1
                : 1;

        currentDistributionList.push({
            typeId: nextTypeId,
            probability: 0.1,
            label: `Тип ${nextTypeId}`,
            priority: 0
        });

        this.onParamChange();
    }

    public removeTypeDistributionEntry(entryIndex: number): void {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode || !currentNode.params["typeDistribution"]) {
            return;
        }

        (currentNode.params["typeDistribution"] as EntityTypeConfig[]).splice(entryIndex, 1);
        this.onParamChange();
    }

    public getDelayByTypeEntries(): { typeId: number; delay: number }[] {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode || currentNode.type !== "Process") {
            return [];
        }

        if (!currentNode.params["delayByType"]) {
            currentNode.params["delayByType"] = {};
        }

        return Object.entries(currentNode.params["delayByType"] as Record<string, number>).map(
            ([typeKey, delayValue]: [string, number]) => ({
                typeId: Number(typeKey),
                delay: Number(delayValue)
            })
        );
    }

    public setDelayByTypeEntry(typeId: number, delayValue: number): void {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode) {
            return;
        }

        if (!currentNode.params["delayByType"]) {
            currentNode.params["delayByType"] = {};
        }

        if (!Number.isNaN(typeId) && typeId > 0) {
            const parsedDelay: number = this.parseFiniteNumber(delayValue, 0);
            (currentNode.params["delayByType"] as Record<number, number>)[typeId] = Math.max(0, parsedDelay);
            this.onParamChange();
        }
    }

    public addDelayByTypeEntry(): void {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode) {
            return;
        }

        if (!currentNode.params["delayByType"]) {
            currentNode.params["delayByType"] = {};
        }

        const delayByTypeMap: Record<number, number> =
            currentNode.params["delayByType"] as Record<number, number>;
        const existingTypeKeys: number[] = Object.keys(delayByTypeMap).map(Number);
        const nextTypeKey: number = existingTypeKeys.length > 0 ? Math.max(...existingTypeKeys) + 1 : 1;

        delayByTypeMap[nextTypeKey] = this.parseFiniteNumber(currentNode.params["delayMean"], 1.0);
        this.onParamChange();
    }

    public removeDelayByTypeEntry(typeId: number): void {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode || !currentNode.params["delayByType"]) {
            return;
        }

        delete (currentNode.params["delayByType"] as Record<number, number>)[typeId];
        this.onParamChange();
    }

    public isBufferUnbounded(rawCapacity: unknown): boolean {
        return (
            rawCapacity === Infinity ||
            rawCapacity === "Infinity" ||
            rawCapacity === undefined
        );
    }

    public onBufferUnboundedChange(changeEvent: Event): void {
        const checkboxElement: HTMLInputElement = changeEvent.target as HTMLInputElement;
        this.onBufferUnboundedToggle(checkboxElement.checked);
    }

    public onBufferUnboundedToggle(isUnbounded: boolean): void {
        const currentNode: VisualNode | null = this.selectedNode();

        if (!currentNode) {
            return;
        }

        if (isUnbounded) {
            currentNode.params["maxqueue"] = Infinity;
        } else {
            currentNode.params["maxqueue"] = 5;
        }

        this.onParamChange();
    }

    public getLiveQueueElement(node: VisualNode): QueueElement | null {
        if (node.elementRef instanceof QueueElement) {
            return node.elementRef;
        }

        return null;
    }

    public getLiveProcessElement(node: VisualNode): Process | null {
        if (node.elementRef instanceof Process) {
            return node.elementRef;
        }

        return null;
    }

    public getLiveDisposeElement(node: VisualNode): Dispose | null {
        if (node.elementRef instanceof Dispose) {
            return node.elementRef;
        }

        return null;
    }

    public getLiveUtilization(processElement: Process): number {
        return processElement.getChannelUtilization(this.simService.tcurr());
    }

    public onDeleteSelected(): void {
        this.canvasState.deleteSelected();
    }
}
