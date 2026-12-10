export interface Point {
    x: number;
    y: number;
}

export interface RectangleBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

export class GeometryUtils {
    public static distance(firstPoint: Point, secondPoint: Point): number {
        const deltaX: number = secondPoint.x - firstPoint.x;
        const deltaY: number = secondPoint.y - firstPoint.y;

        return Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    }

    public static lerp(startPoint: Point, endPoint: Point, interpolationRatio: number): Point {
        return {
            x: startPoint.x + (endPoint.x - startPoint.x) * interpolationRatio,
            y: startPoint.y + (endPoint.y - startPoint.y) * interpolationRatio,
        };
    }

    public static isPointInRect(targetPoint: Point, rectangleBounds: RectangleBounds): boolean {
        return (
            targetPoint.x >= rectangleBounds.x &&
            targetPoint.x <= rectangleBounds.x + rectangleBounds.width &&
            targetPoint.y >= rectangleBounds.y &&
            targetPoint.y <= rectangleBounds.y + rectangleBounds.height
        );
    }

    public static distanceToSegment(queryPoint: Point, segmentStart: Point, segmentEnd: Point): number {
        const deltaX: number = segmentEnd.x - segmentStart.x;
        const deltaY: number = segmentEnd.y - segmentStart.y;
        const segmentLengthSquared: number = deltaX * deltaX + deltaY * deltaY;

        if (segmentLengthSquared === 0) {
            return GeometryUtils.distance(queryPoint, segmentStart);
        }

        const rawProjectionRatio: number =
            ((queryPoint.x - segmentStart.x) * deltaX + (queryPoint.y - segmentStart.y) * deltaY) /
            segmentLengthSquared;
        const clampedProjectionRatio: number = Math.max(0, Math.min(1, rawProjectionRatio));

        const projectedPoint: Point = {
            x: segmentStart.x + clampedProjectionRatio * deltaX,
            y: segmentStart.y + clampedProjectionRatio * deltaY,
        };

        return GeometryUtils.distance(queryPoint, projectedPoint);
    }
}
