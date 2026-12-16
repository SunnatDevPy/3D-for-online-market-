import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GameMode } from '../core/EventBus';
import { ProductDTO } from '../integrations/posContract';
import type { SoundManager } from '../audio/SoundManager';
import { DOOR_SPOT, insideShop, type Place, streetRoute } from '../world/city';
import { Point2D } from '../world/CollisionWorld';
import { InputManager } from '../player/InputManager';
import { CozyArchitecture } from './CozyArchitecture';
import { CozyFixtures } from './CozyFixtures';
import { CustomStand } from '../custom/CustomStand';
import { Decor, ModelProducts } from '../scene/ModelProducts';
import { Figure, Sellers, Shoppers } from '../scene/People';
import { ShelfBeacon } from '../scene/ShelfBeacon';
import { ShelfTags } from '../scene/ShelfTags';
import type { OnlineClient } from '../online/OnlineClient';
import { Room } from '../scene/Room';
import { DoorRuntime, SlidingDoors } from '../scene/SlidingDoors';
import { Outdoors, type MapCarDot } from '../scene/Outdoors';
import type { ShopStatus } from '../core/workHours';
import { Street } from '../scene/Street';
import { ThumbStudio } from '../scene/thumbs';
import { Arrival } from '../scene/Arrival';
import { EXTRAS } from '../core/extras';
import type { Walker } from '../world/city';
import { nextView, settings } from '../core/settings';
import type { CarModel } from '../world/traffic';
import type { TurnSignal } from '../world/garage';

export type DriveCameraMode = 'chase' | 'far' | 'hood' | 'cockpit';
const DRIVE_CAMS: DriveCameraMode[] = ['chase', 'far', 'hood', 'cockpit'];
const DRIVE_CAM_NAMES: Record<DriveCameraMode, string> = {
  chase: 'Yaqin kamera',
  far: 'Uzoq kamera',
  hood: 'Kapot kamerasi',
  cockpit: 'Salon (1-shaxs)'
};

export interface DriveTelemetry {
  v: number;
  drift: number;
  gear: string;
  rpm: number;
  signal: TurnSignal;
  fuel: number;
  dirt: number;
  refueling: boolean;
  washing: boolean;
}
import { AdaptiveResolution, Brightness, EnvCapture, GraphicsQuality, ScreenEffects } from '../scene/SceneLight';
import {
  FlyingItemSpec,
  FlyingProductArcs,
  HoverOutlineHighlighter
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
  START_PITCH,
  StoreLayoutResult,
  topPiece
} from './StoreLayoutData';
import { PosMonitorCanvas } from './StoreTextures';

/** Metres a second; together a jump of about half a metre and two thirds of a second */
/** Camera behind the shopper: metres back, to the right, up, and how far it looks down */
const BEHIND = { yelka: { back: 1.9, right: 0.42, up: 0.12, down: 0.02 }, uzoq: { back: 4.4, right: 0.55, up: 0.8, down: 0.14 } };
/** Nearer than this the shopper's own head would fill the picture */
const TOO_CLOSE = 0.75;
const JUMP_SPEED = 3.5;
const GRAVITY = 10.5;

/** The part of the map where a way round the fixtures has to be looked for */
const AT_SHOP = { minX: -9, maxX: 9, minZ: -8.5, maxZ: 14.9 };
const nearShop = (p: Point2D) => insideShop(p) || (Math.abs(p.x) < 8 && p.z > 8.5 && p.z < 14.5);

/** Footpaths from here to a place; first round whatever stands between the shopper and the path. */
function alongStreet(layout: StoreLayoutResult, here: Point2D, to: Point2D): Point2D[] {
  const way = streetRoute(here, to);
  const first = way[0];
  if (layout.collision.clearLine(here, first, 0.37)) return way;
  const area = {
    minX: Math.min(here.x, first.x) - 6,
    maxX: Math.max(here.x, first.x) + 6,
    minZ: Math.min(here.z, first.z) - 6,
    maxZ: Math.max(here.z, first.z) + 6
  };
  return [...layout.collision.findPath(here, first, 0.39, area), ...way.slice(1)];
}

export interface HoverTargetState {
  item: ItemPlacement | null;
  door: { id: string; label: string; kind: 'fridge_door' | 'freezer_lid'; isOpen: boolean } | null;
}

