import { Point, GeometryUtils } from "../geometry/point";
import { CANVAS_THEME } from "./canvas-theme";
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
        x: number,
        y: number,
        params: Record<string, unknown> = {},
    ) {
        this.id = id;
        this.modelId = modelId;
        this.type = type;
        this.name = name;
        this.x = x;
        this.y = y;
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
        const ports: VisualPort[] = [];

        if (this.type !== "Create") {
            ports.push({
                id: "in-0",
                type: "in",
                x: this.x,
                y: this.y + this.height / 2,
                nodeId: this.id,
            });
        }

        if (this.type !== "Dispose") {
            ports.push({
                id: "out-0",
                type: "out",
                x: this.x + this.width,
                y: this.y + this.height / 2,
                nodeId: this.id,
            });
        }

        return ports;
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

    public findPortAt(point: Point, tolerance: number = 10): VisualPort | null {
        for (const port of this.getPorts()) {
            if (GeometryUtils.distance(point, { x: port.x, y: port.y }) <= tolerance) {
                return port;
            }
        }
        return null;
    }

    public containsPoint(p: Point): boolean {
        return GeometryUtils.isPointInRect(p, {
            x: this.x,
            y: this.y,
            width: this.width,
            height: this.height,
        });
    }

    public render(ctx: CanvasRenderingContext2D, hasUpstreamQueue: boolean = false): void {
        const theme = CANVAS_THEME;
        const typeStyle = theme.nodeTypes[this.type];

        ctx.save();

        ctx.fillStyle = theme.node.bg;
        ctx.strokeStyle = this.isSelected
            ? theme.node.borderSelected
            : this.isHovered
              ? theme.node.borderHover
              : theme.node.border;
        ctx.lineWidth = this.isSelected ? 2 : 1.5;

        this.roundRect(ctx, this.x, this.y, this.width, this.height, theme.node.radius);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.node.bgHeader;
        this.roundRect(ctx, this.x, this.y, this.width, theme.node.headerHeight, [
            theme.node.radius,
            theme.node.radius,
            0,
            0,
        ]);
        ctx.fill();

        ctx.fillStyle = typeStyle.accent;
        ctx.fillRect(this.x, this.y + theme.node.headerHeight - 2, this.width, 2);

        ctx.fillStyle = typeStyle.badgeBg;
        ctx.strokeStyle = typeStyle.accent;
        ctx.lineWidth = 1;
        this.roundRect(ctx, this.x + 6, this.y + 4, 15, 14, 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = "bold 9px monospace";
        ctx.fillStyle = typeStyle.badgeText;
        ctx.textAlign = "center";
        ctx.fillText(typeStyle.icon, this.x + 13.5, this.y + 14);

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
            ctx.font = "bold 9px monospace";
            badgeReservedWidth = ctx.measureText(rightBadgeText).width + 16;
            ctx.fillStyle = rightBadgeColor;
            ctx.textAlign = "right";
            ctx.fillText(rightBadgeText, this.x + this.width - 8, this.y + 16);
        }

        ctx.font = '600 11.5px "Segoe UI", Roboto, sans-serif';
        ctx.fillStyle = theme.node.textTitle;
        ctx.textAlign = "left";
        const maxTitleW = Math.max(20, this.width - 30 - badgeReservedWidth);
        let displayName = this.name;
        if (ctx.measureText(displayName).width > maxTitleW) {
            while (displayName.length > 0 && ctx.measureText(displayName + "…").width > maxTitleW) {
                displayName = displayName.substring(0, displayName.length - 1);
            }
            displayName += "…";
        }
        ctx.fillText(displayName, this.x + 26, this.y + 16);

        if (this.type === "Process") {
            this.renderProcessDiagram(ctx, hasUpstreamQueue);
        } else if (this.type === "Queue") {
            this.renderQueueDiagram(ctx);
        } else if (this.type === "Create") {
            this.renderCreateDiagram(ctx);
        } else if (this.type === "Dispose") {
            this.renderDisposeDiagram(ctx);
        }

        this.renderPorts(ctx);

        ctx.restore();
    }

    private renderQueueDiagram(ctx: CanvasRenderingContext2D): void {
        const qElem = this.elementRef instanceof QueueElement ? this.elementRef : null;
        const qLen: number = qElem ? qElem.waitingQueue.length : Number(this.params["initialQueueCount"] || 0);

        const headerH = CANVAS_THEME.node.headerHeight;
        const footerH = 26;
        const yc = this.y + headerH + (this.height - headerH - footerH - 4) / 2;

        const rawMaxQ: unknown = this.params["maxqueue"];
        const isUnboundedQueue: boolean =
            rawMaxQ === Infinity ||
            rawMaxQ === "Infinity" ||
            rawMaxQ === null ||
            rawMaxQ === undefined ||
            rawMaxQ === "";
        const parsedMaxQueue: number = isUnboundedQueue ? Infinity : Math.max(1, Math.floor(Number(rawMaxQ) || 1));
        const effectiveMaxQueue: number = Number.isFinite(parsedMaxQueue) ? parsedMaxQueue : Infinity;
        const slotsCount: number = Number.isFinite(effectiveMaxQueue) ? Math.min(5, effectiveMaxQueue) : 5;
        const baseSlotWidth: number = 14.4;
        const wq: number = slotsCount > 0 ? Math.round(slotsCount * baseSlotWidth) : 0;
        const hq: number = 28;
        const xq: number = this.x + (this.width - wq) / 2;

        if (slotsCount > 0) {
            ctx.strokeStyle = "#5c626d";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(this.x, yc);
            ctx.lineTo(xq, yc);
            ctx.stroke();

            ctx.fillStyle = "#1d2025";
            ctx.fillRect(xq, yc - hq / 2, wq, hq);

            ctx.strokeStyle = this.isSelected ? "#d6a656" : "#787f8c";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(xq + wq, yc - hq / 2);
            ctx.lineTo(xq, yc - hq / 2);
            ctx.lineTo(xq, yc + hq / 2);
            ctx.lineTo(xq + wq, yc + hq / 2);
            ctx.stroke();

            ctx.strokeStyle = "#31353d";
            ctx.lineWidth = 1.2;
            const slotW: number = wq / slotsCount;
            ctx.beginPath();
            for (let i = 1; i < slotsCount; i++) {
                const xs = xq + slotW * i;
                ctx.moveTo(xs, yc - hq / 2 + 1);
                ctx.lineTo(xs, yc + hq / 2 - 1);
            }
            ctx.stroke();

            if (qLen > 0) {
                for (let s = 0; s < Math.min(qLen, slotsCount); s++) {
                    const slotXc = xq + wq - slotW * (s + 0.5);
                    ctx.beginPath();
                    ctx.arc(slotXc, yc, 3.5, 0, Math.PI * 2);
                    ctx.fillStyle = "#bf8b3b";
                    ctx.fill();
                    ctx.strokeStyle = "#d6a656";
                    ctx.lineWidth = 1;
                    ctx.stroke();
                }
                if (qLen > slotsCount) {
                    ctx.font = "bold 8.5px monospace";
                    ctx.fillStyle = "#d6a656";
                    ctx.textAlign = "left";
                    ctx.fillText(`+${qLen - slotsCount}`, xq + wq + 3, yc - 5);
                }
            }
        }

        const maxq: string | number = Number.isFinite(effectiveMaxQueue) ? effectiveMaxQueue : "∞";
        ctx.font = "9px monospace";
        ctx.fillStyle = "#787f8c";
        ctx.textAlign = "center";
        ctx.fillText(`max = ${maxq}`, this.x + this.width / 2, yc + hq / 2 + 10);

        ctx.strokeStyle = "#8a919e";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(slotsCount > 0 ? xq + wq : this.x, yc);
        ctx.lineTo(this.x + this.width, yc);
        ctx.stroke();

        const footerFirstLineY: number = this.y + this.height - 15;
        const footerSecondLineY: number = this.y + this.height - 4;
        ctx.font = "9px monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = "#959ca8";
        ctx.fillText(`В черзі: ${qLen}`, this.x + 8, footerFirstLineY);

        const drops = (qElem ? qElem.failure : 0) || (this.elementRef?.failure ?? 0);
        if (drops > 0) {
            ctx.fillStyle = "#d9736f";
            ctx.fillText(`Відмов: ${drops}`, this.x + 8, footerSecondLineY);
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

    private renderProcessDiagram(ctx: CanvasRenderingContext2D, hasUpstreamQueue: boolean): void {
        const proc = this.elementRef instanceof Process ? this.elementRef : null;
        const channels = Math.max(1, Math.floor(Number(this.params["channelsCount"] || 1)));
        const busyCount: number = proc ? proc.state : Number(this.params["initialBusyChannelsCount"] || 0);
        const blockedCount = proc ? proc.blockedState : 0;

        const headerH = CANVAS_THEME.node.headerHeight;
        const footerH = 26;
        const yc = this.y + headerH + (this.height - headerH - footerH - 8) / 2;
        const xs = this.x + this.width / 2;

        const distStr: string = this.formatDistributionLabel(1.0);

        const shouldGroupChannels: boolean = Boolean(this.params["groupChannelsVisual"]) || channels > 5;

        if (channels === 1) {
            const rs = 17;
            const inputLineEndX: number = hasUpstreamQueue ? xs - rs : xs - rs - 2;

            ctx.strokeStyle = "#8a919e";
            ctx.fillStyle = "#8a919e";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(this.x, yc);
            ctx.lineTo(inputLineEndX, yc);
            ctx.stroke();

            if (!hasUpstreamQueue) {
                this.drawMiniArrowhead(ctx, inputLineEndX, yc);
            }

            const isBlocked = blockedCount > 0;
            const isServing = busyCount > 0;
            ctx.beginPath();
            ctx.arc(xs, yc, rs, 0, Math.PI * 2);
            ctx.fillStyle = isBlocked ? "rgba(201, 179, 85, 0.25)" : isServing ? "rgba(75, 148, 96, 0.25)" : "#1f2227";
            ctx.fill();
            ctx.strokeStyle = isBlocked
                ? CANVAS_THEME.states.blocked
                : isServing
                  ? "#4b9460"
                  : this.isSelected
                    ? "#4e88c7"
                    : "#4b515c";
            ctx.lineWidth = isBlocked || isServing ? 2 : 1.5;
            ctx.stroke();

            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            ctx.fillStyle = isBlocked ? "#e5cf6b" : isServing ? "#6ab87e" : "#cfd4dc";
            ctx.textAlign = "center";
            ctx.fillText(isBlocked ? "П1*" : "П1", xs, yc + 4);

            ctx.font = "8.5px monospace";
            ctx.fillStyle = "#959ca8";
            ctx.textAlign = "center";
            ctx.fillText(`t = ${distStr}`, xs, yc + rs + 10);

            this.renderServerToOutputLines(ctx, xs + rs, yc);
        } else if (!shouldGroupChannels && channels <= 5) {
            this.renderExpandedMultiChannelDiagram(
                ctx,
                proc,
                channels,
                busyCount,
                distStr,
                headerH,
                footerH,
                xs,
                hasUpstreamQueue,
            );
        } else {
            const rs = 17;
            const inputLineEndX: number = hasUpstreamQueue ? xs - rs : xs - rs - 2;

            ctx.strokeStyle = "#8a919e";
            ctx.fillStyle = "#8a919e";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(this.x, yc);
            ctx.lineTo(inputLineEndX, yc);
            ctx.stroke();

            if (!hasUpstreamQueue) {
                this.drawMiniArrowhead(ctx, inputLineEndX, yc);
            }

            const isBlocked = blockedCount > 0;
            const isServing = busyCount > 0;
            ctx.beginPath();
            ctx.arc(xs, yc, rs, 0, Math.PI * 2);
            ctx.fillStyle =
                isBlocked && !isServing
                    ? "rgba(201, 179, 85, 0.25)"
                    : isServing
                      ? "rgba(75, 148, 96, 0.25)"
                      : "#1f2227";
            ctx.fill();
            ctx.strokeStyle = isBlocked ? CANVAS_THEME.states.blocked : isServing ? "#4b9460" : "#4b515c";
            ctx.lineWidth = isBlocked || isServing ? 1.8 : 1.5;
            ctx.stroke();

            ctx.font = "bold 10px monospace";
            ctx.fillStyle = isBlocked && !isServing ? "#e5cf6b" : isServing ? "#6ab87e" : "#cfd4dc";
            ctx.textAlign = "center";
            ctx.fillText(`m=${channels}`, xs, yc + 3.5);

            ctx.font = "8px monospace";
            ctx.fillStyle = "#959ca8";
            ctx.textAlign = "center";
            ctx.fillText(`t = ${distStr}`, xs, yc + rs + 10);

            this.renderServerToOutputLines(ctx, xs + rs, yc);
        }

        const footerFirstLineY: number = this.y + this.height - 15;
        const footerSecondLineY: number = this.y + this.height - 4;
        ctx.font = "9px monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = "#959ca8";
        const served = this.elementRef?.quantity ?? 0;
        ctx.fillText(`Обслуг: ${served}`, this.x + 8, footerFirstLineY);

        if (blockedCount > 0) {
            ctx.fillStyle = "#e5cf6b";
            ctx.fillText(`Блок: ${blockedCount}/${channels}`, this.x + 8, footerSecondLineY);
        } else {
            ctx.fillStyle = busyCount > 0 ? "#6ea4de" : "#959ca8";
            ctx.fillText(`Канал: ${busyCount}/${channels}`, this.x + 8, footerSecondLineY);
        }
    }

    private renderExpandedMultiChannelDiagram(
        ctx: CanvasRenderingContext2D,
        proc: Process | null,
        channels: number,
        busyCount: number,
        distStr: string,
        headerH: number,
        footerH: number,
        xs: number,
        hasUpstreamQueue: boolean,
    ): void {
        let channelRadius: number = 13;
        let verticalStep: number = 32;
        let labelFontSize: number = 10;

        if (channels === 3) {
            channelRadius = 11;
            verticalStep = 26;
            labelFontSize = 9.5;
        } else if (channels === 4) {
            channelRadius = 10;
            verticalStep = 24;
            labelFontSize = 9;
        } else if (channels >= 5) {
            channelRadius = 9.5;
            verticalStep = 22;
            labelFontSize = 8.5;
        }

        const stackCenterY: number = this.y + headerH + (this.height - headerH - footerH - 12) / 2;
        const portCenterY: number = this.y + this.height / 2;
        const circleCentersY: number[] = [];

        for (let channelIndex: number = 0; channelIndex < channels; channelIndex++) {
            circleCentersY.push(stackCenterY + (channelIndex - (channels - 1) / 2) * verticalStep);
        }

        const firstCircleY: number = circleCentersY[0];
        const lastCircleY: number = circleCentersY[circleCentersY.length - 1];
        const inputSpineX: number = xs - channelRadius - 10;
        const outputSpineX: number = xs + channelRadius + 10;

        const channelBranchEndX: number = hasUpstreamQueue ? xs - channelRadius : xs - channelRadius - 2;

        ctx.strokeStyle = "#8a919e";
        ctx.fillStyle = "#8a919e";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(this.x, portCenterY);
        ctx.lineTo(inputSpineX, portCenterY);
        ctx.moveTo(inputSpineX, Math.min(firstCircleY, portCenterY));
        ctx.lineTo(inputSpineX, Math.max(lastCircleY, portCenterY));

        for (const circleY of circleCentersY) {
            ctx.moveTo(inputSpineX, circleY);
            ctx.lineTo(channelBranchEndX, circleY);
        }

        ctx.stroke();

        if (!hasUpstreamQueue) {
            for (const circleY of circleCentersY) {
                this.drawMiniArrowhead(ctx, channelBranchEndX, circleY);
            }
        }

        const outPorts: VisualPort[] = this.getPorts().filter((port: VisualPort) => port.type === "out");

        ctx.strokeStyle = "#4b515c";
        ctx.lineWidth = 1.2;
        ctx.beginPath();

        for (const circleY of circleCentersY) {
            ctx.moveTo(xs + channelRadius, circleY);
            ctx.lineTo(outputSpineX, circleY);
        }

        ctx.moveTo(outputSpineX, Math.min(firstCircleY, portCenterY));
        ctx.lineTo(outputSpineX, Math.max(lastCircleY, portCenterY));

        for (const outPort of outPorts) {
            ctx.moveTo(outputSpineX, portCenterY);
            ctx.lineTo(outPort.x - 2, outPort.y);
        }

        ctx.stroke();

        for (let channelIndex: number = 0; channelIndex < channels; channelIndex++) {
            const circleY: number = circleCentersY[channelIndex];
            const channelState: number = proc
                ? (proc.channelStates[channelIndex] ?? 0)
                : busyCount >= channelIndex + 1
                  ? 1
                  : 0;
            const isBlockedChannel: boolean = channelState === 2;
            const isServingChannel: boolean = channelState === 1;

            ctx.beginPath();
            ctx.arc(xs, circleY, channelRadius, 0, Math.PI * 2);
            ctx.fillStyle = isBlockedChannel
                ? "rgba(201, 179, 85, 0.25)"
                : isServingChannel
                  ? "rgba(75, 148, 96, 0.25)"
                  : "#1f2227";
            ctx.fill();
            ctx.strokeStyle = isBlockedChannel ? CANVAS_THEME.states.blocked : isServingChannel ? "#4b9460" : "#4b515c";
            ctx.lineWidth = isBlockedChannel || isServingChannel ? 1.8 : 1.5;
            ctx.stroke();

            ctx.font = `bold ${labelFontSize}px "Segoe UI", sans-serif`;
            ctx.fillStyle = isBlockedChannel ? "#e5cf6b" : isServingChannel ? "#6ab87e" : "#cfd4dc";
            ctx.textAlign = "center";
            ctx.fillText(isBlockedChannel ? `П${channelIndex + 1}*` : `П${channelIndex + 1}`, xs, circleY + 3.2);
        }

        ctx.font = "8px monospace";
        ctx.fillStyle = "#959ca8";
        ctx.textAlign = "center";
        ctx.fillText(`t = ${distStr}`, xs, lastCircleY + channelRadius + 10);
    }

    private drawMiniArrowhead(ctx: CanvasRenderingContext2D, x: number, y: number): void {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 5, y - 2.5);
        ctx.lineTo(x - 5, y + 2.5);
        ctx.closePath();
        ctx.fill();
    }

    private renderServerToOutputLines(ctx: CanvasRenderingContext2D, fromX: number, fromY: number): void {
        const outPorts = this.getPorts().filter((port: VisualPort) => port.type === "out");

        if (outPorts.length === 0) {
            return;
        }

        ctx.strokeStyle = "#4b515c";
        ctx.lineWidth = 1.2;
        for (const port of outPorts) {
            ctx.beginPath();
            ctx.moveTo(fromX, fromY);
            ctx.lineTo(port.x - 2, port.y);
            ctx.stroke();
        }
    }

    private renderCreateDiagram(ctx: CanvasRenderingContext2D): void {
        const createElem = this.elementRef instanceof Create ? this.elementRef : null;
        const isBlocked = createElem ? createElem.isBlocked : false;
        const headerH = CANVAS_THEME.node.headerHeight;
        const footerH = 14;
        const yc = this.y + headerH + (this.height - headerH - footerH) / 2;

        const distLabel: string = this.formatDistributionLabel(2.0);

        const gx = this.x + 26;
        const gr = 13;
        ctx.beginPath();
        ctx.arc(gx, yc, gr, 0, Math.PI * 2);
        ctx.fillStyle = isBlocked ? "rgba(201, 179, 85, 0.25)" : "rgba(75, 148, 96, 0.16)";
        ctx.fill();
        ctx.strokeStyle = isBlocked ? CANVAS_THEME.states.blocked : "#4b9460";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.font = 'bold 13px Georgia, "Times New Roman", serif';
        ctx.fillStyle = isBlocked ? "#e5cf6b" : "#6ab87e";
        ctx.textAlign = "center";
        ctx.fillText("λ", gx, yc + 4.5);

        ctx.font = "8.5px monospace";
        ctx.fillStyle = "#cfd4dc";
        ctx.textAlign = "left";
        ctx.fillText(`t = ${distLabel}`, this.x + 44, yc - 2);

        const qty = this.elementRef?.quantity ?? 0;
        ctx.fillStyle = "#959ca8";
        ctx.fillText(`Випущ: ${qty}`, this.x + 44, yc + 10);

        this.renderServerToOutputLines(ctx, this.x + this.width - 18, yc);

        const bottomY = this.y + this.height - 4;
        ctx.font = "9px monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = isBlocked ? "#e5cf6b" : "#959ca8";
        ctx.fillText(isBlocked ? "Генератор [Блок]" : "Генератор", this.x + 8, bottomY);
    }

    private renderDisposeDiagram(ctx: CanvasRenderingContext2D): void {
        const headerH = CANVAS_THEME.node.headerHeight;
        const footerH = 26;
        const yc = this.y + headerH + (this.height - headerH - footerH - 4) / 2;

        const disp = this.elementRef instanceof Dispose ? this.elementRef : null;
        const qty = this.elementRef?.quantity ?? 0;
        const avgLife = disp ? disp.getAverageLifetime().toFixed(2) : "0.00";

        const sx = this.x + this.width / 2;
        const sr = 13;
        ctx.strokeStyle = "#8a919e";
        ctx.fillStyle = "#8a919e";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(this.x, yc);
        ctx.lineTo(sx - sr - 2, yc);
        ctx.stroke();

        this.drawMiniArrowhead(ctx, sx - sr - 2, yc);

        ctx.beginPath();
        ctx.arc(sx, yc, sr, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(189, 82, 78, 0.16)";
        ctx.fill();
        ctx.strokeStyle = "#bd524e";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.strokeStyle = "#d9736f";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx - 4.5, yc - 4.5);
        ctx.lineTo(sx + 4.5, yc + 4.5);
        ctx.moveTo(sx + 4.5, yc - 4.5);
        ctx.lineTo(sx - 4.5, yc + 4.5);
        ctx.stroke();

        const footerFirstLineY: number = this.y + this.height - 15;
        const footerSecondLineY: number = this.y + this.height - 4;
        ctx.font = "9px monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = "#959ca8";
        ctx.fillText(`Вибуло: ${qty}`, this.x + 8, footerFirstLineY);
        ctx.fillText(`t̄: ${avgLife} од. часу`, this.x + 8, footerSecondLineY);
    }

    private renderPorts(ctx: CanvasRenderingContext2D): void {
        const ports = this.getPorts();
        const r = CANVAS_THEME.port.radius;

        for (const port of ports) {
            ctx.beginPath();
            ctx.arc(port.x, port.y, r, 0, Math.PI * 2);
            ctx.fillStyle = port.type === "in" ? CANVAS_THEME.port.inputFill : CANVAS_THEME.port.outputFill;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = CANVAS_THEME.port.border;
            ctx.stroke();

            if (port.label && port.type === "out") {
                ctx.font = '9px "Segoe UI", sans-serif';
                ctx.fillStyle = CANVAS_THEME.node.textSubtitle;
                ctx.textAlign = "right";
                ctx.fillText(port.label, port.x - 7, port.y + 3);
            }
        }
    }

    private roundRect(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        radius: number | number[],
    ): void {
        let rTopLeft = 0;
        let rTopRight = 0;
        let rBottomRight = 0;
        let rBottomLeft = 0;

        if (typeof radius === "number") {
            rTopLeft = rTopRight = rBottomRight = rBottomLeft = radius;
        } else if (Array.isArray(radius) && radius.length === 4) {
            [rTopLeft, rTopRight, rBottomRight, rBottomLeft] = radius;
        }

        ctx.beginPath();
        ctx.moveTo(x + rTopLeft, y);
        ctx.lineTo(x + w - rTopRight, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rTopRight);
        ctx.lineTo(x + w, y + h - rBottomRight);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rBottomRight, y + h);
        ctx.lineTo(x + rBottomLeft, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rBottomLeft);
        ctx.lineTo(x, y + rTopLeft);
        ctx.quadraticCurveTo(x, y, x + rTopLeft, y);
        ctx.closePath();
    }
}
