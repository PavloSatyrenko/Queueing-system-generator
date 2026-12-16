import { Point } from "./geometry/point";
import { EdgeRouter, RoutedEdgePath } from "./geometry/edge-router";
import { VisualNode, VisualPort } from "./visual-elements/visual-node";
import { VisualEdge } from "./visual-elements/visual-edge";
import { VisualParticle } from "./visual-elements/visual-particle";
import { CANVAS_THEME } from "./visual-elements/canvas-theme";
import { RouteConnection } from "../core/elements/element.base";
import { QueueElement } from "../core/elements/queue.element";

export type SelectionTarget =
    | { type: "node"; node: VisualNode }
    | { type: "nodes"; nodes: VisualNode[] }
    | { type: "edge"; edge: VisualEdge }
    | null;

export interface CanvasManagerCallbacks {
    onSelectionChanged?: (target: SelectionTarget) => void;
    onTopologyChanged?: () => void;
    onStructureChanged?: () => void;
    onPortConnected?: (sourceNodeId: string, sourcePortId: string, targetNodeId: string, targetPortId: string) => void;
    onConnectionRejected?: (reasonMessage: string) => void;
    onZoomChanged?: (zoom: number) => void;
}

interface DirectionalConnectionEndpoints {
    sourceNodeId: string;
    targetNodeId: string;
    sourcePortId: string;
    targetPortId: string;
}

export class CanvasManager {
    private static readonly REFERENCE_FRAME_DURATION_MS: number = 1000 / 60;
    private static readonly MAX_FRAME_SCALE: number = 2.5;
    private static readonly MAX_ACTIVE_PARTICLES: number = 120;
    private static readonly MIN_PARTICLE_EDGE_SPACING: number = 0.16;
    private static edgeSequence: number = 0;

    private canvas!: HTMLCanvasElement;
    private ctx!: CanvasRenderingContext2D;

    public nodes: VisualNode[] = [];
    public edges: VisualEdge[] = [];
    public particles: VisualParticle[] = [];

    public nodesMap: Map<string, VisualNode> = new Map<string, VisualNode>();

    public panX: number = 0;
    public panY: number = 0;
    public zoom: number = 1.0;

    private isPanning: boolean = false;
    private panStartScreen: Point = { x: 0, y: 0 };
    private panStartOffset: Point = { x: 0, y: 0 };

    private isDraggingNodes: boolean = false;
    private dragAnchorWorldPoint: Point = { x: 0, y: 0 };
    private draggedNodeStartPositions: Map<string, Point> = new Map<string, Point>();
    private hasMovedDraggedNodes: boolean = false;
    private pendingSingleSelectNode: VisualNode | null = null;

    private isSelectingBox: boolean = false;
    private isAdditiveBoxSelection: boolean = false;
    private selectionBoxStartWorld: Point = { x: 0, y: 0 };
    private selectionBoxCurrentWorld: Point = { x: 0, y: 0 };
    private selectionBoxBaseNodeIds: Set<string> = new Set<string>();

    private isDraftingEdge: boolean = false;
    private draftSourcePort: VisualPort | null = null;
    private draftCurrentPoint: Point = { x: 0, y: 0 };
    private candidateTargetPort: VisualPort | null = null;

    public selectedTarget: SelectionTarget = null;
    public hoveredNode: VisualNode | null = null;
    public hoveredEdge: VisualEdge | null = null;
    public hoveredPort: VisualPort | null = null;

    private animationFrameId: number | null = null;
    private lastRenderFrameTimestampMs: number | null = null;
    private particleSpeedMultiplier: number = 2.0;
    private isRoutingDirty: boolean = true;
    private callbacks: CanvasManagerCallbacks = {};

    private boundMouseDown!: (mouseEvent: MouseEvent) => void;
    private boundMouseMove!: (mouseEvent: MouseEvent) => void;
    private boundMouseUp!: (mouseEvent: MouseEvent) => void;
    private boundWheel!: (wheelEvent: WheelEvent) => void;
    private boundContextMenu!: (mouseEvent: MouseEvent) => void;

    public setCallbacks(callbacks: CanvasManagerCallbacks): void {
        this.callbacks = callbacks;
    }

    public init(canvas: HTMLCanvasElement, callbacks?: CanvasManagerCallbacks): void {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d")!;

        if (callbacks) {
            this.callbacks = callbacks;
        }

        this.resizeToParent();
        this.attachEventListeners();
        this.startRenderLoop();
    }

    public destroy(): void {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        this.lastRenderFrameTimestampMs = null;

        if (this.canvas) {
            this.canvas.removeEventListener("mousedown", this.boundMouseDown);
            this.canvas.removeEventListener("wheel", this.boundWheel);
            this.canvas.removeEventListener("contextmenu", this.boundContextMenu);
        }

        window.removeEventListener("mousemove", this.boundMouseMove);
        window.removeEventListener("mouseup", this.boundMouseUp);
    }

    public resizeToParent(): void {
        if (!this.canvas) {
            return;
        }

        const devicePixelRatioValue: number = window.devicePixelRatio || 1;
        const parentBoundingRect: DOMRect | undefined = this.canvas.parentElement?.getBoundingClientRect();
        const viewportWidth: number = Math.max(300, parentBoundingRect?.width || 800);
        const viewportHeight: number = Math.max(300, parentBoundingRect?.height || 600);

        this.canvas.width = viewportWidth * devicePixelRatioValue;
        this.canvas.height = viewportHeight * devicePixelRatioValue;
        this.canvas.style.width = `${viewportWidth}px`;
        this.canvas.style.height = `${viewportHeight}px`;

        this.ctx.resetTransform();
        this.ctx.scale(devicePixelRatioValue, devicePixelRatioValue);
        this.requestRender();
    }

    public setTopology(nodes: VisualNode[], edges: VisualEdge[]): void {
        this.nodes = nodes;
        this.edges = edges;
        this.rebuildNodesMap();
        this.particles = [];
        this.hoveredNode = null;
        this.hoveredEdge = null;
        this.hoveredPort = null;
        this.isDraggingNodes = false;
        this.draggedNodeStartPositions.clear();
        this.hasMovedDraggedNodes = false;
        this.pendingSingleSelectNode = null;
        this.isSelectingBox = false;
        this.selectionBoxBaseNodeIds.clear();
        this.isDraftingEdge = false;
        this.draftSourcePort = null;
        this.candidateTargetPort = null;
        this.clearSelection();
        this.markRoutingDirty();
    }

