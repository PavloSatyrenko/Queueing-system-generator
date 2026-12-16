import { Create } from "../elements/create.element";
import { QueueElement } from "../elements/queue.element";
import { Process } from "../elements/process.element";
import { Dispose } from "../elements/dispose.element";
import { Element, SimulationEventPayload } from "../elements/element.base";
import { Model, SchedulingAlgorithm } from "../model/model";
import { SimulationReport, ElementStatRecord, EventStepRecord } from "../model/simulation-stats";
import { BenchmarkTopologyData, createLecture5Benchmark } from "../benchmarks/lecture5.benchmark";

export interface EventProtocolRow {
    stepNumber: number;
    time: number;
    delta: number;
    triggeredElementName: string;
    eventType: string;
    queue1Length: number;
    busyChannels1: number;
    processedCount1: number;
    totalExited: number;
}

export interface VerificationScenarioResult {
    scenarioId: string;
    description: string;
    arrivalMean: number;
    serviceMean1: number;
    channels1: number;
    maxQueue1: number | string;
    distribution: string;
    meanQueue1: number;
    utilization1: number;
    failureProb1: number;
    processed1: number;
    totalExited: number;
    throughput: number;
}

export interface TransientTrajectory {
    runIndex: number;
    times: number[];
    cumulativeMeanQueue1: number[];
    cumulativeUtilization1: number[];
    steadyStateTimes: number[];
    steadyStateMeanQueue1: number[];
    steadyStateUtilization1: number[];
}

export interface ComplexityMeasurement {
    processCount: number;
    totalElements: number;
    algorithm: SchedulingAlgorithm;
    replications: number;
    meanOperations: number;
    stdOperations: number;
    meanTimeMs: number;
    stdTimeMs: number;
    meanEvents: number;
    allOperations: number[];
    allTimesMs: number[];
}

export interface FactorialRunRow {
    runNumber: number;
    x1Norm: number;
    x2Norm: number;
    x3Norm: number;
    arrivalMean: number;
    serviceMean1: number;
    feedbackProb4: number;
    exitProb: number;
    meanQueue1List: number[];
    utilization1List: number[];
    meanQueue1Avg: number;
    meanQueue1Std: number;
    utilization1Avg: number;
    utilization1Std: number;
}

export interface StrategyComparisonRow {
    strategyName: string;
    replications: number;
    failureProbValues: number[];
    meanTotalQueueValues: number[];
    meanWaitTimeValues: number[];
    jockeyingSwitchesValues: number[];
    meanFailureProb: number;
    stdFailureProb: number;
    meanTotalQueue: number;
    stdTotalQueue: number;
    meanWaitTime: number;
    stdWaitTime: number;
    meanJockeyingSwitches: number;
}

export interface CompleteExperimentOutput {
    generatedAtIso: string;
    eventProtocol: EventProtocolRow[];
    lecture5Verification: {
        simulationTime: number;
        elements: ElementStatRecord[];
    };
    verificationScenarios: VerificationScenarioResult[];
    transientAnalysis: {
        simulationTime: number;
        sampleStep: number;
        queueTolerance: number;
        utilizationTolerance: number;
        stabilizationTimeQueue1: number | null;
        stabilizationTimeUtil1: number | null;
        recommendedExperimentDuration: number;
        discardedTransientPeriod: number;
        queueSpreadByTime: number[];
        utilizationSpreadByTime: number[];
        finalQueueSpread: number;
        finalUtilizationSpread: number;
        steadyStateFinalQueueSpread: number;
        steadyStateFinalUtilizationSpread: number;
        trajectories: TransientTrajectory[];
        pilotReplications: number;
        pilotSimulationDuration: number;
        pilotMeanQueue1: number;
        pilotStdQueue1: number;
        pilotMeanUtil1: number;
        pilotStdUtil1: number;
    };
    complexityComparison: ComplexityMeasurement[];
    factorial2kExperiment: FactorialRunRow[];
    routingStrategyComparison: StrategyComparisonRow[];
    sojournTimeSamples: number[];
    optimizationComparison: {
        baselineMeanOpsAtN100: number;
        calendarMeanOpsAtN100: number;
        baselineMeanMsAtN100: number;
        calendarMeanMsAtN100: number;
        baselineBankFailureProb: number;
        optimizedBankFailureProb: number;
        baselineBankWaitTime: number;
        optimizedBankWaitTime: number;
    };
}

function computeMean(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }

    const totalSum: number = values.reduce((accumulator: number, item: number): number => accumulator + item, 0);

    return totalSum / values.length;
}

function computeSampleStd(values: number[]): number {
    if (values.length <= 1) {
        return 0;
    }

    const meanValue: number = computeMean(values);
    const squaredDeviationsSum: number = values.reduce(
        (accumulator: number, item: number): number => accumulator + Math.pow(item - meanValue, 2),
        0,
    );

    return Math.sqrt(squaredDeviationsSum / (values.length - 1));
}

