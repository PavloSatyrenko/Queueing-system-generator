import { Injectable, OnDestroy, WritableSignal, signal } from "@angular/core";
import { Point } from "../cad-canvas/geometry/point";
import { CanvasManager, SelectionTarget } from "../cad-canvas/canvas-manager";
import { VisualNode } from "../cad-canvas/visual-elements/visual-node";
import { VisualEdge } from "../cad-canvas/visual-elements/visual-edge";
import { TopologySerializer, TopologyData } from "../cad-canvas/topology-serializer";

@Injectable({
    providedIn: "root",
})
export class CanvasStateService implements OnDestroy {
    private static nodeSequence: number = 0;

    public canvasManager: CanvasManager = new CanvasManager();

    public selectedTarget: WritableSignal<SelectionTarget> = signal<SelectionTarget>(null);
    public nodesCount: WritableSignal<number> = signal<number>(0);
    public edgesCount: WritableSignal<number> = signal<number>(0);
    public zoom: WritableSignal<number> = signal<number>(1.0);
    public edgeParamsRevision: WritableSignal<number> = signal<number>(0);
    public connectionWarning: WritableSignal<string> = signal<string>("");

    private warningTimeoutId: ReturnType<typeof setTimeout> | null = null;
    private readonly structureChangeListeners: (() => void)[] = [];

    public constructor() {
        this.canvasManager.setCallbacks({
            onSelectionChanged: (target: SelectionTarget): void => {
                this.selectedTarget.set(target);
            },
            onTopologyChanged: (): void => {
                this.clearConnectionWarning();
                this.nodesCount.set(this.canvasManager.nodes.length);
                this.edgesCount.set(this.canvasManager.edges.length);
                this.notifyTopologyDataChanged();
            },
            onStructureChanged: (): void => {
                this.notifyStructureChanged();
            },
            onConnectionRejected: (reasonMessage: string): void => {
                this.showConnectionWarning(reasonMessage);
            },
            onZoomChanged: (updatedZoom: number): void => {
                this.zoom.set(updatedZoom);
            },
        });
    }

    public registerStructureChangeListener(listener: () => void): void {
        this.structureChangeListeners.push(listener);
    }

    private notifyStructureChanged(): void {
        for (const listener of this.structureChangeListeners) {
            listener();
        }
    }

    public ngOnDestroy(): void {
        this.clearConnectionWarning();
    }

    public showConnectionWarning(messageText: string): void {
        this.clearConnectionWarning();
        this.connectionWarning.set(messageText);

        this.warningTimeoutId = setTimeout((): void => {
            this.warningTimeoutId = null;
            this.connectionWarning.set("");
        }, 4000);
    }

    public clearConnectionWarning(): void {
        if (this.warningTimeoutId !== null) {
            clearTimeout(this.warningTimeoutId);
            this.warningTimeoutId = null;
        }

        if (this.connectionWarning().length > 0) {
            this.connectionWarning.set("");
        }
    }

    public init(canvas: HTMLCanvasElement): void {
        this.canvasManager.init(canvas);

        this.zoom.set(this.canvasManager.zoom);
    }

    public notifyTopologyDataChanged(): void {
        this.edgeParamsRevision.update((currentRevision: number) => currentRevision + 1);
    }

