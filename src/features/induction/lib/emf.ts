import type { Vec } from '../../../shared/geometry';
import { length, sub } from '../../../shared/geometry';
import { RING_SPECS, ringState } from '../model/ring';
import type { RingState } from '../model/ring';
import type { PortId } from '../../../shared/document';

/**
 * 线圈朝向：固定于船体。auto 时轴跟随相对环心的速度方向，
 * fixed 时使用相对星系惯性系的固定轴角，演示“调整线圈朝向”的影响。
 */
export type CoilMode = 'auto' | 'fixed';

export interface CoilHeading {
  mode: CoilMode;
  /** mode = fixed 时使用的轴角（弧度） */
  angle: number;
}

export const AUTO_COIL: CoilHeading = { mode: 'auto', angle: 0 };

export const coilAxis = (heading: CoilHeading, relativeVelocity: Vec): Vec => {
  const angle = heading.mode === 'auto'
    ? Math.atan2(relativeVelocity.y, relativeVelocity.x)
    : heading.angle;
  return { x: Math.cos(angle), y: Math.sin(angle) };
};

/** 轴向标量场 B = exp(-(r/σ)²/2)。 */
export function fluxDensity(ring: RingState, position: Vec): number {
  const r = length(sub(position, ring.center));
  return Math.exp(-(r * r) / (2 * ring.sigma * ring.sigma));
}

/** 标量场对位置的梯度。 */
export function fieldGradient(ring: RingState, position: Vec): Vec {
  const offset = sub(position, ring.center);
  const falloff = -fluxDensity(ring, position) / (ring.sigma * ring.sigma);
  return { x: falloff * offset.x, y: falloff * offset.y };
}

export interface InductionSample {
  ring: RingState;
  relativeVelocity: Vec;
  axis: Vec;
  /** 当前磁通 Φ，供回放 */
  phi: number;
  gradient: Vec;
  alignment: number;
  /**
   * 动生电动势 ε = -(∇Φ)·v_rel。
   * 只含相对环体的平动项：v_rel = 0（沿环共速）时 ε 恒为 0，无法持续取电。
   * 环体轴自旋产生的变压器电动势不接入取电电路——它不取之于船的相对机械能，
   * 按规则不得入账，仅通过 alignment 影响瞬时几何耦合。
   */
  emf: number;
  /** ∇Φ，制动力 F = I∇Φ */
  fluxGradient: Vec;
}

export function sampleInduction(
  portId: PortId,
  time: number,
  position: Vec,
  velocity: Vec,
  heading: CoilHeading,
): InductionSample {
  const ring = ringState(portId, time);
  const relativeVelocity = sub(velocity, ring.velocity);
  const axis = coilAxis(heading, relativeVelocity);
  const spec = RING_SPECS[portId];
  const fieldAxis = { x: Math.cos(ring.axisAngle), y: Math.sin(ring.axisAngle) };
  const alignment = axis.x * fieldAxis.x + axis.y * fieldAxis.y;
  const gradient = fieldGradient(ring, position);
  const fluxGradient: Vec = {
    x: spec.coupling * gradient.x * alignment,
    y: spec.coupling * gradient.y * alignment,
  };
  const emf = -(fluxGradient.x * relativeVelocity.x + fluxGradient.y * relativeVelocity.y);
  const phi = spec.coupling * fluxDensity(ring, position) * alignment;
  return { ring, relativeVelocity, axis, phi, gradient, alignment, emf, fluxGradient };
}

/** 机械反力 F = I∇Φ；取电时与相对速度反方向，只制动、不驱动。 */
export function brakingForce(sample: InductionSample, current: number): Vec {
  return {
    x: current * sample.fluxGradient.x,
    y: current * sample.fluxGradient.y,
  };
}
