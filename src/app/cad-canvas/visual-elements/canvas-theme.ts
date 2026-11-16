export interface NodeTypeThemeConfig {
    accent: string;
    badgeBg: string;
    badgeText: string;
    icon: string;
}

export interface CanvasThemeConfig {
    background: string;
    gridMinor: string;
    gridMajor: string;
    gridDots: string;
    gridLines: string;
    node: {
        bg: string;
        bgHeader: string;
        border: string;
        borderHover: string;
        borderSelected: string;
        shadowColor: string;
        textTitle: string;
        textSubtitle: string;
        radius: number;
        headerHeight: number;
        widthDefault: number;
        heightDefault: number;
    };
    nodeTypes: Record<"Create" | "Queue" | "Process" | "Dispose", NodeTypeThemeConfig>;
    states: {
        idle: string;
        serving: string;
        busyHeavy: string;
        blocked: string;
    };
    port: {
        radius: number;
        inputFill: string;
        outputFill: string;
        border: string;
        hoverRing: string;
    };
    cable: {
        defaultStroke: string;
        selectedStroke: string;
        activeStroke: string;
        draftingStroke: string;
        lineWidth: number;
        selectedLineWidth: number;
        arrowSize: number;
    };
    particle: {
        radius: number;
        fill: string;
        glowColor: string;
        glowBlur: number;
    };
}

export const CANVAS_THEME: CanvasThemeConfig = {
    background: "#1c1e22",
    gridMinor: "#22252b",
    gridMajor: "#2b2f37",
    gridDots: "#292d35",
    gridLines: "#323741",
    node: {
        bg: "#25282e",
        bgHeader: "#2c3038",
        border: "#3b4048",
        borderHover: "#6b7380",
        borderSelected: "#4e88c7",
        shadowColor: "transparent",
        textTitle: "#e2e5ea",
        textSubtitle: "#959ca8",
        radius: 4,
        headerHeight: 24,
        widthDefault: 220,
        heightDefault: 105,
    },
    nodeTypes: {
        Create: {
            accent: "#4b9460",
            badgeBg: "rgba(75, 148, 96, 0.16)",
            badgeText: "#6ab87e",
            icon: "G",
        },
        Queue: {
            accent: "#bf8b3b",
            badgeBg: "rgba(191, 139, 59, 0.16)",
            badgeText: "#d6a656",
            icon: "Q",
        },
        Process: {
            accent: "#4e88c7",
            badgeBg: "rgba(78, 136, 199, 0.16)",
            badgeText: "#6ea4de",
            icon: "S",
        },
        Dispose: {
            accent: "#bd524e",
            badgeBg: "rgba(189, 82, 78, 0.16)",
            badgeText: "#d9736f",
            icon: "X",
        },
    },
    states: {
        idle: "#4b9460",
        serving: "#bf8b3b",
        busyHeavy: "#bd524e",
        blocked: "#c9b355",
    },
    port: {
        radius: 5.5,
        inputFill: "#4e88c7",
        outputFill: "#4b9460",
        border: "#e2e5ea",
        hoverRing: "rgba(78, 136, 199, 0.45)",
    },
    cable: {
        defaultStroke: "#6e7582",
        selectedStroke: "#5893d4",
        activeStroke: "#4b9460",
        draftingStroke: "#bf8b3b",
        lineWidth: 2,
        selectedLineWidth: 2.8,
        arrowSize: 8,
    },
    particle: {
        radius: 4,
        fill: "#6ea4de",
        glowColor: "#1c1e22",
        glowBlur: 0,
    },
};
