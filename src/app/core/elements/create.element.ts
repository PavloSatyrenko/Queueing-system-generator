import { Element, RouteConnection } from "./element.base";
import { Transaction } from "../entities/transaction";

export interface EntityTypeConfig {
    typeId: number;
    label: string;
    probability: number;
    priority?: number;
}

export class Create extends Element {
    public maxQuantity: number = 0;
    public entityTypeLabel: string = "Job";
    public initialDelay: number | null = null;
    public typeDistribution: EntityTypeConfig[] = [];
    public isBlocked: boolean = false;
    public blockedTimeAccumulator: number = 0;
    private pendingBlockedTransaction: Transaction | null = null;

    public constructor(name: string = "CREATOR", delayMean: number = 2.0) {
        super(name, delayMean);
        this.distribution = "exp";
        this.allRoutesBlockedPolicy = "DROP";
    }

    public initEmission(startTime: number = 0): void {
        this.tcurr = startTime;
        this.isBlocked = false;
        this.blockedState = 0;
        this.pendingBlockedTransaction = null;

        const hasValidInitialDelay: boolean =
            this.initialDelay !== null && this.initialDelay !== undefined && Number.isFinite(Number(this.initialDelay));

        const firstDelayDuration: number = hasValidInitialDelay
            ? Math.max(0, Number(this.initialDelay))
            : this.getDelay();

        this.tnext = this.tcurr + firstDelayDuration;
        this.state = 1;
    }

    public override inAct(): void {
        return;
    }

    private selectEntityTypeConfiguration(): { typeId: number; label: string; priority: number } {
        if (!this.typeDistribution || this.typeDistribution.length === 0) {
            return {
                typeId: 1,
                label: this.entityTypeLabel,
                priority: 0,
            };
        }

        const totalProbability: number = this.typeDistribution.reduce(
            (sum: number, item: EntityTypeConfig) => sum + Math.max(0, Number(item.probability) || 0),
            0,
        );

        if (totalProbability <= 0) {
            const firstConfig: EntityTypeConfig = this.typeDistribution[0];

            return {
                typeId: firstConfig.typeId,
                label: firstConfig.label || `Type${firstConfig.typeId}`,
                priority: firstConfig.priority || 0,
            };
        }

        const randomThreshold: number = Math.random() * totalProbability;
        let cumulativeProbability: number = 0;

        for (const item of this.typeDistribution) {
            const itemProbability: number = Math.max(0, Number(item.probability) || 0);

            if (itemProbability <= 0) {
                continue;
            }

            cumulativeProbability += itemProbability;

            if (randomThreshold <= cumulativeProbability || Math.abs(randomThreshold - cumulativeProbability) < 1e-9) {
                return {
                    typeId: item.typeId,
                    label: item.label || `Type${item.typeId}`,
                    priority: item.priority || 0,
                };
            }
        }

        const fallbackConfig: EntityTypeConfig = this.typeDistribution[this.typeDistribution.length - 1];

        return {
            typeId: fallbackConfig.typeId,
            label: fallbackConfig.label || `Type${fallbackConfig.typeId}`,
            priority: fallbackConfig.priority || 0,
        };
    }

    public override outAct(): Transaction {
        this.syncStatisticsToCurrentTime();
        const selectedConfig: { typeId: number; label: string; priority: number } =
            this.selectEntityTypeConfiguration();

        const generatedTransaction: Transaction = new Transaction(
            this.tcurr,
            selectedConfig.label,
            selectedConfig.priority,
            selectedConfig.typeId,
        );

        let selectedRoute: RouteConnection | null = null;

        if (this.outgoingRoutes.length > 0) {
            selectedRoute = this.selectOutgoingRoute(generatedTransaction);

            if (!selectedRoute) {
                this.blockedCount += 1;

                if (this.allRoutesBlockedPolicy === "BLOCK") {
                    this.isBlocked = true;
                    this.blockedState = 1;
                    this.pendingBlockedTransaction = generatedTransaction;
                    this.tnext = Infinity;
                    this.state = 0;

                    this.emitEvent({
                        sourceElement: this,
                        transaction: generatedTransaction,
                        eventType: "BLOCKED",
                        time: this.tcurr,
                    });

                    return generatedTransaction;
                }

                this.quantity += 1;
                this.failure += 1;

                if (this.maxQuantity > 0 && this.quantity >= this.maxQuantity) {
                    this.tnext = Infinity;
                    this.state = 0;
                } else {
                    this.tnext = this.tcurr + this.getDelay();
                    this.state = 1;
                }

                this.emitEvent({
                    sourceElement: this,
                    transaction: generatedTransaction,
                    eventType: "DROP",
                    time: this.tcurr,
                });

                return generatedTransaction;
            }
        }

        this.completeEmission(generatedTransaction, selectedRoute);

        return generatedTransaction;
    }

    private completeEmission(emittedTransaction: Transaction, selectedRoute: RouteConnection | null): void {
        this.quantity += 1;
        this.isBlocked = false;
        this.blockedState = 0;
        this.pendingBlockedTransaction = null;

        emittedTransaction.recordEntry(this.id, this.name, this.tcurr);
        emittedTransaction.recordDeparture(this.id, this.tcurr);

        if (this.maxQuantity > 0 && this.quantity >= this.maxQuantity) {
            this.tnext = Infinity;
            this.state = 0;
        } else {
            this.tnext = this.tcurr + this.getDelay();
            this.state = 1;
        }

        this.emitEvent({
            sourceElement: this,
            transaction: emittedTransaction,
            eventType: "DEPARTURE",
            time: this.tcurr,
        });

        this.dispatchEntity(emittedTransaction, selectedRoute);
    }

    public tryUnblock(): boolean {
        this.syncStatisticsToCurrentTime();

        if (!this.isBlocked) {
            return false;
        }

        const heldTransaction: Transaction =
            this.pendingBlockedTransaction ??
            new Transaction(this.tcurr, this.entityTypeLabel, 0, 1);

        let selectedRoute: RouteConnection | null = null;

        if (this.outgoingRoutes.length > 0) {
            selectedRoute = this.selectOutgoingRoute(heldTransaction);

            if (!selectedRoute) {
                return false;
            }
        }

        this.emitEvent({
            sourceElement: this,
            targetElement: selectedRoute?.targetElement ?? this.nextElement ?? undefined,
            transaction: heldTransaction,
            eventType: "UNBLOCKED",
            time: this.tcurr,
        });

        this.completeEmission(heldTransaction, selectedRoute);

        return true;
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

    public override doStatistics(delta: number): void {
        if (delta <= 0) {
            return;
        }

        if (this.isBlocked) {
            this.blockedTimeAccumulator += delta;
        }

        this.lastStatisticsTime += delta;
    }

    public getBlockedRatio(currentTime: number): number {
        this.syncStatisticsToCurrentTime(currentTime);

        return currentTime > 0 ? this.blockedTimeAccumulator / currentTime : 0;
    }

    public override reset(): void {
        super.reset();
        this.isBlocked = false;
        this.blockedTimeAccumulator = 0;
        this.pendingBlockedTransaction = null;
    }

    public override printResult(): string {
        const nextEmissionLabel: string = this.tnext === Infinity ? "DONE" : this.tnext.toFixed(4);

        return `${this.name}: emitted = ${this.quantity}, nextEmission = ${nextEmissionLabel}, blocked = ${this.blockedCount}`;
    }
}
