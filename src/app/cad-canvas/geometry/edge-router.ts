import { Point, GeometryUtils } from "./point";
import { VisualNode } from "../visual-elements/visual-node";
import { VisualEdge } from "../visual-elements/visual-edge";

export interface NodeObstacleRect {
    id: string;
    left: number;
    top: number;
    right: number;
    bottom: number;
}

export interface OrthogonalSegment {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
}

interface PathSamplePoint {
    x: number;
    y: number;
    cumulativeLength: number;
}

interface SearchState {
    xIndex: number;
    yIndex: number;
    direction: number;
    costSoFar: number;
    estimatedTotalCost: number;
}

export class RoutedEdgePath {
    public readonly waypoints: Point[];
    public readonly cornerRadius: number;
    private readonly sampledPoints: PathSamplePoint[];
    private readonly totalPathLength: number;
    private assignedBadgeAnchor: Point | null = null;

    public constructor(waypoints: Point[], cornerRadius: number = 12) {
        this.waypoints = waypoints;
        this.cornerRadius = cornerRadius;
        const sampledData: { points: PathSamplePoint[]; totalLength: number } = this.buildSampledPoints();
        this.sampledPoints = sampledData.points;
        this.totalPathLength = sampledData.totalLength;
    }

    public evaluate(progress: number): Point {
        if (this.sampledPoints.length === 0) {
            return { x: 0, y: 0 };
        }

        if (this.sampledPoints.length === 1 || this.totalPathLength <= 0) {
            return {
                x: this.sampledPoints[0].x,
                y: this.sampledPoints[0].y,
            };
        }

        const clampedProgress: number = Math.max(0, Math.min(1, progress));
        const targetDistance: number = clampedProgress * this.totalPathLength;

        for (let sampleIndex: number = 1; sampleIndex < this.sampledPoints.length; sampleIndex++) {
            const previousSample: PathSamplePoint = this.sampledPoints[sampleIndex - 1];
            const currentSample: PathSamplePoint = this.sampledPoints[sampleIndex];

            if (targetDistance <= currentSample.cumulativeLength || sampleIndex === this.sampledPoints.length - 1) {
                const segmentSpan: number = currentSample.cumulativeLength - previousSample.cumulativeLength;

                if (segmentSpan <= 1e-6) {
                    return {
                        x: currentSample.x,
                        y: currentSample.y,
                    };
                }

                const localRatio: number = (targetDistance - previousSample.cumulativeLength) / segmentSpan;

                return {
                    x: previousSample.x + (currentSample.x - previousSample.x) * localRatio,
                    y: previousSample.y + (currentSample.y - previousSample.y) * localRatio,
                };
            }
        }

        const lastSample: PathSamplePoint = this.sampledPoints[this.sampledPoints.length - 1];

        return {
            x: lastSample.x,
            y: lastSample.y,
        };
    }

    public getEndTangentAngle(): number {
        if (this.sampledPoints.length < 2) {
            return 0;
        }

        const lastSample: PathSamplePoint = this.sampledPoints[this.sampledPoints.length - 1];

        for (let sampleIndex: number = this.sampledPoints.length - 2; sampleIndex >= 0; sampleIndex--) {
            const candidateSample: PathSamplePoint = this.sampledPoints[sampleIndex];
            const deltaX: number = lastSample.x - candidateSample.x;
            const deltaY: number = lastSample.y - candidateSample.y;

            if (Math.hypot(deltaX, deltaY) > 0.5) {
                return Math.atan2(deltaY, deltaX);
            }
        }

        return 0;
    }

    public distanceToPoint(queryPoint: Point): number {
        if (this.sampledPoints.length < 2) {
            return Infinity;
        }

        let minimumDistance: number = Infinity;

        for (let sampleIndex: number = 1; sampleIndex < this.sampledPoints.length; sampleIndex++) {
            const segmentDistance: number = GeometryUtils.distanceToSegment(
                queryPoint,
                this.sampledPoints[sampleIndex - 1],
                this.sampledPoints[sampleIndex],
            );

            if (segmentDistance < minimumDistance) {
                minimumDistance = segmentDistance;
            }
        }

        return minimumDistance;
    }

    public setBadgeAnchorPoint(anchorPoint: Point | null): void {
        this.assignedBadgeAnchor = anchorPoint;
    }

    public getBadgeAnchorPoint(): Point {
        if (this.assignedBadgeAnchor) {
            return this.assignedBadgeAnchor;
        }

        if (this.waypoints.length < 2) {
            return this.evaluate(0.5);
        }

        if (this.waypoints.length === 2) {
            return GeometryUtils.lerp(this.waypoints[0], this.waypoints[1], 0.5);
        }

        const lastStart: Point = this.waypoints[this.waypoints.length - 2];
        const lastEnd: Point = this.waypoints[this.waypoints.length - 1];
        const lastSegmentLength: number = GeometryUtils.distance(lastStart, lastEnd);

        if (lastSegmentLength >= 68) {
            const distanceFromEnd: number = Math.min(48, lastSegmentLength * 0.45);
            const ratioFromStart: number = (lastSegmentLength - distanceFromEnd) / lastSegmentLength;

            return GeometryUtils.lerp(lastStart, lastEnd, ratioFromStart);
        }

        let longestSegmentLength: number = -1;
        let longestSegmentMidpoint: Point = this.evaluate(0.5);

        for (let waypointIndex: number = 1; waypointIndex < this.waypoints.length; waypointIndex++) {
            const segmentStart: Point = this.waypoints[waypointIndex - 1];
            const segmentEnd: Point = this.waypoints[waypointIndex];
            const segmentLength: number = GeometryUtils.distance(segmentStart, segmentEnd);

            if (segmentLength > longestSegmentLength) {
                longestSegmentLength = segmentLength;
                longestSegmentMidpoint = GeometryUtils.lerp(segmentStart, segmentEnd, 0.5);
            }
        }

        if (longestSegmentLength >= 40) {
            return longestSegmentMidpoint;
        }

        return this.evaluate(0.5);
    }

