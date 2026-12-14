import { Injectable, WritableSignal, inject, signal } from "@angular/core";
import { CanvasStateService } from "./canvas-state.service";
import { SimulationControllerService } from "./simulation-controller.service";

export interface HotkeyDescriptionItem {
    keysCombination: string;
    descriptionText: string;
}

export interface HotkeyCategoryGroup {
    categoryTitle: string;
    shortcutsList: HotkeyDescriptionItem[];
}

@Injectable({
    providedIn: "root",
})
export class HotkeyService {
    private readonly canvasStateService: CanvasStateService = inject(CanvasStateService);
    private readonly simulationControllerService: SimulationControllerService = inject(SimulationControllerService);

    public readonly isHelpModalOpen: WritableSignal<boolean> = signal<boolean>(false);

    public readonly hotkeyCategories: HotkeyCategoryGroup[] = [
        {
            categoryTitle: "Керування симуляцією",
            shortcutsList: [
                {
                    keysCombination: "Space",
                    descriptionText: "Запустити або призупинити моделювання",
                },
                {
                    keysCombination: ". / >",
                    descriptionText: "Виконати одну дискретну подію",
                },
                {
                    keysCombination: "R",
                    descriptionText: "Скинути модель у початковий стан (t = 0)",
                },
                {
                    keysCombination: "M",
                    descriptionText: "Відкрити / закрити результати та верифікацію",
                },
            ],
        },
        {
            categoryTitle: "Навігація по схемі",
            shortcutsList: [
                {
                    keysCombination: "F / Ctrl+0",
                    descriptionText: "Вписати всю схему у вікно",
                },
                {
                    keysCombination: "0",
                    descriptionText: "Скинути масштаб до 100%",
                },
                {
                    keysCombination: "+ / Ctrl++",
                    descriptionText: "Збільшити масштаб",
                },
                {
                    keysCombination: "- / Ctrl+-",
                    descriptionText: "Зменшити масштаб",
                },
                {
                    keysCombination: "ПКМ / Коліщатко + тягнути",
                    descriptionText: "Переміщення по полотну",
                },
            ],
        },
        {
            categoryTitle: "Редагування схеми",
            shortcutsList: [
                {
                    keysCombination: "ЛКМ + тягнути",
                    descriptionText: "Виділити кілька вузлів рамкою",
                },
                {
                    keysCombination: "Shift / Ctrl + Клік",
                    descriptionText: "Додати або зняти вузол із групового виділення",
                },
                {
                    keysCombination: "Ctrl+A",
                    descriptionText: "Виділити всі вузли на схемі",
                },
                {
                    keysCombination: "Delete / Backspace",
                    descriptionText: "Видалити вибрані вузли або зв'язок",
                },
                {
                    keysCombination: "Escape",
                    descriptionText: "Зняти виділення / скасувати дію / закрити вікно",
                },
                {
                    keysCombination: "Ctrl+S",
                    descriptionText: "Зберегти схему в JSON",
                },
                {
                    keysCombination: "Ctrl+O",
                    descriptionText: "Відкрити схему з JSON",
                },
            ],
        },
        {
            categoryTitle: "Швидке додавання елементів",
            shortcutsList: [
                {
                    keysCombination: "1 / C",
                    descriptionText: "Додати джерело заявок (Create)",
                },
                {
                    keysCombination: "2 / Q",
                    descriptionText: "Додати чергу (Queue)",
                },
                {
                    keysCombination: "3 / P",
                    descriptionText: "Додати пристрій обслуговування (Process)",
                },
                {
                    keysCombination: "4 / D",
                    descriptionText: "Додати вихід із системи (Dispose)",
                },
            ],
        },
        {
            categoryTitle: "Довідка (Help)",
            shortcutsList: [
                {
                    keysCombination: "? / Shift+/",
                    descriptionText: "Відкрити / закрити це вікно довідки гарячих клавіш",
                },
            ],
        },
    ];

    public toggleHelpModal(): void {
        this.isHelpModalOpen.set(!this.isHelpModalOpen());
    }

    public openHelpModal(): void {
        this.isHelpModalOpen.set(true);
    }

    public closeHelpModal(): void {
        this.isHelpModalOpen.set(false);
    }

