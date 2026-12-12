import { Element, SimulationClockRef } from "../elements/element.base";
import { Create } from "../elements/create.element";
import { Process } from "../elements/process.element";
import { QueueElement } from "../elements/queue.element";
import { Dispose } from "../elements/dispose.element";
import { Transaction } from "../entities/transaction";
import { EventCalendar, CalendarEvent } from "./event-calendar";
import { SimulationReport, ElementStatRecord, EventStepRecord, TimeSamplePoint } from "./simulation-stats";

export type SchedulingAlgorithm = "LINEAR_SCAN" | "EVENT_CALENDAR";

export class Model {
    private static readonly MAX_CONSECUTIVE_ZERO_DELTA_STEPS: number = 10000;

    public elements: Element[] = [];
    public tcurr: number = 0;
    public tnext: number = 0;
    public activeEventElementId: number = 0;
    public totalEventsCount: number = 0;
    public totalOperationsCount: number = 0;
    private currentSchedulingAlgorithm: SchedulingAlgorithm = "LINEAR_SCAN";
    public eventCalendar: EventCalendar = new EventCalendar();

    private readonly simulationClock: SimulationClockRef = { currentTime: 0 };
    private hasPotentialBlocking: boolean = false;

    public samplePoints: TimeSamplePoint[] = [];
    private lastSampleTime: number = 0;
    private sampleStep: number = 10;

    public constructor(elements: Element[] = []) {
        this.elements = elements;
    }

    public get schedulingAlgorithm(): SchedulingAlgorithm {
        return this.currentSchedulingAlgorithm;
    }

    public set schedulingAlgorithm(algorithm: SchedulingAlgorithm) {
        this.currentSchedulingAlgorithm = algorithm;

        if (algorithm === "EVENT_CALENDAR" && this.elements.length > 0) {
            this.eventCalendar.rebuild(this.elements);
        }
    }

    public addElement(element: Element): void {
        this.elements.push(element);
        element.modelElements = this.elements;
        element.bindSimulationClock(this.simulationClock);
    }

    public setElements(elements: Element[]): void {
        this.elements = elements;

        for (const element of this.elements) {
            element.modelElements = this.elements;
            element.bindSimulationClock(this.simulationClock);
        }
    }

    public setSampleStep(sampleInterval: number): void {
        const numericInterval: number = Number(sampleInterval);
        this.sampleStep = Number.isFinite(numericInterval) && numericInterval > 0 ? numericInterval : 10;
    }

    public init(): void {
        this.tcurr = 0;
        this.tnext = 0;
        this.simulationClock.currentTime = 0;
        this.activeEventElementId = 0;
        this.totalEventsCount = 0;
        this.totalOperationsCount = 0;
        this.hasPotentialBlocking = false;
        QueueElement.totalJockeyingSwitches = 0;
        this.samplePoints = [];
        this.lastSampleTime = 0;
        Transaction.resetSequence();

        for (const element of this.elements) {
            element.setNextTimeChangeListener(null);
            element.bindSimulationClock(this.simulationClock);
            element.modelElements = this.elements;
            element.reset();

            if (element.hasExplicitRouteBlocking() || element.allRoutesBlockedPolicy === "BLOCK") {
                this.hasPotentialBlocking = true;
            }

            if (element instanceof Create) {
                element.initEmission(0);
            } else if (element instanceof Process) {
                element.upstreamQueues = [];
                element.applyInitialConditions();
            } else if (element instanceof QueueElement) {
                element.downstreamProcessors = [];
                element.applyInitialConditions();
            }
        }

        for (const element of this.elements) {
            if (element instanceof QueueElement) {
                for (const outgoingRoute of element.outgoingRoutes) {
                    if (outgoingRoute.targetElement instanceof Process) {
                        element.downstreamProcessors.push(outgoingRoute.targetElement);

                        if (!outgoingRoute.targetElement.upstreamQueues.includes(element)) {
                            outgoingRoute.targetElement.upstreamQueues.push(element);
                        }

                        break;
                    }
                }
            }
        }

        for (const element of this.elements) {
            if (element instanceof QueueElement) {
                element.dispatchAvailableToDownstream();
            }
        }

        this.eventCalendar.clear();

        for (const element of this.elements) {
            element.setNextTimeChangeListener((changedElement: Element): void => {
                if (this.currentSchedulingAlgorithm === "EVENT_CALENDAR") {
                    this.eventCalendar.syncElement(changedElement);
                }
            });
        }

        if (this.currentSchedulingAlgorithm === "EVENT_CALENDAR") {
            this.eventCalendar.rebuild(this.elements);
            this.totalOperationsCount += Math.max(1, Math.ceil(Math.log2(Math.max(2, this.elements.length))));
        }

        this.recordSample();
    }

