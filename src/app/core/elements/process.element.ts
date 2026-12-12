import { Element, RouteConnection } from "./element.base";
import { Transaction } from "../entities/transaction";
import { FunRand } from "../sim-math/fun-rand";
import { InspectableSimulationElement } from "./route-blocking";

export interface UpstreamQueueSource extends InspectableSimulationElement {
    hasWaiting(): boolean;
    pullNext(): Transaction | null;
}

export class Process extends Element {
    public channelsCount: number = 1;

    public delayByType: Record<number, number> = {};

    public initialBusyChannelsCount: number = 0;

    public upstreamQueues: UpstreamQueueSource[] = [];

    public channelStates: number[] = [];
    public channelTnext: number[] = [];
    public channelTransactions: (Transaction | null)[] = [];

    public channelBusyTimeAccumulator: number = 0;
    public channelBlockedTimeAccumulator: number = 0;
    public channelCapacityTimeAccumulator: number = 0;

    public constructor(name: string = "PROCESSOR", delayMean: number = 1.0, channelsCount: number = 1) {
        super(name, delayMean);
        const rawChannels: number = Number(channelsCount);
        this.channelsCount = Number.isFinite(rawChannels) ? Math.max(1, Math.floor(rawChannels)) : 1;
        this.distribution = "exp";
        this.allRoutesBlockedPolicy = "BLOCK";
        this.initChannels();
    }

    public hasFreeChannel(): boolean {
        return this.channelStates.some((channelState: number) => channelState === 0);
    }

    public override canAccept(): boolean {
        return this.hasFreeChannel();
    }

    public override getDelay(transaction?: Transaction): number {
        let meanDelay: number = this.delayMean;

        if (transaction && this.delayByType[transaction.typeId] !== undefined) {
            meanDelay = this.delayByType[transaction.typeId];
        }

        return FunRand.generate(this.distribution, meanDelay, this.delayDev, this.erlangK);
    }

    public applyInitialConditions(): void {
        this.initChannels();

        if (this.initialBusyChannelsCount > 0) {
            const busyChannelsToCreate: number = Math.min(
                this.channelsCount,
                Math.max(0, Math.floor(this.initialBusyChannelsCount)),
            );

            for (let channelIndex: number = 0; channelIndex < busyChannelsToCreate; channelIndex++) {
                this.channelStates[channelIndex] = 1;
                const initialTransaction: Transaction = new Transaction(0, "InitialJob", 0, 1);
                initialTransaction.recordEntry(this.id, this.name, 0);
                initialTransaction.recordServiceStart(this.id, 0);
                this.channelTransactions[channelIndex] = initialTransaction;
                this.channelTnext[channelIndex] = this.getDelay(initialTransaction);
            }
        }

        this.updateStateAndTnext();
    }

    public initChannels(): void {
        this.channelStates = new Array<number>(this.channelsCount).fill(0);
        this.channelTnext = new Array<number>(this.channelsCount).fill(Infinity);
        this.channelTransactions = new Array<Transaction | null>(this.channelsCount).fill(null);
        this.tnext = Infinity;
        this.state = 0;
        this.blockedState = 0;
    }

    public setChannelsCount(count: number): void {
        const rawCount: number = Number(count);
        const normalizedCount: number = Number.isFinite(rawCount) ? Math.max(1, Math.floor(rawCount)) : 1;

        if (this.channelStates.length === 0) {
            this.channelsCount = normalizedCount;
            this.initChannels();
            return;
        }

        this.syncStatisticsToCurrentTime();
        this.channelsCount = normalizedCount;

        const nextStates: number[] = new Array<number>(normalizedCount).fill(0);
        const nextCompletionTimes: number[] = new Array<number>(normalizedCount).fill(Infinity);
        const nextTransactions: (Transaction | null)[] = new Array<Transaction | null>(normalizedCount).fill(null);
        const preservedCount: number = Math.min(this.channelStates.length, normalizedCount);

        for (let channelIndex: number = 0; channelIndex < preservedCount; channelIndex++) {
            nextStates[channelIndex] = this.channelStates[channelIndex];
            nextCompletionTimes[channelIndex] = this.channelTnext[channelIndex];
            nextTransactions[channelIndex] = this.channelTransactions[channelIndex];
        }

        this.channelStates = nextStates;
        this.channelTnext = nextCompletionTimes;
        this.channelTransactions = nextTransactions;
        this.updateStateAndTnext();
    }

    public override inAct(transaction?: Transaction): void {
        this.totalArrivals += 1;

        const arrivingTransaction: Transaction = transaction || new Transaction(this.tcurr, "Job");
        arrivingTransaction.recordEntry(this.id, this.name, this.tcurr);

        const idleChannelIndex: number = this.channelStates.findIndex((channelState: number) => channelState === 0);

        if (idleChannelIndex !== -1) {
            this.startServiceOnChannel(idleChannelIndex, arrivingTransaction);
            return;
        }

        this.failure += 1;

        this.emitEvent({
            sourceElement: this,
            transaction: arrivingTransaction,
            eventType: "DROP",
            time: this.tcurr,
        });
    }