    public handleKeyboardEvent(keyboardEvent: KeyboardEvent): boolean {
        const activeElement: Element | null = document.activeElement;
        const activeElementTagName: string = (activeElement?.tagName || "").toLowerCase();
        const isTextInputFocused: boolean =
            activeElementTagName === "input" ||
            activeElementTagName === "textarea" ||
            activeElementTagName === "select" ||
            (activeElement as HTMLElement)?.isContentEditable === true;

        if (isTextInputFocused) {
            if (this.isEscapeKey(keyboardEvent)) {
                (activeElement as HTMLElement)?.blur();
                return true;
            }

            return false;
        }

        if (this.isHelpModalOpen()) {
            if (this.isEscapeKey(keyboardEvent) || this.isHelpToggleKey(keyboardEvent)) {
                keyboardEvent.preventDefault();
                this.closeHelpModal();
                return true;
            }

            return false;
        }

        if (keyboardEvent.altKey) {
            return false;
        }

        const isControlOrMetaPressed: boolean = keyboardEvent.ctrlKey || keyboardEvent.metaKey;

        if (this.simulationControllerService.isReportModalOpen()) {
            const isCloseReportKey: boolean =
                this.isEscapeKey(keyboardEvent) ||
                (!isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "KeyM", ["m", "M"]));

            if (isCloseReportKey) {
                keyboardEvent.preventDefault();
                this.simulationControllerService.closeReportModal();
                return true;
            }

            return false;
        }

        if (this.simulationControllerService.isActionLogModalOpen()) {
            if (this.isEscapeKey(keyboardEvent)) {
                keyboardEvent.preventDefault();
                this.simulationControllerService.closeActionLogModal();
                return true;
            }

            return false;
        }

        if (this.isHelpToggleKey(keyboardEvent)) {
            keyboardEvent.preventDefault();
            this.toggleHelpModal();
            return true;
        }

        if (this.isEscapeKey(keyboardEvent)) {
            keyboardEvent.preventDefault();
            this.canvasStateService.canvasManager.clearSelection();
            return true;
        }

        if (
            this.isKeyMatched(keyboardEvent, "Delete", ["Delete"]) ||
            this.isKeyMatched(keyboardEvent, "Backspace", ["Backspace"])
        ) {
            keyboardEvent.preventDefault();
            this.canvasStateService.deleteSelected();
            return true;
        }

