import { Create } from "../elements/create.element";
import { QueueElement } from "../elements/queue.element";
import { Process } from "../elements/process.element";
import { Dispose } from "../elements/dispose.element";
import { Model } from "../model/model";
import { BenchmarkTopologyData, createLecture5Benchmark } from "./lecture5.benchmark";

export interface PresetInfo {
    id: string;
    title: string;
    description: string;
    createFn: () => BenchmarkTopologyData;
}

export function createBasicNetworkPreset(): BenchmarkTopologyData {
    const arrivalGenerator: Create = new Create("Джерело", 5.0);
    arrivalGenerator.distribution = "exp";

    const mainQueue: QueueElement = new QueueElement("Черга 1", 5);
    const firstStage: Process = new Process("Пристрій 1", 5.0, 1);
    firstStage.distribution = "exp";
    firstStage.routingStrategy = "PROBABILISTIC";

    const upperBranchQueue: QueueElement = new QueueElement("Черга 2", 5);
    const upperBranchStage: Process = new Process("Пристрій 2 (2 канали)", 5.0, 2);
    upperBranchStage.distribution = "exp";
    upperBranchStage.routingStrategy = "PROBABILISTIC";

    const lowerBranchQueue: QueueElement = new QueueElement("Черга 3", 5);
    const lowerBranchStage: Process = new Process("Пристрій 3", 5.0, 1);
    lowerBranchStage.distribution = "exp";

    const exitSink: Dispose = new Dispose("Вихід");

    arrivalGenerator.connectTo(mainQueue, 1.0, 1, 1, "out-0", "in-0");
    mainQueue.connectTo(firstStage, 1.0, 1, 1, "out-0", "in-0");

    firstStage.connectTo(upperBranchQueue, 0.5, 1, 1, "out-0", "in-0");
    firstStage.connectTo(lowerBranchQueue, 0.5, 1, 1, "out-0", "in-0");

    upperBranchQueue.connectTo(upperBranchStage, 1.0, 1, 1, "out-0", "in-0");
    upperBranchStage.connectTo(exitSink, 0.8, 1, 1, "out-0", "in-0");
    upperBranchStage.connectTo(mainQueue, 0.2, 1, 1, "out-0", "in-0");

    lowerBranchQueue.connectTo(lowerBranchStage, 1.0, 1, 1, "out-0", "in-0");
    lowerBranchStage.connectTo(exitSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        arrivalGenerator,
        mainQueue,
        firstStage,
        upperBranchQueue,
        upperBranchStage,
        lowerBranchQueue,
        lowerBranchStage,
        exitSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "node-create",
                modelId: arrivalGenerator.id,
                type: "Create",
                name: "Джерело",
                x: 40,
                y: 228,
                params: { delayMean: 5.0, distribution: "exp" },
            },
            {
                id: "node-q1",
                modelId: mainQueue.id,
                type: "Queue",
                name: "Черга 1",
                x: 300,
                y: 222,
                params: { maxqueue: 5, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "node-p1",
                modelId: firstStage.id,
                type: "Process",
                name: "Пристрій 1",
                x: 520,
                y: 221,
                params: {
                    delayMean: 5.0,
                    channelsCount: 1,
                    maxqueue: 0,
                    distribution: "exp",
                    routingStrategy: "PROBABILISTIC",
                },
            },
            {
                id: "node-q2",
                modelId: upperBranchQueue.id,
                type: "Queue",
                name: "Черга 2",
                x: 760,
                y: 72,
                params: { maxqueue: 5, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "node-p2",
                modelId: upperBranchStage.id,
                type: "Process",
                name: "Пристрій 2 (2 канали)",
                x: 980,
                y: 56,
                params: {
                    delayMean: 5.0,
                    channelsCount: 2,
                    maxqueue: 0,
                    distribution: "exp",
                    routingStrategy: "PROBABILISTIC",
                },
            },
            {
                id: "node-q3",
                modelId: lowerBranchQueue.id,
                type: "Queue",
                name: "Черга 3",
                x: 760,
                y: 372,
                params: { maxqueue: 5, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "node-p3",
                modelId: lowerBranchStage.id,
                type: "Process",
                name: "Пристрій 3",
                x: 980,
                y: 371,
                params: { delayMean: 5.0, channelsCount: 1, maxqueue: 0, distribution: "exp" },
            },
            {
                id: "node-disp",
                modelId: exitSink.id,
                type: "Dispose",
                name: "Вихід",
                x: 1240,
                y: 226,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "edge-g-q1",
                sourceNodeId: "node-create",
                targetNodeId: "node-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "edge-q1-p1",
                sourceNodeId: "node-q1",
                targetNodeId: "node-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "edge-p1-q2",
                sourceNodeId: "node-p1",
                targetNodeId: "node-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.5,
            },
            {
                id: "edge-p1-q3",
                sourceNodeId: "node-p1",
                targetNodeId: "node-q3",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.5,
            },
            {
                id: "edge-q2-p2",
                sourceNodeId: "node-q2",
                targetNodeId: "node-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "edge-p2-disp",
                sourceNodeId: "node-p2",
                targetNodeId: "node-disp",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.8,
            },
            {
                id: "edge-p2-q1",
                sourceNodeId: "node-p2",
                targetNodeId: "node-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.2,
            },
            {
                id: "edge-q3-p3",
                sourceNodeId: "node-q3",
                targetNodeId: "node-p3",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "edge-p3-disp",
                sourceNodeId: "node-p3",
                targetNodeId: "node-disp",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createBankDriveThroughPreset(): BenchmarkTopologyData {
    const carsArrivalGenerator: Create = new Create("Потік авто", 0.5);
    carsArrivalGenerator.distribution = "exp";
    carsArrivalGenerator.initialDelay = 0.1;
    carsArrivalGenerator.routingStrategy = "SHORTEST_QUEUE";

    const firstLaneQueue: QueueElement = new QueueElement("Черга 1", 3);
    firstLaneQueue.initialQueueCount = 2;
    firstLaneQueue.enableJockeying = true;

    const firstCashier: Process = new Process("Каса 1", 0.3, 1);
    firstCashier.distribution = "norm";
    firstCashier.delayDev = 0.05;
    firstCashier.initialBusyChannelsCount = 1;

    const secondLaneQueue: QueueElement = new QueueElement("Черга 2", 3);
    secondLaneQueue.initialQueueCount = 2;
    secondLaneQueue.enableJockeying = true;

    const secondCashier: Process = new Process("Каса 2", 0.3, 1);
    secondCashier.distribution = "norm";
    secondCashier.delayDev = 0.05;
    secondCashier.initialBusyChannelsCount = 1;

    firstLaneQueue.jockeyingTarget = secondLaneQueue;
    secondLaneQueue.jockeyingTarget = firstLaneQueue;

    const bankExitSink: Dispose = new Dispose("Виїзд з банку");

    carsArrivalGenerator.connectTo(firstLaneQueue, 1.0, 1, 1, "out-0", "in-0");
    carsArrivalGenerator.connectTo(secondLaneQueue, 1.0, 1, 1, "out-0", "in-0");
    firstLaneQueue.connectTo(firstCashier, 1.0, 1, 1, "out-0", "in-0");
    secondLaneQueue.connectTo(secondCashier, 1.0, 1, 1, "out-0", "in-0");
    firstCashier.connectTo(bankExitSink, 1.0, 1, 1, "out-0", "in-0");
    secondCashier.connectTo(bankExitSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        carsArrivalGenerator,
        firstLaneQueue,
        firstCashier,
        secondLaneQueue,
        secondCashier,
        bankExitSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "node-cars",
                modelId: carsArrivalGenerator.id,
                type: "Create",
                name: "Потік авто",
                x: 40,
                y: 198,
                params: {
                    delayMean: 0.5,
                    distribution: "exp",
                    initialDelay: 0.1,
                    routingStrategy: "SHORTEST_QUEUE",
                },
            },
            {
                id: "node-q1",
                modelId: firstLaneQueue.id,
                type: "Queue",
                name: "Черга 1",
                x: 320,
                y: 72,
                params: {
                    maxqueue: 3,
                    queueDiscipline: "FIFO",
                    initialQueueCount: 2,
                    enableJockeying: true,
                    jockeyingTargetNodeId: "node-q2",
                },
            },
            {
                id: "node-k1",
                modelId: firstCashier.id,
                type: "Process",
                name: "Каса 1",
                x: 560,
                y: 71,
                params: {
                    delayMean: 0.3,
                    delayDev: 0.05,
                    distribution: "norm",
                    channelsCount: 1,
                    maxqueue: 0,
                    initialBusyChannelsCount: 1,
                },
            },
            {
                id: "node-q2",
                modelId: secondLaneQueue.id,
                type: "Queue",
                name: "Черга 2",
                x: 320,
                y: 312,
                params: {
                    maxqueue: 3,
                    queueDiscipline: "FIFO",
                    initialQueueCount: 2,
                    enableJockeying: true,
                    jockeyingTargetNodeId: "node-q1",
                },
            },
            {
                id: "node-k2",
                modelId: secondCashier.id,
                type: "Process",
                name: "Каса 2",
                x: 560,
                y: 311,
                params: {
                    delayMean: 0.3,
                    delayDev: 0.05,
                    distribution: "norm",
                    channelsCount: 1,
                    maxqueue: 0,
                    initialBusyChannelsCount: 1,
                },
            },
            {
                id: "node-exit",
                modelId: bankExitSink.id,
                type: "Dispose",
                name: "Виїзд з банку",
                x: 830,
                y: 196,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-cars-q1",
                sourceNodeId: "node-cars",
                targetNodeId: "node-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-cars-q2",
                sourceNodeId: "node-cars",
                targetNodeId: "node-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-q1-k1",
                sourceNodeId: "node-q1",
                targetNodeId: "node-k1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-q2-k2",
                sourceNodeId: "node-q2",
                targetNodeId: "node-k2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-k1-exit",
                sourceNodeId: "node-k1",
                targetNodeId: "node-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-k2-exit",
                sourceNodeId: "node-k2",
                targetNodeId: "node-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createHospitalTriagePreset(): BenchmarkTopologyData {
    const admissionGenerator: Create = new Create("Приймальне відділення", 15.0);
    admissionGenerator.distribution = "exp";
    admissionGenerator.typeDistribution = [
        { typeId: 1, probability: 0.5, label: "Тип 1 (Термінові)", priority: 1 },
        { typeId: 2, probability: 0.1, label: "Тип 2 (Діагностика)", priority: 0 },
        { typeId: 3, probability: 0.4, label: "Тип 3 (Планові)", priority: 0 },
    ];

    const receptionQueue: QueueElement = new QueueElement("Черга реєстратури", Infinity);
    receptionQueue.queueDiscipline = "PRIORITY";

    const receptionDesk: Process = new Process("Реєстратура", 15.0, 2);
    receptionDesk.distribution = "exp";
    receptionDesk.routingStrategy = "PROBABILISTIC";
    receptionDesk.delayByType = {
        1: 15.0,
        2: 40.0,
        3: 30.0,
    };

    const laboratoryQueue: QueueElement = new QueueElement("Черга лабораторії", Infinity);
    const laboratoryUnit: Process = new Process("Лабораторія (Erlang-3)", 4.5, 2);
    laboratoryUnit.distribution = "erlang";
    laboratoryUnit.erlangK = 3;

    const urgentWardQueue: QueueElement = new QueueElement("Черга палати 1", Infinity);
    const urgentWard: Process = new Process("Палата термінова", 20.0, 3);
    urgentWard.distribution = "exp";

    const therapyWardQueue: QueueElement = new QueueElement("Черга палати 2", Infinity);
    const therapyWard: Process = new Process("Палата терапії", 30.0, 3);
    therapyWard.distribution = "exp";

    const dischargeSink: Dispose = new Dispose("Виписка / Одужання");

    admissionGenerator.connectTo(receptionQueue, 1.0, 1, 1, "out-0", "in-0");
    receptionQueue.connectTo(receptionDesk, 1.0, 1, 1, "out-0", "in-0");
    receptionDesk.connectTo(urgentWardQueue, 0.5, 1, 1, "out-0", "in-0");
    receptionDesk.connectTo(laboratoryQueue, 0.1, 1, 1, "out-0", "in-0");
    receptionDesk.connectTo(therapyWardQueue, 0.4, 1, 1, "out-0", "in-0");

    laboratoryQueue.connectTo(laboratoryUnit, 1.0, 1, 1, "out-0", "in-0");
    urgentWardQueue.connectTo(urgentWard, 1.0, 1, 1, "out-0", "in-0");
    therapyWardQueue.connectTo(therapyWard, 1.0, 1, 1, "out-0", "in-0");

    laboratoryUnit.connectTo(receptionQueue, 1.0, 1, 1, "out-0", "in-0", 1);

    urgentWard.connectTo(dischargeSink, 1.0, 1, 1, "out-0", "in-0");
    therapyWard.connectTo(dischargeSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        admissionGenerator,
        receptionQueue,
        receptionDesk,
        laboratoryQueue,
        laboratoryUnit,
        urgentWardQueue,
        urgentWard,
        therapyWardQueue,
        therapyWard,
        dischargeSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "node-admit",
                modelId: admissionGenerator.id,
                type: "Create",
                name: "Приймальне відділення",
                x: 40,
                y: 268,
                params: {
                    delayMean: 15.0,
                    distribution: "exp",
                    typeDistribution: [
                        { typeId: 1, probability: 0.5, label: "Тип 1 (Термінові)", priority: 1 },
                        { typeId: 2, probability: 0.1, label: "Тип 2 (Діагностика)", priority: 0 },
                        { typeId: 3, probability: 0.4, label: "Тип 3 (Планові)", priority: 0 },
                    ],
                },
            },
            {
                id: "node-q-reception",
                modelId: receptionQueue.id,
                type: "Queue",
                name: "Черга реєстратури",
                x: 300,
                y: 262,
                params: { maxqueue: Infinity, queueDiscipline: "PRIORITY", initialQueueCount: 0 },
            },
            {
                id: "node-reception",
                modelId: receptionDesk.id,
                type: "Process",
                name: "Реєстратура",
                x: 520,
                y: 246,
                params: {
                    delayMean: 15.0,
                    channelsCount: 2,
                    distribution: "exp",
                    delayByType: { 1: 15.0, 2: 40.0, 3: 30.0 },
                    routingStrategy: "PROBABILISTIC",
                },
            },
            {
                id: "node-q-lab",
                modelId: laboratoryQueue.id,
                type: "Queue",
                name: "Черга лабораторії",
                x: 760,
                y: 72,
                params: { maxqueue: Infinity, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "node-lab",
                modelId: laboratoryUnit.id,
                type: "Process",
                name: "Лабораторія (Erlang-3)",
                x: 980,
                y: 56,
                params: { delayMean: 4.5, channelsCount: 2, distribution: "erlang", erlangK: 3 },
            },
            {
                id: "node-q-ward1",
                modelId: urgentWardQueue.id,
                type: "Queue",
                name: "Черга палати 1",
                x: 760,
                y: 262,
                params: { maxqueue: Infinity, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "node-ward1",
                modelId: urgentWard.id,
                type: "Process",
                name: "Палата термінова",
                x: 980,
                y: 234,
                params: { delayMean: 20.0, channelsCount: 3, distribution: "exp" },
            },
            {
                id: "node-q-ward2",
                modelId: therapyWardQueue.id,
                type: "Queue",
                name: "Черга палати 2",
                x: 760,
                y: 462,
                params: { maxqueue: Infinity, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "node-ward2",
                modelId: therapyWard.id,
                type: "Process",
                name: "Палата терапії",
                x: 980,
                y: 434,
                params: { delayMean: 30.0, channelsCount: 3, distribution: "exp" },
            },
            {
                id: "node-discharge",
                modelId: dischargeSink.id,
                type: "Dispose",
                name: "Виписка / Одужання",
                x: 1240,
                y: 266,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-adm-qrec",
                sourceNodeId: "node-admit",
                targetNodeId: "node-q-reception",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-qrec-rec",
                sourceNodeId: "node-q-reception",
                targetNodeId: "node-reception",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-rec-qw1",
                sourceNodeId: "node-reception",
                targetNodeId: "node-q-ward1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.5,
            },
            {
                id: "e-qw1-w1",
                sourceNodeId: "node-q-ward1",
                targetNodeId: "node-ward1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-rec-qlab",
                sourceNodeId: "node-reception",
                targetNodeId: "node-q-lab",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.1,
            },
            {
                id: "e-qlab-lab",
                sourceNodeId: "node-q-lab",
                targetNodeId: "node-lab",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-rec-qw2",
                sourceNodeId: "node-reception",
                targetNodeId: "node-q-ward2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.4,
            },
            {
                id: "e-qw2-w2",
                sourceNodeId: "node-q-ward2",
                targetNodeId: "node-ward2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-lab-qrec",
                sourceNodeId: "node-lab",
                targetNodeId: "node-q-reception",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                mutateTypeId: 1,
            },
            {
                id: "e-w1-disc",
                sourceNodeId: "node-ward1",
                targetNodeId: "node-discharge",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-w2-disc",
                sourceNodeId: "node-ward2",
                targetNodeId: "node-discharge",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createSequentialChainPreset(): BenchmarkTopologyData {
    const inputGenerator: Create = new Create("Вхідний потік", 2.0);
    inputGenerator.distribution = "exp";

    const firstStage: Process = new Process("СМО 1", 1.8, 1);
    const secondStage: Process = new Process("СМО 2", 1.6, 1);
    const thirdStage: Process = new Process("СМО 3", 1.5, 1);
    const fourthStage: Process = new Process("СМО 4", 1.4, 1);
    const fifthStage: Process = new Process("СМО 5", 1.3, 1);
    const sixthStage: Process = new Process("СМО 6", 1.2, 1);

    const networkExitSink: Dispose = new Dispose("Вихід з мережі");

    inputGenerator.connectTo(firstStage, 1.0, 1, 1, "out-0", "in-0");
    firstStage.connectTo(secondStage, 1.0, 1, 1, "out-0", "in-0");
    secondStage.connectTo(thirdStage, 1.0, 1, 1, "out-0", "in-0");
    thirdStage.connectTo(fourthStage, 1.0, 1, 1, "out-0", "in-0");
    fourthStage.connectTo(fifthStage, 1.0, 1, 1, "out-0", "in-0");
    fifthStage.connectTo(sixthStage, 1.0, 1, 1, "out-0", "in-0");
    sixthStage.connectTo(networkExitSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        inputGenerator,
        firstStage,
        secondStage,
        thirdStage,
        fourthStage,
        fifthStage,
        sixthStage,
        networkExitSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-g",
                modelId: inputGenerator.id,
                type: "Create",
                name: "Вхідний потік",
                x: 40,
                y: 178,
                params: { delayMean: 2.0, distribution: "exp" },
            },
            {
                id: "n-p1",
                modelId: firstStage.id,
                type: "Process",
                name: "СМО 1",
                x: 280,
                y: 171,
                params: { delayMean: 1.8, channelsCount: 1, distribution: "exp" },
            },
            {
                id: "n-p2",
                modelId: secondStage.id,
                type: "Process",
                name: "СМО 2",
                x: 500,
                y: 171,
                params: { delayMean: 1.6, channelsCount: 1, distribution: "exp" },
            },
            {
                id: "n-p3",
                modelId: thirdStage.id,
                type: "Process",
                name: "СМО 3",
                x: 720,
                y: 171,
                params: { delayMean: 1.5, channelsCount: 1, distribution: "exp" },
            },
            {
                id: "n-p4",
                modelId: fourthStage.id,
                type: "Process",
                name: "СМО 4",
                x: 940,
                y: 171,
                params: { delayMean: 1.4, channelsCount: 1, distribution: "exp" },
            },
            {
                id: "n-p5",
                modelId: fifthStage.id,
                type: "Process",
                name: "СМО 5",
                x: 1160,
                y: 171,
                params: { delayMean: 1.3, channelsCount: 1, distribution: "exp" },
            },
            {
                id: "n-p6",
                modelId: sixthStage.id,
                type: "Process",
                name: "СМО 6",
                x: 1380,
                y: 171,
                params: { delayMean: 1.2, channelsCount: 1, distribution: "exp" },
            },
            {
                id: "n-d",
                modelId: networkExitSink.id,
                type: "Dispose",
                name: "Вихід з мережі",
                x: 1600,
                y: 176,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-g-1",
                sourceNodeId: "n-g",
                targetNodeId: "n-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-1-2",
                sourceNodeId: "n-p1",
                targetNodeId: "n-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-2-3",
                sourceNodeId: "n-p2",
                targetNodeId: "n-p3",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-3-4",
                sourceNodeId: "n-p3",
                targetNodeId: "n-p4",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-4-5",
                sourceNodeId: "n-p4",
                targetNodeId: "n-p5",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-5-6",
                sourceNodeId: "n-p5",
                targetNodeId: "n-p6",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-6-d",
                sourceNodeId: "n-p6",
                targetNodeId: "n-d",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createBlockingLinePreset(): BenchmarkTopologyData {
    const partsSource: Create = new Create("Потік деталей", 1.2);
    partsSource.distribution = "exp";

    const firstBuffer: QueueElement = new QueueElement("Буфер 1", 5);
    const firstMachine: Process = new Process("Верстат 1", 1.0, 1);
    firstMachine.distribution = "exp";
    firstMachine.allRoutesBlockedPolicy = "BLOCK";

    const secondBuffer: QueueElement = new QueueElement("Буфер 2", 1);
    const secondMachine: Process = new Process("Верстат 2", 1.8, 1);
    secondMachine.distribution = "exp";
    secondMachine.allRoutesBlockedPolicy = "BLOCK";

    const finishedWarehouse: Dispose = new Dispose("Склад готових");

    partsSource.connectTo(firstBuffer, 1.0, 1, 1, "out-0", "in-0");
    firstBuffer.connectTo(firstMachine, 1.0, 1, 1, "out-0", "in-0");
    firstMachine.connectTo(secondBuffer, 1.0, 1, 1, "out-0", "in-0", undefined, {
        mode: "TARGET_FULL",
    });
    secondBuffer.connectTo(secondMachine, 1.0, 1, 1, "out-0", "in-0");
    secondMachine.connectTo(finishedWarehouse, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        partsSource,
        firstBuffer,
        firstMachine,
        secondBuffer,
        secondMachine,
        finishedWarehouse,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-blk-src",
                modelId: partsSource.id,
                type: "Create",
                name: "Потік деталей",
                x: 40,
                y: 178,
                params: { delayMean: 1.2, distribution: "exp", allRoutesBlockedPolicy: "DROP" },
            },
            {
                id: "n-blk-q1",
                modelId: firstBuffer.id,
                type: "Queue",
                name: "Буфер 1",
                x: 280,
                y: 172,
                params: {
                    maxqueue: 5,
                    queueDiscipline: "FIFO",
                    initialQueueCount: 0,
                },
            },
            {
                id: "n-blk-p1",
                modelId: firstMachine.id,
                type: "Process",
                name: "Верстат 1",
                x: 500,
                y: 171,
                params: {
                    delayMean: 1.0,
                    channelsCount: 1,
                    maxqueue: 0,
                    distribution: "exp",
                    allRoutesBlockedPolicy: "BLOCK",
                },
            },
            {
                id: "n-blk-q2",
                modelId: secondBuffer.id,
                type: "Queue",
                name: "Буфер 2",
                x: 750,
                y: 172,
                params: {
                    maxqueue: 1,
                    queueDiscipline: "FIFO",
                    initialQueueCount: 0,
                },
            },
            {
                id: "n-blk-p2",
                modelId: secondMachine.id,
                type: "Process",
                name: "Верстат 2",
                x: 970,
                y: 171,
                params: {
                    delayMean: 1.8,
                    channelsCount: 1,
                    maxqueue: 0,
                    distribution: "exp",
                    allRoutesBlockedPolicy: "BLOCK",
                },
            },
            {
                id: "n-blk-exit",
                modelId: finishedWarehouse.id,
                type: "Dispose",
                name: "Склад готових",
                x: 1190,
                y: 176,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-blk-src-q1",
                sourceNodeId: "n-blk-src",
                targetNodeId: "n-blk-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-blk-q1-p1",
                sourceNodeId: "n-blk-q1",
                targetNodeId: "n-blk-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-blk-p1-q2",
                sourceNodeId: "n-blk-p1",
                targetNodeId: "n-blk-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                blocking: {
                    mode: "TARGET_FULL",
                },
            },
            {
                id: "e-blk-q2-p2",
                sourceNodeId: "n-blk-q2",
                targetNodeId: "n-blk-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-blk-p2-exit",
                sourceNodeId: "n-blk-p2",
                targetNodeId: "n-blk-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createEcommerceFulfillmentPreset(): BenchmarkTopologyData {
    const ordersSource: Create = new Create("Нові замовлення", 4.2);
    ordersSource.distribution = "exp";

    const packingQueue: QueueElement = new QueueElement("Черга пакування", 15);
    const packingStation: Process = new Process("Цех пакування", 4.0, 4);
    packingStation.distribution = "unif";
    packingStation.delayDev = 1.0;
    packingStation.routingStrategy = "PROBABILISTIC";

    const shippingQueue: QueueElement = new QueueElement("Черга відправки", 10);
    const shippingDock: Process = new Process("Рампа доставки", 2.2, 2);
    shippingDock.distribution = "exp";

    const completedOrdersSink: Dispose = new Dispose("Видано клієнту");

    ordersSource.connectTo(packingQueue, 1.0, 1, 3, "out-0", "in-0");
    packingQueue.connectTo(packingStation, 1.0, 1, 1, "out-0", "in-0");
    packingStation.connectTo(shippingQueue, 0.85, 1, 1, "out-0", "in-0");
    packingStation.connectTo(packingQueue, 0.15, 1, 1, "out-0", "in-0", 2);
    shippingQueue.connectTo(shippingDock, 1.0, 1, 1, "out-0", "in-0");
    shippingDock.connectTo(completedOrdersSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        ordersSource,
        packingQueue,
        packingStation,
        shippingQueue,
        shippingDock,
        completedOrdersSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-ec-src",
                modelId: ordersSource.id,
                type: "Create",
                name: "Нові замовлення",
                x: 40,
                y: 218,
                params: { delayMean: 4.2, distribution: "exp" },
            },
            {
                id: "n-ec-q1",
                modelId: packingQueue.id,
                type: "Queue",
                name: "Черга пакування",
                x: 300,
                y: 212,
                params: { maxqueue: 15, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-ec-p1",
                modelId: packingStation.id,
                type: "Process",
                name: "Цех пакування",
                x: 520,
                y: 172,
                params: {
                    delayMean: 4.0,
                    delayDev: 1.0,
                    distribution: "unif",
                    channelsCount: 4,
                    maxqueue: 0,
                    routingStrategy: "PROBABILISTIC",
                },
            },
            {
                id: "n-ec-q2",
                modelId: shippingQueue.id,
                type: "Queue",
                name: "Черга відправки",
                x: 760,
                y: 212,
                params: { maxqueue: 10, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-ec-p2",
                modelId: shippingDock.id,
                type: "Process",
                name: "Рампа доставки",
                x: 980,
                y: 196,
                params: {
                    delayMean: 2.2,
                    distribution: "exp",
                    channelsCount: 2,
                    maxqueue: 0,
                },
            },
            {
                id: "n-ec-exit",
                modelId: completedOrdersSink.id,
                type: "Dispose",
                name: "Видано клієнту",
                x: 1200,
                y: 216,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-ec-src-q1",
                sourceNodeId: "n-ec-src",
                targetNodeId: "n-ec-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                outputEntitiesCount: 3,
            },
            {
                id: "e-ec-q1-p1",
                sourceNodeId: "n-ec-q1",
                targetNodeId: "n-ec-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-ec-p1-q2",
                sourceNodeId: "n-ec-p1",
                targetNodeId: "n-ec-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.85,
            },
            {
                id: "e-ec-p1-q1",
                sourceNodeId: "n-ec-p1",
                targetNodeId: "n-ec-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 0.15,
                mutateTypeId: 2,
            },
            {
                id: "e-ec-q2-p2",
                sourceNodeId: "n-ec-q2",
                targetNodeId: "n-ec-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-ec-p2-exit",
                sourceNodeId: "n-ec-p2",
                targetNodeId: "n-ec-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createAmbulanceOverflowPreset(): BenchmarkTopologyData {
    const patientsSource: Create = new Create("Потік пацієнтів", 1.1);
    patientsSource.distribution = "exp";
    patientsSource.routingStrategy = "PRIORITY_CONDITION";
    patientsSource.typeDistribution = [
        { typeId: 1, probability: 0.35, label: "Екстрені", priority: 2 },
        { typeId: 2, probability: 0.65, label: "Планові", priority: 0 },
    ];

    const resuscitationQueue: QueueElement = new QueueElement("Черга реанімації", 2);
    resuscitationQueue.queueDiscipline = "PRIORITY";
    const resuscitationRoom: Process = new Process("Реанімація", 2.8, 2);
    resuscitationRoom.distribution = "exp";

    const reserveQueue: QueueElement = new QueueElement("Черга резерву", 12);
    const reserveRoom: Process = new Process("Резервний бокс", 3.4, 3);
    reserveRoom.distribution = "erlang";
    reserveRoom.erlangK = 2;

    const dischargeSink: Dispose = new Dispose("Виписка");

    patientsSource.connectTo(resuscitationQueue, 1.0, 2, 1, "out-0", "in-0", undefined, {
        mode: "TARGET_FULL",
    });
    patientsSource.connectTo(reserveQueue, 1.0, 1, 1, "out-0", "in-0");
    resuscitationQueue.connectTo(resuscitationRoom, 1.0, 1, 1, "out-0", "in-0");
    reserveQueue.connectTo(reserveRoom, 1.0, 1, 1, "out-0", "in-0");
    resuscitationRoom.connectTo(dischargeSink, 1.0, 1, 1, "out-0", "in-0");
    reserveRoom.connectTo(dischargeSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        patientsSource,
        resuscitationQueue,
        resuscitationRoom,
        reserveQueue,
        reserveRoom,
        dischargeSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-amb-src",
                modelId: patientsSource.id,
                type: "Create",
                name: "Потік пацієнтів",
                x: 40,
                y: 218,
                params: {
                    delayMean: 1.1,
                    distribution: "exp",
                    routingStrategy: "PRIORITY_CONDITION",
                    typeDistribution: [
                        { typeId: 1, probability: 0.35, label: "Екстрені", priority: 2 },
                        { typeId: 2, probability: 0.65, label: "Планові", priority: 0 },
                    ],
                },
            },
            {
                id: "n-amb-q1",
                modelId: resuscitationQueue.id,
                type: "Queue",
                name: "Черга реанімації",
                x: 340,
                y: 92,
                params: { maxqueue: 2, queueDiscipline: "PRIORITY", initialQueueCount: 0 },
            },
            {
                id: "n-amb-p1",
                modelId: resuscitationRoom.id,
                type: "Process",
                name: "Реанімація",
                x: 560,
                y: 76,
                params: { delayMean: 2.8, distribution: "exp", channelsCount: 2, maxqueue: 0 },
            },
            {
                id: "n-amb-q2",
                modelId: reserveQueue.id,
                type: "Queue",
                name: "Черга резерву",
                x: 340,
                y: 332,
                params: { maxqueue: 12, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-amb-p2",
                modelId: reserveRoom.id,
                type: "Process",
                name: "Резервний бокс",
                x: 560,
                y: 304,
                params: { delayMean: 3.4, distribution: "erlang", erlangK: 2, channelsCount: 3, maxqueue: 0 },
            },
            {
                id: "n-amb-exit",
                modelId: dischargeSink.id,
                type: "Dispose",
                name: "Виписка",
                x: 840,
                y: 216,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-amb-src-q1",
                sourceNodeId: "n-amb-src",
                targetNodeId: "n-amb-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 2,
                blocking: { mode: "TARGET_FULL" },
            },
            {
                id: "e-amb-src-q2",
                sourceNodeId: "n-amb-src",
                targetNodeId: "n-amb-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 1,
            },
            {
                id: "e-amb-q1-p1",
                sourceNodeId: "n-amb-q1",
                targetNodeId: "n-amb-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-amb-q2-p2",
                sourceNodeId: "n-amb-q2",
                targetNodeId: "n-amb-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-amb-p1-exit",
                sourceNodeId: "n-amb-p1",
                targetNodeId: "n-amb-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-amb-p2-exit",
                sourceNodeId: "n-amb-p2",
                targetNodeId: "n-amb-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createApiGatewayShieldPreset(): BenchmarkTopologyData {
    const requestsSource: Create = new Create("HTTP-запити", 0.55);
    requestsSource.distribution = "exp";
    requestsSource.routingStrategy = "PRIORITY_CONDITION";
    requestsSource.typeDistribution = [
        { typeId: 1, probability: 0.3, label: "VIP API", priority: 2 },
        { typeId: 2, probability: 0.7, label: "Public API", priority: 0 },
    ];

    const vipCacheQueue: QueueElement = new QueueElement("Буфер VIP-кешу", 4);
    const vipCacheServer: Process = new Process("VIP Fast-Cache", 0.9, 1);
    vipCacheServer.distribution = "const";

    const clusterQueue: QueueElement = new QueueElement("Черга кластера", 6);
    const clusterWorkers: Process = new Process("Worker-кластер", 3.5, 5);
    clusterWorkers.distribution = "exp";

    const successResponseSink: Dispose = new Dispose("200 OK");
    const rateLimitSink: Dispose = new Dispose("429 Rate Limit");

    requestsSource.connectTo(vipCacheQueue, 1.0, 3, 1, "out-0", "in-0", undefined, {
        mode: "ENTITY_TYPE",
        operator: "!=",
        threshold: 1,
    });
    requestsSource.connectTo(clusterQueue, 1.0, 2, 1, "out-0", "in-0", undefined, {
        mode: "QUEUE_COMPARE",
        targetElement: clusterQueue,
        targetNodeId: "n-api-q2",
        operator: ">=",
        threshold: 4,
        useTargetMaxQueue: false,
    });
    requestsSource.connectTo(rateLimitSink, 1.0, 1, 1, "out-0", "in-0");
    vipCacheQueue.connectTo(vipCacheServer, 1.0, 1, 1, "out-0", "in-0");
    clusterQueue.connectTo(clusterWorkers, 1.0, 1, 1, "out-0", "in-0");
    vipCacheServer.connectTo(successResponseSink, 1.0, 1, 1, "out-0", "in-0");
    clusterWorkers.connectTo(successResponseSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        requestsSource,
        vipCacheQueue,
        vipCacheServer,
        clusterQueue,
        clusterWorkers,
        successResponseSink,
        rateLimitSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-api-src",
                modelId: requestsSource.id,
                type: "Create",
                name: "HTTP-запити",
                x: 40,
                y: 248,
                params: {
                    delayMean: 0.55,
                    distribution: "exp",
                    routingStrategy: "PRIORITY_CONDITION",
                    typeDistribution: [
                        { typeId: 1, probability: 0.3, label: "VIP API", priority: 2 },
                        { typeId: 2, probability: 0.7, label: "Public API", priority: 0 },
                    ],
                },
            },
            {
                id: "n-api-q1",
                modelId: vipCacheQueue.id,
                type: "Queue",
                name: "Буфер VIP-кешу",
                x: 420,
                y: 52,
                params: { maxqueue: 4, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-api-p1",
                modelId: vipCacheServer.id,
                type: "Process",
                name: "VIP Fast-Cache",
                x: 650,
                y: 51,
                params: { delayMean: 0.9, distribution: "const", channelsCount: 1, maxqueue: 0 },
            },
            {
                id: "n-api-q2",
                modelId: clusterQueue.id,
                type: "Queue",
                name: "Черга кластера",
                x: 420,
                y: 242,
                params: { maxqueue: 6, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-api-p2",
                modelId: clusterWorkers.id,
                type: "Process",
                name: "Worker-кластер",
                x: 650,
                y: 192,
                params: { delayMean: 3.5, distribution: "exp", channelsCount: 5, maxqueue: 0 },
            },
            {
                id: "n-api-ok",
                modelId: successResponseSink.id,
                type: "Dispose",
                name: "200 OK",
                x: 920,
                y: 151,
                params: {},
            },
            {
                id: "n-api-429",
                modelId: rateLimitSink.id,
                type: "Dispose",
                name: "429 Rate Limit",
                x: 420,
                y: 436,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-api-src-q1",
                sourceNodeId: "n-api-src",
                targetNodeId: "n-api-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 3,
                blocking: {
                    mode: "ENTITY_TYPE",
                    operator: "!=",
                    threshold: 1,
                },
            },
            {
                id: "e-api-src-q2",
                sourceNodeId: "n-api-src",
                targetNodeId: "n-api-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 2,
                blocking: {
                    mode: "QUEUE_COMPARE",
                    targetNodeId: "n-api-q2",
                    operator: ">=",
                    threshold: 4,
                    useTargetMaxQueue: false,
                },
            },
            {
                id: "e-api-src-429",
                sourceNodeId: "n-api-src",
                targetNodeId: "n-api-429",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 1,
            },
            {
                id: "e-api-q1-p1",
                sourceNodeId: "n-api-q1",
                targetNodeId: "n-api-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-api-q2-p2",
                sourceNodeId: "n-api-q2",
                targetNodeId: "n-api-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-api-p1-ok",
                sourceNodeId: "n-api-p1",
                targetNodeId: "n-api-ok",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-api-p2-ok",
                sourceNodeId: "n-api-p2",
                targetNodeId: "n-api-ok",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createCarWashBlockingPreset(): BenchmarkTopologyData {
    const carArrivalGenerator: Create = new Create("В'їзд авто", 2.0);
    carArrivalGenerator.distribution = "exp";
    carArrivalGenerator.allRoutesBlockedPolicy = "BLOCK";

    const prewashQueue: QueueElement = new QueueElement("Черга мийки", 2);
    const prewashStation: Process = new Process("Попередня мийка", 1.8, 1);
    prewashStation.distribution = "exp";
    prewashStation.allRoutesBlockedPolicy = "BLOCK";

    const portalQueue: QueueElement = new QueueElement("Бокс очікування", 1);
    const portalStation: Process = new Process("Мийний портал", 4.4, 2);
    portalStation.distribution = "norm";
    portalStation.delayDev = 0.6;
    portalStation.allRoutesBlockedPolicy = "BLOCK";

    const dryingQueue: QueueElement = new QueueElement("Черга сушки", 1);
    const dryingStation: Process = new Process("Сушка і віск", 2.9, 1);
    dryingStation.distribution = "const";

    const exitGateSink: Dispose = new Dispose("Виїзд авто");

    carArrivalGenerator.connectTo(prewashQueue, 1.0, 1, 1, "out-0", "in-0", undefined, {
        mode: "TARGET_FULL",
    });
    prewashQueue.connectTo(prewashStation, 1.0, 1, 1, "out-0", "in-0");
    prewashStation.connectTo(portalQueue, 1.0, 1, 1, "out-0", "in-0", undefined, {
        mode: "TARGET_FULL",
    });
    portalQueue.connectTo(portalStation, 1.0, 1, 1, "out-0", "in-0");
    portalStation.connectTo(dryingQueue, 1.0, 1, 1, "out-0", "in-0", undefined, {
        mode: "TARGET_FULL",
    });
    dryingQueue.connectTo(dryingStation, 1.0, 1, 1, "out-0", "in-0");
    dryingStation.connectTo(exitGateSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        carArrivalGenerator,
        prewashQueue,
        prewashStation,
        portalQueue,
        portalStation,
        dryingQueue,
        dryingStation,
        exitGateSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-cw-src",
                modelId: carArrivalGenerator.id,
                type: "Create",
                name: "В'їзд авто",
                x: 40,
                y: 178,
                params: { delayMean: 2.0, distribution: "exp", allRoutesBlockedPolicy: "BLOCK" },
            },
            {
                id: "n-cw-q1",
                modelId: prewashQueue.id,
                type: "Queue",
                name: "Черга мийки",
                x: 300,
                y: 172,
                params: { maxqueue: 2, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-cw-p1",
                modelId: prewashStation.id,
                type: "Process",
                name: "Попередня мийка",
                x: 520,
                y: 171,
                params: {
                    delayMean: 1.8,
                    distribution: "exp",
                    channelsCount: 1,
                    maxqueue: 0,
                    allRoutesBlockedPolicy: "BLOCK",
                },
            },
            {
                id: "n-cw-q2",
                modelId: portalQueue.id,
                type: "Queue",
                name: "Бокс очікування",
                x: 760,
                y: 172,
                params: { maxqueue: 1, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-cw-p2",
                modelId: portalStation.id,
                type: "Process",
                name: "Мийний портал",
                x: 980,
                y: 156,
                params: {
                    delayMean: 4.4,
                    delayDev: 0.6,
                    distribution: "norm",
                    channelsCount: 2,
                    maxqueue: 0,
                    allRoutesBlockedPolicy: "BLOCK",
                },
            },
            {
                id: "n-cw-q3",
                modelId: dryingQueue.id,
                type: "Queue",
                name: "Черга сушки",
                x: 1220,
                y: 172,
                params: { maxqueue: 1, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-cw-p3",
                modelId: dryingStation.id,
                type: "Process",
                name: "Сушка і віск",
                x: 1440,
                y: 171,
                params: { delayMean: 2.9, distribution: "const", channelsCount: 1, maxqueue: 0 },
            },
            {
                id: "n-cw-exit",
                modelId: exitGateSink.id,
                type: "Dispose",
                name: "Виїзд авто",
                x: 1660,
                y: 176,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-cw-src-q1",
                sourceNodeId: "n-cw-src",
                targetNodeId: "n-cw-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                blocking: { mode: "TARGET_FULL" },
            },
            {
                id: "e-cw-q1-p1",
                sourceNodeId: "n-cw-q1",
                targetNodeId: "n-cw-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-cw-p1-q2",
                sourceNodeId: "n-cw-p1",
                targetNodeId: "n-cw-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                blocking: { mode: "TARGET_FULL" },
            },
            {
                id: "e-cw-q2-p2",
                sourceNodeId: "n-cw-q2",
                targetNodeId: "n-cw-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-cw-p2-q3",
                sourceNodeId: "n-cw-p2",
                targetNodeId: "n-cw-q3",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                blocking: { mode: "TARGET_FULL" },
            },
            {
                id: "e-cw-q3-p3",
                sourceNodeId: "n-cw-q3",
                targetNodeId: "n-cw-p3",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-cw-p3-exit",
                sourceNodeId: "n-cw-p3",
                targetNodeId: "n-cw-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createServiceCenterExpressionPreset(): BenchmarkTopologyData {
    const requestsSource: Create = new Create("Потік звернень", 1.6);
    requestsSource.distribution = "exp";
    requestsSource.routingStrategy = "PRIORITY_CONDITION";
    requestsSource.typeDistribution = [
        { typeId: 1, probability: 0.7, label: "Звичайні", priority: 0 },
        { typeId: 2, probability: 0.3, label: "Термінові", priority: 1 },
    ];

    const expressQueue: QueueElement = new QueueElement("Черга експресу", 3);
    const expressMaster: Process = new Process("Експрес-майстер", 2.0, 2);
    expressMaster.distribution = "exp";

    const mainQueue: QueueElement = new QueueElement("Черга цеху", 6);
    const mainShop: Process = new Process("Основний цех", 3.8, 3);
    mainShop.distribution = "unif";
    mainShop.delayDev = 0.8;

    const reserveQueue: QueueElement = new QueueElement("Черга резерву", 10);
    const reserveEngineer: Process = new Process("Резервний інженер", 4.2, 1);
    reserveEngineer.distribution = "exp";

    const completedSink: Dispose = new Dispose("Видано клієнту");

    const expressBlockingExpression: string =
        // eslint-disable-next-line quotes
        'Q("Черга експресу") >= 3 || (typeId == 1 && busy("Експрес-майстер") >= 1)';
    // eslint-disable-next-line quotes
    const mainShopBlockingExpression: string = 'Q("Черга цеху") >= 6 || (t >= 300 && t < 450)';

    requestsSource.connectTo(expressQueue, 1.0, 3, 1, "out-0", "in-0", undefined, {
        mode: "EXPRESSION",
        expression: expressBlockingExpression,
    });
    requestsSource.connectTo(mainQueue, 1.0, 2, 1, "out-0", "in-0", undefined, {
        mode: "EXPRESSION",
        expression: mainShopBlockingExpression,
    });
    requestsSource.connectTo(reserveQueue, 1.0, 1, 1, "out-0", "in-0");

    expressQueue.connectTo(expressMaster, 1.0, 1, 1, "out-0", "in-0");
    mainQueue.connectTo(mainShop, 1.0, 1, 1, "out-0", "in-0");
    reserveQueue.connectTo(reserveEngineer, 1.0, 1, 1, "out-0", "in-0");

    expressMaster.connectTo(completedSink, 1.0, 1, 1, "out-0", "in-0");
    mainShop.connectTo(completedSink, 1.0, 1, 1, "out-0", "in-0");
    reserveEngineer.connectTo(completedSink, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        requestsSource,
        expressQueue,
        expressMaster,
        mainQueue,
        mainShop,
        reserveQueue,
        reserveEngineer,
        completedSink,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-sc-src",
                modelId: requestsSource.id,
                type: "Create",
                name: "Потік звернень",
                x: 40,
                y: 248,
                params: {
                    delayMean: 1.6,
                    distribution: "exp",
                    routingStrategy: "PRIORITY_CONDITION",
                    typeDistribution: [
                        { typeId: 1, probability: 0.7, label: "Звичайні", priority: 0 },
                        { typeId: 2, probability: 0.3, label: "Термінові", priority: 1 },
                    ],
                },
            },
            {
                id: "n-sc-q1",
                modelId: expressQueue.id,
                type: "Queue",
                name: "Черга експресу",
                x: 430,
                y: 52,
                params: { maxqueue: 3, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-sc-p1",
                modelId: expressMaster.id,
                type: "Process",
                name: "Експрес-майстер",
                x: 660,
                y: 36,
                params: { delayMean: 2.0, distribution: "exp", channelsCount: 2, maxqueue: 0 },
            },
            {
                id: "n-sc-q2",
                modelId: mainQueue.id,
                type: "Queue",
                name: "Черга цеху",
                x: 430,
                y: 242,
                params: { maxqueue: 6, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-sc-p2",
                modelId: mainShop.id,
                type: "Process",
                name: "Основний цех",
                x: 660,
                y: 214,
                params: { delayMean: 3.8, delayDev: 0.8, distribution: "unif", channelsCount: 3, maxqueue: 0 },
            },
            {
                id: "n-sc-q3",
                modelId: reserveQueue.id,
                type: "Queue",
                name: "Черга резерву",
                x: 430,
                y: 432,
                params: { maxqueue: 10, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-sc-p3",
                modelId: reserveEngineer.id,
                type: "Process",
                name: "Резервний інженер",
                x: 660,
                y: 431,
                params: { delayMean: 4.2, distribution: "exp", channelsCount: 1, maxqueue: 0 },
            },
            {
                id: "n-sc-exit",
                modelId: completedSink.id,
                type: "Dispose",
                name: "Видано клієнту",
                x: 930,
                y: 246,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-sc-src-q1",
                sourceNodeId: "n-sc-src",
                targetNodeId: "n-sc-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 3,
                blocking: {
                    mode: "EXPRESSION",
                    expression: expressBlockingExpression,
                },
            },
            {
                id: "e-sc-src-q2",
                sourceNodeId: "n-sc-src",
                targetNodeId: "n-sc-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 2,
                blocking: {
                    mode: "EXPRESSION",
                    expression: mainShopBlockingExpression,
                },
            },
            {
                id: "e-sc-src-q3",
                sourceNodeId: "n-sc-src",
                targetNodeId: "n-sc-q3",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                priority: 1,
            },
            {
                id: "e-sc-q1-p1",
                sourceNodeId: "n-sc-q1",
                targetNodeId: "n-sc-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-sc-q2-p2",
                sourceNodeId: "n-sc-q2",
                targetNodeId: "n-sc-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-sc-q3-p3",
                sourceNodeId: "n-sc-q3",
                targetNodeId: "n-sc-p3",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-sc-p1-exit",
                sourceNodeId: "n-sc-p1",
                targetNodeId: "n-sc-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-sc-p2-exit",
                sourceNodeId: "n-sc-p2",
                targetNodeId: "n-sc-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-sc-p3-exit",
                sourceNodeId: "n-sc-p3",
                targetNodeId: "n-sc-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export function createArcNumericParameterPreset(): BenchmarkTopologyData {
    const batchArrivalSource: Create = new Create("Партії заготовок", 8.0);
    batchArrivalSource.distribution = "exp";

    const machiningQueue: QueueElement = new QueueElement("Черга обробки", 20);
    const machiningCenter: Process = new Process("Верстат ЧПК", 1.5, 2);
    machiningCenter.distribution = "exp";

    const packagingQueue: QueueElement = new QueueElement("Черга комплектації", 12);
    const packagingStation: Process = new Process("Пакувальна лінія", 3.0, 1);
    packagingStation.distribution = "unif";
    packagingStation.delayDev = 0.5;

    const finishedWarehouse: Dispose = new Dispose("Склад комплектів");

    batchArrivalSource.connectTo(machiningQueue, 1.0, 1, 4, "out-0", "in-0", undefined, undefined, 1);
    machiningQueue.connectTo(machiningCenter, 1.0, 1, 1, "out-0", "in-0");
    machiningCenter.connectTo(packagingQueue, 1.0, 1, 1, "out-0", "in-0", undefined, undefined, 4);
    packagingQueue.connectTo(packagingStation, 1.0, 1, 1, "out-0", "in-0");
    packagingStation.connectTo(finishedWarehouse, 1.0, 1, 1, "out-0", "in-0");

    const simulationModel: Model = new Model([
        batchArrivalSource,
        machiningQueue,
        machiningCenter,
        packagingQueue,
        packagingStation,
        finishedWarehouse,
    ]);

    return {
        model: simulationModel,
        visualNodes: [
            {
                id: "n-arc-src",
                modelId: batchArrivalSource.id,
                type: "Create",
                name: "Партії заготовок",
                x: 40,
                y: 208,
                params: { delayMean: 8.0, distribution: "exp" },
            },
            {
                id: "n-arc-q1",
                modelId: machiningQueue.id,
                type: "Queue",
                name: "Черга обробки",
                x: 280,
                y: 202,
                params: { maxqueue: 20, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-arc-p1",
                modelId: machiningCenter.id,
                type: "Process",
                name: "Верстат ЧПК",
                x: 500,
                y: 186,
                params: { delayMean: 1.5, distribution: "exp", channelsCount: 2, maxqueue: 0 },
            },
            {
                id: "n-arc-q2",
                modelId: packagingQueue.id,
                type: "Queue",
                name: "Черга комплектації",
                x: 750,
                y: 202,
                params: { maxqueue: 12, queueDiscipline: "FIFO", initialQueueCount: 0 },
            },
            {
                id: "n-arc-p2",
                modelId: packagingStation.id,
                type: "Process",
                name: "Пакувальна лінія",
                x: 970,
                y: 201,
                params: { delayMean: 3.0, delayDev: 0.5, distribution: "unif", channelsCount: 1, maxqueue: 0 },
            },
            {
                id: "n-arc-exit",
                modelId: finishedWarehouse.id,
                type: "Dispose",
                name: "Склад комплектів",
                x: 1200,
                y: 206,
                params: {},
            },
        ],
        visualEdges: [
            {
                id: "e-arc-src-q1",
                sourceNodeId: "n-arc-src",
                targetNodeId: "n-arc-q1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                inputEntitiesCount: 1,
                outputEntitiesCount: 4,
            },
            {
                id: "e-arc-q1-p1",
                sourceNodeId: "n-arc-q1",
                targetNodeId: "n-arc-p1",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-arc-p1-q2",
                sourceNodeId: "n-arc-p1",
                targetNodeId: "n-arc-q2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
                inputEntitiesCount: 4,
                outputEntitiesCount: 1,
            },
            {
                id: "e-arc-q2-p2",
                sourceNodeId: "n-arc-q2",
                targetNodeId: "n-arc-p2",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
            {
                id: "e-arc-p2-exit",
                sourceNodeId: "n-arc-p2",
                targetNodeId: "n-arc-exit",
                sourcePortId: "out-0",
                targetPortId: "in-0",
                probability: 1.0,
            },
        ],
    };
}

export const MODEL_PRESETS: PresetInfo[] = [
    {
        id: "lecture5",
        title: "Мережа Джексона (Верифікаційна модель)",
        description: "Верифікаційна мережа з 4 СМО та зворотними зв'язками для звірки з аналітичним розрахунком",
        createFn: createLecture5Benchmark,
    },
    {
        id: "basic-network",
        title: "Базова модель (3 СМО, зворотний зв'язок)",
        description: "Мережа з 3 СМО, 2-канальним обслуговуванням та зворотним зв'язком",
        createFn: createBasicNetworkPreset,
    },
    {
        id: "bank-drive-through",
        title: "Автомобільний банк (MinQueue, Jockeying)",
        description: "Дві паралельні смуги з початковими чергами, вибором найкоротшої черги та переходом (Jockeying)",
        createFn: createBankDriveThroughPreset,
    },
    {
        id: "hospital-triage",
        title: "Приймальне відділення лікарні (3 типи хворих)",
        description:
            "3 типи пацієнтів, пріоритетна черга реєстрації, розподіл Ерланга в лабораторії, зміна типу на виході",
        createFn: createHospitalTriagePreset,
    },
    {
        id: "sequential-chain",
        title: "Послідовна мережа (Оцінка складності DES)",
        description:
            "Послідовний ланцюг з 6 СМО для порівняння O(N) та O(log N) алгоритмів (авто-перемикання при N > 5)",
        createFn: createSequentialChainPreset,
    },
    {
        id: "blocking-line",
        title: "Лінія з блокуванням маршруту (B(S, t))",
        description: "Двофазна СМО зі станом блокованого каналу (K=2) при заповненні буфера наступного пристрою",
        createFn: createBlockingLinePreset,
    },
    {
        id: "ecommerce-fulfillment",
        title: "Склад маркетплейсу (1 -> 3 позиції, 4 канали)",
        description: "Кожне замовлення дробиться 1 -> 3, 4-канальне пакування, контроль якості та 15% повернення",
        createFn: createEcommerceFulfillmentPreset,
    },
    {
        id: "ambulance-overflow",
        title: "Станція швидкої (Скидання переповнення B(S,t))",
        description: "Пріоритетна реанімація (2 канали) з перенаправленням у 3-канальний резерв при заповненні",
        createFn: createAmbulanceOverflowPreset,
    },
    {
        id: "api-gateway-shield",
        title: "API-шлюз (VIP-фільтр, 5 воркерів, поріг черги)",
        description: "Маршрутизація за типом (VIP), 5-канальний кластер із блокуванням при Q >= 4 та скиданням 429",
        createFn: createApiGatewayShieldPreset,
    },
    {
        id: "car-wash-blocking",
        title: "Автомийка 3-фазна (Каскадне блокування)",
        description: "Три послідовні фази з блокуванням джерела і каналів (стан 2) при переповненні наступного буфера",
        createFn: createCarWashBlockingPreset,
    },
    {
        id: "service-center-expr",
        title: "Сервіс-центр (Умовні вирази B(S, t))",
        description: "Вибір лінії за логічним виразом (тип, зайнятість busy(), черга Q() та часове вікно перерви t)",
        createFn: createServiceCenterExpressionPreset,
    },
    {
        id: "arc-numeric-parameter",
        title: "Виробнича лінія (Дуга з параметром 1/4 та 4)",
        description:
            "Розгрупування партії 1/4 (1 → 4) на вході у цех та групування 4 (4 → 1) у комплект перед пакуванням",
        createFn: createArcNumericParameterPreset,
    },
];
