import { describe, it, expect, beforeEach } from "vitest";
import { Transaction } from "./transaction";

describe("Transaction", (): void => {
    beforeEach((): void => {
        Transaction.resetSequence();
    });

    it("should assign sequential identifiers and preserve initial type metadata", (): void => {
        const firstTransaction: Transaction = new Transaction(1.5, "Order", 2, 3);
        const secondTransaction: Transaction = new Transaction(2.0);

        expect(firstTransaction.id).toBe(1);
        expect(secondTransaction.id).toBe(2);
        expect(firstTransaction.createdAt).toBe(1.5);
        expect(firstTransaction.entityType).toBe("Order");
        expect(firstTransaction.priority).toBe(2);
        expect(firstTransaction.typeId).toBe(3);
        expect(firstTransaction.initialTypeId).toBe(3);

        firstTransaction.setTypeId(5);

        expect(firstTransaction.typeId).toBe(5);
        expect(firstTransaction.initialTypeId).toBe(3);
    });

    it("should record trace history and compute total lifetime accurately", (): void => {
        const trackedTransaction: Transaction = new Transaction(10.0, "Packet", 1, 1);

        trackedTransaction.recordEntry(1, "Queue 1", 10.0);
        trackedTransaction.recordDeparture(1, 12.5);
        trackedTransaction.recordEntry(2, "SMO 1", 12.5);
        trackedTransaction.recordServiceStart(2, 12.5);
        trackedTransaction.recordDeparture(2, 16.0);

        expect(trackedTransaction.history.length).toBe(2);
        expect(trackedTransaction.history[0].departureTime).toBe(12.5);
        expect(trackedTransaction.history[1].serviceStartTime).toBe(12.5);
        expect(trackedTransaction.history[1].departureTime).toBe(16.0);
        expect(trackedTransaction.getTotalLifetime(16.0)).toBe(6.0);
    });
});
