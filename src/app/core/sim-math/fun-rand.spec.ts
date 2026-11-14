import { describe, it, expect } from "vitest";
import { FunRand } from "./fun-rand";

describe("FunRand", (): void => {
    it("should generate positive exponential variates around the target mean", (): void => {
        const targetMean: number = 2.5;
        const totalSamplesCount: number = 6000;
        let accumulatedSum: number = 0;

        for (let sampleIndex: number = 0; sampleIndex < totalSamplesCount; sampleIndex++) {
            const generatedSample: number = FunRand.exp(targetMean);
            expect(generatedSample).toBeGreaterThanOrEqual(0);
            accumulatedSum += generatedSample;
        }

        const empiricalMean: number = accumulatedSum / totalSamplesCount;

        expect(empiricalMean).toBeGreaterThan(2.2);
        expect(empiricalMean).toBeLessThan(2.8);
        expect(FunRand.exp(0)).toBe(0);
    });

    it("should generate bounded uniform and uniform-deviation variates", (): void => {
        for (let sampleIndex: number = 0; sampleIndex < 200; sampleIndex++) {
            const boundedValue: number = FunRand.unif(3.0, 7.0);
            expect(boundedValue).toBeGreaterThanOrEqual(3.0);
            expect(boundedValue).toBeLessThanOrEqual(7.0);

            const deviationValue: number = FunRand.unifDev(5.0, 1.5);
            expect(deviationValue).toBeGreaterThanOrEqual(3.5);
            expect(deviationValue).toBeLessThanOrEqual(6.5);
        }

        expect(FunRand.unif(5.0, 2.0)).toBe(5.0);
    });

    it("should generate non-negative normal and constant variates", (): void => {
        for (let sampleIndex: number = 0; sampleIndex < 200; sampleIndex++) {
            const normalSample: number = FunRand.norm(4.0, 1.0);
            expect(normalSample).toBeGreaterThanOrEqual(0);
        }

        expect(FunRand.const(3.75)).toBe(3.75);
        expect(FunRand.const(-5.0)).toBe(0);
    });

    it("should generate Erlang-k variates and dispatch through FunRand.generate", (): void => {
        const targetMean: number = 6.0;
        const erlangOrder: number = 3;
        const totalSamplesCount: number = 6000;
        let accumulatedSum: number = 0;

        for (let sampleIndex: number = 0; sampleIndex < totalSamplesCount; sampleIndex++) {
            accumulatedSum += FunRand.generate("erlang", targetMean, 0, erlangOrder);
        }

        const empiricalMean: number = accumulatedSum / totalSamplesCount;

        expect(empiricalMean).toBeGreaterThan(5.6);
        expect(empiricalMean).toBeLessThan(6.4);
        expect(FunRand.generate("const", 4.2)).toBe(4.2);
        expect(FunRand.generate("unif", 4.0, 0)).toBe(4.0);
        expect(FunRand.generate("norm", 4.0, 0)).toBe(4.0);
    });

    it("should generate positive lognormal variates matching target mean and std deviation", (): void => {
        const targetMean: number = 4.0;
        const targetDeviation: number = 1.5;
        const totalSamplesCount: number = 10000;
        let accumulatedSum: number = 0;

        for (let sampleIndex: number = 0; sampleIndex < totalSamplesCount; sampleIndex++) {
            const lognormalSample: number = FunRand.generate("lnorm", targetMean, targetDeviation);
            expect(lognormalSample).toBeGreaterThan(0);
            accumulatedSum += lognormalSample;
        }

        const empiricalMean: number = accumulatedSum / totalSamplesCount;

        expect(empiricalMean).toBeGreaterThan(3.7);
        expect(empiricalMean).toBeLessThan(4.3);
        expect(FunRand.lnorm(0, 1.0)).toBe(0);
        expect(FunRand.lnorm(3.5, 0)).toBe(3.5);
    });
});
