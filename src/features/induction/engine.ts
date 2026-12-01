import type { PortId } from '../../shared/document';
import type { Vec } from '../../shared/geometry';
import { add, length, scale, sub } from '../../shared/geometry';
import { portState } from '../orbits/lib/ephemeris';
import { DEFAULT_BATTERY } from './model/circuit';
import type { BatterySpec, InductionStatus, LoadLevel } from './model/circuit';
import { solveCircuit } from './model/circuit';
import { AUTO_COIL, brakingForce, sampleInduction } from './lib/emf';
import type { CoilHeading } from './lib/emf';
import { influenceRadius, ringState } from './model/ring';
import type { CrossingLedger, HarvesterConfig, PowerFrame, TimelineSpan } from './model/ledger';
import { STATUS_LABEL } from './model/ledger';

export interface BurnEvent {
  time: number;
  delta: Vec;
}

export interface DockingRule {
  /** 进入此距离且相对速度达标即判定交会成功 */
  captureRadius: number;
  captureSpeed: number;
  /** true：进入捕获窗时自动把相对速度匹配到环速（交会制动，类比 guidedBrake） */
  autoMatch: boolean;
}

export interface EngineInput {
  config: HarvesterConfig;
  mass: number;
  start: number;
  end: number;
  initialPosition: Vec;
  initialVelocity: Vec;
  burns?: readonly BurnEvent[];
  battery?: BatterySpec;
  docking?: DockingRule;
  /** 宏观采样步长（与航次台账步长一致） */
  step?: number;
  /** 每个采样步长内的电磁积分子步数 */
  substeps?: number;
}

export interface DockEvent {
  time: number;
  position: Vec;
  /** 对接前的相对速度 */
  relativeSpeed: number;
}

export interface EngineOutput {
  times: number[];
  positions: Vec[];
  velocities: Vec[];
  power: PowerFrame[];
  ledger: CrossingLedger | null;
  dock: DockEvent | null;
}

const headingOf = (config: HarvesterConfig): CoilHeading =>
  config.fixedAxis === null ? AUTO_COIL : { mode: 'fixed', angle: config.fixedAxis };