function computeSpreadSeries(trajectoriesValues: number[][]): number[] {
    if (trajectoriesValues.length === 0) {
        return [];
    }

    const sampleCount: number = trajectoriesValues[0].length;
    const spreadValues: number[] = [];

    for (let sampleIndex: number = 0; sampleIndex < sampleCount; sampleIndex++) {
        let minimumValue: number = Infinity;
        let maximumValue: number = -Infinity;

        for (const trajectoryValues of trajectoriesValues) {
            const currentValue: number = trajectoryValues[sampleIndex];

            if (currentValue < minimumValue) {
                minimumValue = currentValue;
            }

            if (currentValue > maximumValue) {
                maximumValue = currentValue;
            }
        }

        spreadValues.push(Number((maximumValue - minimumValue).toFixed(4)));
    }

    return spreadValues;
}

function findTransientStabilizationTime(
    times: number[],
    trajectoriesValues: number[][],
    tolerance: number,
): number | null {
    if (times.length === 0 || trajectoriesValues.length === 0) {
        return null;
    }

    const spreadValues: number[] = computeSpreadSeries(trajectoriesValues);

    for (let startIndex: number = 0; startIndex < times.length; startIndex++) {
        let staysWithinTolerance: boolean = true;

        for (let checkIndex: number = startIndex; checkIndex < times.length; checkIndex++) {
            if (spreadValues[checkIndex] > tolerance) {
                staysWithinTolerance = false;
                break;
            }
        }

        if (staysWithinTolerance) {
            return times[startIndex];
        }
    }

    return null;
}

function simulateModelWithWarmupDiscard(
    model: Model,
    queueElement: QueueElement,
    processElement: Process,
    warmupDuration: number,
    steadyStateDuration: number,
): { meanQueue: number; utilization: number } {
    model.setSampleStep(Math.max(100, Math.round((warmupDuration + steadyStateDuration) / 50)));
    model.init();

    let hasCapturedWarmupBaseline: boolean = warmupDuration <= 0;
    let baselineTime: number = 0;
    let baselineQueueAccumulator: number = 0;
    let baselineBusyTimeAccumulator: number = 0;
    const totalSimulationHorizon: number = warmupDuration + steadyStateDuration;

    while (model.tcurr < totalSimulationHorizon) {
        const stepResult: EventStepRecord | null = model.step(totalSimulationHorizon);

        if (!stepResult) {
            break;
        }

        if (!hasCapturedWarmupBaseline && model.tcurr >= warmupDuration) {
            queueElement.syncStatisticsToCurrentTime(model.tcurr);
            processElement.syncStatisticsToCurrentTime(model.tcurr);
            baselineTime = model.tcurr;
            baselineQueueAccumulator = queueElement.meanQueueAccumulator;
            baselineBusyTimeAccumulator = processElement.channelBusyTimeAccumulator;
            hasCapturedWarmupBaseline = true;
        }
    }

    queueElement.syncStatisticsToCurrentTime(model.tcurr);
    processElement.syncStatisticsToCurrentTime(model.tcurr);

    const effectiveBaselineTime: number = hasCapturedWarmupBaseline ? baselineTime : 0;
    const effectiveQueueBaseline: number = hasCapturedWarmupBaseline ? baselineQueueAccumulator : 0;
    const effectiveBusyBaseline: number = hasCapturedWarmupBaseline ? baselineBusyTimeAccumulator : 0;
    const elapsedSteadyDuration: number = model.tcurr - effectiveBaselineTime;

    if (elapsedSteadyDuration <= 0) {
        return {
            meanQueue: queueElement.getAverageQueue(),
            utilization: processElement.getChannelUtilization(model.tcurr),
        };
    }

    const steadyMeanQueue: number =
        (queueElement.meanQueueAccumulator - effectiveQueueBaseline) / elapsedSteadyDuration;
    const steadyUtilization: number =
        (processElement.channelBusyTimeAccumulator - effectiveBusyBaseline) /
        (processElement.channelsCount * elapsedSteadyDuration);

    return {
        meanQueue: steadyMeanQueue,
        utilization: steadyUtilization,
    };
}

function collectEventProtocol(): EventProtocolRow[] {
    const benchmark: BenchmarkTopologyData = createLecture5Benchmark();
    const model: Model = benchmark.model;
    model.init();

    const queue1Element: QueueElement = model.elements.find(
        (element: Element) => element.name === "Queue 1",
    ) as QueueElement;
    const smo1Element: Process = model.elements.find((element: Element) => element.name === "SMO 1") as Process;
    const exitElement: Dispose = model.elements.find((element: Element) => element instanceof Dispose) as Dispose;

    const protocolRows: EventProtocolRow[] = [];

    for (let stepIndex: number = 1; stepIndex <= 30; stepIndex++) {
        const stepRecord: EventStepRecord | null = model.step(1000);

        if (!stepRecord) {
            break;
        }

        protocolRows.push({
            stepNumber: stepIndex,
            time: Number(stepRecord.time.toFixed(4)),
            delta: Number(stepRecord.delta.toFixed(4)),
            triggeredElementName: stepRecord.triggeredElementName,
            eventType: stepRecord.eventType,
            queue1Length: queue1Element.waitingQueue.length,
            busyChannels1: smo1Element.state,
            processedCount1: smo1Element.quantity,
            totalExited: exitElement.quantity,
        });
    }

    return protocolRows;
}

function runLecture5Verification(): { simulationTime: number; elements: ElementStatRecord[] } {
    const benchmark: BenchmarkTopologyData = createLecture5Benchmark();
    const report: SimulationReport = benchmark.model.simulate(50000, 500);

    return {
        simulationTime: 50000,
        elements: report.elements,
    };
}

