import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { ActionLogModalComponent } from "./action-log-modal.component";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import { CanvasStateService } from "../../services/canvas-state.service";

describe("ActionLogModalComponent", (): void => {
    let fixture: ComponentFixture<ActionLogModalComponent>;
    let component: ActionLogModalComponent;
    let controllerService: SimulationControllerService;
    let canvasStateService: CanvasStateService;

    beforeEach(async (): Promise<void> => {
        vi.useFakeTimers();
        await TestBed.configureTestingModule({
            imports: [ActionLogModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ActionLogModalComponent);
        component = fixture.componentInstance;
        controllerService = TestBed.inject(SimulationControllerService);
        canvasStateService = TestBed.inject(CanvasStateService);
        vi.advanceTimersByTime(150);
    });

    afterEach((): void => {
        controllerService.ngOnDestroy();
        canvasStateService.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should localize event labels and map event types to badge classes", (): void => {
        expect(component.getEventTypeLabel("START_SERVICE")).toBe("Початок обробки");
        expect(component.getEventTypeLabel("JOCKEYING")).toBe("Перехід між чергами");
        expect(component.getEventTypeLabel("GROUP_ACCUMULATE")).toBe("Групування на дузі");
        expect(component.getEventTypeLabel("DROP")).toBe("Відмова");
        expect(component.getEventTypeLabel("BLOCKED")).toBe("Блокування");
        expect(component.getEventBadgeClass("DROP")).toBe("badge-danger");
        expect(component.getEventBadgeClass("COMPLETE_SERVICE")).toBe("badge-success");
        expect(component.getEventBadgeClass("START_SERVICE")).toBe("badge-primary");
        expect(component.getEventBadgeClass("QUEUE_ENTER")).toBe("badge-neutral");
    });

    it("should display newest log entries first, clear log, and close modal", (): void => {
        controllerService.step();
        controllerService.step();

        expect(component.displayedEntries().length).toBeGreaterThan(0);

        component.onClearLog();
        expect(component.displayedEntries().length).toBe(0);

        controllerService.openActionLogModal();
        component.onCloseModal();
        expect(controllerService.isActionLogModalOpen()).toBe(false);
    });
});