/** 半开区间积分：把 [start,end] 切成子步，点火在子步边界精确施加。 */
export function simulateInduction(input: EngineInput): EngineOutput {
  const { config, mass, start, end } = input;
  const step = input.step ?? 2;
  const substeps = input.substeps ?? 8;
  const battery = input.battery ?? DEFAULT_BATTERY;
  const burns = [...(input.burns ?? [])].sort((a, b) => a.time - b.time);
  const heading = headingOf(config);
  const ringId: PortId = config.ringPort;
  const influence = influenceRadius(ringId);

  let position = { ...input.initialPosition };
  let velocity = { ...input.initialVelocity };
  let charge = Math.min(config.initialCharge, battery.capacity);
  let time = start;

  const times: number[] = [time];
  const positions: Vec[] = [{ ...position }];
  const velocities: Vec[] = [{ ...velocity }];
  const power: PowerFrame[] = [];
  let dock: DockEvent | null = null;

  // 台账累加器
  let inside = false;
  let enter = 0;
  let closest = Infinity;
  let headingIn = 0;
  let eStored = 0;
  let eHeat = 0;
  let eForegone = 0;
  let wRelative = 0;
  let wWorld = 0;
  let wTransport = 0;
  let entryWorldSpeed = 0;
  let entryRelativeSpeed = 0;
  // 对接（化学推进）前的状态快照：动能核对只统计电磁作用，不混入对接点火
  let preDockWorldSpeed: number | null = null;
  let preDockRelativeSpeed: number | null = null;
  let preDockTime: number | null = null;
  let spans: TimelineSpan[] = [];
  let spanStatus: InductionStatus | null = null;
  let spanStart = start;

  const recordStatus = (next: InductionStatus, at: number) => {
    if (next === spanStatus) return;
    if (spanStatus !== null) spans.push({ start: spanStart, end: at, status: spanStatus, label: STATUS_LABEL[spanStatus] });
    spanStatus = next;
    spanStart = at;
  };

  const sampleAt = (at: number, window: number, status: InductionStatus, emf: number, current: number,
    mechanicalE: number, chargeE: number, heatE: number, foregoneE: number): PowerFrame => {
    const ring = ringState(ringId, at);
    const rel = sub(velocity, ring.velocity);
    return {
      time: at, status, charge, emf, current,
      relativeSpeed: length(rel), range: length(sub(position, ring.center)),
      mechanicalPower: mechanicalE / window, chargePower: chargeE / window,
      heatPower: heatE / window, foregonePower: foregoneE / window,
    };
  };

  const macroCount = Math.max(1, Math.round((end - start) / step));
  const h = (end - start) / macroCount;
  let burnIndex = 0;
  // 取窗口内出现次数最多的状态作为宏帧状态，避免跨状态窗口只保留末态
  const dominant = (counts: Map<InductionStatus, number>): InductionStatus => {
    let best: InductionStatus = 'idle';
    let bestCount = -1;
    for (const [status, count] of counts) if (count > bestCount) { best = status; bestCount = count; }
    return best;
  };

  for (let m = 0; m < macroCount; m++) {
    const macroEnd = Math.min(end, start + (m + 1) * h);
    const dt = (macroEnd - time) / substeps;
    let macroMechanical = 0;
    let macroCharge = 0;
    let macroHeat = 0;
    let macroForegone = 0;
    let macroEmf = 0;
    let macroCurrent = 0;
    let activeSubs = 0;
    const statusCounts = new Map<InductionStatus, number>();

    const windowStart = time;
    for (let s = 0; s < substeps; s++) {
      // 到达点火时刻：瞬时改变速度（化学燃料推进，与取电独立）
      while (burnIndex < burns.length && burns[burnIndex].time <= time + 1e-9) {
        velocity = add(velocity, burns[burnIndex].delta);
        burnIndex++;
      }

      const midTime = time + dt / 2;
      const sample = sampleInduction(ringId, midTime, position, velocity, heading);
      const range = length(sub(position, sample.ring.center));
      const wasInside = inside;
      if (range <= influence) {
        if (!inside) {
          inside = true;
          enter = time;
          headingIn = Math.atan2(sample.relativeVelocity.y, sample.relativeVelocity.x);
          entryWorldSpeed = length(velocity);
          entryRelativeSpeed = length(sample.relativeVelocity);
        }
        closest = Math.min(closest, range);
      }

      const circuit = solveCircuit(sample.emf, charge, { battery, load: config.load });
      const force = inside ? brakingForce(sample, circuit.current) : { x: 0, y: 0 };
      const status: InductionStatus = inside ? circuit.status : 'idle';

      // 交会：进入捕获窗后，自动对接则把相对速度匹配到环速（化学推进，与取电独立）；
      // 否则仅记录掠过，保留高相对速度 → 错过交会。docking 缺省时完全不做交会判定。
      if (!dock && input.docking && range <= input.docking.captureRadius) {
        const relNow = sub(velocity, sample.ring.velocity);
        const relSpeed = length(relNow);
        if (input.docking.autoMatch) {
          preDockWorldSpeed = length(velocity);
          preDockRelativeSpeed = relSpeed;
          preDockTime = time;
          velocity = { ...sample.ring.velocity };
          dock = { time, position: { ...position }, relativeSpeed: relSpeed };
        } else if (relSpeed <= input.docking.captureSpeed) {
          dock = { time, position: { ...position }, relativeSpeed: relSpeed };
        }
      }
      if (inside) {
        activeSubs++;
        statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
        macroEmf += circuit.emf;
        macroCurrent += circuit.current;
        macroMechanical += circuit.mechanicalPower * dt;
        macroCharge += circuit.chargePower * dt;
        macroHeat += circuit.heatPower * dt;
        macroForegone += circuit.foregonePower * dt;
        eStored += circuit.chargePower * dt;
        eHeat += circuit.heatPower * dt;
        eForegone += circuit.foregonePower * dt;
        wRelative += circuit.mechanicalPower * dt;
        // 世界系力功 ∫F·v_world dt
        wWorld += (force.x * velocity.x + force.y * velocity.y) * dt;
        // 环心加速搬运功 ∫m a_ring·v_rel dt（非惯性系赝力做功）
        wTransport += mass * (sample.ring.acceleration.x * sample.relativeVelocity.x
          + sample.ring.acceleration.y * sample.relativeVelocity.y) * dt;
        recordStatus(status, time);
      } else if (wasInside) {
        recordStatus('idle', time);
      }

      // 半隐式欧拉积分：a = F/m（影响区外无制动力、不充电）
      velocity = add(velocity, scale(force, dt / mass));
      position = add(position, scale(velocity, dt));
      if (inside) charge = Math.min(battery.capacity, charge + circuit.chargePower * dt);
      time += dt;
      if (dock) break;
    }
    if (dock) {
      const window = time - windowStart;
      power.push(sampleAt(
        time, Math.max(window, 1e-9), dominant(statusCounts),
        activeSubs ? macroEmf / activeSubs : 0,
        activeSubs ? macroCurrent / activeSubs : 0,
        macroMechanical, macroCharge, macroHeat, macroForegone,
      ));
      times.push(time);
      positions.push({ ...position });
      velocities.push({ ...velocity });
      break;
    }

    const window = time - windowStart;
    power.push(sampleAt(
      time, window, dominant(statusCounts),
      activeSubs ? macroEmf / activeSubs : 0,
      activeSubs ? macroCurrent / activeSubs : 0,
      macroMechanical, macroCharge, macroHeat, macroForegone,
    ));
    times.push(time);
    positions.push({ ...position });
    velocities.push({ ...velocity });
  }

  while (burnIndex < burns.length) {
    velocity = add(velocity, burns[burnIndex].delta);
    burnIndex++;
  }

  let ledger: CrossingLedger | null = null;
  if (inside || spans.length > 0) {
    if (spanStatus !== null) spans.push({ start: spanStart, end: time, status: spanStatus, label: STATUS_LABEL[spanStatus] });
    spans = spans.filter(span => span.status !== 'idle');
    // 相对系能量核对：净制动功恒等于入账 + 焦耳热（与世界系动能是否增加无关）
    const captured = eStored + eHeat;
    const residual = Math.abs(wRelative - captured) / Math.max(1e-9, wRelative);
    const exitRing = ringState(ringId, preDockTime ?? time);
    const exitWorldSpeed = preDockWorldSpeed ?? length(velocity);
    const exitRelativeSpeed = preDockRelativeSpeed ?? length(sub(velocity, exitRing.velocity));
    const worldKineticDelta = 0.5 * mass * (exitWorldSpeed ** 2 - entryWorldSpeed ** 2);
    const relativeKineticDelta = 0.5 * mass * (exitRelativeSpeed ** 2 - entryRelativeSpeed ** 2);
    ledger = {
      ringPort: ringId, enter, exit: time, closestRange: closest, headingIn,
      energyStored: eStored, energyHeat: eHeat, energyForegone: eForegone,
      netRelativeWork: wRelative, worldWork: wWorld, worldKineticDelta,
      relativeKineticDelta, frameTransportWork: wTransport, residual, spans,
    };
  }

  return { times, positions, velocities, power, ledger, dock };
}

/** 便捷封装：用某港口在某时刻的运动学状态初始化引擎。 */
export function initialKinematics(portId: PortId, time: number) {
  return portState(portId, time);
}