function createParameterizedJacksonComponents(
    arrivalMean: number,
    serviceMean1: number,
    channels1: number,
    maxQueue1: number,
    feedbackProb4: number,
    distribution: "exp" | "const",
): { model: Model; queue1: QueueElement; smo1: Process } {
    const generator: Create = new Create("Generator", arrivalMean);
    generator.distribution = distribution;

    const queue1: QueueElement = new QueueElement("Queue 1", maxQueue1);
    const smo1: Process = new Process("SMO 1", serviceMean1, channels1);
    smo1.distribution = distribution;
    smo1.routingStrategy = "PROBABILISTIC";

    const queue2: QueueElement = new QueueElement("Queue 2", Infinity);
    const smo2: Process = new Process("SMO 2", 0.3, 1);
    smo2.distribution = distribution;

    const queue3: QueueElement = new QueueElement("Queue 3", Infinity);
    const smo3: Process = new Process("SMO 3", 0.4, 1);
    smo3.distribution = distribution;

    const queue4: QueueElement = new QueueElement("Queue 4", Infinity);
    const smo4: Process = new Process("SMO 4", 0.1, 1);
    smo4.distribution = distribution;

    const exitSink: Dispose = new Dispose("System Exit");

    const exitProbability: number = Math.max(0, 1.0 - 0.15 - 0.13 - feedbackProb4);

    generator.connectTo(queue1, 1.0, 1, 1, "out-0", "in-0");
    queue1.connectTo(smo1, 1.0, 1, 1, "out-0", "in-0");
    smo1.connectTo(queue2, 0.15, 1, 1, "out-0", "in-0");
    smo1.connectTo(queue3, 0.13, 1, 1, "out-1", "in-0");
    smo1.connectTo(queue4, feedbackProb4, 1, 1, "out-2", "in-0");
    smo1.connectTo(exitSink, exitProbability, 1, 1, "out-3", "in-0");

    queue2.connectTo(smo2, 1.0, 1, 1, "out-0", "in-0");
    queue3.connectTo(smo3, 1.0, 1, 1, "out-0", "in-0");
    queue4.connectTo(smo4, 1.0, 1, 1, "out-0", "in-0");

    smo2.connectTo(queue1, 1.0, 1, 1, "out-0", "in-0");
    smo3.connectTo(queue1, 1.0, 1, 1, "out-0", "in-0");
    smo4.connectTo(queue1, 1.0, 1, 1, "out-0", "in-0");

    const model: Model = new Model([generator, queue1, smo1, queue2, smo2, queue3, smo3, queue4, smo4, exitSink]);

    return {
        model,
        queue1,
        smo1,
    };
}

function runParameterizedJacksonModel(
    arrivalMean: number,
    serviceMean1: number,
    channels1: number,
    maxQueue1: number,
    feedbackProb4: number,
    distribution: "exp" | "const",
    simulationTime: number,
): SimulationReport {
    const components: { model: Model; queue1: QueueElement; smo1: Process } = createParameterizedJacksonComponents(
        arrivalMean,
        serviceMean1,
        channels1,
        maxQueue1,
        feedbackProb4,
        distribution,
    );

    return components.model.simulate(simulationTime, Math.max(10, Math.round(simulationTime / 100)));
}

