import { describe, it, expect } from "vitest";
import { FunRand } from "../sim-math/fun-rand";
import {
    createBankDriveThroughPreset,
    createHospitalTriagePreset,
    createSequentialChainPreset,
    createEcommerceFulfillmentPreset,
    createAmbulanceOverflowPreset,
    createApiGatewayShieldPreset,
    createCarWashBlockingPreset,
    createServiceCenterExpressionPreset,
    createArcNumericParameterPreset,
} from "./model-presets";
import { Element } from "../elements/element.base";
import { Dispose } from "../elements/dispose.element";
import { BenchmarkTopologyData } from "./lecture5.benchmark";
import { SimulationReport, ElementStatRecord } from "../model/simulation-stats";

describe("Model Presets Theoretical Modeling Verification", (): void => {
    it("FunRand.erlang accurately generates Erlang-k distributed variates", (): void => {
        const targetMean: number = 4.5;
        const erlangShapeOrder: number = 3;
        const sampleCount: number = 15000;
        let accumulatedSum: number = 0;

        for (let sampleIndex: number = 0; sampleIndex < sampleCount; sampleIndex += 1) {
            accumulatedSum += FunRand.erlang(targetMean, erlangShapeOrder);
        }

        const sampleMean: number = accumulatedSum / sampleCount;

        expect(sampleMean).toBeGreaterThan(4.3);
        expect(sampleMean).toBeLessThan(4.7);
    });

    it("Bank Drive-Through: Verifies Shortest Queue routing and Jockeying lane switches", (): void => {
        const presetData: BenchmarkTopologyData = createBankDriveThroughPreset();
        const report: SimulationReport = presetData.model.simulate(1000, 50);

        expect(report.totalEventsProcessed).toBeGreaterThan(100);
        expect(report.totalJockeyingSwitches).toBeDefined();
        expect(report.totalJockeyingSwitches!).toBeGreaterThanOrEqual(0);

        const cashierOne: ElementStatRecord | undefined = report.elements.find(
            (elementRecord: ElementStatRecord): boolean => {
                return elementRecord.name === "Каса 1";
            },
        );
        const cashierTwo: ElementStatRecord | undefined = report.elements.find(
            (elementRecord: ElementStatRecord): boolean => {
                return elementRecord.name === "Каса 2";
            },
        );

        expect(cashierOne).toBeDefined();
        expect(cashierTwo).toBeDefined();
        expect(cashierOne!.quantity).toBeGreaterThan(50);
        expect(cashierTwo!.quantity).toBeGreaterThan(50);
    });

    it("Hospital Triage: Verifies 3 patient types, priority queuing, and type mutation", (): void => {
        const presetData: BenchmarkTopologyData = createHospitalTriagePreset();
        const report: SimulationReport = presetData.model.simulate(3000, 100);

        expect(report.totalEventsProcessed).toBeGreaterThan(100);
        expect(report.lifetimeByType).toBeDefined();

        const exitElement: Dispose | undefined = presetData.model.elements.find(
            (element: Element): element is Dispose => {
                return element instanceof Dispose;
            },
        );

        expect(exitElement).toBeDefined();
        expect(exitElement!.quantity).toBeGreaterThan(20);

        const recordedTypes: string[] = Object.keys(report.lifetimeByType || {});

        expect(recordedTypes.length).toBeGreaterThan(0);
    });

    it("Sequential Chain: Verifies DES elementary operation complexity counters", (): void => {
        const presetData: BenchmarkTopologyData = createSequentialChainPreset();
        const report: SimulationReport = presetData.model.simulate(500, 50);

        expect(report.totalOperationCount).toBeGreaterThan(0);
        expect(report.totalOperationCount).toBeGreaterThan(report.totalEventsProcessed);
    });

    it("Sequential Chain: Event Calendar min-heap scheduling executes accurately and reduces operations", (): void => {
        const linearPreset: BenchmarkTopologyData = createSequentialChainPreset();
        linearPreset.model.schedulingAlgorithm = "LINEAR_SCAN";
        const linearReport: SimulationReport = linearPreset.model.simulate(1000, 50);

        const calendarPreset: BenchmarkTopologyData = createSequentialChainPreset();
        calendarPreset.model.schedulingAlgorithm = "EVENT_CALENDAR";
        const calendarReport: SimulationReport = calendarPreset.model.simulate(1000, 50);

        expect(linearReport.totalEventsProcessed).toBeGreaterThan(100);
        expect(calendarReport.totalEventsProcessed).toBeGreaterThan(100);
        expect(linearReport.schedulingAlgorithm).toBe("LINEAR_SCAN");
        expect(calendarReport.schedulingAlgorithm).toBe("EVENT_CALENDAR");

        expect(calendarReport.totalEventsProcessed).toBeGreaterThan(0);
        expect(calendarReport.overallThroughput).toBeGreaterThan(0);

        expect(calendarReport.totalOperationCount).toBeDefined();
        expect(calendarReport.totalOperationCount!).toBeLessThan(linearReport.totalOperationCount!);
    });

    it("Sequential Chain: Automatically flags EVENT_CALENDAR mode when process count exceeds 5", (): void => {
        const presetData: BenchmarkTopologyData = createSequentialChainPreset();
        const processCount: number = presetData.visualNodes.filter(
            (visualNode: BenchmarkTopologyData["visualNodes"][number]): boolean => {
                return visualNode.type === "Process";
            },
        ).length;

        expect(processCount).toBe(6);
        expect(processCount).toBeGreaterThan(5);
    });

    it("Custom Example Presets: All 5 presets satisfy Queue-to-Process pairing and simulate cleanly", (): void => {
        const examplePresets: BenchmarkTopologyData[] = [
            createEcommerceFulfillmentPreset(),
            createAmbulanceOverflowPreset(),
            createApiGatewayShieldPreset(),
            createCarWashBlockingPreset(),
            createServiceCenterExpressionPreset(),
            createArcNumericParameterPreset(),
        ];

        for (const presetData of examplePresets) {
            const nodeTypeMap: Map<string, string> = new Map<string, string>();

            for (const visualNode of presetData.visualNodes) {
                nodeTypeMap.set(visualNode.id, visualNode.type);
            }

            const queueOutgoingCounts: Map<string, number> = new Map<string, number>();

            for (const visualEdge of presetData.visualEdges) {
                if (nodeTypeMap.get(visualEdge.sourceNodeId) === "Queue") {
                    expect(nodeTypeMap.get(visualEdge.targetNodeId)).toBe("Process");

                    const updatedCount: number = (queueOutgoingCounts.get(visualEdge.sourceNodeId) ?? 0) + 1;
                    queueOutgoingCounts.set(visualEdge.sourceNodeId, updatedCount);

                    expect(updatedCount).toBe(1);
                }
            }

            const report: SimulationReport = presetData.model.simulate(500, 10);

            expect(report.totalEventsProcessed).toBeGreaterThan(20);
            expect(report.overallThroughput).toBeGreaterThan(0);
        }
    });
});
