import { describe, it, expect, beforeEach } from "vitest";
import { Process } from "./process.element";
import { QueueElement } from "./queue.element";
import { Dispose } from "./dispose.element";
import { Element } from "./element.base";
import { Transaction } from "../entities/transaction";

describe("Process Element", (): void => {
    beforeEach((): void => {
        Element.resetIdSequence();
        Transaction.resetSequence();
    });

    it("should serve transactions across multiple channels and apply delayByType", (): void => {
        const multiChannelServer: Process = new Process("Server", 2.0, 2);
        multiChannelServer.distribution = "const";
        multiChannelServer.delayByType = { 2: 5.0 };

        const sinkElement: Dispose = new Dispose("Sink");
        multiChannelServer.connectTo(sinkElement);

        multiChannelServer.inAct(new Transaction(0, "Standard", 0, 1));
        multiChannelServer.inAct(new Transaction(0, "Complex", 0, 2));

        expect(multiChannelServer.state).toBe(2);
        expect(multiChannelServer.tnext).toBe(2.0);

        multiChannelServer.tcurr = 2.0;
        multiChannelServer.outAct();

        expect(multiChannelServer.quantity).toBe(1);
        expect(multiChannelServer.state).toBe(1);
        expect(multiChannelServer.tnext).toBe(5.0);
        expect(sinkElement.quantity).toBe(1);
    });

    it("should transition channel to BLOCKED state 2 and unblock when downstream clears", (): void => {
        const upstreamServer: Process = new Process("Phase 1", 1.0, 1);
        upstreamServer.distribution = "const";
        upstreamServer.allRoutesBlockedPolicy = "BLOCK";

        const fullDownstreamQueue: QueueElement = new QueueElement("Buffer 2", 1);
        fullDownstreamQueue.initialQueueCount = 1;
        fullDownstreamQueue.applyInitialConditions();

        upstreamServer.connectTo(fullDownstreamQueue, 1.0, 1, 1, "out-0", "in-0", undefined, {
            mode: "TARGET_FULL",
        });

        upstreamServer.inAct(new Transaction(0, "Part"));
        upstreamServer.tcurr = 1.0;
        upstreamServer.outAct();

        expect(upstreamServer.blockedState).toBe(1);
        expect(upstreamServer.channelStates[0]).toBe(2);
        expect(upstreamServer.quantity).toBe(0);

        fullDownstreamQueue.pullNext();
        upstreamServer.tcurr = 2.0;
        const didUnblock: boolean = upstreamServer.tryUnblockChannels();

        expect(didUnblock).toBe(true);
        expect(upstreamServer.blockedState).toBe(0);
        expect(upstreamServer.quantity).toBe(1);
        expect(upstreamServer.getBlockedRatio(2.0)).toBeCloseTo(0.5, 4);
    });

    it("should preserve active channels and time-weighted utilization when resizing channels mid-run", (): void => {
        const serverElement: Process = new Process("DynamicServer", 4.0, 2);
        serverElement.distribution = "const";

        const activeTransaction: Transaction = new Transaction(0, "InFlight");
        serverElement.inAct(activeTransaction);

        expect(serverElement.state).toBe(1);

        serverElement.tcurr = 2.0;
        serverElement.setChannelsCount(3);

        expect(serverElement.channelsCount).toBe(3);
        expect(serverElement.state).toBe(1);
        expect(serverElement.channelTransactions[0]).toBe(activeTransaction);
        expect(serverElement.tnext).toBe(4.0);

        serverElement.tcurr = 4.0;
        const utilization: number = serverElement.getChannelUtilization(4.0);

        expect(utilization).toBeCloseTo(4.0 / (2 * 2.0 + 3 * 2.0), 5);
    });
});