function runVerificationScenarios(): VerificationScenarioResult[] {
    const scenariosConfig: {
        scenarioId: string;
        description: string;
        arrivalMean: number;
        serviceMean1: number;
        channels1: number;
        maxQueue1: number;
        distribution: "exp" | "const";
        singleQueueOnly: boolean;
    }[] = [
        {
            scenarioId: "V1",
            description: "Базовий режим мережі Джексона",
            arrivalMean: 2.0,
            serviceMean1: 0.6,
            channels1: 1,
            maxQueue1: Infinity,
            distribution: "exp",
            singleQueueOnly: false,
        },
        {
            scenarioId: "V2",
            description: "Підвищена інтенсивність надходження",
            arrivalMean: 1.5,
            serviceMean1: 0.6,
            channels1: 1,
            maxQueue1: Infinity,
            distribution: "exp",
            singleQueueOnly: false,
        },
        {
            scenarioId: "V3",
            description: "Знижена інтенсивність надходження",
            arrivalMean: 4.0,
            serviceMean1: 0.6,
            channels1: 1,
            maxQueue1: Infinity,
            distribution: "exp",
            singleQueueOnly: false,
        },
        {
            scenarioId: "V4",
            description: "Двоканальний вузол СМО 1 (m = 2)",
            arrivalMean: 1.5,
            serviceMean1: 0.6,
            channels1: 2,
            maxQueue1: Infinity,
            distribution: "exp",
            singleQueueOnly: false,
        },
        {
            scenarioId: "V5",
            description: "Обмежений буфер у СМО 1 (maxqueue = 3)",
            arrivalMean: 1.5,
            serviceMean1: 0.6,
            channels1: 1,
            maxQueue1: 3,
            distribution: "exp",
            singleQueueOnly: false,
        },
        {
            scenarioId: "V6",
            description: "Детерміновані затримки без перевантаження",
            arrivalMean: 2.0,
            serviceMean1: 1.0,
            channels1: 1,
            maxQueue1: Infinity,
            distribution: "const",
            singleQueueOnly: true,
        },
        {
            scenarioId: "V7",
            description: "Перевантажена одноканальна СМО (rho = 2.0)",
            arrivalMean: 0.5,
            serviceMean1: 1.0,
            channels1: 1,
            maxQueue1: Infinity,
            distribution: "exp",
            singleQueueOnly: true,
        },
    ];

    const simulationTime: number = 10000;
    const results: VerificationScenarioResult[] = [];

    for (const scenario of scenariosConfig) {
        let report: SimulationReport;

        if (scenario.singleQueueOnly) {
            const generator: Create = new Create("Generator", scenario.arrivalMean);
            generator.distribution = scenario.distribution;

            const queue1: QueueElement = new QueueElement("Queue 1", scenario.maxQueue1);
            const smo1: Process = new Process("SMO 1", scenario.serviceMean1, scenario.channels1);
            smo1.distribution = scenario.distribution;

            const exitSink: Dispose = new Dispose("System Exit");

            generator.connectTo(queue1);
            queue1.connectTo(smo1);
            smo1.connectTo(exitSink);

            const model: Model = new Model([generator, queue1, smo1, exitSink]);
            report = model.simulate(simulationTime, 200);
        } else {
            report = runParameterizedJacksonModel(
                scenario.arrivalMean,
                scenario.serviceMean1,
                scenario.channels1,
                scenario.maxQueue1,
                0.3,
                scenario.distribution,
                simulationTime,
            );
        }

        const queue1Stat: ElementStatRecord = report.elements.find(
            (record: ElementStatRecord) => record.name === "Queue 1",
        )!;
        const smo1Stat: ElementStatRecord = report.elements.find(
            (record: ElementStatRecord) => record.name === "SMO 1",
        )!;
        const exitStat: ElementStatRecord = report.elements.find(
            (record: ElementStatRecord) => record.type === "Dispose",
        )!;

        results.push({
            scenarioId: scenario.scenarioId,
            description: scenario.description,
            arrivalMean: scenario.arrivalMean,
            serviceMean1: scenario.serviceMean1,
            channels1: scenario.channels1,
            maxQueue1: scenario.maxQueue1 === Infinity ? "∞" : scenario.maxQueue1,
            distribution: scenario.distribution,
            meanQueue1: Number(queue1Stat.meanQueue.toFixed(4)),
            utilization1: Number(smo1Stat.utilization.toFixed(4)),
            failureProb1: Number(queue1Stat.failureProbability.toFixed(4)),
            processed1: smo1Stat.quantity,
            totalExited: exitStat.quantity,
            throughput: Number(report.overallThroughput.toFixed(4)),
        });
    }

    return results;
}

