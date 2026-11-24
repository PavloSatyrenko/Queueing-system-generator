import { Component, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { CanvasStateService } from "../../services/canvas-state.service";
import { CANVAS_THEME } from "../../cad-canvas/visual-elements/canvas-theme";

export interface PaletteItem {
    type: "Create" | "Queue" | "Process" | "Dispose";
    title: string;
    subtitle: string;
    shortCode: string;
    accent: string;
    academicClass: string;
}

@Component({
    selector: "app-palette",
    imports: [CommonModule],
    templateUrl: "./palette.component.html",
    styleUrl: "./palette.component.css"
})
export class PaletteComponent {
    public readonly canvasState: CanvasStateService = inject(CanvasStateService);

    public readonly items: PaletteItem[] = [
        {
            type: "Create",
            title: "Джерело заявок",
            subtitle: "Генератор вхідного потоку",
            shortCode: "G",
            accent: CANVAS_THEME.nodeTypes.Create.accent,
            academicClass: "Create"
        },
        {
            type: "Queue",
            title: "Черга",
            subtitle: "Накопичувач очікування",
            shortCode: "Q",
            accent: CANVAS_THEME.nodeTypes.Queue.accent,
            academicClass: "Queue"
        },
        {
            type: "Process",
            title: "Пристрій (СМО)",
            subtitle: "Канал(и) обслуговування",
            shortCode: "S",
            accent: CANVAS_THEME.nodeTypes.Process.accent,
            academicClass: "Process"
        },
        {
            type: "Dispose",
            title: "Вихід",
            subtitle: "Термінальний стік заявок",
            shortCode: "X",
            accent: CANVAS_THEME.nodeTypes.Dispose.accent,
            academicClass: "Dispose"
        }
    ];

    public onDragStart(dragEvent: DragEvent, item: PaletteItem): void {
        if (dragEvent.dataTransfer) {
            dragEvent.dataTransfer.setData("text/plain", item.type);
            dragEvent.dataTransfer.effectAllowed = "copy";
        }
    }

    public onCardClick(item: PaletteItem): void {
        const jitterX: number = (Math.random() - 0.5) * 60;
        const jitterY: number = (Math.random() - 0.5) * 60;

        this.canvasState.addNodeAtCenter(item.type, jitterX, jitterY);
    }
}
