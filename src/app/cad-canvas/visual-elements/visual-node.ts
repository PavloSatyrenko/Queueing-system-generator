import { Point, GeometryUtils } from "../geometry/point";
import { CANVAS_THEME, CanvasThemeConfig, NodeTypeThemeConfig } from "./canvas-theme";
import { Element } from "../../core/elements/element.base";
import { QueueElement } from "../../core/elements/queue.element";
import { Process } from "../../core/elements/process.element";
import { Create } from "../../core/elements/create.element";
import { Dispose } from "../../core/elements/dispose.element";

export interface VisualPort {
    id: string;
    type: "in" | "out";
    x: number;
    y: number;
    label?: string;
    nodeId: string;
}

export class VisualNode {
    public id: string;
    public modelId: number;
    public type: "Create" | "Queue" | "Process" | "Dispose";
    public name: string;
    public x: number;
    public y: number;
    public width: number;
    public height: number;

    public isSelected: boolean = false;
    public isHovered: boolean = false;

    public elementRef: Element | null = null;

    public params: Record<string, unknown> = {};

    public constructor(
        id: string,
        modelId: number,
        type: "Create" | "Queue" | "Process" | "Dispose",
        name: string,
        coordinateX: number,
        coordinateY: number,
        params: Record<string, unknown> = {},
    ) {
        this.id = id;
        this.modelId = modelId;
        this.type = type;
        this.name = name;
        this.x = coordinateX;
        this.y = coordinateY;
        this.params = params;
        this.width = this.calculateInitialWidth();
        this.height = this.calculateInitialHeight();
    }

    public calculateInitialWidth(): number {
        if (this.type === "Queue") {
            return 130;
        }

        if (this.type === "Process") {
            return 130;
        }

        if (this.type === "Dispose") {
            return 132;
        }

        if (this.type === "Create") {
            return 148;
        }

        return CANVAS_THEME.node.widthDefault;
    }

    public calculateInitialHeight(): number {
        if (this.type === "Dispose") {
            return 88;
        }

        if (this.type === "Queue") {
            return 96;
        }

        if (this.type === "Create") {
            return 84;
        }

        if (this.type === "Process") {
            const channelsCount: number = Math.max(1, Math.floor(Number(this.params["channelsCount"] || 1)));
            const isGrouped: boolean = Boolean(this.params["groupChannelsVisual"]) || channelsCount > 5;

            if (isGrouped || channelsCount === 1) {
                return 98;
            }

            if (channelsCount === 2) {
                return 128;
            }

            if (channelsCount === 3) {
                return 152;
            }

            if (channelsCount === 4) {
                return 176;
            }

            return 196;
        }

        return CANVAS_THEME.node.heightDefault;
    }

    public getPorts(): VisualPort[] {
        const portsList: VisualPort[] = [];

        if (this.type !== "Create") {
            portsList.push({
                id: "in-0",
                type: "in",
                x: this.x,
                y: this.y + this.height / 2,
                nodeId: this.id,
            });
        }

        if (this.type !== "Dispose") {
            portsList.push({
                id: "out-0",
                type: "out",
                x: this.x + this.width,
                y: this.y + this.height / 2,
                nodeId: this.id,
            });
        }

        return portsList;
    }

    public getPort(portId: string): VisualPort | undefined {
        const allPorts: VisualPort[] = this.getPorts();
        const exactMatch: VisualPort | undefined = allPorts.find((port: VisualPort): boolean => port.id === portId);

        if (exactMatch) {
            return exactMatch;
        }

        if (portId.startsWith("out-")) {
            return allPorts.find((port: VisualPort): boolean => port.type === "out");
        }

        if (portId.startsWith("in-")) {
            return allPorts.find((port: VisualPort): boolean => port.type === "in");
        }

        return undefined;
    }

    public findPortAt(targetPoint: Point, tolerance: number = 10): VisualPort | null {
        for (const port of this.getPorts()) {
            if (GeometryUtils.distance(targetPoint, { x: port.x, y: port.y }) <= tolerance) {
                return port;
            }
        }

        return null;
    }

    public containsPoint(targetPoint: Point): boolean {
        return GeometryUtils.isPointInRect(targetPoint, {
            x: this.x,
            y: this.y,
            width: this.width,
            height: this.height,
        });
    }

