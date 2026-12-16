import { Injectable, OnDestroy, WritableSignal, signal, inject } from "@angular/core";
import { Model } from "../core/model/model";
import { SimulationReport, EventStepRecord } from "../core/model/simulation-stats";
import { CanvasStateService } from "./canvas-state.service";
import { TopologySerializer } from "../cad-canvas/topology-serializer";
import { BenchmarkTopologyData } from "../core/benchmarks/lecture5.benchmark";
import { MODEL_PRESETS, PresetInfo } from "../core/benchmarks/model-presets";
import { VisualNode } from "../cad-canvas/visual-elements/visual-node";
import { VisualEdge, VisualRouteBlockingConfig } from "../cad-canvas/visual-elements/visual-edge";
import { Element, SimulationEventPayload } from "../core/elements/element.base";

export interface SavedCustomSchema {
    id: string;
    title: string;
    updatedAt: string;
    topologyJson: string;
}

export interface SimulationActionLogEntry {
    sequenceNumber: number;
    time: number;
    eventType: SimulationEventPayload["eventType"];
    sourceName: string;
    targetName: string | null;
    transactionLabel: string | null;
}

@Injectable({
    providedIn: "root",
})
export class SimulationControllerService implements OnDestroy {
    private static readonly CUSTOM_SCHEMAS_STORAGE_KEY: string = "smo_editor_custom_schemas_v1";
    private static readonly MAX_ACTION_LOG_ENTRIES: number = 200;
    private static readonly MAX_CONSECUTIVE_ZERO_DELTA_STEPS: number = 10000;

    private readonly canvasState: CanvasStateService = inject(CanvasStateService);

    public model: Model = new Model([]);
    private elementIdToNodeIdMap: Map<number, string> = new Map<number, string>();
    private actionLogBuffer: SimulationActionLogEntry[] = [];
    private actionLogSequenceCounter: number = 0;

    public mode: WritableSignal<"ANIMATED" | "BATCH"> = signal<"ANIMATED" | "BATCH">("ANIMATED");
    public isRunning: WritableSignal<boolean> = signal<boolean>(false);
    public isPaused: WritableSignal<boolean> = signal<boolean>(false);
    public tcurr: WritableSignal<number> = signal<number>(0);
    public duration: WritableSignal<number> = signal<number>(1000);
    public speed: WritableSignal<number> = signal<number>(5);
    public totalEvents: WritableSignal<number> = signal<number>(0);
    public lastEventDescription: WritableSignal<string> = signal<string>("Готово до запуску");

    public lastReport: WritableSignal<SimulationReport | null> = signal<SimulationReport | null>(null);
    public isReportModalOpen: WritableSignal<boolean> = signal<boolean>(false);
    public actionLogEntries: WritableSignal<SimulationActionLogEntry[]> = signal<SimulationActionLogEntry[]>([]);
    public isActionLogModalOpen: WritableSignal<boolean> = signal<boolean>(false);
    public parametersModifiedDuringRun: WritableSignal<boolean> = signal<boolean>(false);

    private parameterModificationsCount: number = 0;
    private lastParameterModificationTime: number | undefined = undefined;

    public schedulingAlgorithm: WritableSignal<"LINEAR_SCAN" | "EVENT_CALENDAR"> = signal<
        "LINEAR_SCAN" | "EVENT_CALENDAR"
    >("LINEAR_SCAN");
    public isAutoCalendar: WritableSignal<boolean> = signal<boolean>(false);
    public isManualOverride: WritableSignal<boolean> = signal<boolean>(false);

    public activePresetId: WritableSignal<string> = signal<string>("lecture5");
    public availablePresets: PresetInfo[] = MODEL_PRESETS;
    public customSchemas: WritableSignal<SavedCustomSchema[]> = signal<SavedCustomSchema[]>([]);

    private animatedTimerId: ReturnType<typeof setTimeout> | null = null;
    private batchTimerId: ReturnType<typeof setTimeout> | null = null;
    private initBenchmarkTimerId: ReturnType<typeof setTimeout> | null = null;

