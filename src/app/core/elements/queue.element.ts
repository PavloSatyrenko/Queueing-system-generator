import { Element } from "./element.base";
import { EntityTraceEntry, Transaction, QueueDiscipline } from "../entities/transaction";
import { Process } from "./process.element";
import { RouteBlockingConfig } from "./route-blocking";

interface DownstreamProcessorCandidate {
    processor: Process;
    priority: number;
}

export class QueueElement extends Element {
    public static totalJockeyingSwitches: number = 0;

    public maxqueue: number = Infinity;
    public queueDiscipline: QueueDiscipline = "FIFO";
    public initialQueueCount: number = 0;

    public waitingQueue: Transaction[] = [];

    public meanQueueAccumulator: number = 0;
    public maxObservedQueue: number = 0;
    public totalWaitTime: number = 0;
    public jockeyedOutCount: number = 0;

    public downstreamProcessors: Process[] = [];

    public enableJockeying: boolean = false;
    public jockeyingTarget: QueueElement | null = null;

    public constructor(name: string = "Черга", maxqueue: number = Infinity) {
        super(name, 0.0);
        this.maxqueue = Number.isFinite(maxqueue) ? Math.max(1, Math.floor(maxqueue)) : Infinity;
        this.allRoutesBlockedPolicy = "BLOCK";
    }

    public get queueLength(): number {
        return this.waitingQueue.length;
    }

    public applyInitialConditions(): void {
        this.waitingQueue = [];

        const clampedInitialCount: number = Math.min(Math.max(0, Math.floor(this.initialQueueCount)), this.maxqueue);

        for (let itemIndex: number = 0; itemIndex < clampedInitialCount; itemIndex++) {
            const initialTransaction: Transaction = new Transaction(0, "InitialQueuedJob", 0, 1);
            initialTransaction.recordEntry(this.id, this.name, 0);
            this.waitingQueue.push(initialTransaction);
        }

        this.maxObservedQueue = Math.max(this.maxObservedQueue, this.waitingQueue.length);
    }

    public override canAccept(transaction?: Transaction): boolean {
        if (this.waitingQueue.length === 0 && this.findFreeDownstreamProcessor() !== null) {
            return true;
        }

        return this.waitingQueue.length < this.maxqueue;
    }

    public dispatchAvailableToDownstream(): boolean {
        this.syncStatisticsToCurrentTime();
        let dispatchedAny: boolean = false;

        while (this.waitingQueue.length > 0) {
            const freeProcessor: Process | null = this.findFreeDownstreamProcessor();

            if (!freeProcessor) {
                break;
            }

            const nextTransaction: Transaction | undefined = this.waitingQueue.shift();

            if (!nextTransaction) {
                break;
            }

            this.recordQueueDeparture(nextTransaction, false);

            this.emitEvent({
                sourceElement: this,
                targetElement: freeProcessor,
                transaction: nextTransaction,
                eventType: "DEPARTURE",
                time: this.tcurr,
            });

            freeProcessor.inAct(nextTransaction);
            dispatchedAny = true;
        }

        return dispatchedAny;
    }

    public override inAct(transaction?: Transaction): void {
        this.syncStatisticsToCurrentTime();
        this.totalArrivals += 1;

        const arrivingTransaction: Transaction = transaction || new Transaction(this.tcurr, "Job");
        arrivingTransaction.recordEntry(this.id, this.name, this.tcurr);

        const freeProcessor: Process | null = this.findFreeDownstreamProcessor();

        if (freeProcessor && this.waitingQueue.length === 0) {
            this.quantity += 1;
            arrivingTransaction.recordDeparture(this.id, this.tcurr);

            this.emitEvent({
                sourceElement: this,
                targetElement: freeProcessor,
                transaction: arrivingTransaction,
                eventType: "DEPARTURE",
                time: this.tcurr,
            });

            freeProcessor.inAct(arrivingTransaction);
            return;
        }

        if (this.waitingQueue.length < this.maxqueue) {
            this.insertByDiscipline(arrivingTransaction);
            this.maxObservedQueue = Math.max(this.maxObservedQueue, this.waitingQueue.length);

            this.emitEvent({
                sourceElement: this,
                transaction: arrivingTransaction,
                eventType: "QUEUE_ENTER",
                time: this.tcurr,
            });

            if (freeProcessor) {
                this.dispatchAvailableToDownstream();
            }

            this.checkJockeying();
        } else {
            this.failure += 1;

            this.emitEvent({
                sourceElement: this,
                transaction: arrivingTransaction,
                eventType: "DROP",
                time: this.tcurr,
            });
        }
    }

