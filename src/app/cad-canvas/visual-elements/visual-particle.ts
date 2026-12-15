import { Point } from "../geometry/point";
import { RoutedEdgePath } from "../geometry/edge-router";
import { CANVAS_THEME } from "./canvas-theme";

export class VisualParticle {
    public readonly edgeId: string;
    public routedPath: RoutedEdgePath;
    public progress: number = 0;
    public speed: number = 0.02;
    public color: string;
    public isFinished: boolean = false;

    public constructor(
        routedPath: RoutedEdgePath,
        speed: number = 0.025,
        color: string = CANVAS_THEME.particle.fill,
        edgeId: string = "",
    ) {
        this.routedPath = routedPath;
        this.speed = speed;
        this.color = color;
        this.edgeId = edgeId;
    }

    public update(speedMultiplier: number = 1): void {
        const clampedMultiplier: number = Math.max(0.1, speedMultiplier);
        this.progress += this.speed * clampedMultiplier;

        if (this.progress >= 1.0) {
            this.progress = 1.0;
            this.isFinished = true;
        }
    }

    public render(canvasContext: CanvasRenderingContext2D): void {
        const positionPoint: Point = this.routedPath.evaluate(this.progress);
        const particleRadius: number = CANVAS_THEME.particle.radius;

        canvasContext.save();

        canvasContext.fillStyle = this.color;
        canvasContext.strokeStyle = CANVAS_THEME.particle.glowColor;
        canvasContext.lineWidth = 1.2;
        canvasContext.beginPath();
        canvasContext.arc(positionPoint.x, positionPoint.y, particleRadius, 0, Math.PI * 2);
        canvasContext.fill();
        canvasContext.stroke();

        canvasContext.fillStyle = "#e2e5ea";
        canvasContext.beginPath();
        canvasContext.arc(positionPoint.x, positionPoint.y, particleRadius * 0.4, 0, Math.PI * 2);
        canvasContext.fill();

        canvasContext.restore();
    }
}
