import { Component, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { HotkeyService } from "../../services/hotkey.service";

@Component({
    selector: "app-hotkeys-modal",
    imports: [CommonModule],
    templateUrl: "./hotkeys-modal.component.html",
    styleUrl: "./hotkeys-modal.component.css"
})
export class HotkeysModalComponent {
    public readonly hotkeyService: HotkeyService = inject(HotkeyService);

    public onCloseModal(): void {
        this.hotkeyService.closeHelpModal();
    }
}