    private startServiceOnChannel(channelIndex: number, transaction: Transaction): void {
        this.channelStates[channelIndex] = 1;
        this.channelTransactions[channelIndex] = transaction;

        const serviceDelay: number = this.getDelay(transaction);
        this.channelTnext[channelIndex] = this.tcurr + serviceDelay;
        transaction.recordServiceStart(this.id, this.tcurr);

        this.updateStateAndTnext();

        this.emitEvent({
            sourceElement: this,
            transaction,
            eventType: "START_SERVICE",
            time: this.tcurr,
        });
    }

    private findCompletedChannelIndex(): number {
        let activeChannelIndex: number = -1;
        let minimumDifference: number = 1e-9;

        for (let channelIndex: number = 0; channelIndex < this.channelsCount; channelIndex++) {
            if (this.channelStates[channelIndex] === 1) {
                const difference: number = Math.abs(this.channelTnext[channelIndex] - this.tcurr);

                if (difference < minimumDifference) {
                    minimumDifference = difference;
                    activeChannelIndex = channelIndex;
                    break;
                }
            }
        }

        if (activeChannelIndex === -1) {
            let earliestCompletionTime: number = Infinity;

            for (let channelIndex: number = 0; channelIndex < this.channelsCount; channelIndex++) {
                if (
                    this.channelStates[channelIndex] === 1 &&
                    this.channelTnext[channelIndex] < earliestCompletionTime
                ) {
                    earliestCompletionTime = this.channelTnext[channelIndex];
                    activeChannelIndex = channelIndex;
                }
            }
        }

        return activeChannelIndex;
    }

    private pullNextFromUpstreamQueue(): Transaction | null {
        for (const upstreamQueue of this.upstreamQueues) {
            if (typeof upstreamQueue.hasWaiting === "function" && upstreamQueue.hasWaiting()) {
                const pulledTransaction: Transaction | null = upstreamQueue.pullNext();

                if (pulledTransaction) {
                    this.totalArrivals += 1;
                    pulledTransaction.recordEntry(this.id, this.name, this.tcurr);
                    return pulledTransaction;
                }
            }
        }

        return null;
    }

    private advanceChannelAfterCompletion(channelIndex: number): void {
        const nextTransaction: Transaction | null =
            this.upstreamQueues.length > 0 ? this.pullNextFromUpstreamQueue() : null;

        if (nextTransaction) {
            this.startServiceOnChannel(channelIndex, nextTransaction);
            return;
        }

        this.channelStates[channelIndex] = 0;
        this.channelTransactions[channelIndex] = null;
        this.channelTnext[channelIndex] = Infinity;
        this.updateStateAndTnext();
    }

    public override outAct(): Transaction | void {
        const activeChannelIndex: number = this.findCompletedChannelIndex();

        if (activeChannelIndex === -1) {
            return;
        }

        const finishedTransaction: Transaction | null = this.channelTransactions[activeChannelIndex];
        let selectedRoute: RouteConnection | null = null;

        if (this.outgoingRoutes.length > 0) {
            selectedRoute = this.selectOutgoingRoute(finishedTransaction ?? undefined);

            if (!selectedRoute) {
                this.blockedCount += 1;

                if (this.allRoutesBlockedPolicy === "BLOCK") {
                    this.channelStates[activeChannelIndex] = 2;
                    this.channelTnext[activeChannelIndex] = Infinity;
                    this.updateStateAndTnext();

                    this.emitEvent({
                        sourceElement: this,
                        transaction: finishedTransaction || undefined,
                        eventType: "BLOCKED",
                        time: this.tcurr,
                    });

                    return;
                }

                this.quantity += 1;
                this.failure += 1;

                if (finishedTransaction) {
                    finishedTransaction.recordDeparture(this.id, this.tcurr);
                }

                this.advanceChannelAfterCompletion(activeChannelIndex);

                this.emitEvent({
                    sourceElement: this,
                    transaction: finishedTransaction || undefined,
                    eventType: "DROP",
                    time: this.tcurr,
                });

                return finishedTransaction ?? undefined;
            }
        }

        this.quantity += 1;

        if (finishedTransaction) {
            finishedTransaction.recordDeparture(this.id, this.tcurr);
        }

        this.emitEvent({
            sourceElement: this,
            transaction: finishedTransaction || undefined,
            eventType: "COMPLETE_SERVICE",
            time: this.tcurr,
        });

        this.advanceChannelAfterCompletion(activeChannelIndex);

        if (finishedTransaction) {
            this.dispatchEntity(finishedTransaction, selectedRoute);
            return finishedTransaction;
        }
    }

