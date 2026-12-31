export interface StartTaskTarget {
  path: string;
  title: string;
}

export interface UseStartTaskResult {
  startingTaskPath: string | null;
  startTask: (task: StartTaskTarget) => Promise<void>;
}