    public override connectTo(
        targetElement: Element,
        probability: number = 1.0,
        priority: number = 1,
        _outputEntitiesCount?: number,
        sourcePortId: string = "out-0",
        targetPortId: string = "in-0",
        mutateTypeId?: number,
        _blocking?: RouteBlockingConfig,
    ): void {
        super.connectTo(
            targetElement,
            probability,
            priority,
            1,
            sourcePortId,
            targetPortId,
            mutateTypeId,
            undefined,
            1,
        );
    }

    public pullNext(): Transaction | null {
        this.syncStatisticsToCurrentTime();

        if (this.waitingQueue.length === 0) {
            return null;
        }

        const extractedTransaction: Transaction = this.waitingQueue.shift()!;
        this.recordQueueDeparture(extractedTransaction, false);

        this.checkJockeying();

        return extractedTransaction;
    }

    private recordQueueDeparture(
        departingTransaction: Transaction,
        countAsJockeying: boolean,
        departureTime: number = this.tcurr,
    ): void {
        const lastHistoryEntry: EntityTraceEntry | undefined =
            departingTransaction.history[departingTransaction.history.length - 1];
        const entryTime: number =
            lastHistoryEntry && lastHistoryEntry.elementId === this.id
                ? lastHistoryEntry.entryTime
                : departingTransaction.createdAt;

        departingTransaction.recordDeparture(this.id, departureTime);
        this.totalWaitTime += Math.max(0, departureTime - entryTime);

        if (countAsJockeying) {
            this.jockeyedOutCount += 1;
        } else {
            this.quantity += 1;
        }
    }

    public hasWaiting(): boolean {
        return this.waitingQueue.length > 0;
    }

    private findFreeDownstreamProcessor(): Process | null {
        const freeCandidates: DownstreamProcessorCandidate[] = [];

        for (const outgoingRoute of this.outgoingRoutes) {
            if (outgoingRoute.targetElement instanceof Process && outgoingRoute.targetElement.hasFreeChannel()) {
                const candidatePriority: number = Number(outgoingRoute.priority) || 1;
                const existingCandidate: DownstreamProcessorCandidate | undefined = freeCandidates.find(
                    (candidate: DownstreamProcessorCandidate): boolean =>
                        candidate.processor === outgoingRoute.targetElement,
                );

                if (existingCandidate) {
                    if (candidatePriority > existingCandidate.priority) {
                        existingCandidate.priority = candidatePriority;
                    }
                } else {
                    freeCandidates.push({
                        processor: outgoingRoute.targetElement,
                        priority: candidatePriority,
                    });
                }
            }
        }

        for (const downstreamProcessor of this.downstreamProcessors) {
            if (!downstreamProcessor.hasFreeChannel()) {
                continue;
            }

            const alreadyCollected: boolean = freeCandidates.some(
                (candidate: DownstreamProcessorCandidate): boolean => candidate.processor === downstreamProcessor,
            );

            if (!alreadyCollected) {
                freeCandidates.push({
                    processor: downstreamProcessor,
                    priority: 1,
                });
            }
        }

        if (freeCandidates.length === 0) {
            return null;
        }

        let highestPriority: number = -Infinity;

        for (const candidate of freeCandidates) {
            if (candidate.priority > highestPriority) {
                highestPriority = candidate.priority;
            }
        }

        const topPriorityProcessors: Process[] = freeCandidates
            .filter((candidate: DownstreamProcessorCandidate): boolean => candidate.priority === highestPriority)
            .map((candidate: DownstreamProcessorCandidate): Process => candidate.processor);

        if (topPriorityProcessors.length === 1) {
            return topPriorityProcessors[0];
        }

        const randomProcessorIndex: number = Math.floor(Math.random() * topPriorityProcessors.length);

        return topPriorityProcessors[randomProcessorIndex] ?? null;
    }

