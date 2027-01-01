import { handAt, handChoices, handLayout, introAt } from "../../domain/staging/table-scenes";
import type { observeStage } from "./effect-layer";
import "../table-scenes.css";

function part(parent: HTMLElement, name: string, text = "") {
  const el = document.createElement("div");
  el.className = name;
  el.textContent = text;
  parent.append(el);
  return el;
}

function picture(image: HTMLImageElement | HTMLCanvasElement) {
  const card = document.createElement("canvas");
  card.width = 630;
  card.height = 880;
  card.getContext("2d")?.drawImage(image, 0, 0, card.width, card.height);
  return card;
}

function createIntro(root: HTMLElement, images: (HTMLImageElement | HTMLCanvasElement)[]) {
  const top = part(root, "scene-curtain");
  const bottom = part(root, "scene-curtain");
  const title = part(root, "scene-title");
  const indigo = part(title, "scene-stripe");
  const orange = part(title, "scene-stripe");
  part(title, "scene-word", "対戦開始");
  const pair = part(root, "scene-pair");
  const versus = part(pair, "scene-word", "対");
  return (age: number, reduced: boolean) => {
    const frame = introAt(age, reduced);
    if (!frame) return;
    title.hidden = frame.phase !== "対戦開始";
    pair.hidden = frame.phase !== "対";
    if (frame.phase === "対戦開始") {
      indigo.style.backgroundPositionX = `${50 + frame.slide * 100}%`;
      orange.style.backgroundPositionX = `${50 - frame.slide * 100}%`;
    } else if (frame.phase === "対" && !pair.querySelector("canvas")) {
      const [left, right] = images;
      if (left && right) {
        versus.before(picture(left));
        versus.after(picture(right));
      }
    } else if (frame.phase === "開幕") {
      top.style.height = bottom.style.height = `${(1 - frame.open) * 50}%`;
    }
    return frame.phase;
  };
}

type Draw = (age: number, reduced: boolean) => string | undefined;

function createHand(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  images: HTMLImageElement[],
): Draw {
  root.classList.add("scene-hand");
  const row = part(root, "scene-row");
  row.append(...images.map(picture));
  const choices = part(root, "scene-choices");
  let closing: number | undefined;
  let elapsed = 0;
  delete canvas.dataset.handChoice;
  for (const name of handChoices) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.onclick = () => {
      if (closing !== undefined) return;
      closing = elapsed;
      canvas.dataset.handChoice = name;
    };
    choices.append(button);
  }
  choices.querySelector("button")?.focus({ preventScroll: true });
  return (age, reduced) => {
    elapsed = age;
    const frame = handAt(age, closing === undefined ? undefined : age - closing, reduced);
    if (!frame) return;
    const layout = handLayout(images.length, {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
    });
    if (!layout) return;
    row.style.gap = `${layout.gap}px`;
    row.style.setProperty("--card-width", `${layout.cardWidth}px`);
    root.style.paddingTop = `${(1 - frame.rise) * canvas.clientHeight * 0.18}px`;
    root.style.opacity = String(frame.opacity);
    return "手札";
  };
}

export function createTableScenes(
  canvas: HTMLCanvasElement,
  stats: ReturnType<typeof observeStage>,
) {
  let current:
    | {
        root: HTMLElement;
        board: HTMLElement;
        aside: HTMLElement | null;
        button: HTMLButtonElement;
        age: number;
        reduced: boolean;
        draw: Draw;
      }
    | undefined;

  function open(
    button: HTMLButtonElement,
    reduced: boolean,
    aside: HTMLElement | null,
    create: (root: HTMLElement) => Draw,
  ) {
    const board = canvas.closest<HTMLElement>(".scene-board");
    if (!board?.parentElement) return;
    board.inert = true;
    if (aside) aside.inert = true;
    const root = part(board.parentElement, "table-scene");
    root.style.top = `${canvas.offsetTop}px`;
    const draw = create(root);
    draw(0, reduced);
    if (stats) stats.created.elements += 1 + root.querySelectorAll("*").length;
    current = { root, board, aside, button, age: 0, reduced, draw };
  }
  function close() {
    if (!current) return;
    const { root, board, aside, button } = current;
    current = undefined;
    board.inert = false;
    if (aside) aside.inert = false;
    if (stats) stats.disposed.elements += 1 + root.querySelectorAll("*").length;
    root.remove();
    delete canvas.dataset.scene;
    button.focus();
  }
  return {
    get active() {
      return !!current;
    },
    intro(button: HTMLButtonElement, reduced: boolean, images: Parameters<typeof createIntro>[1]) {
      open(button, reduced, button.closest("aside"), (root) => createIntro(root, images));
    },
    hand(button: HTMLButtonElement, reduced: boolean, images: HTMLImageElement[]) {
      open(button, reduced, null, (root) => createHand(root, canvas, images));
    },
    update(dt: number, reduced: boolean, inspecting: boolean) {
      if (!current) return;
      if (inspecting || (reduced && !current.reduced)) return close();
      current.age += dt;
      const { root, draw, age } = current;
      root.style.top = `${canvas.offsetTop}px`;
      const before = stats && root.querySelectorAll("*").length;
      const label = draw(age, current.reduced);
      if (stats && before !== undefined)
        stats.created.elements += root.querySelectorAll("*").length - before;
      if (!label) return close();
      canvas.dataset.scene = JSON.stringify({ label, age });
      return label;
    },
    dispose: close,
  };
}