export interface SceneBridge {
  pickHovered(): void;
  guideToCheckout(): void;
  /** Walks straight to a searched product on its shelf/fridge */
  guideToItem(item: ItemPlacement): void;
  /** Walks to a place in the street by itself */
  walkTo(place: Place): void;
  resetPlayer(): void;
  setTouchMove(right: number, forward: number, sprint: boolean): void;
  setTouchHandbrake(active: boolean): void;
  jump(): void;
  /** Sits down in the car beside the shopper, or gets out */
  toggleCar(): void;
  /** Swap current car (or spawn & sit in car park) to any BMW/Mercedes model & color */
  selectCar(model: CarModel, color: string): void;
  /** Cycle driving camera mode (chase / far / hood / cockpit) */
  cycleDriveCamera(): void;
  horn(): void;
  setInputEnabled(enabled: boolean): void;
}

const IS_TEST = new URLSearchParams(window.location.search).has('test');

declare global {
  interface Window {
    __shopTest?: {
      setPose(x: number, z: number, yawRad: number, pitchRad: number): void;
      hovered(): { item: string | null; door: string | null };
      player(): { x: number; y: number; z: number; doorOpen: boolean };
      /** Walkers who are on their way into a shop or out of it */
      customers(): Array<{ x: number; z: number; ours: boolean; door?: { x: number; z: number; nx: number; nz: number } }>;
      /** The car somebody sits in */
      car(): {
        model: string;
        x: number;
        z: number;
        y: number;
        yaw: number;
        v: number;
        vLat: number;
        drift: number;
        pitch: number;
        roll: number;
        handbrake: boolean;
        driven: number;
        rearDriven: number;
        wheelLift: number[];
      } | null;
      /** Loudness of the lasting sounds */
      sound(): Promise<number>;
      scene: THREE.Scene;
      camera: THREE.Camera;
    };
  }
}

interface StoreSceneProps {
  layout: StoreLayoutResult;
  online: OnlineClient;
  mode: GameMode;
  quality: GraphicsQuality;
  takenUids: Set<string>;
  trolleyItems: TrolleyVisualItem[];
  flights: FlyingItemSpec[];
  hasItemsInCart: boolean;
  status: ShopStatus;
  onClosedDoor: () => void;
  /** The shopper came to the end of the map */
  onMapEdge: () => void;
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
  onFootstep: (snow: boolean) => void;
  onJump: (landed: boolean) => void;
  /** The automatic door at the entrance starts to open or close */
  onAutoDoor: (opening: boolean) => void;
  onToggleCart: () => void;
  sound: SoundManager;
  onInteractCheckout: () => void;
  onEscape: () => void;
  /** The shopper sits in a car of the car park */
  driving: CarModel | null;
  /** A window such as the settings covers the picture */
  paused: boolean;
  onDrive: (model: CarModel | null) => void;
  /** A car whose door can be opened from here */
  onNearCar: (model: CarModel | null) => void;
  /** Live driving telemetry (speed, drift, gear, rpm, turn signal) written without React re-renders */
  onSpeed: (t: DriveTelemetry) => void;
  /** Toast notification from 3D scene (e.g. camera mode / headlights toggle) */
  onNotice?: (message: string) => void;
  /** Live traffic & parked car dots shared with Minimap / Full Map */
  mapCarsRef?: React.MutableRefObject<MapCarDot[]>;
  /** Active product selected in smart search (shows 3D glowing shelf beacon) */
  searchTarget?: ItemPlacement | null;
  onArriveSearch?: (item: ItemPlacement) => void;
  onArrived: () => void;
  /** The shop is fully loaded and lit */
  onReady: () => void;
  /** The computer cannot keep up with the current resolution */
  onSlow: () => void;
}

