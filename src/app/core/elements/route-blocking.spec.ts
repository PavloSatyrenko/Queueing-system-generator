import { describe, it, expect } from "vitest";
import {
    RouteBlockingEvaluator,
    InspectableSimulationElement,
    RouteBlockingConfig,
    ExpressionValidationResult,
} from "./route-blocking";
import { Transaction } from "../entities/transaction";

function createInspectableStub(overrides: Partial<InspectableSimulationElement> = {}): InspectableSimulationElement {
    return {
        id: 1,
        name: "StubNode",
        tcurr: 0,
        state: 0,
        blockedState: 0,
        channelsCount: 1,
        maxqueue: 5,
        waitingQueue: [],
        canAccept: (): boolean => true,
        ...overrides,
    };
}

describe("RouteBlockingEvaluator", (): void => {
    it("should evaluate explicit configuration and static blocking modes", (): void => {
        const busyTarget: InspectableSimulationElement = createInspectableStub({
            id: 2,
            name: "BusyTarget",
            state: 2,
            channelsCount: 2,
            blockedState: 0,
            maxqueue: 4,
            waitingQueue: [new Transaction(0), new Transaction(1), new Transaction(2)],
            canAccept: (): boolean => false,
        });

        expect(RouteBlockingEvaluator.isExplicitBlockingConfigured(undefined)).toBe(false);
        expect(RouteBlockingEvaluator.isExplicitBlockingConfigured({ mode: "NONE" })).toBe(false);
        expect(RouteBlockingEvaluator.isExplicitBlockingConfigured({ mode: "TARGET_FULL" })).toBe(true);

        const targetFullConfig: RouteBlockingConfig = { mode: "TARGET_FULL" };

        expect(
            RouteBlockingEvaluator.isRouteBlocked(targetFullConfig, busyTarget, 5, undefined, [busyTarget]),
        ).toBe(true);

        const queueCompareConfig: RouteBlockingConfig = {
            mode: "QUEUE_COMPARE",
            operator: ">=",
            threshold: 3,
        };

        expect(
            RouteBlockingEvaluator.isRouteBlocked(queueCompareConfig, busyTarget, 5, undefined, [busyTarget]),
        ).toBe(true);

        const channelCompareConfig: RouteBlockingConfig = {
            mode: "CHANNEL_COMPARE",
            operator: "==",
            useTargetMaxQueue: true,
        };

        expect(
            RouteBlockingEvaluator.isRouteBlocked(channelCompareConfig, busyTarget, 5, undefined, [busyTarget]),
        ).toBe(true);
    });

    it("should evaluate ENTITY_TYPE blocking mode using transaction type", (): void => {
        const destinationElement: InspectableSimulationElement = createInspectableStub();
        const vipTransaction: Transaction = new Transaction(0, "VIP", 10, 2);
        const typeFilterConfig: RouteBlockingConfig = {
            mode: "ENTITY_TYPE",
            operator: "!=",
            threshold: 2,
        };

        expect(
            RouteBlockingEvaluator.isRouteBlocked(
                typeFilterConfig,
                destinationElement,
                1,
                vipTransaction,
                [destinationElement],
            ),
        ).toBe(false);

        const regularTransaction: Transaction = new Transaction(0, "Regular", 1, 1);

        expect(
            RouteBlockingEvaluator.isRouteBlocked(
                typeFilterConfig,
                destinationElement,
                1,
                regularTransaction,
                [destinationElement],
            ),
        ).toBe(true);
    });

    it("should resolve paired queue length and channel metrics accurately", (): void => {
        const upstreamQueue: InspectableSimulationElement = createInspectableStub({
            id: 10,
            name: "WashQueue",
            maxqueue: 4,
            waitingQueue: [new Transaction(0), new Transaction(1)],
        });
        const downstreamProcessor: InspectableSimulationElement = createInspectableStub({
            id: 11,
            name: "WashBay",
            state: 1,
            channelsCount: 3,
            blockedState: 1,
            upstreamQueues: [upstreamQueue],
        });

        upstreamQueue.downstreamProcessors = [downstreamProcessor];

        expect(RouteBlockingEvaluator.getQueueLength(downstreamProcessor)).toBe(2);
        expect(RouteBlockingEvaluator.getMaxQueueCapacity(downstreamProcessor)).toBe(4);
        expect(RouteBlockingEvaluator.getBusyChannelsCount(upstreamQueue)).toBe(1);
        expect(RouteBlockingEvaluator.getTotalChannelsCount(upstreamQueue)).toBe(3);
        expect(RouteBlockingEvaluator.getBlockedChannelsCount(upstreamQueue)).toBe(1);
        expect(RouteBlockingEvaluator.getFreeChannelsCount(upstreamQueue)).toBe(1);
    });

    it("should validate and evaluate arithmetic and logical expressions", (): void => {
        const validResult: ExpressionValidationResult = RouteBlockingEvaluator.validateExpression(
            "q(QueueA) >= 2 && (free() == 0 || typeId != 1)",
        );
        const invalidEmptyResult: ExpressionValidationResult = RouteBlockingEvaluator.validateExpression("   ");
        const invalidSyntaxResult: ExpressionValidationResult = RouteBlockingEvaluator.validateExpression("q(QueueA +");
        const invalidNumberResult: ExpressionValidationResult = RouteBlockingEvaluator.validateExpression("q() > 1.2.3");
        const invalidDotResult: ExpressionValidationResult = RouteBlockingEvaluator.validateExpression("q() > .");

        expect(validResult.valid).toBe(true);
        expect(invalidEmptyResult.valid).toBe(false);
        expect(invalidSyntaxResult.valid).toBe(false);
        expect(invalidNumberResult.valid).toBe(false);
        expect(invalidDotResult.valid).toBe(false);

        const queueElement: InspectableSimulationElement = createInspectableStub({
            id: 21,
            name: "QueueA",
            waitingQueue: [new Transaction(0), new Transaction(1)],
            maxqueue: 3,
        });
        const processorElement: InspectableSimulationElement = createInspectableStub({
            id: 22,
            name: "ProcB",
            state: 1,
            channelsCount: 1,
            blockedState: 0,
        });
        const activeTransaction: Transaction = new Transaction(4, "Active", 5, 2);

        const expressionEvaluatedTrue: boolean = RouteBlockingEvaluator.evaluateExpression(
            "q(QueueA) * 2 >= 4 && free() == 0 && t > 10 && priority >= 5",
            processorElement,
            15,
            activeTransaction,
            [queueElement, processorElement],
        );
        const expressionEvaluatedFalse: boolean = RouteBlockingEvaluator.evaluateExpression(
            "q(QueueA) == 5 || blocked() > 0",
            processorElement,
            15,
            activeTransaction,
            [queueElement, processorElement],
        );

        expect(expressionEvaluatedTrue).toBe(true);
        expect(expressionEvaluatedFalse).toBe(false);
    });
});
