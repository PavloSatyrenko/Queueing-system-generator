import { describe, it, expect } from "vitest";
import { Model } from "./model";
import { Create } from "../elements/create.element";
import { QueueElement } from "../elements/queue.element";
import { Process } from "../elements/process.element";
import { Dispose } from "../elements/dispose.element";
import { Element } from "../elements/element.base";
import { SimulationReport, EventStepRecord, ElementStatRecord } from "./simulation-stats";

function buildLinearPipelineModel(): Model {
    const sourceElement: Create = new Create("Arrivals", 2);
    sourceElement.distribution = "const";

    const queueElement: QueueElement = new QueueElement("Buffer", 10);
    const processorElement: Process = new Process("Server", 1, 1);
    processorElement.distribution = "const";

    const disposeElement: Dispose = new Dispose("Exit");

    sourceElement.connectTo(queueElement, 1);
    queueElement.connectTo(processorElement, 1);
    processorElement.connectTo(disposeElement, 1);

    const modelElements: Element[] = [sourceElement, queueElement, processorElement, disposeElement];

    return new Model(modelElements);
}

describe("Model", (): void => {
    it("should wire elements and advance simulation step by step in LINEAR_SCAN mode", (): void => {
        const model: Model = buildLinearPipelineModel();
        model.schedulingAlgorithm = "LINEAR_SCAN";
        model.setSampleStep(5);
        model.init();

        expect(model.samplePoints.length).toBe(1);

        const firstStep: EventStepRecord | null = model.step(100);
        const secondStep: EventStepRecord | null = model.step(100);

        expect(firstStep).not.toBeNull();
        expect(secondStep).not.toBeNull();
        expect(model.totalEventsCount).toBe(2);
        expect(model.totalOperationsCount).toBeGreaterThan(0);
    });

    it("should produce consistent metrics in EVENT_CALENDAR mode and report totals", (): void => {
        const model: Model = buildLinearPipelineModel();
        model.schedulingAlgorithm = "EVENT_CALENDAR";

        const report: SimulationReport = model.simulate(100, 10);

        expect(report.schedulingAlgorithm).toBe("EVENT_CALENDAR");
        expect(report.totalEventsProcessed).toBeGreaterThan(50);
        expect(report.overallThroughput).toBeGreaterThan(0);
        expect(report.historySamples.length).toBeGreaterThan(2);
        expect(report.elements.length).toBe(4);
    });

    it("should resolve blocking cascades when downstream buffer frees up", (): void => {
        const sourceElement: Create = new Create("Source", 1);
        sourceElement.distribution = "const";
        sourceElement.allRoutesBlockedPolicy = "BLOCK";

        const queueElement: QueueElement = new QueueElement("SmallQueue", 1);
        const processorElement: Process = new Process("SlowServer", 1.5, 1);
        processorElement.distribution = "const";
        const disposeElement: Dispose = new Dispose("Sink");

        sourceElement.connectTo(queueElement, 1, 1, 1, "out-0", "in-0", undefined, {
            mode: "TARGET_FULL",
            targetElement: queueElement,
        });
        queueElement.connectTo(processorElement, 1);
        processorElement.connectTo(disposeElement, 1);

        const model: Model = new Model();
        model.setElements([sourceElement, queueElement, processorElement, disposeElement]);

        const report: SimulationReport = model.simulate(30, 5);

        expect(report.totalBlockedEvents).toBeGreaterThan(0);
        expect(report.totalEventsProcessed).toBeGreaterThan(10);
    });

    it("should compute Create failure probability accurately under DROP policy", (): void => {
        const sourceElement: Create = new Create("Source", 1);
        sourceElement.distribution = "const";
        sourceElement.allRoutesBlockedPolicy = "DROP";

        const disposeElement: Dispose = new Dispose("Sink");
        sourceElement.connectTo(disposeElement, 1, 1, 1, "out-0", "in-0", undefined, {
            mode: "EXPRESSION",
            expression: "true",
        });

        const model: Model = new Model([sourceElement, disposeElement]);
        const report: SimulationReport = model.simulate(10, 5);
        const sourceRecord: ElementStatRecord = report.elements[0];

        expect(sourceRecord.quantity).toBe(10);
        expect(sourceRecord.failure).toBe(10);
        expect(sourceRecord.failureProbability).toBeCloseTo(1.0, 5);
    });

    it("should guard against infinite zero-delta simulation loops", (): void => {
        const zeroDelaySource: Create = new Create("ZeroSource", 0);
        zeroDelaySource.distribution = "const";

        const disposeElement: Dispose = new Dispose("Sink");
        zeroDelaySource.connectTo(disposeElement, 1);

        const model: Model = new Model([zeroDelaySource, disposeElement]);
        const report: SimulationReport = model.simulate(100, 10);

        expect(report.actualModelTime).toBe(0);
        expect(report.totalEventsProcessed).toBe(10000);
    });
});