    public addNodeAt(
        type: "Create" | "Queue" | "Process" | "Dispose",
        coordinateX: number,
        coordinateY: number,
    ): VisualNode {
        const defaultNamesMap: Record<string, string> = {
            Create: "Джерело",
            Queue: "Черга",
            Process: "Пристрій",
            Dispose: "Вихід",
        };

        const existingTypeCount: number =
            this.canvasManager.nodes.filter((visualNode: VisualNode) => visualNode.type === type).length + 1;
        const nodeName: string = `${defaultNamesMap[type]} ${existingTypeCount}`;
        const nodeId: string = `node-${type.toLowerCase()}-${Date.now()}-${++CanvasStateService.nodeSequence}`;

        const defaultParameters: Record<string, unknown> = {};

        if (type === "Create") {
            defaultParameters["distribution"] = "exp";
            defaultParameters["delayMean"] = 2.0;
            defaultParameters["delayDev"] = 0.0;
            defaultParameters["entityTypeLabel"] = "Job";
            defaultParameters["maxQuantity"] = 0;
            defaultParameters["routingStrategy"] = "PROBABILISTIC";
            defaultParameters["allRoutesBlockedPolicy"] = "DROP";
        } else if (type === "Queue") {
            defaultParameters["maxqueue"] = 5;
            defaultParameters["queueDiscipline"] = "FIFO";
            defaultParameters["initialQueueCount"] = 0;
        } else if (type === "Process") {
            defaultParameters["distribution"] = "exp";
            defaultParameters["delayMean"] = 1.0;
            defaultParameters["delayDev"] = 0.0;
            defaultParameters["channelsCount"] = 1;
            defaultParameters["routingStrategy"] = "PROBABILISTIC";
            defaultParameters["allRoutesBlockedPolicy"] = "BLOCK";
        }

        const createdNode: VisualNode = new VisualNode(
            nodeId,
            0,
            type,
            nodeName,
            coordinateX,
            coordinateY,
            defaultParameters,
        );

        this.canvasManager.addNode(createdNode);

        return createdNode;
    }

    public deleteSelected(): void {
        const currentSelection: SelectionTarget = this.selectedTarget();

        if (!currentSelection) {
            return;
        }

        if (currentSelection.type === "nodes") {
            this.canvasManager.removeSelectedNodes();
        } else if (currentSelection.type === "node") {
            const selectedNodesCount: number = this.canvasManager.getSelectedNodes().length;

            if (selectedNodesCount > 1) {
                this.canvasManager.removeSelectedNodes();
            } else {
                this.canvasManager.removeNode(currentSelection.node.id);
            }
        } else if (currentSelection.type === "edge") {
            this.canvasManager.removeEdge(currentSelection.edge.id);
        }
    }

    public clearAll(): void {
        this.canvasManager.nodes = [];
        this.canvasManager.edges = [];
        this.canvasManager.rebuildNodesMap();
        this.canvasManager.hoveredNode = null;
        this.canvasManager.hoveredEdge = null;
        this.canvasManager.hoveredPort = null;
        this.canvasManager.clearSelection();
        this.canvasManager.particles = [];
        this.nodesCount.set(0);
        this.edgesCount.set(0);
        this.notifyTopologyDataChanged();
    }

    public exportTopologyJson(): string {
        return TopologySerializer.exportToJson(this.canvasManager.nodes, this.canvasManager.edges);
    }

    public addNodeAtCenter(
        nodeType: "Create" | "Queue" | "Process" | "Dispose",
        offsetX: number = 0,
        offsetY: number = 0,
    ): VisualNode {
        const viewportCenterWorldPoint: Point = this.canvasManager.getViewportCenterWorldPoint();

        return this.addNodeAt(
            nodeType,
            viewportCenterWorldPoint.x - 65 + offsetX,
            viewportCenterWorldPoint.y - 40 + offsetY,
        );
    }

    public exportTopologyToFile(): void {
        const serializedTopologyJson: string = this.exportTopologyJson();
        const jsonBlob: Blob = new Blob([serializedTopologyJson], { type: "application/json" });
        const objectDownloadUrl: string = URL.createObjectURL(jsonBlob);

        const downloadAnchorElement: HTMLAnchorElement = document.createElement("a");
        downloadAnchorElement.href = objectDownloadUrl;
        downloadAnchorElement.download = `simnet_cad_topology_${Date.now()}.json`;
        downloadAnchorElement.click();

        setTimeout((): void => {
            URL.revokeObjectURL(objectDownloadUrl);
        }, 1000);
    }

