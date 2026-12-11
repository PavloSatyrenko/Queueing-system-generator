import {
    Component,
    ElementRef,
    ViewChild,
    AfterViewInit,
    OnDestroy,
    inject,
    HostListener
} from "@angular/core";
import { Point } from "../../cad-canvas/geometry/point";
import { CanvasStateService } from "../../services/canvas-state.service";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import { HotkeyService } from "../../services/hotkey.service";

@Component({
    selector: "app-canvas-viewport",
    imports: [],
    templateUrl: "./canvas-viewport.component.html",
    styleUrl: "./canvas-viewport.component.css"
})
export class CanvasViewportComponent implements AfterViewInit, OnDestroy {
    @ViewChild("canvasRef", { static: true })
    public canvasRef!: ElementRef<HTMLCanvasElement>;

    public readonly canvasState: CanvasStateService = inject(CanvasStateService);
    public readonly simService: SimulationControllerService = inject(SimulationControllerService);
    public readonly hotkeyService: HotkeyService = inject(HotkeyService);

    private resizeObserver: ResizeObserver | null = null;

    public ngAfterViewInit(): void {
        const canvasElement: HTMLCanvasElement = this.canvasRef.nativeElement;
        this.canvasState.init(canvasElement);

        this.resizeObserver = new ResizeObserver(() => {
            this.canvasState.canvasManager.resizeToParent();
        });

        if (canvasElement.parentElement) {
            this.resizeObserver.observe(canvasElement.parentElement);
        }
    }

    public ngOnDestroy(): void {
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
        }

        this.canvasState.canvasManager.destroy();
    }

    public onDragOver(dragEvent: DragEvent): void {
        dragEvent.preventDefault();

        if (dragEvent.dataTransfer) {
            dragEvent.dataTransfer.dropEffect = "copy";
        }
    }

    public onDrop(dragEvent: DragEvent): void {
        dragEvent.preventDefault();

        const nodeTypeString: string | undefined = dragEvent.dataTransfer?.getData("text/plain");

        if (!nodeTypeString) {
            return;
        }

        const validTypesList: string[] = ["Create", "Queue", "Process", "Dispose"];

        if (!validTypesList.includes(nodeTypeString)) {
            return;
        }

        const canvasBoundingRect: DOMRect = this.canvasRef.nativeElement.getBoundingClientRect();
        const screenXCoordinate: number = dragEvent.clientX - canvasBoundingRect.left;
        const screenYCoordinate: number = dragEvent.clientY - canvasBoundingRect.top;

        const worldCoordinates: Point = this.canvasState.canvasManager.screenToWorld({
            x: screenXCoordinate,
            y: screenYCoordinate
        });

        this.canvasState.addNodeAt(
            nodeTypeString as "Create" | "Queue" | "Process" | "Dispose",
            worldCoordinates.x - 65,
            worldCoordinates.y - 40
        );
    }

    @HostListener("window:keydown", ["$event"])
    public onKeyDown(keyboardEvent: KeyboardEvent): void {
        this.hotkeyService.handleKeyboardEvent(keyboardEvent);
    }
}
