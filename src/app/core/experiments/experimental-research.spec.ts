import { describe, it, expect, afterEach, vi } from "vitest";
import { runAllCourseworkExperiments, CompleteExperimentOutput } from "./experimental-research";
import { Model } from "../model/model";
import { SimulationReport, EventStepRecord } from "../model/simulation-stats";

describe("Experimental Research Runner", (): void => {
    afterEach((): void => {
        vi.restoreAllMocks();
    });

    it(
        "should execute all coursework experiment stages and return structured metrics",
        { timeout: 15000 },
        (): void => {
            const originalSimulate: typeof Model.prototype.simulate = Model.prototype.simulate;
            const originalStep: typeof Model.prototype.step = Model.prototype.step;

            vi.spyOn(Model.prototype, "simulate").mockImplementation(function (
                this: Model,
                maxTime: number,
                sampleInterval: number = 10,
            ): SimulationReport {
                const targetHorizon: number = maxTime === 10000 ? 1100 : Math.min(maxTime, 60);
                const boundedSampleInterval: number = Math.min(sampleInterval, targetHorizon);

                return originalSimulate.call(this, targetHorizon, boundedSampleInterval);
            });

            vi.spyOn(Model.prototype, "step").mockImplementation(function (
                this: Model,
                maxTime?: number,
            ): EventStepRecord | null {
                const boundedMaxTime: number | undefined = maxTime !== undefined && maxTime > 10000 ? 1000 : maxTime;

                return originalStep.call(this, boundedMaxTime);
            });

            const experimentOutput: CompleteExperimentOutput = runAllCourseworkExperiments();

            expect(experimentOutput.eventProtocol.length).toBeGreaterThan(0);
            expect(experimentOutput.lecture5Verification.elements.length).toBeGreaterThan(0);
            expect(experimentOutput.verificationScenarios.length).toBeGreaterThan(0);
            expect(experimentOutput.transientAnalysis.trajectories.length).toBe(6);
            expect(experimentOutput.transientAnalysis.discardedTransientPeriod).toBeGreaterThan(0);
            expect(experimentOutput.transientAnalysis.recommendedExperimentDuration).toBeGreaterThanOrEqual(20000);
            expect(experimentOutput.transientAnalysis.trajectories[0].steadyStateTimes.length).toBeGreaterThan(0);
            expect(experimentOutput.complexityComparison.length).toBeGreaterThan(0);
            expect(experimentOutput.factorial2kExperiment.length).toBe(8);
            expect(experimentOutput.routingStrategyComparison.length).toBeGreaterThan(0);
            expect(experimentOutput.sojournTimeSamples.length).toBeGreaterThan(0);
            expect(experimentOutput.optimizationComparison.calendarMeanOpsAtN100).toBeLessThan(
                experimentOutput.optimizationComparison.baselineMeanOpsAtN100,
            );
        },
    );
});