    public constructor() {
        this.loadCustomSchemasFromStorage();
        this.canvasState.canvasManager.setAnimationSpeed(this.speed());

        this.canvasState.registerStructureChangeListener((): void => {
            this.handleTopologyStructureChanged();
        });

        this.initBenchmarkTimerId = setTimeout((): void => {
            this.initBenchmarkTimerId = null;
            this.loadBenchmark();
        }, 100);
    }

    private handleTopologyStructureChanged(): void {
        if (this.isRunning() || this.tcurr() > 0) {
            this.reset();
            this.lastEventDescription.set("Топологію змінено — симуляцію скинуто в початковий стан");
            return;
        }

        this.compileModel();
    }

    public ngOnDestroy(): void {
        if (this.initBenchmarkTimerId !== null) {
            clearTimeout(this.initBenchmarkTimerId);
            this.initBenchmarkTimerId = null;
        }

        this.clearExecutionTimers();
    }

    private clearExecutionTimers(): void {
        if (this.animatedTimerId !== null) {
            clearTimeout(this.animatedTimerId);
            this.animatedTimerId = null;
        }

        if (this.batchTimerId !== null) {
            clearTimeout(this.batchTimerId);
            this.batchTimerId = null;
        }
    }

    public getSafeDuration(): number {
        const numericDuration: number = Number(this.duration());

        if (!Number.isFinite(numericDuration) || numericDuration < 1) {
            return 1000;
        }

        return numericDuration;
    }

    public updateDuration(rawDuration: number | string | null | undefined): void {
        if (rawDuration === null || rawDuration === undefined || rawDuration === "") {
            return;
        }

        const numericDuration: number = Number(rawDuration);

        if (Number.isFinite(numericDuration) && numericDuration >= 1) {
            this.duration.set(numericDuration);
        }
    }

    public updateSpeed(rawSpeed: number | string | null | undefined): void {
        if (rawSpeed === null || rawSpeed === undefined || rawSpeed === "") {
            return;
        }

        const numericSpeed: number = Number(rawSpeed);

        if (!Number.isFinite(numericSpeed)) {
            return;
        }

        const clampedSpeed: number = Math.max(1, Math.min(50, Math.round(numericSpeed)));
        this.speed.set(clampedSpeed);
        this.canvasState.canvasManager.setAnimationSpeed(clampedSpeed);
    }

    public markParametersModifiedDuringRun(): void {
        if (!this.isRunning()) {
            return;
        }

        this.parameterModificationsCount += 1;
        this.lastParameterModificationTime = this.model.tcurr;
        this.parametersModifiedDuringRun.set(true);
    }

    private resetMidRunModificationTracking(): void {
        this.parameterModificationsCount = 0;
        this.lastParameterModificationTime = undefined;
        this.parametersModifiedDuringRun.set(false);
    }

    private buildSimulationReport(durationRequested: number, executionTimeMs: number): SimulationReport {
        const baseReport: SimulationReport = this.model.generateReport(durationRequested, executionTimeMs);

        if (!this.parametersModifiedDuringRun()) {
            return baseReport;
        }

        return {
            ...baseReport,
            parametersModifiedDuringRun: true,
            parameterModificationsCount: this.parameterModificationsCount,
            lastParameterModificationTime: this.lastParameterModificationTime,
        };
    }

