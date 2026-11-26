import { Component } from "@angular/core";
import { CommonModule } from "@angular/common";
import { ToolbarComponent } from "./components/toolbar/toolbar.component";
import { PaletteComponent } from "./components/palette/palette.component";
import { CanvasViewportComponent } from "./components/canvas-viewport/canvas-viewport.component";
import { InspectorComponent } from "./components/inspector/inspector.component";
import { ResultsModalComponent } from "./components/results-modal/results-modal.component";
import { HotkeysModalComponent } from "./components/hotkeys-modal/hotkeys-modal.component";
import { ActionLogModalComponent } from "./components/action-log-modal/action-log-modal.component";

@Component({
    selector: "app-root",
    imports: [
        CommonModule,
        ToolbarComponent,
        PaletteComponent,
        CanvasViewportComponent,
        InspectorComponent,
        ResultsModalComponent,
        HotkeysModalComponent,
        ActionLogModalComponent,
    ],
    templateUrl: "./app.html",
    styleUrl: "./app.css",
})
export class App {}
