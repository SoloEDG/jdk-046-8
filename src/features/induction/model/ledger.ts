import type { PortId } from '../../../shared/document';
import type { InductionStatus, LoadLevel } from './circuit';

export interface HarvesterConfig {
  /** 磁环挂在哪个港口（边站） */
  ringPort: PortId;
  /** 取电档位 0-5 */
  load: LoadLevel;
  /** 线圈固定轴角（弧度）；null 表示自动跟随相对速度 */
  fixedAxis: number | null;
  /** 起航时电池电量 */
  initialCharge: number;
}

export interface PowerFrame {
  time: number;
  status: InductionStatus;
  /** 电池电量 */
  charge: number;
  emf: number;
  current: number;
  /** 相对环心速度大小 */
  relativeSpeed: number;
  /** 到环心距离 */
  range: number;
  mechanicalPower: number;
  chargePower: number;
  heatPower: number;
  foregonePower: number;
}

export interface TimelineSpan {
  start: number;
  end: number;
  status: InductionStatus;
  label: string;
}

/**
 * 一次穿越磁环的净功台账。
 * 关键：储电按相对环体的运动与能量交换核对，而非世界坐标动能。
 */
export interface CrossingLedger {
  ringPort: PortId;
  enter: number;
  exit: number;
  closestRange: number;
  /** 穿越方向（相对环心的入射速度方向角，弧度） */
  headingIn: number;
  /** 入账总电能 */
  energyStored: number;
  /** 焦耳热损耗 */
  energyHeat: number;
  /** 限功时主动放弃的潜在制动功 */
  energyForegone: number;
  /** 相对环系的净制动功 ∫F·v_rel dt（正值=被磁环刹掉的相对机械能），恒等于入账+焦耳热 */
  netRelativeWork: number;
  /** 世界系电磁力做功 ∫F·v_world dt，可正可负 */
  worldWork: number;
  /** 世界系动能实测变化 ½m(v末²−v初²)，与世界系力功互为核对 */
  worldKineticDelta: number;
  /** 相对环系动能实测变化 ½m(v_rel,末²−v_rel,初²) */
  relativeKineticDelta: number;
  /** 非惯性相对系中环心加速（搬运/赝力）项 ∫m a_ring·v_rel dt */
  frameTransportWork: number;
  /** 相对系能量恒等式残差：净制动功 −（入账+焦耳热），应在数值容差内为 0 */
  residual: number;
  spans: TimelineSpan[];
}

export const STATUS_LABEL: Record<InductionStatus, string> = {
  idle: '未进入磁环',
  open: '负载断开',
  charging: '取电入账',
  limited: '限功取电',
  full: '储满断开',
};
