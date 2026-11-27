import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { CanvasViewportComponent } from "./canvas-viewport.component";
import { CanvasStateService } from "../../services/canvas-state.service";
import { SimulationControllerService } from "../../services/simulation-controller.service";

function createStubbedCanvasContext(): CanvasRenderingContext2D {
    return {
        save: vi.fn(),
        restore: vi.fn(),
        resetTransform: vi.fn(),
        scale: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        transform: vi.fn(),
        setTransform: vi.fn(),
        clip: vi.fn(),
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
        measureText: vi.fn((): TextMetrics => ({ width: 24 }) as TextMetrics),
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        font: "",
    } as unknown as CanvasRenderingContext2D;
}

describe("CanvasViewportComponent", (): void => {
    let fixture: ComponentFixture<CanvasViewportComponent>;
    let component: CanvasViewportComponent;
    let canvasStateService: CanvasStateService;
    let controllerService: SimulationControllerService;
    let originalResizeObserver: typeof ResizeObserver | undefined;
    let originalGetContext: typeof HTMLCanvasElement.prototype.getContext;

    beforeEach(async (): Promise<void> => {
        vi.useFakeTimers();

        originalResizeObserver = globalThis.ResizeObserver;
        globalThis.ResizeObserver = class MockResizeObserver {
            public observe: () => void = vi.fn();
            public unobserve: () => void = vi.fn();
            public disconnect: () => void = vi.fn();
        } as unknown as typeof ResizeObserver;

        originalGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = vi.fn((): CanvasRenderingContext2D => {
            return createStubbedCanvasContext();
        }) as unknown as typeof HTMLCanvasElement.prototype.getContext;

        await TestBed.configureTestingModule({
            imports: [CanvasViewportComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(CanvasViewportComponent);
        component = fixture.componentInstance;
        canvasStateService = TestBed.inject(CanvasStateService);
        controllerService = TestBed.inject(SimulationControllerService);
        fixture.detectChanges();
        vi.advanceTimersByTime(150);
    });

    afterEach((): void => {
        component.ngOnDestroy();
        controllerService.ngOnDestroy();
        canvasStateService.ngOnDestroy();
        HTMLCanvasElement.prototype.getContext = originalGetContext;

        if (originalResizeObserver !== undefined) {
            globalThis.ResizeObserver = originalResizeObserver;
        }

        vi.useRealTimers();
    });

    it("should initialize viewport canvas and drop dragged simulation elements onto canvas", (): void => {
        const initialCount: number = canvasStateService.nodesCount();
        const dropEvent: DragEvent = {
            preventDefault: vi.fn(),
            clientX: 300,
            clientY: 200,
            dataTransfer: {
                getData: (): string => "Queue",
            },
        } as unknown as DragEvent;

        component.onDrop(dropEvent);

        expect(canvasStateService.nodesCount()).toBe(initialCount + 1);
    });

    it("should forward dragOver effect and keyboard events cleanly", (): void => {
        const mockTransfer: { dropEffect: string } = { dropEffect: "" };
        const dragOverEvent: DragEvent = {
            preventDefault: vi.fn(),
            dataTransfer: mockTransfer,
        } as unknown as DragEvent;

        component.onDragOver(dragOverEvent);
        expect(mockTransfer.dropEffect).toBe("copy");

        const keyEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "?", code: "Slash", shiftKey: true });
        component.onKeyDown(keyEvent);

        expect(component.hotkeyService.isHelpModalOpen()).toBe(true);
    });
});
