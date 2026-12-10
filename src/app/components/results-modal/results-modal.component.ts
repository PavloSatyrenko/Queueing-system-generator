import {
    Component,
    inject,
    ElementRef,
    ViewChild,
    AfterViewInit,
    OnDestroy,
    effect
} from "@angular/core";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import {
    LECTURE_5_ANALYTICAL_RESULTS,
    AnalyticalReference
} from "../../core/benchmarks/lecture5.benchmark";
import { ElementStatRecord, SimulationReport, TimeSamplePoint } from "../../core/model/simulation-stats";

export interface VerificationRow {
    name: string;
    analytical: AnalyticalReference;
    simulated: ElementStatRecord | undefined;
    qErrorPct: number;
    uErrorPct: number;
    isWithinTolerance: boolean;
}

@Component({
    selector: "app-results-modal",
    imports: [],
    templateUrl: "./results-modal.component.html",
    styleUrl: "./results-modal.component.css"
})
export class ResultsModalComponent implements AfterViewInit, OnDestroy {
    private static readonly MAX_QUEUE_ERROR_PERCENT: number = 15;
    private static readonly MAX_UTILIZATION_ERROR_PERCENT: number = 10;

    public readonly simService: SimulationControllerService = inject(SimulationControllerService);

    @ViewChild("chartCanvas")
    public chartCanvasRef?: ElementRef<HTMLCanvasElement>;

    public activeTab: "VERIFICATION" | "ELEMENTS" | "CHARTS" = "VERIFICATION";
    public chartMetric: "QUEUE" | "UTILIZATION" = "QUEUE";

    private readonly analyticalResults: Record<string, AnalyticalReference> = LECTURE_5_ANALYTICAL_RESULTS;

    private wasModalOpen: boolean = false;
    private chartRenderTimerId: ReturnType<typeof setTimeout> | null = null;

    public constructor() {
        effect((): void => {
            const isOpen: boolean = this.simService.isReportModalOpen();
            this.simService.lastReport();

            if (isOpen && !this.wasModalOpen) {
                this.activeTab = this.hasVerificationMatches() ? "VERIFICATION" : "ELEMENTS";
            }

            this.wasModalOpen = isOpen;

            if (isOpen && this.activeTab === "CHARTS") {
                this.scheduleChartRender();
            }
        });
    }

    public ngAfterViewInit(): void {
        if (this.activeTab === "CHARTS") {
            this.renderChart();
        }
    }

    public ngOnDestroy(): void {
        this.clearChartRenderTimer();
    }

    private clearChartRenderTimer(): void {
        if (this.chartRenderTimerId !== null) {
            clearTimeout(this.chartRenderTimerId);
            this.chartRenderTimerId = null;
        }
    }

    private scheduleChartRender(): void {
        this.clearChartRenderTimer();

        this.chartRenderTimerId = setTimeout((): void => {
            this.chartRenderTimerId = null;
            this.renderChart();
        }, 50);
    }

    public onClose(): void {
        this.simService.closeReportModal();
    }

    public setTab(tab: "VERIFICATION" | "ELEMENTS" | "CHARTS"): void {
        this.activeTab = tab;

        if (tab === "CHARTS") {
            this.scheduleChartRender();
        }
    }

    public setChartMetric(metric: "QUEUE" | "UTILIZATION"): void {
        this.chartMetric = metric;
        this.renderChart();
    }

    public hasVerificationMatches(): boolean {
        return this.getVerificationData().some(
            (verificationRow: VerificationRow) => Boolean(verificationRow.simulated)
        );
    }