    public tryUnblockChannels(): boolean {
        if (this.blockedState === 0) {
            return false;
        }

        let unblockedAnyChannel: boolean = false;

        for (let channelIndex: number = 0; channelIndex < this.channelsCount; channelIndex++) {
            if (this.channelStates[channelIndex] !== 2) {
                continue;
            }

            const heldTransaction: Transaction | null = this.channelTransactions[channelIndex];
            let selectedRoute: RouteConnection | null = null;

            if (this.outgoingRoutes.length > 0) {
                selectedRoute = this.selectOutgoingRoute(heldTransaction ?? undefined);

                if (!selectedRoute) {
                    continue;
                }
            } else if (!this.nextElement) {
                continue;
            }

            this.quantity += 1;

            if (heldTransaction) {
                heldTransaction.recordDeparture(this.id, this.tcurr);
            }

            this.emitEvent({
                sourceElement: this,
                targetElement: selectedRoute?.targetElement ?? this.nextElement ?? undefined,
                transaction: heldTransaction || undefined,
                eventType: "UNBLOCKED",
                time: this.tcurr,
            });

            this.emitEvent({
                sourceElement: this,
                transaction: heldTransaction || undefined,
                eventType: "COMPLETE_SERVICE",
                time: this.tcurr,
            });

            this.advanceChannelAfterCompletion(channelIndex);

            if (heldTransaction) {
                this.dispatchEntity(heldTransaction, selectedRoute);
            }

            unblockedAnyChannel = true;
        }

        return unblockedAnyChannel;
    }

    private dispatchEntity(transaction: Transaction, preselectedRoute: RouteConnection | null = null): void {
        const selectedRoute: RouteConnection | null = preselectedRoute ?? this.selectOutgoingRoute(transaction);

        if (selectedRoute && selectedRoute.targetElement) {
            this.dispatchTransactionToRoute(selectedRoute, transaction, true);
            return;
        }

        if (this.nextElement) {
            this.emitEvent({
                sourceElement: this,
                targetElement: this.nextElement,
                transaction,
                eventType: "ARRIVAL",
                time: this.tcurr,
            });

            this.nextElement.inAct(transaction);
        }
    }

    private updateStateAndTnext(): void {
        this.syncStatisticsToCurrentTime();
        let busyChannelsCount: number = 0;
        let blockedChannelsCount: number = 0;
        let earliestNextTime: number = Infinity;

        for (let channelIndex: number = 0; channelIndex < this.channelsCount; channelIndex++) {
            if (this.channelStates[channelIndex] === 1) {
                busyChannelsCount += 1;

                if (this.channelTnext[channelIndex] < earliestNextTime) {
                    earliestNextTime = this.channelTnext[channelIndex];
                }
            } else if (this.channelStates[channelIndex] === 2) {
                blockedChannelsCount += 1;
            }
        }

        this.state = busyChannelsCount;
        this.blockedState = blockedChannelsCount;
        this.tnext = earliestNextTime;
    }

    public override doStatistics(delta: number): void {
        if (delta <= 0) {
            return;
        }

        this.channelBusyTimeAccumulator += this.state * delta;
        this.channelBlockedTimeAccumulator += this.blockedState * delta;
        this.channelCapacityTimeAccumulator += this.channelsCount * delta;
        this.lastStatisticsTime += delta;
    }

    public getChannelUtilization(currentTime: number): number {
        this.syncStatisticsToCurrentTime(currentTime);
        const totalChannelCapacityTime: number =
            this.channelCapacityTimeAccumulator > 0
                ? this.channelCapacityTimeAccumulator
                : this.channelsCount * currentTime;

        return totalChannelCapacityTime > 0
            ? Math.min(1, this.channelBusyTimeAccumulator / totalChannelCapacityTime)
            : 0;
    }

    public getBlockedRatio(currentTime: number): number {
        this.syncStatisticsToCurrentTime(currentTime);
        const totalChannelCapacityTime: number =
            this.channelCapacityTimeAccumulator > 0
                ? this.channelCapacityTimeAccumulator
                : this.channelsCount * currentTime;

        return totalChannelCapacityTime > 0
            ? Math.min(1, this.channelBlockedTimeAccumulator / totalChannelCapacityTime)
            : 0;
    }

    public getFailureProbability(): number {
        return this.totalArrivals > 0 ? this.failure / this.totalArrivals : 0;
    }

    public override reset(): void {
        super.reset();
        this.channelBusyTimeAccumulator = 0;
        this.channelBlockedTimeAccumulator = 0;
        this.channelCapacityTimeAccumulator = 0;
        this.initChannels();
    }

    public override printResult(): string {
        const utilizationLabel: string = this.getChannelUtilization(this.tcurr).toFixed(4);
        const failureProbabilityLabel: string = this.getFailureProbability().toFixed(4);

        return `${this.name}: quantity = ${this.quantity}, arrivals = ${this.totalArrivals}, utilization = ${utilizationLabel}, failureProb = ${failureProbabilityLabel}, blocked = ${this.blockedCount}`;
    }
}