    public traceOnCanvas(canvasContext: CanvasRenderingContext2D): void {
        if (this.waypoints.length === 0) {
            return;
        }

        canvasContext.beginPath();
        canvasContext.moveTo(this.waypoints[0].x, this.waypoints[0].y);

        if (this.waypoints.length === 1) {
            return;
        }

        if (this.waypoints.length === 2) {
            canvasContext.lineTo(this.waypoints[1].x, this.waypoints[1].y);
            return;
        }

        for (let cornerIndex: number = 1; cornerIndex < this.waypoints.length - 1; cornerIndex++) {
            const previousPoint: Point = this.waypoints[cornerIndex - 1];
            const cornerPoint: Point = this.waypoints[cornerIndex];
            const nextPoint: Point = this.waypoints[cornerIndex + 1];

            const incomingLength: number = GeometryUtils.distance(previousPoint, cornerPoint);
            const outgoingLength: number = GeometryUtils.distance(cornerPoint, nextPoint);
            const effectiveRadius: number = Math.min(this.cornerRadius, incomingLength * 0.45, outgoingLength * 0.45);

            if (effectiveRadius < 1 || incomingLength < 1e-3 || outgoingLength < 1e-3) {
                canvasContext.lineTo(cornerPoint.x, cornerPoint.y);
                continue;
            }

            const entryPoint: Point = {
                x: cornerPoint.x - ((cornerPoint.x - previousPoint.x) / incomingLength) * effectiveRadius,
                y: cornerPoint.y - ((cornerPoint.y - previousPoint.y) / incomingLength) * effectiveRadius,
            };
            const exitPoint: Point = {
                x: cornerPoint.x + ((nextPoint.x - cornerPoint.x) / outgoingLength) * effectiveRadius,
                y: cornerPoint.y + ((nextPoint.y - cornerPoint.y) / outgoingLength) * effectiveRadius,
            };

            canvasContext.lineTo(entryPoint.x, entryPoint.y);
            canvasContext.quadraticCurveTo(cornerPoint.x, cornerPoint.y, exitPoint.x, exitPoint.y);
        }

        const finalWaypoint: Point = this.waypoints[this.waypoints.length - 1];
        canvasContext.lineTo(finalWaypoint.x, finalWaypoint.y);
    }

    private buildSampledPoints(): { points: PathSamplePoint[]; totalLength: number } {
        const samples: PathSamplePoint[] = [];

        if (this.waypoints.length === 0) {
            return { points: samples, totalLength: 0 };
        }

        let accumulatedLength: number = 0;

        const appendSamplePoint = (pointX: number, pointY: number): void => {
            if (samples.length === 0) {
                samples.push({ x: pointX, y: pointY, cumulativeLength: 0 });
                return;
            }

            const lastSample: PathSamplePoint = samples[samples.length - 1];
            const stepDistance: number = Math.hypot(pointX - lastSample.x, pointY - lastSample.y);

            if (stepDistance > 1e-4) {
                accumulatedLength += stepDistance;
                samples.push({
                    x: pointX,
                    y: pointY,
                    cumulativeLength: accumulatedLength,
                });
            }
        };

        appendSamplePoint(this.waypoints[0].x, this.waypoints[0].y);

        if (this.waypoints.length === 2) {
            appendSamplePoint(this.waypoints[1].x, this.waypoints[1].y);

            return {
                points: samples,
                totalLength: accumulatedLength,
            };
        }

        const curveResolutionSteps: number = 6;

        for (let cornerIndex: number = 1; cornerIndex < this.waypoints.length - 1; cornerIndex++) {
            const previousPoint: Point = this.waypoints[cornerIndex - 1];
            const cornerPoint: Point = this.waypoints[cornerIndex];
            const nextPoint: Point = this.waypoints[cornerIndex + 1];

            const incomingLength: number = GeometryUtils.distance(previousPoint, cornerPoint);
            const outgoingLength: number = GeometryUtils.distance(cornerPoint, nextPoint);
            const effectiveRadius: number = Math.min(this.cornerRadius, incomingLength * 0.45, outgoingLength * 0.45);

            if (effectiveRadius < 1 || incomingLength < 1e-3 || outgoingLength < 1e-3) {
                appendSamplePoint(cornerPoint.x, cornerPoint.y);
                continue;
            }

            const entryPoint: Point = {
                x: cornerPoint.x - ((cornerPoint.x - previousPoint.x) / incomingLength) * effectiveRadius,
                y: cornerPoint.y - ((cornerPoint.y - previousPoint.y) / incomingLength) * effectiveRadius,
            };
            const exitPoint: Point = {
                x: cornerPoint.x + ((nextPoint.x - cornerPoint.x) / outgoingLength) * effectiveRadius,
                y: cornerPoint.y + ((nextPoint.y - cornerPoint.y) / outgoingLength) * effectiveRadius,
            };

            appendSamplePoint(entryPoint.x, entryPoint.y);

            for (let stepIndex: number = 1; stepIndex <= curveResolutionSteps; stepIndex++) {
                const ratio: number = stepIndex / curveResolutionSteps;
                const inverseRatio: number = 1 - ratio;
                const pointX: number =
                    inverseRatio * inverseRatio * entryPoint.x +
                    2 * inverseRatio * ratio * cornerPoint.x +
                    ratio * ratio * exitPoint.x;
                const pointY: number =
                    inverseRatio * inverseRatio * entryPoint.y +
                    2 * inverseRatio * ratio * cornerPoint.y +
                    ratio * ratio * exitPoint.y;

                appendSamplePoint(pointX, pointY);
            }
        }

        const finalWaypoint: Point = this.waypoints[this.waypoints.length - 1];
        appendSamplePoint(finalWaypoint.x, finalWaypoint.y);

        return {
            points: samples,
            totalLength: accumulatedLength,
        };
    }
}

export class EdgeRouter {
    private static readonly PREFERRED_NODE_MARGIN: number = 22;
    private static readonly HARD_NODE_CLEARANCE: number = 7;
    private static readonly SOFT_BUFFER_CLEARANCE: number = 16;
    private static readonly DEFAULT_STUB_LENGTH: number = 22;
    private static readonly BEND_COST_PENALTY: number = 48;
    private static readonly SOFT_ZONE_PENALTY: number = 240;
    private static readonly HARD_COLLISION_PENALTY: number = 150000;
    private static readonly SHARED_SEGMENT_PENALTY: number = 180;
    private static readonly CROSSING_SEGMENT_PENALTY: number = 24;

    public static routeAllEdges(edges: VisualEdge[], nodes: VisualNode[], nodesMap: Map<string, VisualNode>): void {
        const obstacles: NodeObstacleRect[] = this.buildObstacleRects(nodes);
        const occupiedSegments: OrthogonalSegment[] = [];

        const orderedEdges: VisualEdge[] = [...edges].sort((firstEdge: VisualEdge, secondEdge: VisualEdge): number => {
            const firstScore: number = this.computeEdgeRoutingPriorityScore(firstEdge, nodesMap);
            const secondScore: number = this.computeEdgeRoutingPriorityScore(secondEdge, nodesMap);

            return firstScore - secondScore;
        });

        for (const visualEdge of orderedEdges) {
            const sourceNode: VisualNode | undefined = nodesMap.get(visualEdge.sourceNodeId);
            const targetNode: VisualNode | undefined = nodesMap.get(visualEdge.targetNodeId);

            if (!sourceNode || !targetNode) {
                visualEdge.setRoutedPath(null);
                continue;
            }

            const sourcePort = sourceNode.getPort(visualEdge.sourcePortId);
            const targetPort = targetNode.getPort(visualEdge.targetPortId);

            const startPoint: Point = sourcePort
                ? { x: sourcePort.x, y: sourcePort.y }
                : { x: sourceNode.x + sourceNode.width, y: sourceNode.y + sourceNode.height / 2 };
            const endPoint: Point = targetPort
                ? { x: targetPort.x, y: targetPort.y }
                : { x: targetNode.x, y: targetNode.y + targetNode.height / 2 };

            const isQueueToProcessEdge: boolean = this.isQueueProcessNodePair(sourceNode, targetNode, "out", "in");

            const routedPath: RoutedEdgePath = this.routeSingleEdge(
                startPoint,
                endPoint,
                "out",
                "in",
                sourceNode.id,
                targetNode.id,
                obstacles,
                occupiedSegments,
                isQueueToProcessEdge,
            );

            visualEdge.setRoutedPath(routedPath);
            this.recordPathSegments(routedPath, occupiedSegments);
        }

        this.assignNonOverlappingBadgeAnchors(orderedEdges, obstacles, nodesMap);
    }

