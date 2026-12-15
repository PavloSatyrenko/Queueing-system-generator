import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed } from "@angular/core/testing";
import { HotkeyService } from "./hotkey.service";
import { CanvasStateService } from "./canvas-state.service";
import { SimulationControllerService } from "./simulation-controller.service";

describe("HotkeyService", (): void => {
    let hotkeyService: HotkeyService;
    let canvasStateService: CanvasStateService;
    let simulationControllerService: SimulationControllerService;

    beforeEach((): void => {
        vi.useFakeTimers();
        TestBed.configureTestingModule({});
        canvasStateService = TestBed.inject(CanvasStateService);
        simulationControllerService = TestBed.inject(SimulationControllerService);
        hotkeyService = TestBed.inject(HotkeyService);
        vi.advanceTimersByTime(150);
    });

    afterEach((): void => {
        simulationControllerService.ngOnDestroy();
        canvasStateService.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should toggle help modal and ignore shortcuts when Alt is held", (): void => {
        expect(hotkeyService.isHelpModalOpen()).toBe(false);

        const helpEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "?", code: "Slash", shiftKey: true });
        const helpHandled: boolean = hotkeyService.handleKeyboardEvent(helpEvent);

        expect(helpHandled).toBe(true);
        expect(hotkeyService.isHelpModalOpen()).toBe(true);

        const escapeEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "Escape", code: "Escape" });
        const closeHandled: boolean = hotkeyService.handleKeyboardEvent(escapeEvent);

        expect(closeHandled).toBe(true);
        expect(hotkeyService.isHelpModalOpen()).toBe(false);

        const altEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "c", code: "KeyC", altKey: true });

        expect(hotkeyService.handleKeyboardEvent(altEvent)).toBe(false);
    });

    it("should handle quick element insertion and simulation step shortcuts", (): void => {
        const initialNodesCount: number = canvasStateService.nodesCount();
        const addQueueEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "q", code: "KeyQ" });

        expect(hotkeyService.handleKeyboardEvent(addQueueEvent)).toBe(true);
        expect(canvasStateService.nodesCount()).toBe(initialNodesCount + 1);

        const stepEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: ".", code: "Period" });

        expect(hotkeyService.handleKeyboardEvent(stepEvent)).toBe(true);
        expect(simulationControllerService.totalEvents()).toBeGreaterThan(0);

        const resetEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "r", code: "KeyR" });

        expect(hotkeyService.handleKeyboardEvent(resetEvent)).toBe(true);
        expect(simulationControllerService.totalEvents()).toBe(0);
    });

    it("should close action log modal on Escape and block background hotkeys", (): void => {
        const initialNodesCount: number = canvasStateService.nodesCount();
        simulationControllerService.openActionLogModal();

        expect(simulationControllerService.isActionLogModalOpen()).toBe(true);

        const addNodeEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "q", code: "KeyQ" });

        expect(hotkeyService.handleKeyboardEvent(addNodeEvent)).toBe(false);
        expect(canvasStateService.nodesCount()).toBe(initialNodesCount);

        const escapeEvent: KeyboardEvent = new KeyboardEvent("keydown", { key: "Escape", code: "Escape" });

        expect(hotkeyService.handleKeyboardEvent(escapeEvent)).toBe(true);
        expect(simulationControllerService.isActionLogModalOpen()).toBe(false);
    });

    it("should select all nodes on Ctrl+A shortcut", (): void => {
        const selectAllEvent: KeyboardEvent = new KeyboardEvent("keydown", {
            key: "a",
            code: "KeyA",
            ctrlKey: true,
        });

        expect(hotkeyService.handleKeyboardEvent(selectAllEvent)).toBe(true);
        expect(canvasStateService.selectedTarget()?.type).toBe("nodes");
        expect(canvasStateService.canvasManager.getSelectedNodes().length).toBe(canvasStateService.nodesCount());
    });

    it("should toggle help modal instead of stepping when Slash produces a dot on Ukrainian layout", (): void => {
        const ukrainianSlashEvent: KeyboardEvent = new KeyboardEvent("keydown", {
            key: ".",
            code: "Slash",
            shiftKey: false,
        });

        expect(hotkeyService.handleKeyboardEvent(ukrainianSlashEvent)).toBe(true);
        expect(hotkeyService.isHelpModalOpen()).toBe(true);
        expect(simulationControllerService.totalEvents()).toBe(0);

        const ukrainianSlashCloseEvent: KeyboardEvent = new KeyboardEvent("keydown", {
            key: ".",
            code: "Slash",
            shiftKey: false,
        });

        expect(hotkeyService.handleKeyboardEvent(ukrainianSlashCloseEvent)).toBe(true);
        expect(hotkeyService.isHelpModalOpen()).toBe(false);

        const ukrainianPeriodEvent: KeyboardEvent = new KeyboardEvent("keydown", {
            key: "ю",
            code: "Period",
            shiftKey: false,
        });

        expect(hotkeyService.handleKeyboardEvent(ukrainianPeriodEvent)).toBe(true);
        expect(simulationControllerService.totalEvents()).toBeGreaterThan(0);

        const ukrainianShiftSlashEvent: KeyboardEvent = new KeyboardEvent("keydown", {
            key: ",",
            code: "Slash",
            shiftKey: true,
        });

        expect(hotkeyService.handleKeyboardEvent(ukrainianShiftSlashEvent)).toBe(true);
        expect(hotkeyService.isHelpModalOpen()).toBe(true);

        const ukrainianQuestionMarkEvent: KeyboardEvent = new KeyboardEvent("keydown", {
            key: "?",
            code: "Digit7",
            shiftKey: true,
        });

        expect(hotkeyService.handleKeyboardEvent(ukrainianQuestionMarkEvent)).toBe(true);
        expect(hotkeyService.isHelpModalOpen()).toBe(false);
    });
});
