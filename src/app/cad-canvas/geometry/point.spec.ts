import { describe, it, expect } from "vitest";
import { GeometryUtils, Point } from "./point";

describe("GeometryUtils", (): void => {
    it("should calculate Euclidean distance and linear interpolation accurately", (): void => {
        const originPoint: Point = { x: 0, y: 0 };
        const targetPoint: Point = { x: 3, y: 4 };

        expect(GeometryUtils.distance(originPoint, targetPoint)).toBe(5);

        const midpoint: Point = GeometryUtils.lerp(originPoint, targetPoint, 0.5);

        expect(midpoint.x).toBeCloseTo(1.5, 5);
        expect(midpoint.y).toBeCloseTo(2.0, 5);
    });

    it("should detect whether point lies within rectangle bounds", (): void => {
        const boundingRect: { x: number; y: number; width: number; height: number } = {
            x: 10,
            y: 20,
            width: 100,
            height: 50,
        };

        expect(GeometryUtils.isPointInRect({ x: 50, y: 40 }, boundingRect)).toBe(true);
        expect(GeometryUtils.isPointInRect({ x: 10, y: 20 }, boundingRect)).toBe(true);
        expect(GeometryUtils.isPointInRect({ x: 5, y: 40 }, boundingRect)).toBe(false);
        expect(GeometryUtils.isPointInRect({ x: 50, y: 80 }, boundingRect)).toBe(false);
    });

    it("should compute shortest distance from point to segment including degenerate segment", (): void => {
        const segmentStart: Point = { x: 0, y: 0 };
        const segmentEnd: Point = { x: 10, y: 0 };

        expect(GeometryUtils.distanceToSegment({ x: 5, y: 3 }, segmentStart, segmentEnd)).toBeCloseTo(3, 5);
        expect(GeometryUtils.distanceToSegment({ x: 14, y: 3 }, segmentStart, segmentEnd)).toBeCloseTo(5, 5);
        expect(GeometryUtils.distanceToSegment({ x: 3, y: 4 }, segmentStart, segmentStart)).toBeCloseTo(5, 5);
    });
});
