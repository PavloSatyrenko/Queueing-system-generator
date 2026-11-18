import { Point, GeometryUtils } from "../geometry/point";
import { EdgeRouter, RoutedEdgePath } from "../geometry/edge-router";
import { CANVAS_THEME } from "./canvas-theme";
import { VisualNode, VisualPort } from "./visual-node";
import { BlockingComparisonOperator, BlockingConditionMode } from "../../core/elements/route-blocking";
import { RouteConnection } from "../../core/elements/element.base";

export interface VisualRouteBlockingConfig {
    mode: BlockingConditionMode;
    targetNodeId?: string;
    operator?: BlockingComparisonOperator;
    threshold?: number;
    useTargetMaxQueue?: boolean;
    expression?: string;
}

export class VisualEdge {
    public id: string;
    public sourceNodeId: string;
    public targetNodeId: string;
    public sourcePortId: string;
    public targetPortId: string;

    public probability: number = 1.0;
    public priority: number = 1;
    public inputEntitiesCount: number = 1;
    public outputEntitiesCount: number = 1;
    public mutateTypeId?: number;
    public blocking: VisualRouteBlockingConfig = { mode: "NONE" };

    public isSelected: boolean = false;
    public isHovered: boolean = false;

    private cachedPath: RoutedEdgePath | null = null;

    public constructor(
        id: string,
        sourceNodeId: string,
        targetNodeId: string,
        sourcePortId: string = "out-0",
        targetPortId: string = "in-0",
        probability: number = 1.0,
        priority: number = 1,
        outputEntitiesCount: number = 1,
        blocking?: VisualRouteBlockingConfig,
        inputEntitiesCount: number = 1,
    ) {
        this.id = id;
        this.sourceNodeId = sourceNodeId;
        this.targetNodeId = targetNodeId;
        this.sourcePortId = sourcePortId;
        this.targetPortId = targetPortId;
        this.probability = probability;
        this.priority = priority;
        this.inputEntitiesCount = Math.max(1, Math.floor(Number(inputEntitiesCount) || 1));
        this.outputEntitiesCount = Math.max(1, Math.floor(Number(outputEntitiesCount) || 1));

        if (blocking) {
            this.blocking = { ...blocking };
        }
    }

    public setRoutedPath(routedPath: RoutedEdgePath | null): void {
        this.cachedPath = routedPath;
    }

    public getPath(nodesMap: Map<string, VisualNode>): RoutedEdgePath | null {
        if (this.cachedPath) {
            return this.cachedPath;
        }

        const sourceNode: VisualNode | undefined = nodesMap.get(this.sourceNodeId);
        const targetNode: VisualNode | undefined = nodesMap.get(this.targetNodeId);

        if (!sourceNode || !targetNode) {
            return null;
        }

        const sourcePort: VisualPort | undefined = sourceNode.getPort(this.sourcePortId);
        const targetPort: VisualPort | undefined = targetNode.getPort(this.targetPortId);

        const startPoint: Point = sourcePort
            ? { x: sourcePort.x, y: sourcePort.y }
            : { x: sourceNode.x + sourceNode.width, y: sourceNode.y + sourceNode.height / 2 };
        const endPoint: Point = targetPort
            ? { x: targetPort.x, y: targetPort.y }
            : { x: targetNode.x, y: targetNode.y + targetNode.height / 2 };

        return EdgeRouter.routePreviewEdge(
            startPoint,
            endPoint,
            "out",
            "in",
            sourceNode.id,
            targetNode.id,
            Array.from(nodesMap.values()),
        );
    }

    public isHit(point: Point, nodesMap: Map<string, VisualNode>, tolerance: number = 9): boolean {
        const routedPath: RoutedEdgePath | null = this.getPath(nodesMap);

        if (!routedPath) {
            return false;
        }

        return routedPath.distanceToPoint(point) <= tolerance;
    }

    public isQueueToProcessConnection(nodesMap: Map<string, VisualNode>): boolean {
        const sourceNode: VisualNode | undefined = nodesMap.get(this.sourceNodeId);
        const targetNode: VisualNode | undefined = nodesMap.get(this.targetNodeId);

        return sourceNode?.type === "Queue" && targetNode?.type === "Process";
    }

