import { describe, it, expect, vi } from "vitest";
import { VisualEdge } from "./visual-edge";
import { VisualNode } from "./visual-node";

function createMockEdgeCanvasContext(): CanvasRenderingContext2D {
    return {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        quadraticCurveTo: vi.fn(),
        closePath: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        fillText: vi.fn(),
        roundRect: vi.fn(),
        setLineDash: vi.fn(),
        measureText: vi.fn((): TextMetrics => ({ width: 32 }) as TextMetrics),
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        shadowBlur: 0,
        lineJoin: "round",
        lineCap: "round",
        font: "",
        textAlign: "left",
        textBaseline: "alphabetic",
    } as unknown as CanvasRenderingContext2D;
}

describe("VisualEdge", (): void => {
    it("should compute route path, hit detection, and branch badge labels", (): void => {
        const sourceNode: VisualNode = new VisualNode("source", 1, "Process", "Router", 0, 100, {
            routingStrategy: "PROBABILISTIC",
        });
        const targetNode: VisualNode = new VisualNode("target", 2, "Dispose", "Exit", 260, 100);
        const nodesMap: Map<string, VisualNode> = new Map<string, VisualNode>([
            [sourceNode.id, sourceNode],
            [targetNode.id, targetNode],
        ]);

        const visualEdge: VisualEdge = new VisualEdge("edge-1", "source", "target", "out-0", "in-0", 0.35, 2, 2, {
            mode: "TARGET_FULL",
        });

        expect(visualEdge.getPath(nodesMap)).not.toBeNull();
        expect(visualEdge.isHit({ x: 200, y: 100 + sourceNode.height / 2 }, nodesMap, 12)).toBe(true);
        expect(visualEdge.isHit({ x: 200, y: 350 }, nodesMap, 10)).toBe(false);

        const badgeText: string = visualEdge.getBadgeText(nodesMap, 2);

        expect(badgeText).toContain("p=0.35");
        expect(badgeText).toContain("1/2 (1->2)");
        expect(badgeText).toContain("B:full");
        expect(visualEdge.hasNumericArcParameter(nodesMap)).toBe(true);
    });

    it("should render grouping arc parameter badge and slash marker with live buffer count", (): void => {
        const sourceNode: VisualNode = new VisualNode("source", 1, "Process", "Station", 0, 100);
        const targetNode: VisualNode = new VisualNode("target", 2, "Dispose", "Exit", 260, 100);
        const nodesMap: Map<string, VisualNode> = new Map<string, VisualNode>([
            [sourceNode.id, sourceNode],
            [targetNode.id, targetNode],
        ]);

        const groupingEdge: VisualEdge = new VisualEdge(
            "edge-group",
            "source",
            "target",
            "out-0",
            "in-0",
            1.0,
            1,
            1,
            undefined,
            5,
        );

        expect(groupingEdge.hasNumericArcParameter(nodesMap)).toBe(true);
        expect(groupingEdge.getBadgeText(nodesMap, 1)).toBe("5 (5->1)");

        const mockContext: CanvasRenderingContext2D = createMockEdgeCanvasContext();
        groupingEdge.render(mockContext, nodesMap, 1, true);

        expect(mockContext.stroke).toHaveBeenCalled();
        expect(mockContext.fillText).toHaveBeenCalled();
    });

    it("should suppress blocking badge and arrowhead when source node is a Queue and target is a Process", (): void => {
        const queueNode: VisualNode = new VisualNode("queue", 1, "Queue", "Buffer", 0, 100);
        const processNode: VisualNode = new VisualNode("proc", 2, "Process", "Server", 260, 100);
        const nodesMap: Map<string, VisualNode> = new Map<string, VisualNode>([
            [queueNode.id, queueNode],
            [processNode.id, processNode],
        ]);

        const queueToProcessEdge: VisualEdge = new VisualEdge(
            "edge-qp",
            "queue",
            "proc",
            "out-0",
            "in-0",
            1.0,
            1,
            1,
            {
                mode: "TARGET_FULL",
            },
        );

        expect(queueToProcessEdge.isQueueToProcessConnection(nodesMap)).toBe(true);
        expect(queueToProcessEdge.getBadgeText(nodesMap, 1)).toBe("");

        const mockContext: CanvasRenderingContext2D = createMockEdgeCanvasContext();
        queueToProcessEdge.isSelected = true;
        queueToProcessEdge.render(mockContext, nodesMap, 1, true);
        queueToProcessEdge.renderBadgeLayer(mockContext, nodesMap, 1);

        expect(mockContext.stroke).toHaveBeenCalled();
        expect(mockContext.fill).not.toHaveBeenCalled();
        expect(mockContext.rotate).not.toHaveBeenCalled();
    });

    it("should render arrowhead for directed arc edges such as Process to Dispose", (): void => {
        const processNode: VisualNode = new VisualNode("proc", 1, "Process", "Server", 0, 100);
        const disposeNode: VisualNode = new VisualNode("disp", 2, "Dispose", "Exit", 260, 100);
        const nodesMap: Map<string, VisualNode> = new Map<string, VisualNode>([
            [processNode.id, processNode],
            [disposeNode.id, disposeNode],
        ]);

        const processToDisposeEdge: VisualEdge = new VisualEdge("edge-pd", "proc", "disp");

        expect(processToDisposeEdge.isQueueToProcessConnection(nodesMap)).toBe(false);

        const mockContext: CanvasRenderingContext2D = createMockEdgeCanvasContext();
        processToDisposeEdge.render(mockContext, nodesMap, 1, false);

        expect(mockContext.stroke).toHaveBeenCalled();
        expect(mockContext.fill).toHaveBeenCalled();
        expect(mockContext.rotate).toHaveBeenCalled();
    });
});
