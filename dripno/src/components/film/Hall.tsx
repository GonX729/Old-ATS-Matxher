'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import { tiled, useTextures } from './assets';

/** A box whose UVs are in world units, so concrete never stretches. */
function slab(w: number, h: number, d: number, texel = 14) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5;
    uv.setXY(i, (ax ? p.getZ(i) : p.getX(i)) / texel, (ay ? p.getZ(i) : p.getY(i)) / texel);
  }
  return g;
}

const BLOCKS: { s: [number, number, number]; p: [number, number, number]; r?: number }[] = [
  // back wall in three offset monoliths, with a tall slit between two of them
  { s: [34, 70, 8], p: [-42, 35, -34], r: 0.9 },
  { s: [30, 70, 8], p: [-58, 35, 4], r: 1.0 },
  { s: [26, 46, 14], p: [-14, 23, -58], r: 0.6 },
  // columns
  { s: [6, 70, 6], p: [6, 35, -36], r: 0.3 },
  { s: [6, 70, 6], p: [-34, 35, 26], r: 0.3 },
  { s: [6, 70, 6], p: [30, 35, -44], r: 0.3 },
  // stair-stepped plinths behind the figure
  { s: [22, 1.4, 14], p: [-24, 0.7, -16], r: 0.78 },
  { s: [22, 2.8, 8], p: [-29, 1.4, -20], r: 0.78 },
  // ceiling beams
  { s: [90, 5, 5], p: [-10, 44, -12], r: 0.78 },
  { s: [90, 5, 5], p: [-26, 44, -28], r: 0.78 },
];

const beamShader = {
  vertexShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  // Soft-edged shaft with slow dust drifting through it.
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform float uPower; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.4);
      float dust = 0.65 + 0.35 * n(vec2(vUv.x * 14.0 + uTime * 0.05, vUv.y * 5.0 + uTime * 0.12));
      float fall = smoothstep(0.0, 0.35, vUv.y) * mix(0.35, 1.0, vUv.y);
      gl_FragColor = vec4(vec3(0.82, 0.88, 1.0) * edge * dust * fall * uPower, 1.0);
    }`,
};

export function Hall() {
  const t = useTextures();
  const root = useRef<THREE.Group>(null);
  const geos = useMemo(() => BLOCKS.map((b) => slab(...b.s)), []);
  const wall = useMemo(
    () => new THREE.MeshStandardMaterial({ map: t.concrete, normalMap: t.concreteN, normalScale: new THREE.Vector2(0.9, 0.9), color: '#8b8c90', roughness: 0.86 }),
    [t],
  );
  const floor = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: tiled(t.floor, 12), normalMap: tiled(t.floorN, 12), normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: tiled(t.floorR, 12), roughness: 1, color: '#6e6f73', metalness: 0.1,
      }),
    [t],
  );
  const beam = useMemo(
    () =>
      new THREE.ShaderMaterial({
        ...beamShader, uniforms: { uTime: { value: 0 }, uPower: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      }),
    [],
  );
  useFrame(({ clock }) => {
    root.current!.visible = film.hall > 0.5;
    beam.uniforms.uTime.value = clock.elapsedTime;
    beam.uniforms.uPower.value = 0.075 * film.beam;
  });
  return (
    <group ref={root}>
      <mesh rotation-x={-Math.PI / 2} material={floor} receiveShadow>
        <planeGeometry args={[320, 320]} />
      </mesh>
      {BLOCKS.map((b, i) => (
        <mesh key={i} geometry={geos[i]} material={wall} position={b.p} rotation-y={b.r ?? 0} receiveShadow />
      ))}
      <mesh position={[-9, 25, -10]} rotation={[0.18, 0, -0.42]} material={beam}>
        <cylinderGeometry args={[2.2, 9.5, 54, 40, 1, true]} />
      </mesh>
      <mesh position={[-24, 25, 8]} rotation={[0.1, 0, -0.42]} material={beam}>
        <cylinderGeometry args={[1.4, 6.5, 54, 32, 1, true]} />
      </mesh>
    </group>
  );
}
