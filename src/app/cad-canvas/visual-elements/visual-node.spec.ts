import { describe, it, expect, vi } from "vitest";
import { VisualNode, VisualPort } from "./visual-node";

function createMockNodeCanvasContext(): CanvasRenderingContext2D {
    return {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        quadraticCurveTo: vi.fn(),
        closePath: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        arc: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fillText: vi.fn(),
        roundRect: vi.fn(),
        setLineDash: vi.fn(),
        measureText: vi.fn((): TextMetrics => ({ width: 20 }) as TextMetrics),
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        font: "",
        textAlign: "left",
        textBaseline: "alphabetic",
    } as unknown as CanvasRenderingContext2D;
}

describe("VisualNode", (): void => {
    it("should compute dimensions by element type and channel count", (): void => {
        const createNode: VisualNode = new VisualNode("n1", 1, "Create", "Source", 10, 20);
        const singleChannelProcess: VisualNode = new VisualNode("n2", 2, "Process", "Proc1", 10, 20, {
            channelsCount: 1,
        });
        const threeChannelProcess: VisualNode = new VisualNode("n3", 3, "Process", "Proc3", 10, 20, {
            channelsCount: 3,
        });
        const groupedProcess: VisualNode = new VisualNode("n4", 4, "Process", "Proc6", 10, 20, {
            channelsCount: 6,
        });

        expect(createNode.width).toBe(148);
        expect(createNode.height).toBe(84);
        expect(singleChannelProcess.height).toBe(98);
        expect(threeChannelProcess.height).toBe(152);
        expect(groupedProcess.height).toBe(98);
    });

    it("should expose input and output ports according to node role and support hit testing", (): void => {
        const createNode: VisualNode = new VisualNode("n1", 1, "Create", "Source", 0, 0);
        const queueNode: VisualNode = new VisualNode("n2", 2, "Queue", "Queue", 200, 100);
        const disposeNode: VisualNode = new VisualNode("n3", 3, "Dispose", "Exit", 400, 100);

        expect(createNode.getPorts().map((port: VisualPort): string => port.type)).toEqual(["out"]);
        expect(queueNode.getPorts().map((port: VisualPort): string => port.type)).toEqual(["in", "out"]);
        expect(disposeNode.getPorts().map((port: VisualPort): string => port.type)).toEqual(["in"]);

        const outputPort: VisualPort | undefined = queueNode.getPort("out-0");

        expect(outputPort).toBeDefined();
        expect(queueNode.findPortAt({ x: outputPort!.x + 3, y: outputPort!.y }, 10)?.id).toBe("out-0");
        expect(queueNode.containsPoint({ x: 250, y: 130 })).toBe(true);
        expect(queueNode.containsPoint({ x: 100, y: 130 })).toBe(false);
    });

    it("should render all visual node types cleanly onto a 2D context", (): void => {
        const mockContext: CanvasRenderingContext2D = createMockNodeCanvasContext();
        const processNode: VisualNode = new VisualNode("n5", 5, "Process", "Worker", 50, 50, {
            channelsCount: 2,
        });

        processNode.isSelected = true;
        processNode.render(mockContext);

        expect(mockContext.save).toHaveBeenCalled();
        expect(mockContext.fillText).toHaveBeenCalled();
        expect(mockContext.restore).toHaveBeenCalled();

        const queueConnectedContext: CanvasRenderingContext2D = createMockNodeCanvasContext();

        processNode.render(queueConnectedContext, true);

        expect(queueConnectedContext.save).toHaveBeenCalled();
        expect(queueConnectedContext.restore).toHaveBeenCalled();
    });
});
