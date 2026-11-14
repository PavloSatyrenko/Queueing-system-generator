import { describe, it, expect } from "vitest";
import { EventCalendar, CalendarEvent } from "./event-calendar";
import { Create } from "../elements/create.element";
import { Element } from "../elements/element.base";

describe("EventCalendar", (): void => {
    it("should order inserted elements as a min-heap by next event time", (): void => {
        const eventCalendar: EventCalendar = new EventCalendar();
        const firstElement: Create = new Create("SourceA");
        const secondElement: Create = new Create("SourceB");
        const thirdElement: Create = new Create("SourceC");

        eventCalendar.insert(firstElement, 25);
        eventCalendar.insert(secondElement, 5);
        eventCalendar.insert(thirdElement, 12);

        expect(eventCalendar.size).toBe(3);
        expect(eventCalendar.peekMin()?.element.id).toBe(secondElement.id);

        const extractedFirst: CalendarEvent | null = eventCalendar.extractMin();
        const extractedSecond: CalendarEvent | null = eventCalendar.extractMin();
        const extractedThird: CalendarEvent | null = eventCalendar.extractMin();

        expect(extractedFirst?.time).toBe(5);
        expect(extractedSecond?.time).toBe(12);
        expect(extractedThird?.time).toBe(25);
        expect(eventCalendar.size).toBe(0);
        expect(eventCalendar.extractMin()).toBeNull();
    });

    it("should update element priority in place and remove elements with Infinity tnext", (): void => {
        const eventCalendar: EventCalendar = new EventCalendar();
        const firstElement: Create = new Create("SourceOne");
        const secondElement: Create = new Create("SourceTwo");

        firstElement.tnext = 30;
        secondElement.tnext = 15;

        const registeredElements: Element[] = [firstElement, secondElement];

        eventCalendar.rebuild(registeredElements);

        expect(eventCalendar.peekMin()?.element.id).toBe(secondElement.id);

        firstElement.tnext = 4;
        eventCalendar.syncElement(firstElement);

        expect(eventCalendar.peekMin()?.element.id).toBe(firstElement.id);
        expect(eventCalendar.lastOperationComparisons).toBeGreaterThanOrEqual(0);

        firstElement.tnext = Infinity;
        eventCalendar.syncElement(firstElement);

        expect(eventCalendar.size).toBe(1);
        expect(eventCalendar.peekMin()?.element.id).toBe(secondElement.id);

        eventCalendar.clear();

        expect(eventCalendar.size).toBe(0);
        expect(eventCalendar.peekMin()).toBeNull();
    });
});
