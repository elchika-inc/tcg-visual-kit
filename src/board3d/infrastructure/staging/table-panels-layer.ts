import {
  highlightAt,
  nextPhase,
  phaseDuration,
  phases,
} from "../../application/staging/table-panels";
import type { observeStage } from "./effect-layer";
import "../table-panels.css";

export interface Panels {
  guide: boolean;
  phase: number;
  history: boolean;
  rows: readonly string[];
}

function createGuide(panels: Panels) {
  const root = document.createElement("div");
  root.className = "table-guide";
  const strip = document.createElement("div");
  const highlight = document.createElement("i");
  strip.append(highlight);
  const labels = phases.map(({ name }) => {
    const label = document.createElement("span");
    label.textContent = name;
    strip.append(label);
    return label;
  });
  const message = document.createElement("p");
  message.setAttribute("aria-live", "polite");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "次の段へ";
  root.append(strip, message, button);
  let position = panels.phase;
  let from = position;
  let elapsed = phaseDuration;
  function showPhase() {
    labels.forEach((label, index) => {
      if (index === panels.phase) label.setAttribute("aria-current", "step");
      else label.removeAttribute("aria-current");
    });
    message.textContent = phases[panels.phase]?.message ?? "";
  }
  showPhase();
  button.onclick = () => {
    from = position;
    elapsed = 0;
    panels.phase = nextPhase(panels.phase);
    showPhase();
  };
  return {
    root,
    draw(dt: number, reduced: boolean) {
      elapsed = reduced ? phaseDuration : elapsed + dt;
      position = highlightAt(from, panels.phase, elapsed);
      highlight.style.transform = `translateX(${position * 100}%)`;
      return `案内:${phases[panels.phase]?.name}`;
    },
  };
}

export function createTablePanels(
  canvas: HTMLCanvasElement,
  stats: ReturnType<typeof observeStage>,
) {
  let guide: ReturnType<typeof createGuide> | undefined;
  function count(root: HTMLElement) {
    return 1 + root.querySelectorAll("*").length;
  }
  let history: HTMLOListElement | undefined;
  let shown: readonly string[] | undefined;
  function writeRows(list: HTMLOListElement, rows: readonly string[]) {
    for (const [index, text] of rows.entries()) {
      let row = list.children.item(index);
      if (!row) {
        row = document.createElement("li");
        list.append(row);
        if (stats) stats.created.elements++;
      }
      row.textContent = text;
    }
  }
  function drawHistory(panels: Panels) {
    if (!panels.history) {
      if (history) history.hidden = true;
      return "";
    }
    if (!history) {
      history = document.createElement("ol");
      history.className = "table-history";
      history.setAttribute("aria-label", "記録の欄");
      canvas.after(history);
      if (stats) stats.created.elements++;
    }
    history.hidden = false;
    if (shown !== panels.rows) {
      shown = panels.rows;
      writeRows(history, shown);
    }
    return `記録:${panels.rows.length}`;
  }
  function drawGuide(panels: Panels, dt: number, reduced: boolean) {
    if (!panels.guide) {
      if (guide) guide.root.hidden = true;
      return "";
    }
    if (!guide) {
      guide = createGuide(panels);
      // 途中停止で inert になる卓の外に置き、段のボタンは操作できるようにする。
      canvas.parentElement?.after(guide.root);
      if (stats) stats.created.elements += count(guide.root);
    }
    guide.root.hidden = false;
    return guide.draw(dt, reduced);
  }
  return {
    draw(panels: Panels, dt: number, reduced: boolean) {
      return [drawGuide(panels, dt, reduced), drawHistory(panels)].filter(Boolean).join("/");
    },
    dispose() {
      for (const root of [guide?.root, history]) {
        if (!root) continue;
        if (stats) stats.disposed.elements += count(root);
        root.remove();
      }
    },
  };
}
