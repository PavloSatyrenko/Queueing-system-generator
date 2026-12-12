import { FunRand, DistributionType } from "../sim-math/fun-rand";
import { EntityTraceEntry, Transaction } from "../entities/transaction";
import {
    AllRoutesBlockedPolicy,
    InspectableSimulationElement,
    RouteBlockingConfig,
    RouteBlockingEvaluator,
} from "./route-blocking";

export type RoutingStrategy = "PROBABILISTIC" | "PRIORITY_CONDITION" | "SHORTEST_QUEUE";

export interface RouteConnection {
    targetElement: Element;
    targetPortId?: string;
    sourcePortId?: string;
    probability?: number;
    priority?: number;
    inputEntitiesCount?: number;
    outputEntitiesCount?: number;
    accumulatedTransactions?: Transaction[];
    mutateTypeId?: number;
    blocking?: RouteBlockingConfig;
}

export interface SimulationEventPayload {
    sourceElement: Element;
    targetElement?: Element;
    transaction?: Transaction;
    eventType:
        | "ARRIVAL"
        | "START_SERVICE"
        | "COMPLETE_SERVICE"
        | "DEPARTURE"
        | "DROP"
        | "QUEUE_ENTER"
        | "JOCKEYING"
        | "GROUP_ACCUMULATE"
        | "BLOCKED"
        | "UNBLOCKED";
    time: number;
}

export type SimEventListener = (payload: SimulationEventPayload) => void;

export interface SimulationClockRef {
    currentTime: number;
}

export type NextTimeChangeListener = (element: Element) => void;

interface ShortestQueueCandidate {
    route: RouteConnection;
    queueLength: number;
    busyPenalty: number;
    priority: number;
}

export abstract class Element implements InspectableSimulationElement {
    private static sequenceId: number = 0;

    public id: number;
    public name: string;
    private internalNextTime: number = Infinity;
    private localTcurr: number = 0;
    private simulationClockRef: SimulationClockRef | null = null;
    private nextTimeChangeListener: NextTimeChangeListener | null = null;
    protected lastStatisticsTime: number = 0;
    public state: number = 0;
    public blockedState: number = 0;
    public blockedCount: number = 0;

    public delayMean: number = 1.0;
    public delayDev: number = 0.0;
    public erlangK: number = 1;
    public distribution: DistributionType = "exp";

    public quantity: number = 0;
    public totalArrivals: number = 0;
    public failure: number = 0;

    public outgoingRoutes: RouteConnection[] = [];
    public nextElement: Element | null = null;
    public routingStrategy: RoutingStrategy = "PROBABILISTIC";
    public allRoutesBlockedPolicy: AllRoutesBlockedPolicy = "DROP";
    public modelElements: Element[] = [];

    protected eventListeners: SimEventListener[] = [];

    public constructor(name: string = "Element", delayMean: number = 1.0) {
        this.id = ++Element.sequenceId;
        this.name = name;
        this.delayMean = delayMean;
    }

    public get tnext(): number {
        return this.internalNextTime;
    }

    public set tnext(value: number) {
        if (this.internalNextTime === value) {
            return;
        }

        this.internalNextTime = value;

        if (this.nextTimeChangeListener) {
            this.nextTimeChangeListener(this);
        }
    }

    public get tcurr(): number {
        return this.simulationClockRef !== null ? this.simulationClockRef.currentTime : this.localTcurr;
    }

    public set tcurr(value: number) {
        this.localTcurr = value;
    }

    public bindSimulationClock(clockRef: SimulationClockRef | null): void {
        this.simulationClockRef = clockRef;
    }

    public setNextTimeChangeListener(listener: NextTimeChangeListener | null): void {
        this.nextTimeChangeListener = listener;
    }

    public syncStatisticsToCurrentTime(targetTime?: number): void {
        const effectiveTime: number = targetTime !== undefined ? targetTime : this.tcurr;
        const delta: number = effectiveTime - this.lastStatisticsTime;

        if (delta > 0) {
            this.doStatistics(delta);
        }
    }

    public addEventListener(listener: SimEventListener): void {
        this.eventListeners.push(listener);
    }

    public removeEventListener(listener: SimEventListener): void {
        this.eventListeners = this.eventListeners.filter(
            (registeredListener: SimEventListener) => registeredListener !== listener,
        );
    }

    protected emitEvent(payload: SimulationEventPayload): void {
        for (const listener of this.eventListeners) {
            listener(payload);
        }
    }

    public getDelay(): number {
        return FunRand.generate(this.distribution, this.delayMean, this.delayDev, this.erlangK);
    }

    public canAccept(transaction?: Transaction): boolean {
        if (!transaction) {
            return true;
        }

        return true;
    }

