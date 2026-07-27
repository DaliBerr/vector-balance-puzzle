import type {
  Coordinate,
  PuzzleInput,
  PuzzleSolution,
  SolveMode,
  SolverDoneMessage,
  TileCounts,
  TileValue,
} from "./types";

const VALUES: TileValue[] = [1, 2, 3, 4, 5, 6];
const coordinateKey = ({ x, y }: Coordinate) => `${x},${y}`;

export function validatePuzzleInput(puzzle: PuzzleInput): string[] {
  const errors: string[] = [];
  const fillableKeys = new Set<string>();
  const fixedKeys = new Set<string>();

  for (const position of puzzle.fillablePositions) {
    if (!Number.isInteger(position.x) || !Number.isInteger(position.y) || position.x < -2 || position.x > 2 || position.y < -2 || position.y > 2) {
      errors.push("存在棋盘范围外的待填坐标");
      break;
    }
    const key = coordinateKey(position);
    if (fillableKeys.has(key)) {
      errors.push("待填格中存在重复坐标");
      break;
    }
    fillableKeys.add(key);
  }

  for (const placement of puzzle.fixedPlacements ?? []) {
    const { position, value } = placement;
    if (!Number.isInteger(position.x) || !Number.isInteger(position.y) || position.x < -2 || position.x > 2 || position.y < -2 || position.y > 2) {
      errors.push("存在棋盘范围外的固定坐标");
      break;
    }
    if (!VALUES.includes(value)) {
      errors.push("固定数字必须在 1 至 6 之间");
      break;
    }
    const key = coordinateKey(position);
    if (fixedKeys.has(key)) {
      errors.push("固定格中存在重复坐标");
      break;
    }
    if (fillableKeys.has(key)) {
      errors.push("固定格不能与待填格重叠");
      break;
    }
    fixedKeys.add(key);
  }

  let inventoryTotal = 0;
  for (const value of VALUES) {
    const count = puzzle.tileCounts[value];
    if (!Number.isInteger(count) || count < 0) errors.push(`数字 ${value} 的数量必须是非负整数`);
    else inventoryTotal += count;
  }
  if (inventoryTotal > puzzle.fillablePositions.length) {
    errors.push(`数字块共 ${inventoryTotal} 块，但只有 ${puzzle.fillablePositions.length} 个待填格`);
  }
  if (puzzle.fillablePositions.length === 0 && (puzzle.fixedPlacements?.length ?? 0) === 0) {
    errors.push("请至少启用一个格子");
  }
  return [...new Set(errors)];
}

export function calculateVector(
  puzzle: PuzzleInput,
  layout: Record<string, TileValue>,
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const fixed of puzzle.fixedPlacements ?? []) {
    x += fixed.value * fixed.position.x;
    y += fixed.value * fixed.position.y;
  }
  for (const position of puzzle.fillablePositions) {
    const value = layout[coordinateKey(position)];
    if (value) {
      x += value * position.x;
      y += value * position.y;
    }
  }
  return { x, y };
}

export function validateManualLayout(
  puzzle: PuzzleInput,
  layout: Record<string, TileValue>,
): { valid: boolean; remainingTiles: number; emptySlots: number; messages: string[] } {
  const messages = validatePuzzleInput(puzzle);
  const used: TileCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  let placedTotal = 0;
  for (const position of puzzle.fillablePositions) {
    const value = layout[coordinateKey(position)];
    if (value) {
      used[value] += 1;
      placedTotal += 1;
    }
  }
  const inventoryTotal = VALUES.reduce((sum, value) => sum + puzzle.tileCounts[value], 0);
  const remainingTiles = Math.max(0, inventoryTotal - placedTotal);
  const emptySlots = Math.max(0, puzzle.fillablePositions.length - placedTotal);
  if (remainingTiles > 0) messages.push(`还有 ${remainingTiles} 个数字块尚未放置`);
  if (placedTotal > inventoryTotal) messages.push(`已放置 ${placedTotal} 个数字块，超过库存 ${inventoryTotal} 块`);
  for (const value of VALUES) {
    if (used[value] !== puzzle.tileCounts[value]) {
      messages.push(`数字 ${value} 已使用 ${used[value]} 块，应使用 ${puzzle.tileCounts[value]} 块`);
    }
  }
  const vector = calculateVector(puzzle, layout);
  if (vector.x !== 0 || vector.y !== 0) messages.push(`当前总向量为 (${vector.x}, ${vector.y})，尚未归零`);
  return { valid: messages.length === 0, remainingTiles, emptySlots, messages };
}

