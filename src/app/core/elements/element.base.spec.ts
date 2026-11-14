import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Element, SimulationClockRef } from "./element.base";
import { Transaction } from "../entities/transaction";

class TestConcreteElement extends Element {
    public accumulatedStatisticsTime: number = 0;
    public receivedTransactions: Transaction[] = [];

    public constructor(elementName: string) {
        super(elementName, 1.0);
    }

    public override inAct(transaction?: Transaction): void {
        this.totalArrivals += 1;

        if (transaction) {
            this.quantity += 1;
            this.receivedTransactions.push(transaction);
        }
    }

    public override outAct(): void {
        return;
    }

    public override doStatistics(delta: number): void {
        if (delta > 0) {
            this.accumulatedStatisticsTime += delta;
            this.lastStatisticsTime += delta;
        }
    }

    public triggerRouteDispatch(transaction: Transaction): void {
        const selectedRoute = this.selectOutgoingRoute(transaction);

        if (selectedRoute) {
            this.dispatchTransactionToRoute(selectedRoute, transaction, true);
        }
    }
}

describe("Element Base Class", (): void => {
    beforeEach((): void => {
        Element.resetIdSequence();
        Transaction.resetSequence();
    });

    afterEach((): void => {
        vi.restoreAllMocks();
    });

    it("should bind shared simulation clock and notify next-time listeners", (): void => {
        const sharedClock: SimulationClockRef = { currentTime: 4.5 };
        const sourceElement: TestConcreteElement = new TestConcreteElement("Source");
        let notifiedNextTime: number = 0;

        sourceElement.bindSimulationClock(sharedClock);
        sourceElement.setNextTimeChangeListener((changedElement: Element): void => {
            notifiedNextTime = changedElement.tnext;
        });

        sourceElement.tnext = 9.25;
        sourceElement.syncStatisticsToCurrentTime();

        expect(sourceElement.tcurr).toBe(4.5);
        expect(notifiedNextTime).toBe(9.25);
        expect(sourceElement.accumulatedStatisticsTime).toBe(4.5);
    });

    it("should split entity 1 -> N and mutate typeId along an outgoing route", (): void => {
        const sourceElement: TestConcreteElement = new TestConcreteElement("Splitter");
        const targetElement: TestConcreteElement = new TestConcreteElement("Target");

        sourceElement.connectTo(targetElement, 1.0, 1, 4, "out-0", "in-0", 7);

        const incomingTransaction: Transaction = new Transaction(0, "BatchOrder", 0, 1);
        sourceElement.triggerRouteDispatch(incomingTransaction);

        expect(targetElement.totalArrivals).toBe(4);
        expect(targetElement.quantity).toBe(4);
        expect(incomingTransaction.typeId).toBe(7);
    });

    it("should group k incoming entities into 1 output entity and reset buffer on element reset", (): void => {
        const sourceElement: TestConcreteElement = new TestConcreteElement("Grouper");
        const targetElement: TestConcreteElement = new TestConcreteElement("Target");
        const emittedEvents: string[] = [];

        sourceElement.addEventListener((payload): void => {
            emittedEvents.push(payload.eventType);
        });

        sourceElement.connectTo(targetElement, 1.0, 1, 1, "out-0", "in-0", 3, undefined, 5);

        for (let stepIndex: number = 0; stepIndex < 4; stepIndex++) {
            sourceElement.triggerRouteDispatch(new Transaction(stepIndex, "Part", stepIndex, 1));
        }

        expect(targetElement.totalArrivals).toBe(0);
        expect(targetElement.quantity).toBe(0);
        expect(sourceElement.outgoingRoutes[0].accumulatedTransactions?.length).toBe(4);
        expect(emittedEvents).toEqual([
            "GROUP_ACCUMULATE",
            "GROUP_ACCUMULATE",
            "GROUP_ACCUMULATE",
            "GROUP_ACCUMULATE",
        ]);

        sourceElement.triggerRouteDispatch(new Transaction(4, "Part", 2, 1));

        expect(targetElement.totalArrivals).toBe(1);
        expect(targetElement.quantity).toBe(1);
        expect(sourceElement.outgoingRoutes[0].accumulatedTransactions?.length).toBe(0);
        expect(emittedEvents[4]).toBe("ARRIVAL");

        sourceElement.triggerRouteDispatch(new Transaction(5, "Part", 1, 1));
        expect(sourceElement.outgoingRoutes[0].accumulatedTransactions?.length).toBe(1);

        sourceElement.reset();
        expect(sourceElement.outgoingRoutes[0].accumulatedTransactions?.length).toBe(0);
    });

    it("should select highest priority route under PRIORITY_CONDITION strategy", (): void => {
        const routerElement: TestConcreteElement = new TestConcreteElement("Router");
        const lowPriorityTarget: TestConcreteElement = new TestConcreteElement("LowTarget");
        const highPriorityTarget: TestConcreteElement = new TestConcreteElement("HighTarget");

        routerElement.routingStrategy = "PRIORITY_CONDITION";
        routerElement.connectTo(lowPriorityTarget, 1.0, 1);
        routerElement.connectTo(highPriorityTarget, 1.0, 10);

        routerElement.triggerRouteDispatch(new Transaction(0, "Job"));

        expect(highPriorityTarget.quantity).toBe(1);
        expect(lowPriorityTarget.quantity).toBe(0);
    });

    it("should randomly select next route on conflict when PRIORITY_CONDITION routes have equal priority", (): void => {
        const routerElement: TestConcreteElement = new TestConcreteElement("Router");
        const firstTarget: TestConcreteElement = new TestConcreteElement("FirstTarget");
        const secondTarget: TestConcreteElement = new TestConcreteElement("SecondTarget");

        routerElement.routingStrategy = "PRIORITY_CONDITION";
        routerElement.connectTo(firstTarget, 0, 1);
        routerElement.connectTo(secondTarget, 0, 1);

        vi.spyOn(Math, "random").mockReturnValueOnce(0.1);
        routerElement.triggerRouteDispatch(new Transaction(0, "FirstJob"));

        vi.spyOn(Math, "random").mockReturnValueOnce(0.9);
        routerElement.triggerRouteDispatch(new Transaction(1, "SecondJob"));

        expect(firstTarget.quantity).toBe(1);
        expect(secondTarget.quantity).toBe(1);
    });

    it("should randomly select next route on conflict under SHORTEST_QUEUE when metrics and priorities tie", (): void => {
        const routerElement: TestConcreteElement = new TestConcreteElement("ShortestRouter");
        const firstTarget: TestConcreteElement = new TestConcreteElement("FirstTarget");
        const secondTarget: TestConcreteElement = new TestConcreteElement("SecondTarget");

        routerElement.routingStrategy = "SHORTEST_QUEUE";
        routerElement.connectTo(firstTarget, 1.0, 1);
        routerElement.connectTo(secondTarget, 1.0, 1);

        vi.spyOn(Math, "random").mockReturnValueOnce(0.1);
        routerElement.triggerRouteDispatch(new Transaction(0, "FirstJob"));

        vi.spyOn(Math, "random").mockReturnValueOnce(0.9);
        routerElement.triggerRouteDispatch(new Transaction(1, "SecondJob"));

        expect(firstTarget.quantity).toBe(1);
        expect(secondTarget.quantity).toBe(1);
    });

    it("should randomly select next route under PROBABILISTIC when all probabilities are zero", (): void => {
        const routerElement: TestConcreteElement = new TestConcreteElement("ProbabilisticRouter");
        const firstTarget: TestConcreteElement = new TestConcreteElement("FirstTarget");
        const secondTarget: TestConcreteElement = new TestConcreteElement("SecondTarget");

        routerElement.routingStrategy = "PROBABILISTIC";
        routerElement.connectTo(firstTarget, 0, 1);
        routerElement.connectTo(secondTarget, 0, 1);

        vi.spyOn(Math, "random").mockReturnValueOnce(0.1);
        routerElement.triggerRouteDispatch(new Transaction(0, "FirstJob"));

        vi.spyOn(Math, "random").mockReturnValueOnce(0.9);
        routerElement.triggerRouteDispatch(new Transaction(1, "SecondJob"));

        expect(firstTarget.quantity).toBe(1);
        expect(secondTarget.quantity).toBe(1);
    });

    it("should preserve original createdAt timestamps across grouping and ungrouping arcs", (): void => {
        const ungroupingSource: TestConcreteElement = new TestConcreteElement("Splitter");
        const groupingTarget: TestConcreteElement = new TestConcreteElement("Grouper");
        const finalSink: TestConcreteElement = new TestConcreteElement("Sink");

        ungroupingSource.connectTo(groupingTarget, 1.0, 1, 3, "out-0", "in-0");
        groupingTarget.connectTo(finalSink, 1.0, 1, 1, "out-0", "in-0", undefined, undefined, 2);

        ungroupingSource.tcurr = 10;
        const originTransaction: Transaction = new Transaction(2, "Order", 1, 1);
        originTransaction.recordEntry(ungroupingSource.id, ungroupingSource.name, 2);
        ungroupingSource.triggerRouteDispatch(originTransaction);

        expect(groupingTarget.receivedTransactions.length).toBe(3);

        for (const pieceTransaction of groupingTarget.receivedTransactions) {
            expect(pieceTransaction.createdAt).toBe(2);
            expect(pieceTransaction.history.length).toBe(1);
        }

        groupingTarget.tcurr = 20;
        const firstInput: Transaction = new Transaction(4, "Part", 1, 1);
        const secondInput: Transaction = new Transaction(8, "Part", 1, 1);
        groupingTarget.triggerRouteDispatch(firstInput);
        groupingTarget.triggerRouteDispatch(secondInput);

        expect(finalSink.receivedTransactions.length).toBe(1);
        expect(finalSink.receivedTransactions[0].createdAt).toBe(6);
        expect(finalSink.receivedTransactions[0].getTotalLifetime(25)).toBe(19);
    });
});
