import { clamp } from '@/core/util';
import { CAM } from '@/core/camera';
import { R } from '@/render/post';
import { AU } from './synth';

export function sfx(name: string, x: number, z: number, gain = 1, p = 0): void {
  if (!AU.ready) return;
  const dx = x - CAM.x;
  const dz = z - CAM.z;
  const u = dx * Math.cos(CAM.yaw) - dz * Math.sin(CAM.yaw);
  AU.play(
    name,
    clamp(u / ((R.viewW || 40) * 0.5), -1, 1) * 0.75,
    gain * clamp(1.12 - Math.hypot(dx, dz) / 46, 0.4, 1) * (0.72 + 0.28 * CAM.zoom),
    p
  );
}