function fixedVector(puzzle: PuzzleInput) {
  return (puzzle.fixedPlacements ?? []).reduce(
    (sum, placement) => ({
      x: sum.x + placement.value * placement.position.x,
      y: sum.y + placement.value * placement.position.y,
    }),
    { x: 0, y: 0 },
  );
}

function expandedValues(counts: TileCounts): number[] {
  const values: number[] = [];
  for (const value of VALUES) {
    for (let index = 0; index < counts[value]; index += 1) values.push(value);
  }
  return values;
}

function componentBounds(
  positions: Coordinate[],
  counts: TileCounts,
  emptyCount: number,
  axis: "x" | "y",
): { min: number; max: number } {
  const coordinates = positions.map((position) => position[axis]).sort((a, b) => a - b);
  const values = [...expandedValues(counts), ...Array(emptyCount).fill(0)].sort((a, b) => a - b);
  let one = 0;
  let two = 0;
  for (let index = 0; index < coordinates.length; index += 1) {
    one += coordinates[index] * values[values.length - 1 - index];
    two += coordinates[index] * values[index];
  }
  return { min: Math.min(one, two), max: Math.max(one, two) };
}

function solutionVector(puzzle: PuzzleInput, placements: PuzzleSolution["placements"]) {
  const layout: Record<string, TileValue> = {};
  for (const placement of placements) layout[coordinateKey(placement.position)] = placement.value;
  return calculateVector(puzzle, layout);
}

export type SearchOptions = {
  mode: Exclude<SolveMode, "verify">;
  maxSolutions: number;
  timeoutMs: number;
  now?: () => number;
  onProgress?: (nodesVisited: number, elapsedMs: number) => void;
};