    public abstract inAct(transaction?: Transaction): void;

    public abstract outAct(): Transaction | void;

    public abstract doStatistics(delta: number): void;

    public connectTo(
        targetElement: Element,
        probability: number = 1.0,
        priority: number = 1,
        outputEntitiesCount: number = 1,
        sourcePortId: string = "out-0",
        targetPortId: string = "in-0",
        mutateTypeId?: number,
        blocking?: RouteBlockingConfig,
        inputEntitiesCount: number = 1,
    ): void {
        const sanitizedInputCount: number =
            Number.isFinite(Number(inputEntitiesCount)) && Number(inputEntitiesCount) >= 1
                ? Math.floor(Number(inputEntitiesCount))
                : 1;
        const sanitizedOutputCount: number =
            Number.isFinite(Number(outputEntitiesCount)) && Number(outputEntitiesCount) >= 1
                ? Math.floor(Number(outputEntitiesCount))
                : 1;

        this.outgoingRoutes.push({
            targetElement,
            probability,
            priority,
            inputEntitiesCount: sanitizedInputCount,
            outputEntitiesCount: sanitizedOutputCount,
            accumulatedTransactions: [],
            sourcePortId,
            targetPortId,
            mutateTypeId,
            blocking,
        });

        if (!this.nextElement) {
            this.nextElement = targetElement;
        }
    }

    public clearRoutes(): void {
        this.outgoingRoutes = [];
        this.nextElement = null;
    }

    public isRouteBlocked(route: RouteConnection, transaction?: Transaction): boolean {
        const allSimulationElements: InspectableSimulationElement[] =
            this.modelElements.length > 0 ? this.modelElements : [this, route.targetElement];

        return RouteBlockingEvaluator.isRouteBlocked(
            route.blocking,
            route.targetElement,
            this.tcurr,
            transaction,
            allSimulationElements,
        );
    }

    public hasExplicitRouteBlocking(): boolean {
        return this.outgoingRoutes.some((route: RouteConnection) =>
            RouteBlockingEvaluator.isExplicitBlockingConfigured(route.blocking),
        );
    }

    protected getTargetQueueLength(targetElement: Element): number {
        return RouteBlockingEvaluator.getQueueLength(targetElement);
    }

    protected getTargetBusyPenalty(targetElement: Element): number {
        return RouteBlockingEvaluator.getFreeChannelsCount(targetElement) === 0 ? 1 : 0;
    }

    protected selectRandomCandidateFromRoutes(candidateRoutes: RouteConnection[]): RouteConnection | null {
        if (candidateRoutes.length === 0) {
            return null;
        }

        const randomRouteIndex: number = Math.floor(Math.random() * candidateRoutes.length);

        return candidateRoutes[randomRouteIndex] ?? null;
    }

    protected selectShortestQueueCandidateFromRoutes(
        candidateRoutes: RouteConnection[],
        requireCapacity: boolean,
        transaction?: Transaction,
    ): RouteConnection | null {
        const availableCandidates: ShortestQueueCandidate[] = [];

        for (const candidateRoute of candidateRoutes) {
            const targetElement: Element = candidateRoute.targetElement;

            if (requireCapacity && !this.canRouteAcceptImmediately(candidateRoute, transaction)) {
                continue;
            }

            availableCandidates.push({
                route: candidateRoute,
                queueLength: this.getTargetQueueLength(targetElement),
                busyPenalty: this.getTargetBusyPenalty(targetElement),
                priority: Number(candidateRoute.priority) || 1,
            });
        }

        if (availableCandidates.length === 0) {
            return null;
        }

        availableCandidates.sort(
            (firstCandidate: ShortestQueueCandidate, secondCandidate: ShortestQueueCandidate): number => {
                if (firstCandidate.queueLength !== secondCandidate.queueLength) {
                    return firstCandidate.queueLength - secondCandidate.queueLength;
                }

                if (firstCandidate.busyPenalty !== secondCandidate.busyPenalty) {
                    return firstCandidate.busyPenalty - secondCandidate.busyPenalty;
                }

                return secondCandidate.priority - firstCandidate.priority;
            },
        );

        const bestCandidate: ShortestQueueCandidate = availableCandidates[0];
        const tiedShortestRoutes: RouteConnection[] = availableCandidates
            .filter(
                (candidate: ShortestQueueCandidate): boolean =>
                    candidate.queueLength === bestCandidate.queueLength &&
                    candidate.busyPenalty === bestCandidate.busyPenalty &&
                    candidate.priority === bestCandidate.priority,
            )
            .map((candidate: ShortestQueueCandidate): RouteConnection => candidate.route);

        if (tiedShortestRoutes.length === 1) {
            return tiedShortestRoutes[0];
        }

        return this.selectRandomCandidateFromRoutes(tiedShortestRoutes);
    }

