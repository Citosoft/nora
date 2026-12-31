export interface ScrollActivityElementLike {
  readonly dataset: DOMStringMap;
  readonly clientHeight: number;
  readonly scrollHeight: number;
  readonly clientWidth: number;
  readonly scrollWidth: number;
  readonly classList?: {
    contains(token: string): boolean;
  };
}

export interface ScrollActivityDocumentLike {
  addEventListener(
    type: "scroll",
    listener: (event: Event) => void,
    options?: AddEventListenerOptions | boolean
  ): void;
  removeEventListener(
    type: "scroll",
    listener: (event: Event) => void,
    options?: EventListenerOptions | boolean
  ): void;
}

export interface ScrollActivityObserverOptions {
  idleMs?: number;
  setTimer?: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (handle: ReturnType<typeof setTimeout>) => void;
}