    public rebuildNodesMap(): void {
        this.nodesMap.clear();

        for (const visualNode of this.nodes) {
            this.nodesMap.set(visualNode.id, visualNode);
        }
    }

    public addNode(node: VisualNode): void {
        this.nodes.push(node);
        this.nodesMap.set(node.id, node);
        this.selectNode(node);
        this.markRoutingDirty();
        this.callbacks.onTopologyChanged?.();
        this.callbacks.onStructureChanged?.();
        this.requestRender();
    }

    private cleanupReferencesToDeletedNodes(deletedIdsSet: Set<string>): void {
        for (const remainingNode of this.nodes) {
            const jockeyingTargetId: unknown = remainingNode.params["jockeyingTargetNodeId"];

            if (typeof jockeyingTargetId === "string" && deletedIdsSet.has(jockeyingTargetId)) {
                delete remainingNode.params["jockeyingTargetNodeId"];

                if (remainingNode.elementRef instanceof QueueElement) {
                    remainingNode.elementRef.jockeyingTarget = null;
                }
            }
        }

        for (const remainingEdge of this.edges) {
            if (remainingEdge.blocking?.targetNodeId && deletedIdsSet.has(remainingEdge.blocking.targetNodeId)) {
                remainingEdge.blocking.targetNodeId = remainingEdge.targetNodeId;
            }
        }
    }

    public removeNode(nodeId: string): void {
        this.nodes = this.nodes.filter((visualNode: VisualNode) => visualNode.id !== nodeId);
        this.edges = this.edges.filter(
            (visualEdge: VisualEdge) => visualEdge.sourceNodeId !== nodeId && visualEdge.targetNodeId !== nodeId,
        );
        this.pruneOrphanedParticles();
        this.nodesMap.delete(nodeId);
        this.cleanupReferencesToDeletedNodes(new Set<string>([nodeId]));

        if (this.hoveredNode && this.hoveredNode.id === nodeId) {
            this.hoveredNode = null;
        }

        if (this.hoveredPort && this.hoveredPort.nodeId === nodeId) {
            this.hoveredPort = null;
        }

        if (this.draggedNodeStartPositions.has(nodeId)) {
            this.draggedNodeStartPositions.delete(nodeId);

            if (this.draggedNodeStartPositions.size === 0) {
                this.isDraggingNodes = false;
            }
        }

        if (this.pendingSingleSelectNode && this.pendingSingleSelectNode.id === nodeId) {
            this.pendingSingleSelectNode = null;
        }

        if (
            this.hoveredEdge &&
            (this.hoveredEdge.sourceNodeId === nodeId || this.hoveredEdge.targetNodeId === nodeId)
        ) {
            this.hoveredEdge = null;
        }

        if (this.selectedTarget?.type === "node" && this.selectedTarget.node.id === nodeId) {
            this.clearSelection();
        } else if (this.selectedTarget?.type === "nodes") {
            this.syncSelectionTargetFromVisuals();
        } else if (
            this.selectedTarget?.type === "edge" &&
            (this.selectedTarget.edge.sourceNodeId === nodeId || this.selectedTarget.edge.targetNodeId === nodeId)
        ) {
            this.clearSelection();
        }

        this.markRoutingDirty();
        this.callbacks.onTopologyChanged?.();
        this.callbacks.onStructureChanged?.();
        this.requestRender();
    }

    public removeSelectedNodes(): boolean {
        const selectedNodeIds: string[] = this.nodes
            .filter((visualNode: VisualNode) => visualNode.isSelected)
            .map((visualNode: VisualNode) => visualNode.id);

        if (selectedNodeIds.length === 0) {
            return false;
        }

        const selectedIdsSet: Set<string> = new Set<string>(selectedNodeIds);

        this.nodes = this.nodes.filter((visualNode: VisualNode) => !selectedIdsSet.has(visualNode.id));
        this.edges = this.edges.filter(
            (visualEdge: VisualEdge) =>
                !selectedIdsSet.has(visualEdge.sourceNodeId) && !selectedIdsSet.has(visualEdge.targetNodeId),
        );
        this.pruneOrphanedParticles();

        for (const removedNodeId of selectedNodeIds) {
            this.nodesMap.delete(removedNodeId);
        }

        this.cleanupReferencesToDeletedNodes(selectedIdsSet);

        this.hoveredNode = null;
        this.hoveredEdge = null;
        this.hoveredPort = null;
        this.isDraggingNodes = false;
        this.draggedNodeStartPositions.clear();
        this.hasMovedDraggedNodes = false;
        this.pendingSingleSelectNode = null;
        this.isSelectingBox = false;
        this.selectionBoxBaseNodeIds.clear();
        this.clearSelection();
        this.markRoutingDirty();
        this.callbacks.onTopologyChanged?.();
        this.callbacks.onStructureChanged?.();
        this.requestRender();

        return true;
    }

    public canConnectNodes(sourceNodeId: string, targetNodeId: string): { valid: boolean; reason?: string } {
        if (sourceNodeId === targetNodeId) {
            return {
                valid: false,
                reason: "Не можна з'єднати елемент із самим собою",
            };
        }

        const sourceVisualNode: VisualNode | undefined = this.nodesMap.get(sourceNodeId);
        const targetVisualNode: VisualNode | undefined = this.nodesMap.get(targetNodeId);

        if (!sourceVisualNode || !targetVisualNode) {
            return {
                valid: false,
                reason: "Вихідний або цільовий елемент не знайдено",
            };
        }

        if (sourceVisualNode.type === "Dispose") {
            return {
                valid: false,
                reason: "Вихід не може мати вихідних зв'язків",
            };
        }

        if (targetVisualNode.type === "Create") {
            return {
                valid: false,
                reason: "Джерело не може мати вхідних зв'язків",
            };
        }

        const alreadyExists: boolean = this.edges.some(
            (existingEdge: VisualEdge) =>
                existingEdge.sourceNodeId === sourceNodeId && existingEdge.targetNodeId === targetNodeId,
        );

        if (alreadyExists) {
            return {
                valid: false,
                reason: "Зв'язок між цими елементами вже існує",
            };
        }

        if (sourceVisualNode.type === "Queue") {
            if (targetVisualNode.type !== "Process") {
                return {
                    valid: false,
                    reason: "Черга може бути приєднана лише до блоку СМО (Пристрій)",
                };
            }

            const hasExistingDownstreamEdge: boolean = this.edges.some(
                (existingEdge: VisualEdge) => existingEdge.sourceNodeId === sourceNodeId,
            );

            if (hasExistingDownstreamEdge) {
                return {
                    valid: false,
                    reason: "Черга може бути приєднана лише до одного блоку СМО",
                };
            }
        }

        return { valid: true };
    }