    public render(canvasContext: CanvasRenderingContext2D, hasUpstreamQueue: boolean = false): void {
        const themeConfig: CanvasThemeConfig = CANVAS_THEME;
        const typeStyle: NodeTypeThemeConfig = themeConfig.nodeTypes[this.type];

        canvasContext.save();

        canvasContext.fillStyle = themeConfig.node.bg;
        canvasContext.strokeStyle = this.isSelected
            ? themeConfig.node.borderSelected
            : this.isHovered
              ? themeConfig.node.borderHover
              : themeConfig.node.border;
        canvasContext.lineWidth = this.isSelected ? 2 : 1.5;

        this.roundRect(canvasContext, this.x, this.y, this.width, this.height, themeConfig.node.radius);
        canvasContext.fill();
        canvasContext.stroke();

        canvasContext.fillStyle = themeConfig.node.bgHeader;
        this.roundRect(canvasContext, this.x, this.y, this.width, themeConfig.node.headerHeight, [
            themeConfig.node.radius,
            themeConfig.node.radius,
            0,
            0,
        ]);
        canvasContext.fill();

        canvasContext.fillStyle = typeStyle.accent;
        canvasContext.fillRect(this.x, this.y + themeConfig.node.headerHeight - 2, this.width, 2);

        canvasContext.fillStyle = typeStyle.badgeBg;
        canvasContext.strokeStyle = typeStyle.accent;
        canvasContext.lineWidth = 1;
        this.roundRect(canvasContext, this.x + 6, this.y + 4, 15, 14, 2);
        canvasContext.fill();
        canvasContext.stroke();

        canvasContext.font = "bold 9px monospace";
        canvasContext.fillStyle = typeStyle.badgeText;
        canvasContext.textAlign = "center";
        canvasContext.fillText(typeStyle.icon, this.x + 13.5, this.y + 14);

        let rightBadgeText: string = "";
        let rightBadgeColor: string = "#6ea4de";

        if (this.type === "Process") {
            const channelsValue: number = Number(this.params["channelsCount"] || 1);
            rightBadgeText = `${channelsValue}K`;
            rightBadgeColor = "#6ea4de";
        } else if (this.type === "Queue") {
            const disciplineText: string = String(this.params["queueDiscipline"] || "FIFO");
            rightBadgeText = disciplineText.toUpperCase() === "PRIORITY" ? "PRIO" : disciplineText;
            rightBadgeColor = "#d6a656";
        }

        let badgeReservedWidth: number = 12;

        if (rightBadgeText.length > 0) {
            canvasContext.font = "bold 9px monospace";
            badgeReservedWidth = canvasContext.measureText(rightBadgeText).width + 16;
            canvasContext.fillStyle = rightBadgeColor;
            canvasContext.textAlign = "right";
            canvasContext.fillText(rightBadgeText, this.x + this.width - 8, this.y + 16);
        }

        // eslint-disable-next-line quotes
        canvasContext.font = '600 11.5px "Segoe UI", Roboto, sans-serif';
        canvasContext.fillStyle = themeConfig.node.textTitle;
        canvasContext.textAlign = "left";

        const maximumTitleWidth: number = Math.max(20, this.width - 30 - badgeReservedWidth);
        let displayName: string = this.name;

        if (canvasContext.measureText(displayName).width > maximumTitleWidth) {
            while (displayName.length > 0 && canvasContext.measureText(`${displayName}…`).width > maximumTitleWidth) {
                displayName = displayName.substring(0, displayName.length - 1);
            }

            displayName = `${displayName}…`;
        }

        canvasContext.fillText(displayName, this.x + 26, this.y + 16);

        if (this.type === "Process") {
            this.renderProcessDiagram(canvasContext, hasUpstreamQueue);
        } else if (this.type === "Queue") {
            this.renderQueueDiagram(canvasContext);
        } else if (this.type === "Create") {
            this.renderCreateDiagram(canvasContext);
        } else if (this.type === "Dispose") {
            this.renderDisposeDiagram(canvasContext);
        }

        this.renderPorts(canvasContext);

        canvasContext.restore();
    }