    private shouldResolveUnblockingCascade(): boolean {
        if (this.hasPotentialBlocking) {
            return true;
        }

        for (const element of this.elements) {
            if (element.blockedState > 0 || element.hasExplicitRouteBlocking() || element.allRoutesBlockedPolicy === "BLOCK") {
                this.hasPotentialBlocking = true;
                return true;
            }
        }

        return false;
    }

    private resolveUnblockingCascade(): void {
        let didUnblockAnyElement: boolean = true;
        let cascadeIterationCount: number = 0;
        const maximumCascadeIterations: number = Math.max(10, this.elements.length * 4);

        while (didUnblockAnyElement && cascadeIterationCount < maximumCascadeIterations) {
            didUnblockAnyElement = false;
            cascadeIterationCount += 1;

            for (const element of this.elements) {
                if (element instanceof Process) {
                    if (element.tryUnblockChannels()) {
                        didUnblockAnyElement = true;
                    }
                } else if (element instanceof QueueElement) {
                    if (element.dispatchAvailableToDownstream()) {
                        didUnblockAnyElement = true;
                    }
                } else if (element instanceof Create) {
                    if (element.tryUnblock()) {
                        didUnblockAnyElement = true;
                    }
                }
            }
        }
    }

    public step(maxTime?: number): EventStepRecord | null {
        if (this.currentSchedulingAlgorithm === "LINEAR_SCAN") {
            return this.stepLinearScan(maxTime);
        }

        return this.stepEventCalendar(maxTime);
    }

    private stepLinearScan(maxTime?: number): EventStepRecord | null {
        let minimumNextTime: number = Infinity;
        let eventElement: Element | null = null;

        this.totalOperationsCount += this.elements.length;

        for (const candidateElement of this.elements) {
            if (candidateElement.tnext < minimumNextTime) {
                minimumNextTime = candidateElement.tnext;
                eventElement = candidateElement;
            }
        }

        if (!eventElement || minimumNextTime === Infinity || (maxTime !== undefined && minimumNextTime > maxTime)) {
            return null;
        }

        this.tnext = minimumNextTime;
        this.activeEventElementId = eventElement.id;

        const timeDelta: number = this.tnext - this.tcurr;

        if (timeDelta > 0) {
            for (const element of this.elements) {
                element.doStatistics(timeDelta);
            }
        }

        this.tcurr = this.tnext;
        this.simulationClock.currentTime = this.tcurr;

        const activeElements: Element[] = [];

        for (const element of this.elements) {
            if (Math.abs(element.tnext - this.tcurr) < 1e-9) {
                activeElements.push(element);
            }
        }

        for (const activeElement of activeElements) {
            activeElement.outAct();
        }

        if (this.shouldResolveUnblockingCascade()) {
            this.resolveUnblockingCascade();
        }

        this.totalEventsCount += 1;

        if (this.tcurr - this.lastSampleTime >= this.sampleStep) {
            this.recordSample();
            this.lastSampleTime = this.tcurr;
        }

        return {
            time: this.tcurr,
            delta: timeDelta,
            triggeredElementId: eventElement.id,
            triggeredElementName: eventElement.name,
            eventType: eventElement.constructor.name,
            description: `${eventElement.name}: подія при t=${this.tcurr.toFixed(4)}`,
        };
    }