export function runTransientPeriodAnalysis(): CompleteExperimentOutput["transientAnalysis"] {
    const simulationTime: number = 40000;
    const sampleStep: number = 250;
    const trajectoryCount: number = 6;
    const queueTolerance: number = 0.5;
    const utilizationTolerance: number = 0.04;

    interface RawTrajectoryRecord {
        runIndex: number;
        times: number[];
        cumulativeMeanQueue1: number[];
        cumulativeUtilization1: number[];
        queueAccumulatorSnapshots: number[];
        busyTimeAccumulatorSnapshots: number[];
        actualClockSnapshots: number[];
        channelsCount: number;
    }

    const rawTrajectoryRecords: RawTrajectoryRecord[] = [];

    for (let runIndex: number = 1; runIndex <= trajectoryCount; runIndex++) {
        const benchmark: BenchmarkTopologyData = createLecture5Benchmark();
        const model: Model = benchmark.model;
        model.setSampleStep(sampleStep);
        model.init();

        const queue1: QueueElement = model.elements.find(
            (element: Element) => element.name === "Queue 1",
        ) as QueueElement;
        const smo1: Process = model.elements.find((element: Element) => element.name === "SMO 1") as Process;

        const times: number[] = [];
        const cumulativeMeanQueue1: number[] = [];
        const cumulativeUtilization1: number[] = [];
        const queueAccumulatorSnapshots: number[] = [];
        const busyTimeAccumulatorSnapshots: number[] = [];
        const actualClockSnapshots: number[] = [];

        let nextRecordTime: number = sampleStep;

        while (model.tcurr < simulationTime) {
            const stepResult: EventStepRecord | null = model.step(simulationTime + sampleStep);

            if (!stepResult) {
                break;
            }

            while (model.tcurr >= nextRecordTime && nextRecordTime <= simulationTime) {
                const averageQueueValue: number = queue1.getAverageQueue();
                const utilizationValue: number = smo1.getChannelUtilization(model.tcurr);

                times.push(nextRecordTime);
                cumulativeMeanQueue1.push(Number(averageQueueValue.toFixed(4)));
                cumulativeUtilization1.push(Number(utilizationValue.toFixed(4)));
                queueAccumulatorSnapshots.push(queue1.meanQueueAccumulator);
                busyTimeAccumulatorSnapshots.push(smo1.channelBusyTimeAccumulator);
                actualClockSnapshots.push(model.tcurr);
                nextRecordTime += sampleStep;
            }
        }

        rawTrajectoryRecords.push({
            runIndex,
            times,
            cumulativeMeanQueue1,
            cumulativeUtilization1,
            queueAccumulatorSnapshots,
            busyTimeAccumulatorSnapshots,
            actualClockSnapshots,
            channelsCount: smo1.channelsCount,
        });
    }

    const minimumSampleCount: number = Math.min(
        ...rawTrajectoryRecords.map((record: RawTrajectoryRecord): number => record.times.length),
    );
    const commonTimes: number[] =
        minimumSampleCount > 0 ? rawTrajectoryRecords[0].times.slice(0, minimumSampleCount) : [];

    const alignedQueueSeries: number[][] = rawTrajectoryRecords.map((record: RawTrajectoryRecord): number[] =>
        record.cumulativeMeanQueue1.slice(0, minimumSampleCount),
    );
    const alignedUtilizationSeries: number[][] = rawTrajectoryRecords.map((record: RawTrajectoryRecord): number[] =>
        record.cumulativeUtilization1.slice(0, minimumSampleCount),
    );

    const queueSpreadByTime: number[] = computeSpreadSeries(alignedQueueSeries);
    const utilizationSpreadByTime: number[] = computeSpreadSeries(alignedUtilizationSeries);

    const stabilizationTimeQueue1: number | null = findTransientStabilizationTime(
        commonTimes,
        alignedQueueSeries,
        queueTolerance,
    );
    const stabilizationTimeUtil1: number | null = findTransientStabilizationTime(
        commonTimes,
        alignedUtilizationSeries,
        utilizationTolerance,
    );

    const maximumObservedTime: number = commonTimes.length > 0 ? commonTimes[commonTimes.length - 1] : 0;
    const rawDetectedTransientTime: number = Math.max(
        stabilizationTimeQueue1 ?? Math.round(maximumObservedTime * 0.45),
        stabilizationTimeUtil1 ?? Math.round(maximumObservedTime * 0.45),
    );
    const recommendedExperimentDuration: number = Math.max(rawDetectedTransientTime, 20000);

    let cutoffIndex: number = 0;

    if (commonTimes.length > 1) {
        const maximumAllowedCutoffTime: number = Math.floor(maximumObservedTime * 0.5);
        const targetCutoffTime: number = Math.min(rawDetectedTransientTime, maximumAllowedCutoffTime);

        for (let sampleIndex: number = 0; sampleIndex < commonTimes.length - 1; sampleIndex++) {
            cutoffIndex = sampleIndex;

            if (commonTimes[sampleIndex] >= targetCutoffTime) {
                break;
            }
        }
    }

    const discardedTransientPeriod: number = commonTimes.length > 0 ? commonTimes[cutoffIndex] : 0;

    const trajectories: TransientTrajectory[] = rawTrajectoryRecords.map(
        (record: RawTrajectoryRecord): TransientTrajectory => {
            const steadyStateTimes: number[] = [];
            const steadyStateMeanQueue1: number[] = [];
            const steadyStateUtilization1: number[] = [];

            if (minimumSampleCount > cutoffIndex + 1) {
                const baselineClockTime: number = record.actualClockSnapshots[cutoffIndex];
                const baselineQueueAccumulator: number = record.queueAccumulatorSnapshots[cutoffIndex];
                const baselineBusyAccumulator: number = record.busyTimeAccumulatorSnapshots[cutoffIndex];

                for (let sampleIndex: number = cutoffIndex + 1; sampleIndex < minimumSampleCount; sampleIndex++) {
                    const elapsedSteadyDuration: number = record.actualClockSnapshots[sampleIndex] - baselineClockTime;

                    if (elapsedSteadyDuration <= 0) {
                        continue;
                    }

                    const steadyQueueAverage: number =
                        (record.queueAccumulatorSnapshots[sampleIndex] - baselineQueueAccumulator) /
                        elapsedSteadyDuration;
                    const steadyUtilizationAverage: number =
                        (record.busyTimeAccumulatorSnapshots[sampleIndex] - baselineBusyAccumulator) /
                        (record.channelsCount * elapsedSteadyDuration);

                    steadyStateTimes.push(commonTimes[sampleIndex]);
                    steadyStateMeanQueue1.push(Number(steadyQueueAverage.toFixed(4)));
                    steadyStateUtilization1.push(Number(steadyUtilizationAverage.toFixed(4)));
                }
            }

            return {
                runIndex: record.runIndex,
                times: commonTimes,
                cumulativeMeanQueue1: record.cumulativeMeanQueue1.slice(0, minimumSampleCount),
                cumulativeUtilization1: record.cumulativeUtilization1.slice(0, minimumSampleCount),
                steadyStateTimes,
                steadyStateMeanQueue1,
                steadyStateUtilization1,
            };
        },
    );

    const steadyQueueSeries: number[][] = trajectories.map(
        (trajectory: TransientTrajectory): number[] => trajectory.steadyStateMeanQueue1,
    );
    const steadyUtilSeries: number[][] = trajectories.map(
        (trajectory: TransientTrajectory): number[] => trajectory.steadyStateUtilization1,
    );
    const steadyQueueSpreads: number[] = computeSpreadSeries(steadyQueueSeries);
    const steadyUtilSpreads: number[] = computeSpreadSeries(steadyUtilSeries);

    const pilotReplications: number = 30;
    const pilotSimulationDuration: number = 20000;
    const pilotQueues: number[] = [];
    const pilotUtils: number[] = [];

    for (let replicationIndex: number = 0; replicationIndex < pilotReplications; replicationIndex++) {
        const benchmark: BenchmarkTopologyData = createLecture5Benchmark();
        const queue1Element: QueueElement = benchmark.model.elements.find(
            (element: Element) => element.name === "Queue 1",
        ) as QueueElement;
        const smo1Element: Process = benchmark.model.elements.find(
            (element: Element) => element.name === "SMO 1",
        ) as Process;

        const steadyResult: { meanQueue: number; utilization: number } = simulateModelWithWarmupDiscard(
            benchmark.model,
            queue1Element,
            smo1Element,
            discardedTransientPeriod,
            pilotSimulationDuration,
        );

        pilotQueues.push(steadyResult.meanQueue);
        pilotUtils.push(steadyResult.utilization);
    }

    return {
        simulationTime,
        sampleStep,
        queueTolerance,
        utilizationTolerance,
        stabilizationTimeQueue1,
        stabilizationTimeUtil1,
        recommendedExperimentDuration,
        discardedTransientPeriod,
        queueSpreadByTime,
        utilizationSpreadByTime,
        finalQueueSpread: queueSpreadByTime.length > 0 ? queueSpreadByTime[queueSpreadByTime.length - 1] : 0,
        finalUtilizationSpread:
            utilizationSpreadByTime.length > 0 ? utilizationSpreadByTime[utilizationSpreadByTime.length - 1] : 0,
        steadyStateFinalQueueSpread:
            steadyQueueSpreads.length > 0 ? steadyQueueSpreads[steadyQueueSpreads.length - 1] : 0,
        steadyStateFinalUtilizationSpread:
            steadyUtilSpreads.length > 0 ? steadyUtilSpreads[steadyUtilSpreads.length - 1] : 0,
        trajectories,
        pilotReplications,
        pilotSimulationDuration,
        pilotMeanQueue1: Number(computeMean(pilotQueues).toFixed(4)),
        pilotStdQueue1: Number(computeSampleStd(pilotQueues).toFixed(4)),
        pilotMeanUtil1: Number(computeMean(pilotUtils).toFixed(4)),
        pilotStdUtil1: Number(computeSampleStd(pilotUtils).toFixed(4)),
    };
}

