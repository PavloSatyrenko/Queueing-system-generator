export interface Point {
    x: number;
    y: number;
}

export class GeometryUtils {
    public static distance(p1: Point, p2: Point): number {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    public static lerp(p1: Point, p2: Point, t: number): Point {
        return {
            x: p1.x + (p2.x - p1.x) * t,
            y: p1.y + (p2.y - p1.y) * t,
        };
    }

    public static isPointInRect(p: Point, rect: { x: number; y: number; width: number; height: number }): boolean {
        return p.x >= rect.x && p.x <= rect.x + rect.width && p.y >= rect.y && p.y <= rect.y + rect.height;
    }

    public static distanceToSegment(p: Point, a: Point, b: Point): number {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;

        if (l2 === 0) {
            return GeometryUtils.distance(p, a);
        }

        let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
        t = Math.max(0, Math.min(1, t));

        return GeometryUtils.distance(p, { x: a.x + t * dx, y: a.y + t * dy });
    }
}