    private renderQueueDiagram(canvasContext: CanvasRenderingContext2D): void {
        const queueElement: QueueElement | null = this.elementRef instanceof QueueElement ? this.elementRef : null;
        const waitingQueueLength: number = queueElement
            ? queueElement.waitingQueue.length
            : Number(this.params["initialQueueCount"] || 0);

        const headerHeight: number = CANVAS_THEME.node.headerHeight;
        const footerHeight: number = 26;
        const centerY: number = this.y + headerHeight + (this.height - headerHeight - footerHeight - 4) / 2;

        const rawMaximumQueue: unknown = this.params["maxqueue"];
        const isUnboundedQueue: boolean =
            rawMaximumQueue === Infinity ||
            rawMaximumQueue === "Infinity" ||
            rawMaximumQueue === null ||
            rawMaximumQueue === undefined ||
            rawMaximumQueue === "";
        const parsedMaximumQueue: number = isUnboundedQueue
            ? Infinity
            : Math.max(1, Math.floor(Number(rawMaximumQueue) || 1));
        const effectiveMaximumQueue: number = Number.isFinite(parsedMaximumQueue) ? parsedMaximumQueue : Infinity;
        const slotsCount: number = Number.isFinite(effectiveMaximumQueue) ? Math.min(5, effectiveMaximumQueue) : 5;
        const baseSlotWidth: number = 14.4;
        const queueBoxWidth: number = slotsCount > 0 ? Math.round(slotsCount * baseSlotWidth) : 0;
        const queueBoxHeight: number = 28;
        const queueBoxLeftX: number = this.x + (this.width - queueBoxWidth) / 2;

        if (slotsCount > 0) {
            canvasContext.strokeStyle = "#5c626d";
            canvasContext.lineWidth = 1.4;
            canvasContext.beginPath();
            canvasContext.moveTo(this.x, centerY);
            canvasContext.lineTo(queueBoxLeftX, centerY);
            canvasContext.stroke();

            canvasContext.fillStyle = "#1d2025";
            canvasContext.fillRect(queueBoxLeftX, centerY - queueBoxHeight / 2, queueBoxWidth, queueBoxHeight);

            canvasContext.strokeStyle = this.isSelected ? "#d6a656" : "#787f8c";
            canvasContext.lineWidth = 1.6;
            canvasContext.beginPath();
            canvasContext.moveTo(queueBoxLeftX + queueBoxWidth, centerY - queueBoxHeight / 2);
            canvasContext.lineTo(queueBoxLeftX, centerY - queueBoxHeight / 2);
            canvasContext.lineTo(queueBoxLeftX, centerY + queueBoxHeight / 2);
            canvasContext.lineTo(queueBoxLeftX + queueBoxWidth, centerY + queueBoxHeight / 2);
            canvasContext.stroke();

            canvasContext.strokeStyle = "#31353d";
            canvasContext.lineWidth = 1.2;
            const slotWidth: number = queueBoxWidth / slotsCount;
            canvasContext.beginPath();

            for (let dividerIndex: number = 1; dividerIndex < slotsCount; dividerIndex++) {
                const dividerX: number = queueBoxLeftX + slotWidth * dividerIndex;
                canvasContext.moveTo(dividerX, centerY - queueBoxHeight / 2 + 1);
                canvasContext.lineTo(dividerX, centerY + queueBoxHeight / 2 - 1);
            }

            canvasContext.stroke();

            if (waitingQueueLength > 0) {
                const visibleTokensCount: number = Math.min(waitingQueueLength, slotsCount);

                for (let slotIndex: number = 0; slotIndex < visibleTokensCount; slotIndex++) {
                    const slotCenterX: number = queueBoxLeftX + queueBoxWidth - slotWidth * (slotIndex + 0.5);
                    canvasContext.beginPath();
                    canvasContext.arc(slotCenterX, centerY, 3.5, 0, Math.PI * 2);
                    canvasContext.fillStyle = "#bf8b3b";
                    canvasContext.fill();
                    canvasContext.strokeStyle = "#d6a656";
                    canvasContext.lineWidth = 1;
                    canvasContext.stroke();
                }

                if (waitingQueueLength > slotsCount) {
                    canvasContext.font = "bold 8.5px monospace";
                    canvasContext.fillStyle = "#d6a656";
                    canvasContext.textAlign = "left";
                    canvasContext.fillText(
                        `+${waitingQueueLength - slotsCount}`,
                        queueBoxLeftX + queueBoxWidth + 3,
                        centerY - 5,
                    );
                }
            }
        }

        const maximumQueueLabel: string | number = Number.isFinite(effectiveMaximumQueue) ? effectiveMaximumQueue : "∞";
        canvasContext.font = "9px monospace";
        canvasContext.fillStyle = "#787f8c";
        canvasContext.textAlign = "center";
        canvasContext.fillText(
            `max = ${maximumQueueLabel}`,
            this.x + this.width / 2,
            centerY + queueBoxHeight / 2 + 10,
        );

        canvasContext.strokeStyle = "#8a919e";
        canvasContext.lineWidth = 1.5;
        canvasContext.beginPath();
        canvasContext.moveTo(slotsCount > 0 ? queueBoxLeftX + queueBoxWidth : this.x, centerY);
        canvasContext.lineTo(this.x + this.width, centerY);
        canvasContext.stroke();

        const footerFirstLineY: number = this.y + this.height - 15;
        const footerSecondLineY: number = this.y + this.height - 4;
        canvasContext.font = "9px monospace";
        canvasContext.textAlign = "left";
        canvasContext.fillStyle = "#959ca8";
        canvasContext.fillText(`В черзі: ${waitingQueueLength}`, this.x + 8, footerFirstLineY);

        const droppedCount: number = (queueElement ? queueElement.failure : 0) || (this.elementRef?.failure ?? 0);

        if (droppedCount > 0) {
            canvasContext.fillStyle = "#d9736f";
            canvasContext.fillText(`Відмов: ${droppedCount}`, this.x + 8, footerSecondLineY);
        }
    }