    private canRouteAcceptImmediately(route: RouteConnection, transaction?: Transaction): boolean {
        const rawInputCount: number = Number(route.inputEntitiesCount ?? 1);
        const effectiveInputCount: number =
            Number.isFinite(rawInputCount) && rawInputCount >= 1 ? Math.floor(rawInputCount) : 1;

        if (effectiveInputCount > 1) {
            const currentAccumulatedCount: number = route.accumulatedTransactions?.length ?? 0;

            if (currentAccumulatedCount + 1 < effectiveInputCount) {
                return true;
            }
        }

        return route.targetElement.canAccept(transaction);
    }

    protected selectPriorityCandidateFromRoutes(
        candidateRoutes: RouteConnection[],
        transaction?: Transaction,
        requireCapacity: boolean = true,
    ): RouteConnection | null {
        const eligibleRoutes: RouteConnection[] = requireCapacity
            ? candidateRoutes.filter((route: RouteConnection): boolean => {
                  if (RouteBlockingEvaluator.isExplicitBlockingConfigured(route.blocking)) {
                      return true;
                  }

                  return this.canRouteAcceptImmediately(route, transaction);
              })
            : candidateRoutes;

        if (eligibleRoutes.length === 0) {
            return null;
        }

        const sortedRoutes: RouteConnection[] = [...eligibleRoutes].sort(
            (firstRoute: RouteConnection, secondRoute: RouteConnection): number =>
                (Number(secondRoute.priority) || 0) - (Number(firstRoute.priority) || 0),
        );

        const highestPriority: number = Number(sortedRoutes[0].priority) || 0;
        const topPriorityGroup: RouteConnection[] = sortedRoutes.filter(
            (route: RouteConnection): boolean => (Number(route.priority) || 0) === highestPriority,
        );

        if (topPriorityGroup.length === 1) {
            return topPriorityGroup[0];
        }

        const totalGroupProbability: number = topPriorityGroup.reduce(
            (sum: number, route: RouteConnection): number => sum + Math.max(0, Number(route.probability) || 0),
            0,
        );

        if (totalGroupProbability > 0) {
            return this.selectProbabilisticCandidateFromRoutes(topPriorityGroup);
        }

        return this.selectRandomCandidateFromRoutes(topPriorityGroup);
    }

    protected selectProbabilisticCandidateFromRoutes(candidateRoutes: RouteConnection[]): RouteConnection | null {
        if (candidateRoutes.length === 0) {
            return null;
        }

        const totalProbability: number = candidateRoutes.reduce(
            (sum: number, route: RouteConnection): number => sum + Math.max(0, Number(route.probability) || 0),
            0,
        );

        if (totalProbability <= 0) {
            return this.selectRandomCandidateFromRoutes(candidateRoutes);
        }

        const randomThreshold: number = Math.random() * totalProbability;
        let cumulativeProbability: number = 0;

        for (const candidateRoute of candidateRoutes) {
            const routeProbability: number = Math.max(0, Number(candidateRoute.probability) || 0);

            if (routeProbability <= 0) {
                continue;
            }

            cumulativeProbability += routeProbability;

            if (randomThreshold <= cumulativeProbability || Math.abs(randomThreshold - cumulativeProbability) < 1e-9) {
                return candidateRoute;
            }
        }

        return candidateRoutes[candidateRoutes.length - 1] || null;
    }

    protected selectOutgoingRoute(transaction?: Transaction): RouteConnection | null {
        if (this.outgoingRoutes.length === 0) {
            return null;
        }

        const openRoutes: RouteConnection[] = this.outgoingRoutes.filter(
            (candidateRoute: RouteConnection): boolean => !this.isRouteBlocked(candidateRoute, transaction),
        );

        if (openRoutes.length === 0) {
            return null;
        }

        const hasExplicitBlocking: boolean = this.hasExplicitRouteBlocking();

        if (this.routingStrategy === "SHORTEST_QUEUE") {
            const availableShortestRoute: RouteConnection | null = this.selectShortestQueueCandidateFromRoutes(
                openRoutes,
                true,
                transaction,
            );

            if (availableShortestRoute) {
                return availableShortestRoute;
            }

            if (hasExplicitBlocking || this.allRoutesBlockedPolicy === "BLOCK") {
                return null;
            }

            return this.selectShortestQueueCandidateFromRoutes(openRoutes, false, transaction);
        }

        if (this.routingStrategy === "PRIORITY_CONDITION") {
            const availablePriorityRoute: RouteConnection | null = this.selectPriorityCandidateFromRoutes(
                openRoutes,
                transaction,
            );

            if (availablePriorityRoute) {
                return availablePriorityRoute;
            }

            if (hasExplicitBlocking || this.allRoutesBlockedPolicy === "BLOCK") {
                return null;
            }

            return this.selectPriorityCandidateFromRoutes(openRoutes, transaction, false);
        }

        return this.selectProbabilisticCandidateFromRoutes(openRoutes);
    }

