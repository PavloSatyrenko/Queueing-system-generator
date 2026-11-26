import { Component, Signal, computed, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { SimulationEventPayload } from "../../core/elements/element.base";
import {
    SimulationActionLogEntry,
    SimulationControllerService
} from "../../services/simulation-controller.service";

@Component({
    selector: "app-action-log-modal",
    imports: [CommonModule],
    templateUrl: "./action-log-modal.component.html",
    styleUrl: "./action-log-modal.component.css"
})
export class ActionLogModalComponent {
    public readonly simService: SimulationControllerService = inject(SimulationControllerService);

    public readonly displayedEntries: Signal<SimulationActionLogEntry[]> = computed(
        (): SimulationActionLogEntry[] => {
            return [...this.simService.actionLogEntries()].reverse();
        }
    );

    public onCloseModal(): void {
        this.simService.closeActionLogModal();
    }

    public onClearLog(): void {
        this.simService.clearActionLog();
    }

    public getEventTypeLabel(eventType: SimulationEventPayload["eventType"]): string {
        if (eventType === "ARRIVAL") {
            return "Прибуття";
        }

        if (eventType === "START_SERVICE") {
            return "Початок обробки";
        }

        if (eventType === "COMPLETE_SERVICE") {
            return "Завершення";
        }

        if (eventType === "DEPARTURE") {
            return "Вихід";
        }

        if (eventType === "QUEUE_ENTER") {
            return "У чергу";
        }

        if (eventType === "JOCKEYING") {
            return "Перехід між чергами";
        }

        if (eventType === "GROUP_ACCUMULATE") {
            return "Групування на дузі";
        }

        if (eventType === "DROP") {
            return "Відмова";
        }

        if (eventType === "BLOCKED") {
            return "Блокування";
        }

        if (eventType === "UNBLOCKED") {
            return "Розблокування";
        }

        return eventType;
    }

    public getEventBadgeClass(eventType: SimulationEventPayload["eventType"]): string {
        if (eventType === "DROP" || eventType === "BLOCKED") {
            return "badge-danger";
        }

        if (eventType === "COMPLETE_SERVICE" || eventType === "UNBLOCKED") {
            return "badge-success";
        }

        if (eventType === "START_SERVICE" || eventType === "ARRIVAL") {
            return "badge-primary";
        }

        return "badge-neutral";
    }
}