    public getVerificationData(): VerificationRow[] {
        const report: SimulationReport | null = this.simService.lastReport();

        if (!report) {
            return [];
        }

        const verificationRows: VerificationRow[] = [];

        for (const [benchmarkKey, analyticalRef] of Object.entries(this.analyticalResults)) {
            const matchedSimulatedElement: ElementStatRecord | undefined =
                report.elements.find(
                    (elementRecord: ElementStatRecord) =>
                        elementRecord.name.trim().toLowerCase() === benchmarkKey.trim().toLowerCase()
                ) ||
                report.elements.find((elementRecord: ElementStatRecord) =>
                    elementRecord.name.toLowerCase().includes(benchmarkKey.toLowerCase())
                );

            const queueBenchmarkKey: string = benchmarkKey.replace(/^SMO/i, "Queue");
            const matchedQueueElement: ElementStatRecord | undefined =
                report.elements.find(
                    (elementRecord: ElementStatRecord) =>
                        elementRecord.type === "Queue" &&
                        elementRecord.name.trim().toLowerCase() === queueBenchmarkKey.trim().toLowerCase()
                ) ||
                report.elements.find(
                    (elementRecord: ElementStatRecord) =>
                        elementRecord.type === "Queue" &&
                        elementRecord.name.toLowerCase().includes(queueBenchmarkKey.toLowerCase())
                );

            let queueErrorPercentage: number = 0;
            let utilizationErrorPercentage: number = 0;
            let combinedSimulatedRecord: ElementStatRecord | undefined = matchedSimulatedElement;

            if (matchedSimulatedElement) {
                const effectiveMeanQueue: number = matchedQueueElement
                    ? matchedQueueElement.meanQueue
                    : matchedSimulatedElement.meanQueue;

                combinedSimulatedRecord = {
                    ...matchedSimulatedElement,
                    meanQueue: effectiveMeanQueue
                };

                if (analyticalRef.expectedMeanQueue > 0.001) {
                    queueErrorPercentage =
                        (Math.abs(effectiveMeanQueue - analyticalRef.expectedMeanQueue) /
                            analyticalRef.expectedMeanQueue) *
                        100;
                } else {
                    queueErrorPercentage =
                        Math.abs(effectiveMeanQueue - analyticalRef.expectedMeanQueue) * 100;
                }

                if (analyticalRef.expectedUtilization > 0) {
                    utilizationErrorPercentage =
                        (Math.abs(matchedSimulatedElement.utilization - analyticalRef.expectedUtilization) /
                            analyticalRef.expectedUtilization) *
                        100;
                }
            }

            const isWithinTolerance: boolean =
                Boolean(combinedSimulatedRecord) &&
                report.actualModelTime > 0 &&
                queueErrorPercentage <= ResultsModalComponent.MAX_QUEUE_ERROR_PERCENT &&
                utilizationErrorPercentage <= ResultsModalComponent.MAX_UTILIZATION_ERROR_PERCENT;

            verificationRows.push({
                name: benchmarkKey,
                analytical: analyticalRef,
                simulated: combinedSimulatedRecord,
                qErrorPct: queueErrorPercentage,
                uErrorPct: utilizationErrorPercentage,
                isWithinTolerance
            });
        }

        return verificationRows;
    }

    private getChartSeriesElements(report: SimulationReport): ElementStatRecord[] {
        if (this.chartMetric === "UTILIZATION") {
            return report.elements.filter((elementRecord: ElementStatRecord) => elementRecord.type === "Process");
        }

        const elementsWithQueueMetrics: ElementStatRecord[] = report.elements.filter(
            (elementRecord: ElementStatRecord) => Boolean(elementRecord.hasQueueMetrics)
        );

        if (elementsWithQueueMetrics.length > 0) {
            return elementsWithQueueMetrics;
        }

        return report.elements.filter((elementRecord: ElementStatRecord) => elementRecord.type === "Process");
    }

    private truncateCanvasText(
        renderingContext: CanvasRenderingContext2D,
        text: string,
        maxWidth: number
    ): string {
        if (renderingContext.measureText(text).width <= maxWidth) {
            return text;
        }

        let trimmedText: string = text;

        while (trimmedText.length > 0 && renderingContext.measureText(`${trimmedText}…`).width > maxWidth) {
            trimmedText = trimmedText.substring(0, trimmedText.length - 1);
        }

        return `${trimmedText}…`;
    }

