import "@angular/compiler";
import { describe, it, expect } from "vitest";
import { App } from "./app";

describe("App", (): void => {
    it("should instantiate the App component", (): void => {
        const applicationInstance: App = new App();

        expect(applicationInstance).toBeTruthy();
    });
});
