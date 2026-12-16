import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { InspectorComponent } from "./inspector.component";
import { CanvasStateService } from "../../services/canvas-state.service";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import { VisualNode } from "../../cad-canvas/visual-elements/visual-node";
import { VisualEdge } from "../../cad-canvas/visual-elements/visual-edge";

describe("InspectorComponent", (): void => {
    let fixture: ComponentFixture<InspectorComponent>;
    let component: InspectorComponent;
    let canvasStateService: CanvasStateService;
    let controllerService: SimulationControllerService;

    beforeEach(async (): Promise<void> => {
        vi.useFakeTimers();
        await TestBed.configureTestingModule({
            imports: [InspectorComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(InspectorComponent);
        component = fixture.componentInstance;
        canvasStateService = TestBed.inject(CanvasStateService);
        controllerService = TestBed.inject(SimulationControllerService);
    });

    afterEach((): void => {
        controllerService.ngOnDestroy();
        canvasStateService.ngOnDestroy();
        vi.useRealTimers();
    });

    it("should normalize outgoing edge probabilities for selected node", (): void => {
        const processNode: VisualNode = canvasStateService.addNodeAt("Process", 0, 0);
        const firstDispose: VisualNode = canvasStateService.addNodeAt("Dispose", 200, 0);
        const secondDispose: VisualNode = canvasStateService.addNodeAt("Dispose", 200, 120);

        const firstEdge: VisualEdge = new VisualEdge("e1", processNode.id, firstDispose.id, "out-0", "in-0", 3);
        const secondEdge: VisualEdge = new VisualEdge("e2", processNode.id, secondDispose.id, "out-0", "in-0", 1);

        canvasStateService.canvasManager.addEdge(firstEdge);
        canvasStateService.canvasManager.addEdge(secondEdge);
        canvasStateService.canvasManager.selectNode(processNode);

        expect(component.outgoingEdges().length).toBe(2);

        component.onNormalizeProbabilities();

        expect(firstEdge.probability).toBeCloseTo(0.75, 4);
        expect(secondEdge.probability).toBeCloseTo(0.25, 4);
    });

    it("should manage unbounded buffer capacity and validate blocking expressions", (): void => {
        const queueNode: VisualNode = canvasStateService.addNodeAt("Queue", 100, 100);
        const processNode: VisualNode = canvasStateService.addNodeAt("Process", 300, 100);
        const disposeNode: VisualNode = canvasStateService.addNodeAt("Dispose", 500, 100);

        const queueToProcess: VisualEdge = new VisualEdge("eqp", queueNode.id, processNode.id);
        const processToDispose: VisualEdge = new VisualEdge(
            "epd",
            processNode.id,
            disposeNode.id,
            "out-0",
            "in-0",
            1,
            1,
            1,
            {
                mode: "EXPRESSION",
                expression: "q() >=",
            },
        );

        canvasStateService.canvasManager.addEdge(queueToProcess);
        canvasStateService.canvasManager.addEdge(processToDispose);
        canvasStateService.canvasManager.selectNode(queueNode);

        component.onBufferUnboundedToggle(true);
        expect(component.isBufferUnbounded(queueNode.params["maxqueue"])).toBe(true);

        component.onBufferUnboundedToggle(false);
        expect(component.isBufferUnbounded(queueNode.params["maxqueue"])).toBe(false);

        expect(component.isEdgeBlockingAllowed(queueToProcess)).toBe(false);
        expect(component.isEdgeBlockingAllowed(processToDispose)).toBe(true);
        expect(component.getBlockingExpressionError(processToDispose)).not.toBeNull();

        expect(component.isDirectedArc(queueToProcess)).toBe(false);
        expect(component.isDirectedArc(processToDispose)).toBe(true);

        component.onArcParameterModeChange(processToDispose, "GROUP");
        component.onArcParameterFactorChange(processToDispose, 5);
        expect(processToDispose.inputEntitiesCount).toBe(5);
        expect(processToDispose.outputEntitiesCount).toBe(1);
        expect(component.getArcParameterMode(processToDispose)).toBe("GROUP");

        component.onArcParameterModeChange(processToDispose, "UNGROUP");
        expect(processToDispose.inputEntitiesCount).toBe(1);
        expect(processToDispose.outputEntitiesCount).toBe(5);
        expect(component.getArcParameterMode(processToDispose)).toBe("UNGROUP");

        component.onArcParameterModeChange(processToDispose, "NONE");
        expect(processToDispose.inputEntitiesCount).toBe(1);
        expect(processToDispose.outputEntitiesCount).toBe(1);
        expect(component.getArcParameterMode(processToDispose)).toBe("NONE");

        canvasStateService.canvasManager.selectNodes([queueNode, processNode]);

        expect(component.selectedNodes().length).toBe(2);
        expect(component.selectedNode()).toBeNull();
        expect(component.getNodeTypeLabel("Queue")).toBe("Черга");

        component.selectSingleNodeFromGroup(processNode);

        expect(component.selectedNode()?.id).toBe(processNode.id);
        expect(component.selectedNodes().length).toBe(0);
    });
});
