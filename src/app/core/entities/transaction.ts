export type QueueDiscipline = "FIFO" | "LIFO" | "PRIORITY";

export interface EntityTraceEntry {
    elementId: number;
    elementName: string;
    entryTime: number;
    serviceStartTime?: number;
    departureTime?: number;
}

export class Transaction {
    private static sequenceId = 0;

    public readonly id: number;
    public readonly createdAt: number;
    public entityType: string;
    public typeId: number;
    public initialTypeId: number;
    public priority: number;
    public history: EntityTraceEntry[] = [];

    public constructor(
        createdAt: number,
        entityType: string = "DefaultEntity",
        priority: number = 0,
        typeId: number = 1,
    ) {
        this.id = ++Transaction.sequenceId;
        this.createdAt = createdAt;
        this.entityType = entityType;
        this.priority = priority;
        this.typeId = typeId;
        this.initialTypeId = typeId;
    }

    public setTypeId(newTypeId: number): void {
        this.typeId = newTypeId;
    }

    public recordEntry(elementId: number, elementName: string, time: number): void {
        this.history.push({
            elementId,
            elementName,
            entryTime: time,
        });
    }

    public recordServiceStart(elementId: number, time: number): void {
        for (let i = this.history.length - 1; i >= 0; i--) {
            if (this.history[i].elementId === elementId) {
                this.history[i].serviceStartTime = time;
                break;
            }
        }
    }

    public recordDeparture(elementId: number, time: number): void {
        for (let i = this.history.length - 1; i >= 0; i--) {
            if (this.history[i].elementId === elementId) {
                this.history[i].departureTime = time;
                break;
            }
        }
    }

    public getTotalLifetime(currentTime: number): number {
        return currentTime - this.createdAt;
    }

    public static resetSequence(): void {
        Transaction.sequenceId = 0;
    }
}
