import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { HotkeysModalComponent } from "./hotkeys-modal.component";
import { HotkeyService } from "../../services/hotkey.service";
import { CanvasStateService } from "../../services/canvas-state.service";
import { SimulationControllerService } from "../../services/simulation-controller.service";

describe("HotkeysModalComponent", (): void => {
    let fixture: ComponentFixture<HotkeysModalComponent>;
    let component: HotkeysModalComponent;
    let hotkeyService: HotkeyService;
    let canvasStateService: CanvasStateService;
    let controllerService: SimulationControllerService;

    beforeEach(async (): Promise<void> => {
        vi.useFakeTimers();
        await TestBed.configureTestingModule({
            imports: [HotkeysModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(HotkeysModalComponent);
        component = fixture.componentInstance;
        hotkeyService = TestBed.inject(HotkeyService);
        canvasStateService = TestBed.inject(CanvasStateService);
        controllerService = TestBed.inject(SimulationControllerService);
    });

    afterEach((): void => {
        controllerService.ngOnDestroy();
        canvasStateService.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should close the hotkey reference modal via HotkeyService", (): void => {
        hotkeyService.openHelpModal();

        expect(hotkeyService.isHelpModalOpen()).toBe(true);

        component.onCloseModal();

        expect(hotkeyService.isHelpModalOpen()).toBe(false);
    });
});