const StoreSceneImpl: React.FC<StoreSceneProps> = ({
  layout,
  online,
  sound,
  mode,
  quality,
  takenUids,
  trolleyItems,
  flights,
  hasItemsInCart,
  status,
  onClosedDoor,
  onMapEdge,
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
  onJump,
  onAutoDoor,
  onToggleCart,
  onInteractCheckout,
  onEscape,
  driving,
  paused,
  onDrive,
  onNearCar,
  onSpeed,
  onNotice,
  mapCarsRef,
  searchTarget = null,
  onArriveSearch,
  onArrived,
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
  const squeeze = useRef(0);
  const stuck = useRef(0);
  /** The knees give way when the shopper lands: from 1 down to 0 */
  const dip = useRef(0);
  /** Height over the ground and speed upwards */
  const air = useRef({ y: 0, v: 0 });
  const { garage } = layout;
  const nearCar = useRef<CarModel | null>(null);
  /** The shopper wants to get out: the car brakes first */
  const wantsOut = useRef(false);
  /** Looking round from the car, and seconds since the last time */
  const around = useRef({ yaw: 0, pitch: 0, still: 9, back: 5.8 });
  const driveCamRef = useRef<DriveCameraMode>('chase');
  /** The camera glides from where it was when somebody sits down or gets out */
  const glide = useMemo(() => ({ t: 1, pos: new THREE.Vector3(), q: new THREE.Quaternion() }), []);
  /** How far the camera really is behind the shopper: 0 in the eyes, 1 as far as the chosen view goes */
  const behind = useRef(0);
  const reach = useRef(0);
  const self = useMemo(() => new Figure('head_man', 'torso_jacket', '#2f4a6d'), []);
  const selfPhase = useRef(0);
  useEffect(() => () => self.dispose(), [self]);
  const edgeTold = useRef(-99);
  const people = useRef<Walker[]>([]);
  const callers = useRef<Point2D[]>([]);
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
      // nothing between the camera and the shopper's back can be taken
      raycaster.near = reach.current * 0.9;
      raycaster.far = 5 + reach.current;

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

  const startGlide = useCallback(() => {
    glide.t = 0;
    glide.pos.copy(camera.position);
    glide.q.copy(camera.quaternion);
  }, [camera, glide]);

  const getOut = useCallback((): boolean => {
    const car = garage.driving;
    if (!car) return true;
    const at = garage.leave();
    if (!at) return false;
    startGlide();
    sound.playCarDoor(false);
    playerPos.current.set(at.x, 0, at.z);
    eyeY.current = layout.groundAt(at.x, at.z) + EYE_HEIGHT;
    velocity.current.set(0, 0, 0);
    pitch.current = 0;
    wantsOut.current = false;
    onDrive(null);
    return true;
  }, [garage, layout, onDrive, sound, startGlide]);

  /** True when it had to do with a car */
  const toggleCar = useCallback((): boolean => {
    if (garage.driving) {
      wantsOut.current = !getOut();
      return true;
    }
    const car = EXTRAS.driving ? garage.near(playerPos.current) : null;
    if (!car) return false;
    startGlide();
    sound.playCarDoor(false);
    autoPath.current = [];
    around.current = { yaw: 0, pitch: 0, still: 9, back: 5.8 };
    garage.enter(car);
    nearCar.current = null;
    onNearCar(null);
    onDrive(car.model);
    return true;
  }, [garage, getOut, onDrive, onNearCar, sound, startGlide]);

  // Latest callbacks refs for InputManager
  const cbRef = useRef({
    onPickItem,
    onToggleDoor,
    onToggleCart,
    onInteractCheckout,
    onEscape,
    onNotice,
    onDrive,
    toggleCar,
    sound
  });
  cbRef.current = {
    onPickItem,
    onToggleDoor,
    onToggleCart,
    onInteractCheckout,
    onEscape,
    onNotice,
    onDrive,
    toggleCar,
    sound
  };

  const statusOpenRef = useRef(status.open);
  statusOpenRef.current = status.open;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const inputRef = useRef<InputManager | null>(null);

  useEffect(() => {
    const canvas = gl.domElement;
    const manager = new InputManager(canvas, {
      onPickCenter: () => {
        if (modeRef.current !== 'shopping') return;
        // While driving, E toggles right turn signal!
        if (garage.driving) {
          const sig = garage.toggleSignal(1);
          cbRef.current.onNotice?.(sig === 1 ? "O'ng povorotnik yoqildi" : "Povorotnik o'chirildi");
          return;
        }
        if (hoveredDoorRef.current) {
          cbRef.current.onToggleDoor(hoveredDoorRef.current);
          return;
        }
        if (hoveredItemRef.current) {
          cbRef.current.onPickItem(hoveredItemRef.current);
        }
      },
      onSignal: (sig) => {
        if (modeRef.current !== 'shopping' || !garage.driving) return;
        const next = garage.toggleSignal(sig);
        if (sig === 2) cbRef.current.onNotice?.(next === 2 ? 'Avariyka yoqildi' : "Avariyka o'chirildi");
        else cbRef.current.onNotice?.(next === -1 ? 'Chap povorotnik yoqildi' : "Povorotnik o'chirildi");
      },
      onHeadlights: () => {
        if (modeRef.current !== 'shopping' || !garage.driving) return;
        const cur = garage.driving.headlightsOverride ?? !statusOpenRef.current;
        const on = garage.toggleHeadlights(cur);
        cbRef.current.onNotice?.(on ? 'Faralar yoqildi' : "Faralar o'chirildi");
      },
      onView: () => {
        if (modeRef.current !== 'shopping') return;
        if (garage.driving) {
          const idx = (DRIVE_CAMS.indexOf(driveCamRef.current) + 1) % DRIVE_CAMS.length;
          driveCamRef.current = DRIVE_CAMS[idx];
          around.current.yaw = 0;
          around.current.pitch = 0;
          cbRef.current.onNotice?.(`Kamera: ${DRIVE_CAM_NAMES[driveCamRef.current]}`);
          return;
        }
        nextView();
      },
      onHorn: () => {
        if (garage.driving) cbRef.current.sound.playHorn();
      },
      onTapPick: (clientX, clientY) => {
        if (modeRef.current !== 'shopping') return;
        if (garage.driving) {
          if (!manager.isTouchDevice) manager.requestPointerLock();
          return;
        }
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
      onInteractCheckout: () => {
        if (modeRef.current === 'shopping' && cbRef.current.toggleCar()) return;
        cbRef.current.onInteractCheckout();
      },
      onEscape: () => cbRef.current.onEscape(),
      onPointerLockChange: () => {}
    });

    inputRef.current = manager;
    return () => {
      manager.dispose();
      if (inputRef.current === manager) inputRef.current = null;
    };
  }, [gl.domElement, raycastAt, garage]);

  useEffect(() => {
    inputRef.current?.setEnabled(mode === 'shopping' && !paused);
    if (mode !== 'shopping') {
      hoveredItemRef.current = null;
      hoveredDoorRef.current = null;
      setHoveredItem(null);
      setHoveredDoorId(null);
      onHoverChange({ item: null, door: null });
    } else if (!paused) {
      trolleyControlRef.current?.snap(playerPos.current, yaw.current);
    }
  }, [mode, paused, onHoverChange]);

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
        if (!getOut()) return;
        const inside = layout.collision.findPath(DOOR_SPOT, CHECKOUT_ZONE_CENTER, 0.39, AT_SHOP);
        const { x, z } = playerPos.current;
        autoPath.current = nearShop({ x, z })
          ? layout.collision.findPath({ x, z }, CHECKOUT_ZONE_CENTER, 0.39, AT_SHOP)
          : [...alongStreet(layout, { x, z }, DOOR_SPOT), ...inside];
      },
      guideToItem(item) {
        if (!getOut()) return;
        const [tx, , tz] = item.position;
        // Find a walkable standing spot right in front of the shelf/fridge facing the aisle
        let stand = layout.collision.resolve(tx, tz, 0.56);
        if (Math.hypot(stand.x - tx, stand.z - tz) < 0.25) {
          const candidates = [
            { x: tx, z: tz + 0.85 },
            { x: tx, z: tz - 0.85 },
            { x: tx + 0.85, z: tz },
            { x: tx - 0.85, z: tz }
          ];
          stand = candidates
            .map((c) => layout.collision.resolve(c.x, c.z, 0.42))
            .sort((a, b) => Math.hypot(a.x - tx, a.z - tz) - Math.hypot(b.x - tx, b.z - tz))[0];
        }
        const { x, z } = playerPos.current;
        const insidePath = layout.collision.findPath(DOOR_SPOT, stand, 0.39, AT_SHOP);
        autoPath.current = nearShop({ x, z })
          ? layout.collision.findPath({ x, z }, stand, 0.39, AT_SHOP)
          : [...alongStreet(layout, { x, z }, DOOR_SPOT), ...insidePath];
      },
      walkTo(place) {
        if (!getOut()) return;
        const { x, z } = playerPos.current;
        const here = { x, z };
        autoPath.current = insideShop(here)
          ? [...layout.collision.findPath(here, DOOR_SPOT, 0.39, AT_SHOP), ...streetRoute(DOOR_SPOT, place)]
          : alongStreet(layout, here, place);
      },
      toggleCar() {
        if (modeRef.current === 'shopping') toggleCar();
      },
      selectCar(model, color) {
        if (modeRef.current !== 'shopping') return;
        if (garage.driving) {
          garage.swapCar(model, color, garage.driving);
          cbRef.current.onDrive(model);
          return;
        }
        const target = garage.near(playerPos.current) ?? garage.cars[0];
        garage.swapCar(model, color, target);
        startGlide();
        sound.playCarDoor(false);
        autoPath.current = [];
        around.current = { yaw: 0, pitch: 0, still: 9, back: 5.8 };
        garage.enter(target);
        nearCar.current = null;
        onNearCar(null);
        cbRef.current.onDrive(model);
      },
      cycleDriveCamera() {
        if (modeRef.current !== 'shopping' || !garage.driving) return;
        const idx = (DRIVE_CAMS.indexOf(driveCamRef.current) + 1) % DRIVE_CAMS.length;
        driveCamRef.current = DRIVE_CAMS[idx];
        around.current.yaw = 0;
        around.current.pitch = 0;
        cbRef.current.onNotice?.(`Kamera: ${DRIVE_CAM_NAMES[driveCamRef.current]}`);
      },
      horn() {
        if (garage.driving) sound.playHorn();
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
      setTouchHandbrake(active: boolean) {
        inputRef.current?.setTouchHandbrake(active);
      },
      jump() {
        inputRef.current?.pressJump();
      },
      setInputEnabled(enabled: boolean) {
        inputRef.current?.setEnabled(enabled);
      }
    };
  }, [bridgeRef, layout, garage, getOut, toggleCar, sound]);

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
      sound: () => sound.level(),
      customers: () => people.current.flatMap((w) => (w.errand ? [{ x: w.x, z: w.z, ours: w.errand.ours, door: w.errand.door }] : [])),
      car: () => {
        const c = garage.driving;
        return (
          c && {
            model: c.model,
            x: c.x,
            z: c.z,
            y: c.y,
            yaw: c.yaw,
            v: c.v,
            vLat: c.vLat,
            drift: c.drift,
            pitch: c.pitch,
            roll: c.roll,
            handbrake: c.handbrake,
            driven: c.driven,
            rearDriven: c.rearDriven,
            wheelLift: [...c.wheelLift]
          }
        );
      },
      player: () => ({ x: playerPos.current.x, y: camera.position.y, z: playerPos.current.z, doorOpen: layout.gate.open }),
      scene,
      camera
    };
    return () => {
      delete window.__shopTest;
    };
  }, [scene, layout, camera, garage, sound]);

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
    online.me.x = playerPos.current.x;
    online.me.z = playerPos.current.z;
    online.me.yaw = garage.driving ? garage.driving.yaw - Math.PI / 2 : yaw.current;
    online.me.car = garage.driving ? garage.cars.indexOf(garage.driving) : -1;
    online.me.model = garage.driving ? garage.driving.model : '';
    online.me.color = garage.driving ? garage.driving.color : '';

    garage.guests(online.state.others, dt);
    self.root.visible = (mode === 'shopping' || mode === 'cart') && !garage.driving && reach.current > TOO_CLOSE;
    if (mode === 'arrive') return; // <Arrival/> holds the camera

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
    const glideOn = () => {
      if (glide.t >= 1) return;
      glide.t = Math.min(1, glide.t + dt / 0.75);
      const k = glide.t * glide.t * (3 - 2 * glide.t);
      camera.position.lerpVectors(glide.pos, camera.position, k);
      camera.quaternion.slerpQuaternions(glide.q, camera.quaternion, k);
    };
    const car = garage.driving;
    if (input && mode === 'shopping' && car) {
      const { dx, dy } = input.consumeLookDelta();
      input.takeJump();
      const a = around.current;
      if (dx || dy) {
        const { sensitivity } = settings();
        a.yaw -= dx * 0.0026 * sensitivity;
        a.pitch = Math.max(-0.5, Math.min(0.35, a.pitch - dy * 0.002 * sensitivity));
        a.still = 0;
      } else a.still += dt;
      // after a look round the camera comes back behind the car
      if (a.still > 1.3 && Math.abs(car.v) > 1) {
        a.yaw = Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw)) * Math.exp(-2.6 * dt);
        a.pitch *= Math.exp(-2.6 * dt);
      }
      const move = input.getMoveVector();
      garage.drive(
        dt,
        { gas: wantsOut.current ? 0 : move.forward, wheel: move.right, handbrake: wantsOut.current || input.isHandbrakeHeld() },
        people.current,
        settings().snow
      );
      playerPos.current.set(car.x, 0, car.z);
      const spd = Math.hypot(car.vx, car.vz);
      onSpeed({
        v: spd * (car.v < -0.2 ? -1 : 1),
        drift: car.drift,
        gear: car.gear,
        rpm: car.rpm,
        signal: car.signal,
        fuel: car.fuel,
        dirt: car.dirt,
        refueling: car.refueling,
        washing: car.washing
      });
      if (elapsed - edgeTold.current > 6 && layout.collision.atEdge(car.x, car.z, car.size.width / 2 + 0.1)) {
        edgeTold.current = elapsed;
        onMapEdge();
      }

      const camMode = driveCamRef.current;
      const [cf, sf] = [Math.cos(car.yaw), Math.sin(car.yaw)];
      if (camMode === 'hood' || camMode === 'cockpit') {
        // 1st-person Hood / Cockpit camera mounted cleanly on the chassis!
        const forwardOff = camMode === 'hood' ? car.size.length * 0.14 : -car.size.length * 0.04;
        const sideOff = camMode === 'cockpit' ? -car.size.width * 0.2 : 0; // left-hand driver seat
        const heightOff = camMode === 'hood' ? 1.12 : 1.18;
        const lookYaw = car.yaw - Math.PI / 2 + a.yaw;
        yaw.current = lookYaw;
        camera.position.set(
          car.x + forwardOff * cf + sideOff * sf,
          car.y + heightOff + forwardOff * Math.sin(car.pitch),
          car.z - forwardOff * sf + sideOff * cf
        );
        euler.set((camMode === 'hood' ? -0.05 : -0.03) + a.pitch + car.pitch * 0.45, lookYaw, -car.roll * 0.45, 'YXZ');
        camera.quaternion.setFromEuler(euler);
      } else {
        // Chase / Far Chase drift-aware camera
        const slipOffset = spd > 3.2 && car.v > 0.5 ? Math.max(-0.42, Math.min(0.42, Math.atan2(car.vLat, Math.max(car.v, 1.5)) * 0.42)) : 0;
        const goal = car.yaw - Math.PI / 2 + slipOffset + a.yaw;
        yaw.current += Math.atan2(Math.sin(goal - yaw.current), Math.cos(goal - yaw.current)) * (1 - Math.exp(-(a.still < 0.2 ? 14 : 6.2) * dt));
        const [bx, bz] = [Math.sin(yaw.current), Math.cos(yaw.current)];
        let back = 1.2;
        const baseBack = camMode === 'far' ? 7.8 : 5.5;
        const most = baseBack + 0.055 * spd + car.drift * 0.45;
        while (back < most && layout.collision.openView(car.x + bx * (back + 0.4), car.z + bz * (back + 0.4))) back += 0.4;
        back = Math.min(back, most);
        a.back = back < a.back ? back : a.back + (back - a.back) * (1 - Math.exp(-3.5 * dt));
        const tilt = (camMode === 'far' ? -0.22 : -0.17) + a.pitch + car.pitch * 0.16;
        camera.position.set(car.x + bx * a.back, car.y + (camMode === 'far' ? 1.55 : 1.26) + a.back * Math.sin(-tilt), car.z + bz * a.back);
        euler.set(tilt, yaw.current, -car.roll * 0.12, 'YXZ');
        camera.quaternion.setFromEuler(euler);
      }
      glideOn();
      if (wantsOut.current && spd < 1.2) {
        if (!getOut()) wantsOut.current = false;
      }
      return;
    }

    if (input && mode === 'shopping') {
      const { dx, dy } = input.consumeLookDelta();
      const { sensitivity, view } = settings();
      yaw.current -= dx * 0.0023 * sensitivity;
      pitch.current = Math.max(-0.98, Math.min(0.88, pitch.current - dy * 0.0023 * sensitivity));

      const move = input.getMoveVector();
      let desiredVx = 0;
      let desiredVz = 0;

      if (Math.abs(move.forward) > 0.02 || Math.abs(move.right) > 0.02) {
        autoPath.current = [];
        // the streets are long: outside a run is a real run
        const speed = move.sprint ? (insideShop(playerPos.current) ? 4.2 : 6.2) : 3.05;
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
        const goal = autoPath.current[autoPath.current.length - 1];
        // the new streets are far away: run there, and walk the last part
        const far = Math.hypot(goal.x - playerPos.current.x, goal.z - playerPos.current.z) > 30;
        if (dist < (autoPath.current.length > 1 ? (far ? 0.6 : 0.25) : 0.45)) {
          autoPath.current.shift();
        } else {
          const pace = insideShop(playerPos.current) ? 3.2 : far ? 7.5 : 4.6;
          desiredVx = (toX / dist) * pace;
          desiredVz = (toZ / dist) * pace;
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

      // on an automatic walk nobody stands in the way for ever: after a moment the shopper squeezes past people, not past cars
      if (stuck.current > 0.7 && layout.collision.movers.length) squeeze.current = elapsed + 1.2;
      if (elapsed < squeeze.current) layout.collision.movers = layout.collision.movers.filter((m) => m.maxX - m.minX > 0.5 || m.maxZ - m.minZ > 0.5);
      const resolved = layout.collision.resolve(
        playerPos.current.x + velocity.current.x * dt,
        playerPos.current.z + velocity.current.z * dt,
        0.36
      );
      const went = Math.hypot(resolved.x - playerPos.current.x, resolved.z - playerPos.current.z);
      playerPos.current.x = resolved.x;
      playerPos.current.z = resolved.z;
      // something stands in the way for good, such as a closed door: stop walking by itself
      stuck.current = autoPath.current.length > 0 && went < 0.4 * dt ? stuck.current + dt : 0;
      if (stuck.current > 2.5) autoPath.current = [];
      if (elapsed - edgeTold.current > 6 && layout.collision.atEdge(resolved.x, resolved.z)) {
        edgeTold.current = elapsed;
        onMapEdge();
      }

      const leap = air.current;
      if (input.takeJump() && leap.y === 0) {
        leap.v = JUMP_SPEED;
        onJump(false);
      }
      if (leap.v !== 0 || leap.y > 0) {
        leap.y += leap.v * dt;
        leap.v -= GRAVITY * dt;
        if (leap.y <= 0) {
          leap.y = leap.v = 0;
          dip.current = 1;
          onJump(true);
        }
      }
      dip.current = dip.current < 0.01 ? 0 : dip.current * Math.exp(-9 * dt);

      const spd = leap.y > 0 ? 0 : Math.hypot(velocity.current.x, velocity.current.z);
      speedRatio.current = Math.min(1, spd / 3.2);

      if (speedRatio.current > 0.12) {
        bobTimer.current += dt * (7.0 + speedRatio.current * 2.2);
        stepAccum.current += dt * (1.7 + speedRatio.current * 1.0);
        if (stepAccum.current >= 1) {
          stepAccum.current = 0;
          onFootstep(settings().snow && playerPos.current.z > 10.8);
        }
      }

      const headBob = Math.sin(bobTimer.current) * 0.022 * speedRatio.current;
      const eye = layout.groundAt(playerPos.current.x, playerPos.current.z) + EYE_HEIGHT;
      eyeY.current = Math.abs(eye - eyeY.current) < 1e-4 ? eye : eyeY.current + (eye - eyeY.current) * (1 - Math.exp(-9 * dt));
      camera.position.set(playerPos.current.x, eyeY.current + headBob + leap.y - 0.07 * Math.sin(Math.PI * dip.current), playerPos.current.z);
      const b = view === 'koz' ? null : BEHIND[view];
      euler.set(pitch.current - (b?.down ?? 0), yaw.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      if (b) {
        // as far back as there is room
        const [sin, cos] = [Math.sin(yaw.current), Math.cos(yaw.current)];
        const flat = Math.cos(pitch.current);
        const { x, z } = playerPos.current;
        let free = 0;
        while (free < 1 && layout.collision.free(x + (sin * flat * b.back + cos * b.right) * (free + 0.06), z + (cos * flat * b.back - sin * b.right) * (free + 0.06), 0.16)) free += 0.06;
        free = Math.min(1, free);
        behind.current = free < behind.current ? free : behind.current + (free - behind.current) * (1 - Math.exp(-4 * dt));
        const k = behind.current;
        camera.position.x += (sin * flat * b.back + cos * b.right) * k;
        camera.position.z += (cos * flat * b.back - sin * b.right) * k;
        camera.position.y += (b.up - Math.sin(pitch.current) * b.back) * k;
        const floor = layout.groundAt(camera.position.x, camera.position.z);
        camera.position.y = Math.max(floor + 0.35, insideShop(camera.position) ? Math.min(2.85, camera.position.y) : camera.position.y);
        reach.current = b.back * k;
      } else reach.current = behind.current = 0;
      glideOn();
      self.root.position.set(playerPos.current.x, eyeY.current - EYE_HEIGHT + leap.y, playerPos.current.z);
      const facing = yaw.current + Math.PI - self.root.rotation.y;
      self.root.rotation.y += Math.atan2(Math.sin(facing), Math.cos(facing)) * (1 - Math.exp(-14 * dt));
      selfPhase.current += spd * dt * 4.4;
      self.walk(selfPhase.current, leap.y > 0 ? 0.5 : speedRatio.current);
      if (insideShop(playerPos.current)) {
        // both hands on the trolley
        for (const arm of self.arm) {
          arm.upper.rotation.x = -0.62;
          arm.fore.rotation.x = -0.55;
        }
      }
      self.head.rotation.x = -pitch.current * 0.6;

      // a car beside the shopper
      const beside = EXTRAS.driving && !insideShop(playerPos.current) ? (garage.near(playerPos.current)?.model ?? null) : null;
      if (beside !== nearCar.current) {
        nearCar.current = beside;
        onNearCar(beside);
      }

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
      <color attach="background" args={[status.open ? '#b4cfe6' : '#0a1020']} />
      <ThumbStudio />
      <ScreenEffects quality={quality} />
      <Brightness />
      {mode === 'shopping' && <AdaptiveResolution onSlow={onSlow} />}

      <Suspense fallback={null}>
        <Room />
        <CozyArchitecture />
        <Street playerPosRef={playerPos} callers={callers} gate={layout.gate} status={status} onClosedDoor={onClosedDoor} onDoorMove={onAutoDoor} />
        <Outdoors
          sound={sound}
          gate={layout.gate}
          garage={garage}
          people={people}
          callers={callers}
          goods={layout.items}
          mapCarsRef={mapCarsRef}
          night={!status.open} quality={quality} you={playerPos} collision={layout.collision} groundAt={layout.groundAt} />
        {mode === 'arrive' && <Arrival layout={layout} sound={sound} onDone={onArrived} />}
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
        <Decor pieces={layout.decor} />
        {layout.stand && <CustomStand />}
        <ShelfTags tags={layout.shelfTags} />
        <ShelfBeacon target={searchTarget} playerPosRef={playerPos} onArrive={(item) => onArriveSearch?.(item)} />
        <EnvCapture onReady={onReady} />
        <primitive object={self.root} />
        <Sellers playerPosRef={playerPos} />
        <Shoppers online={online} groundAt={layout.groundAt} garage={garage} />
        <CozyFixtures
          hasItemsInCart={hasItemsInCart}
          posMonitor={posMonitor}
          scannerFlash={scannerFlash}
          beltProduct={beltProduct}
        />

        <HoverOutlineHighlighter item={hoveredItem} />

        <GroundedTrolley
          visible={(mode === 'shopping' || mode === 'cart') && !driving}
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
