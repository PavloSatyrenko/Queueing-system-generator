import { describe, it, expect, beforeEach } from "vitest";
import { Create } from "./create.element";
import { Dispose } from "./dispose.element";
import { QueueElement } from "./queue.element";
import { Element } from "./element.base";
import { Transaction } from "../entities/transaction";

describe("Create Element", (): void => {
    beforeEach((): void => {
        Element.resetIdSequence();
    });

    it("should respect initialDelay and maxQuantity emission limit", (): void => {
        const generatorElement: Create = new Create("Generator", 2.0);
        generatorElement.distribution = "const";
        generatorElement.initialDelay = 0.5;
        generatorElement.maxQuantity = 2;

        const sinkElement: Dispose = new Dispose("Sink");
        generatorElement.connectTo(sinkElement);

        generatorElement.initEmission(0);
        expect(generatorElement.tnext).toBe(0.5);

        generatorElement.tcurr = 0.5;
        generatorElement.outAct();
        expect(generatorElement.quantity).toBe(1);
        expect(generatorElement.tnext).toBe(2.5);

        generatorElement.tcurr = 2.5;
        generatorElement.outAct();
        expect(generatorElement.quantity).toBe(2);
        expect(generatorElement.tnext).toBe(Infinity);
        expect(sinkElement.quantity).toBe(2);
    });

    it("should pause emission when all routes are blocked under BLOCK policy and unblock later", (): void => {
        const generatorElement: Create = new Create("Source", 1.0);
        generatorElement.distribution = "const";
        generatorElement.allRoutesBlockedPolicy = "BLOCK";

        const boundedQueue: QueueElement = new QueueElement("Buffer", 1);
        boundedQueue.initialQueueCount = 1;
        boundedQueue.applyInitialConditions();

        generatorElement.connectTo(boundedQueue, 1.0, 1, 1, "out-0", "in-0", undefined, {
            mode: "TARGET_FULL",
        });

        generatorElement.initEmission(0);
        generatorElement.tcurr = 1.0;
        const blockedTransaction: Transaction = generatorElement.outAct();

        expect(generatorElement.isBlocked).toBe(true);
        expect(generatorElement.blockedState).toBe(1);
        expect(generatorElement.tnext).toBe(Infinity);

        boundedQueue.pullNext();
        generatorElement.tcurr = 3.0;
        const wasUnblocked: boolean = generatorElement.tryUnblock();

        expect(wasUnblocked).toBe(true);
        expect(generatorElement.isBlocked).toBe(false);
        expect(generatorElement.quantity).toBe(1);
        expect(boundedQueue.waitingQueue.length).toBe(1);
        expect(boundedQueue.waitingQueue[0].id).toBe(blockedTransaction.id);
        expect(generatorElement.getBlockedRatio(3.0)).toBeCloseTo(2.0 / 3.0, 4);
    });
});