    public renderChart(): void {
        if (!this.chartCanvasRef) {
            return;
        }

        const canvasElement: HTMLCanvasElement = this.chartCanvasRef.nativeElement;
        const renderingContext: CanvasRenderingContext2D | null = canvasElement.getContext("2d");

        if (!renderingContext) {
            return;
        }

        const report: SimulationReport | null = this.simService.lastReport();

        if (!report || report.historySamples.length === 0) {
            return;
        }

        const devicePixelRatioValue: number = window.devicePixelRatio || 1;
        const boundingRect: DOMRect = canvasElement.getBoundingClientRect();
        const canvasWidth: number = Math.max(300, Math.round(boundingRect.width || canvasElement.clientWidth || 800));
        const canvasHeight: number = Math.max(200, Math.round(boundingRect.height || canvasElement.clientHeight || 320));

        canvasElement.width = canvasWidth * devicePixelRatioValue;
        canvasElement.height = canvasHeight * devicePixelRatioValue;

        renderingContext.resetTransform();
        renderingContext.scale(devicePixelRatioValue, devicePixelRatioValue);

        renderingContext.fillStyle = "#1f2227";
        renderingContext.fillRect(0, 0, canvasWidth, canvasHeight);

        const paddingLeft: number = 64;
        const paddingRight: number = 145;
        const paddingTop: number = 30;
        const paddingBottom: number = 42;

        const plotWidth: number = canvasWidth - paddingLeft - paddingRight;
        const plotHeight: number = canvasHeight - paddingTop - paddingBottom;

        const historySamples: TimeSamplePoint[] = report.historySamples;
        const maxTimeValue: number = Math.max(historySamples[historySamples.length - 1].time, 1);

        const seriesElements: ElementStatRecord[] = this.getChartSeriesElements(report);
        const seriesPalette: string[] = [
            "#5893d4",
            "#55a86b",
            "#d6a656",
            "#d9736f",
            "#a791cc",
            "#7fb3e6"
        ];

        let maxMetricValue: number = 0.1;

        for (const samplePoint of historySamples) {
            for (const seriesElement of seriesElements) {
                const metricValue: number =
                    this.chartMetric === "QUEUE"
                        ? samplePoint.queues[seriesElement.id] || 0
                        : samplePoint.utilizations[seriesElement.id] || 0;

                if (metricValue > maxMetricValue) {
                    maxMetricValue = metricValue;
                }
            }
        }

        maxMetricValue =
            this.chartMetric === "UTILIZATION" ? 1.0 : Math.ceil(maxMetricValue * 1.2 * 10) / 10;

        renderingContext.strokeStyle = "#343841";
        renderingContext.lineWidth = 1;
        renderingContext.fillStyle = "#959ca8";
        renderingContext.font = "10px monospace";

        const verticalGridSteps: number = 5;

        renderingContext.textAlign = "right";

        for (let stepIndex: number = 0; stepIndex <= verticalGridSteps; stepIndex++) {
            const coordinateY: number = paddingTop + plotHeight - (stepIndex / verticalGridSteps) * plotHeight;
            const labelValue: number = (stepIndex / verticalGridSteps) * maxMetricValue;

            renderingContext.beginPath();
            renderingContext.moveTo(paddingLeft, coordinateY);
            renderingContext.lineTo(paddingLeft + plotWidth, coordinateY);
            renderingContext.stroke();

            renderingContext.fillText(labelValue.toFixed(2), paddingLeft - 8, coordinateY + 3);
        }

        const horizontalGridSteps: number = 5;

        renderingContext.textAlign = "center";

        for (let stepIndex: number = 0; stepIndex <= horizontalGridSteps; stepIndex++) {
            const coordinateX: number = paddingLeft + (stepIndex / horizontalGridSteps) * plotWidth;
            const timeLabelValue: number = (stepIndex / horizontalGridSteps) * maxTimeValue;
            const formattedTimeLabel: string =
                maxTimeValue < 10 ? timeLabelValue.toFixed(2) : timeLabelValue.toFixed(0);

            renderingContext.beginPath();
            renderingContext.moveTo(coordinateX, paddingTop);
            renderingContext.lineTo(coordinateX, paddingTop + plotHeight);
            renderingContext.stroke();

            renderingContext.fillText(formattedTimeLabel, coordinateX, paddingTop + plotHeight + 16);
        }

        renderingContext.textAlign = "left";

        const maxLegendTextWidth: number = Math.max(40, paddingRight - 42);

        seriesElements.forEach((seriesElement: ElementStatRecord, seriesIndex: number): void => {
            const strokeColor: string = seriesPalette[seriesIndex % seriesPalette.length];
            renderingContext.strokeStyle = strokeColor;
            renderingContext.lineWidth = 2.5;
            renderingContext.beginPath();

            historySamples.forEach((samplePoint: TimeSamplePoint, sampleIndex: number): void => {
                const pointX: number = paddingLeft + (samplePoint.time / maxTimeValue) * plotWidth;
                const metricValue: number =
                    this.chartMetric === "QUEUE"
                        ? samplePoint.queues[seriesElement.id] || 0
                        : samplePoint.utilizations[seriesElement.id] || 0;
                const pointY: number = paddingTop + plotHeight - (metricValue / maxMetricValue) * plotHeight;

                if (sampleIndex === 0) {
                    renderingContext.moveTo(pointX, pointY);
                } else {
                    renderingContext.lineTo(pointX, pointY);
                }
            });

            renderingContext.stroke();

            const legendY: number = paddingTop + seriesIndex * 22;
            renderingContext.fillStyle = strokeColor;
            renderingContext.fillRect(paddingLeft + plotWidth + 14, legendY, 14, 4);

            renderingContext.fillStyle = "#e2e5ea";
            renderingContext.font = "11px sans-serif";
            const truncatedLabel: string = this.truncateCanvasText(
                renderingContext,
                seriesElement.name,
                maxLegendTextWidth
            );
            renderingContext.fillText(truncatedLabel, paddingLeft + plotWidth + 34, legendY + 6);
        });

        renderingContext.fillStyle = "#959ca8";
        renderingContext.font = "10px sans-serif";
        renderingContext.textAlign = "center";
        renderingContext.fillText("Час (t, од. часу)", paddingLeft + plotWidth / 2, canvasHeight - 8);

        renderingContext.save();
        renderingContext.translate(14, paddingTop + plotHeight / 2);
        renderingContext.rotate(-Math.PI / 2);
        renderingContext.textAlign = "center";
        renderingContext.fillText(
            this.chartMetric === "QUEUE" ? "Довжина черги L(t)" : "Завантаження \u03B7(t)",
            0,
            0
        );
        renderingContext.restore();
    }

    public objectKeys(targetObject: Record<string, unknown> | Record<number, number> | undefined): string[] {
        return targetObject ? Object.keys(targetObject) : [];
    }

    public exportReportJson(): void {
        const report: SimulationReport | null = this.simService.lastReport();

        if (!report) {
            return;
        }

        const reportBlob: Blob = new Blob([JSON.stringify(report, null, 2)], {
            type: "application/json"
        });
        const downloadUrl: string = URL.createObjectURL(reportBlob);
        const downloadLinkElement: HTMLAnchorElement = document.createElement("a");
        downloadLinkElement.href = downloadUrl;
        downloadLinkElement.download = `simulation_report_${Date.now()}.json`;
        downloadLinkElement.click();

        setTimeout((): void => {
            URL.revokeObjectURL(downloadUrl);
        }, 1000);
    }
}
