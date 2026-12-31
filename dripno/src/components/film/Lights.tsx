'use client';
import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import type { Tier } from '@/lib/quality';

/**
 * Four lights for the whole film. They are moved and dimmed rather than mounted
 * and unmounted, because changing the light count recompiles every shader.
 */
export function Lights({ tier }: { tier: Tier }) {
  const scene = useThree((s) => s.scene);
  const key = useRef<THREE.SpotLight>(null), rim = useRef<THREE.SpotLight>(null), kick = useRef<THREE.SpotLight>(null), red = useRef<THREE.SpotLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const fog = useMemo(() => new THREE.FogExp2('#08080a', 0.01), []);

  useFrame(() => {
    const s = film.subject;
    target.position.set(s.x, s.y, s.z);
    target.updateMatrixWorld();
    for (const [ref, k] of [[key, film.key], [rim, film.rim], [kick, film.kick], [red, film.red]] as const) {
      ref.current!.position.set(s.x + k.x, k.y, s.z + k.z);
      ref.current!.intensity = k.i;
    }
    // Keep shadow resolution on the subject: a sneaker needs a far tighter frustum than a figure.
    const l = key.current!, d = l.position.distanceTo(target.position);
    const near = Math.max(0.5, d * 0.35), far = d * 2.4;
    if (Math.abs(l.shadow.camera.near - near) > 0.05 * near) {
      l.shadow.camera.near = near;
      l.shadow.camera.far = far;
      l.shadow.camera.updateProjectionMatrix();
    }
    l.shadow.normalBias = 0.0016 * d;
    scene.environmentIntensity = film.env;
    fog.density = film.fog;
    scene.fog = fog;
  });

  const size = tier === 'high' ? 2048 : 1024;
  return (
    <>
      <primitive object={target} />
      <spotLight ref={key} target={target} color="#fff3e4" angle={0.62} penumbra={0.9} decay={2} castShadow shadow-mapSize={[size, size]} shadow-bias={-0.0004} shadow-radius={5} />
      <spotLight ref={rim} target={target} color="#dfe8ff" angle={0.7} penumbra={1} decay={2} />
      <spotLight ref={kick} target={target} color="#eef1f5" angle={0.8} penumbra={1} decay={2} />
      <spotLight ref={red} target={target} color="#ff2a20" angle={0.8} penumbra={1} decay={2} />
      {/* A studio, not a skybox: strips and a top box, baked once into an HDR environment map. */}
      <Environment frames={1} resolution={tier === 'high' ? 512 : 256} background={false}>
        <color attach="background" args={['#050506']} />
        <Lightformer form="rect" intensity={2.6} position={[0, 6, 1]} rotation-x={Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={7} position={[-6, 1.5, -2.5]} rotation-y={Math.PI / 2.4} scale={[0.7, 7, 1]} />
        <Lightformer form="rect" intensity={5} position={[6, 1.5, -3]} rotation-y={-Math.PI / 2.4} scale={[0.5, 7, 1]} />
        <Lightformer form="rect" intensity={1.1} position={[3, 0.6, 7]} rotation-y={Math.PI} scale={[5, 1.2, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#ff2a20" position={[-3, -2, 6]} rotation-y={Math.PI} scale={[3, 0.3, 1]} />
      </Environment>
    </>
  );
}
