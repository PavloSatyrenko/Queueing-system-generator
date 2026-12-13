import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { ResultsModalComponent, VerificationRow } from "./results-modal.component";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import { CanvasStateService } from "../../services/canvas-state.service";
import { VisualNode } from "../../cad-canvas/visual-elements/visual-node";

describe("ResultsModalComponent", (): void => {
    let fixture: ComponentFixture<ResultsModalComponent>;
    let component: ResultsModalComponent;
    let controllerService: SimulationControllerService;
    let canvasStateService: CanvasStateService;

    beforeEach(async (): Promise<void> => {
        vi.useFakeTimers();
        await TestBed.configureTestingModule({
            imports: [ResultsModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ResultsModalComponent);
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

    it("should compute Lecture 5 analytical comparison including Queue 1 meanQueue", (): void => {
        controllerService.updateDuration(1000);
        controllerService.runFast();
        vi.advanceTimersByTime(30);

        const verificationRows: VerificationRow[] = component.getVerificationData();

        expect(verificationRows.length).toBe(4);
        expect(component.hasVerificationMatches()).toBe(true);

        const smoOneRow: VerificationRow | undefined = verificationRows.find(
            (row: VerificationRow): boolean => row.name === "SMO 1",
        );

        expect(smoOneRow).toBeDefined();
        expect(smoOneRow!.simulated).toBeDefined();
        expect(smoOneRow!.simulated!.meanQueue).toBeGreaterThan(0);
        expect(typeof smoOneRow!.isWithinTolerance).toBe("boolean");

        controllerService.reset();
        controllerService.openReportModal();

        const resetRows: VerificationRow[] = component.getVerificationData();

        expect(resetRows.every((row: VerificationRow): boolean => row.isWithinTolerance === false)).toBe(true);
    });

    it("should switch modal tabs and close via controller service", (): void => {
        component.setTab("ELEMENTS");
        expect(component.activeTab).toBe("ELEMENTS");

        component.setChartMetric("UTILIZATION");
        expect(component.chartMetric).toBe("UTILIZATION");

        controllerService.openReportModal();
        component.onClose();
        expect(controllerService.isReportModalOpen()).toBe(false);

        canvasStateService.clearAll();
        const customNode: VisualNode = canvasStateService.addNodeAt("Process", 100, 100);
        customNode.name = "SMO 10";
        controllerService.openReportModal();

        expect(component.hasVerificationMatches()).toBe(false);
    });
});
