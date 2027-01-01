// 容量は読み込み前、画素数は向きの反映後、描画前に調べる。
export function checkFile({ size, type, name }: Pick<File, "size" | "type" | "name">) {
  if (size > 20_000_000) return "20 MBまで";
  if (type === "image/svg+xml" || /\.svgz?$/i.test(name)) return "SVGは対象外";
  return null;
}

export function cardCrop(width: number, height: number) {
  if (width * height > 40_000_000) return null;
  const unit = Math.min(width / 63, height / 88);
  const w = unit * 63;
  const h = unit * 88;
  // 切り抜く座標は小数のまま。出力の画素数だけ整数にする。
  const outputHeight = Math.min(2048, Math.round(h));
  return {
    x: (width - w) / 2,
    y: (height - h) / 2,
    w,
    h,
    outputWidth: Math.round((outputHeight * 63) / 88),
    outputHeight,
  };
}

export async function readCardImage(file: File, signal: AbortSignal) {
  const reason = checkFile(file);
  if (reason) return { reason };
  // 非表示のまま寸法を取得する。ブラウザが反映した EXIF の向きは描画時も同じ。
  const image = new Image();
  const loaded = Promise.withResolvers<void>();
  const url = URL.createObjectURL(file);
  const cancel = () => {
    image.removeAttribute("src");
    loaded.reject(signal.reason);
  };
  signal.addEventListener("abort", cancel);
  try {
    signal.throwIfAborted();
    image.onload = () => loaded.resolve();
    image.onerror = () => loaded.reject(new Error("画像を開けません"));
    image.src = url;
    await loaded.promise;
    signal.throwIfAborted();
    const crop = cardCrop(image.naturalWidth, image.naturalHeight);
    if (!crop) return { reason: "4,000万画素まで" };
    await image.decode();
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = crop.outputWidth;
    canvas.height = crop.outputHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("描画できません");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
    return { canvas };
  } finally {
    signal.removeEventListener("abort", cancel);
    image.onload = null;
    image.onerror = null;
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
