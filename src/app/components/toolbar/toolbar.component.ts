import { Component, inject } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { SimulationControllerService } from "../../services/simulation-controller.service";
import { CanvasStateService } from "../../services/canvas-state.service";
import { HotkeyService } from "../../services/hotkey.service";

@Component({
    selector: "app-toolbar",
    imports: [FormsModule],
    templateUrl: "./toolbar.component.html",
    styleUrl: "./toolbar.component.css",
})
export class ToolbarComponent {
    public readonly simService: SimulationControllerService = inject(SimulationControllerService);
    public readonly canvasState: CanvasStateService = inject(CanvasStateService);
    public readonly hotkeyService: HotkeyService = inject(HotkeyService);

    public isNamingSchema: boolean = false;
    public draftSchemaTitle: string = "";

    public onAlgorithmChange(algorithm: "LINEAR_SCAN" | "EVENT_CALENDAR"): void {
        this.simService.setSchedulingAlgorithm(algorithm, true);
    }

    public onDurationChange(rawDuration: unknown): void {
        this.simService.updateDuration(rawDuration as number | string | null | undefined);
    }

    public onSpeedChange(rawSpeed: unknown): void {
        this.simService.updateSpeed(rawSpeed as number | string | null | undefined);
    }

    public onRun(): void {
        this.simService.run();
    }

    public onFastRun(): void {
        this.simService.runFast();
    }

    public onPause(): void {
        this.simService.pause();
    }

    public onStep(): void {
        this.simService.step();
    }

    public onReset(): void {
        this.simService.reset();
    }

    public onSelectPreset(presetId: string): void {
        if (!presetId || presetId === "__new__") {
            this.onCreateNewSchema();
            return;
        }

        this.isNamingSchema = false;
        this.simService.loadPreset(presetId);
    }

    public onCreateNewSchema(): void {
        this.isNamingSchema = false;
        this.draftSchemaTitle = "";
        this.simService.createNewCustomSchema();
    }

    public onStartSaveSchema(): void {
        if (this.simService.isSavedCustomSchemaActive()) {
            this.simService.saveCurrentAsCustomSchema();
            return;
        }

        this.draftSchemaTitle = `Своя схема ${this.simService.customSchemas().length + 1}`;
        this.isNamingSchema = true;
    }

    public onConfirmSaveSchema(): void {
        this.simService.saveCurrentAsCustomSchema(this.draftSchemaTitle);
        this.isNamingSchema = false;
        this.draftSchemaTitle = "";
    }

    public onCancelSaveSchema(): void {
        this.isNamingSchema = false;
        this.draftSchemaTitle = "";
    }

    public onDeleteCurrentCustomSchema(): void {
        if (this.simService.isSavedCustomSchemaActive()) {
            this.simService.deleteCustomSchema(this.simService.activePresetId());
        }
    }

    public onZoomIn(): void {
        this.canvasState.canvasManager.zoomAroundCenter(1.2);
    }

    public onZoomOut(): void {
        this.canvasState.canvasManager.zoomAroundCenter(1 / 1.2);
    }

    public onFitScreen(): void {
        this.canvasState.canvasManager.fitToScreen();
    }

    public onClearCanvas(): void {
        if (confirm("Очистити всю топологію полотна?")) {
            this.canvasState.clearAll();
            this.simService.clearPresetSelection();
            this.simService.reset();
        }
    }

    public onExportJson(): void {
        this.canvasState.exportTopologyToFile();
    }

    public onImportJsonClick(): void {
        this.canvasState.triggerImportJsonDialog((): void => {
            this.simService.clearPresetSelection();
            this.simService.reset();
        });
    }

    public onViewResults(): void {
        this.simService.openReportModal();
    }

    public onOpenActionLog(): void {
        this.simService.openActionLogModal();
    }

    public onOpenHotkeysHelp(): void {
        this.hotkeyService.openHelpModal();
    }
}
