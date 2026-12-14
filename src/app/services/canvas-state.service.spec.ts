import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed } from "@angular/core/testing";
import { CanvasStateService } from "./canvas-state.service";
import { VisualNode } from "../cad-canvas/visual-elements/visual-node";
import { VisualEdge } from "../cad-canvas/visual-elements/visual-edge";

describe("CanvasStateService", (): void => {
    let service: CanvasStateService;

    beforeEach((): void => {
        vi.useFakeTimers();
        TestBed.configureTestingModule({});
        service = TestBed.inject(CanvasStateService);
    });

    afterEach((): void => {
        service.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should add nodes, track counts, and export/import JSON topology", (): void => {
        const createNode: VisualNode = service.addNodeAt("Create", 10, 20);
        const queueNode: VisualNode = service.addNodeAt("Queue", 210, 20);
        const processNode: VisualNode = service.addNodeAt("Process", 410, 20);

        expect(service.nodesCount()).toBe(3);
        expect(createNode.type).toBe("Create");
        expect(queueNode.type).toBe("Queue");
        expect(processNode.type).toBe("Process");

        service.canvasManager.addEdge(new VisualEdge("e-1", createNode.id, queueNode.id));
        expect(service.edgesCount()).toBe(1);

        const exportedJson: string = service.exportTopologyJson();

        service.clearAll();
        expect(service.nodesCount()).toBe(0);
        expect(service.edgesCount()).toBe(0);

        service.importTopologyJson(exportedJson);
        expect(service.nodesCount()).toBe(3);
        expect(service.edgesCount()).toBe(1);
    });

    it("should display and auto-clear transient connection warnings", (): void => {
        service.showConnectionWarning("Invalid connection");

        expect(service.connectionWarning()).toBe("Invalid connection");

        vi.advanceTimersByTime(4000);

        expect(service.connectionWarning()).toBe("");
    });

    it("should delete single and multiple selected nodes", (): void => {
        const firstNode: VisualNode = service.addNodeAt("Create", 100, 100);
        const secondNode: VisualNode = service.addNodeAt("Queue", 300, 100);
        const thirdNode: VisualNode = service.addNodeAt("Dispose", 500, 100);

        service.canvasManager.selectNodes([firstNode, secondNode]);
        expect(service.selectedTarget()?.type).toBe("nodes");

        service.deleteSelected();

        expect(service.nodesCount()).toBe(1);
        expect(service.canvasManager.nodes[0].id).toBe(thirdNode.id);

        service.canvasManager.selectNode(thirdNode);
        service.deleteSelected();

        expect(service.nodesCount()).toBe(0);
    });
});