    private formatDistributionLabel(defaultMean: number): string {
        const rawMeanValue: unknown = this.params["delayMean"];
        const numericMeanValue: number =
            rawMeanValue !== undefined && rawMeanValue !== null && rawMeanValue !== ""
                ? Number(rawMeanValue)
                : defaultMean;
        const meanValue: number = Number.isFinite(numericMeanValue) ? numericMeanValue : defaultMean;

        const rawDeviationValue: unknown = this.params["delayDev"];
        const numericDeviationValue: number =
            rawDeviationValue !== undefined && rawDeviationValue !== null && rawDeviationValue !== ""
                ? Number(rawDeviationValue)
                : 0;
        const deviationValue: number = Number.isFinite(numericDeviationValue) ? Math.max(0, numericDeviationValue) : 0;

        const distributionType: string = String(this.params["distribution"] || "exp");
        const rawErlangOrder: number = Number(this.params["erlangK"] ?? 1);
        const erlangOrder: number = Number.isFinite(rawErlangOrder) ? Math.max(1, Math.floor(rawErlangOrder)) : 1;

        if (distributionType === "unif" || distributionType === "norm" || distributionType === "lnorm") {
            return `${distributionType}(${meanValue}, ${deviationValue})`;
        }

        if (distributionType === "erlang") {
            return `erlang(${meanValue}, ${erlangOrder})`;
        }

        if (distributionType === "const") {
            return `${meanValue}`;
        }

        return `${distributionType}(${meanValue})`;
    }

