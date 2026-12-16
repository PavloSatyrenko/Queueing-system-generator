import { describe, it, expect, vi } from "vitest";
import { CanvasManager } from "./canvas-manager";
import { VisualNode } from "./visual-elements/visual-node";
import { VisualEdge } from "./visual-elements/visual-edge";
import { Point } from "./geometry/point";

function createStubCanvasElement(): HTMLCanvasElement {
    const mockContext: CanvasRenderingContext2D = {
        save: vi.fn(),
        restore: vi.fn(),
        resetTransform: vi.fn(),
        scale: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        clearRect: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        quadraticCurveTo: vi.fn(),
        closePath: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        arc: vi.fn(),
        fillText: vi.fn(),
        roundRect: vi.fn(),
        setLineDash: vi.fn(),
        measureText: vi.fn((): TextMetrics => ({ width: 20 }) as TextMetrics),
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        font: "",
    } as unknown as CanvasRenderingContext2D;

    return {
        width: 800,
        height: 600,
        clientWidth: 800,
        clientHeight: 600,
        style: { width: "800px", height: "600px" },
        parentElement: null,
        getContext: vi.fn((): CanvasRenderingContext2D => mockContext),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getBoundingClientRect: vi.fn(
            (): DOMRect => ({
                left: 0,
                top: 0,
                width: 800,
                height: 600,
                right: 800,
                bottom: 600,
                x: 0,
                y: 0,
                toJSON: (): object => ({}),
            }),
        ),
    } as unknown as HTMLCanvasElement;
}

