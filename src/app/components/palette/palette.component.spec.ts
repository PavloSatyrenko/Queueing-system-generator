import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { PaletteComponent, PaletteItem } from "./palette.component";
import { CanvasStateService } from "../../services/canvas-state.service";

describe("PaletteComponent", (): void => {
    let fixture: ComponentFixture<PaletteComponent>;
    let component: PaletteComponent;
    let canvasStateService: CanvasStateService;

    beforeEach(async (): Promise<void> => {
        vi.useFakeTimers();
        await TestBed.configureTestingModule({
            imports: [PaletteComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(PaletteComponent);
        component = fixture.componentInstance;
        canvasStateService = TestBed.inject(CanvasStateService);
    });

    afterEach((): void => {
        canvasStateService.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should expose all 4 queueing element cards and insert clicked card onto canvas", (): void => {
        expect(component.items.length).toBe(4);

        const queueCardItem: PaletteItem = component.items[1];

        expect(queueCardItem.type).toBe("Queue");

        component.onCardClick(queueCardItem);

        expect(canvasStateService.nodesCount()).toBe(1);
    });

    it("should populate drag transfer payload on drag start", (): void => {
        const setDataSpy = vi.fn();
        const mockDataTransfer: { setData: typeof setDataSpy; effectAllowed: string } = {
            setData: setDataSpy,
            effectAllowed: "",
        };
        const dragEvent: DragEvent = {
            dataTransfer: mockDataTransfer,
        } as unknown as DragEvent;

        component.onDragStart(dragEvent, component.items[2]);

        expect(setDataSpy).toHaveBeenCalledWith("text/plain", "Process");
        expect(mockDataTransfer.effectAllowed).toBe("copy");
    });
});