    private renderProcessDiagram(canvasContext: CanvasRenderingContext2D, hasUpstreamQueue: boolean): void {
        const processorElement: Process | null = this.elementRef instanceof Process ? this.elementRef : null;
        const channelsCount: number = Math.max(1, Math.floor(Number(this.params["channelsCount"] || 1)));
        const busyCount: number = processorElement
            ? processorElement.state
            : Number(this.params["initialBusyChannelsCount"] || 0);
        const blockedCount: number = processorElement ? processorElement.blockedState : 0;

        const headerHeight: number = CANVAS_THEME.node.headerHeight;
        const footerHeight: number = 26;
        const centerY: number = this.y + headerHeight + (this.height - headerHeight - footerHeight - 8) / 2;
        const centerX: number = this.x + this.width / 2;

        const distributionLabel: string = this.formatDistributionLabel(1.0);
        const shouldGroupChannels: boolean = Boolean(this.params["groupChannelsVisual"]) || channelsCount > 5;

        if (channelsCount === 1) {
            const serverCircleRadius: number = 17;
            const inputLineEndX: number = hasUpstreamQueue
                ? centerX - serverCircleRadius
                : centerX - serverCircleRadius - 2;

            canvasContext.strokeStyle = "#8a919e";
            canvasContext.fillStyle = "#8a919e";
            canvasContext.lineWidth = 1.5;
            canvasContext.beginPath();
            canvasContext.moveTo(this.x, centerY);
            canvasContext.lineTo(inputLineEndX, centerY);
            canvasContext.stroke();

            if (!hasUpstreamQueue) {
                this.drawMiniArrowhead(canvasContext, inputLineEndX, centerY);
            }

            const isBlocked: boolean = blockedCount > 0;
            const isServing: boolean = busyCount > 0;

            canvasContext.beginPath();
            canvasContext.arc(centerX, centerY, serverCircleRadius, 0, Math.PI * 2);
            canvasContext.fillStyle = isBlocked
                ? "rgba(201, 179, 85, 0.25)"
                : isServing
                  ? "rgba(75, 148, 96, 0.25)"
                  : "#1f2227";
            canvasContext.fill();
            canvasContext.strokeStyle = isBlocked
                ? CANVAS_THEME.states.blocked
                : isServing
                  ? "#4b9460"
                  : this.isSelected
                    ? "#4e88c7"
                    : "#4b515c";
            canvasContext.lineWidth = isBlocked || isServing ? 2 : 1.5;
            canvasContext.stroke();

            // eslint-disable-next-line quotes
            canvasContext.font = 'bold 11px "Segoe UI", sans-serif';
            canvasContext.fillStyle = isBlocked ? "#e5cf6b" : isServing ? "#6ab87e" : "#cfd4dc";
            canvasContext.textAlign = "center";
            canvasContext.fillText(isBlocked ? "П1*" : "П1", centerX, centerY + 4);

            canvasContext.font = "8.5px monospace";
            canvasContext.fillStyle = "#959ca8";
            canvasContext.textAlign = "center";
            canvasContext.fillText(`t = ${distributionLabel}`, centerX, centerY + serverCircleRadius + 10);

            this.renderServerToOutputLines(canvasContext, centerX + serverCircleRadius, centerY);
        } else if (!shouldGroupChannels && channelsCount <= 5) {
            this.renderExpandedMultiChannelDiagram(
                canvasContext,
                processorElement,
                channelsCount,
                busyCount,
                distributionLabel,
                headerHeight,
                footerHeight,
                centerX,
                hasUpstreamQueue,
            );
        } else {
            const groupedCircleRadius: number = 17;
            const inputLineEndX: number = hasUpstreamQueue
                ? centerX - groupedCircleRadius
                : centerX - groupedCircleRadius - 2;

            canvasContext.strokeStyle = "#8a919e";
            canvasContext.fillStyle = "#8a919e";
            canvasContext.lineWidth = 1.5;
            canvasContext.beginPath();
            canvasContext.moveTo(this.x, centerY);
            canvasContext.lineTo(inputLineEndX, centerY);
            canvasContext.stroke();

            if (!hasUpstreamQueue) {
                this.drawMiniArrowhead(canvasContext, inputLineEndX, centerY);
            }

            const isBlocked: boolean = blockedCount > 0;
            const isServing: boolean = busyCount > 0;

            canvasContext.beginPath();
            canvasContext.arc(centerX, centerY, groupedCircleRadius, 0, Math.PI * 2);
            canvasContext.fillStyle =
                isBlocked && !isServing
                    ? "rgba(201, 179, 85, 0.25)"
                    : isServing
                      ? "rgba(75, 148, 96, 0.25)"
                      : "#1f2227";
            canvasContext.fill();
            canvasContext.strokeStyle = isBlocked ? CANVAS_THEME.states.blocked : isServing ? "#4b9460" : "#4b515c";
            canvasContext.lineWidth = isBlocked || isServing ? 1.8 : 1.5;
            canvasContext.stroke();

            canvasContext.font = "bold 10px monospace";
            canvasContext.fillStyle = isBlocked && !isServing ? "#e5cf6b" : isServing ? "#6ab87e" : "#cfd4dc";
            canvasContext.textAlign = "center";
            canvasContext.fillText(`m=${channelsCount}`, centerX, centerY + 3.5);

            canvasContext.font = "8px monospace";
            canvasContext.fillStyle = "#959ca8";
            canvasContext.textAlign = "center";
            canvasContext.fillText(`t = ${distributionLabel}`, centerX, centerY + groupedCircleRadius + 10);

            this.renderServerToOutputLines(canvasContext, centerX + groupedCircleRadius, centerY);
        }

        const footerFirstLineY: number = this.y + this.height - 15;
        const footerSecondLineY: number = this.y + this.height - 4;
        const servedCount: number = this.elementRef?.quantity ?? 0;

        canvasContext.font = "9px monospace";
        canvasContext.textAlign = "left";
        canvasContext.fillStyle = "#959ca8";
        canvasContext.fillText(`Обслуг: ${servedCount}`, this.x + 8, footerFirstLineY);

        if (blockedCount > 0) {
            canvasContext.fillStyle = "#e5cf6b";
            canvasContext.fillText(`Блок: ${blockedCount}/${channelsCount}`, this.x + 8, footerSecondLineY);
        } else {
            canvasContext.fillStyle = busyCount > 0 ? "#6ea4de" : "#959ca8";
            canvasContext.fillText(`Канал: ${busyCount}/${channelsCount}`, this.x + 8, footerSecondLineY);
        }
    }

