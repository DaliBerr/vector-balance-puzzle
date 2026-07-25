/// <reference lib="webworker" />
import { solvePuzzle } from "../lib/solver";
import type { SolverMessage, WorkerResponse } from "../lib/types";

const scope: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (event: MessageEvent<SolverMessage>) => {
  const message = event.data;
  if (message.type !== "solve") return;
  try {
    const result = solvePuzzle(message.puzzle, {
      mode: message.mode,
      maxSolutions: message.maxSolutions,
      timeoutMs: message.timeoutMs,
      onProgress: (nodesVisited, elapsedMs) => {
        const progress: WorkerResponse = { type: "progress", nodesVisited, elapsedMs };
        scope.postMessage(progress);
      },
    });
    scope.postMessage(result satisfies WorkerResponse);
  } catch (error) {
    const response: WorkerResponse = {
      type: "error",
      message: error instanceof Error ? error.message : "未知求解错误",
    };
    scope.postMessage(response);
  }
};
export {};