    private resolveDirectionalEndpoints(draftPort: VisualPort, targetPort: VisualPort): DirectionalConnectionEndpoints {
        const isStartingFromOutput: boolean = draftPort.type === "out";

        return {
            sourceNodeId: isStartingFromOutput ? draftPort.nodeId : targetPort.nodeId,
            targetNodeId: isStartingFromOutput ? targetPort.nodeId : draftPort.nodeId,
            sourcePortId: isStartingFromOutput ? draftPort.id : targetPort.id,
            targetPortId: isStartingFromOutput ? targetPort.id : draftPort.id,
        };
    }

    private findRawSnapPortAtPoint(
        worldPoint: Point,
        targetPortType: "in" | "out",
        portSnapTolerance: number,
    ): VisualPort | null {
        for (const candidateNode of this.nodes) {
            const candidatePort: VisualPort | null = candidateNode.findPortAt(worldPoint, portSnapTolerance);

            if (candidatePort && candidatePort.type === targetPortType) {
                return candidatePort;
            }
        }

        for (let nodeIndex: number = this.nodes.length - 1; nodeIndex >= 0; nodeIndex--) {
            const candidateNode: VisualNode = this.nodes[nodeIndex];

            if (
                this.draftSourcePort &&
                candidateNode.id !== this.draftSourcePort.nodeId &&
                candidateNode.containsPoint(worldPoint)
            ) {
                const targetPort: VisualPort | undefined = candidateNode
                    .getPorts()
                    .find((port: VisualPort): boolean => port.type === targetPortType);

                if (targetPort) {
                    return targetPort;
                }
            }
        }

        return null;
    }

    public addEdge(edge: VisualEdge): boolean {
        const validationResult: { valid: boolean; reason?: string } = this.canConnectNodes(
            edge.sourceNodeId,
            edge.targetNodeId,
        );

        if (!validationResult.valid) {
            if (validationResult.reason) {
                this.callbacks.onConnectionRejected?.(validationResult.reason);
            }

            return false;
        }

        const sourceNode: VisualNode | undefined = this.nodesMap.get(edge.sourceNodeId);

        if (sourceNode?.type === "Queue") {
            edge.blocking = { mode: "NONE" };
        }

        this.edges.push(edge);
        this.selectEdge(edge);
        this.markRoutingDirty();
        this.callbacks.onTopologyChanged?.();
        this.callbacks.onStructureChanged?.();
        this.requestRender();

        return true;
    }

    public removeEdge(edgeId: string): void {
        const targetEdge: VisualEdge | undefined = this.edges.find(
            (visualEdge: VisualEdge) => visualEdge.id === edgeId,
        );

        if (targetEdge) {
            const sourceVisualNode: VisualNode | undefined = this.nodesMap.get(targetEdge.sourceNodeId);
            const targetVisualNode: VisualNode | undefined = this.nodesMap.get(targetEdge.targetNodeId);

            if (sourceVisualNode?.elementRef && targetVisualNode) {
                sourceVisualNode.elementRef.outgoingRoutes = sourceVisualNode.elementRef.outgoingRoutes.filter(
                    (route: RouteConnection) => {
                        const samePortPair: boolean =
                            route.sourcePortId === targetEdge.sourcePortId &&
                            route.targetPortId === targetEdge.targetPortId &&
                            route.targetElement.id === targetVisualNode.modelId;

                        return !samePortPair;
                    },
                );
            }
        }

        this.edges = this.edges.filter((visualEdge: VisualEdge) => visualEdge.id !== edgeId);
        this.particles = this.particles.filter(
            (activeParticle: VisualParticle): boolean => activeParticle.edgeId !== edgeId,
        );

        if (this.hoveredEdge && this.hoveredEdge.id === edgeId) {
            this.hoveredEdge = null;
        }

        if (this.selectedTarget?.type === "edge" && this.selectedTarget.edge.id === edgeId) {
            this.clearSelection();
        }

        this.markRoutingDirty();
        this.callbacks.onTopologyChanged?.();
        this.callbacks.onStructureChanged?.();
        this.requestRender();
    }

    public screenToWorld(screenPoint: Point): Point {
        return {
            x: (screenPoint.x - this.panX) / this.zoom,
            y: (screenPoint.y - this.panY) / this.zoom,
        };
    }

    public setAnimationSpeed(simulationSpeed: number): void {
        const clampedSpeed: number = Math.max(1, Math.min(50, Number.isFinite(simulationSpeed) ? simulationSpeed : 5));
        this.particleSpeedMultiplier = 0.65 + Math.pow(clampedSpeed, 0.62) * 0.5;
    }

    public getParticleSpeedMultiplier(): number {
        return this.particleSpeedMultiplier;
    }

    private pruneOrphanedParticles(): void {
        if (this.particles.length === 0) {
            return;
        }

        const activeEdgeIds: Set<string> = new Set<string>(
            this.edges.map((visualEdge: VisualEdge): string => visualEdge.id),
        );

        this.particles = this.particles.filter((activeParticle: VisualParticle): boolean =>
            activeEdgeIds.has(activeParticle.edgeId),
        );
    }

