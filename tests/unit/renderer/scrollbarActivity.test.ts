import assert from "node:assert/strict";
import { test } from "node:test";
import { attachScrollActivityObserver, SCROLL_ACTIVITY_IDLE_MS } from "@/components/app/logic/scrollbarActivity";
import type {
  ScrollActivityDocumentLike,
  ScrollActivityElementLike
} from "@/components/app/types/scrollbarActivity.types";

interface ScheduledTimer {
  id: number;
  delayMs: number;
  callback: () => void;
  cleared: boolean;
}

function createMockTimerHarness() {
  let nextId = 1;
  const timers = new Map<number, ScheduledTimer>();
  return {
    timers,
    setTimer: (callback: () => void, delayMs: number): ReturnType<typeof setTimeout> => {
      const id = nextId++;
      timers.set(id, { id, delayMs, callback, cleared: false });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (handle: ReturnType<typeof setTimeout>): void => {
      const id = handle as unknown as number;
      const entry = timers.get(id);
      if (entry) {
        entry.cleared = true;
        timers.delete(id);
      }
    },
    fireAll: (): void => {
      for (const entry of [...timers.values()]) {
        if (!entry.cleared) {
          timers.delete(entry.id);
          entry.callback();
        }
      }
    }
  };
}

function createMockDocument() {
  let listener: ((event: Event) => void) | null = null;
  let capturedOptions: AddEventListenerOptions | boolean | undefined;
  let removed = false;

  const doc: ScrollActivityDocumentLike = {
    addEventListener(_type, fn, options) {
      listener = fn;
      capturedOptions = options;
      removed = false;
    },
    removeEventListener(_type, fn) {
      if (listener === fn) {
        listener = null;
        removed = true;
      }
    }
  };

  return {
    doc,
    dispatchScroll: (target: unknown): void => {
      listener?.({ target } as unknown as Event);
    },
    getCapturedOptions: () => capturedOptions,
    isRemoved: () => removed
  };
}

function createMockScrollableElement(overrides: Partial<ScrollActivityElementLike> = {}): ScrollActivityElementLike {
  return {
    dataset: {} as DOMStringMap,
    clientHeight: 200,
    scrollHeight: 600,
    clientWidth: 300,
    scrollWidth: 300,
    classList: { contains: () => false },
    ...overrides
  };
}

test("attachScrollActivityObserver marks scrollable elements while scrolling and clears after idle", () => {
  const mockDoc = createMockDocument();
  const clock = createMockTimerHarness();
  const element = createMockScrollableElement();

  const detach = attachScrollActivityObserver(mockDoc.doc, {
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer
  });

  assert.deepEqual(mockDoc.getCapturedOptions(), { capture: true, passive: true });

  mockDoc.dispatchScroll(element);
  assert.equal(element.dataset.scrolling, "true");
  assert.equal(clock.timers.size, 1);
  assert.equal([...clock.timers.values()][0]?.delayMs, SCROLL_ACTIVITY_IDLE_MS);

  // Subsequent scroll resets the idle timer rather than stacking timers.
  const firstTimerId = [...clock.timers.keys()][0];
  mockDoc.dispatchScroll(element);
  assert.equal(element.dataset.scrolling, "true");
  assert.equal(clock.timers.size, 1);
  assert.notEqual([...clock.timers.keys()][0], firstTimerId);

  clock.fireAll();
  assert.equal(element.dataset.scrolling, undefined);

  detach();
  assert.equal(mockDoc.isRemoved(), true);
});

test("attachScrollActivityObserver tracks horizontal and multiple independent containers", () => {
  const mockDoc = createMockDocument();
  const clock = createMockTimerHarness();
  const vertical = createMockScrollableElement();
  const horizontal = createMockScrollableElement({
    clientHeight: 100,
    scrollHeight: 100,
    clientWidth: 200,
    scrollWidth: 500
  });

  const detach = attachScrollActivityObserver(mockDoc.doc, {
    idleMs: 500,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer
  });

  mockDoc.dispatchScroll(vertical);
  mockDoc.dispatchScroll(horizontal);

  assert.equal(vertical.dataset.scrolling, "true");
  assert.equal(horizontal.dataset.scrolling, "true");
  assert.equal(clock.timers.size, 2);

  detach();
  assert.equal(vertical.dataset.scrolling, undefined);
  assert.equal(horizontal.dataset.scrolling, undefined);
  assert.equal(clock.timers.size, 0);
});

test("attachScrollActivityObserver ignores non-scrollable and scrollbar-none elements", () => {
  const mockDoc = createMockDocument();
  const clock = createMockTimerHarness();
  const nonOverflowing = createMockScrollableElement({
    clientHeight: 200,
    scrollHeight: 200,
    clientWidth: 300,
    scrollWidth: 300
  });
  const hiddenScrollbar = createMockScrollableElement({
    classList: { contains: (token) => token === "scrollbar-none" }
  });

  const detach = attachScrollActivityObserver(mockDoc.doc, {
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer
  });

  mockDoc.dispatchScroll(null);
  mockDoc.dispatchScroll(nonOverflowing);
  mockDoc.dispatchScroll(hiddenScrollbar);

  assert.equal(nonOverflowing.dataset.scrolling, undefined);
  assert.equal(hiddenScrollbar.dataset.scrolling, undefined);
  assert.equal(clock.timers.size, 0);

  detach();
});