    private static assignNonOverlappingBadgeAnchors(
        edges: VisualEdge[],
        obstacles: NodeObstacleRect[],
        nodesMap: Map<string, VisualNode>,
    ): void {
        const outgoingCountByNode: Map<string, number> = new Map<string, number>();

        for (const visualEdge of edges) {
            const currentCount: number = outgoingCountByNode.get(visualEdge.sourceNodeId) ?? 0;
            outgoingCountByNode.set(visualEdge.sourceNodeId, currentCount + 1);
        }

        const edgeSegmentsMap: Map<string, OrthogonalSegment[]> = new Map<string, OrthogonalSegment[]>();

        for (const visualEdge of edges) {
            const routedPath: RoutedEdgePath | null = visualEdge.getPath(nodesMap);

            if (!routedPath) {
                continue;
            }

            const segmentsList: OrthogonalSegment[] = [];
            const waypoints: Point[] = routedPath.waypoints;

            for (let waypointIndex: number = 1; waypointIndex < waypoints.length; waypointIndex++) {
                segmentsList.push({
                    startX: waypoints[waypointIndex - 1].x,
                    startY: waypoints[waypointIndex - 1].y,
                    endX: waypoints[waypointIndex].x,
                    endY: waypoints[waypointIndex].y,
                });
            }

            edgeSegmentsMap.set(visualEdge.id, segmentsList);
        }

        const placedBadgeRects: NodeObstacleRect[] = [];

        for (const visualEdge of edges) {
            const routedPath: RoutedEdgePath | null = visualEdge.getPath(nodesMap);

            if (!routedPath) {
                continue;
            }

            const outgoingCount: number = outgoingCountByNode.get(visualEdge.sourceNodeId) ?? 0;
            const badgeText: string = visualEdge.getBadgeText(nodesMap, outgoingCount);

            if (badgeText.length === 0) {
                continue;
            }

            const badgeHalfWidth: number = Math.max(30, badgeText.length * 3.2 + 7);
            const badgeHalfHeight: number = 9;
            const bestAnchor: Point = this.selectBestBadgeAnchorForEdge(
                visualEdge,
                routedPath,
                edgeSegmentsMap,
                obstacles,
                placedBadgeRects,
                badgeHalfWidth,
                badgeHalfHeight,
            );

            routedPath.setBadgeAnchorPoint(bestAnchor);
            placedBadgeRects.push({
                id: visualEdge.id,
                left: bestAnchor.x - badgeHalfWidth,
                top: bestAnchor.y - badgeHalfHeight,
                right: bestAnchor.x + badgeHalfWidth,
                bottom: bestAnchor.y + badgeHalfHeight,
            });
        }
    }

    private static selectBestBadgeAnchorForEdge(
        visualEdge: VisualEdge,
        routedPath: RoutedEdgePath,
        edgeSegmentsMap: Map<string, OrthogonalSegment[]>,
        obstacles: NodeObstacleRect[],
        placedBadgeRects: NodeObstacleRect[],
        badgeHalfWidth: number,
        badgeHalfHeight: number,
    ): Point {
        const waypoints: Point[] = routedPath.waypoints;

        if (waypoints.length < 2) {
            return routedPath.evaluate(0.5);
        }

        const startPoint: Point = waypoints[0];
        const endPoint: Point = waypoints[waypoints.length - 1];
        const isSingleStraightSegment: boolean = waypoints.length === 2;
        const candidates: {
            point: Point;
            isLastSegment: boolean;
            isFirstSegment: boolean;
            isCornerClear: boolean;
            isCenteredStraight: boolean;
        }[] = [];

        if (isSingleStraightSegment) {
            const straightMidpoint: Point = GeometryUtils.lerp(waypoints[0], waypoints[1], 0.5);
            candidates.push({
                point: straightMidpoint,
                isLastSegment: true,
                isFirstSegment: true,
                isCornerClear: true,
                isCenteredStraight: true,
            });
        }

        for (let waypointIndex: number = 1; waypointIndex < waypoints.length; waypointIndex++) {
            const segStart: Point = waypoints[waypointIndex - 1];
            const segEnd: Point = waypoints[waypointIndex];
            const segmentLength: number = GeometryUtils.distance(segStart, segEnd);
            const isFirstSegment: boolean = waypointIndex === 1;
            const isLastSegment: boolean = waypointIndex === waypoints.length - 1;

            if (segmentLength < 18) {
                continue;
            }

            if (isLastSegment && segmentLength >= 46) {
                const candidateDistances: number[] = [
                    Math.min(Math.max(48, badgeHalfWidth + 14), segmentLength * 0.55),
                    Math.min(Math.max(36, badgeHalfWidth + 10), segmentLength * 0.45),
                ];

                for (const distFromEnd of candidateDistances) {
                    const ratio: number = (segmentLength - distFromEnd) / segmentLength;

                    if (ratio >= 0.15 && ratio <= 0.92) {
                        candidates.push({
                            point: GeometryUtils.lerp(segStart, segEnd, ratio),
                            isLastSegment: true,
                            isFirstSegment: false,
                            isCornerClear: distFromEnd >= 24 && segmentLength - distFromEnd >= 14,
                            isCenteredStraight: false,
                        });
                    }
                }
            } else if (!isFirstSegment && !isLastSegment) {
                const sampleRatios: number[] = [0.5, 0.35, 0.65];

                for (const ratio of sampleRatios) {
                    candidates.push({
                        point: GeometryUtils.lerp(segStart, segEnd, ratio),
                        isLastSegment: false,
                        isFirstSegment: false,
                        isCornerClear: segmentLength * Math.min(ratio, 1 - ratio) >= 12,
                        isCenteredStraight: false,
                    });
                }
            } else if (isFirstSegment && segmentLength >= 48) {
                const ratio: number = Math.min(0.75, Math.max(0.45, 34 / segmentLength));
                candidates.push({
                    point: GeometryUtils.lerp(segStart, segEnd, ratio),
                    isLastSegment: false,
                    isFirstSegment: true,
                    isCornerClear: true,
                    isCenteredStraight: false,
                });
            }
        }

        const fallbackProgressList: number[] = [0.7, 0.55, 0.4, 0.8, 0.25];

        for (const progress of fallbackProgressList) {
            candidates.push({
                point: routedPath.evaluate(progress),
                isLastSegment: false,
                isFirstSegment: false,
                isCornerClear: true,
                isCenteredStraight: false,
            });
        }

        let bestPoint: Point = candidates[0].point;
        let bestPenaltyScore: number = Infinity;

        for (const candidate of candidates) {
            const candidatePoint: Point = candidate.point;
            let penaltyScore: number = 0;

            if (candidate.isCenteredStraight) {
                penaltyScore -= 420;
            } else if (candidate.isLastSegment) {
                penaltyScore -= 300;
            } else if (!candidate.isFirstSegment) {
                penaltyScore -= 150;
            } else {
                penaltyScore += 150;
            }

            if (!candidate.isCornerClear) {
                penaltyScore += 140;
            }

            if (GeometryUtils.distance(candidatePoint, endPoint) < 26) {
                penaltyScore += 18000;
            }

            if (GeometryUtils.distance(candidatePoint, startPoint) < 24) {
                penaltyScore += 18000;
            }

            let minOtherEdgeDistance: number = Infinity;

            for (const [otherEdgeId, otherSegments] of edgeSegmentsMap.entries()) {
                if (otherEdgeId === visualEdge.id) {
                    continue;
                }

                for (const otherSegment of otherSegments) {
                    const distToOther: number = GeometryUtils.distanceToSegment(
                        candidatePoint,
                        { x: otherSegment.startX, y: otherSegment.startY },
                        { x: otherSegment.endX, y: otherSegment.endY },
                    );

                    if (distToOther < minOtherEdgeDistance) {
                        minOtherEdgeDistance = distToOther;
                    }
                }
            }

            if (minOtherEdgeDistance < 4) {
                penaltyScore += 25000;
            } else if (minOtherEdgeDistance < 14) {
                penaltyScore += 2500;
            } else if (minOtherEdgeDistance < 24) {
                penaltyScore += 300;
            }

            const badgeLeft: number = candidatePoint.x - badgeHalfWidth;
            const badgeRight: number = candidatePoint.x + badgeHalfWidth;
            const badgeTop: number = candidatePoint.y - badgeHalfHeight;
            const badgeBottom: number = candidatePoint.y + badgeHalfHeight;

            for (const placedRect of placedBadgeRects) {
                const overlapsBadgeX: boolean = badgeRight > placedRect.left - 6 && badgeLeft < placedRect.right + 6;
                const overlapsBadgeY: boolean = badgeBottom > placedRect.top - 6 && badgeTop < placedRect.bottom + 6;

                if (overlapsBadgeX && overlapsBadgeY) {
                    penaltyScore += 60000;
                }
            }

            for (const obstacle of obstacles) {
                const overlapsNodeX: boolean = badgeRight > obstacle.left - 5 && badgeLeft < obstacle.right + 5;
                const overlapsNodeY: boolean = badgeBottom > obstacle.top - 5 && badgeTop < obstacle.bottom + 5;

                if (overlapsNodeX && overlapsNodeY) {
                    penaltyScore += 60000;
                }
            }

            if (penaltyScore < bestPenaltyScore) {
                bestPenaltyScore = penaltyScore;
                bestPoint = candidatePoint;
            }
        }

        return bestPoint;
    }

