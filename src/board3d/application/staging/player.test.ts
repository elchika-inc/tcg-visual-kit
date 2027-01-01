import { expect, test } from "bun:test";
import { Quaternion, Vector3 } from "three";
import { motions } from "../../domain/staging/motion";
import { lineLead } from "../../domain/staging/overlay";
import { createPlayer } from "./player";

test("半速で溜めの終わりをまたぐ → 到達まで開始姿勢を保ち、次のコマで余りを進める", () => {
  const sounds: string[] = [];
  const player = createPlayer((name) => sounds.push(name));
  const from = { position: new Vector3(0, 1, 0), rotation: new Quaternion(), scale: 1 };
  const motion = motions.attack[0];
  if (!motion) throw new Error("攻める型がない");
  player.start(
    { id: 0, action: "attack", motion, from, to: from, other: false, landing: false },
    lineLead,
  );
  expect(player.advance(0, 0.58, 0.5)?.pose).toEqual(from);
  expect(player.labels()).toBe("attack:突く");
  expect(sounds).toEqual([]);
  expect(player.advance(0, 0.04, 0.5)?.t).toBe(0);
  expect(sounds).toEqual(["whoosh"]);
  expect(player.advance(0, 0.02, 0.5)?.t).toBeCloseTo(0.02 / motion.duration);
});
