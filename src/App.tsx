import { useEffect, useMemo, useRef, useState } from "react";
import {
  calculateVector,
  validateManualLayout,
  validatePuzzleInput,
} from "../lib/solver";
import type {
  AxisCoordinate,
  CellConfig,
  Coordinate,
  PuzzleInput,
  PuzzleSolution,
  SolveMode,
  SolverDoneMessage,
  SolverMessage,
  TileCounts,
  TileValue,
  WorkerResponse,
} from "../lib/types";
import { copy } from "../lib/i18n";

const AXES: AxisCoordinate[] = [-2, -1, 0, 1, 2];
const ROWS: AxisCoordinate[] = [2, 1, 0, -1, -2];
const VALUES: TileValue[] = [1, 2, 3, 4, 5, 6];

const emptyCounts = (): TileCounts => ({
  1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0,
});
const cellKey = ({ x, y }: Coordinate) => `${x},${y}`;
const emptyCells = (): Record<string, CellConfig> =>
  Object.fromEntries(
    ROWS.flatMap((y) =>
      AXES.map((x) => [cellKey({ x, y }), { state: "disabled" }]),
    ),
  );

type EditorTool = "disabled" | "fillable" | "fixed";

function buildPuzzle(
  cells: Record<string, CellConfig>,
  tileCounts: TileCounts,
): PuzzleInput {
  const fillablePositions: Coordinate[] = [];
  const fixedPlacements: NonNullable<PuzzleInput["fixedPlacements"]> = [];
  for (const y of ROWS) {
    for (const x of AXES) {
      const cell = cells[cellKey({ x, y })];
      if (cell.state === "fillable") fillablePositions.push({ x, y });
      if (cell.state === "fixed" && cell.fixedValue) {
        fixedPlacements.push({ position: { x, y }, value: cell.fixedValue });
      }
    }
  }
  return { tileCounts, fillablePositions, fixedPlacements };
}

const vectorLabel = (value: number) => (value > 0 ? `+${value}` : String(value));

