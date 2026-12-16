import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GameMode } from '../core/EventBus';
import { ProductDTO } from '../integrations/posContract';
import { Point2D } from '../world/CollisionWorld';
import { InputManager } from '../player/InputManager';
import { CozyArchitecture } from './CozyArchitecture';
import { CozyFixtures } from './CozyFixtures';
import { ModelProducts, ShelfTags } from '../scene/ModelProducts';
import { Room } from '../scene/Room';
import { DoorRuntime, SlidingDoors } from '../scene/SlidingDoors';
import { Street } from '../scene/Street';
import { AdaptiveResolution, EnvCapture, GraphicsQuality, ScreenEffects } from '../scene/SceneLight';
import {
  FlyingItemSpec,
  FlyingProductArcs,
  HoverOutlineHighlighter,
  InstancedStoreProducts
} from './GltfProductCache';
import { GroundedTrolley, TrolleyControlHandle, TrolleyVisualItem } from './GroundedTrolley';
import {
  CHECKOUT_CAM_ANCHOR,
  CHECKOUT_CAM_LOOKAT,
  CHECKOUT_ZONE_CENTER,
  CHECKOUT_ZONE_RADIUS,
  EYE_HEIGHT,
  ItemPlacement,
  START,
  StoreLayoutResult,
  topPiece
} from './StoreLayoutData';
import { PosMonitorCanvas } from './StoreTextures';

export interface HoverTargetState {
  item: ItemPlacement | null;
  door: { id: string; label: string; kind: 'fridge_door' | 'freezer_lid'; isOpen: boolean } | null;
}

export interface SceneBridge {
  pickHovered(): void;
  guideToCheckout(): void;
  resetPlayer(): void;
  setTouchMove(right: number, forward: number, sprint: boolean): void;
  setInputEnabled(enabled: boolean): void;
}

/** Looks slightly up, so the sign is in the picture */
const START_PITCH = 0.06;

const IS_TEST = new URLSearchParams(window.location.search).has('test');

declare global {
  interface Window {
    __shopTest?: {
      setPose(x: number, z: number, yawRad: number, pitchRad: number): void;
      hovered(): { item: string | null; door: string | null };
      player(): { x: number; y: number; z: number; doorOpen: boolean };
      scene: THREE.Scene;
    };
  }
}

interface StoreSceneProps {
  layout: StoreLayoutResult;
  mode: GameMode;
  quality: GraphicsQuality;
  takenUids: Set<string>;
  trolleyItems: TrolleyVisualItem[];
  flights: FlyingItemSpec[];
  hasItemsInCart: boolean;
  posMonitor: PosMonitorCanvas;
  scannerFlash: number;
  beltProduct: ProductDTO | null;
  bridgeRef: React.MutableRefObject<SceneBridge | null>;
  onHoverChange: (target: HoverTargetState) => void;
  onPickItem: (item: ItemPlacement) => void;
  onToggleDoor: (door: DoorRuntime) => void;
  onFlightArrive: (id: number, product: ProductDTO) => void;
  onCheckoutZoneChange: (inside: boolean) => void;
  onCompassUpdate: (distance: number, relativeAngleRad: number) => void;
  onFootstep: () => void;
  /** The automatic door at the entrance starts to open or close */
  onAutoDoor: (opening: boolean) => void;
  onToggleCart: () => void;
  onInteractCheckout: () => void;
  onEscape: () => void;
  /** The shop is fully loaded and lit */
  onReady: () => void;
  /** The computer cannot keep up with the current resolution */
  onSlow: () => void;
}

