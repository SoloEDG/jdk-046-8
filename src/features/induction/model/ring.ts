import type { PortId } from '../../../shared/document';
import { vec } from '../../../shared/geometry';
import type { Vec } from '../../../shared/geometry';
import { port } from '../../orbits/model/ports';

/**
 * 随港口运动的磁环：环心与港口共轨，环体轴随港口自旋角速度转动。
 * 所有几何量都在星系惯性系中给出，取电核算另在环体相对系中进行。
 */
export interface RingState {
  center: Vec;
  /** 环心（港口）惯性系速度 */
  velocity: Vec;
  /** 环心加速度，用于非惯性相对系能量台账 */
  acceleration: Vec;
  /** 环体磁场轴方向角（随港口转动） */
  axisAngle: number;
  /** 港口角速度 */
  omega: number;
  /** 场强高斯衰减尺度 */
  sigma: number;
}

export interface RingSpec {
  portId: PortId;
  sigma: number;
  /** 线圈与场的耦合系数（面积×场强折算） */
  coupling: number;
  /** 判定进入磁环影响区的倍数（相对 sigma） */
  influence: number;
}

export const RING_SPECS: Record<PortId, RingSpec> = {
  dawn: { portId: 'dawn', sigma: 12, coupling: 9.5, influence: 2.6 },
  jade: { portId: 'jade', sigma: 14, coupling: 10.5, influence: 2.6 },
  ember: { portId: 'ember', sigma: 16, coupling: 11.5, influence: 2.6 },
};

export function ringState(portId: PortId, time: number): RingState {
  const item = port(portId);
  const omega = (Math.PI * 2) / item.period;
  const angle = item.phase + time * omega;
  const radius = item.radius;
  const center = vec(Math.cos(angle) * radius, Math.sin(angle) * radius);
  const velocity = vec(-omega * center.y, omega * center.x);
  // 匀速圆周运动加速度指向星系中心
  const acceleration = vec(-omega * omega * center.x, -omega * omega * center.y);
  const spec = RING_SPECS[portId];
  return {
    center,
    velocity,
    acceleration,
    axisAngle: angle + Math.PI / 2,
    omega,
    sigma: spec.sigma,
  };
}

export const influenceRadius = (portId: PortId) =>
  RING_SPECS[portId].sigma * RING_SPECS[portId].influence;
