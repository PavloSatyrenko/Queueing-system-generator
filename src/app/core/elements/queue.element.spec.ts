import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { QueueElement } from "./queue.element";
import { Process } from "./process.element";
import { Element } from "./element.base";
import { Transaction } from "../entities/transaction";

describe("QueueElement", (): void => {
    beforeEach((): void => {
        Element.resetIdSequence();
        Transaction.resetSequence();
        QueueElement.totalJockeyingSwitches = 0;
    });

    afterEach((): void => {
        vi.restoreAllMocks();
    });

    it("should order waiting transactions according to FIFO, LIFO, and PRIORITY disciplines", (): void => {
        const lifoQueue: QueueElement = new QueueElement("LifoQueue", 5);
        lifoQueue.queueDiscipline = "LIFO";
        lifoQueue.inAct(new Transaction(0, "First", 1, 1));
        lifoQueue.inAct(new Transaction(0, "Second", 1, 1));

        expect(lifoQueue.pullNext()?.entityType).toBe("Second");

        const priorityQueue: QueueElement = new QueueElement("PriorityQueue", 5);
        priorityQueue.queueDiscipline = "PRIORITY";
        priorityQueue.inAct(new Transaction(0, "LowPriority", 1, 1));
        priorityQueue.inAct(new Transaction(0, "HighPriority", 10, 1));

        expect(priorityQueue.pullNext()?.entityType).toBe("HighPriority");
    });

    it("should dispatch immediately to free downstream Process and reject when full", (): void => {
        const boundedQueue: QueueElement = new QueueElement("Buffer", 1);
        const downstreamProcess: Process = new Process("Server", 5.0, 1);
        boundedQueue.connectTo(downstreamProcess);
        boundedQueue.downstreamProcessors = [downstreamProcess];
        downstreamProcess.upstreamQueues = [boundedQueue];

        boundedQueue.inAct(new Transaction(0, "Immediate"));
        expect(downstreamProcess.state).toBe(1);
        expect(boundedQueue.waitingQueue.length).toBe(0);

        boundedQueue.inAct(new Transaction(0, "Queued"));
        expect(boundedQueue.waitingQueue.length).toBe(1);

        boundedQueue.inAct(new Transaction(0, "Rejected"));
        expect(boundedQueue.failure).toBe(1);
        expect(boundedQueue.getFailureProbability()).toBeCloseTo(1 / 3, 4);
    });

    it("should perform jockeying when queue length difference reaches 2 and record history", (): void => {
        const firstQueue: QueueElement = new QueueElement("Queue 1", 5);
        const secondQueue: QueueElement = new QueueElement("Queue 2", 5);
        const capturedEventTypes: string[] = [];

        firstQueue.enableJockeying = true;
        firstQueue.jockeyingTarget = secondQueue;
        firstQueue.addEventListener((payload): void => {
            capturedEventTypes.push(payload.eventType);
        });

        firstQueue.tcurr = 2;
        firstQueue.inAct(new Transaction(2, "Car1"));

        firstQueue.tcurr = 5;
        const switchedCandidate: Transaction = new Transaction(5, "Car2");
        firstQueue.inAct(switchedCandidate);

        expect(firstQueue.waitingQueue.length).toBe(1);
        expect(secondQueue.waitingQueue.length).toBe(1);
        expect(QueueElement.totalJockeyingSwitches).toBe(1);
        expect(firstQueue.jockeyedOutCount).toBe(1);
        expect(capturedEventTypes).toContain("JOCKEYING");
        expect(switchedCandidate.history.length).toBe(2);
        expect(switchedCandidate.history[0].elementId).toBe(firstQueue.id);
        expect(switchedCandidate.history[0].departureTime).toBe(5);
        expect(switchedCandidate.history[1].elementId).toBe(secondQueue.id);
        expect(switchedCandidate.history[1].entryTime).toBe(5);
    });

    it("should randomly select free downstream Process when route priorities are equal and respect higher priority", (): void => {
        const sharedQueue: QueueElement = new QueueElement("SharedQueue", 5);
        const firstProcessor: Process = new Process("FirstServer", 5.0, 1);
        const secondProcessor: Process = new Process("SecondServer", 5.0, 1);

        sharedQueue.connectTo(firstProcessor, 1.0, 1);
        sharedQueue.connectTo(secondProcessor, 1.0, 1);

        vi.spyOn(Math, "random").mockReturnValueOnce(0.9);
        sharedQueue.inAct(new Transaction(0, "JobForSecond"));

        expect(secondProcessor.state).toBe(1);
        expect(firstProcessor.state).toBe(0);

        const prioritizedQueue: QueueElement = new QueueElement("PrioritizedQueue", 5);
        const lowPriorityProcessor: Process = new Process("LowServer", 5.0, 1);
        const highPriorityProcessor: Process = new Process("HighServer", 5.0, 1);

        prioritizedQueue.connectTo(lowPriorityProcessor, 1.0, 1);
        prioritizedQueue.connectTo(highPriorityProcessor, 1.0, 5);

        prioritizedQueue.inAct(new Transaction(0, "PriorityJob"));

        expect(highPriorityProcessor.state).toBe(1);
        expect(lowPriorityProcessor.state).toBe(0);
    });
});
