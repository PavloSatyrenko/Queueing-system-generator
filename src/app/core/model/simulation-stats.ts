export interface ElementStatRecord {
    id: number;
    name: string;
    type: "Create" | "Queue" | "Process" | "Dispose";
    quantity: number;
    totalArrivals: number;
    failure: number;
    failureProbability: number;
    meanQueue: number;
    maxQueue: number;
    utilization: number;
    meanWaitTime?: number;
    currentQueue: number;
    busyChannels: number;
    channelsCount: number;
    blockedCount?: number;
    blockedRatio?: number;
    blockedChannels?: number;
    hasPairedQueue?: boolean;
    hasQueueMetrics?: boolean;
}

export interface TimeSamplePoint {
    time: number;
    queues: Record<number, number>;
    utilizations: Record<number, number>;
}

export interface SimulationReport {
    simulationDuration: number;
    actualModelTime: number;
    totalEventsProcessed: number;
    wallClockExecutionTimeMs: number;
    schedulingAlgorithm?: "LINEAR_SCAN" | "EVENT_CALENDAR";
    totalOperationCount?: number;
    totalJockeyingSwitches?: number;
    totalBlockedEvents?: number;
    totalCompleted?: number;
    totalFailures?: number;
    meanSystemTime?: number;
    stdSystemTime?: number;
    minSystemTime?: number;
    maxSystemTime?: number;
    lifetimeByType?: Record<number, number>;
    elements: ElementStatRecord[];
    overallThroughput: number;
    historySamples: TimeSamplePoint[];
    parametersModifiedDuringRun?: boolean;
    parameterModificationsCount?: number;
    lastParameterModificationTime?: number;
}

export interface EventStepRecord {
    time: number;
    delta: number;
    triggeredElementId: number;
    triggeredElementName: string;
    eventType: string;
    description: string;
}