    public compileModel(): boolean {
        const visualNodes: VisualNode[] = this.canvasState.canvasManager.nodes;
        const visualEdges: VisualEdge[] = this.canvasState.canvasManager.edges;

        this.resetMidRunModificationTracking();

        if (visualNodes.length === 0) {
            this.model = new Model([]);
            this.elementIdToNodeIdMap.clear();
            this.clearActionLog();
            this.isAutoCalendar.set(false);
            this.tcurr.set(0);
            this.totalEvents.set(0);
            this.lastReport.set(null);
            return false;
        }

        const processNodesCount: number = visualNodes.filter(
            (visualNode: VisualNode) => visualNode.type === "Process",
        ).length;

        if (!this.isManualOverride()) {
            if (processNodesCount > 5) {
                this.schedulingAlgorithm.set("EVENT_CALENDAR");
                this.isAutoCalendar.set(true);
            } else {
                this.schedulingAlgorithm.set("LINEAR_SCAN");
                this.isAutoCalendar.set(false);
            }
        } else {
            this.isAutoCalendar.set(false);
        }

        const compiledResult: { model: Model; elementMap: Map<string, Element> } =
            TopologySerializer.compileToDomainModel(visualNodes, visualEdges);

        this.model = compiledResult.model;
        this.model.schedulingAlgorithm = this.schedulingAlgorithm();

        const targetDuration: number = this.getSafeDuration();
        const sampleInterval: number = Math.max(1, Math.round(targetDuration / 100));
        this.model.setSampleStep(sampleInterval);

        this.elementIdToNodeIdMap.clear();
        this.clearActionLog();

        for (const [visualNodeId, domainElement] of compiledResult.elementMap.entries()) {
            this.elementIdToNodeIdMap.set(domainElement.id, visualNodeId);

            domainElement.addEventListener((payload: SimulationEventPayload): void => {
                this.handleSimulationDomainEvent(payload);
            });
        }

        this.model.init();
        this.tcurr.set(this.model.tcurr);
        this.totalEvents.set(this.model.totalEventsCount);

        return true;
    }

    private handleSimulationDomainEvent(payload: SimulationEventPayload): void {
        this.recordActionLogEntry(payload);

        if (this.mode() !== "ANIMATED") {
            return;
        }

        if (payload.sourceElement && payload.targetElement) {
            const sourceVisualNodeId: string | undefined = this.elementIdToNodeIdMap.get(payload.sourceElement.id);
            const targetVisualNodeId: string | undefined = this.elementIdToNodeIdMap.get(payload.targetElement.id);

            if (sourceVisualNodeId && targetVisualNodeId) {
                this.canvasState.canvasManager.setAnimationSpeed(this.speed());
                this.canvasState.canvasManager.spawnParticle(sourceVisualNodeId, targetVisualNodeId);
            }
        }
    }

    public run(): void {
        if (this.isPaused()) {
            this.mode.set("ANIMATED");
            this.resumeAnimated();
            return;
        }

        this.mode.set("ANIMATED");
        const isCompiled: boolean = this.compileModel();

        if (!isCompiled) {
            this.lastEventDescription.set("Полотно порожнє. Додайте елементи для запуску.");
            return;
        }

        this.startAnimatedExecution();
    }

    public runFast(): void {
        this.clearExecutionTimers();
        this.canvasState.canvasManager.particles = [];

        if (this.isRunning()) {
            this.mode.set("BATCH");
            this.finishPausedInBatchMode();
            return;
        }

        const isCompiled: boolean = this.compileModel();

        if (!isCompiled) {
            this.lastEventDescription.set("Полотно порожнє. Додайте елементи для запуску.");
            return;
        }

        this.mode.set("BATCH");
        this.runBatchExecution();
    }

    private finishPausedInBatchMode(): void {
        const targetDuration: number = this.getSafeDuration();
        const startWallClockMs: number = performance.now();

        this.isRunning.set(true);
        this.isPaused.set(false);

        this.batchTimerId = setTimeout((): void => {
            this.batchTimerId = null;
            let consecutiveZeroDeltaSteps: number = 0;

            while (this.model.tcurr < targetDuration) {
                const stepResult: EventStepRecord | null = this.model.step(targetDuration);

                if (!stepResult) {
                    break;
                }

                if (stepResult.delta <= 1e-12) {
                    consecutiveZeroDeltaSteps += 1;

                    if (consecutiveZeroDeltaSteps >= SimulationControllerService.MAX_CONSECUTIVE_ZERO_DELTA_STEPS) {
                        break;
                    }
                } else {
                    consecutiveZeroDeltaSteps = 0;
                }
            }

            this.model.recordFinalSample();

            const elapsedMs: number = performance.now() - startWallClockMs;
            const report: SimulationReport = this.buildSimulationReport(targetDuration, elapsedMs);

            this.mode.set("ANIMATED");
            this.tcurr.set(this.model.tcurr);
            this.totalEvents.set(this.model.totalEventsCount);
            this.lastReport.set(report);
            this.syncActionLogSignal();
            this.isRunning.set(false);
            this.isPaused.set(false);
            this.isReportModalOpen.set(true);
            this.lastEventDescription.set(`Розрахунок завершено: ${report.totalEventsProcessed} подій`);
        }, 10);
    }

