import { Element } from "../elements/element.base";

export interface CalendarEvent {
    element: Element;
    time: number;
}

export class EventCalendar {
    private heap: CalendarEvent[] = [];
    private elementIndexMap: Map<number, number> = new Map<number, number>();
    public lastOperationComparisons: number = 0;

    public clear(): void {
        this.heap = [];
        this.elementIndexMap.clear();
        this.lastOperationComparisons = 0;
    }

    public get size(): number {
        return this.heap.length;
    }

    public peekMin(): CalendarEvent | null {
        if (this.heap.length === 0) {
            return null;
        }

        return this.heap[0];
    }

    public rebuild(elements: Element[]): void {
        this.heap = [];
        this.elementIndexMap.clear();
        this.lastOperationComparisons = 0;

        for (const element of elements) {
            if (element.tnext < Infinity) {
                this.insert(element, element.tnext);
            }
        }
    }

    public insert(element: Element, time: number): void {
        this.upsert(element, time);
    }

    public syncElement(element: Element): void {
        this.upsert(element, element.tnext);
    }

    public upsert(element: Element, time: number): void {
        if (!Number.isFinite(time) || time === Infinity) {
            this.remove(element.id);
            return;
        }

        const existingIndex: number | undefined = this.elementIndexMap.get(element.id);

        if (existingIndex !== undefined) {
            const previousTime: number = this.heap[existingIndex].time;
            this.heap[existingIndex].time = time;

            if (time < previousTime) {
                this.siftUp(existingIndex);
            } else if (time > previousTime) {
                this.siftDown(existingIndex);
            }

            return;
        }

        const event: CalendarEvent = { element, time };
        const insertedIndex: number = this.heap.length;
        this.heap.push(event);
        this.elementIndexMap.set(element.id, insertedIndex);
        this.siftUp(insertedIndex);
    }

    public remove(elementId: number): void {
        const targetIndex: number | undefined = this.elementIndexMap.get(elementId);

        if (targetIndex === undefined) {
            return;
        }

        this.elementIndexMap.delete(elementId);
        const lastEvent: CalendarEvent | undefined = this.heap.pop();

        if (!lastEvent || targetIndex >= this.heap.length) {
            return;
        }

        const removedTime: number = this.heap[targetIndex].time;
        this.heap[targetIndex] = lastEvent;
        this.elementIndexMap.set(lastEvent.element.id, targetIndex);

        if (lastEvent.time < removedTime) {
            this.siftUp(targetIndex);
        } else {
            this.siftDown(targetIndex);
        }
    }

    public extractMin(): CalendarEvent | null {
        if (this.heap.length === 0) {
            return null;
        }

        const minimumEvent: CalendarEvent = this.heap[0];
        this.elementIndexMap.delete(minimumEvent.element.id);

        const lastEvent: CalendarEvent = this.heap.pop()!;

        if (this.heap.length > 0) {
            this.heap[0] = lastEvent;
            this.elementIndexMap.set(lastEvent.element.id, 0);
            this.siftDown(0);
        }

        return minimumEvent;
    }

    private siftUp(index: number): void {
        let currentIndex: number = index;

        while (currentIndex > 0) {
            const parentIndex: number = Math.floor((currentIndex - 1) / 2);
            this.lastOperationComparisons++;

            if (this.heap[currentIndex].time < this.heap[parentIndex].time) {
                this.swap(currentIndex, parentIndex);
                currentIndex = parentIndex;
            } else {
                break;
            }
        }
    }

    private siftDown(index: number): void {
        let currentIndex: number = index;
        const heapLength: number = this.heap.length;

        while (true) {
            let smallestIndex: number = currentIndex;
            const leftChildIndex: number = 2 * currentIndex + 1;
            const rightChildIndex: number = 2 * currentIndex + 2;

            if (leftChildIndex < heapLength) {
                this.lastOperationComparisons++;

                if (this.heap[leftChildIndex].time < this.heap[smallestIndex].time) {
                    smallestIndex = leftChildIndex;
                }
            }

            if (rightChildIndex < heapLength) {
                this.lastOperationComparisons++;

                if (this.heap[rightChildIndex].time < this.heap[smallestIndex].time) {
                    smallestIndex = rightChildIndex;
                }
            }

            if (smallestIndex !== currentIndex) {
                this.swap(currentIndex, smallestIndex);
                currentIndex = smallestIndex;
            } else {
                break;
            }
        }
    }

    private swap(firstIndex: number, secondIndex: number): void {
        const firstEvent: CalendarEvent = this.heap[firstIndex];
        const secondEvent: CalendarEvent = this.heap[secondIndex];

        this.heap[firstIndex] = secondEvent;
        this.heap[secondIndex] = firstEvent;

        this.elementIndexMap.set(secondEvent.element.id, firstIndex);
        this.elementIndexMap.set(firstEvent.element.id, secondIndex);
    }
}