    public spawnParticle(sourceNodeId: string, targetNodeId: string, color: string = CANVAS_THEME.particle.fill): void {
        this.ensureRoutesUpToDate();

        const matchingEdge: VisualEdge | undefined = this.edges.find(
            (visualEdge: VisualEdge) =>
                visualEdge.sourceNodeId === sourceNodeId && visualEdge.targetNodeId === targetNodeId,
        );

        if (!matchingEdge) {
            return;
        }

        const routedPath: RoutedEdgePath | null = matchingEdge.getPath(this.nodesMap);

        if (!routedPath) {
            return;
        }

        const hasRecentParticleOnEdge: boolean = this.particles.some(
            (activeParticle: VisualParticle): boolean =>
                activeParticle.edgeId === matchingEdge.id &&
                activeParticle.progress < CanvasManager.MIN_PARTICLE_EDGE_SPACING,
        );

        if (hasRecentParticleOnEdge) {
            return;
        }

        if (this.particles.length >= CanvasManager.MAX_ACTIVE_PARTICLES) {
            return;
        }

        this.particles.push(new VisualParticle(routedPath, 0.03, color, matchingEdge.id));
    }

    private startRenderLoop(): void {
        const renderFrameCallback = (frameTimestampMs: number): void => {
            const frameScale: number = this.computeFrameScale(frameTimestampMs);
            this.updateSimulationParticles(frameScale);
            this.render();
            this.animationFrameId = requestAnimationFrame(renderFrameCallback);
        };

        this.animationFrameId = requestAnimationFrame(renderFrameCallback);
    }

    private computeFrameScale(frameTimestampMs: number): number {
        if (this.lastRenderFrameTimestampMs === null) {
            this.lastRenderFrameTimestampMs = frameTimestampMs;
            return 1.0;
        }

        const elapsedFrameMs: number = frameTimestampMs - this.lastRenderFrameTimestampMs;
        this.lastRenderFrameTimestampMs = frameTimestampMs;

        if (elapsedFrameMs <= 0) {
            return 1.0;
        }

        return Math.min(CanvasManager.MAX_FRAME_SCALE, elapsedFrameMs / CanvasManager.REFERENCE_FRAME_DURATION_MS);
    }

    public markRoutingDirty(): void {
        this.isRoutingDirty = true;
    }

    private ensureRoutesUpToDate(): void {
        if (!this.isRoutingDirty) {
            return;
        }

        EdgeRouter.routeAllEdges(this.edges, this.nodes, this.nodesMap);
        this.isRoutingDirty = false;
    }

    public requestRender(): void {
        this.markRoutingDirty();
    }

    private updateSimulationParticles(frameScale: number = 1.0): void {
        if (this.particles.length === 0) {
            return;
        }

        const combinedMultiplier: number = this.particleSpeedMultiplier * frameScale;

        for (let particleIndex: number = this.particles.length - 1; particleIndex >= 0; particleIndex--) {
            const activeParticle: VisualParticle = this.particles[particleIndex];
            activeParticle.update(combinedMultiplier);

            if (activeParticle.isFinished) {
                this.particles.splice(particleIndex, 1);
            }
        }
    }

    public render(): void {
        if (!this.ctx || !this.canvas) {
            return;
        }

        this.ensureRoutesUpToDate();

        const viewportWidth: number = this.canvas.clientWidth;
        const viewportHeight: number = this.canvas.clientHeight;
        const outgoingCountByNode: Map<string, number> = new Map<string, number>();

        for (const visualEdge of this.edges) {
            const previousCount: number = outgoingCountByNode.get(visualEdge.sourceNodeId) ?? 0;
            outgoingCountByNode.set(visualEdge.sourceNodeId, previousCount + 1);
        }

        this.ctx.save();

        this.ctx.fillStyle = CANVAS_THEME.background;
        this.ctx.fillRect(0, 0, viewportWidth, viewportHeight);

        this.ctx.translate(this.panX, this.panY);
        this.ctx.scale(this.zoom, this.zoom);

        this.renderGrid(viewportWidth, viewportHeight);

        for (const visualEdge of this.edges) {
            if (!visualEdge.isSelected && !visualEdge.isHovered) {
                visualEdge.render(
                    this.ctx,
                    this.nodesMap,
                    outgoingCountByNode.get(visualEdge.sourceNodeId) ?? 0,
                    false,
                );
            }
        }

        for (const visualEdge of this.edges) {
            if (visualEdge.isSelected || visualEdge.isHovered) {
                visualEdge.render(
                    this.ctx,
                    this.nodesMap,
                    outgoingCountByNode.get(visualEdge.sourceNodeId) ?? 0,
                    false,
                );
            }
        }

        for (const visualEdge of this.edges) {
            if (!visualEdge.isSelected && !visualEdge.isHovered) {
                visualEdge.renderBadgeLayer(
                    this.ctx,
                    this.nodesMap,
                    outgoingCountByNode.get(visualEdge.sourceNodeId) ?? 0,
                );
            }
        }

        for (const visualEdge of this.edges) {
            if (visualEdge.isSelected || visualEdge.isHovered) {
                visualEdge.renderBadgeLayer(
                    this.ctx,
                    this.nodesMap,
                    outgoingCountByNode.get(visualEdge.sourceNodeId) ?? 0,
                );
            }
        }

        if (this.isDraftingEdge && this.draftSourcePort) {
            this.renderDraftingCable();
        }

        const queueConnectedProcessIds: Set<string> = new Set<string>();

        for (const visualEdge of this.edges) {
            const sourceVisualNode: VisualNode | undefined = this.nodesMap.get(visualEdge.sourceNodeId);

            if (sourceVisualNode?.type === "Queue") {
                queueConnectedProcessIds.add(visualEdge.targetNodeId);
            }
        }

        for (const visualNode of this.nodes) {
            visualNode.render(this.ctx, queueConnectedProcessIds.has(visualNode.id));
        }

        this.renderPortHighlights();

        for (const activeParticle of this.particles) {
            activeParticle.render(this.ctx);
        }

        if (this.isSelectingBox) {
            this.renderSelectionBox();
        }

        this.ctx.restore();
    }