    public triggerImportJsonDialog(onImportCompletedCallback?: () => void): void {
        const fileInputElement: HTMLInputElement = document.createElement("input");
        fileInputElement.type = "file";
        fileInputElement.accept = ".json";

        fileInputElement.onchange = (inputChangeEvent: Event): void => {
            const targetElement: HTMLInputElement = inputChangeEvent.target as HTMLInputElement;
            const selectedFile: File | undefined = targetElement.files?.[0];

            if (selectedFile) {
                const fileReader: FileReader = new FileReader();

                fileReader.onload = (fileLoadEvent: ProgressEvent<FileReader>): void => {
                    const loadedJsonContent: string = (fileLoadEvent.target?.result as string) || "";

                    try {
                        this.importTopologyJson(loadedJsonContent);

                        if (onImportCompletedCallback) {
                            onImportCompletedCallback();
                        }
                    } catch (importError: unknown) {
                        const errorMessage: string =
                            importError instanceof Error ? importError.message : "Невідома помилка";
                        alert(`Помилка імпорту топології: ${errorMessage}`);
                    }
                };

                fileReader.readAsText(selectedFile);
            }
        };

        fileInputElement.click();
    }

    public importTopologyJson(jsonString: string): void {
        const parsedTopology: TopologyData = TopologySerializer.importFromJson(jsonString);
        const importedNodes: VisualNode[] = parsedTopology.nodes.map(
            (nodeData: TopologyData["nodes"][number]): VisualNode =>
                new VisualNode(nodeData.id, 0, nodeData.type, nodeData.name, nodeData.x, nodeData.y, nodeData.params),
        );
        const importedEdges: VisualEdge[] = parsedTopology.edges.map(
            (edgeData: TopologyData["edges"][number]): VisualEdge => {
            const createdEdge: VisualEdge = new VisualEdge(
                edgeData.id,
                edgeData.sourceNodeId,
                edgeData.targetNodeId,
                edgeData.sourcePortId,
                edgeData.targetPortId,
                Number(edgeData.probability ?? 1.0),
                Number(edgeData.priority ?? 1),
                Number(edgeData.outputEntitiesCount ?? 1),
                undefined,
                Number(edgeData.inputEntitiesCount ?? 1),
            );

            if (
                edgeData.mutateTypeId !== undefined &&
                edgeData.mutateTypeId !== null &&
                Number.isFinite(Number(edgeData.mutateTypeId))
            ) {
                createdEdge.mutateTypeId = Number(edgeData.mutateTypeId);
            }

            if (edgeData.blocking) {
                createdEdge.blocking = { ...edgeData.blocking };
            }

            return createdEdge;
            },
        );

        const importedNodesMap: Map<string, VisualNode> = new Map<string, VisualNode>();

        for (const importedNode of importedNodes) {
            importedNodesMap.set(importedNode.id, importedNode);
        }

        const connectedQueueIds: Set<string> = new Set<string>();
        const validatedEdges: VisualEdge[] = [];

        for (const edgeItem of importedEdges) {
            const sourceNode: VisualNode | undefined = importedNodesMap.get(edgeItem.sourceNodeId);
            const targetNode: VisualNode | undefined = importedNodesMap.get(edgeItem.targetNodeId);

            if (sourceNode?.type === "Queue") {
                if (targetNode?.type !== "Process" || connectedQueueIds.has(sourceNode.id)) {
                    continue;
                }

                edgeItem.blocking = { mode: "NONE" };
                connectedQueueIds.add(sourceNode.id);
            }

            validatedEdges.push(edgeItem);
        }

        this.canvasManager.setTopology(importedNodes, validatedEdges);
        this.nodesCount.set(importedNodes.length);
        this.edgesCount.set(validatedEdges.length);
        this.notifyTopologyDataChanged();
        this.canvasManager.fitToScreen();
    }
}