    public static routePreviewEdge(
        startPoint: Point,
        endPoint: Point,
        sourcePortType: "in" | "out",
        targetPortType: "in" | "out" | "free",
        sourceNodeId: string,
        targetNodeId: string | null,
        nodes: VisualNode[],
    ): RoutedEdgePath {
        const obstacles: NodeObstacleRect[] = this.buildObstacleRects(nodes);
        const sourceNode: VisualNode | undefined = nodes.find(
            (candidateNode: VisualNode): boolean => candidateNode.id === sourceNodeId,
        );
        const targetNode: VisualNode | undefined = targetNodeId
            ? nodes.find((candidateNode: VisualNode): boolean => candidateNode.id === targetNodeId)
            : undefined;
        const isQueueToProcessEdge: boolean = this.isQueueProcessNodePair(
            sourceNode,
            targetNode,
            sourcePortType,
            targetPortType,
        );

        return this.routeSingleEdge(
            startPoint,
            endPoint,
            sourcePortType,
            targetPortType,
            sourceNodeId,
            targetNodeId,
            obstacles,
            [],
            isQueueToProcessEdge,
        );
    }

    private static isQueueProcessNodePair(
        sourceNode: VisualNode | undefined,
        targetNode: VisualNode | undefined,
        sourcePortType: "in" | "out",
        targetPortType: "in" | "out" | "free",
    ): boolean {
        if (sourcePortType === "out" && sourceNode?.type === "Queue") {
            return targetPortType === "free" || targetNode?.type === "Process";
        }

        if (sourcePortType === "in" && targetPortType === "out" && sourceNode?.type === "Process") {
            return targetNode?.type === "Queue";
        }

        return false;
    }

    private static buildObstacleRects(nodes: VisualNode[]): NodeObstacleRect[] {
        return nodes.map((visualNode: VisualNode) => ({
            id: visualNode.id,
            left: visualNode.x,
            top: visualNode.y,
            right: visualNode.x + visualNode.width,
            bottom: visualNode.y + visualNode.height,
        }));
    }

    private static computeEdgeRoutingPriorityScore(edge: VisualEdge, nodesMap: Map<string, VisualNode>): number {
        const sourceNode: VisualNode | undefined = nodesMap.get(edge.sourceNodeId);
        const targetNode: VisualNode | undefined = nodesMap.get(edge.targetNodeId);

        if (!sourceNode || !targetNode) {
            return 100000;
        }

        const startX: number = sourceNode.x + sourceNode.width;
        const startY: number = sourceNode.y + sourceNode.height / 2;
        const endX: number = targetNode.x;
        const endY: number = targetNode.y + targetNode.height / 2;
        const isForward: boolean = endX > startX;
        const manhattanDistance: number = Math.abs(endX - startX) + Math.abs(endY - startY);

        return (isForward ? 0 : 10000) + manhattanDistance;
    }

