import { useEffect, useRef } from 'react';
import { FIELD_HEIGHT, FIELD_WIDTH, stars } from '../../orbits/lib/field';
import { PORTS } from '../../orbits/model/ports';
import { portState } from '../../orbits/lib/ephemeris';
import { influenceRadius, ringState } from '../model/ring';
import type { EngineOutput } from '../engine';
import type { InductionStatus } from '../model/circuit';

export const STATUS_COLORS: Record<InductionStatus, string> = {
  idle: '#5d6e74',
  open: '#5d6e74',
  charging: '#86d7ae',
  limited: '#e9b868',
  full: '#e99d8e',
};

interface Props {
  trial: EngineOutput;
  cursor: number;
  ringPort: 'dawn' | 'jade' | 'ember';
}

const locate = (trial: EngineOutput, time: number) => {
  const { times } = trial;
  let index = times.findIndex(t => t >= time);
  if (index === -1) index = times.length - 1;
  if (index === 0) return { position: trial.positions[0], velocity: trial.velocities[0] };
  const before = index - 1;
  const fraction = (time - times[before]) / (times[index] - times[before]);
  return {
    position: {
      x: trial.positions[before].x + (trial.positions[index].x - trial.positions[before].x) * fraction,
      y: trial.positions[before].y + (trial.positions[index].y - trial.positions[before].y) * fraction,
    },
    velocity: {
      x: trial.velocities[before].x + (trial.velocities[index].x - trial.velocities[before].x) * fraction,
      y: trial.velocities[before].y + (trial.velocities[index].y - trial.velocities[before].y) * fraction,
    },
  };
};

export function InductionCanvas({ trial, cursor, ringPort }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.fillStyle = '#0b1317';
    ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
    for (const star of stars) {
      ctx.fillStyle = 'rgba(183,210,220,' + star.alpha + ')';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.save();
    ctx.translate(FIELD_WIDTH / 2, FIELD_HEIGHT / 2);
    ctx.strokeStyle = '#203039';
    ctx.setLineDash([3, 6]);
    for (const item of PORTS) {
      ctx.beginPath();
      ctx.arc(0, 0, item.radius, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 磁环影响区与环体轴
    const ring = ringState(ringPort, cursor);
    const influence = influenceRadius(ringPort);
    ctx.strokeStyle = 'rgba(141,200,224,.55)';
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(ring.center.x, ring.center.y, influence, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(141,200,224,.8)';
    ctx.beginPath();
    ctx.moveTo(ring.center.x - Math.cos(ring.axisAngle) * 12, ring.center.y - Math.sin(ring.axisAngle) * 12);
    ctx.lineTo(ring.center.x + Math.cos(ring.axisAngle) * 12, ring.center.y + Math.sin(ring.axisAngle) * 12);
    ctx.stroke();

    // 港口
    for (const item of PORTS) {
      const { position } = portState(item.id, cursor);
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(position.x, position.y, item.id === ringPort ? 6 : 4.5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.font = '600 12px system-ui';
      ctx.fillText(item.name, position.x + 12, position.y - 10);
    }

    // 按取电状态着色的航迹
    ctx.lineWidth = 2;
    for (let i = 0; i < trial.power.length; i++) {
      if (trial.times[i + 1] > cursor) break;
      const a = trial.positions[i];
      const b = trial.positions[i + 1];
      ctx.strokeStyle = STATUS_COLORS[trial.power[i].status];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.lineWidth = 1;

    // 飞船
    const { position, velocity } = locate(trial, cursor);
    ctx.translate(position.x, position.y);
    ctx.rotate(Math.atan2(velocity.y, velocity.x));
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [trial, cursor, ringPort]);

  return <canvas ref={canvas} width={FIELD_WIDTH * 2} height={FIELD_HEIGHT * 2} role="img" aria-label="磁环取电试航航图" />;
}
