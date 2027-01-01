import { Vector2 } from "three";
import {
  bandWidth,
  type Corners,
  type FlowArrow,
  lightAt,
  perimeter,
} from "../../domain/staging/flow-arrow";
import type { Size } from "../../domain/staging/overlay";

const rim = "#f08a24";
const core = "#14121f";
type Pen = CanvasRenderingContext2D;

function shade(ctx: Pen, alpha: number) {
  const ratio = ctx.getTransform().a;
  ctx.shadowOffsetX = 3 * ratio;
  ctx.shadowOffsetY = 7 * ratio;
  ctx.shadowBlur = 5 * ratio;
  ctx.shadowColor = `rgba(20,18,31,${alpha})`;
}

function paintBand(ctx: Pen, arrow: FlowArrow) {
  const { curve, length, shaft, start, lock, light } = arrow;
  if (start >= shaft) return;
  const count = Math.ceil((shaft - start) / 2);
  const body = new Path2D();
  const left: Vector2[] = [];
  for (let i = 0; i <= count; i++) {
    const c = i / count;
    const u = (start + c * (shaft - start)) / length;
    const p = curve.getPointAt(u);
    const normal = curve.getTangentAt(u);
    normal.set(-normal.y, normal.x).multiplyScalar(bandWidth(c, lock) / 2);
    left.push(p.clone().sub(normal));
    p.add(normal);
    body.lineTo(p.x, p.y);
  }
  // 帯の両端から矢じりの切れ込みの奥までを一筆でつなぐ。
  const axis = new Vector2(Math.cos(arrow.angle), Math.sin(arrow.angle));
  const neck = curve.v3.clone().addScaledVector(axis, -0.61 * arrow.size);
  const normal = new Vector2(-axis.y, axis.x).multiplyScalar(bandWidth(1, lock) / 2);
  body.lineTo(neck.x + normal.x, neck.y + normal.y);
  body.lineTo(neck.x - normal.x, neck.y - normal.y);
  for (const p of left.reverse()) body.lineTo(p.x, p.y);
  body.closePath();
  const a = curve.getPointAt(start / length);
  const b = curve.getPointAt(shaft / length);
  function fade(color: string) {
    const fill = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    fill.addColorStop(0, `${color}00`);
    fill.addColorStop(0.08, `${color}26`);
    fill.addColorStop(0.26, `${color}d9`);
    fill.addColorStop(0.34, color);
    return fill;
  }
  ctx.save();
  ctx.strokeStyle = fade(rim);
  ctx.lineWidth = 4.6;
  shade(ctx, 0.4);
  ctx.stroke(body);
  ctx.restore();
  ctx.fillStyle = fade(core);
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  for (let d = (light + 16) % 120; d < shaft + 36; d += 120) {
    const c = (d - start) / (shaft - start);
    if (c <= 0.12) continue;
    const { p, dir } = lightAt(curve, d);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(dir.y, dir.x));
    ctx.globalAlpha = Math.min(1, (c - 0.12) / 0.58);
    // 尾も根もとの12%には入れない。
    const reach = Math.min(36, d - start - 0.12 * (shaft - start));
    const trail = ctx.createLinearGradient(-reach, 0, 0, 0);
    trail.addColorStop(0, "#ffb54000");
    trail.addColorStop(0.78, "#ffb540");
    trail.addColorStop(1, "#fff3bc");
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, 8);
    ctx.lineTo(-36, 8);
    ctx.lineTo(-36, -8);
    ctx.lineTo(-10, -8);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function paintHead(ctx: Pen, { curve, size, angle }: FlowArrow) {
  ctx.save();
  const { x, y } = curve.v3;
  ctx.translate(x, y);
  ctx.rotate(angle);
  const outline = new Path2D();
  outline.moveTo(0, 0);
  outline.quadraticCurveTo(-0.45 * size, -0.3 * size, -size, -0.4 * size);
  outline.lineTo(-0.7 * size, 0);
  outline.lineTo(-size, 0.4 * size);
  outline.quadraticCurveTo(-0.45 * size, 0.3 * size, 0, 0);
  outline.closePath();
  ctx.save();
  shade(ctx, 0.28);
  ctx.fillStyle = core;
  ctx.fill(outline);
  ctx.restore();
  ctx.save();
  ctx.clip(outline);
  ctx.fillStyle = "#824e22";
  ctx.fillRect(-size, -size, size, size);
  ctx.restore();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.5;
  ctx.stroke(outline);
  ctx.restore();
}

function paintCorners(ctx: Pen, corners: Corners | undefined, lock: number) {
  if (!lock) return;
  const points = perimeter(corners);
  ctx.save();
  ctx.globalAlpha = lock;
  ctx.beginPath();
  for (const [p, next, prev] of points) {
    const a = next.clone().sub(p).normalize();
    const b = prev.clone().sub(p).normalize();
    const corner = p
      .clone()
      .addScaledVector(new Vector2().addVectors(a, b).normalize(), -(33 - 26 * lock));
    ctx.moveTo(corner.x + a.x * 14, corner.y + a.y * 14);
    ctx.lineTo(corner.x, corner.y);
    ctx.lineTo(corner.x + b.x * 14, corner.y + b.y * 14);
  }
  ctx.lineWidth = 6;
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = core;
  ctx.stroke();
  ctx.restore();
}

export function paintFlow(
  canvas: HTMLCanvasElement,
  frame: Size,
  arrow: FlowArrow,
  corners?: Corners,
) {
  const ratio = Math.max(2, window.devicePixelRatio);
  const width = Math.ceil(frame.width * ratio);
  const height = Math.ceil(frame.height * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.lineJoin = "round";
  paintBand(ctx, arrow);
  paintHead(ctx, arrow);
  paintCorners(ctx, corners, arrow.lock);
}