function buildSequentialChainModel(processCount: number, algorithm: SchedulingAlgorithm): Model {
    const generator: Create = new Create("Source", 2.0);
    generator.distribution = "exp";

    const elements: Element[] = [generator];
    let previousElement: Element = generator;

    for (let index: number = 1; index <= processCount; index++) {
        const queueElement: QueueElement = new QueueElement(`Queue_${index}`, Infinity);
        const processor: Process = new Process(`SMO_${index}`, 1.2, 1);
        processor.distribution = "exp";
        previousElement.connectTo(queueElement, 1.0, 1, 1, "out-0", "in-0");
        queueElement.connectTo(processor, 1.0, 1, 1, "out-0", "in-0");
        elements.push(queueElement, processor);
        previousElement = processor;
    }

    const sink: Dispose = new Dispose("Exit");
    previousElement.connectTo(sink, 1.0, 1, 1, "out-0", "in-0");
    elements.push(sink);

    const model: Model = new Model(elements);
    model.schedulingAlgorithm = algorithm;

    return model;
}

function runComplexityExperiments(): ComplexityMeasurement[] {
    const processCounts: number[] = [2, 4, 6, 10, 15, 25, 40, 60, 80, 100];
    const algorithms: SchedulingAlgorithm[] = ["LINEAR_SCAN", "EVENT_CALENDAR"];
    const replications: number = 20;
    const simulationTime: number = 2000;
    const measurements: ComplexityMeasurement[] = [];

    for (const processCount of processCounts) {
        for (const algorithm of algorithms) {
            const operationsList: number[] = [];
            const timeMsList: number[] = [];
            const eventsList: number[] = [];

            for (let repIndex: number = 0; repIndex < replications; repIndex++) {
                const model: Model = buildSequentialChainModel(processCount, algorithm);
                const report: SimulationReport = model.simulate(simulationTime, 200);
                operationsList.push(report.totalOperationCount ?? 0);
                timeMsList.push(report.wallClockExecutionTimeMs);
                eventsList.push(report.totalEventsProcessed);
            }

            measurements.push({
                processCount,
                totalElements: processCount * 2 + 2,
                algorithm,
                replications,
                meanOperations: Number(computeMean(operationsList).toFixed(1)),
                stdOperations: Number(computeSampleStd(operationsList).toFixed(1)),
                meanTimeMs: Number(computeMean(timeMsList).toFixed(3)),
                stdTimeMs: Number(computeSampleStd(timeMsList).toFixed(3)),
                meanEvents: Number(computeMean(eventsList).toFixed(1)),
                allOperations: operationsList,
                allTimesMs: timeMsList.map((elapsedTimeMs: number): number => Number(elapsedTimeMs.toFixed(4))),
            });
        }
    }

    return measurements;
}