    private renderExpandedMultiChannelDiagram(
        canvasContext: CanvasRenderingContext2D,
        processorElement: Process | null,
        channelsCount: number,
        busyCount: number,
        distributionLabel: string,
        headerHeight: number,
        footerHeight: number,
        centerX: number,
        hasUpstreamQueue: boolean,
    ): void {
        let channelRadius: number = 13;
        let verticalStep: number = 32;
        let labelFontSize: number = 10;

        if (channelsCount === 3) {
            channelRadius = 11;
            verticalStep = 26;
            labelFontSize = 9.5;
        } else if (channelsCount === 4) {
            channelRadius = 10;
            verticalStep = 24;
            labelFontSize = 9;
        } else if (channelsCount >= 5) {
            channelRadius = 9.5;
            verticalStep = 22;
            labelFontSize = 8.5;
        }

        const stackCenterY: number = this.y + headerHeight + (this.height - headerHeight - footerHeight - 12) / 2;
        const portCenterY: number = this.y + this.height / 2;
        const circleCentersY: number[] = [];

        for (let channelIndex: number = 0; channelIndex < channelsCount; channelIndex++) {
            circleCentersY.push(stackCenterY + (channelIndex - (channelsCount - 1) / 2) * verticalStep);
        }

        const firstCircleY: number = circleCentersY[0];
        const lastCircleY: number = circleCentersY[circleCentersY.length - 1];
        const inputSpineX: number = centerX - channelRadius - 10;
        const outputSpineX: number = centerX + channelRadius + 10;
        const channelBranchEndX: number = hasUpstreamQueue ? centerX - channelRadius : centerX - channelRadius - 2;

        canvasContext.strokeStyle = "#8a919e";
        canvasContext.fillStyle = "#8a919e";
        canvasContext.lineWidth = 1.3;
        canvasContext.beginPath();
        canvasContext.moveTo(this.x, portCenterY);
        canvasContext.lineTo(inputSpineX, portCenterY);
        canvasContext.moveTo(inputSpineX, Math.min(firstCircleY, portCenterY));
        canvasContext.lineTo(inputSpineX, Math.max(lastCircleY, portCenterY));

        for (const circleY of circleCentersY) {
            canvasContext.moveTo(inputSpineX, circleY);
            canvasContext.lineTo(channelBranchEndX, circleY);
        }

        canvasContext.stroke();

        if (!hasUpstreamQueue) {
            for (const circleY of circleCentersY) {
                this.drawMiniArrowhead(canvasContext, channelBranchEndX, circleY);
            }
        }

        const outputPorts: VisualPort[] = this.getPorts().filter((port: VisualPort): boolean => port.type === "out");

        canvasContext.strokeStyle = "#4b515c";
        canvasContext.lineWidth = 1.2;
        canvasContext.beginPath();

        for (const circleY of circleCentersY) {
            canvasContext.moveTo(centerX + channelRadius, circleY);
            canvasContext.lineTo(outputSpineX, circleY);
        }

        canvasContext.moveTo(outputSpineX, Math.min(firstCircleY, portCenterY));
        canvasContext.lineTo(outputSpineX, Math.max(lastCircleY, portCenterY));

        for (const outputPort of outputPorts) {
            canvasContext.moveTo(outputSpineX, portCenterY);
            canvasContext.lineTo(outputPort.x - 2, outputPort.y);
        }

        canvasContext.stroke();

        for (let channelIndex: number = 0; channelIndex < channelsCount; channelIndex++) {
            const circleY: number = circleCentersY[channelIndex];
            const channelState: number = processorElement
                ? (processorElement.channelStates[channelIndex] ?? 0)
                : busyCount >= channelIndex + 1
                  ? 1
                  : 0;
            const isBlockedChannel: boolean = channelState === 2;
            const isServingChannel: boolean = channelState === 1;

            canvasContext.beginPath();
            canvasContext.arc(centerX, circleY, channelRadius, 0, Math.PI * 2);
            canvasContext.fillStyle = isBlockedChannel
                ? "rgba(201, 179, 85, 0.25)"
                : isServingChannel
                  ? "rgba(75, 148, 96, 0.25)"
                  : "#1f2227";
            canvasContext.fill();
            canvasContext.strokeStyle = isBlockedChannel
                ? CANVAS_THEME.states.blocked
                : isServingChannel
                  ? "#4b9460"
                  : "#4b515c";
            canvasContext.lineWidth = isBlockedChannel || isServingChannel ? 1.8 : 1.5;
            canvasContext.stroke();

            canvasContext.font = `bold ${labelFontSize}px "Segoe UI", sans-serif`;
            canvasContext.fillStyle = isBlockedChannel ? "#e5cf6b" : isServingChannel ? "#6ab87e" : "#cfd4dc";
            canvasContext.textAlign = "center";
            canvasContext.fillText(
                isBlockedChannel ? `П${channelIndex + 1}*` : `П${channelIndex + 1}`,
                centerX,
                circleY + 3.2,
            );
        }

        canvasContext.font = "8px monospace";
        canvasContext.fillStyle = "#959ca8";
        canvasContext.textAlign = "center";
        canvasContext.fillText(`t = ${distributionLabel}`, centerX, lastCircleY + channelRadius + 10);
    }