    private getMatchingDomainRoute(nodesMap: Map<string, VisualNode>): RouteConnection | undefined {
        const sourceNode: VisualNode | undefined = nodesMap.get(this.sourceNodeId);
        const targetNode: VisualNode | undefined = nodesMap.get(this.targetNodeId);

        if (!sourceNode?.elementRef || !targetNode?.elementRef) {
            return undefined;
        }

        return (
            sourceNode.elementRef.outgoingRoutes.find(
                (route: RouteConnection) =>
                    route.targetElement.id === targetNode.elementRef?.id &&
                    route.sourcePortId === this.sourcePortId &&
                    route.targetPortId === this.targetPortId,
            ) ??
            sourceNode.elementRef.outgoingRoutes.find(
                (route: RouteConnection) => route.targetElement.id === targetNode.elementRef?.id,
            )
        );
    }

    public getAccumulatedGroupCount(nodesMap: Map<string, VisualNode>): number {
        if (this.inputEntitiesCount <= 1) {
            return 0;
        }

        const matchingRoute: RouteConnection | undefined = this.getMatchingDomainRoute(nodesMap);

        return matchingRoute?.accumulatedTransactions?.length ?? 0;
    }

    public hasNumericArcParameter(nodesMap?: Map<string, VisualNode>): boolean {
        if (nodesMap && this.isQueueToProcessConnection(nodesMap)) {
            return false;
        }

        return this.inputEntitiesCount > 1 || this.outputEntitiesCount > 1;
    }

    private isCurrentlyBlocked(nodesMap: Map<string, VisualNode>): boolean {
        if (!this.blocking || this.blocking.mode === "NONE") {
            return false;
        }

        const sourceNode: VisualNode | undefined = nodesMap.get(this.sourceNodeId);

        if (sourceNode?.type === "Queue") {
            return false;
        }

        const matchingRoute: RouteConnection | undefined = this.getMatchingDomainRoute(nodesMap);

        if (!sourceNode?.elementRef || !matchingRoute) {
            return false;
        }

        return sourceNode.elementRef.isRouteBlocked(matchingRoute);
    }

    private getBlockingBadgeLabel(nodesMap: Map<string, VisualNode>): string {
        const sourceNode: VisualNode | undefined = nodesMap.get(this.sourceNodeId);

        if (sourceNode?.type === "Queue" || !this.blocking || this.blocking.mode === "NONE") {
            return "";
        }

        if (this.blocking.mode === "TARGET_FULL") {
            return "B:full";
        }

        if (this.blocking.mode === "QUEUE_COMPARE") {
            const targetReferenceId: string = this.blocking.targetNodeId || this.targetNodeId;
            const referenceNode: VisualNode | undefined = nodesMap.get(targetReferenceId);
            const nodeShortName: string = referenceNode ? referenceNode.name.slice(0, 8) : "Q";
            const operatorLabel: string = this.blocking.operator ?? "<";
            const thresholdLabel: string = this.blocking.useTargetMaxQueue
                ? "max"
                : String(this.blocking.threshold ?? 0);

            return `B:Q(${nodeShortName})${operatorLabel}${thresholdLabel}`;
        }

        if (this.blocking.mode === "CHANNEL_COMPARE") {
            const targetReferenceId: string = this.blocking.targetNodeId || this.targetNodeId;
            const referenceNode: VisualNode | undefined = nodesMap.get(targetReferenceId);
            const nodeShortName: string = referenceNode ? referenceNode.name.slice(0, 8) : "S";
            const operatorLabel: string = this.blocking.operator ?? ">=";
            const thresholdLabel: string = this.blocking.useTargetMaxQueue ? "m" : String(this.blocking.threshold ?? 1);

            return `B:K(${nodeShortName})${operatorLabel}${thresholdLabel}`;
        }

        if (this.blocking.mode === "ENTITY_TYPE") {
            const operatorLabel: string = this.blocking.operator ?? "!=";
            const thresholdLabel: string = String(this.blocking.threshold ?? 1);

            return `B:type${operatorLabel}${thresholdLabel}`;
        }

        if (this.blocking.mode === "EXPRESSION") {
            const rawExpression: string = (this.blocking.expression ?? "").trim();

            if (rawExpression.length === 0) {
                return "B:expr";
            }

            const truncatedExpression: string =
                rawExpression.length > 14 ? `${rawExpression.slice(0, 14)}…` : rawExpression;

            return `B:${truncatedExpression}`;
        }

        return "";
    }