    private static routeSingleEdge(
        startPoint: Point,
        endPoint: Point,
        sourcePortType: "in" | "out",
        targetPortType: "in" | "out" | "free",
        sourceNodeId: string,
        targetNodeId: string | null,
        obstacles: NodeObstacleRect[],
        occupiedSegments: OrthogonalSegment[],
        isQueueToProcessEdge: boolean = false,
    ): RoutedEdgePath {
        const startExitSign: number = sourcePortType === "out" ? 1 : -1;
        const endApproachSign: number = targetPortType === "in" ? 1 : targetPortType === "out" ? -1 : 0;

        if (isQueueToProcessEdge) {
            const isForwardOriented: boolean =
                sourcePortType === "out" ? endPoint.x >= startPoint.x : startPoint.x >= endPoint.x;

            if (
                isForwardOriented &&
                !this.doesLinearSegmentHitAnyObstacle(
                    startPoint,
                    endPoint,
                    obstacles,
                    this.HARD_NODE_CLEARANCE,
                    sourceNodeId,
                    targetNodeId,
                )
            ) {
                return new RoutedEdgePath([startPoint, endPoint], 0);
            }
        }

        if (
            targetPortType !== "free" &&
            startExitSign === endApproachSign &&
            Math.abs(startPoint.y - endPoint.y) < 1.5 &&
            (endPoint.x - startPoint.x) * startExitSign > 0
        ) {
            const directSegment: OrthogonalSegment = {
                startX: startPoint.x,
                startY: startPoint.y,
                endX: endPoint.x,
                endY: endPoint.y,
            };

            const isDirectPathClear: boolean = !this.doesSegmentHitAnyObstacle(
                directSegment,
                obstacles,
                this.HARD_NODE_CLEARANCE,
                sourceNodeId,
                targetNodeId,
            );

            if (isDirectPathClear) {
                return new RoutedEdgePath([startPoint, endPoint]);
            }
        }

        const startStubDistance: number = this.computeAdaptiveStubDistance(
            startPoint,
            endPoint,
            startExitSign,
            sourcePortType,
            targetPortType,
            obstacles,
            sourceNodeId,
        );
        const startStub: Point = {
            x: startPoint.x + startExitSign * startStubDistance,
            y: startPoint.y,
        };

        let endStub: Point = endPoint;

        if (targetPortType !== "free") {
            const endStubDistance: number = this.computeAdaptiveStubDistance(
                endPoint,
                startPoint,
                -endApproachSign,
                targetPortType,
                sourcePortType,
                obstacles,
                targetNodeId,
            );

            endStub = {
                x: endPoint.x - endApproachSign * endStubDistance,
                y: endPoint.y,
            };
        }

        const gridCoordinates: { xCoords: number[]; yCoords: number[] } = this.buildHananGrid(
            startStub,
            endStub,
            obstacles,
        );

        const startXIndex: number = this.findNearestCoordinateIndex(gridCoordinates.xCoords, startStub.x);
        const startYIndex: number = this.findNearestCoordinateIndex(gridCoordinates.yCoords, startStub.y);
        const endXIndex: number = this.findNearestCoordinateIndex(gridCoordinates.xCoords, endStub.x);
        const endYIndex: number = this.findNearestCoordinateIndex(gridCoordinates.yCoords, endStub.y);

        const interiorPoints: Point[] = this.runOrthogonalAStar(
            gridCoordinates.xCoords,
            gridCoordinates.yCoords,
            startXIndex,
            startYIndex,
            endXIndex,
            endYIndex,
            startExitSign,
            endApproachSign,
            obstacles,
            occupiedSegments,
        );

        const rawWaypoints: Point[] = [startPoint, startStub, ...interiorPoints, endStub, endPoint];
        const simplifiedWaypoints: Point[] = this.simplifyOrthogonalWaypoints(rawWaypoints);
        const cornerRadius: number = isQueueToProcessEdge ? 0 : 12;

        return new RoutedEdgePath(simplifiedWaypoints, cornerRadius);
    }

    private static computeAdaptiveStubDistance(
        anchorPoint: Point,
        oppositePoint: Point,
        outwardSign: number,
        _anchorPortType: "in" | "out",
        oppositePortType: "in" | "out" | "free",
        obstacles: NodeObstacleRect[],
        ownerNodeId: string | null,
    ): number {
        let maxAllowedStub: number = this.DEFAULT_STUB_LENGTH;
        const horizontalSpan: number = (oppositePoint.x - anchorPoint.x) * outwardSign;

        if (oppositePortType !== "free" && horizontalSpan > 0 && horizontalSpan < 56) {
            maxAllowedStub = Math.max(2, horizontalSpan * 0.35);
        }

        for (const obstacle of obstacles) {
            if (ownerNodeId && obstacle.id === ownerNodeId) {
                continue;
            }

            if (
                anchorPoint.y >= obstacle.top - this.HARD_NODE_CLEARANCE &&
                anchorPoint.y <= obstacle.bottom + this.HARD_NODE_CLEARANCE
            ) {
                if (outwardSign > 0 && obstacle.left > anchorPoint.x) {
                    const availableGap: number = obstacle.left - anchorPoint.x - this.HARD_NODE_CLEARANCE;
                    maxAllowedStub = Math.min(maxAllowedStub, Math.max(4, availableGap * 0.5));
                } else if (outwardSign < 0 && obstacle.right < anchorPoint.x) {
                    const availableGap: number = anchorPoint.x - obstacle.right - this.HARD_NODE_CLEARANCE;
                    maxAllowedStub = Math.min(maxAllowedStub, Math.max(4, availableGap * 0.5));
                }
            }
        }

        return Math.max(2, maxAllowedStub);
    }

    private static buildHananGrid(
        startStub: Point,
        endStub: Point,
        obstacles: NodeObstacleRect[],
    ): { xCoords: number[]; yCoords: number[] } {
        const rawXList: number[] = [startStub.x, endStub.x];
        const rawYList: number[] = [startStub.y, endStub.y];
        const xEdges: number[] = [];
        const yEdges: number[] = [];

        let globalMinX: number = Math.min(startStub.x, endStub.x);
        let globalMaxX: number = Math.max(startStub.x, endStub.x);
        let globalMinY: number = Math.min(startStub.y, endStub.y);
        let globalMaxY: number = Math.max(startStub.y, endStub.y);

        for (const obstacle of obstacles) {
            rawXList.push(obstacle.left - this.PREFERRED_NODE_MARGIN);
            rawXList.push(obstacle.right + this.PREFERRED_NODE_MARGIN);
            rawYList.push(obstacle.top - this.PREFERRED_NODE_MARGIN);
            rawYList.push(obstacle.bottom + this.PREFERRED_NODE_MARGIN);

            xEdges.push(obstacle.left, obstacle.right);
            yEdges.push(obstacle.top, obstacle.bottom);

            globalMinX = Math.min(globalMinX, obstacle.left);
            globalMaxX = Math.max(globalMaxX, obstacle.right);
            globalMinY = Math.min(globalMinY, obstacle.top);
            globalMaxY = Math.max(globalMaxY, obstacle.bottom);
        }

        this.appendCorridorLaneLines(xEdges, rawXList);
        this.appendCorridorLaneLines(yEdges, rawYList);

        rawXList.push(
            globalMinX - this.PREFERRED_NODE_MARGIN,
            globalMinX - this.PREFERRED_NODE_MARGIN - 24,
            globalMaxX + this.PREFERRED_NODE_MARGIN,
            globalMaxX + this.PREFERRED_NODE_MARGIN + 24,
        );
        rawYList.push(
            globalMinY - this.PREFERRED_NODE_MARGIN,
            globalMinY - this.PREFERRED_NODE_MARGIN - 24,
            globalMaxY + this.PREFERRED_NODE_MARGIN,
            globalMaxY + this.PREFERRED_NODE_MARGIN + 24,
        );

        return {
            xCoords: this.deduplicateSortedCoordinates(rawXList, [startStub.x, endStub.x]),
            yCoords: this.deduplicateSortedCoordinates(rawYList, [startStub.y, endStub.y]),
        };
    }