describe("CanvasManager", (): void => {
    it("should enforce strict queueing network topology connection rules", (): void => {
        const canvasManager: CanvasManager = new CanvasManager();
        const createNode: VisualNode = new VisualNode("c1", 1, "Create", "Source", 0, 0);
        const queueNodeOne: VisualNode = new VisualNode("q1", 2, "Queue", "Queue1", 200, 0);
        const processNodeOne: VisualNode = new VisualNode("p1", 4, "Process", "Proc1", 400, 0);
        const processNodeTwo: VisualNode = new VisualNode("p2", 5, "Process", "Proc2", 400, 150);
        const disposeNode: VisualNode = new VisualNode("d1", 6, "Dispose", "Exit", 600, 0);

        canvasManager.setTopology([createNode, queueNodeOne, processNodeOne, processNodeTwo, disposeNode], []);

        expect(canvasManager.canConnectNodes("c1", "c1").valid).toBe(false);
        expect(canvasManager.canConnectNodes("q1", "d1").valid).toBe(false);
        expect(canvasManager.canConnectNodes("c1", "q1").valid).toBe(true);
        expect(canvasManager.canConnectNodes("q1", "p1").valid).toBe(true);

        const queueEdgeAdded: boolean = canvasManager.addEdge(new VisualEdge("e-qp", "q1", "p1"));

        expect(queueEdgeAdded).toBe(true);
        expect(canvasManager.canConnectNodes("q1", "p1").valid).toBe(false);
        expect(canvasManager.canConnectNodes("q1", "p2").valid).toBe(false);
        expect(canvasManager.canConnectNodes("d1", "p1").valid).toBe(false);
        expect(canvasManager.canConnectNodes("p1", "c1").valid).toBe(false);
        expect(canvasManager.canConnectNodes("missing", "p1").valid).toBe(false);

        queueNodeOne.params["jockeyingTargetNodeId"] = "p2";
        const blockingEdge: VisualEdge = new VisualEdge("e-cp", "c1", "p1", "out-0", "in-0", 1, 1, 1, {
            mode: "CHANNEL_COMPARE",
            targetNodeId: "p2",
            operator: ">=",
            threshold: 1,
        });
        canvasManager.addEdge(blockingEdge);
        canvasManager.removeNode("p2");

        expect(queueNodeOne.params["jockeyingTargetNodeId"]).toBeUndefined();
        expect(blockingEdge.blocking.targetNodeId).toBe("p1");
    });

    it("should manage nodes, edges, zoom, coordinate conversion, and callbacks", (): void => {
        const canvasManager: CanvasManager = new CanvasManager();
        const stubCanvas: HTMLCanvasElement = createStubCanvasElement();
        const topologyCallback = vi.fn();
        const zoomCallback = vi.fn();

        canvasManager.init(stubCanvas, {
            onTopologyChanged: topologyCallback,
            onZoomChanged: zoomCallback,
        });

        const firstNode: VisualNode = new VisualNode("n1", 1, "Create", "Source", 100, 100);
        const secondNode: VisualNode = new VisualNode("n2", 2, "Dispose", "Exit", 300, 100);

        canvasManager.addNode(firstNode);
        canvasManager.addNode(secondNode);

        expect(canvasManager.nodes.length).toBe(2);
        expect(canvasManager.selectedTarget?.type).toBe("node");
        expect(topologyCallback).toHaveBeenCalledTimes(2);

        canvasManager.zoomAroundCenter(1.5);
        expect(canvasManager.zoom).toBeCloseTo(1.5, 4);
        expect(zoomCallback).toHaveBeenCalled();

        const worldPoint: Point = canvasManager.screenToWorld({ x: canvasManager.panX, y: canvasManager.panY });

        expect(worldPoint.x).toBeCloseTo(0, 4);
        expect(worldPoint.y).toBeCloseTo(0, 4);

        canvasManager.resetView();
        expect(canvasManager.zoom).toBe(1.0);

        canvasManager.removeNode("n1");
        expect(canvasManager.nodes.length).toBe(1);

        canvasManager.destroy();
    });

    it("should support multi-node selection, group movement, and batch deletion", (): void => {
        const canvasManager: CanvasManager = new CanvasManager();
        const firstNode: VisualNode = new VisualNode("n1", 1, "Create", "Source", 50, 100);
        const secondNode: VisualNode = new VisualNode("n2", 2, "Queue", "Queue 1", 250, 100);
        const thirdNode: VisualNode = new VisualNode("n3", 3, "Dispose", "Exit", 450, 100);
        const connectingEdge: VisualEdge = new VisualEdge("e1", "n1", "n2");

        canvasManager.setTopology([firstNode, secondNode, thirdNode], [connectingEdge]);

        canvasManager.selectNode(firstNode);
        canvasManager.toggleNodeSelection(secondNode);

        expect(canvasManager.selectedTarget?.type).toBe("nodes");
        expect(canvasManager.getSelectedNodes().length).toBe(2);

        const didMove: boolean = canvasManager.moveSelectedNodesBy(40, -25);

        expect(didMove).toBe(true);
        expect(firstNode.x).toBe(90);
        expect(firstNode.y).toBe(75);
        expect(secondNode.x).toBe(290);
        expect(secondNode.y).toBe(75);
        expect(thirdNode.x).toBe(450);
        expect(thirdNode.y).toBe(100);

        const didRemove: boolean = canvasManager.removeSelectedNodes();

        expect(didRemove).toBe(true);
        expect(canvasManager.nodes.length).toBe(1);
        expect(canvasManager.nodes[0].id).toBe("n3");
        expect(canvasManager.edges.length).toBe(0);
        expect(canvasManager.selectedTarget).toBeNull();

        canvasManager.selectAllNodes();
        expect(canvasManager.selectedTarget?.type).toBe("node");
    });

    it("should scale particle speed with animation speed and avoid overlapping spawns on the same edge", (): void => {
        const canvasManager: CanvasManager = new CanvasManager();
        const firstNode: VisualNode = new VisualNode("n1", 1, "Create", "Source", 0, 0);
        const secondNode: VisualNode = new VisualNode("n2", 2, "Dispose", "Exit", 300, 0);
        const connectingEdge: VisualEdge = new VisualEdge("e1", "n1", "n2");

        canvasManager.setTopology([firstNode, secondNode], [connectingEdge]);

        canvasManager.setAnimationSpeed(1);
        const lowSpeedMultiplier: number = canvasManager.getParticleSpeedMultiplier();

        canvasManager.setAnimationSpeed(50);
        const highSpeedMultiplier: number = canvasManager.getParticleSpeedMultiplier();

        expect(highSpeedMultiplier).toBeGreaterThan(lowSpeedMultiplier * 4);

        canvasManager.spawnParticle("n1", "n2");
        canvasManager.spawnParticle("n1", "n2");
        expect(canvasManager.particles.length).toBe(1);

        canvasManager.particles[0].update(highSpeedMultiplier);
        expect(canvasManager.particles[0].progress).toBeGreaterThan(0.16);

        canvasManager.spawnParticle("n1", "n2");
        expect(canvasManager.particles.length).toBe(2);
    });
});
