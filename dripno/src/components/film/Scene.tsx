'use client';
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import { COLORWAYS } from '@/data/colorways';
import { useFilm } from '@/lib/store';
import type { Tier } from '@/lib/quality';
import { tiled, useTextures } from './assets';
import { CameraRig } from './CameraRig';
import { Collection } from './Collection';
import { Effects } from './Effects';
import { Figure } from './Figure';
import { Hall } from './Hall';
import { Lights } from './Lights';
import { useSneakerMaterials } from './materials';
import { Notes } from './Notes';
import { HeroSneaker } from './Sneaker';
import { Word } from './Word';

const deg = (d: number) => (d * Math.PI) / 180;

function World({ tier }: { tier: Tier }) {
  const t = useTextures();
  const portrait = useThree((s) => s.size.width / s.size.height < 0.8);
  const colorway = useFilm((s) => s.colorway);
  const shoes = useSneakerMaterials(COLORWAYS[colorway], tier);
  const figure = useRef<THREE.Group>(null), studio = useRef<THREE.Group>(null);

  const type = useMemo(() => {
    const m = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
    return {
      concrete: m({ color: '#c3c4c8', normalMap: tiled(t.concreteN, 0.5), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.74 }),
      silver: m({ color: '#c6c9ce', metalness: 0.92, roughness: 0.3, normalMap: tiled(t.floorN, 0.8), normalScale: new THREE.Vector2(0.18, 0.18), envMapIntensity: 1.5 }),
      char: m({ color: '#5c5d62', metalness: 0.55, roughness: 0.42, envMapIntensity: 1.6 }),
      red: m({ color: '#c0120f', roughness: 0.5, metalness: 0.1, emissive: '#c0120f', emissiveIntensity: 0.3 }),
      paint: m({ color: '#e6e3dc', roughness: 0.7 }),
    };
  }, [t]);

  useFrame(() => {
    figure.current!.visible = film.figure > 0.5;
    studio.current!.visible = film.studio > 0.5;
  });
  const back = (d: number, az: number, y: number): [number, number, number] => [-Math.sin(deg(az)) * d, y, -Math.cos(deg(az)) * d];

  return (
    <>
      <Hall />
      <group ref={figure}>
        <Figure shoes={shoes} tier={tier} />
      </group>
      <group ref={studio}>
        <HeroSneaker mats={shoes} tier={tier} />
      </group>
      <Collection tier={tier} portrait={portrait} />

      <Word id="afterHours" lines={portrait ? ['AFTER', 'HOURS'] : ['AFTER HOURS']} height={portrait ? 7 : 8.3} move="rise" depth={2.6} material={type.concrete}
        position={back(portrait ? 8 : 9, 57, portrait ? 3.4 : 4.4)} rotation-y={deg(57)} leading={1.12} />
      {/* Stretched like road marking, to be read from a low lens. */}
      <group position={[3.4, 0.012, 4.6]} rotation-y={deg(36)}>
        <Word id="streets" lines={['BUILT FOR', 'THE STREETS']} height={1.35} leading={1.14} move="paint" depth={0.05} material={type.paint} rotation-x={-Math.PI / 2} scale={[1, 2.1, 1]} position={[0, 0, 1.3]} />
      </group>
      <Word id="vector" lines={['VECTOR']} height={portrait ? 1.75 : 3.9} move="depth" depth={1.6} material={type.silver} position={[0, portrait ? 1.7 : -1.15, -5.5]} />
      <Word id="runner" lines={portrait ? ['INSIDE', 'THE', 'RUNNER'] : ['INSIDE THE', 'RUNNER']} height={portrait ? 2.05 : 3.7} leading={1.1} move="depth" depth={1.4} material={type.char}
        position={portrait ? [-4.1, -0.4, -6.9] : [-4.2, -1.7, -6.9]} rotation-y={deg(24)} />
      <Word id="shell" lines={portrait ? ['SIGNAL', 'SHELL'] : ['SIGNAL SHELL']} height={portrait ? 6.6 : 8} move="drop" depth={2.4} material={type.silver}
        position={back(portrait ? 8 : 9, 44, portrait ? 3.6 : 4.6)} rotation-y={deg(44)} leading={1.12} />
      <Word id="drop" lines={portrait ? ['SHOP', 'THE DROP'] : ['SHOP THE DROP']} height={portrait ? 5.4 : 7.2} move="rise" depth={2.4} material={type.red}
        position={back(portrait ? 9 : 11, 40, portrait ? 11 : 5.2)} rotation-y={deg(40)} leading={1.12} />
    </>
  );
}

/** Compile every material up front, so no scene hitches the first time it appears. */
function Warmup() {
  const { gl, scene, camera } = useThree();
  const setReady = useFilm((s) => s.setReady);
  useEffect(() => {
    let live = true;
    const hidden: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    const done = () => live && requestAnimationFrame(() => requestAnimationFrame(() => live && setReady()));
    gl.compileAsync(scene, camera).then(done, done);
    hidden.forEach((o) => (o.visible = false));
    return () => {
      live = false;
    };
  }, [gl, scene, camera, setReady]);
  return null;
}

export default function Scene({ tier, active, onLost }: { tier: Tier; active: boolean; onLost: () => void }) {
  const [dpr, setDpr] = useState(tier === 'high' ? 1.5 : 1.25);
  const max = tier === 'high' ? 1.75 : 1.5;
  // `?capture` pins the resolution so tests/shoot.mjs gets full-quality stills on any machine.
  const [adaptive] = useState(() => !new URLSearchParams(location.search).has('capture'));
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={dpr}
      shadows={'percentage'}
      camera={{ fov: 30, near: 0.1, far: 260, position: [40, 10, 25] }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, toneMapping: THREE.NoToneMapping }}
      onCreated={({ gl, scene }) => {
        scene.background = new THREE.Color('#060607');
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onLost();
        });
      }}
      aria-hidden
    >
      {adaptive && (
        <PerformanceMonitor
          ms={300}
          bounds={() => [48, 58]}
          flipflops={4}
          onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))}
          onIncline={() => setDpr((d) => Math.min(max, d + 0.25))}
          onFallback={() => setDpr(1)}
        />
      )}
      <CameraRig />
      <Lights tier={tier} />
      <Suspense fallback={null}>
        <World tier={tier} />
        <Notes />
        <Warmup />
      </Suspense>
      <Effects tier={tier} />
    </Canvas>
  );
}