    private static appendCorridorLaneLines(sortedEdgeSource: number[], targetCoordinates: number[]): void {
        if (sortedEdgeSource.length < 2) {
            return;
        }

        const uniqueSortedEdges: number[] = [...sortedEdgeSource].sort(
            (firstValue: number, secondValue: number): number => firstValue - secondValue,
        );

        for (let edgeIndex: number = 1; edgeIndex < uniqueSortedEdges.length; edgeIndex++) {
            const leftEdge: number = uniqueSortedEdges[edgeIndex - 1];
            const rightEdge: number = uniqueSortedEdges[edgeIndex];
            const gapSpan: number = rightEdge - leftEdge;

            if (gapSpan > 14) {
                targetCoordinates.push((leftEdge + rightEdge) / 2);
            }

            if (gapSpan > 90) {
                targetCoordinates.push(leftEdge + 38);
                targetCoordinates.push(rightEdge - 38);
                targetCoordinates.push(leftEdge + gapSpan * 0.35);
                targetCoordinates.push(leftEdge + gapSpan * 0.65);
            }
        }
    }

    private static deduplicateSortedCoordinates(rawCoordinates: number[], anchorCoordinates: number[]): number[] {
        const sortedCoordinates: number[] = [...rawCoordinates].sort(
            (firstValue: number, secondValue: number): number => firstValue - secondValue,
        );
        const mergedCoordinates: number[] = [];

        for (const coordinate of sortedCoordinates) {
            if (mergedCoordinates.length === 0) {
                mergedCoordinates.push(coordinate);
                continue;
            }

            const previousCoordinate: number = mergedCoordinates[mergedCoordinates.length - 1];
            const isCurrentAnchor: boolean = anchorCoordinates.some(
                (anchor: number): boolean => Math.abs(anchor - coordinate) < 0.5,
            );
            const isPreviousAnchor: boolean = anchorCoordinates.some(
                (anchor: number): boolean => Math.abs(anchor - previousCoordinate) < 0.5,
            );

            if (
                Math.abs(coordinate - previousCoordinate) > 3 ||
                (isCurrentAnchor && isPreviousAnchor && Math.abs(coordinate - previousCoordinate) >= 0.5)
            ) {
                mergedCoordinates.push(coordinate);
            } else if (isCurrentAnchor && !isPreviousAnchor) {
                mergedCoordinates[mergedCoordinates.length - 1] = coordinate;
            }
        }

        return mergedCoordinates;
    }

    private static findNearestCoordinateIndex(coordinates: number[], targetValue: number): number {
        let bestIndex: number = 0;
        let minimumDifference: number = Infinity;

        for (let index: number = 0; index < coordinates.length; index++) {
            const difference: number = Math.abs(coordinates[index] - targetValue);

            if (difference < minimumDifference) {
                minimumDifference = difference;
                bestIndex = index;
            }
        }

        return bestIndex;
    }

    private static runOrthogonalAStar(
        xCoords: number[],
        yCoords: number[],
        startXIndex: number,
        startYIndex: number,
        endXIndex: number,
        endYIndex: number,
        startExitSign: number,
        endApproachSign: number,
        obstacles: NodeObstacleRect[],
        occupiedSegments: OrthogonalSegment[],
    ): Point[] {
        if (startXIndex === endXIndex && startYIndex === endYIndex) {
            return [{ x: xCoords[startXIndex], y: yCoords[startYIndex] }];
        }

        const gridWidth: number = xCoords.length;
        const gridHeight: number = yCoords.length;
        const totalDirectedStates: number = gridWidth * gridHeight * 2;
        const bestCostArray: Float64Array = new Float64Array(totalDirectedStates);
        bestCostArray.fill(Infinity);

        const parentStateArray: Int32Array = new Int32Array(totalDirectedStates);
        parentStateArray.fill(-1);

        const encodeStateKey = (xIndex: number, yIndex: number, direction: number): number => {
            return (yIndex * gridWidth + xIndex) * 2 + direction;
        };

        const openHeap: SearchState[] = [];
        const pushHeap = (state: SearchState): void => {
            openHeap.push(state);
            let childIndex: number = openHeap.length - 1;

            while (childIndex > 0) {
                const parentIndex: number = (childIndex - 1) >> 1;

                if (openHeap[parentIndex].estimatedTotalCost <= openHeap[childIndex].estimatedTotalCost) {
                    break;
                }

                const swappedState: SearchState = openHeap[parentIndex];
                openHeap[parentIndex] = openHeap[childIndex];
                openHeap[childIndex] = swappedState;
                childIndex = parentIndex;
            }
        };

        const popHeap = (): SearchState | undefined => {
            if (openHeap.length === 0) {
                return undefined;
            }

            const topState: SearchState = openHeap[0];
            const lastState: SearchState = openHeap.pop()!;

            if (openHeap.length > 0) {
                openHeap[0] = lastState;
                let currentIndex: number = 0;

                while (true) {
                    const leftChildIndex: number = currentIndex * 2 + 1;
                    const rightChildIndex: number = leftChildIndex + 1;
                    let smallestIndex: number = currentIndex;

                    if (
                        leftChildIndex < openHeap.length &&
                        openHeap[leftChildIndex].estimatedTotalCost < openHeap[smallestIndex].estimatedTotalCost
                    ) {
                        smallestIndex = leftChildIndex;
                    }

                    if (
                        rightChildIndex < openHeap.length &&
                        openHeap[rightChildIndex].estimatedTotalCost < openHeap[smallestIndex].estimatedTotalCost
                    ) {
                        smallestIndex = rightChildIndex;
                    }

                    if (smallestIndex === currentIndex) {
                        break;
                    }

                    const tempState: SearchState = openHeap[currentIndex];
                    openHeap[currentIndex] = openHeap[smallestIndex];
                    openHeap[smallestIndex] = tempState;
                    currentIndex = smallestIndex;
                }
            }

            return topState;
        };

        const endX: number = xCoords[endXIndex];
        const endY: number = yCoords[endYIndex];
        const startKey: number = encodeStateKey(startXIndex, startYIndex, 0);
        bestCostArray[startKey] = 0;

        pushHeap({
            xIndex: startXIndex,
            yIndex: startYIndex,
            direction: 0,
            costSoFar: 0,
            estimatedTotalCost: Math.abs(endX - xCoords[startXIndex]) + Math.abs(endY - yCoords[startYIndex]),
        });

        const neighborOffsets: { deltaX: number; deltaY: number; direction: number }[] = [
            { deltaX: 1, deltaY: 0, direction: 0 },
            { deltaX: -1, deltaY: 0, direction: 0 },
            { deltaX: 0, deltaY: 1, direction: 1 },
            { deltaX: 0, deltaY: -1, direction: 1 },
        ];

        let reachedGoalKey: number = -1;

        while (openHeap.length > 0) {
            const currentState: SearchState = popHeap()!;
            const currentKey: number = encodeStateKey(currentState.xIndex, currentState.yIndex, currentState.direction);

            if (currentState.costSoFar > bestCostArray[currentKey]) {
                continue;
            }

            if (currentState.xIndex === endXIndex && currentState.yIndex === endYIndex) {
                reachedGoalKey = currentKey;
                break;
            }

            const currentX: number = xCoords[currentState.xIndex];
            const currentY: number = yCoords[currentState.yIndex];

            for (const neighborOffset of neighborOffsets) {
                const nextXIndex: number = currentState.xIndex + neighborOffset.deltaX;
                const nextYIndex: number = currentState.yIndex + neighborOffset.deltaY;

                if (nextXIndex < 0 || nextXIndex >= gridWidth || nextYIndex < 0 || nextYIndex >= gridHeight) {
                    continue;
                }

                const isAtStart: boolean = currentState.xIndex === startXIndex && currentState.yIndex === startYIndex;

                if (isAtStart && neighborOffset.direction === 0 && neighborOffset.deltaX === -startExitSign) {
                    continue;
                }

                const isSteppingIntoGoal: boolean = nextXIndex === endXIndex && nextYIndex === endYIndex;

                if (
                    isSteppingIntoGoal &&
                    endApproachSign !== 0 &&
                    neighborOffset.direction === 0 &&
                    neighborOffset.deltaX === -endApproachSign
                ) {
                    continue;
                }

                const nextX: number = xCoords[nextXIndex];
                const nextY: number = yCoords[nextYIndex];

                const stepSegment: OrthogonalSegment = {
                    startX: currentX,
                    startY: currentY,
                    endX: nextX,
                    endY: nextY,
                };

                const stepCost: number = this.evaluateSegmentTraversalCost(
                    stepSegment,
                    currentState.direction !== neighborOffset.direction,
                    obstacles,
                    occupiedSegments,
                );

                const tentativeCost: number = currentState.costSoFar + stepCost;
                const nextKey: number = encodeStateKey(nextXIndex, nextYIndex, neighborOffset.direction);

                if (tentativeCost < bestCostArray[nextKey]) {
                    bestCostArray[nextKey] = tentativeCost;
                    parentStateArray[nextKey] = currentKey;

                    const heuristicCost: number = Math.abs(endX - nextX) + Math.abs(endY - nextY);
                    pushHeap({
                        xIndex: nextXIndex,
                        yIndex: nextYIndex,
                        direction: neighborOffset.direction,
                        costSoFar: tentativeCost,
                        estimatedTotalCost: tentativeCost + heuristicCost,
                    });
                }
            }
        }

        if (reachedGoalKey === -1) {
            return [
                { x: xCoords[startXIndex], y: yCoords[startYIndex] },
                { x: xCoords[endXIndex], y: yCoords[endYIndex] },
            ];
        }

        const reconstructedPoints: Point[] = [];
        let traceKey: number = reachedGoalKey;

        while (traceKey !== -1) {
            const nodeIndex: number = traceKey >> 1;
            const xIndex: number = nodeIndex % gridWidth;
            const yIndex: number = Math.floor(nodeIndex / gridWidth);

            reconstructedPoints.push({
                x: xCoords[xIndex],
                y: yCoords[yIndex],
            });

            traceKey = parentStateArray[traceKey];
        }

        reconstructedPoints.reverse();

        return reconstructedPoints;
    }

