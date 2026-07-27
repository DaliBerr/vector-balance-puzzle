import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateVector,
  solvePuzzle,
  validateManualLayout,
  validatePuzzleInput,
} from "../lib/solver";
import type { PuzzleInput, TileCounts } from "../lib/types";

const emptyCounts = (): TileCounts => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 });

test("计算待填格与固定格的完整向量", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 2: 1 },
    fillablePositions: [{ x: -1, y: 0 }],
    fixedPlacements: [{ position: { x: 1, y: 0 }, value: 2 }],
  };
  assert.deepEqual(calculateVector(puzzle, { "-1,0": 2 }), { x: 0, y: 0 });
});

test("拒绝数字块多于待填格", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 1: 2 },
    fillablePositions: [{ x: 1, y: 0 }],
  };
  assert.match(validatePuzzleInput(puzzle).join("；"), /数字块共 2 块/);
});

test("允许待填格多于数字块", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 2: 2 },
    fillablePositions: [{ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }],
  };
  assert.deepEqual(validatePuzzleInput(puzzle), []);
});

test("求解时允许部分待填格保持为空", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 2: 2 },
    fillablePositions: [{ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }],
  };
  const result = solvePuzzle(puzzle, { mode: "all", maxSolutions: 100, timeoutMs: 1000 });
  assert.equal(result.solutions.length, 1);
  assert.equal(result.solutions[0].placements.length, 2);
  assert.deepEqual(
    result.solutions[0].placements.map(({ position }) => position.x).sort((a, b) => a - b),
    [-1, 1],
  );
  assert.deepEqual(result.solutions[0].totalVector, { x: 0, y: 0 });
});

test("固定格目标偏移能被待填格抵消", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 3: 1 },
    fillablePositions: [{ x: -1, y: 0 }],
    fixedPlacements: [{ position: { x: 1, y: 0 }, value: 3 }],
  };
  const result = solvePuzzle(puzzle, { mode: "one", maxSolutions: 1, timeoutMs: 1000 });
  assert.equal(result.solutions.length, 1);
  assert.deepEqual(result.solutions[0].totalVector, { x: 0, y: 0 });
});

test("中心格只消耗数字且不改变向量", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 6: 1 },
    fillablePositions: [{ x: 0, y: 0 }],
  };
  const result = solvePuzzle(puzzle, { mode: "all", maxSolutions: 100, timeoutMs: 1000 });
  assert.equal(result.solutions.length, 1);
  assert.deepEqual(result.solutions[0].totalVector, { x: 0, y: 0 });
});

test("正确报告无解", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 1: 1 },
    fillablePositions: [{ x: 1, y: 0 }],
  };
  const result = solvePuzzle(puzzle, { mode: "all", maxSolutions: 100, timeoutMs: 1000 });
  assert.equal(result.solutions.length, 0);
  assert.equal(result.exhausted, true);
});

test("相同数字块不会产生重复答案", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 2: 2 },
    fillablePositions: [{ x: -1, y: 0 }, { x: 1, y: 0 }],
  };
  const result = solvePuzzle(puzzle, { mode: "all", maxSolutions: 100, timeoutMs: 1000 });
  assert.equal(result.solutions.length, 1);
});

test("唯一性模式找到第二个布局后停止", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 1: 2, 2: 2 },
    fillablePositions: [
      { x: -1, y: 0 }, { x: 1, y: 0 },
      { x: 0, y: -1 }, { x: 0, y: 1 },
    ],
  };
  const result = solvePuzzle(puzzle, { mode: "unique", maxSolutions: 2, timeoutMs: 1000 });
  assert.equal(result.solutions.length, 2);
  assert.match(result.summary, /多个答案/);
});

test("手动布局同时校验库存与零向量", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 1: 2 },
    fillablePositions: [{ x: -1, y: 0 }, { x: 1, y: 0 }],
  };
  assert.equal(validateManualLayout(puzzle, { "-1,0": 1, "1,0": 1 }).valid, true);
});

test("手动布局允许候选格留空", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 1: 2 },
    fillablePositions: [{ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }],
  };
  const validation = validateManualLayout(puzzle, { "-1,0": 1, "1,0": 1 });
  assert.equal(validation.valid, true);
  assert.equal(validation.remainingTiles, 0);
  assert.equal(validation.emptySlots, 1);
});

test("达到答案数量上限时标记结果未穷尽", () => {
  const puzzle: PuzzleInput = {
    tileCounts: { ...emptyCounts(), 1: 2, 2: 2 },
    fillablePositions: [
      { x: -1, y: 0 }, { x: 1, y: 0 },
      { x: 0, y: -1 }, { x: 0, y: 1 },
    ],
  };
  const result = solvePuzzle(puzzle, { mode: "all", maxSolutions: 1, timeoutMs: 1000 });
  assert.equal(result.stopReason, "solution-limit");
  assert.equal(result.exhausted, false);
});
