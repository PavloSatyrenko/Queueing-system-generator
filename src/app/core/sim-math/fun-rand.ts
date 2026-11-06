export type DistributionType = "exp" | "unif" | "norm" | "lnorm" | "const" | "erlang";

export class FunRand {
    private static sanitizeFiniteNumber(rawValue: number, fallbackValue: number = 0): number {
        const numericValue: number = Number(rawValue);

        if (!Number.isFinite(numericValue)) {
            return fallbackValue;
        }

        return numericValue;
    }

    public static exp(timeMean: number): number {
        const meanValue: number = FunRand.sanitizeFiniteNumber(timeMean, 0);

        if (meanValue <= 0) {
            return 0;
        }

        const uniformSample: number = Math.random();
        const clampedUniformSample: number = Math.min(Math.max(uniformSample, 1e-12), 0.999999999999);

        return -meanValue * Math.log(1.0 - clampedUniformSample);
    }

    public static unif(timeMin: number, timeMax: number): number {
        const minimumValue: number = FunRand.sanitizeFiniteNumber(timeMin, 0);
        const maximumValue: number = FunRand.sanitizeFiniteNumber(timeMax, minimumValue);

        if (minimumValue >= maximumValue) {
            return Math.max(0, minimumValue);
        }

        return Math.max(0, minimumValue + Math.random() * (maximumValue - minimumValue));
    }

    public static unifDev(timeMean: number, timeDev: number): number {
        const meanValue: number = Math.max(0, FunRand.sanitizeFiniteNumber(timeMean, 0));
        const deviationValue: number = Math.max(0, FunRand.sanitizeFiniteNumber(timeDev, 0));
        const minimumBound: number = Math.max(0, meanValue - deviationValue);
        const maximumBound: number = meanValue + deviationValue;

        return FunRand.unif(minimumBound, maximumBound);
    }

    private static generateStandardNormal(): number {
        const firstUniformSample: number = Math.max(Math.random(), 1e-12);
        const secondUniformSample: number = Math.random();

        return Math.sqrt(-2.0 * Math.log(firstUniformSample)) * Math.cos(2.0 * Math.PI * secondUniformSample);
    }

    public static norm(timeMean: number, timeDev: number): number {
        const meanValue: number = FunRand.sanitizeFiniteNumber(timeMean, 0);
        const deviationValue: number = Math.max(0, FunRand.sanitizeFiniteNumber(timeDev, 0));
        const standardNormalValue: number = FunRand.generateStandardNormal();
        const generatedValue: number = meanValue + deviationValue * standardNormalValue;

        return Math.max(0, generatedValue);
    }

    public static lnorm(timeMean: number, timeDev: number): number {
        const meanValue: number = FunRand.sanitizeFiniteNumber(timeMean, 0);
        const deviationValue: number = Math.max(0, FunRand.sanitizeFiniteNumber(timeDev, 0));

        if (meanValue <= 0) {
            return 0;
        }

        if (deviationValue <= 0) {
            return meanValue;
        }

        const logVariance: number = Math.log(
            1.0 + (deviationValue * deviationValue) / (meanValue * meanValue),
        );
        const logMean: number = Math.log(meanValue) - 0.5 * logVariance;
        const logStandardDeviation: number = Math.sqrt(logVariance);
        const standardNormalValue: number = FunRand.generateStandardNormal();

        return Math.exp(logMean + logStandardDeviation * standardNormalValue);
    }

    public static const(timeMean: number): number {
        const meanValue: number = FunRand.sanitizeFiniteNumber(timeMean, 0);

        return Math.max(0, meanValue);
    }

    public static erlang(timeMean: number, orderK: number = 1): number {
        const meanValue: number = FunRand.sanitizeFiniteNumber(timeMean, 0);
        const rawOrderValue: number = FunRand.sanitizeFiniteNumber(orderK, 1);
        const normalizedOrder: number = Math.max(1, Math.floor(rawOrderValue || 1));

        if (meanValue <= 0) {
            return 0;
        }

        let uniformProduct: number = 1.0;

        for (let stageIndex: number = 0; stageIndex < normalizedOrder; stageIndex++) {
            const clampedSample: number = Math.min(Math.max(Math.random(), 1e-12), 0.999999999999);
            uniformProduct *= 1.0 - clampedSample;
        }

        return -(meanValue / normalizedOrder) * Math.log(uniformProduct);
    }

    public static generate(
        distribution: DistributionType,
        delayMean: number,
        delayDev: number = 0,
        erlangK: number = 1,
    ): number {
        const meanValue: number = FunRand.sanitizeFiniteNumber(delayMean, 0);
        const deviationValue: number = FunRand.sanitizeFiniteNumber(delayDev, 0);

        switch (distribution) {
            case "exp":
                return FunRand.exp(meanValue);
            case "unif":
                return FunRand.unifDev(meanValue, deviationValue);
            case "norm":
                return FunRand.norm(meanValue, deviationValue);
            case "lnorm":
                return FunRand.lnorm(meanValue, deviationValue);
            case "const":
                return FunRand.const(meanValue);
            case "erlang":
                return FunRand.erlang(meanValue, erlangK);
            default:
                return FunRand.exp(meanValue);
        }
    }
}