    public runBatchExecution(): void {
        const targetDuration: number = this.getSafeDuration();

        this.isRunning.set(true);
        this.isPaused.set(false);

        this.batchTimerId = setTimeout((): void => {
            this.batchTimerId = null;
            this.clearActionLog();

            const sampleInterval: number = Math.max(1, Math.round(targetDuration / 100));
            const rawReport: SimulationReport = this.model.simulate(targetDuration, sampleInterval);
            const report: SimulationReport = this.parametersModifiedDuringRun()
                ? {
                      ...rawReport,
                      parametersModifiedDuringRun: true,
                      parameterModificationsCount: this.parameterModificationsCount,
                      lastParameterModificationTime: this.lastParameterModificationTime,
                  }
                : rawReport;

            this.mode.set("ANIMATED");
            this.tcurr.set(this.model.tcurr);
            this.totalEvents.set(this.model.totalEventsCount);
            this.lastReport.set(report);
            this.syncActionLogSignal();
            this.isRunning.set(false);
            this.isPaused.set(false);
            this.isReportModalOpen.set(true);
            this.lastEventDescription.set(`Розрахунок завершено: ${report.totalEventsProcessed} подій`);
        }, 10);
    }

    public startAnimatedExecution(): void {
        this.isRunning.set(true);
        this.isPaused.set(false);
        this.scheduleNextAnimatedTick();
    }

    private scheduleNextAnimatedTick(): void {
        if (!this.isRunning() || this.isPaused()) {
            return;
        }

        const currentSpeed: number = this.speed();
        this.canvasState.canvasManager.setAnimationSpeed(currentSpeed);
        const tickIntervalMs: number = Math.max(10, Math.round(120 / currentSpeed));
        const stepsPerTick: number = currentSpeed > 20 ? Math.round(currentSpeed / 10) : 1;
        const targetDuration: number = this.getSafeDuration();

        this.animatedTimerId = setTimeout((): void => {
            let lastExecutedStep: EventStepRecord | null = null;

            for (let stepIndex: number = 0; stepIndex < stepsPerTick; stepIndex++) {
                if (this.model.tcurr >= targetDuration) {
                    this.finishAnimatedRun();
                    return;
                }

                lastExecutedStep = this.model.step(targetDuration);

                if (!lastExecutedStep) {
                    this.finishAnimatedRun();
                    return;
                }
            }

            if (lastExecutedStep) {
                this.tcurr.set(this.model.tcurr);
                this.totalEvents.set(this.model.totalEventsCount);
                this.lastEventDescription.set(lastExecutedStep.description);
            }

            this.scheduleNextAnimatedTick();
        }, tickIntervalMs);
    }

    private finishAnimatedRun(): void {
        this.isRunning.set(false);
        this.isPaused.set(false);

        if (this.animatedTimerId !== null) {
            clearTimeout(this.animatedTimerId);
            this.animatedTimerId = null;
        }

        this.model.recordFinalSample();

        const targetDuration: number = this.getSafeDuration();
        const report: SimulationReport = this.buildSimulationReport(targetDuration, 0);

        this.tcurr.set(this.model.tcurr);
        this.totalEvents.set(this.model.totalEventsCount);
        this.lastReport.set(report);
        this.isReportModalOpen.set(true);
        this.lastEventDescription.set("Симуляцію завершено за заданий час");
    }

    public pause(): void {
        if (!this.isRunning()) {
            return;
        }

        this.isPaused.set(true);

        if (this.animatedTimerId !== null) {
            clearTimeout(this.animatedTimerId);
            this.animatedTimerId = null;
        }
    }

    public resumeAnimated(): void {
        this.isPaused.set(false);
        this.scheduleNextAnimatedTick();
    }