    public render(
        canvasContext: CanvasRenderingContext2D,
        nodesMap: Map<string, VisualNode>,
        sourceOutgoingEdgesCount?: number,
        includeBadge: boolean = true,
    ): void {
        const routedPath: RoutedEdgePath | null = this.getPath(nodesMap);

        if (!routedPath) {
            return;
        }

        const routeIsBlocked: boolean = this.isCurrentlyBlocked(nodesMap);

        canvasContext.save();

        routedPath.traceOnCanvas(canvasContext);

        if (routeIsBlocked) {
            canvasContext.setLineDash([6, 4]);
        }

        if (this.isSelected) {
            canvasContext.strokeStyle = CANVAS_THEME.cable.selectedStroke;
            canvasContext.lineWidth = CANVAS_THEME.cable.selectedLineWidth;
        } else if (this.isHovered) {
            canvasContext.strokeStyle = CANVAS_THEME.node.borderHover;
            canvasContext.lineWidth = CANVAS_THEME.cable.selectedLineWidth;
        } else if (routeIsBlocked) {
            canvasContext.strokeStyle = CANVAS_THEME.states.blocked;
            canvasContext.lineWidth = CANVAS_THEME.cable.lineWidth;
        } else {
            canvasContext.strokeStyle = CANVAS_THEME.cable.defaultStroke;
            canvasContext.lineWidth = CANVAS_THEME.cable.lineWidth;
        }

        canvasContext.shadowBlur = 0;
        canvasContext.lineJoin = "round";
        canvasContext.lineCap = "round";
        canvasContext.stroke();
        canvasContext.setLineDash([]);

        canvasContext.shadowBlur = 0;

        const isQueueToProcessSegment: boolean = this.isQueueToProcessConnection(nodesMap);

        if (!isQueueToProcessSegment) {
            if (this.hasNumericArcParameter(nodesMap)) {
                this.renderNumericParameterSlash(canvasContext, routedPath, routeIsBlocked);
            }

            this.renderArrowhead(canvasContext, routedPath, routeIsBlocked);
        }

        if (includeBadge) {
            this.renderBadge(canvasContext, routedPath, nodesMap, sourceOutgoingEdgesCount, routeIsBlocked);
        }

        canvasContext.restore();
    }

    public renderBadgeLayer(
        canvasContext: CanvasRenderingContext2D,
        nodesMap: Map<string, VisualNode>,
        sourceOutgoingEdgesCount?: number,
    ): void {
        const routedPath: RoutedEdgePath | null = this.getPath(nodesMap);

        if (!routedPath) {
            return;
        }

        const routeIsBlocked: boolean = this.isCurrentlyBlocked(nodesMap);

        canvasContext.save();
        this.renderBadge(canvasContext, routedPath, nodesMap, sourceOutgoingEdgesCount, routeIsBlocked);
        canvasContext.restore();
    }