        if (!isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "Space", [" "])) {
            keyboardEvent.preventDefault();

            if (this.simulationControllerService.isRunning() && !this.simulationControllerService.isPaused()) {
                this.simulationControllerService.pause();
            } else {
                this.simulationControllerService.run();
            }

            return true;
        }

        if (this.isStepKey(keyboardEvent)) {
            keyboardEvent.preventDefault();
            this.simulationControllerService.step();
            return true;
        }

        if (!isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "KeyR", ["r", "R"])) {
            keyboardEvent.preventDefault();
            this.simulationControllerService.reset();
            return true;
        }

        if (!isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "KeyM", ["m", "M"])) {
            keyboardEvent.preventDefault();
            this.simulationControllerService.openReportModal();
            return true;
        }

        if (isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "KeyA", ["a", "A"])) {
            keyboardEvent.preventDefault();
            this.canvasStateService.canvasManager.selectAllNodes();
            return true;
        }

        if (isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "KeyS", ["s", "S"])) {
            keyboardEvent.preventDefault();
            this.canvasStateService.exportTopologyToFile();
            return true;
        }

        if (isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "KeyO", ["o", "O"])) {
            keyboardEvent.preventDefault();
            this.canvasStateService.triggerImportJsonDialog(() => {
                this.simulationControllerService.clearPresetSelection();
                this.simulationControllerService.reset();
            });
            return true;
        }

        if (
            (!isControlOrMetaPressed && this.isKeyMatched(keyboardEvent, "KeyF", ["f", "F"])) ||
            (isControlOrMetaPressed && this.isDigitKeyMatched(keyboardEvent, "Digit0", "Numpad0", "0"))
        ) {
            keyboardEvent.preventDefault();
            this.canvasStateService.canvasManager.fitToScreen();
            return true;
        }

        if (!isControlOrMetaPressed && this.isDigitKeyMatched(keyboardEvent, "Digit0", "Numpad0", "0")) {
            keyboardEvent.preventDefault();
            this.canvasStateService.canvasManager.resetView();
            return true;
        }

        if (this.isZoomInKey(keyboardEvent)) {
            keyboardEvent.preventDefault();
            this.canvasStateService.canvasManager.zoomAroundCenter(1.2);
            return true;
        }

        if (this.isZoomOutKey(keyboardEvent)) {
            keyboardEvent.preventDefault();
            this.canvasStateService.canvasManager.zoomAroundCenter(1 / 1.2);
            return true;
        }

        if (!isControlOrMetaPressed) {
            if (
                this.isDigitKeyMatched(keyboardEvent, "Digit1", "Numpad1", "1") ||
                this.isKeyMatched(keyboardEvent, "KeyC", ["c", "C"])
            ) {
                keyboardEvent.preventDefault();
                this.canvasStateService.addNodeAtCenter("Create");
                return true;
            }

            if (
                this.isDigitKeyMatched(keyboardEvent, "Digit2", "Numpad2", "2") ||
                this.isKeyMatched(keyboardEvent, "KeyQ", ["q", "Q"])
            ) {
                keyboardEvent.preventDefault();
                this.canvasStateService.addNodeAtCenter("Queue");
                return true;
            }

            if (
                this.isDigitKeyMatched(keyboardEvent, "Digit3", "Numpad3", "3") ||
                this.isKeyMatched(keyboardEvent, "KeyP", ["p", "P"])
            ) {
                keyboardEvent.preventDefault();
                this.canvasStateService.addNodeAtCenter("Process");
                return true;
            }

            if (
                this.isDigitKeyMatched(keyboardEvent, "Digit4", "Numpad4", "4") ||
                this.isKeyMatched(keyboardEvent, "KeyD", ["d", "D"])
            ) {
                keyboardEvent.preventDefault();
                this.canvasStateService.addNodeAtCenter("Dispose");
                return true;
            }
        }

        return false;
    }

    private isKeyMatched(keyboardEvent: KeyboardEvent, targetKeyCode: string, fallbackKeys: string[]): boolean {
        if (keyboardEvent.code !== "") {
            return keyboardEvent.code === targetKeyCode;
        }

        return fallbackKeys.includes(keyboardEvent.key);
    }

    private isDigitKeyMatched(
        keyboardEvent: KeyboardEvent,
        digitKeyCode: string,
        numpadKeyCode: string,
        fallbackDigitKey: string,
    ): boolean {
        if (keyboardEvent.shiftKey) {
            return false;
        }

        if (keyboardEvent.code !== "") {
            return keyboardEvent.code === digitKeyCode || keyboardEvent.code === numpadKeyCode;
        }

        return keyboardEvent.key === fallbackDigitKey;
    }

    private isEscapeKey(keyboardEvent: KeyboardEvent): boolean {
        return this.isKeyMatched(keyboardEvent, "Escape", ["Escape"]);
    }

    private isHelpToggleKey(keyboardEvent: KeyboardEvent): boolean {
        const isControlOrMetaPressed: boolean = keyboardEvent.ctrlKey || keyboardEvent.metaKey;

        if (isControlOrMetaPressed || keyboardEvent.altKey) {
            return false;
        }

        const isPhysicalQuestionKey: boolean = keyboardEvent.code === "Slash" && keyboardEvent.shiftKey;
        const isLayoutQuestionCharacter: boolean = keyboardEvent.key === "?";

        return isPhysicalQuestionKey || isLayoutQuestionCharacter;
    }

    private isStepKey(keyboardEvent: KeyboardEvent): boolean {
        const isControlOrMetaPressed: boolean = keyboardEvent.ctrlKey || keyboardEvent.metaKey;

        if (isControlOrMetaPressed || keyboardEvent.altKey) {
            return false;
        }

        if (keyboardEvent.code !== "") {
            if (keyboardEvent.code === "Period" || keyboardEvent.code === "NumpadDecimal") {
                return true;
            }

            return keyboardEvent.key === "." && !keyboardEvent.shiftKey;
        }

        return keyboardEvent.key === "." || keyboardEvent.key === ">";
    }

    private isZoomInKey(keyboardEvent: KeyboardEvent): boolean {
        if (keyboardEvent.code !== "") {
            return keyboardEvent.code === "Equal" || keyboardEvent.code === "NumpadAdd" || keyboardEvent.key === "+";
        }

        return keyboardEvent.key === "+" || keyboardEvent.key === "=";
    }

    private isZoomOutKey(keyboardEvent: KeyboardEvent): boolean {
        if (keyboardEvent.code !== "") {
            return (
                keyboardEvent.code === "Minus" || keyboardEvent.code === "NumpadSubtract" || keyboardEvent.key === "-"
            );
        }

        return keyboardEvent.key === "-" || keyboardEvent.key === "_";
    }
}