    private stepEventCalendar(maxTime?: number): EventStepRecord | null {
        const peekedEvent: CalendarEvent | null = this.eventCalendar.peekMin();

        if (
            !peekedEvent ||
            peekedEvent.time === Infinity ||
            (maxTime !== undefined && peekedEvent.time > maxTime)
        ) {
            return null;
        }

        const minimumNextTime: number = peekedEvent.time;
        const primaryElement: Element = peekedEvent.element;

        this.tnext = minimumNextTime;
        this.activeEventElementId = primaryElement.id;

        const timeDelta: number = this.tnext - this.tcurr;
        this.tcurr = this.tnext;
        this.simulationClock.currentTime = this.tcurr;

        const activeElements: Element[] = [];

        while (true) {
            const topEvent: CalendarEvent | null = this.eventCalendar.peekMin();

            if (!topEvent || Math.abs(topEvent.time - this.tcurr) >= 1e-9) {
                break;
            }

            const extractedEvent: CalendarEvent | null = this.eventCalendar.extractMin();

            if (extractedEvent) {
                activeElements.push(extractedEvent.element);
            }
        }

        const heapLogCost: number = Math.max(1, Math.ceil(Math.log2(Math.max(2, this.elements.length))));
        this.totalOperationsCount += heapLogCost;

        for (const activeElement of activeElements) {
            activeElement.outAct();
            this.eventCalendar.syncElement(activeElement);
        }

        if (this.shouldResolveUnblockingCascade()) {
            this.resolveUnblockingCascade();
        }

        this.totalEventsCount += 1;

        if (this.tcurr - this.lastSampleTime >= this.sampleStep) {
            this.recordSample();
            this.lastSampleTime = this.tcurr;
        }

        return {
            time: this.tcurr,
            delta: timeDelta,
            triggeredElementId: primaryElement.id,
            triggeredElementName: primaryElement.name,
            eventType: primaryElement.constructor.name,
            description: `${primaryElement.name}: подія при t=${this.tcurr.toFixed(4)}`,
        };
    }

    public simulate(maxTime: number, sampleInterval: number = 10): SimulationReport {
        const startTimeWallClock: number = performance.now();
        this.setSampleStep(sampleInterval);
        this.init();

        let consecutiveZeroDeltaSteps: number = 0;

        while (this.tcurr < maxTime) {
            const stepResult: EventStepRecord | null = this.step(maxTime);

            if (!stepResult) {
                break;
            }

            if (stepResult.delta <= 1e-12) {
                consecutiveZeroDeltaSteps += 1;

                if (consecutiveZeroDeltaSteps >= Model.MAX_CONSECUTIVE_ZERO_DELTA_STEPS) {
                    break;
                }
            } else {
                consecutiveZeroDeltaSteps = 0;
            }
        }

        this.recordFinalSample();

        const endTimeWallClock: number = performance.now();
        const executionDurationMs: number = endTimeWallClock - startTimeWallClock;

        return this.generateReport(maxTime, executionDurationMs);
    }

    public recordFinalSample(): void {
        if (this.samplePoints.length === 0 || this.tcurr > this.lastSampleTime) {
            this.recordSample();
            this.lastSampleTime = this.tcurr;
        }
    }

    private recordSample(): void {
        const queuesSnapshot: Record<number, number> = {};
        const utilizationsSnapshot: Record<number, number> = {};

        for (const element of this.elements) {
            if (element instanceof Process) {
                utilizationsSnapshot[element.id] = element.getChannelUtilization(this.tcurr);
            } else if (element instanceof QueueElement) {
                queuesSnapshot[element.id] = element.waitingQueue.length;
            }
        }

        this.samplePoints.push({
            time: this.tcurr,
            queues: queuesSnapshot,
            utilizations: utilizationsSnapshot,
        });
    }

