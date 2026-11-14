import { describe, it, expect } from "vitest";
import { Dispose } from "./dispose.element";
import { SimulationEventPayload } from "./element.base";
import { Transaction } from "../entities/transaction";

describe("Dispose", (): void => {
    it("should initialize defaults and ignore outAct and doStatistics calls", (): void => {
        const disposeElement: Dispose = new Dispose("Exit");

        disposeElement.tcurr = 10;
        disposeElement.outAct();
        disposeElement.doStatistics();

        expect(disposeElement.name).toBe("Exit");
        expect(disposeElement.delayMean).toBe(0);
        expect(disposeElement.distribution).toBe("const");
        expect(disposeElement.getAverageLifetime()).toBe(0);
        expect(disposeElement.getAverageLifetimeByType(1)).toBe(0);
        expect(disposeElement.printResult()).toContain("avgLifetime = 0.0000");
        expect(disposeElement.printResult()).toContain("min = 0");
    });

    it("should record lifetimes globally and per entity type on inAct", (): void => {
        const disposeElement: Dispose = new Dispose("Sink");
        const capturedPayloads: SimulationEventPayload[] = [];

        disposeElement.addEventListener((payload: SimulationEventPayload): void => {
            capturedPayloads.push(payload);
        });

        const urgentTransaction: Transaction = new Transaction(10, "Urgent", 10, 2);
        const regularTransaction: Transaction = new Transaction(20, "Regular", 1, 1);

        disposeElement.tcurr = 25;
        disposeElement.inAct(urgentTransaction);

        disposeElement.tcurr = 45;
        disposeElement.inAct(regularTransaction);

        expect(disposeElement.quantity).toBe(2);
        expect(disposeElement.totalArrivals).toBe(2);
        expect(disposeElement.minLifetime).toBe(15);
        expect(disposeElement.maxLifetime).toBe(25);
        expect(disposeElement.getAverageLifetime()).toBe(20);
        expect(disposeElement.getLifetimeStdDev()).toBeCloseTo(Math.sqrt(50), 4);
        expect(disposeElement.getAverageLifetimeByType(2)).toBe(15);
        expect(disposeElement.getAverageLifetimeByType(1)).toBe(25);
        expect(capturedPayloads.length).toBe(2);
        expect(capturedPayloads[0].eventType).toBe("COMPLETE_SERVICE");

        const summaryText: string = disposeElement.printResult();

        expect(summaryText).toContain("totalExited = 2");
        expect(summaryText).toContain("avgLifetime = 20.0000");
    });

    it("should clear accumulated lifetime metrics on reset", (): void => {
        const disposeElement: Dispose = new Dispose();
        const sampleTransaction: Transaction = new Transaction(0, "Sample", 1, 3);

        disposeElement.tcurr = 12;
        disposeElement.inAct(sampleTransaction);
        disposeElement.reset();

        expect(disposeElement.quantity).toBe(0);
        expect(disposeElement.totalLifetimeSum).toBe(0);
        expect(disposeElement.minLifetime).toBe(Infinity);
        expect(disposeElement.maxLifetime).toBe(0);
        expect(disposeElement.getAverageLifetimeByType(3)).toBe(0);
    });
});