    public step(): void {
        if (this.isRunning() && !this.isPaused()) {
            return;
        }

        if (!this.isRunning()) {
            const isCompiled: boolean = this.compileModel();

            if (!isCompiled) {
                this.lastEventDescription.set("Полотно порожнє. Додайте елементи для запуску.");
                return;
            }

            this.isRunning.set(true);
            this.isPaused.set(true);
        }

        const targetDuration: number = this.getSafeDuration();
        const stepResult: EventStepRecord | null = this.model.step(targetDuration);

        if (stepResult) {
            this.tcurr.set(this.model.tcurr);
            this.totalEvents.set(this.model.totalEventsCount);
            this.lastEventDescription.set(stepResult.description);
        } else {
            this.finishAnimatedRun();
        }
    }

    public reset(): void {
        this.clearExecutionTimers();

        this.isRunning.set(false);
        this.isPaused.set(false);
        this.tcurr.set(0);
        this.totalEvents.set(0);
        this.lastEventDescription.set("Модель скинуто");
        this.canvasState.canvasManager.particles = [];

        this.compileModel();
    }

    public setSchedulingAlgorithm(
        algorithm: "LINEAR_SCAN" | "EVENT_CALENDAR",
        isManualSelection: boolean = true,
    ): void {
        if (isManualSelection) {
            this.isManualOverride.set(true);
        }

        this.schedulingAlgorithm.set(algorithm);

        if (this.model) {
            this.model.schedulingAlgorithm = algorithm;
        }

        const processNodesCount: number = this.canvasState.canvasManager.nodes.filter(
            (visualNode: VisualNode) => visualNode.type === "Process",
        ).length;

        this.isAutoCalendar.set(!this.isManualOverride() && processNodesCount > 5 && algorithm === "EVENT_CALENDAR");
    }

    private loadCustomSchemasFromStorage(): void {
        try {
            if (typeof localStorage === "undefined") {
                return;
            }

            const serializedSchemas: string | null = localStorage.getItem(
                SimulationControllerService.CUSTOM_SCHEMAS_STORAGE_KEY,
            );

            if (!serializedSchemas) {
                return;
            }

            const parsedSchemas: unknown = JSON.parse(serializedSchemas);

            if (Array.isArray(parsedSchemas)) {
                const validSchemas: SavedCustomSchema[] = parsedSchemas.filter(
                    (candidateItem: unknown): candidateItem is SavedCustomSchema => {
                        if (!candidateItem || typeof candidateItem !== "object") {
                            return false;
                        }

                        const record: Record<string, unknown> = candidateItem as Record<string, unknown>;

                        return (
                            typeof record["id"] === "string" &&
                            typeof record["title"] === "string" &&
                            typeof record["topologyJson"] === "string"
                        );
                    },
                );

                this.customSchemas.set(validSchemas);
            }
        } catch {
            this.customSchemas.set([]);
        }
    }

    private persistCustomSchemasToStorage(): void {
        try {
            if (typeof localStorage === "undefined") {
                return;
            }

            localStorage.setItem(
                SimulationControllerService.CUSTOM_SCHEMAS_STORAGE_KEY,
                JSON.stringify(this.customSchemas()),
            );
        } catch {
            return;
        }
    }

    public isSavedCustomSchemaActive(): boolean {
        const currentId: string = this.activePresetId();

        return this.customSchemas().some((schemaItem: SavedCustomSchema) => schemaItem.id === currentId);
    }

    public clearPresetSelection(): void {
        this.activePresetId.set("");
    }

    public createNewCustomSchema(): void {
        this.reset();
        this.canvasState.clearAll();
        this.isManualOverride.set(false);
        this.activePresetId.set("");
        this.duration.set(1000);
        this.compileModel();
        this.lastEventDescription.set("Нова порожня схема — додайте елементи з палітри");
    }