    public generateReport(durationRequested: number, executionTimeMs: number): SimulationReport {
        const elementRecords: ElementStatRecord[] = this.elements.map((element: Element) => {
            let elementTypeLabel: "Create" | "Queue" | "Process" | "Dispose" = "Process";
            let meanQueueLength: number = 0;
            let maximumQueueLength: number = 0;
            let utilizationRate: number = 0;
            let meanWaitingTime: number = 0;
            let currentQueueLength: number = 0;
            let busyChannelsCount: number = 0;
            let totalChannelsCount: number = 1;
            let blockedRatioValue: number = 0;
            let blockedChannelsCount: number = element.blockedState;
            let hasPairedQueueFlag: boolean = false;
            let hasQueueMetricsFlag: boolean = false;

            if (element instanceof Create) {
                elementTypeLabel = "Create";
                blockedRatioValue = element.getBlockedRatio(this.tcurr);
            } else if (element instanceof QueueElement) {
                elementTypeLabel = "Queue";
                meanQueueLength = element.getAverageQueue();
                maximumQueueLength = element.maxObservedQueue;
                currentQueueLength = element.waitingQueue.length;
                meanWaitingTime = element.getAverageWaitTime();
                hasQueueMetricsFlag = true;
            } else if (element instanceof Process) {
                elementTypeLabel = "Process";
                utilizationRate = element.getChannelUtilization(this.tcurr);
                busyChannelsCount = element.state;
                totalChannelsCount = element.channelsCount;
                blockedRatioValue = element.getBlockedRatio(this.tcurr);
                blockedChannelsCount = element.blockedState;
                hasPairedQueueFlag = element.upstreamQueues.length > 0;
                hasQueueMetricsFlag = false;
            } else if (element instanceof Dispose) {
                elementTypeLabel = "Dispose";
                meanWaitingTime = element.getAverageLifetime();
            }

            const failureDenominator: number =
                element instanceof Create ? element.quantity : element.totalArrivals;

            return {
                id: element.id,
                name: element.name,
                type: elementTypeLabel,
                quantity: element.quantity,
                totalArrivals: element.totalArrivals,
                failure: element.failure,
                failureProbability: failureDenominator > 0 ? element.failure / failureDenominator : 0,
                meanQueue: meanQueueLength,
                maxQueue: maximumQueueLength,
                utilization: utilizationRate,
                meanWaitTime: meanWaitingTime,
                currentQueue: currentQueueLength,
                busyChannels: busyChannelsCount,
                channelsCount: totalChannelsCount,
                blockedCount: element.blockedCount,
                blockedRatio: blockedRatioValue,
                blockedChannels: blockedChannelsCount,
                hasPairedQueue: hasPairedQueueFlag,
                hasQueueMetrics: hasQueueMetricsFlag,
            };
        });

        const disposeRecords: ElementStatRecord[] = elementRecords.filter(
            (record: ElementStatRecord) => record.type === "Dispose",
        );
        const totalCompletedCount: number =
            disposeRecords.length > 0
                ? disposeRecords.reduce(
                      (accumulator: number, record: ElementStatRecord) => accumulator + record.quantity,
                      0,
                  )
                : elementRecords
                      .filter((record: ElementStatRecord) => record.type === "Process")
                      .reduce((accumulator: number, record: ElementStatRecord) => accumulator + record.quantity, 0);

        const systemThroughput: number = this.tcurr > 0 ? totalCompletedCount / this.tcurr : 0;
        const totalBlockedEventsCount: number = elementRecords.reduce(
            (accumulator: number, record: ElementStatRecord) => accumulator + (record.blockedCount ?? 0),
            0,
        );
        const totalFailuresCount: number = elementRecords.reduce(
            (accumulator: number, record: ElementStatRecord) => accumulator + record.failure,
            0,
        );

        const disposeNodes: Dispose[] = this.elements.filter(
            (element: Element): element is Dispose => element instanceof Dispose,
        );
        const aggregatedLifetimeSumByType: Record<number, number> = {};
        const aggregatedCountByType: Record<number, number> = {};
        let totalExitedFromDispose: number = 0;
        let totalExitedLifetimeSum: number = 0;
        let totalExitedLifetimeSquaredSum: number = 0;
        let minimumExitedLifetime: number = Infinity;
        let maximumExitedLifetime: number = 0;

        for (const disposeNode of disposeNodes) {
            if (disposeNode.quantity > 0) {
                totalExitedFromDispose += disposeNode.quantity;
                totalExitedLifetimeSum += disposeNode.totalLifetimeSum;
                totalExitedLifetimeSquaredSum += disposeNode.totalLifetimeSquaredSum;
                minimumExitedLifetime = Math.min(minimumExitedLifetime, disposeNode.minLifetime);
                maximumExitedLifetime = Math.max(maximumExitedLifetime, disposeNode.maxLifetime);
            }

            for (const [typeIdKey, typeCount] of Object.entries(disposeNode.countByType)) {
                const numericTypeId: number = Number(typeIdKey);

                if (typeCount > 0) {
                    aggregatedCountByType[numericTypeId] = (aggregatedCountByType[numericTypeId] || 0) + typeCount;
                    aggregatedLifetimeSumByType[numericTypeId] =
                        (aggregatedLifetimeSumByType[numericTypeId] || 0) +
                        (disposeNode.lifetimeSumByType[numericTypeId] || 0);
                }
            }
        }

        const meanSystemTimeValue: number | undefined =
            totalExitedFromDispose > 0 ? totalExitedLifetimeSum / totalExitedFromDispose : undefined;
        let stdSystemTimeValue: number | undefined = undefined;

        if (totalExitedFromDispose > 0) {
            if (totalExitedFromDispose >= 2) {
                const meanSquareContribution: number =
                    (totalExitedLifetimeSum * totalExitedLifetimeSum) / totalExitedFromDispose;
                const sampleVariance: number = Math.max(
                    0,
                    (totalExitedLifetimeSquaredSum - meanSquareContribution) / (totalExitedFromDispose - 1),
                );
                stdSystemTimeValue = Math.sqrt(sampleVariance);
            } else {
                stdSystemTimeValue = 0;
            }
        }

        const minSystemTimeValue: number | undefined =
            totalExitedFromDispose > 0 && minimumExitedLifetime !== Infinity ? minimumExitedLifetime : undefined;
        const maxSystemTimeValue: number | undefined =
            totalExitedFromDispose > 0 ? maximumExitedLifetime : undefined;

        const lifetimeByType: Record<number, number> = {};

        for (const [typeIdKey, totalTypeCount] of Object.entries(aggregatedCountByType)) {
            const numericTypeId: number = Number(typeIdKey);

            if (totalTypeCount > 0) {
                lifetimeByType[numericTypeId] = aggregatedLifetimeSumByType[numericTypeId] / totalTypeCount;
            }
        }

        return {
            simulationDuration: durationRequested,
            actualModelTime: this.tcurr,
            totalEventsProcessed: this.totalEventsCount,
            wallClockExecutionTimeMs: executionTimeMs,
            schedulingAlgorithm: this.schedulingAlgorithm,
            totalOperationCount: this.totalOperationsCount,
            totalJockeyingSwitches: QueueElement.totalJockeyingSwitches,
            totalBlockedEvents: totalBlockedEventsCount,
            totalCompleted: totalCompletedCount,
            totalFailures: totalFailuresCount,
            meanSystemTime: meanSystemTimeValue,
            stdSystemTime: stdSystemTimeValue,
            minSystemTime: minSystemTimeValue,
            maxSystemTime: maxSystemTimeValue,
            lifetimeByType: Object.keys(lifetimeByType).length > 0 ? lifetimeByType : undefined,
            elements: elementRecords,
            overallThroughput: systemThroughput,
            historySamples: this.samplePoints,
        };
    }

    public printResult(): void {
        console.log("\n------------- RESULTS -------------");

        for (const element of this.elements) {
            console.log(element.printResult());
        }
    }
}
