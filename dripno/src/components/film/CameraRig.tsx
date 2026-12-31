'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import { samplePose } from '@/animations/shots';
import { PARTS, partById } from '@/data/components';
import { useFilm } from '@/lib/store';
import { partLift } from './Sneaker';

const D = Math.PI / 180;
/** Shared with the focus-puller in Effects. */
export const lens = { focus: 40, dof: 10, bokeh: 2 };

export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const v = useMemo(() => ({ pose: [] as number[], target: new THREE.Vector3(), pos: new THREE.Vector3(), mouse: new THREE.Vector2(), last: null as string | null }), []);

  useFrame(({ size, pointer }, dt) => {
    const portrait = size.width / size.height < 0.8;
    const s = samplePose(film.p, portrait, v.pose);
    let [tx, ty, tz, az, el, r, fov, roll, focus, dof, bokeh] = s;

    // Between phone and widescreen, back off so the composition still fits.
    const aspect = size.width / size.height;
    if (!portrait && aspect < 1.5) r *= THREE.MathUtils.lerp(1.45, 1, (aspect - 0.8) / 0.7);

    const part = useFilm.getState().part;
    if (part) v.last = part;
    if (film.partFocus > 0.0001 && v.last) {
      const p = partById(v.last as (typeof PARTS)[number]['id']);
      const w = film.partFocus, i = PARTS.indexOf(p), k = portrait ? 1.7 : 1;
      const mix = (a: number, b: number) => a + (b - a) * w;
      tx = mix(tx, p.focus.at[0]); ty = mix(ty, p.focus.at[1] + partLift(i)); tz = mix(tz, p.focus.at[2]);
      az = mix(az, p.focus.az); el = mix(el, p.focus.el); r = mix(r, p.focus.r * k);
      dof = mix(dof, 2.2); bokeh = mix(bokeh, 4); roll = mix(roll, 0);
    }

    // A hint of parallax from the pointer, scaled to the shot so macros stay steady.
    const damp = 1 - Math.exp(-dt * 3);
    v.mouse.x += (pointer.x - v.mouse.x) * damp;
    v.mouse.y += (pointer.y - v.mouse.y) * damp;
    az += v.mouse.x * 1.6;
    el = Math.max(el - v.mouse.y * 0.9, film.hall > 0.5 ? 0.6 : -89);

    const a = az * D, e = el * D;
    v.target.set(tx, ty, tz);
    v.pos.set(tx + r * Math.sin(a) * Math.cos(e), ty + r * Math.sin(e), tz + r * Math.cos(a) * Math.cos(e));
    if (film.hall > 0.5) v.pos.y = Math.max(v.pos.y, 0.35);
    camera.position.copy(v.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(v.target);
    camera.rotateZ(roll * D);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    lens.focus = r + focus;
    lens.dof = dof;
    lens.bokeh = bokeh;
  }, -1);
  return null;
}
