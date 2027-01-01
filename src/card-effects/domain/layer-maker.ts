export const maps = {
  bottom: "下ほど手前",
  center: "中央ほど手前",
  bright: "明るいほど手前",
  dark: "暗いほど手前",
};
export type DepthMap = keyof typeof maps;

function unit(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

// 座標は左上が (0, 0)、右下が (1, 1)。色は 0〜255。
export function depthAt(map: DepthMap, x: number, y: number, r: number, g: number, b: number) {
  if (map === "bottom") return unit(y);
  if (map === "center") return unit(1 - 2 * Math.hypot(x - 0.5, y - 0.5));
  const light = unit((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
  return map === "bright" ? light : 1 - light;
}

export function boundaries(back: number, front: number) {
  return { back: Math.min(unit(back), unit(front)), front: unit(front) };
}

function fade(depth: number, edge: number, width: number) {
  if (width === 0) return depth > edge ? 1 : 0;
  const t = unit((depth - edge) / width + 0.5);
  return t * t * (3 - 2 * t);
}

// 画素ごとの計算の前に、つまみの値を一度だけ正規化する。
export function layerOpacity(back: number, front: number, blur: number) {
  const edges = boundaries(back, front);
  const width = unit(blur);
  return (depth: number) => {
    const value = unit(depth);
    const near = fade(value, edges.front, width);
    const aboveBack = fade(value, edges.back, width);
    return { middle: aboveBack - near, near, aboveBack };
  };
}

// 絵の縦横比を保つ。地図も切り抜き後の全域をこの寸法へ写す。
export function layerSize(width: number, height: number) {
  const scale = Math.min(1, 1024 / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

// 筆の白黒と被覆率は canvas から読んだ 0〜255 の値。透明な所には元の地図を使う。
export function paintedDepth(base: number, gray = 0, alpha = 0) {
  const strength = unit(alpha / 255);
  return unit(base) * (1 - strength) + unit(gray / 255) * strength;
}