    private drawMiniArrowhead(canvasContext: CanvasRenderingContext2D, tipX: number, tipY: number): void {
        canvasContext.beginPath();
        canvasContext.moveTo(tipX, tipY);
        canvasContext.lineTo(tipX - 5, tipY - 2.5);
        canvasContext.lineTo(tipX - 5, tipY + 2.5);
        canvasContext.closePath();
        canvasContext.fill();
    }

    private renderServerToOutputLines(canvasContext: CanvasRenderingContext2D, fromX: number, fromY: number): void {
        const outputPorts: VisualPort[] = this.getPorts().filter((port: VisualPort): boolean => port.type === "out");

        if (outputPorts.length === 0) {
            return;
        }

        canvasContext.strokeStyle = "#4b515c";
        canvasContext.lineWidth = 1.2;

        for (const outputPort of outputPorts) {
            canvasContext.beginPath();
            canvasContext.moveTo(fromX, fromY);
            canvasContext.lineTo(outputPort.x - 2, outputPort.y);
            canvasContext.stroke();
        }
    }

    private renderCreateDiagram(canvasContext: CanvasRenderingContext2D): void {
        const createElement: Create | null = this.elementRef instanceof Create ? this.elementRef : null;
        const isBlocked: boolean = createElement ? createElement.isBlocked : false;
        const headerHeight: number = CANVAS_THEME.node.headerHeight;
        const footerHeight: number = 14;
        const centerY: number = this.y + headerHeight + (this.height - headerHeight - footerHeight) / 2;

        const distributionLabel: string = this.formatDistributionLabel(2.0);
        const generatorCenterX: number = this.x + 26;
        const generatorCircleRadius: number = 13;

        canvasContext.beginPath();
        canvasContext.arc(generatorCenterX, centerY, generatorCircleRadius, 0, Math.PI * 2);
        canvasContext.fillStyle = isBlocked ? "rgba(201, 179, 85, 0.25)" : "rgba(75, 148, 96, 0.16)";
        canvasContext.fill();
        canvasContext.strokeStyle = isBlocked ? CANVAS_THEME.states.blocked : "#4b9460";
        canvasContext.lineWidth = 1.6;
        canvasContext.stroke();

        // eslint-disable-next-line quotes
        canvasContext.font = 'bold 13px Georgia, "Times New Roman", serif';
        canvasContext.fillStyle = isBlocked ? "#e5cf6b" : "#6ab87e";
        canvasContext.textAlign = "center";
        canvasContext.fillText("λ", generatorCenterX, centerY + 4.5);

        canvasContext.font = "8.5px monospace";
        canvasContext.fillStyle = "#cfd4dc";
        canvasContext.textAlign = "left";
        canvasContext.fillText(`t = ${distributionLabel}`, this.x + 44, centerY - 2);

        const emittedCount: number = this.elementRef?.quantity ?? 0;
        canvasContext.fillStyle = "#959ca8";
        canvasContext.fillText(`Випущ: ${emittedCount}`, this.x + 44, centerY + 10);

        this.renderServerToOutputLines(canvasContext, this.x + this.width - 18, centerY);

        const bottomLineY: number = this.y + this.height - 4;
        canvasContext.font = "9px monospace";
        canvasContext.textAlign = "left";
        canvasContext.fillStyle = isBlocked ? "#e5cf6b" : "#959ca8";
        canvasContext.fillText(isBlocked ? "Генератор [Блок]" : "Генератор", this.x + 8, bottomLineY);
    }

