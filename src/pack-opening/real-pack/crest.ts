const ice = "#50d2f2";
export function crest(
  c: CanvasRenderingContext2D,
  foil: CanvasGradient,
  x: number,
  y: number,
  background?: string,
) {
  c.save();
  c.translate(x, y);
  for (const [radius, color, width] of [
    [113, foil, 6],
    [86, ice, 3],
  ] as const) {
    c.beginPath();
    c.arc(0, 0, radius, 0, 2 * Math.PI);
    if (background && radius === 113) {
      c.fillStyle = background;
      c.fill();
    }
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  c.fillStyle = foil;
  for (let i = 0; i < 60; i++) {
    c.rotate(Math.PI / 30);
    c.fillRect(-2, 91, 4, i % 5 ? 7 : 15);
  }
  c.fill(new Path2D("M-72 34 L-30 -11 -17 2 10 -39 71 34 11 -14 -24 40 -31 14Z"));
  c.beginPath();
  c.arc(-28, -34, 13, 0, 2 * Math.PI);
  c.fill();
  c.restore();
}