    public saveCurrentAsCustomSchema(requestedTitle?: string): SavedCustomSchema | null {
        const trimmedTitle: string = (requestedTitle ?? "").trim();
        const currentTopologyJson: string = this.canvasState.exportTopologyJson();
        const currentActiveId: string = this.activePresetId();
        const existingSchemas: SavedCustomSchema[] = this.customSchemas();
        const existingIndex: number = existingSchemas.findIndex(
            (schemaItem: SavedCustomSchema) => schemaItem.id === currentActiveId,
        );

        if (existingIndex !== -1 && trimmedTitle.length === 0) {
            const updatedSchema: SavedCustomSchema = {
                ...existingSchemas[existingIndex],
                updatedAt: new Date().toISOString(),
                topologyJson: currentTopologyJson,
            };
            const updatedList: SavedCustomSchema[] = [...existingSchemas];
            updatedList[existingIndex] = updatedSchema;

            this.customSchemas.set(updatedList);
            this.persistCustomSchemasToStorage();
            this.lastEventDescription.set(`Збережено зміни в схемі: ${updatedSchema.title}`);

            return updatedSchema;
        }

        const fallbackTitle: string = `Своя схема ${existingSchemas.length + 1}`;
        const finalTitle: string = trimmedTitle.length > 0 ? trimmedTitle : fallbackTitle;
        const createdSchema: SavedCustomSchema = {
            id: `custom-${Date.now()}`,
            title: finalTitle,
            updatedAt: new Date().toISOString(),
            topologyJson: currentTopologyJson,
        };

        this.customSchemas.set([createdSchema, ...existingSchemas]);
        this.persistCustomSchemasToStorage();
        this.activePresetId.set(createdSchema.id);
        this.lastEventDescription.set(`Збережено власну схему: ${createdSchema.title}`);

        return createdSchema;
    }

    public loadCustomSchema(schemaId: string): void {
        const matchedSchema: SavedCustomSchema | undefined = this.customSchemas().find(
            (schemaItem: SavedCustomSchema) => schemaItem.id === schemaId,
        );

        if (!matchedSchema) {
            return;
        }

        this.reset();
        this.isManualOverride.set(false);
        this.canvasState.importTopologyJson(matchedSchema.topologyJson);
        this.activePresetId.set(matchedSchema.id);
        this.compileModel();
        this.lastEventDescription.set(`Завантажено власну схему: ${matchedSchema.title}`);
    }

    public deleteCustomSchema(schemaId: string): void {
        const existingSchemas: SavedCustomSchema[] = this.customSchemas();
        const targetSchema: SavedCustomSchema | undefined = existingSchemas.find(
            (schemaItem: SavedCustomSchema) => schemaItem.id === schemaId,
        );

        if (!targetSchema) {
            return;
        }

        const remainingSchemas: SavedCustomSchema[] = existingSchemas.filter(
            (schemaItem: SavedCustomSchema) => schemaItem.id !== schemaId,
        );

        this.customSchemas.set(remainingSchemas);
        this.persistCustomSchemasToStorage();

        if (this.activePresetId() === schemaId) {
            this.activePresetId.set("");
        }

        this.lastEventDescription.set(`Видалено збережену схему: ${targetSchema.title}`);
    }