    private renderArrowhead(
        canvasContext: CanvasRenderingContext2D,
        routedPath: RoutedEdgePath,
        routeIsBlocked: boolean,
    ): void {
        if (routedPath.waypoints.length === 0) {
            return;
        }

        const endPoint: Point = routedPath.waypoints[routedPath.waypoints.length - 1];
        const tangentAngle: number = routedPath.getEndTangentAngle();
        const portClearanceOffset: number = CANVAS_THEME.port.radius + 1.5;
        const tipX: number = endPoint.x - Math.cos(tangentAngle) * portClearanceOffset;
        const tipY: number = endPoint.y - Math.sin(tangentAngle) * portClearanceOffset;
        const arrowLength: number = 10;
        const arrowHalfWidth: number = 5.5;

        canvasContext.save();
        canvasContext.translate(tipX, tipY);
        canvasContext.rotate(tangentAngle);

        canvasContext.beginPath();
        canvasContext.moveTo(0, 0);
        canvasContext.lineTo(-arrowLength, -arrowHalfWidth);
        canvasContext.lineTo(-arrowLength + 2.5, 0);
        canvasContext.lineTo(-arrowLength, arrowHalfWidth);
        canvasContext.closePath();

        canvasContext.fillStyle = this.isSelected
            ? CANVAS_THEME.cable.selectedStroke
            : this.isHovered
              ? CANVAS_THEME.node.borderHover
              : routeIsBlocked
                ? CANVAS_THEME.states.blocked
                : CANVAS_THEME.cable.defaultStroke;
        canvasContext.fill();

        canvasContext.restore();
    }

    private getEdgeStrokeColor(routeIsBlocked: boolean): string {
        if (this.isSelected) {
            return CANVAS_THEME.cable.selectedStroke;
        }

        if (this.isHovered) {
            return CANVAS_THEME.node.borderHover;
        }

        if (routeIsBlocked) {
            return CANVAS_THEME.states.blocked;
        }

        return CANVAS_THEME.cable.defaultStroke;
    }

    private isHorizontalAtAnchor(routedPath: RoutedEdgePath, anchorPoint: Point): boolean {
        const waypoints: Point[] = routedPath.waypoints;

        if (waypoints.length < 2) {
            return true;
        }

        let closestDistance: number = Infinity;
        let isHorizontalSegment: boolean = true;

        for (let waypointIndex: number = 1; waypointIndex < waypoints.length; waypointIndex++) {
            const segmentStart: Point = waypoints[waypointIndex - 1];
            const segmentEnd: Point = waypoints[waypointIndex];
            const distanceToAnchor: number = GeometryUtils.distanceToSegment(anchorPoint, segmentStart, segmentEnd);

            if (distanceToAnchor < closestDistance) {
                closestDistance = distanceToAnchor;
                isHorizontalSegment =
                    Math.abs(segmentEnd.x - segmentStart.x) >= Math.abs(segmentEnd.y - segmentStart.y);
            }
        }

        return isHorizontalSegment;
    }

    private renderNumericParameterSlash(
        canvasContext: CanvasRenderingContext2D,
        routedPath: RoutedEdgePath,
        routeIsBlocked: boolean,
    ): void {
        const anchorPoint: Point = routedPath.getBadgeAnchorPoint();
        const isHorizontal: boolean = this.isHorizontalAtAnchor(routedPath, anchorPoint);

        canvasContext.save();
        canvasContext.strokeStyle = this.getEdgeStrokeColor(routeIsBlocked);
        canvasContext.lineWidth = 2;
        canvasContext.lineCap = "round";
        canvasContext.beginPath();

        if (isHorizontal) {
            canvasContext.moveTo(anchorPoint.x - 5, anchorPoint.y + 7);
            canvasContext.lineTo(anchorPoint.x + 5, anchorPoint.y - 7);
        } else {
            canvasContext.moveTo(anchorPoint.x - 7, anchorPoint.y + 5);
            canvasContext.lineTo(anchorPoint.x + 7, anchorPoint.y - 5);
        }

        canvasContext.stroke();
        canvasContext.restore();
    }