    protected dispatchTransactionToRoute(
        route: RouteConnection,
        transaction: Transaction,
        emitArrivalEvent: boolean = true,
    ): void {
        if (
            route.mutateTypeId !== undefined &&
            route.mutateTypeId !== null &&
            !Number.isNaN(Number(route.mutateTypeId))
        ) {
            transaction.setTypeId(Number(route.mutateTypeId));
        }

        const rawInputCount: number = Number(route.inputEntitiesCount ?? 1);
        const effectiveInputCount: number =
            Number.isFinite(rawInputCount) && rawInputCount >= 1 ? Math.floor(rawInputCount) : 1;
        const rawOutputCount: number = Number(route.outputEntitiesCount ?? 1);
        const effectiveOutputCount: number =
            Number.isFinite(rawOutputCount) && rawOutputCount >= 1 ? Math.floor(rawOutputCount) : 1;

        let forwardedTransaction: Transaction = transaction;

        if (effectiveInputCount > 1) {
            if (!Array.isArray(route.accumulatedTransactions)) {
                route.accumulatedTransactions = [];
            }

            route.accumulatedTransactions.push(transaction);

            if (route.accumulatedTransactions.length < effectiveInputCount) {
                if (emitArrivalEvent) {
                    this.emitEvent({
                        sourceElement: this,
                        targetElement: route.targetElement,
                        transaction,
                        eventType: "GROUP_ACCUMULATE",
                        time: this.tcurr,
                    });
                }

                return;
            }

            const groupedBatch: Transaction[] = route.accumulatedTransactions.splice(0, effectiveInputCount);
            let highestBatchPriority: number = transaction.priority;
            let createdAtSum: number = 0;

            for (const batchItem of groupedBatch) {
                if (batchItem.priority > highestBatchPriority) {
                    highestBatchPriority = batchItem.priority;
                }

                createdAtSum += batchItem.createdAt;
            }

            const groupedCreatedAt: number = createdAtSum / groupedBatch.length;

            forwardedTransaction = new Transaction(
                groupedCreatedAt,
                `${transaction.entityType}_group${effectiveInputCount}`,
                highestBatchPriority,
                transaction.typeId,
            );
            forwardedTransaction.history = transaction.history.map(
                (traceEntry: EntityTraceEntry): EntityTraceEntry => ({ ...traceEntry }),
            );
        }

        if (effectiveOutputCount > 1) {
            for (let entityIndex: number = 0; entityIndex < effectiveOutputCount; entityIndex++) {
                const spawnedTransaction: Transaction = new Transaction(
                    forwardedTransaction.createdAt,
                    `${forwardedTransaction.entityType}_sub${entityIndex + 1}`,
                    forwardedTransaction.priority,
                    forwardedTransaction.typeId,
                );
                spawnedTransaction.history = forwardedTransaction.history.map(
                    (traceEntry: EntityTraceEntry): EntityTraceEntry => ({ ...traceEntry }),
                );

                if (emitArrivalEvent) {
                    this.emitEvent({
                        sourceElement: this,
                        targetElement: route.targetElement,
                        transaction: spawnedTransaction,
                        eventType: "ARRIVAL",
                        time: this.tcurr,
                    });
                }

                route.targetElement.inAct(spawnedTransaction);
            }

            return;
        }

        if (emitArrivalEvent) {
            this.emitEvent({
                sourceElement: this,
                targetElement: route.targetElement,
                transaction: forwardedTransaction,
                eventType: "ARRIVAL",
                time: this.tcurr,
            });
        }

        route.targetElement.inAct(forwardedTransaction);
    }

    public reset(): void {
        this.localTcurr = 0;
        this.lastStatisticsTime = 0;
        this.tnext = Infinity;
        this.state = 0;
        this.blockedState = 0;
        this.blockedCount = 0;
        this.quantity = 0;
        this.totalArrivals = 0;
        this.failure = 0;

        for (const outgoingRoute of this.outgoingRoutes) {
            outgoingRoute.accumulatedTransactions = [];
        }
    }

    public printResult(): string {
        return `${this.name} (id: ${this.id}): quantity = ${this.quantity}, arrivals = ${this.totalArrivals}, failure = ${this.failure}`;
    }

    public static resetIdSequence(): void {
        Element.sequenceId = 0;
    }
}
