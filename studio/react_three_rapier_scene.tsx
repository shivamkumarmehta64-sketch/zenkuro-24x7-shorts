/**
 * @ZenkuroAnime — React Three Rapier (v2) 3D Physics Debris & Rank Monolith Impact Scene.
 * Target canvas: 1080x1920 @ 30fps (pair with @react-three/fiber v9 + React 19).
 *
 * Install in your Remotion/Vite WebGL capture project:
 *   npm install three @react-three/fiber @react-three/rapier
 */
import React, { useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics, RigidBody, CuboidCollider, type RapierRigidBody } from '@react-three/rapier';

export interface MonolithImpactProps {
  /** Frame index from Output/beats.json when shockwave triggers (default 51 = 1.7s @ 30fps) */
  impactFrame?: number;
  currentFrame?: number;
}

const DEBRIS_OFFSETS: Array<[number, number, number]> = [
  [-0.9, 1.4, 0.2],
  [0.85, 1.8, -0.3],
  [-0.4, 2.3, -0.7],
  [0.5, 2.6, 0.6],
  [0.0, 3.1, -0.2],
  [-1.2, 2.0, -0.5],
  [1.1, 1.5, 0.4],
];

function ImpactDebris({ impactTriggered }: { impactTriggered: boolean }) {
  const bodies = useRef<Array<RapierRigidBody | null>>([]);

  useEffect(() => {
    if (!impactTriggered) return;
    bodies.current.forEach((body, idx) => {
      if (!body) return;
      const angle = (idx / DEBRIS_OFFSETS.length) * Math.PI * 2;
      body.applyImpulse(
        {
          x: Math.cos(angle) * 6.5,
          y: 7.5 + (idx % 3) * 1.4,
          z: Math.sin(angle) * 6.5,
        },
        true
      );
    });
  }, [impactTriggered]);

  return (
    <>
      {DEBRIS_OFFSETS.map((pos, idx) => (
        <RigidBody
          key={idx}
          ref={(el) => {
            bodies.current[idx] = el;
          }}
          position={pos}
          restitution={0.42}
          friction={0.65}
          colliders="cuboid"
        >
          <mesh castShadow>
            <boxGeometry args={[0.38, 0.38, 0.38]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#FF2D38' : '#1E2438'}
              emissive={idx % 2 === 0 ? '#FF2D38' : '#000000'}
              emissiveIntensity={idx % 2 === 0 ? 1.8 : 0}
              metalness={0.8}
              roughness={0.25}
            />
          </mesh>
        </RigidBody>
      ))}
    </>
  );
}

export function ZenkuroRapierImpactScene({ impactFrame = 51, currentFrame = 0 }: MonolithImpactProps) {
  const impactTriggered = currentFrame >= impactFrame;

  return (
    <div style={{ width: 1080, height: 1920, background: '#080A12' }}>
      <Canvas
        shadows
        camera={{ position: [0, 3.2, 8.8], fov: 42, near: 0.1, far: 60 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
      >
        <color attach="background" args={['#080A12']} />
        <fog attach="fog" args={['#080A12', 9, 24]} />

        <ambientLight intensity={0.35} />
        <directionalLight position={[4, 7, 4]} intensity={2.2} color="#FFCC66" castShadow />
        <pointLight position={[-4, 3, 1]} intensity={14} color="#FF2D38" />

        <Physics gravity={[0, -14, 0]} timeStep={1 / 60}>
          {/* Falling #1 rank monolith */}
          <RigidBody position={[0, 6.2, 0]} restitution={0.22} friction={0.8} colliders="cuboid">
            <mesh castShadow receiveShadow>
              <boxGeometry args={[1.6, 3.2, 0.85]} />
              <meshStandardMaterial color="#111626" metalness={0.88} roughness={0.2} />
            </mesh>
          </RigidBody>

          <ImpactDebris impactTriggered={impactTriggered} />

          {/* Obsidian arena floor */}
          <RigidBody type="fixed" position={[0, -0.25, 0]} restitution={0.25}>
            <CuboidCollider args={[12, 0.25, 12]} />
            <mesh receiveShadow>
              <boxGeometry args={[24, 0.5, 24]} />
              <meshStandardMaterial color="#0D111D" metalness={0.65} roughness={0.3} />
            </mesh>
          </RigidBody>
        </Physics>
      </Canvas>
    </div>
  );
}