    private static evaluateSegmentTraversalCost(
        segment: OrthogonalSegment,
        isDirectionChange: boolean,
        obstacles: NodeObstacleRect[],
        occupiedSegments: OrthogonalSegment[],
    ): number {
        const segmentLength: number = Math.abs(segment.endX - segment.startX) + Math.abs(segment.endY - segment.startY);
        let totalCost: number = segmentLength;

        if (isDirectionChange) {
            totalCost += this.BEND_COST_PENALTY;
        }

        if (this.doesSegmentHitAnyObstacle(segment, obstacles, this.HARD_NODE_CLEARANCE, null, null)) {
            totalCost += this.HARD_COLLISION_PENALTY;
        } else if (this.doesSegmentHitAnyObstacle(segment, obstacles, this.SOFT_BUFFER_CLEARANCE, null, null)) {
            totalCost += this.SOFT_ZONE_PENALTY;
        }

        for (const existingSegment of occupiedSegments) {
            const overlapLength: number = this.computeCollinearOverlapLength(segment, existingSegment);

            if (overlapLength > 1) {
                totalCost += this.SHARED_SEGMENT_PENALTY + overlapLength * 2;
            } else if (this.doSegmentsCrossPerpendicularly(segment, existingSegment)) {
                totalCost += this.CROSSING_SEGMENT_PENALTY;
            }
        }

        return totalCost;
    }

    private static doesSegmentHitAnyObstacle(
        segment: OrthogonalSegment,
        obstacles: NodeObstacleRect[],
        clearanceMargin: number,
        exemptSourceNodeId: string | null,
        exemptTargetNodeId: string | null,
    ): boolean {
        const minSegX: number = Math.min(segment.startX, segment.endX);
        const maxSegX: number = Math.max(segment.startX, segment.endX);
        const minSegY: number = Math.min(segment.startY, segment.endY);
        const maxSegY: number = Math.max(segment.startY, segment.endY);

        for (const obstacle of obstacles) {
            if (
                (exemptSourceNodeId && obstacle.id === exemptSourceNodeId) ||
                (exemptTargetNodeId && obstacle.id === exemptTargetNodeId)
            ) {
                continue;
            }

            const rectLeft: number = obstacle.left - clearanceMargin;
            const rectRight: number = obstacle.right + clearanceMargin;
            const rectTop: number = obstacle.top - clearanceMargin;
            const rectBottom: number = obstacle.bottom + clearanceMargin;

            const intersectsHorizontally: boolean = maxSegX > rectLeft && minSegX < rectRight;
            const intersectsVertically: boolean = maxSegY > rectTop && minSegY < rectBottom;

            if (intersectsHorizontally && intersectsVertically) {
                return true;
            }
        }

        return false;
    }

    private static doesLinearSegmentHitAnyObstacle(
        startPoint: Point,
        endPoint: Point,
        obstacles: NodeObstacleRect[],
        clearanceMargin: number,
        exemptSourceNodeId: string | null,
        exemptTargetNodeId: string | null,
    ): boolean {
        for (const obstacle of obstacles) {
            if (
                (exemptSourceNodeId && obstacle.id === exemptSourceNodeId) ||
                (exemptTargetNodeId && obstacle.id === exemptTargetNodeId)
            ) {
                continue;
            }

            const rectLeft: number = obstacle.left - clearanceMargin;
            const rectRight: number = obstacle.right + clearanceMargin;
            const rectTop: number = obstacle.top - clearanceMargin;
            const rectBottom: number = obstacle.bottom + clearanceMargin;

            if (this.doesSegmentIntersectRect(startPoint, endPoint, rectLeft, rectTop, rectRight, rectBottom)) {
                return true;
            }
        }

        return false;
    }

