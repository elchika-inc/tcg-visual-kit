import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";

const areas = new Set(["board3d", "card-effects", "pack-opening", "shared"]);
const layers = ["domain", "application", "infrastructure", "presentation"];
const math = new Set(
  "Vector2 Vector3 Vector4 Quaternion Euler Matrix3 Matrix4 MathUtils CubicBezierCurve Path Shape".split(
    " ",
  ),
);
const dom = new Set(
  "window document navigator AudioContext requestAnimationFrame cancelAnimationFrame matchMedia localStorage CanvasRenderingContext2D OffscreenCanvas PointerEvent KeyboardEvent ResizeObserver performance devicePixelRatio Image ImageData DOMRect".split(
    " ",
  ),
);

function rank(file: string) {
  const [, area = "", layer = "", name] = file.split("/");
  return areas.has(area) && name ? layers.indexOf(layer) : -1;
}

// コメントと文字列を一度に拾い、文字列の中の // などをコメントと混同しない。
const literals =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g;
function parse(source: string) {
  const paths: string[] = [];
  const code = source.replace(literals, (token) => {
    if (token.startsWith("/")) return " ";
    return `"${paths.push(token.slice(1, -1)) - 1}"`;
  });
  // 静的な import（副作用のみを含む）と再エクスポートを読む。
  const pattern =
    /\b(?:import|export)\s*(?:((?:type\s+)?(?:[\w$]+\s*,?\s*)?(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?)?)\s*from\s*)?"(\d+)"/g;
  const imports = Array.from(code.matchAll(pattern), ([, names = "", index]) => ({
    names: names.trim(),
    target: paths[Number(index)] ?? "",
  }));
  const identifiers = code.match(/[a-zA-Z_$][\w$]*/g) ?? [];
  return { imports, identifiers };
}

function allowedThree(names: string) {
  if (names.includes("*") || !names) return false;
  if (/^type\s/.test(names)) return true;
  if (!names.startsWith("{")) return false;
  return names
    .slice(1, -1)
    .split(",")
    .every((item) => {
      const name = item.trim();
      return !name || /^type\s/.test(name) || math.has(name.split(/\s/)[0] ?? "");
    });
}

function packageRule(target: string, names: string) {
  if (target.startsWith("three/")) return "R4";
  if (target !== "three") return "R3";
  return allowedThree(names) ? null : "R4";
}

function relativeRule(files: Map<string, string>, file: string, target: string) {
  const path = posix.join(posix.dirname(file), target);
  const found = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`, `${path}/index.tsx`].find(
    (key) => files.has(key),
  );
  if (!found) return "R2";
  if (rank(file) < 2 && found.endsWith(".css")) return "R3";
  return rank(found) > rank(file) ? "R2" : null;
}

function inspect(files: Map<string, string>) {
  const violations: string[] = [];
  let relativeCount = 0;
  for (const [file, source] of files) {
    if (
      file === "src/architecture.test.ts" ||
      (/^src\/[^/]+\/README\.md$/.test(file) && areas.has(file.split("/")[1] ?? ""))
    )
      continue;
    const level = rank(file);
    if (level < 0) {
      violations.push(`R1 ${file}`);
      continue;
    }
    if (!/\.tsx?$/.test(file)) continue;
    const { imports, identifiers } = parse(source);
    relativeCount += imports.filter(({ target }) => target.startsWith(".")).length;
    if (file.endsWith(".test.ts")) continue;
    violations.push(...dependencies(files, file, imports, identifiers));
  }
  return { violations, relativeCount };
}

function dependencies(
  files: Map<string, string>,
  file: string,
  imports: ReturnType<typeof parse>["imports"],
  identifiers: string[],
) {
  const level = rank(file);
  const violations: string[] = [];
  for (const { target, names } of imports) {
    const rule = target.startsWith(".")
      ? relativeRule(files, file, target)
      : level < 2
        ? packageRule(target, names)
        : null;
    if (rule) violations.push(`${rule} ${file} → ${target}`);
  }
  if (level < 2) {
    for (const name of new Set(identifiers)) {
      if (dom.has(name) || /^HTML\w*Element$/.test(name)) violations.push(`R5 ${file} → ${name}`);
    }
  }
  return violations;
}

test("src 全体で層の置き場と依存の向きを守る", () => {
  const files = new Map<string, string>();
  for (const path of readdirSync(import.meta.dir, { recursive: true, encoding: "utf8" })) {
    if (/\.(tsx?|css|md)$/.test(path))
      files.set(
        `src/${path.replaceAll("\\", "/")}`,
        readFileSync(posix.join(import.meta.dir, path), "utf8"),
      );
  }
  const { violations, relativeCount } = inspect(files);
  expect([...files.keys()].filter((f) => /\.tsx?$/.test(f)).length).toBeGreaterThanOrEqual(150);
  expect(relativeCount).toBeGreaterThanOrEqual(400);
  expect(violations).toEqual([]);
});

const domain = "src/board3d/domain/foo.ts";
const app = "src/board3d/application/foo.ts";
const outward = 'import "../infrastructure/view";';
function check(file: string, source: string) {
  return inspect(
    new Map([
      [file, source],
      ["src/board3d/infrastructure/view.ts", ""],
      ["src/shared/presentation/view.tsx", ""],
      ["src/board3d/application/view.css", ""],
    ]),
  ).violations;
}
const cases = [
  ["R1", "src/board3d/foo.ts", ""],
  ["R1", "src/board3d/misc/foo.ts", ""],
  ["R2", domain, outward],
  ["R2", app, 'export { view } from "../../shared/presentation/view";'],
  ["R2", domain, 'import "./missing";'],
  ["R3", domain, 'import React from "react";'],
  ["R3", domain, 'import "other-package";'],
  ["R3", app, 'import "./view.css";'],
  ["R4", domain, 'import {\n Mesh,\n} from "three";'],
  ["R4", domain, 'import * as THREE from "three";'],
  ["R4", app, 'import "three/addons";'],
  ["R5", domain, "document.body"],
  ["R5", domain, "let div: HTMLDivElement;"],
] as const;
for (const [rule, file, source] of cases) {
  test(`${rule} 違反を1件検出する ${file} ${source.trim().replaceAll("\n", " ")}`, () => {
    const errors = check(file, source);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toStartWith(`${rule} ${file}`);
  });
}
test("計算と型、コメントと文字列、テストからの参照を許す", () => {
  expect(check(domain, 'import { type PerspectiveCamera, Vector3 } from "three";')).toEqual([]);
  expect(check(domain, '// document\nconst text="window"; /* HTMLDivElement */')).toEqual([]);
  expect(check("src/board3d/domain/foo.test.ts", outward)).toEqual([]);
});