const StoreSceneImpl: React.FC<StoreSceneProps> = ({
  layout,
  mode,
  quality,
  takenUids,
  trolleyItems,
  flights,
  hasItemsInCart,
  posMonitor,
  scannerFlash,
  beltProduct,
  bridgeRef,
  onHoverChange,
  onPickItem,
  onToggleDoor,
  onFlightArrive,
  onCheckoutZoneChange,
  onCompassUpdate,
  onFootstep,
  onAutoDoor,
  onToggleCart,
  onInteractCheckout,
  onEscape,
  onReady,
  onSlow
}) => {
  const { camera, gl, scene } = useThree();

  // Player kinematic refs (FOV 55, eye height 1.6m, smooth accel/decel & gentle head-bob)
  const playerPos = useRef(new THREE.Vector3(START[0], 0, START[1]));
  const velocity = useRef(new THREE.Vector3());
  const yaw = useRef(0);
  const pitch = useRef(START_PITCH);
  const eyeY = useRef(layout.groundAt(...START) + EYE_HEIGHT);
  const bobTimer = useRef(0);
  const stepAccum = useRef(0);
  const speedRatio = useRef(0);
  const autoPath = useRef<Point2D[]>([]);
  const inZoneRef = useRef(false);
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);
  const fwdVec = useMemo(() => new THREE.Vector3(), []);
  const rightVec = useMemo(() => new THREE.Vector3(), []);

  // Trolley ref
  const trolleyControlRef = useRef<TrolleyControlHandle | null>(null);

  // Pickable registries (instanced meshes + door hit meshes)
  const instancedMap = useRef(new Map<THREE.InstancedMesh, ItemPlacement[]>());
  const doorMap = useRef(new Map<THREE.Object3D, DoorRuntime>());
  const raycaster = useMemo(() => {
    const r = new THREE.Raycaster();
    r.far = 5.0;
    return r;
  }, []);
  const ndc = useMemo(() => new THREE.Vector2(), []);

  // Hovered item & door state for soft outline & UI popup
  const [hoveredItem, setHoveredItem] = useState<ItemPlacement | null>(null);
  const [hoveredDoorId, setHoveredDoorId] = useState<string | null>(null);
  const hoveredItemRef = useRef<ItemPlacement | null>(null);
  const hoveredDoorRef = useRef<DoorRuntime | null>(null);
  const takenRef = useRef(takenUids);
  takenRef.current = takenUids;

  const registerPickMesh = useCallback((mesh: THREE.InstancedMesh, items: ItemPlacement[]) => {
    instancedMap.current.set(mesh, items);
  }, []);
  const unregisterPickMesh = useCallback((mesh: THREE.InstancedMesh) => {
    instancedMap.current.delete(mesh);
  }, []);
  const registerDoorMesh = useCallback((mesh: THREE.Object3D, door: DoorRuntime) => {
    doorMap.current.set(mesh, door);
  }, []);
  const unregisterDoorMesh = useCallback((mesh: THREE.Object3D) => {
    doorMap.current.delete(mesh);
  }, []);

  const raycastAt = useCallback(
    (nx: number, ny: number): { item: ItemPlacement | null; door: DoorRuntime | null } => {
      ndc.set(nx, ny);
      raycaster.setFromCamera(ndc, camera);

      const objects: THREE.Object3D[] = [
        ...Array.from(doorMap.current.keys()),
        ...Array.from(instancedMap.current.keys())
      ];
      const hits = raycaster.intersectObjects(objects, false);

      for (const hit of hits) {
        if (!hit.object.visible) continue;

        const door = doorMap.current.get(hit.object);
        if (door) {
          return { item: null, door };
        }

        const list = instancedMap.current.get(hit.object as THREE.InstancedMesh);
        if (list && hit.instanceId !== undefined) {
          const item = list[hit.instanceId];
          if (item && !takenRef.current.has(item.uid)) {
            return { item: topPiece(layout.items, item, takenRef.current), door: null };
          }
        }
      }
      return { item: null, door: null };
    },
    [camera, layout.items, ndc, raycaster]
  );

  // Latest callbacks refs for InputManager
  const cbRef = useRef({
    onPickItem,
    onToggleDoor,
    onToggleCart,
    onInteractCheckout,
    onEscape
  });
  cbRef.current = { onPickItem, onToggleDoor, onToggleCart, onInteractCheckout, onEscape };

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const inputRef = useRef<InputManager | null>(null);

  useEffect(() => {
    const canvas = gl.domElement;
    const manager = new InputManager(canvas, {
      onPickCenter: () => {
        if (modeRef.current !== 'shopping') return;
        if (hoveredDoorRef.current) {
          cbRef.current.onToggleDoor(hoveredDoorRef.current);
          return;
        }
        if (hoveredItemRef.current) {
          cbRef.current.onPickItem(hoveredItemRef.current);
        }
      },
      onTapPick: (clientX, clientY) => {
        if (modeRef.current !== 'shopping') return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
        const hit = raycastAt(nx, ny);
        if (hit.door) {
          cbRef.current.onToggleDoor(hit.door);
          return;
        }
        if (hit.item) {
          cbRef.current.onPickItem(hit.item);
          return;
        }
        if (!manager.isTouchDevice) {
          manager.requestPointerLock();
        }
      },
      onToggleCart: () => cbRef.current.onToggleCart(),
      onInteractCheckout: () => cbRef.current.onInteractCheckout(),
      onEscape: () => cbRef.current.onEscape(),
      onPointerLockChange: () => {}
    });

    inputRef.current = manager;
    return () => {
      manager.dispose();
      if (inputRef.current === manager) inputRef.current = null;
    };
  }, [gl.domElement, raycastAt]);

  useEffect(() => {
    inputRef.current?.setEnabled(mode === 'shopping');
    if (mode !== 'shopping') {
      hoveredItemRef.current = null;
      hoveredDoorRef.current = null;
      setHoveredItem(null);
      setHoveredDoorId(null);
      onHoverChange({ item: null, door: null });
    } else {
      trolleyControlRef.current?.snap(playerPos.current, yaw.current);
    }
  }, [mode, onHoverChange]);

  // Expose imperative actions to parent React App
  useEffect(() => {
    bridgeRef.current = {
      pickHovered() {
        if (modeRef.current !== 'shopping') return;
        if (hoveredDoorRef.current) {
          cbRef.current.onToggleDoor(hoveredDoorRef.current);
        } else if (hoveredItemRef.current) {
          cbRef.current.onPickItem(hoveredItemRef.current);
        }
      },
      guideToCheckout() {
        autoPath.current = layout.collision.findPath(playerPos.current, CHECKOUT_ZONE_CENTER);
      },
      resetPlayer() {
        playerPos.current.set(START[0], 0, START[1]);
        velocity.current.set(0, 0, 0);
        yaw.current = 0;
        pitch.current = START_PITCH;
        eyeY.current = layout.groundAt(...START) + EYE_HEIGHT;
        autoPath.current = [];
        trolleyControlRef.current?.snap(playerPos.current, yaw.current);
      },
      setTouchMove(right: number, forward: number, sprint: boolean) {
        inputRef.current?.setTouchMove(right, forward, sprint);
      },
      setInputEnabled(enabled: boolean) {
        inputRef.current?.setEnabled(enabled);
      }
    };
  }, [bridgeRef, layout]);

  // Deterministic camera control for automated visual tests (only with ?test in the URL)
  useEffect(() => {
    if (!IS_TEST) return;
    window.__shopTest = {
      setPose(x, z, yawRad, pitchRad) {
        playerPos.current.set(x, 0, z);
        eyeY.current = layout.groundAt(x, z) + EYE_HEIGHT;
        velocity.current.set(0, 0, 0);
        yaw.current = yawRad;
        pitch.current = pitchRad;
        trolleyControlRef.current?.snap(playerPos.current, yawRad);
      },
      hovered: () => ({
        item: hoveredItemRef.current?.product.name ?? null,
        door: hoveredDoorRef.current?.id ?? null
      }),
      player: () => ({ x: playerPos.current.x, y: camera.position.y, z: playerPos.current.z, doorOpen: layout.gate.open }),
      scene
    };
    return () => {
      delete window.__shopTest;
    };
  }, [scene, layout, camera]);

  // Trigger trolley bounce when a new item arrives
  const handleFlightArrive = useCallback(
    (id: number, product: ProductDTO) => {
      trolleyControlRef.current?.triggerBounce();
      onFlightArrive(id, product);
    },
    [onFlightArrive]
  );

  const getDropTarget = useCallback(() => {
    return (
      trolleyControlRef.current?.getDropTarget() ??
      playerPos.current.clone().add(new THREE.Vector3(0, 0.9, -0.8))
    );
  }, []);

  // Hover throttle counter for crisp 60 FPS mobile raycasting
  const hoverTick = useRef(0);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const elapsed = clock.getElapsedTime();

    if (mode === 'title') {
      const a = Math.sin(elapsed * 0.22) * 0.22;
      camera.position.set(1.0 + Math.sin(a) * 2.4, 1.42, 14.4);
      camera.lookAt(0.1, 1.85, 8.5);
      return;
    }

    if (mode === 'checkout' || mode === 'receipt') {
      const alpha = 1 - Math.exp(-6.5 * dt);
      camera.position.lerp(CHECKOUT_CAM_ANCHOR, alpha);
      const q = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().lookAt(camera.position, CHECKOUT_CAM_LOOKAT, new THREE.Vector3(0, 1, 0))
      );
      camera.quaternion.slerp(q, alpha);
      return;
    }

    // Active shopping camera & smooth locomotion (FOV 55, eye height ~1.6m, gentle head-bob)
    const input = inputRef.current;
    if (input && mode === 'shopping') {
      const { dx, dy } = input.consumeLookDelta();
      yaw.current -= dx * 0.0023;
      pitch.current = Math.max(-0.98, Math.min(0.88, pitch.current - dy * 0.0023));

      const move = input.getMoveVector();
      let desiredVx = 0;
      let desiredVz = 0;

      if (Math.abs(move.forward) > 0.02 || Math.abs(move.right) > 0.02) {
        autoPath.current = [];
        const speed = move.sprint ? 4.2 : 3.05;
        fwdVec.set(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
        rightVec.set(Math.cos(yaw.current), 0, -Math.sin(yaw.current));
        const len = Math.hypot(move.forward, move.right);
        const nf = len > 1 ? move.forward / len : move.forward;
        const nr = len > 1 ? move.right / len : move.right;
        desiredVx = (fwdVec.x * nf + rightVec.x * nr) * speed;
        desiredVz = (fwdVec.z * nf + rightVec.z * nr) * speed;
      } else if (autoPath.current.length > 0) {
        const next = autoPath.current[0];
        const toX = next.x - playerPos.current.x;
        const toZ = next.z - playerPos.current.z;
        const dist = Math.hypot(toX, toZ);
        if (dist < (autoPath.current.length > 1 ? 0.25 : 0.45)) {
          autoPath.current.shift();
        } else {
          desiredVx = (toX / dist) * 3.2;
          desiredVz = (toZ / dist) * 3.2;
          const targetYaw = Math.atan2(-toX, -toZ);
          let diff = targetYaw - yaw.current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          yaw.current += diff * Math.min(1, dt * 4.2);
        }
      }

      // Smooth exponential acceleration & deceleration
      const accelDamping = 1 - Math.exp(-10.5 * dt);
      velocity.current.x += (desiredVx - velocity.current.x) * accelDamping;
      velocity.current.z += (desiredVz - velocity.current.z) * accelDamping;

      const resolved = layout.collision.resolve(
        playerPos.current.x + velocity.current.x * dt,
        playerPos.current.z + velocity.current.z * dt,
        0.36
      );
      playerPos.current.x = resolved.x;
      playerPos.current.z = resolved.z;

      const spd = Math.hypot(velocity.current.x, velocity.current.z);
      speedRatio.current = Math.min(1, spd / 3.2);

      if (speedRatio.current > 0.12) {
        bobTimer.current += dt * (7.0 + speedRatio.current * 2.2);
        stepAccum.current += dt * (1.7 + speedRatio.current * 1.0);
        if (stepAccum.current >= 1) {
          stepAccum.current = 0;
          onFootstep();
        }
      }

      const headBob = Math.sin(bobTimer.current) * 0.022 * speedRatio.current;
      const eye = layout.groundAt(playerPos.current.x, playerPos.current.z) + EYE_HEIGHT;
      eyeY.current = Math.abs(eye - eyeY.current) < 1e-4 ? eye : eyeY.current + (eye - eyeY.current) * (1 - Math.exp(-9 * dt));
      camera.position.set(playerPos.current.x, eyeY.current + headBob, playerPos.current.z);
      euler.set(pitch.current, yaw.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);

      // Checkout proximity & compass
      const dxC = CHECKOUT_ZONE_CENTER.x - playerPos.current.x;
      const dzC = CHECKOUT_ZONE_CENTER.z - playerPos.current.z;
      const distC = Math.hypot(dxC, dzC);
      const inside = distC <= CHECKOUT_ZONE_RADIUS;
      if (inside !== inZoneRef.current) {
        inZoneRef.current = inside;
        onCheckoutZoneChange(inside);
      }
      const worldAngle = Math.atan2(-dxC, -dzC);
      onCompassUpdate(distC, worldAngle - yaw.current);

      // Center reticle hover raycast (20 Hz is super responsive & saves mobile CPU)
      hoverTick.current += dt;
      if (hoverTick.current >= 0.05) {
        hoverTick.current = 0;
        const hit = raycastAt(0, 0);
        const itemChanged = hit.item?.uid !== hoveredItemRef.current?.uid;
        const doorChanged =
          hit.door?.id !== hoveredDoorRef.current?.id ||
          hit.door?.isOpen !== hoveredDoorRef.current?.isOpen;

        if (itemChanged || doorChanged) {
          hoveredItemRef.current = hit.item;
          hoveredDoorRef.current = hit.door;
          setHoveredItem(hit.item);
          setHoveredDoorId(hit.door?.id ?? null);
          onHoverChange({
            item: hit.item,
            door: hit.door
              ? {
                  id: hit.door.id,
                  label: hit.door.label,
                  kind: hit.door.kind,
                  isOpen: hit.door.isOpen
                }
              : null
          });
        }
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#141b2b']} />
      <ScreenEffects quality={quality} />
      {mode === 'shopping' && <AdaptiveResolution onSlow={onSlow} />}

      <Suspense fallback={null}>
        <Room />
        <CozyArchitecture />
        <Street playerPosRef={playerPos} gate={layout.gate} onDoorMove={onAutoDoor} />
        <SlidingDoors
          registerDoorMesh={registerDoorMesh}
          unregisterDoorMesh={unregisterDoorMesh}
          hoveredDoorId={hoveredDoorId}
        />
        <ModelProducts
          items={layout.items}
          takenUids={takenUids}
          registerPickMesh={registerPickMesh}
          unregisterPickMesh={unregisterPickMesh}
        />
        <ShelfTags tags={layout.shelfTags} />
        <EnvCapture onReady={onReady} />
        <CozyFixtures
          priceTags={layout.priceTags}
          castShadow={false}
          hasItemsInCart={hasItemsInCart}
          posMonitor={posMonitor}
          scannerFlash={scannerFlash}
          beltProduct={beltProduct}
        />

        <InstancedStoreProducts
          zones={layout.zones}
          items={layout.items}
          takenUids={takenUids}
          castShadow={false}
          registerPickMesh={registerPickMesh}
          unregisterPickMesh={unregisterPickMesh}
        />

        <HoverOutlineHighlighter item={hoveredItem} />

        <GroundedTrolley
          visible={mode === 'shopping' || mode === 'cart'}
          items={trolleyItems}
          playerPosRef={playerPos}
          playerYawRef={yaw}
          speedRatioRef={speedRatio}
          controlRef={trolleyControlRef}
          highQuality={false}
          collision={layout.collision}
        />

        <FlyingProductArcs
          flights={flights}
          getDropTarget={getDropTarget}
          onArrive={handleFlightArrive}
        />
      </Suspense>
    </>
  );
};

/** Memoised: HUD-only state in <App/> (toasts, scan progress) must not re-render the 3D tree. */
export const StoreScene = React.memo(StoreSceneImpl);
