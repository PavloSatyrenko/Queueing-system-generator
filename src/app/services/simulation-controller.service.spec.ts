import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed } from "@angular/core/testing";
import { SimulationControllerService, SavedCustomSchema } from "./simulation-controller.service";
import { CanvasStateService } from "./canvas-state.service";
import { VisualNode } from "../cad-canvas/visual-elements/visual-node";
import { VisualEdge } from "../cad-canvas/visual-elements/visual-edge";

describe("SimulationControllerService", (): void => {
    let controllerService: SimulationControllerService;
    let canvasStateService: CanvasStateService;

    beforeEach((): void => {
        vi.useFakeTimers();
        localStorage.clear();
        TestBed.configureTestingModule({});
        canvasStateService = TestBed.inject(CanvasStateService);
        controllerService = TestBed.inject(SimulationControllerService);
        vi.advanceTimersByTime(150);
    });

    afterEach((): void => {
        controllerService.ngOnDestroy();
        canvasStateService.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should load Lecture 5 benchmark automatically and execute fast simulation", (): void => {
        expect(controllerService.activePresetId()).toBe("lecture5");
        expect(controllerService.duration()).toBe(100000);
        expect(canvasStateService.nodesCount()).toBeGreaterThan(0);

        controllerService.updateDuration(200);
        expect(controllerService.getSafeDuration()).toBe(200);

        controllerService.runFast();
        vi.advanceTimersByTime(30);

        expect(controllerService.lastReport()).not.toBeNull();
        expect(controllerService.isReportModalOpen()).toBe(true);
        expect(controllerService.totalEvents()).toBeGreaterThan(0);

        const originalExecutionTimeMs: number = controllerService.lastReport()!.wallClockExecutionTimeMs;
        controllerService.closeReportModal();
        controllerService.openReportModal();

        expect(controllerService.lastReport()!.wallClockExecutionTimeMs).toBe(originalExecutionTimeMs);
    });

    it("should support manual scheduling algorithm toggle, step execution, and reset", (): void => {
        controllerService.setSchedulingAlgorithm("EVENT_CALENDAR", true);

        expect(controllerService.schedulingAlgorithm()).toBe("EVENT_CALENDAR");
        expect(controllerService.isManualOverride()).toBe(true);

        controllerService.step();

        expect(controllerService.totalEvents()).toBeGreaterThan(0);
        expect(controllerService.actionLogEntries().length).toBeGreaterThan(0);

        controllerService.reset();

        expect(controllerService.tcurr()).toBe(0);
        expect(controllerService.totalEvents()).toBe(0);
    });

    it("should save, load, and delete custom schemas in localStorage", (): void => {
        canvasStateService.clearAll();

        const createNode: VisualNode = canvasStateService.addNodeAt("Create", 0, 0);
        const queueNode: VisualNode = canvasStateService.addNodeAt("Queue", 180, 0);
        const processNode: VisualNode = canvasStateService.addNodeAt("Process", 360, 0);
        const disposeNode: VisualNode = canvasStateService.addNodeAt("Dispose", 540, 0);

        canvasStateService.canvasManager.addEdge(new VisualEdge("e1", createNode.id, queueNode.id));
        canvasStateService.canvasManager.addEdge(new VisualEdge("e2", queueNode.id, processNode.id));
        canvasStateService.canvasManager.addEdge(new VisualEdge("e3", processNode.id, disposeNode.id));

        const savedSchema: SavedCustomSchema | null = controllerService.saveCurrentAsCustomSchema("Test Schema");

        expect(savedSchema).not.toBeNull();
        expect(controllerService.customSchemas().length).toBe(1);
        expect(controllerService.isSavedCustomSchemaActive()).toBe(true);

        controllerService.loadPreset("bank-drive-through");
        expect(controllerService.isSavedCustomSchemaActive()).toBe(false);

        controllerService.loadCustomSchema(savedSchema!.id);
        expect(controllerService.isSavedCustomSchemaActive()).toBe(true);

        controllerService.deleteCustomSchema(savedSchema!.id);
        expect(controllerService.customSchemas().length).toBe(0);
    });

    it("should reset and recompile domain model when nodes are deleted while paused", (): void => {
        controllerService.step();
        expect(controllerService.isRunning()).toBe(true);
        expect(controllerService.isPaused()).toBe(true);

        const initialElementCount: number = controllerService.model.elements.length;
        const removedVisualNodeId: string = canvasStateService.canvasManager.nodes[0].id;
        canvasStateService.canvasManager.removeNode(removedVisualNodeId);

        expect(controllerService.isRunning()).toBe(false);
        expect(controllerService.tcurr()).toBe(0);
        expect(controllerService.model.elements.length).toBe(initialElementCount - 1);
    });

    it("should flag mid-run parameter modifications in simulation reports and clear flag on reset", (): void => {
        controllerService.markParametersModifiedDuringRun();
        expect(controllerService.parametersModifiedDuringRun()).toBe(false);

        controllerService.step();
        const modificationTime: number = controllerService.tcurr();
        controllerService.markParametersModifiedDuringRun();
        controllerService.markParametersModifiedDuringRun();

        expect(controllerService.parametersModifiedDuringRun()).toBe(true);

        controllerService.openReportModal();

        expect(controllerService.lastReport()?.parametersModifiedDuringRun).toBe(true);
        expect(controllerService.lastReport()?.parameterModificationsCount).toBe(2);
        expect(controllerService.lastReport()?.lastParameterModificationTime).toBe(modificationTime);

        controllerService.reset();

        expect(controllerService.parametersModifiedDuringRun()).toBe(false);
    });
});
