import { describe, it, expect } from "vitest";
import { CANVAS_THEME } from "./canvas-theme";

describe("CANVAS_THEME", (): void => {
    it("should define theme colors and node metadata for all four simulation element types", (): void => {
        expect(CANVAS_THEME.background).toBe("#1c1e22");
        expect(CANVAS_THEME.nodeTypes.Create.icon).toBe("G");
        expect(CANVAS_THEME.nodeTypes.Queue.icon).toBe("Q");
        expect(CANVAS_THEME.nodeTypes.Process.icon).toBe("S");
        expect(CANVAS_THEME.nodeTypes.Dispose.icon).toBe("X");
        expect(CANVAS_THEME.port.radius).toBeGreaterThan(0);
        expect(CANVAS_THEME.cable.arrowSize).toBeGreaterThan(0);
    });
});
