import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { ToolbarComponent } from "./toolbar.component";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import { CanvasStateService } from "../../services/canvas-state.service";
import { HotkeyService } from "../../services/hotkey.service";

describe("ToolbarComponent", (): void => {
    let fixture: ComponentFixture<ToolbarComponent>;
    let component: ToolbarComponent;
    let controllerService: SimulationControllerService;
    let canvasStateService: CanvasStateService;
    let hotkeyService: HotkeyService;

    beforeEach(async (): Promise<void> => {
        vi.useFakeTimers();
        await TestBed.configureTestingModule({
            imports: [ToolbarComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ToolbarComponent);
        component = fixture.componentInstance;
        controllerService = TestBed.inject(SimulationControllerService);
        canvasStateService = TestBed.inject(CanvasStateService);
        hotkeyService = TestBed.inject(HotkeyService);
        vi.advanceTimersByTime(150);
    });

    afterEach((): void => {
        controllerService.ngOnDestroy();
        canvasStateService.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should update scheduling algorithm, duration, and modal state actions", (): void => {
        component.onAlgorithmChange("EVENT_CALENDAR");
        expect(controllerService.schedulingAlgorithm()).toBe("EVENT_CALENDAR");

        component.onDurationChange(450);
        expect(controllerService.duration()).toBe(450);

        component.onSpeedChange(45);
        expect(controllerService.speed()).toBe(45);
        expect(canvasStateService.canvasManager.getParticleSpeedMultiplier()).toBeGreaterThan(5);

        component.onViewResults();
        expect(controllerService.isReportModalOpen()).toBe(true);

        component.onOpenActionLog();
        expect(controllerService.isActionLogModalOpen()).toBe(true);

        component.onOpenHotkeysHelp();
        expect(hotkeyService.isHelpModalOpen()).toBe(true);
    });

    it("should manage custom schema saving workflow and preset switching", (): void => {
        component.onStartSaveSchema();
        expect(component.isNamingSchema).toBe(true);

        component.draftSchemaTitle = "My Custom Queue";
        component.onConfirmSaveSchema();

        expect(component.isNamingSchema).toBe(false);
        expect(controllerService.customSchemas().length).toBeGreaterThan(0);

        component.onSelectPreset("hospital-triage");
        expect(controllerService.activePresetId()).toBe("hospital-triage");
    });
});