export default function Home() {
  const [cells, setCells] = useState<Record<string, CellConfig>>(emptyCells);
  const [tileCounts, setTileCounts] = useState<TileCounts>(emptyCounts);
  const [editorTool, setEditorTool] = useState<EditorTool>("fillable");
  const [fixedValue, setFixedValue] = useState<TileValue>(1);
  const [solveMode, setSolveMode] = useState<SolveMode>("one");
  const [manualValue, setManualValue] = useState<TileValue>(1);
  const [manualLayout, setManualLayout] = useState<Record<string, TileValue>>({});
  const [solutions, setSolutions] = useState<PuzzleSolution[]>([]);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [isSolving, setIsSolving] = useState(false);
  const [status, setStatus] = useState<string>(copy.ready);
  const [stopReason, setStopReason] = useState("");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [nodesVisited, setNodesVisited] = useState(0);
  const workerRef = useRef<Worker | null>(null);

  const puzzle = useMemo(() => buildPuzzle(cells, tileCounts), [cells, tileCounts]);
  const inventoryTotal = useMemo(
    () => VALUES.reduce((sum, value) => sum + tileCounts[value], 0),
    [tileCounts],
  );
  const hasCenter = cells["0,0"].state !== "disabled";
  const inputErrors = useMemo(() => validatePuzzleInput(puzzle), [puzzle]);
  const manualCheck = useMemo(
    () => validateManualLayout(puzzle, manualLayout),
    [puzzle, manualLayout],
  );
  const manualVector = useMemo(
    () => calculateVector(puzzle, manualLayout),
    [puzzle, manualLayout],
  );

  useEffect(() => () => workerRef.current?.terminate(), []);

  const resetResults = () => {
    setSolutions([]);
    setSolutionIndex(0);
    setStatus(copy.ready);
    setStopReason("");
    setElapsedMs(0);
    setNodesVisited(0);
  };

  const applyCellTool = (position: Coordinate) => {
    const key = cellKey(position);
    if (solveMode === "verify") {
      if (cells[key].state !== "fillable") return;
      setManualLayout((current) => {
        const next = { ...current };
        if (next[key] === manualValue) delete next[key];
        else next[key] = manualValue;
        return next;
      });
      return;
    }
    setCells((current) => {
      const nextCell =
        editorTool === "fillable" && current[key].state === "fillable"
          ? { state: "disabled" as const }
          : editorTool === "fixed"
            ? { state: "fixed" as const, fixedValue }
            : { state: editorTool };
      return { ...current, [key]: nextCell };
    });
    setManualLayout((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    resetResults();
  };

  const setAllFillable = () => {
    workerRef.current?.terminate();
    setCells(
      Object.fromEntries(
        ROWS.flatMap((y) =>
          AXES.map((x) => [cellKey({ x, y }), { state: "fillable" }]),
        ),
      ),
    );
    setManualLayout({});
    setIsSolving(false);
    resetResults();
  };

  const clearPuzzle = () => {
    workerRef.current?.terminate();
    setCells(emptyCells());
    setTileCounts(emptyCounts());
    setManualLayout({});
    setIsSolving(false);
    resetResults();
  };

  const updateCount = (value: TileValue, delta: number) => {
    setTileCounts((current) => ({
      ...current,
      [value]: Math.max(0, Math.min(25, current[value] + delta)),
    }));
    resetResults();
  };

  const stopSolving = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setIsSolving(false);
    setStatus(copy.cancelled);
    setStopReason(copy.cancelledReason);
  };

  const startSolving = () => {
    if (solveMode === "verify") {
      setSolutions([]);
      setStatus(manualCheck.valid ? copy.validLayout : copy.invalidLayout);
      setStopReason(manualCheck.messages.join("；"));
      return;
    }
    const errors = validatePuzzleInput(puzzle);
    if (errors.length > 0) {
      setStatus(copy.cannotSolve);
      setStopReason(errors.join("；"));
      return;
    }
    workerRef.current?.terminate();
    const worker = new Worker(
      new URL("../workers/solver.worker.ts", import.meta.url),
      { type: "module" },
    );
    workerRef.current = worker;
    setIsSolving(true);
    setSolutions([]);
    setSolutionIndex(0);
    setElapsedMs(0);
    setNodesVisited(0);
    setStatus(copy.solving);
    setStopReason("");

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (message.type === "progress") {
        setNodesVisited(message.nodesVisited);
        setElapsedMs(message.elapsedMs);
        return;
      }
      if (message.type === "error") {
        setIsSolving(false);
        setStatus(copy.solverError);
        setStopReason(message.message);
        worker.terminate();
        return;
      }
      const done = message as SolverDoneMessage;
      setIsSolving(false);
      setSolutions(done.solutions);
      setNodesVisited(done.nodesVisited);
      setElapsedMs(done.elapsedMs);
      setStatus(done.summary);
      setStopReason(done.detail);
      worker.terminate();
      workerRef.current = null;
    };
    worker.onerror = () => {
      setIsSolving(false);
      setStatus(copy.solverError);
      setStopReason(copy.workerFailed);
      worker.terminate();
    };
    const message: SolverMessage = {
      type: "solve",
      puzzle,
      mode: solveMode,
      maxSolutions: solveMode === "all" ? 100 : solveMode === "unique" ? 2 : 1,
      timeoutMs: 5000,
    };
    worker.postMessage(message);
  };

  const currentSolution = solutions[solutionIndex];
  const solutionByCell = useMemo<Record<string, TileValue>>(
    () =>
      Object.fromEntries(
        (currentSolution?.placements ?? []).map((placement) => [
          cellKey(placement.position),
          placement.value,
        ]),
      ),
    [currentSolution],
  );
  const fillableCount = puzzle.fillablePositions.length;
  const fixedCount = puzzle.fixedPlacements?.length ?? 0;

  return (
    <main className="site-shell">
      <header className="hero">
        <h1>{copy.title}</h1>
      </header>

      <section className="workspace" aria-label="谜题工作区">
        <div className="board-panel panel">
          <div className="section-heading">
            <div><p className="step-label">步骤 1</p><h2>{copy.boardTitle}</h2></div>
            <div className="board-summary">
              <span>待填 <strong>{fillableCount}</strong></span>
              <span>固定 <strong>{fixedCount}</strong></span>
            </div>
          </div>

          {solveMode !== "verify" ? (
            <div className="tool-row" role="toolbar" aria-label="格子编辑工具">
              <button className={editorTool === "fillable" ? "tool active" : "tool"} onClick={() => setEditorTool("fillable")} aria-pressed={editorTool === "fillable"}>
                <span className="tool-swatch fillable" />待填格
              </button>
              <button className={editorTool === "disabled" ? "tool active" : "tool"} onClick={() => setEditorTool("disabled")} aria-pressed={editorTool === "disabled"}>
                <span className="tool-swatch disabled" />禁用格
              </button>
              <button className={editorTool === "fixed" ? "tool active" : "tool"} onClick={() => setEditorTool("fixed")} aria-pressed={editorTool === "fixed"}>
                <span className="tool-swatch fixed" />固定
              </button>
              {editorTool === "fixed" && (
                <div className="value-pills" aria-label="固定数字">
                  {VALUES.map((value) => (
                    <button key={value} className={fixedValue === value ? "value-pill active" : "value-pill"} onClick={() => setFixedValue(value)} aria-pressed={fixedValue === value} aria-label={`固定数字 ${value}`}>{value}</button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="verify-toolbar">
              <span>选择要填写的数字</span>
              <div className="value-pills" aria-label="手动填写数字">
                {VALUES.map((value) => (
                  <button key={value} className={manualValue === value ? "value-pill active" : "value-pill"} onClick={() => setManualValue(value)} aria-pressed={manualValue === value} aria-label={`填写数字 ${value}`}>{value}</button>
                ))}
              </div>
            </div>
          )}

          <div className="board-wrap">
            <div className="axis-label corner">y\x</div>
            {AXES.map((x) => <div className="axis-label x-axis" key={`x-${x}`}>{x}</div>)}
            {ROWS.map((y) => (
              <div className="board-row" key={`row-${y}`}>
                <div className="axis-label y-axis">{y}</div>
                {AXES.map((x) => {
                  const key = cellKey({ x, y });
                  const cell = cells[key];
                  const manual = manualLayout[key];
                  const solvedValue = solutionByCell[key];
                  const isCenter = x === 0 && y === 0;
                  const displayedValue =
                    cell.state === "fixed"
                      ? cell.fixedValue
                      : solveMode === "verify"
                        ? manual
                        : solvedValue;
                  const isSolvedEmpty =
                    solveMode !== "verify" &&
                    Boolean(currentSolution) &&
                    cell.state === "fillable" &&
                    solvedValue === undefined;
                  const stateLabel =
                    cell.state === "disabled"
                      ? "禁用"
                      : cell.state === "fixed"
                        ? `固定数字 ${cell.fixedValue}`
                        : displayedValue
                          ? `待填格，答案 ${displayedValue}`
                          : isSolvedEmpty
                            ? "待填格，答案为空"
                            : "待填格";
                  return (
                    <button key={key} className={`board-cell ${cell.state} ${displayedValue ? "has-answer" : ""} ${isSolvedEmpty ? "solution-empty" : ""} ${isCenter ? "center" : ""}`} onClick={() => applyCellTool({ x, y })} data-testid={`cell-${x}-${y}`} aria-label={`坐标 (${x}, ${y})，${stateLabel}`}>
                      <span className="cell-coord">({x},{y})</span>
                      <span className="cell-value">{displayedValue ?? ""}</span>
                      <span className="cell-state">{cell.state === "disabled" ? "禁用" : cell.state === "fixed" ? "固定" : displayedValue ? solveMode === "verify" ? "已填" : "答案" : isSolvedEmpty ? "空" : "待填"}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="board-actions">
            <button className="text-button" onClick={setAllFillable}>全部设为待填</button>
            <button className="text-button danger" onClick={clearPuzzle}>清空题目</button>
          </div>
          {hasCenter && (
            <div className="notice" role="note"><span aria-hidden="true">◎</span><p><strong>中心格提示</strong> 中心格不影响向量和，只消耗一个数字块。</p></div>
          )}
        </div>

        <aside className="control-stack">
          <section className="panel inventory-panel">
            <div className="section-heading compact">
              <div><p className="step-label">步骤 2</p><h2>{copy.inventoryTitle}</h2></div>
              <span className={inventoryTotal <= fillableCount ? "match-badge good" : "match-badge"}>数字 {inventoryTotal} / 候选 {fillableCount}</span>
            </div>
            <p className="section-help">设置尚未放置的数字块数量。固定格不计入这里。</p>
            <div className="inventory-grid">
              {VALUES.map((value) => (
                <div className="counter" key={value}>
                  <span className={`tile tile-${value}`}>{value}</span>
                  <div>
                    <button onClick={() => updateCount(value, -1)} aria-label={`减少数字 ${value}`} disabled={tileCounts[value] === 0}>−</button>
                    <output aria-label={`数字 ${value} 的数量`}>{tileCounts[value]}</output>
                    <button onClick={() => updateCount(value, 1)} aria-label={`增加数字 ${value}`}>+</button>
                  </div>
                </div>
              ))}
            </div>
            {inventoryTotal > fillableCount && <p className="inline-error" role="status">数字块比待填格多 {inventoryTotal - fillableCount} 块，请增加待填格或减少数字块。</p>}
            {inventoryTotal < fillableCount && <p className="inline-hint" role="status">求解时会有 {fillableCount - inventoryTotal} 个待填格保持为空。</p>}
          </section>

          <section className="panel solve-panel">
            <div className="section-heading compact"><div><p className="step-label">步骤 3</p><h2>{copy.solveTitle}</h2></div></div>
            <div className="mode-grid" role="radiogroup" aria-label="求解模式">
              {([
                ["one", "找一个解", "快速给出一个可行布局"],
                ["all", "枚举答案", "最多 100 个，限时 5 秒"],
                ["unique", "判断唯一", "寻找第二个不同布局"],
                ["verify", "验证布局", "在棋盘上手动填数字"],
              ] as const).map(([mode, label, description]) => (
                <button key={mode} className={solveMode === mode ? "mode-card active" : "mode-card"} onClick={() => { if (isSolving) stopSolving(); setSolveMode(mode); resetResults(); }} role="radio" aria-checked={solveMode === mode}>
                  <strong>{label}</strong><span>{description}</span>
                </button>
              ))}
            </div>
            {inputErrors.length > 0 && solveMode !== "verify" && (
              <div className="validation-list" role="alert">{inputErrors.map((error) => <p key={error}>• {error}</p>)}</div>
            )}
            {solveMode === "verify" && (
              <div className="live-metrics">
                <div><span>横向和</span><strong>{vectorLabel(manualVector.x)}</strong></div>
                <div><span>纵向和</span><strong>{vectorLabel(manualVector.y)}</strong></div>
                <div><span>待放块</span><strong>{manualCheck.remainingTiles}</strong></div>
              </div>
            )}
            <button className={isSolving ? "primary-button stop" : "primary-button"} onClick={isSolving ? stopSolving : startSolving}>
              {isSolving ? "停止求解" : solveMode === "verify" ? "验证当前布局" : solveMode === "one" ? "寻找一个答案" : solveMode === "all" ? "开始枚举答案" : "判断是否唯一"}
            </button>
          </section>
        </aside>
      </section>

      <section className="results-section panel" aria-live="polite">
        <div className="results-header">
          <div><p className="step-label">结果</p><h2>{status}</h2>{stopReason && <p>{stopReason}</p>}</div>
          <div className="search-stats">
            <span>{solutions.length} 个解</span>
            <span>{elapsedMs < 1000 ? `${Math.round(elapsedMs)} ms` : `${(elapsedMs / 1000).toFixed(2)} s`}</span>
            <span>{nodesVisited.toLocaleString("zh-CN")} 节点</span>
          </div>
        </div>
        {currentSolution ? (
          <div className="solution-layout">
            <div className="solution-board" aria-label={`第 ${solutionIndex + 1} 个解`}>
              {ROWS.flatMap((y) => AXES.map((x) => {
                const key = cellKey({ x, y });
                const cell = cells[key];
                const placement = currentSolution.placements.find((item) => item.position.x === x && item.position.y === y);
                const value = cell.state === "fixed" ? cell.fixedValue : placement?.value;
                return <div key={key} className={`solution-cell ${cell.state} ${x === 0 && y === 0 ? "center" : ""}`}>{value ?? ""}</div>;
              }))}
            </div>
            <div className="solution-details">
              <div className="solution-nav">
                <button onClick={() => setSolutionIndex((index) => Math.max(0, index - 1))} disabled={solutionIndex === 0} aria-label="上一个答案">←</button>
                <strong>答案 {solutionIndex + 1} / {solutions.length}</strong>
                <button onClick={() => setSolutionIndex((index) => Math.min(solutions.length - 1, index + 1))} disabled={solutionIndex >= solutions.length - 1} aria-label="下一个答案">→</button>
              </div>
              <div className="result-checks">
                <div><span>总向量</span><strong>(0, 0)</strong></div>
                <div><span>数字数量</span><strong>✓ 完全匹配</strong></div>
                <div><span>约束状态</span><strong>✓ 合法答案</strong></div>
              </div>
            </div>
          </div>
        ) : (
          <div className="empty-results"><div className="empty-orbit" aria-hidden="true"><span>0</span></div><p>配置棋盘与数字库存后，答案会显示在这里。</p></div>
        )}
      </section>

      <footer><span>浮空气球解密工具</span><span>《明日方舟：终末地》非官方玩家工具 · 计算仅在当前浏览器中进行</span></footer>
    </main>
  );
}