    private insertByDiscipline(transaction: Transaction): void {
        if (this.queueDiscipline === "LIFO") {
            this.waitingQueue.unshift(transaction);
            return;
        }

        if (this.queueDiscipline === "PRIORITY") {
            let insertionIndex: number = this.waitingQueue.length;

            for (let queueIndex: number = 0; queueIndex < this.waitingQueue.length; queueIndex++) {
                if (transaction.priority > this.waitingQueue[queueIndex].priority) {
                    insertionIndex = queueIndex;
                    break;
                }
            }

            this.waitingQueue.splice(insertionIndex, 0, transaction);
            return;
        }

        this.waitingQueue.push(transaction);
    }

    private transferTransactionOnJockeying(sourceQueue: QueueElement, targetQueue: QueueElement): void {
        const switchedTransaction: Transaction | undefined = sourceQueue.waitingQueue.pop();

        if (!switchedTransaction) {
            return;
        }

        const switchTime: number = this.tcurr;

        sourceQueue.recordQueueDeparture(switchedTransaction, true, switchTime);
        switchedTransaction.recordEntry(targetQueue.id, targetQueue.name, switchTime);

        targetQueue.insertByDiscipline(switchedTransaction);
        targetQueue.maxObservedQueue = Math.max(
            targetQueue.maxObservedQueue,
            targetQueue.waitingQueue.length,
        );
        QueueElement.totalJockeyingSwitches += 1;

        sourceQueue.emitEvent({
            sourceElement: sourceQueue,
            targetElement: targetQueue,
            transaction: switchedTransaction,
            eventType: "JOCKEYING",
            time: switchTime,
        });

        targetQueue.dispatchAvailableToDownstream();
    }

    public checkJockeying(): void {
        if (!this.enableJockeying || !this.jockeyingTarget) {
            return;
        }

        this.syncStatisticsToCurrentTime();
        this.jockeyingTarget.syncStatisticsToCurrentTime();

        const queueLengthDifference: number = this.waitingQueue.length - this.jockeyingTarget.waitingQueue.length;

        if (
            queueLengthDifference >= 2 &&
            this.waitingQueue.length > 0 &&
            this.jockeyingTarget.waitingQueue.length < this.jockeyingTarget.maxqueue
        ) {
            this.transferTransactionOnJockeying(this, this.jockeyingTarget);
            return;
        }

        if (
            queueLengthDifference <= -2 &&
            this.jockeyingTarget.waitingQueue.length > 0 &&
            this.waitingQueue.length < this.maxqueue
        ) {
            this.transferTransactionOnJockeying(this.jockeyingTarget, this);
        }
    }

    public override outAct(): void {
        return;
    }

    public override doStatistics(delta: number): void {
        if (delta <= 0) {
            return;
        }

        this.meanQueueAccumulator += this.waitingQueue.length * delta;
        this.lastStatisticsTime += delta;
    }

    public getAverageQueue(): number {
        this.syncStatisticsToCurrentTime();

        return this.tcurr > 0 ? this.meanQueueAccumulator / this.tcurr : 0.0;
    }

    public getAverageWaitTime(): number {
        const totalDeparturesCount: number = this.quantity + this.jockeyedOutCount;

        return totalDeparturesCount > 0 ? this.totalWaitTime / totalDeparturesCount : 0.0;
    }

    public getFailureProbability(): number {
        const totalArrivalsCount: number = this.totalArrivals;

        return totalArrivalsCount > 0 ? this.failure / totalArrivalsCount : 0.0;
    }

    public override reset(): void {
        super.reset();
        this.waitingQueue = [];
        this.meanQueueAccumulator = 0;
        this.maxObservedQueue = 0;
        this.totalWaitTime = 0;
        this.jockeyedOutCount = 0;
    }
}