    private renderGrid(viewportWidth: number, viewportHeight: number): void {
        const minorGridStep: number = 25;
        const majorGridStep: number = 100;

        const topLeftWorld: Point = this.screenToWorld({ x: 0, y: 0 });
        const bottomRightWorld: Point = this.screenToWorld({ x: viewportWidth, y: viewportHeight });

        const startX: number = Math.floor(topLeftWorld.x / minorGridStep) * minorGridStep;
        const endX: number = Math.ceil(bottomRightWorld.x / minorGridStep) * minorGridStep;
        const startY: number = Math.floor(topLeftWorld.y / minorGridStep) * minorGridStep;
        const endY: number = Math.ceil(bottomRightWorld.y / minorGridStep) * minorGridStep;

        this.ctx.save();

        this.ctx.strokeStyle = CANVAS_THEME.gridMinor;
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();

        for (let gridX: number = startX; gridX <= endX; gridX += minorGridStep) {
            if (gridX % majorGridStep === 0) {
                continue;
            }

            this.ctx.moveTo(gridX, startY);
            this.ctx.lineTo(gridX, endY);
        }

        for (let gridY: number = startY; gridY <= endY; gridY += minorGridStep) {
            if (gridY % majorGridStep === 0) {
                continue;
            }

            this.ctx.moveTo(startX, gridY);
            this.ctx.lineTo(endX, gridY);
        }

        this.ctx.stroke();

        this.ctx.strokeStyle = CANVAS_THEME.gridMajor;
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();

        for (
            let majorX: number = Math.floor(topLeftWorld.x / majorGridStep) * majorGridStep;
            majorX <= endX;
            majorX += majorGridStep
        ) {
            this.ctx.moveTo(majorX, startY);
            this.ctx.lineTo(majorX, endY);
        }

        for (
            let majorY: number = Math.floor(topLeftWorld.y / majorGridStep) * majorGridStep;
            majorY <= endY;
            majorY += majorGridStep
        ) {
            this.ctx.moveTo(startX, majorY);
            this.ctx.lineTo(endX, majorY);
        }

        this.ctx.stroke();

        this.ctx.restore();
    }

    private renderDraftingCable(): void {
        if (!this.draftSourcePort) {
            return;
        }

        const startPoint: Point = { x: this.draftSourcePort.x, y: this.draftSourcePort.y };
        const endPoint: Point = this.candidateTargetPort
            ? { x: this.candidateTargetPort.x, y: this.candidateTargetPort.y }
            : this.draftCurrentPoint;
        const targetPortType: "in" | "out" | "free" = this.candidateTargetPort ? this.candidateTargetPort.type : "free";

        const previewPath: RoutedEdgePath = EdgeRouter.routePreviewEdge(
            startPoint,
            endPoint,
            this.draftSourcePort.type,
            targetPortType,
            this.draftSourcePort.nodeId,
            this.candidateTargetPort ? this.candidateTargetPort.nodeId : null,
            this.nodes,
        );

        this.ctx.save();
        previewPath.traceOnCanvas(this.ctx);

        this.ctx.strokeStyle = CANVAS_THEME.cable.draftingStroke;
        this.ctx.lineWidth = 2.5;
        this.ctx.lineJoin = "round";
        this.ctx.lineCap = "round";
        this.ctx.setLineDash([6, 4]);
        this.ctx.stroke();
        this.ctx.restore();
    }

    private renderSelectionBox(): void {
        const rectLeft: number = Math.min(this.selectionBoxStartWorld.x, this.selectionBoxCurrentWorld.x);
        const rectTop: number = Math.min(this.selectionBoxStartWorld.y, this.selectionBoxCurrentWorld.y);
        const rectWidth: number = Math.abs(this.selectionBoxCurrentWorld.x - this.selectionBoxStartWorld.x);
        const rectHeight: number = Math.abs(this.selectionBoxCurrentWorld.y - this.selectionBoxStartWorld.y);

        if (rectWidth < 2 && rectHeight < 2) {
            return;
        }

        const scaledZoom: number = Math.max(0.2, this.zoom);

        this.ctx.save();
        this.ctx.fillStyle = "rgba(78, 136, 199, 0.14)";
        this.ctx.strokeStyle = CANVAS_THEME.node.borderSelected;
        this.ctx.lineWidth = 1.2 / scaledZoom;
        this.ctx.setLineDash([5 / scaledZoom, 3 / scaledZoom]);
        this.ctx.fillRect(rectLeft, rectTop, rectWidth, rectHeight);
        this.ctx.strokeRect(rectLeft, rectTop, rectWidth, rectHeight);
        this.ctx.restore();
    }

    private renderPortHighlights(): void {
        const activePort: VisualPort | null = this.candidateTargetPort || this.hoveredPort;

        if (!activePort) {
            return;
        }

        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.arc(activePort.x, activePort.y, CANVAS_THEME.port.radius + 4, 0, Math.PI * 2);
        this.ctx.strokeStyle = CANVAS_THEME.port.hoverRing;
        this.ctx.lineWidth = 3;
        this.ctx.stroke();
        this.ctx.restore();
    }

    private attachEventListeners(): void {
        this.boundMouseDown = this.onMouseDown.bind(this);
        this.boundMouseMove = this.onMouseMove.bind(this);
        this.boundMouseUp = this.onMouseUp.bind(this);
        this.boundWheel = this.onWheel.bind(this);
        this.boundContextMenu = (contextMenuEvent: MouseEvent): void => {
            contextMenuEvent.preventDefault();
        };

        this.canvas.addEventListener("mousedown", this.boundMouseDown);
        window.addEventListener("mousemove", this.boundMouseMove);
        window.addEventListener("mouseup", this.boundMouseUp);
        this.canvas.addEventListener("wheel", this.boundWheel, { passive: false });
        this.canvas.addEventListener("contextmenu", this.boundContextMenu);
    }

    private getZoomAdjustedTolerance(screenPixelTolerance: number): number {
        return screenPixelTolerance / Math.max(0.2, this.zoom);
    }