export function solvePuzzle(puzzle: PuzzleInput, options: SearchOptions): SolverDoneMessage {
  const errors = validatePuzzleInput(puzzle);
  if (errors.length > 0) throw new Error(errors.join("；"));

  const now = options.now ?? (() => performance.now());
  const startedAt = now();
  const positions = [...puzzle.fillablePositions].sort(
    (a, b) => Math.abs(b.x) + Math.abs(b.y) - (Math.abs(a.x) + Math.abs(a.y)) ||
      Math.max(Math.abs(b.x), Math.abs(b.y)) - Math.max(Math.abs(a.x), Math.abs(a.y)),
  );
  const remaining: TileCounts = { ...puzzle.tileCounts };
  let remainingEmpty = positions.length - expandedValues(remaining).length;
  const fixed = fixedVector(puzzle);
  const target = { x: -fixed.x, y: -fixed.y };
  const placements: PuzzleSolution["placements"] = [];
  const solutions: PuzzleSolution[] = [];
  const deadStates = new Set<string>();
  let nodesVisited = 0;
  let timedOut = false;
  let hitLimit = false;

  const stateKey = (depth: number, sumX: number, sumY: number) =>
    `${depth}|${sumX}|${sumY}|${remainingEmpty}|${VALUES.map((value) => remaining[value]).join(",")}`;
  const canReach = (depth: number, sumX: number, sumY: number) => {
    const rest = positions.slice(depth);
    const xBounds = componentBounds(rest, remaining, remainingEmpty, "x");
    const yBounds = componentBounds(rest, remaining, remainingEmpty, "y");
    const neededX = target.x - sumX;
    const neededY = target.y - sumY;
    return neededX >= xBounds.min && neededX <= xBounds.max && neededY >= yBounds.min && neededY <= yBounds.max;
  };

  const dfs = (depth: number, sumX: number, sumY: number): boolean => {
    nodesVisited += 1;
    if ((nodesVisited & 1023) === 0) {
      const elapsed = now() - startedAt;
      if (elapsed >= options.timeoutMs) {
        timedOut = true;
        return false;
      }
      if ((nodesVisited & 8191) === 0) options.onProgress?.(nodesVisited, elapsed);
    }
    if (depth === positions.length) {
      if (sumX !== target.x || sumY !== target.y) return false;
      const finalPlacements = placements.map((placement) => ({
        position: { ...placement.position },
        value: placement.value,
      }));
      const totalVector = solutionVector(puzzle, finalPlacements);
      if (totalVector.x !== 0 || totalVector.y !== 0) return false;
      solutions.push({ placements: finalPlacements, totalVector });
      if (solutions.length >= options.maxSolutions) hitLimit = true;
      return true;
    }
    if (!canReach(depth, sumX, sumY)) return false;
    const key = stateKey(depth, sumX, sumY);
    if (deadStates.has(key)) return false;
    const position = positions[depth];
    let foundAny = false;
    for (let rawValue = 6; rawValue >= 1; rawValue -= 1) {
      const value = rawValue as TileValue;
      if (remaining[value] === 0) continue;
      remaining[value] -= 1;
      placements.push({ position, value });
      const found = dfs(depth + 1, sumX + value * position.x, sumY + value * position.y);
      foundAny = foundAny || found;
      placements.pop();
      remaining[value] += 1;
      if (timedOut || hitLimit) break;
    }
    if (!timedOut && !hitLimit && remainingEmpty > 0) {
      remainingEmpty -= 1;
      const found = dfs(depth + 1, sumX, sumY);
      foundAny = foundAny || found;
      remainingEmpty += 1;
    }
    if (!foundAny && !timedOut) deadStates.add(key);
    return foundAny;
  };

  dfs(0, 0, 0);
  const elapsedMs = now() - startedAt;
  const exhausted = !timedOut && !hitLimit;
  const stopReason = timedOut ? "timeout" : hitLimit ? "solution-limit" : "exhausted";
  let summary: string;
  let detail: string;
  if (options.mode === "unique") {
    if (solutions.length >= 2) {
      summary = "这个题目有多个答案";
      detail = "已找到两个不同布局，因此可以确认它不是唯一解。";
    } else if (timedOut) {
      summary = "暂时无法确定唯一性";
      detail = solutions.length ? "5 秒内只找到一个答案，但搜索尚未穷尽。" : "5 秒内未找到答案，搜索尚未穷尽。";
    } else if (solutions.length === 1) {
      summary = "这个题目有唯一答案";
      detail = "搜索已穷尽，且只存在一个合法布局。";
    } else {
      summary = "这个题目无解";
      detail = "搜索已穷尽，没有找到合法布局。";
    }
  } else if (solutions.length === 0) {
    summary = timedOut ? "暂未找到答案" : "这个题目无解";
    detail = timedOut ? "搜索达到 5 秒上限，不能据此断定无解。" : "搜索已穷尽，没有任何布局满足全部约束。";
  } else if (options.mode === "one") {
    summary = "找到一个合法答案";
    detail = "所有数字均已使用，完整向量和为 (0, 0)。";
  } else if (timedOut) {
    summary = `已找到 ${solutions.length} 个答案`;
    detail = "搜索达到 5 秒上限，结果尚未穷尽。";
  } else if (hitLimit) {
    summary = "已找到前 100 个答案";
    detail = "达到答案数量上限，结果尚未穷尽。";
  } else {
    summary = `共找到 ${solutions.length} 个答案`;
    detail = "搜索已穷尽，结果中没有重复布局。";
  }
  return { type: "done", solutions, exhausted, stopReason, nodesVisited, elapsedMs, summary, detail };
}
