import { describe, it, expect } from "vitest";
import { createLecture5Benchmark, BenchmarkTopologyData } from "./lecture5.benchmark";
import { FunRand } from "../sim-math/fun-rand";
import { Model } from "../model/model";
import { ElementStatRecord, SimulationReport } from "../model/simulation-stats";

describe("Discrete-Event Simulation Core Verification", (): void => {
    it("FunRand generates valid exponential variates", (): void => {
        const meanInterval: number = 2.0;
        const sampleCount: number = 10000;
        let accumulatedSum: number = 0;

        for (let sampleIndex: number = 0; sampleIndex < sampleCount; sampleIndex += 1) {
            accumulatedSum += FunRand.exp(meanInterval);
        }

        const sampleMean: number = accumulatedSum / sampleCount;

        expect(sampleMean).toBeGreaterThan(1.85);
        expect(sampleMean).toBeLessThan(2.15);
    });

    it("Jackson Network Benchmark converges to analytical values", (): void => {
        const benchmarkData: BenchmarkTopologyData = createLecture5Benchmark();
        const simulationModel: Model = benchmarkData.model;
        const report: SimulationReport = simulationModel.simulate(50000, 100);

        const queueOne: ElementStatRecord | undefined = report.elements.find(
            (elementRecord: ElementStatRecord): boolean => {
                return elementRecord.name === "Queue 1";
            },
        );
        const smoOne: ElementStatRecord | undefined = report.elements.find(
            (elementRecord: ElementStatRecord): boolean => {
                return elementRecord.name === "SMO 1";
            },
        );
        const smoTwo: ElementStatRecord | undefined = report.elements.find(
            (elementRecord: ElementStatRecord): boolean => {
                return elementRecord.name === "SMO 2";
            },
        );
        const smoThree: ElementStatRecord | undefined = report.elements.find(
            (elementRecord: ElementStatRecord): boolean => {
                return elementRecord.name === "SMO 3";
            },
        );
        const smoFour: ElementStatRecord | undefined = report.elements.find(
            (elementRecord: ElementStatRecord): boolean => {
                return elementRecord.name === "SMO 4";
            },
        );

        expect(queueOne).toBeDefined();
        expect(smoOne).toBeDefined();
        expect(smoTwo).toBeDefined();
        expect(smoThree).toBeDefined();
        expect(smoFour).toBeDefined();

        expect(smoOne!.utilization).toBeGreaterThan(0.68);
        expect(smoOne!.utilization).toBeLessThan(0.75);

        expect(queueOne!.meanQueue).toBeGreaterThan(1.4);
        expect(queueOne!.meanQueue).toBeLessThan(2.2);

        expect(smoTwo!.utilization).toBeGreaterThan(0.04);
        expect(smoTwo!.utilization).toBeLessThan(0.07);

        expect(smoThree!.utilization).toBeGreaterThan(0.045);
        expect(smoThree!.utilization).toBeLessThan(0.08);

        expect(smoFour!.utilization).toBeGreaterThan(0.025);
        expect(smoFour!.utilization).toBeLessThan(0.05);
    });
});