    private onMouseDown(mouseEvent: MouseEvent): void {
        const screenPoint: Point = this.getEventScreenPoint(mouseEvent);
        const worldPoint: Point = this.screenToWorld(screenPoint);

        if (mouseEvent.button === 1 || mouseEvent.button === 2 || (mouseEvent.button === 0 && mouseEvent.altKey)) {
            this.isPanning = true;
            this.panStartScreen = screenPoint;
            this.panStartOffset = { x: this.panX, y: this.panY };
            this.canvas.style.cursor = "grabbing";
            return;
        }

        if (mouseEvent.button !== 0) {
            return;
        }

        const portClickTolerance: number = this.getZoomAdjustedTolerance(12);

        for (let nodeIndex: number = this.nodes.length - 1; nodeIndex >= 0; nodeIndex--) {
            const candidateNode: VisualNode = this.nodes[nodeIndex];
            const foundPort: VisualPort | null = candidateNode.findPortAt(worldPoint, portClickTolerance);

            if (foundPort) {
                this.isDraftingEdge = true;
                this.draftSourcePort = foundPort;
                this.draftCurrentPoint = worldPoint;
                this.candidateTargetPort = null;
                return;
            }
        }

        const isMultiSelectModifierPressed: boolean = mouseEvent.shiftKey || mouseEvent.ctrlKey || mouseEvent.metaKey;

        for (let nodeIndex: number = this.nodes.length - 1; nodeIndex >= 0; nodeIndex--) {
            const candidateNode: VisualNode = this.nodes[nodeIndex];

            if (candidateNode.containsPoint(worldPoint)) {
                if (isMultiSelectModifierPressed) {
                    this.toggleNodeSelection(candidateNode);
                    return;
                }

                const selectedNodesBeforeClick: VisualNode[] = this.getSelectedNodes();

                if (candidateNode.isSelected && selectedNodesBeforeClick.length > 1) {
                    this.pendingSingleSelectNode = candidateNode;
                } else {
                    this.pendingSingleSelectNode = null;
                    this.selectNode(candidateNode);
                }

                this.beginDraggingSelectedNodes(worldPoint);
                return;
            }
        }

        this.ensureRoutesUpToDate();

        const edgeHitTolerance: number = this.getZoomAdjustedTolerance(9);

        for (const candidateEdge of this.edges) {
            if (candidateEdge.isHit(worldPoint, this.nodesMap, edgeHitTolerance)) {
                this.selectEdge(candidateEdge);
                return;
            }
        }

        this.isSelectingBox = true;
        this.isAdditiveBoxSelection = isMultiSelectModifierPressed;
        this.selectionBoxStartWorld = worldPoint;
        this.selectionBoxCurrentWorld = worldPoint;
        this.selectionBoxBaseNodeIds.clear();

        if (this.isAdditiveBoxSelection) {
            for (const visualEdge of this.edges) {
                visualEdge.isSelected = false;
            }

            for (const selectedNode of this.getSelectedNodes()) {
                this.selectionBoxBaseNodeIds.add(selectedNode.id);
            }
        } else {
            this.clearSelection();
        }
    }

    private beginDraggingSelectedNodes(anchorWorldPoint: Point): void {
        this.isDraggingNodes = true;
        this.dragAnchorWorldPoint = anchorWorldPoint;
        this.hasMovedDraggedNodes = false;
        this.draggedNodeStartPositions.clear();

        for (const selectedNode of this.getSelectedNodes()) {
            this.draggedNodeStartPositions.set(selectedNode.id, {
                x: selectedNode.x,
                y: selectedNode.y,
            });
        }
    }

    private updateBoxSelectionPreview(): void {
        const boxLeft: number = Math.min(this.selectionBoxStartWorld.x, this.selectionBoxCurrentWorld.x);
        const boxRight: number = Math.max(this.selectionBoxStartWorld.x, this.selectionBoxCurrentWorld.x);
        const boxTop: number = Math.min(this.selectionBoxStartWorld.y, this.selectionBoxCurrentWorld.y);
        const boxBottom: number = Math.max(this.selectionBoxStartWorld.y, this.selectionBoxCurrentWorld.y);

        for (const visualNode of this.nodes) {
            const intersectsBox: boolean =
                visualNode.x + visualNode.width >= boxLeft &&
                visualNode.x <= boxRight &&
                visualNode.y + visualNode.height >= boxTop &&
                visualNode.y <= boxBottom;

            visualNode.isSelected = intersectsBox || this.selectionBoxBaseNodeIds.has(visualNode.id);
        }
    }

    private onMouseMove(mouseEvent: MouseEvent): void {
        const screenPoint: Point = this.getEventScreenPoint(mouseEvent);
        const worldPoint: Point = this.screenToWorld(screenPoint);

        if (this.isPanning) {
            const deltaX: number = screenPoint.x - this.panStartScreen.x;
            const deltaY: number = screenPoint.y - this.panStartScreen.y;
            this.panX = this.panStartOffset.x + deltaX;
            this.panY = this.panStartOffset.y + deltaY;
            return;
        }

        if (this.isSelectingBox) {
            this.selectionBoxCurrentWorld = worldPoint;
            this.updateBoxSelectionPreview();
            return;
        }

        if (this.isDraggingNodes && this.draggedNodeStartPositions.size > 0) {
            const deltaX: number = worldPoint.x - this.dragAnchorWorldPoint.x;
            const deltaY: number = worldPoint.y - this.dragAnchorWorldPoint.y;

            if (Math.hypot(deltaX, deltaY) > 1) {
                this.hasMovedDraggedNodes = true;
            }

            for (const [draggedNodeId, startPosition] of this.draggedNodeStartPositions.entries()) {
                const targetNode: VisualNode | undefined = this.nodesMap.get(draggedNodeId);

                if (targetNode) {
                    targetNode.x = startPosition.x + deltaX;
                    targetNode.y = startPosition.y + deltaY;
                }
            }

            this.markRoutingDirty();
            return;
        }

        if (this.isDraftingEdge && this.draftSourcePort) {
            this.draftCurrentPoint = worldPoint;

            const targetPortType: "in" | "out" = this.draftSourcePort.type === "out" ? "in" : "out";
            const portSnapTolerance: number = this.getZoomAdjustedTolerance(18);
            const rawSnapPort: VisualPort | null = this.findRawSnapPortAtPoint(
                worldPoint,
                targetPortType,
                portSnapTolerance,
            );

            if (rawSnapPort) {
                const endpoints: DirectionalConnectionEndpoints = this.resolveDirectionalEndpoints(
                    this.draftSourcePort,
                    rawSnapPort,
                );
                const validationResult: { valid: boolean; reason?: string } = this.canConnectNodes(
                    endpoints.sourceNodeId,
                    endpoints.targetNodeId,
                );

                this.candidateTargetPort = validationResult.valid ? rawSnapPort : null;
            } else {
                this.candidateTargetPort = null;
            }

            return;
        }

        this.updateHoverStates(worldPoint);
    }

