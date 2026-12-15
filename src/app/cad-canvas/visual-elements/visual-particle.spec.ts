import { describe, it, expect, vi } from "vitest";
import { VisualParticle } from "./visual-particle";
import { RoutedEdgePath } from "../geometry/edge-router";

function createMockCanvasContext(): CanvasRenderingContext2D {
    return {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
    } as unknown as CanvasRenderingContext2D;
}

describe("VisualParticle", (): void => {
    it("should advance along routed edge path until finished", (): void => {
        const routedPath: RoutedEdgePath = new RoutedEdgePath([
            { x: 0, y: 0 },
            { x: 100, y: 0 },
        ]);
        const particle: VisualParticle = new VisualParticle(routedPath, 0.4, "#4b9460");

        expect(particle.progress).toBe(0);
        expect(particle.isFinished).toBe(false);

        particle.update();
        expect(particle.progress).toBeCloseTo(0.4, 5);
        expect(particle.isFinished).toBe(false);

        particle.update();
        particle.update();
        expect(particle.progress).toBe(1.0);
        expect(particle.isFinished).toBe(true);
    });

    it("should draw particle circle primitives on the 2D canvas context", (): void => {
        const routedPath: RoutedEdgePath = new RoutedEdgePath([
            { x: 10, y: 20 },
            { x: 110, y: 20 },
        ]);
        const particle: VisualParticle = new VisualParticle(routedPath, 0.5);
        const mockContext: CanvasRenderingContext2D = createMockCanvasContext();

        particle.update();
        particle.render(mockContext);

        expect(mockContext.save).toHaveBeenCalledTimes(1);
        expect(mockContext.arc).toHaveBeenCalledTimes(2);
        expect(mockContext.restore).toHaveBeenCalledTimes(1);
    });

    it("should scale movement speed with the provided multiplier", (): void => {
        const routedPath: RoutedEdgePath = new RoutedEdgePath([
            { x: 0, y: 0 },
            { x: 200, y: 0 },
        ]);
        const particle: VisualParticle = new VisualParticle(routedPath, 0.1, "#4b9460", "edge-1");

        particle.update(3.5);
        expect(particle.progress).toBeCloseTo(0.35, 5);
        expect(particle.edgeId).toBe("edge-1");
        expect(particle.isFinished).toBe(false);
    });
});
