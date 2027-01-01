import type { streaksAt } from "../../domain/staging/streaks";

export function createStreakLayer(
  panel: HTMLDivElement,
  initial: ReturnType<typeof streaksAt>,
  append: <T extends Element>(element: T) => T,
) {
  function part(name: string) {
    const node = append(document.createElement("div"));
    node.className = name;
    panel.append(node);
    return node;
  }
  const lines = initial.lines.map(() => part("cut-line"));
  const circle = part("cut-circle");
  const title = part("cut-caption");

  return (box: ReturnType<typeof streaksAt>, art: HTMLCanvasElement, text: string) => {
    panel.className = "board-cut streaks";
    panel.style.opacity = "1";
    panel.style.setProperty("--shade", String(box.shade));
    for (const [i, line] of lines.entries()) {
      const values = box.lines[i];
      if (!values) continue;
      const { x, y, angle, color, opacity } = values;
      line.style.top = `${y}%`;
      line.style.backgroundColor = color;
      line.style.opacity = String(opacity);
      // CSS の正角は時計回り。移動量の基準は帯幅ではなく卓幅。
      line.style.transform = `rotate(${-angle}deg) translateX(${x / 1.2}%)`;
    }
    circle.style.width = `${box.circle.diameter}px`;
    circle.style.opacity = String(box.circle.opacity);
    circle.style.transform = `translate(-50%,-50%) rotate(${box.circle.angle}deg) scale(${box.circle.scale})`;
    art.style.width = `${box.width}px`;
    art.style.height = `${box.height}px`;
    art.style.opacity = String(box.card.opacity);
    art.style.transform = `translate(-50%,${box.card.y - 50}%) scale(${box.card.scale})`;
    if (title.textContent !== text) title.textContent = text;
    title.style.fontSize = `min(${box.title.fontSize}px, ${86 / (Array.from(text).length + 2)}cqw)`;
    title.style.opacity = String(box.title.opacity);
    title.style.transform = `translateX(${box.title.x - 50}%)`;
  };
}