    private onMouseUp(): void {
        if (this.isPanning) {
            this.isPanning = false;
            this.canvas.style.cursor = "default";
        }

        if (this.isSelectingBox) {
            const selectionSpan: number = Math.hypot(
                this.selectionBoxCurrentWorld.x - this.selectionBoxStartWorld.x,
                this.selectionBoxCurrentWorld.y - this.selectionBoxStartWorld.y,
            );

            this.isSelectingBox = false;

            if (selectionSpan >= 4) {
                this.updateBoxSelectionPreview();
                this.syncSelectionTargetFromVisuals();
            } else if (!this.isAdditiveBoxSelection) {
                this.clearSelection();
            }

            this.selectionBoxBaseNodeIds.clear();
        }

        if (this.isDraggingNodes) {
            const didMoveAnyNode: boolean = this.hasMovedDraggedNodes;
            const collapseTargetNode: VisualNode | null = this.pendingSingleSelectNode;

            this.isDraggingNodes = false;
            this.draggedNodeStartPositions.clear();
            this.hasMovedDraggedNodes = false;
            this.pendingSingleSelectNode = null;

            if (!didMoveAnyNode && collapseTargetNode) {
                this.selectNode(collapseTargetNode);
            } else if (didMoveAnyNode) {
                this.callbacks.onTopologyChanged?.();
            }
        }

        if (this.isDraftingEdge && this.draftSourcePort) {
            if (this.candidateTargetPort) {
                const endpoints: DirectionalConnectionEndpoints = this.resolveDirectionalEndpoints(
                    this.draftSourcePort,
                    this.candidateTargetPort,
                );

                const createdEdge: VisualEdge = new VisualEdge(
                    `edge-${Date.now()}-${++CanvasManager.edgeSequence}`,
                    endpoints.sourceNodeId,
                    endpoints.targetNodeId,
                    endpoints.sourcePortId,
                    endpoints.targetPortId,
                    1.0,
                );

                if (this.addEdge(createdEdge)) {
                    this.callbacks.onPortConnected?.(
                        endpoints.sourceNodeId,
                        endpoints.sourcePortId,
                        endpoints.targetNodeId,
                        endpoints.targetPortId,
                    );
                }
            } else {
                const targetPortType: "in" | "out" = this.draftSourcePort.type === "out" ? "in" : "out";
                const portSnapTolerance: number = this.getZoomAdjustedTolerance(18);
                const rawHoveredPort: VisualPort | null = this.findRawSnapPortAtPoint(
                    this.draftCurrentPoint,
                    targetPortType,
                    portSnapTolerance,
                );

                if (rawHoveredPort) {
                    const endpoints: DirectionalConnectionEndpoints = this.resolveDirectionalEndpoints(
                        this.draftSourcePort,
                        rawHoveredPort,
                    );
                    const validationResult: { valid: boolean; reason?: string } = this.canConnectNodes(
                        endpoints.sourceNodeId,
                        endpoints.targetNodeId,
                    );

                    if (!validationResult.valid && validationResult.reason) {
                        this.callbacks.onConnectionRejected?.(validationResult.reason);
                    }
                }
            }

            this.isDraftingEdge = false;
            this.draftSourcePort = null;
            this.candidateTargetPort = null;
        }
    }

    private onWheel(wheelEvent: WheelEvent): void {
        wheelEvent.preventDefault();

        const zoomStepFactor: number = 1.1;
        const screenPoint: Point = this.getEventScreenPoint(wheelEvent);
        const worldPointBeforeZoom: Point = this.screenToWorld(screenPoint);

        if (wheelEvent.deltaY < 0) {
            this.zoom = Math.min(3.0, this.zoom * zoomStepFactor);
        } else {
            this.zoom = Math.max(0.2, this.zoom / zoomStepFactor);
        }

        this.panX = screenPoint.x - worldPointBeforeZoom.x * this.zoom;
        this.panY = screenPoint.y - worldPointBeforeZoom.y * this.zoom;
        this.callbacks.onZoomChanged?.(this.zoom);
    }

    private updateHoverStates(worldPoint: Point): void {
        const portHoverTolerance: number = this.getZoomAdjustedTolerance(12);
        let hoveredPortResult: VisualPort | null = null;

        for (let nodeIndex: number = this.nodes.length - 1; nodeIndex >= 0; nodeIndex--) {
            const candidatePort: VisualPort | null = this.nodes[nodeIndex].findPortAt(worldPoint, portHoverTolerance);

            if (candidatePort) {
                hoveredPortResult = candidatePort;
                break;
            }
        }

        this.hoveredPort = hoveredPortResult;

        let hoveredNodeResult: VisualNode | null = null;

        for (let nodeIndex: number = this.nodes.length - 1; nodeIndex >= 0; nodeIndex--) {
            if (this.nodes[nodeIndex].containsPoint(worldPoint)) {
                hoveredNodeResult = this.nodes[nodeIndex];
                break;
            }
        }

        if (this.hoveredNode !== hoveredNodeResult) {
            if (this.hoveredNode) {
                this.hoveredNode.isHovered = false;
            }

            if (hoveredNodeResult) {
                hoveredNodeResult.isHovered = true;
            }

            this.hoveredNode = hoveredNodeResult;
        }

        let hoveredEdgeResult: VisualEdge | null = null;

        if (!hoveredNodeResult) {
            this.ensureRoutesUpToDate();
            const edgeHoverTolerance: number = this.getZoomAdjustedTolerance(9);

            for (const candidateEdge of this.edges) {
                if (candidateEdge.isHit(worldPoint, this.nodesMap, edgeHoverTolerance)) {
                    hoveredEdgeResult = candidateEdge;
                    break;
                }
            }
        }

        if (this.hoveredEdge !== hoveredEdgeResult) {
            if (this.hoveredEdge) {
                this.hoveredEdge.isHovered = false;
            }

            if (hoveredEdgeResult) {
                hoveredEdgeResult.isHovered = true;
            }

            this.hoveredEdge = hoveredEdgeResult;
        }

        if (this.hoveredPort) {
            this.canvas.style.cursor = "crosshair";
        } else if (this.hoveredNode) {
            this.canvas.style.cursor = "move";
        } else if (this.hoveredEdge) {
            this.canvas.style.cursor = "pointer";
        } else {
            this.canvas.style.cursor = "default";
        }
    }

