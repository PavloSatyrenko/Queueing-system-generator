import { describe, it, expect } from "vitest";
import { EdgeRouter, RoutedEdgePath } from "./edge-router";
import { Point } from "./point";
import { VisualNode } from "../visual-elements/visual-node";
import { VisualEdge } from "../visual-elements/visual-edge";

describe("RoutedEdgePath and EdgeRouter", (): void => {
    it("should evaluate progress along waypoints, compute hit distance, and tangent angle", (): void => {
        const waypoints: Point[] = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
        ];
        const routedPath: RoutedEdgePath = new RoutedEdgePath(waypoints, 10);

        const startPoint: Point = routedPath.evaluate(0);
        const endPoint: Point = routedPath.evaluate(1);

        expect(startPoint.x).toBeCloseTo(0, 4);
        expect(startPoint.y).toBeCloseTo(0, 4);
        expect(endPoint.x).toBeCloseTo(100, 4);
        expect(endPoint.y).toBeCloseTo(100, 4);

        expect(routedPath.getEndTangentAngle()).toBeCloseTo(Math.PI / 2, 2);
        expect(routedPath.distanceToPoint({ x: 50, y: 3 })).toBeCloseTo(3, 2);
    });

    it("should support custom badge anchor overrides and fallback anchors", (): void => {
        const routedPath: RoutedEdgePath = new RoutedEdgePath([
            { x: 0, y: 0 },
            { x: 120, y: 0 },
        ]);

        const defaultAnchor: Point = routedPath.getBadgeAnchorPoint();

        expect(defaultAnchor.x).toBeCloseTo(60, 4);

        routedPath.setBadgeAnchorPoint({ x: 42, y: 15 });
        const customAnchor: Point = routedPath.getBadgeAnchorPoint();

        expect(customAnchor.x).toBe(42);
        expect(customAnchor.y).toBe(15);
    });

    it("should route orthogonal edges around intermediate node obstacles without overlap", (): void => {
        const sourceNode: VisualNode = new VisualNode("src", 1, "Create", "Source", 0, 100);
        const blockingObstacleNode: VisualNode = new VisualNode("mid", 2, "Process", "Obstacle", 220, 80);
        const targetNode: VisualNode = new VisualNode("dst", 3, "Dispose", "Exit", 450, 100);

        const nodesList: VisualNode[] = [sourceNode, blockingObstacleNode, targetNode];
        const nodesMap: Map<string, VisualNode> = new Map<string, VisualNode>([
            [sourceNode.id, sourceNode],
            [blockingObstacleNode.id, blockingObstacleNode],
            [targetNode.id, targetNode],
        ]);

        const visualEdge: VisualEdge = new VisualEdge("edge-1", "src", "dst");

        EdgeRouter.routeAllEdges([visualEdge], nodesList, nodesMap);

        const routedPath: RoutedEdgePath | null = visualEdge.getPath(nodesMap);

        expect(routedPath).not.toBeNull();
        expect(routedPath!.waypoints.length).toBeGreaterThan(2);

        const midpointOnObstacleCenter: Point = {
            x: blockingObstacleNode.x + blockingObstacleNode.width / 2,
            y: blockingObstacleNode.y + blockingObstacleNode.height / 2,
        };

        expect(routedPath!.distanceToPoint(midpointOnObstacleCenter)).toBeGreaterThan(20);
    });

    it("should route Queue-to-Process connection as orthogonal segments with rounded corners", (): void => {
        const queueNode: VisualNode = new VisualNode("q1", 1, "Queue", "Queue 1", 0, 50);
        const processNode: VisualNode = new VisualNode("p1", 2, "Process", "SMO 1", 260, 170);

        const nodesList: VisualNode[] = [queueNode, processNode];
        const nodesMap: Map<string, VisualNode> = new Map<string, VisualNode>([
            [queueNode.id, queueNode],
            [processNode.id, processNode],
        ]);

        const queueToProcessEdge: VisualEdge = new VisualEdge("edge-qp", "q1", "p1");

        EdgeRouter.routeAllEdges([queueToProcessEdge], nodesList, nodesMap);

        const routedPath: RoutedEdgePath | null = queueToProcessEdge.getPath(nodesMap);

        expect(routedPath).not.toBeNull();
        expect(routedPath!.waypoints.length).toBeGreaterThan(2);
        expect(routedPath!.cornerRadius).toBe(12);

        for (let waypointIndex: number = 1; waypointIndex < routedPath!.waypoints.length; waypointIndex++) {
            const previousWaypoint: Point = routedPath!.waypoints[waypointIndex - 1];
            const currentWaypoint: Point = routedPath!.waypoints[waypointIndex];
            const isHorizontal: boolean = Math.abs(previousWaypoint.y - currentWaypoint.y) < 1e-6;
            const isVertical: boolean = Math.abs(previousWaypoint.x - currentWaypoint.x) < 1e-6;

            expect(isHorizontal || isVertical).toBe(true);
        }

        const previewPath: RoutedEdgePath = EdgeRouter.routePreviewEdge(
            routedPath!.waypoints[0],
            routedPath!.waypoints[routedPath!.waypoints.length - 1],
            "out",
            "in",
            queueNode.id,
            processNode.id,
            nodesList,
        );

        expect(previewPath.waypoints.length).toBeGreaterThan(2);
        expect(previewPath.cornerRadius).toBe(12);
    });
});
