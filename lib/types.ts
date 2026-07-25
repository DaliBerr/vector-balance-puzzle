export type AxisCoordinate = -2 | -1 | 0 | 1 | 2;
export type TileValue = 1 | 2 | 3 | 4 | 5 | 6;
export type Coordinate = { x: AxisCoordinate; y: AxisCoordinate };
export type TileCounts = Record<TileValue, number>;
export type FixedPlacement = { position: Coordinate; value: TileValue };
export type PuzzleInput = {
  tileCounts: TileCounts;
  fillablePositions: Coordinate[];
  fixedPlacements?: FixedPlacement[];
};
export type Placement = { position: Coordinate; value: TileValue };
export type PuzzleSolution = {
  placements: Placement[];
  totalVector: { x: number; y: number };
};
export type CellState = "disabled" | "fillable" | "fixed";
export type CellConfig = { state: CellState; fixedValue?: TileValue };
export type SolveMode = "one" | "all" | "unique" | "verify";
export type SolverMessage =
  | {
      type: "solve";
      puzzle: PuzzleInput;
      mode: Exclude<SolveMode, "verify">;
      maxSolutions: number;
      timeoutMs: number;
    }
  | { type: "cancel" };
export type SolverProgressMessage = {
  type: "progress";
  nodesVisited: number;
  elapsedMs: number;
};
export type SolverDoneMessage = {
  type: "done";
  solutions: PuzzleSolution[];
  exhausted: boolean;
  stopReason: "exhausted" | "solution-limit" | "timeout";
  nodesVisited: number;
  elapsedMs: number;
  summary: string;
  detail: string;
};
export type SolverErrorMessage = { type: "error"; message: string };
export type WorkerResponse =
  | SolverProgressMessage
  | SolverDoneMessage
  | SolverErrorMessage;