    public getSelectedNodes(): VisualNode[] {
        return this.nodes.filter((visualNode: VisualNode): boolean => visualNode.isSelected);
    }

    public selectNode(node: VisualNode): void {
        this.clearSelectionVisuals();
        node.isSelected = true;
        this.selectedTarget = { type: "node", node };
        this.callbacks.onSelectionChanged?.(this.selectedTarget);
    }

    public selectNodes(targetNodes: VisualNode[]): void {
        this.clearSelectionVisuals();

        const targetIdsSet: Set<string> = new Set<string>(
            targetNodes.map((visualNode: VisualNode): string => visualNode.id),
        );

        for (const visualNode of this.nodes) {
            if (targetIdsSet.has(visualNode.id)) {
                visualNode.isSelected = true;
            }
        }

        this.syncSelectionTargetFromVisuals();
    }

    public toggleNodeSelection(node: VisualNode): void {
        for (const visualEdge of this.edges) {
            visualEdge.isSelected = false;
        }

        node.isSelected = !node.isSelected;
        this.syncSelectionTargetFromVisuals();
    }

    public selectAllNodes(): void {
        this.clearSelectionVisuals();

        for (const visualNode of this.nodes) {
            visualNode.isSelected = true;
        }

        this.syncSelectionTargetFromVisuals();
    }

    public moveSelectedNodesBy(deltaX: number, deltaY: number): boolean {
        const selectedNodes: VisualNode[] = this.getSelectedNodes();

        if (selectedNodes.length === 0) {
            return false;
        }

        for (const selectedNode of selectedNodes) {
            selectedNode.x += deltaX;
            selectedNode.y += deltaY;
        }

        this.markRoutingDirty();
        this.callbacks.onTopologyChanged?.();

        return true;
    }

    private syncSelectionTargetFromVisuals(): void {
        const selectedNodes: VisualNode[] = this.getSelectedNodes();

        if (selectedNodes.length === 0) {
            this.selectedTarget = null;
        } else if (selectedNodes.length === 1) {
            this.selectedTarget = { type: "node", node: selectedNodes[0] };
        } else {
            this.selectedTarget = { type: "nodes", nodes: selectedNodes };
        }

        this.callbacks.onSelectionChanged?.(this.selectedTarget);
    }

    public selectEdge(edge: VisualEdge): void {
        this.clearSelectionVisuals();
        edge.isSelected = true;
        this.selectedTarget = { type: "edge", edge };
        this.callbacks.onSelectionChanged?.(this.selectedTarget);
    }

    public clearSelection(): void {
        this.clearSelectionVisuals();
        this.selectedTarget = null;
        this.callbacks.onSelectionChanged?.(null);
    }

    public getViewportCenterWorldPoint(): Point {
        const clientWidth: number = this.canvas ? this.canvas.clientWidth : 800;
        const clientHeight: number = this.canvas ? this.canvas.clientHeight : 600;

        return this.screenToWorld({
            x: clientWidth / 2,
            y: clientHeight / 2,
        });
    }

    private clearSelectionVisuals(): void {
        for (const visualNode of this.nodes) {
            visualNode.isSelected = false;
        }

        for (const visualEdge of this.edges) {
            visualEdge.isSelected = false;
        }
    }

    public zoomAroundCenter(factor: number): void {
        if (!this.canvas) {
            return;
        }

        const viewportWidth: number = this.canvas.clientWidth || 800;
        const viewportHeight: number = this.canvas.clientHeight || 600;
        const centerScreenPoint: Point = { x: viewportWidth / 2, y: viewportHeight / 2 };
        const worldPointBeforeZoom: Point = this.screenToWorld(centerScreenPoint);

        this.zoom = Math.min(3.0, Math.max(0.2, this.zoom * factor));
        this.panX = centerScreenPoint.x - worldPointBeforeZoom.x * this.zoom;
        this.panY = centerScreenPoint.y - worldPointBeforeZoom.y * this.zoom;
        this.callbacks.onZoomChanged?.(this.zoom);
    }

    public resetView(): void {
        this.zoom = 1.0;
        this.panX = 0;
        this.panY = 0;
        this.callbacks.onZoomChanged?.(this.zoom);
    }

    public fitToScreen(): void {
        if (!this.canvas || !this.canvas.clientWidth || !this.canvas.clientHeight) {
            return;
        }

        if (this.nodes.length === 0) {
            this.resetView();
            return;
        }

        let minimumX: number = Infinity;
        let minimumY: number = Infinity;
        let maximumX: number = -Infinity;
        let maximumY: number = -Infinity;

        for (const visualNode of this.nodes) {
            minimumX = Math.min(minimumX, visualNode.x);
            minimumY = Math.min(minimumY, visualNode.y);
            maximumX = Math.max(maximumX, visualNode.x + visualNode.width);
            maximumY = Math.max(maximumY, visualNode.y + visualNode.height);
        }

        const paddingSize: number = 60;
        const contentWidth: number = Math.max(100, maximumX - minimumX + paddingSize * 2);
        const contentHeight: number = Math.max(100, maximumY - minimumY + paddingSize * 2);

        const viewportWidth: number = this.canvas.clientWidth;
        const viewportHeight: number = this.canvas.clientHeight;

        this.zoom = Math.max(0.2, Math.min(viewportWidth / contentWidth, viewportHeight / contentHeight, 1.5));
        this.panX = (viewportWidth - contentWidth * this.zoom) / 2 - (minimumX - paddingSize) * this.zoom;
        this.panY = (viewportHeight - contentHeight * this.zoom) / 2 - (minimumY - paddingSize) * this.zoom;
        this.callbacks.onZoomChanged?.(this.zoom);
    }

    private getEventScreenPoint(mouseEvent: MouseEvent): Point {
        const boundingRect: DOMRect = this.canvas.getBoundingClientRect();

        return {
            x: mouseEvent.clientX - boundingRect.left,
            y: mouseEvent.clientY - boundingRect.top,
        };
    }
}
