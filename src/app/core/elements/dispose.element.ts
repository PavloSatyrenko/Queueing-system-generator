import { Element } from "./element.base";
import { Transaction } from "../entities/transaction";

export class Dispose extends Element {
    public totalLifetimeSum: number = 0;
    public totalLifetimeSquaredSum: number = 0;
    public minLifetime: number = Infinity;
    public maxLifetime: number = 0;

    public lifetimeSumByType: Record<number, number> = {};
    public countByType: Record<number, number> = {};

    public constructor(name: string = "DISPOSE") {
        super(name, 0);
        this.distribution = "const";
        this.delayMean = 0;
    }

    public override inAct(transaction?: Transaction): void {
        this.totalArrivals += 1;
        this.quantity += 1;

        const arrivingTransaction: Transaction = transaction ?? new Transaction(this.tcurr, "Job");
        arrivingTransaction.recordEntry(this.id, this.name, this.tcurr);
        arrivingTransaction.recordDeparture(this.id, this.tcurr);

        const lifetime: number = arrivingTransaction.getTotalLifetime(this.tcurr);
        this.totalLifetimeSum += lifetime;
        this.totalLifetimeSquaredSum += lifetime * lifetime;
        this.minLifetime = Math.min(this.minLifetime, lifetime);
        this.maxLifetime = Math.max(this.maxLifetime, lifetime);

        const typeId: number = arrivingTransaction.typeId || arrivingTransaction.initialTypeId || 1;
        this.lifetimeSumByType[typeId] = (this.lifetimeSumByType[typeId] || 0) + lifetime;
        this.countByType[typeId] = (this.countByType[typeId] || 0) + 1;

        this.emitEvent({
            sourceElement: this,
            transaction: arrivingTransaction,
            eventType: "COMPLETE_SERVICE",
            time: this.tcurr,
        });
    }

    public override outAct(): void {
        return;
    }

    public override doStatistics(): void {
        return;
    }

    public getAverageLifetime(): number {
        return this.quantity > 0 ? this.totalLifetimeSum / this.quantity : 0;
    }

    public getLifetimeStdDev(): number {
        if (this.quantity < 2) {
            return 0;
        }

        const meanSquareContribution: number = (this.totalLifetimeSum * this.totalLifetimeSum) / this.quantity;
        const sampleVariance: number = Math.max(
            0,
            (this.totalLifetimeSquaredSum - meanSquareContribution) / (this.quantity - 1),
        );

        return Math.sqrt(sampleVariance);
    }

    public getAverageLifetimeByType(typeId: number): number {
        const count: number = this.countByType[typeId] || 0;

        return count > 0 ? (this.lifetimeSumByType[typeId] || 0) / count : 0;
    }

    public override reset(): void {
        super.reset();
        this.totalLifetimeSum = 0;
        this.totalLifetimeSquaredSum = 0;
        this.minLifetime = Infinity;
        this.maxLifetime = 0;
        this.lifetimeSumByType = {};
        this.countByType = {};
    }

    public override printResult(): string {
        const averageLifetimeLabel: string = this.getAverageLifetime().toFixed(4);
        const minimumLifetimeLabel: string | number = this.minLifetime === Infinity ? 0 : this.minLifetime.toFixed(4);

        return `${this.name}: totalExited = ${this.quantity}, avgLifetime = ${averageLifetimeLabel}, min = ${minimumLifetimeLabel}, max = ${this.maxLifetime.toFixed(4)}`;
    }
}