    private renderDisposeDiagram(canvasContext: CanvasRenderingContext2D): void {
        const headerHeight: number = CANVAS_THEME.node.headerHeight;
        const footerHeight: number = 26;
        const centerY: number = this.y + headerHeight + (this.height - headerHeight - footerHeight - 4) / 2;

        const disposeElement: Dispose | null = this.elementRef instanceof Dispose ? this.elementRef : null;
        const exitedCount: number = this.elementRef?.quantity ?? 0;
        const averageLifetimeLabel: string = disposeElement ? disposeElement.getAverageLifetime().toFixed(2) : "0.00";

        const sinkCenterX: number = this.x + this.width / 2;
        const sinkCircleRadius: number = 13;

        canvasContext.strokeStyle = "#8a919e";
        canvasContext.fillStyle = "#8a919e";
        canvasContext.lineWidth = 1.4;
        canvasContext.beginPath();
        canvasContext.moveTo(this.x, centerY);
        canvasContext.lineTo(sinkCenterX - sinkCircleRadius - 2, centerY);
        canvasContext.stroke();

        this.drawMiniArrowhead(canvasContext, sinkCenterX - sinkCircleRadius - 2, centerY);

        canvasContext.beginPath();
        canvasContext.arc(sinkCenterX, centerY, sinkCircleRadius, 0, Math.PI * 2);
        canvasContext.fillStyle = "rgba(189, 82, 78, 0.16)";
        canvasContext.fill();
        canvasContext.strokeStyle = "#bd524e";
        canvasContext.lineWidth = 1.6;
        canvasContext.stroke();

        canvasContext.strokeStyle = "#d9736f";
        canvasContext.lineWidth = 1.6;
        canvasContext.beginPath();
        canvasContext.moveTo(sinkCenterX - 4.5, centerY - 4.5);
        canvasContext.lineTo(sinkCenterX + 4.5, centerY + 4.5);
        canvasContext.moveTo(sinkCenterX + 4.5, centerY - 4.5);
        canvasContext.lineTo(sinkCenterX - 4.5, centerY + 4.5);
        canvasContext.stroke();

        const footerFirstLineY: number = this.y + this.height - 15;
        const footerSecondLineY: number = this.y + this.height - 4;
        canvasContext.font = "9px monospace";
        canvasContext.textAlign = "left";
        canvasContext.fillStyle = "#959ca8";
        canvasContext.fillText(`Вибуло: ${exitedCount}`, this.x + 8, footerFirstLineY);
        canvasContext.fillText(`t̄: ${averageLifetimeLabel} од. часу`, this.x + 8, footerSecondLineY);
    }

    private renderPorts(canvasContext: CanvasRenderingContext2D): void {
        const portsList: VisualPort[] = this.getPorts();
        const portRadius: number = CANVAS_THEME.port.radius;

        for (const port of portsList) {
            canvasContext.beginPath();
            canvasContext.arc(port.x, port.y, portRadius, 0, Math.PI * 2);
            canvasContext.fillStyle = port.type === "in" ? CANVAS_THEME.port.inputFill : CANVAS_THEME.port.outputFill;
            canvasContext.fill();
            canvasContext.lineWidth = 2;
            canvasContext.strokeStyle = CANVAS_THEME.port.border;
            canvasContext.stroke();

            if (port.label && port.type === "out") {
                // eslint-disable-next-line quotes
                canvasContext.font = '9px "Segoe UI", sans-serif';
                canvasContext.fillStyle = CANVAS_THEME.node.textSubtitle;
                canvasContext.textAlign = "right";
                canvasContext.fillText(port.label, port.x - 7, port.y + 3);
            }
        }
    }

    private roundRect(
        canvasContext: CanvasRenderingContext2D,
        originX: number,
        originY: number,
        rectWidth: number,
        rectHeight: number,
        cornerRadius: number | number[],
    ): void {
        let topLeftRadius: number = 0;
        let topRightRadius: number = 0;
        let bottomRightRadius: number = 0;
        let bottomLeftRadius: number = 0;

        if (typeof cornerRadius === "number") {
            topLeftRadius = cornerRadius;
            topRightRadius = cornerRadius;
            bottomRightRadius = cornerRadius;
            bottomLeftRadius = cornerRadius;
        } else if (Array.isArray(cornerRadius) && cornerRadius.length === 4) {
            [topLeftRadius, topRightRadius, bottomRightRadius, bottomLeftRadius] = cornerRadius;
        }

        canvasContext.beginPath();
        canvasContext.moveTo(originX + topLeftRadius, originY);
        canvasContext.lineTo(originX + rectWidth - topRightRadius, originY);
        canvasContext.quadraticCurveTo(originX + rectWidth, originY, originX + rectWidth, originY + topRightRadius);
        canvasContext.lineTo(originX + rectWidth, originY + rectHeight - bottomRightRadius);
        canvasContext.quadraticCurveTo(
            originX + rectWidth,
            originY + rectHeight,
            originX + rectWidth - bottomRightRadius,
            originY + rectHeight,
        );
        canvasContext.lineTo(originX + bottomLeftRadius, originY + rectHeight);
        canvasContext.quadraticCurveTo(originX, originY + rectHeight, originX, originY + rectHeight - bottomLeftRadius);
        canvasContext.lineTo(originX, originY + topLeftRadius);
        canvasContext.quadraticCurveTo(originX, originY, originX + topLeftRadius, originY);
        canvasContext.closePath();
    }
}