    private static doesSegmentIntersectRect(
        startPoint: Point,
        endPoint: Point,
        rectLeft: number,
        rectTop: number,
        rectRight: number,
        rectBottom: number,
    ): boolean {
        const deltaX: number = endPoint.x - startPoint.x;
        const deltaY: number = endPoint.y - startPoint.y;
        const edgeNormals: number[] = [-deltaX, deltaX, -deltaY, deltaY];
        const edgeDistances: number[] = [
            startPoint.x - rectLeft,
            rectRight - startPoint.x,
            startPoint.y - rectTop,
            rectBottom - startPoint.y,
        ];

        let minimumRatio: number = 0;
        let maximumRatio: number = 1;

        for (let edgeIndex: number = 0; edgeIndex < 4; edgeIndex++) {
            const projection: number = edgeNormals[edgeIndex];
            const boundaryDistance: number = edgeDistances[edgeIndex];

            if (Math.abs(projection) < 1e-9) {
                if (boundaryDistance <= 0) {
                    return false;
                }

                continue;
            }

            const intersectionRatio: number = boundaryDistance / projection;

            if (projection < 0) {
                if (intersectionRatio > maximumRatio) {
                    return false;
                }

                if (intersectionRatio > minimumRatio) {
                    minimumRatio = intersectionRatio;
                }
            } else {
                if (intersectionRatio < minimumRatio) {
                    return false;
                }

                if (intersectionRatio < maximumRatio) {
                    maximumRatio = intersectionRatio;
                }
            }
        }

        return minimumRatio <= maximumRatio;
    }

    private static computeCollinearOverlapLength(
        firstSegment: OrthogonalSegment,
        secondSegment: OrthogonalSegment,
    ): number {
        const isFirstHorizontal: boolean = Math.abs(firstSegment.startY - firstSegment.endY) < 0.5;
        const isSecondHorizontal: boolean = Math.abs(secondSegment.startY - secondSegment.endY) < 0.5;

        if (isFirstHorizontal && isSecondHorizontal) {
            if (Math.abs(firstSegment.startY - secondSegment.startY) > 1.5) {
                return 0;
            }

            const overlapStart: number = Math.max(
                Math.min(firstSegment.startX, firstSegment.endX),
                Math.min(secondSegment.startX, secondSegment.endX),
            );
            const overlapEnd: number = Math.min(
                Math.max(firstSegment.startX, firstSegment.endX),
                Math.max(secondSegment.startX, secondSegment.endX),
            );

            return Math.max(0, overlapEnd - overlapStart);
        }

        const isFirstVertical: boolean = Math.abs(firstSegment.startX - firstSegment.endX) < 0.5;
        const isSecondVertical: boolean = Math.abs(secondSegment.startX - secondSegment.endX) < 0.5;

        if (isFirstVertical && isSecondVertical) {
            if (Math.abs(firstSegment.startX - secondSegment.startX) > 1.5) {
                return 0;
            }

            const overlapStart: number = Math.max(
                Math.min(firstSegment.startY, firstSegment.endY),
                Math.min(secondSegment.startY, secondSegment.endY),
            );
            const overlapEnd: number = Math.min(
                Math.max(firstSegment.startY, firstSegment.endY),
                Math.max(secondSegment.startY, secondSegment.endY),
            );

            return Math.max(0, overlapEnd - overlapStart);
        }

        return 0;
    }

    private static doSegmentsCrossPerpendicularly(
        firstSegment: OrthogonalSegment,
        secondSegment: OrthogonalSegment,
    ): boolean {
        const isFirstHorizontal: boolean = Math.abs(firstSegment.startY - firstSegment.endY) < 0.5;
        const isSecondHorizontal: boolean = Math.abs(secondSegment.startY - secondSegment.endY) < 0.5;

        if (isFirstHorizontal === isSecondHorizontal) {
            return false;
        }

        const horizontalSegment: OrthogonalSegment = isFirstHorizontal ? firstSegment : secondSegment;
        const verticalSegment: OrthogonalSegment = isFirstHorizontal ? secondSegment : firstSegment;

        const minHorizX: number = Math.min(horizontalSegment.startX, horizontalSegment.endX);
        const maxHorizX: number = Math.max(horizontalSegment.startX, horizontalSegment.endX);
        const minVertY: number = Math.min(verticalSegment.startY, verticalSegment.endY);
        const maxVertY: number = Math.max(verticalSegment.startY, verticalSegment.endY);

        return (
            verticalSegment.startX > minHorizX + 1 &&
            verticalSegment.startX < maxHorizX - 1 &&
            horizontalSegment.startY > minVertY + 1 &&
            horizontalSegment.startY < maxVertY - 1
        );
    }

    private static recordPathSegments(routedPath: RoutedEdgePath, occupiedSegments: OrthogonalSegment[]): void {
        const waypoints: Point[] = routedPath.waypoints;

        if (waypoints.length <= 2) {
            return;
        }

        const lastIndex: number = waypoints.length - 1;

        for (let waypointIndex: number = 1; waypointIndex < waypoints.length; waypointIndex++) {
            if (waypointIndex === 1 || waypointIndex === lastIndex) {
                continue;
            }

            occupiedSegments.push({
                startX: waypoints[waypointIndex - 1].x,
                startY: waypoints[waypointIndex - 1].y,
                endX: waypoints[waypointIndex].x,
                endY: waypoints[waypointIndex].y,
            });
        }
    }

    private static simplifyOrthogonalWaypoints(waypoints: Point[]): Point[] {
        const deduplicated: Point[] = [];

        for (const waypoint of waypoints) {
            if (deduplicated.length === 0) {
                deduplicated.push({ x: waypoint.x, y: waypoint.y });
                continue;
            }

            const previousPoint: Point = deduplicated[deduplicated.length - 1];

            if (GeometryUtils.distance(previousPoint, waypoint) > 0.5) {
                deduplicated.push({ x: waypoint.x, y: waypoint.y });
            }
        }

        if (deduplicated.length <= 2) {
            return deduplicated;
        }

        const simplified: Point[] = [deduplicated[0]];

        for (let pointIndex: number = 1; pointIndex < deduplicated.length - 1; pointIndex++) {
            const previousPoint: Point = simplified[simplified.length - 1];
            const currentPoint: Point = deduplicated[pointIndex];
            const nextPoint: Point = deduplicated[pointIndex + 1];

            const isCollinearHorizontal: boolean =
                Math.abs(previousPoint.y - currentPoint.y) < 0.5 && Math.abs(currentPoint.y - nextPoint.y) < 0.5;
            const isCollinearVertical: boolean =
                Math.abs(previousPoint.x - currentPoint.x) < 0.5 && Math.abs(currentPoint.x - nextPoint.x) < 0.5;

            if (!isCollinearHorizontal && !isCollinearVertical) {
                simplified.push(currentPoint);
            }
        }

        simplified.push(deduplicated[deduplicated.length - 1]);

        return simplified;
    }
}