export function runFactorial2kExperiment(warmupDuration: number): FactorialRunRow[] {
    const arrivalBounds: [number, number] = [1.8, 2.6];
    const serviceBounds: [number, number] = [0.4, 0.7];
    const feedbackBounds: [number, number] = [0.1, 0.3];

    const replications: number = 20;
    const simulationTime: number = 20000;
    const rows: FactorialRunRow[] = [];

    let runNumber: number = 0;

    for (const x3Norm of [-1, 1]) {
        for (const x2Norm of [-1, 1]) {
            for (const x1Norm of [-1, 1]) {
                runNumber += 1;

                const arrivalMean: number = x1Norm === -1 ? arrivalBounds[0] : arrivalBounds[1];
                const serviceMean1: number = x2Norm === -1 ? serviceBounds[0] : serviceBounds[1];
                const feedbackProb4: number = x3Norm === -1 ? feedbackBounds[0] : feedbackBounds[1];
                const exitProb: number = Number((1.0 - 0.15 - 0.13 - feedbackProb4).toFixed(2));

                const queueValues: number[] = [];
                const utilValues: number[] = [];

                for (let repIndex: number = 0; repIndex < replications; repIndex++) {
                    const components: { model: Model; queue1: QueueElement; smo1: Process } =
                        createParameterizedJacksonComponents(
                            arrivalMean,
                            serviceMean1,
                            1,
                            Infinity,
                            feedbackProb4,
                            "exp",
                        );

                    const steadyResult: { meanQueue: number; utilization: number } = simulateModelWithWarmupDiscard(
                        components.model,
                        components.queue1,
                        components.smo1,
                        warmupDuration,
                        simulationTime,
                    );

                    queueValues.push(Number(steadyResult.meanQueue.toFixed(4)));
                    utilValues.push(Number(steadyResult.utilization.toFixed(4)));
                }

                rows.push({
                    runNumber,
                    x1Norm,
                    x2Norm,
                    x3Norm,
                    arrivalMean,
                    serviceMean1,
                    feedbackProb4,
                    exitProb,
                    meanQueue1List: queueValues,
                    utilization1List: utilValues,
                    meanQueue1Avg: Number(computeMean(queueValues).toFixed(4)),
                    meanQueue1Std: Number(computeSampleStd(queueValues).toFixed(4)),
                    utilization1Avg: Number(computeMean(utilValues).toFixed(4)),
                    utilization1Std: Number(computeSampleStd(utilValues).toFixed(4)),
                });
            }
        }
    }

    return rows;
}

function buildBankSimulationModel(strategy: "PROBABILISTIC" | "SHORTEST_QUEUE", enableJockeying: boolean): Model {
    const generator: Create = new Create("Потік авто", 0.5);
    generator.distribution = "exp";
    generator.initialDelay = 0.1;
    generator.routingStrategy = strategy;

    const queue1: QueueElement = new QueueElement("Черга 1", 3);
    queue1.initialQueueCount = 2;
    queue1.enableJockeying = enableJockeying;

    const lane1: Process = new Process("Каса 1", 0.8, 1);
    lane1.distribution = "exp";
    lane1.initialBusyChannelsCount = 1;

    const queue2: QueueElement = new QueueElement("Черга 2", 3);
    queue2.initialQueueCount = 2;
    queue2.enableJockeying = enableJockeying;

    const lane2: Process = new Process("Каса 2", 0.8, 1);
    lane2.distribution = "exp";
    lane2.initialBusyChannelsCount = 1;

    if (enableJockeying) {
        queue1.jockeyingTarget = queue2;
        queue2.jockeyingTarget = queue1;
    }

    const exitSink: Dispose = new Dispose("Виїзд");

    generator.connectTo(queue1, 0.5, 1, 1, "out-0", "in-0");
    generator.connectTo(queue2, 0.5, 1, 1, "out-1", "in-0");
    queue1.connectTo(lane1, 1.0, 1, 1, "out-0", "in-0");
    queue2.connectTo(lane2, 1.0, 1, 1, "out-0", "in-0");
    lane1.connectTo(exitSink, 1.0, 1, 1, "out-0", "in-0");
    lane2.connectTo(exitSink, 1.0, 1, 1, "out-0", "in-0");

    return new Model([generator, queue1, lane1, queue2, lane2, exitSink]);
}