    public getBadgeText(nodesMap: Map<string, VisualNode>, sourceOutgoingEdgesCount?: number): string {
        if (this.isQueueToProcessConnection(nodesMap)) {
            return "";
        }

        const sourceNode: VisualNode | undefined = nodesMap.get(this.sourceNodeId);
        const domainRoutesCount: number = sourceNode?.elementRef?.outgoingRoutes.length || 0;
        const hasMultipleBranches: boolean = (sourceOutgoingEdgesCount ?? 0) > 1 || domainRoutesCount > 1;
        const sourceStrategy: string = String(
            sourceNode?.params["routingStrategy"] ?? sourceNode?.params["strategy"] ?? "PROBABILISTIC",
        );

        const shouldShowProbability: boolean =
            sourceStrategy === "PROBABILISTIC" &&
            (hasMultipleBranches || (this.probability < 0.999 && this.probability >= 0));
        const shouldShowPriority: boolean = sourceStrategy === "PRIORITY_CONDITION" && hasMultipleBranches;
        const shouldShowGroupingCount: boolean = this.inputEntitiesCount > 1;
        const shouldShowOutputCount: boolean = this.outputEntitiesCount > 1;
        const blockingLabel: string = this.getBlockingBadgeLabel(nodesMap);
        const shouldShowBlocking: boolean = blockingLabel.length > 0;

        if (
            !shouldShowProbability &&
            !shouldShowPriority &&
            !shouldShowGroupingCount &&
            !shouldShowOutputCount &&
            !shouldShowBlocking
        ) {
            return "";
        }

        const badgeSegments: string[] = [];

        if (shouldShowProbability) {
            badgeSegments.push(`p=${Number(this.probability ?? 0).toFixed(2)}`);
        } else if (shouldShowPriority) {
            badgeSegments.push(`prio=${Number(this.priority ?? 1)}`);
        }

        if (shouldShowGroupingCount) {
            const accumulatedCount: number = this.getAccumulatedGroupCount(nodesMap);
            const progressSuffix: string =
                accumulatedCount > 0 ? ` [${accumulatedCount}/${this.inputEntitiesCount}]` : "";
            badgeSegments.push(`${this.inputEntitiesCount} (${this.inputEntitiesCount}->1)${progressSuffix}`);
        }

        if (shouldShowOutputCount) {
            badgeSegments.push(`1/${this.outputEntitiesCount} (1->${this.outputEntitiesCount})`);
        }

        if (shouldShowBlocking) {
            badgeSegments.push(blockingLabel);
        }

        return badgeSegments.join(" | ");
    }

    private renderBadge(
        canvasContext: CanvasRenderingContext2D,
        routedPath: RoutedEdgePath,
        nodesMap: Map<string, VisualNode>,
        sourceOutgoingEdgesCount?: number,
        routeIsBlocked: boolean = false,
    ): void {
        const badgeText: string = this.getBadgeText(nodesMap, sourceOutgoingEdgesCount);

        if (badgeText.length === 0) {
            return;
        }

        const anchorPoint: Point = routedPath.getBadgeAnchorPoint();
        const hasSlashMarker: boolean = this.hasNumericArcParameter(nodesMap);
        const isHorizontal: boolean = this.isHorizontalAtAnchor(routedPath, anchorPoint);

        canvasContext.font = "bold 10px monospace";
        canvasContext.textAlign = "left";
        const textMetrics: TextMetrics = canvasContext.measureText(badgeText);
        const badgeWidth: number = textMetrics.width + 10;
        const badgeHeight: number = 16;

        let badgeX: number = anchorPoint.x - badgeWidth / 2;
        let badgeY: number = anchorPoint.y - badgeHeight / 2;

        if (hasSlashMarker) {
            if (isHorizontal) {
                badgeY = anchorPoint.y - badgeHeight - 9;
            } else {
                badgeX = anchorPoint.x + 11;
            }
        }

        canvasContext.fillStyle = routeIsBlocked ? "#332d1c" : "#25282e";
        canvasContext.strokeStyle = this.isSelected
            ? CANVAS_THEME.cable.selectedStroke
            : routeIsBlocked
              ? CANVAS_THEME.states.blocked
              : "#3b4048";
        canvasContext.lineWidth = 1;

        canvasContext.beginPath();

        if (typeof canvasContext.roundRect === "function") {
            canvasContext.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, 3);
        } else {
            canvasContext.rect(badgeX, badgeY, badgeWidth, badgeHeight);
        }

        canvasContext.fill();
        canvasContext.stroke();

        canvasContext.fillStyle = routeIsBlocked ? "#e5cf6b" : "#d8dce3";
        canvasContext.fillText(badgeText, badgeX + 5, badgeY + 12);
    }
}