    public loadPreset(presetId: string): void {
        if (presetId.startsWith("custom-")) {
            this.loadCustomSchema(presetId);
            return;
        }

        const matchedPreset: PresetInfo | undefined = MODEL_PRESETS.find(
            (presetItem: PresetInfo) => presetItem.id === presetId,
        );

        if (!matchedPreset) {
            return;
        }

        this.reset();
        this.isManualOverride.set(false);
        this.activePresetId.set(presetId);

        const benchmarkData: BenchmarkTopologyData = matchedPreset.createFn();

        const visualNodes: VisualNode[] = benchmarkData.visualNodes.map(
            (nodeItem: BenchmarkTopologyData["visualNodes"][number]): VisualNode =>
                new VisualNode(
                    nodeItem.id,
                    nodeItem.modelId,
                    nodeItem.type,
                    nodeItem.name,
                    nodeItem.x,
                    nodeItem.y,
                    nodeItem.params,
                ),
        );

        const visualEdges: VisualEdge[] = benchmarkData.visualEdges.map(
            (edgeItem: BenchmarkTopologyData["visualEdges"][number]): VisualEdge => {
                const rawEdgeRecord: {
                    priority?: number;
                    inputEntitiesCount?: number;
                    outputEntitiesCount?: number;
                    mutateTypeId?: number;
                    blocking?: VisualRouteBlockingConfig;
                } = edgeItem;
                const createdEdge: VisualEdge = new VisualEdge(
                    edgeItem.id,
                    edgeItem.sourceNodeId,
                    edgeItem.targetNodeId,
                    edgeItem.sourcePortId,
                    edgeItem.targetPortId,
                    edgeItem.probability ?? 1.0,
                    rawEdgeRecord.priority ?? 1,
                    rawEdgeRecord.outputEntitiesCount ?? 1,
                    rawEdgeRecord.blocking,
                    rawEdgeRecord.inputEntitiesCount ?? 1,
                );

                if (rawEdgeRecord.mutateTypeId !== undefined) {
                    createdEdge.mutateTypeId = rawEdgeRecord.mutateTypeId;
                }

                return createdEdge;
            },
        );

        this.canvasState.canvasManager.setTopology(visualNodes, visualEdges);
        this.canvasState.nodesCount.set(visualNodes.length);
        this.canvasState.edgesCount.set(visualEdges.length);
        this.canvasState.notifyTopologyDataChanged();
        this.canvasState.canvasManager.fitToScreen();

        if (presetId === "lecture5") {
            this.duration.set(100000);
        } else if (presetId === "bank-drive-through") {
            this.duration.set(500);
        } else {
            this.duration.set(1000);
        }

        this.compileModel();
        this.lastEventDescription.set(`Пресет завантажено: ${matchedPreset.title}`);
    }

    public loadBenchmark(): void {
        this.loadPreset("lecture5");
    }

    public openReportModal(): void {
        if (this.model && this.model.elements.length > 0) {
            const previousReport: SimulationReport | null = this.lastReport();
            const preservedExecutionTimeMs: number =
                previousReport &&
                previousReport.actualModelTime === this.model.tcurr &&
                previousReport.totalEventsProcessed === this.model.totalEventsCount
                    ? previousReport.wallClockExecutionTimeMs
                    : 0;
            const generatedReport: SimulationReport = this.buildSimulationReport(
                this.getSafeDuration(),
                preservedExecutionTimeMs,
            );

            this.lastReport.set(generatedReport);
        }

        this.isReportModalOpen.set(true);
    }

    public closeReportModal(): void {
        this.isReportModalOpen.set(false);
    }

    public openActionLogModal(): void {
        this.syncActionLogSignal();
        this.isActionLogModalOpen.set(true);
    }

    public closeActionLogModal(): void {
        this.isActionLogModalOpen.set(false);
    }

    public clearActionLog(): void {
        this.actionLogBuffer = [];
        this.actionLogSequenceCounter = 0;
        this.actionLogEntries.set([]);
    }

    private recordActionLogEntry(payload: SimulationEventPayload): void {
        this.actionLogSequenceCounter += 1;

        const transactionLabel: string | null = payload.transaction
            ? `${payload.transaction.entityType} #${payload.transaction.id} (T${payload.transaction.typeId})`
            : null;

        const newEntry: SimulationActionLogEntry = {
            sequenceNumber: this.actionLogSequenceCounter,
            time: payload.time,
            eventType: payload.eventType,
            sourceName: payload.sourceElement.name,
            targetName: payload.targetElement ? payload.targetElement.name : null,
            transactionLabel,
        };

        this.actionLogBuffer.push(newEntry);

        if (this.actionLogBuffer.length > SimulationControllerService.MAX_ACTION_LOG_ENTRIES * 2) {
            this.actionLogBuffer = this.actionLogBuffer.slice(-SimulationControllerService.MAX_ACTION_LOG_ENTRIES);
        }

        if (this.mode() === "ANIMATED") {
            this.syncActionLogSignal();
        }
    }

    private syncActionLogSignal(): void {
        const recentEntries: SimulationActionLogEntry[] = this.actionLogBuffer.slice(
            -SimulationControllerService.MAX_ACTION_LOG_ENTRIES,
        );
        this.actionLogEntries.set(recentEntries);
    }
}