function runRoutingStrategyComparison(): StrategyComparisonRow[] {
    const configurations: {
        strategyName: string;
        strategy: "PROBABILISTIC" | "SHORTEST_QUEUE";
        enableJockeying: boolean;
    }[] = [
        {
            strategyName: "PROBABILISTIC (50/50)",
            strategy: "PROBABILISTIC",
            enableJockeying: false,
        },
        {
            strategyName: "SHORTEST_QUEUE",
            strategy: "SHORTEST_QUEUE",
            enableJockeying: false,
        },
        {
            strategyName: "SHORTEST_QUEUE + Jockeying",
            strategy: "SHORTEST_QUEUE",
            enableJockeying: true,
        },
    ];

    const replications: number = 30;
    const simulationTime: number = 2000;
    const rows: StrategyComparisonRow[] = [];

    for (const config of configurations) {
        const failureProbValues: number[] = [];
        const meanTotalQueueValues: number[] = [];
        const meanWaitTimeValues: number[] = [];
        const jockeyingSwitchesValues: number[] = [];

        for (let repIndex: number = 0; repIndex < replications; repIndex++) {
            const model: Model = buildBankSimulationModel(config.strategy, config.enableJockeying);
            const report: SimulationReport = model.simulate(simulationTime, 200);

            const q1Stat: ElementStatRecord = report.elements.find(
                (record: ElementStatRecord) => record.name === "Черга 1",
            )!;
            const q2Stat: ElementStatRecord = report.elements.find(
                (record: ElementStatRecord) => record.name === "Черга 2",
            )!;

            const totalArrivals: number = q1Stat.totalArrivals + q2Stat.totalArrivals;
            const totalFailures: number = q1Stat.failure + q2Stat.failure;
            const failureProb: number = totalArrivals > 0 ? totalFailures / totalArrivals : 0;

            const combinedMeanQueue: number = q1Stat.meanQueue + q2Stat.meanQueue;
            const weightedWaitTime: number =
                q1Stat.quantity + q2Stat.quantity > 0
                    ? ((q1Stat.meanWaitTime ?? 0) * q1Stat.quantity + (q2Stat.meanWaitTime ?? 0) * q2Stat.quantity) /
                      (q1Stat.quantity + q2Stat.quantity)
                    : 0;

            failureProbValues.push(Number(failureProb.toFixed(5)));
            meanTotalQueueValues.push(Number(combinedMeanQueue.toFixed(4)));
            meanWaitTimeValues.push(Number(weightedWaitTime.toFixed(4)));
            jockeyingSwitchesValues.push(report.totalJockeyingSwitches ?? 0);
        }

        rows.push({
            strategyName: config.strategyName,
            replications,
            failureProbValues,
            meanTotalQueueValues,
            meanWaitTimeValues,
            jockeyingSwitchesValues,
            meanFailureProb: Number(computeMean(failureProbValues).toFixed(5)),
            stdFailureProb: Number(computeSampleStd(failureProbValues).toFixed(5)),
            meanTotalQueue: Number(computeMean(meanTotalQueueValues).toFixed(4)),
            stdTotalQueue: Number(computeSampleStd(meanTotalQueueValues).toFixed(4)),
            meanWaitTime: Number(computeMean(meanWaitTimeValues).toFixed(4)),
            stdWaitTime: Number(computeSampleStd(meanWaitTimeValues).toFixed(4)),
            meanJockeyingSwitches: Number(computeMean(jockeyingSwitchesValues).toFixed(2)),
        });
    }

    return rows;
}

function collectSojournTimeSamples(): number[] {
    const benchmark: BenchmarkTopologyData = createLecture5Benchmark();
    const model: Model = benchmark.model;
    const exitSink: Dispose = model.elements.find((element: Element) => element instanceof Dispose) as Dispose;

    const samples: number[] = [];

    exitSink.addEventListener((payload: SimulationEventPayload): void => {
        if (payload.transaction && payload.time >= 1000) {
            const lifetime: number = payload.transaction.getTotalLifetime(payload.time);
            samples.push(Number(lifetime.toFixed(5)));
        }
    });

    model.simulate(10000, 500);

    return samples;
}

export function runAllCourseworkExperiments(): CompleteExperimentOutput {
    const eventProtocol: EventProtocolRow[] = collectEventProtocol();
    const lecture5Verification: CompleteExperimentOutput["lecture5Verification"] = runLecture5Verification();
    const verificationScenarios: VerificationScenarioResult[] = runVerificationScenarios();
    const transientAnalysis: CompleteExperimentOutput["transientAnalysis"] = runTransientPeriodAnalysis();
    const complexityComparison: ComplexityMeasurement[] = runComplexityExperiments();
    const factorial2kExperiment: FactorialRunRow[] = runFactorial2kExperiment(
        transientAnalysis.discardedTransientPeriod,
    );
    const routingStrategyComparison: StrategyComparisonRow[] = runRoutingStrategyComparison();
    const sojournTimeSamples: number[] = collectSojournTimeSamples();

    const linearAt100: ComplexityMeasurement = complexityComparison.find(
        (row: ComplexityMeasurement) => row.processCount === 100 && row.algorithm === "LINEAR_SCAN",
    )!;
    const calendarAt100: ComplexityMeasurement = complexityComparison.find(
        (row: ComplexityMeasurement) => row.processCount === 100 && row.algorithm === "EVENT_CALENDAR",
    )!;
    const baselineBank: StrategyComparisonRow = routingStrategyComparison[0];
    const optimizedBank: StrategyComparisonRow = routingStrategyComparison[2];

    return {
        generatedAtIso: new Date().toISOString(),
        eventProtocol,
        lecture5Verification,
        verificationScenarios,
        transientAnalysis,
        complexityComparison,
        factorial2kExperiment,
        routingStrategyComparison,
        sojournTimeSamples,
        optimizationComparison: {
            baselineMeanOpsAtN100: linearAt100.meanOperations,
            calendarMeanOpsAtN100: calendarAt100.meanOperations,
            baselineMeanMsAtN100: linearAt100.meanTimeMs,
            calendarMeanMsAtN100: calendarAt100.meanTimeMs,
            baselineBankFailureProb: baselineBank.meanFailureProb,
            optimizedBankFailureProb: optimizedBank.meanFailureProb,
            baselineBankWaitTime: baselineBank.meanWaitTime,
            optimizedBankWaitTime: optimizedBank.meanWaitTime,
        },
    };
}
