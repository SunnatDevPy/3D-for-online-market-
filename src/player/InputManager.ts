export interface MoveVector {
  forward: number; // -1..1
  right: number; // -1..1
  sprint: boolean;
}

export interface InputCallbacks {
  onPickCenter(): void;
  onTapPick(clientX: number, clientY: number): void;
  onToggleCart(): void;
  onInteractCheckout(): void;
  onEscape(): void;
  onHorn(): void;
  onView(): void;
  onSignal?(sig: -1 | 1 | 2): void;
  onHeadlights?(): void;
  onPointerLockChange(locked: boolean): void;
}

export class InputManager {
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchHandbrake = false;
  private jump = false;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private _isPointerLocked = false;
  private _isTouchDevice: boolean;
  private enabled = false;
  private readonly listeners = new AbortController();

  // Mouse drag-to-look (fallback when not in pointer lock)
  private mouseDown = false;
  private mouseStartX = 0;
  private mouseStartY = 0;
  private mouseLastX = 0;
  private mouseLastY = 0;
  private mouseDragged = false;

  // Touch look & tap-to-pick
  private activeLookTouchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchLastX = 0;
  private touchLastY = 0;
  private touchStartTime = 0;
  private touchMoved = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: InputCallbacks
  ) {
    this._isTouchDevice =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;

    this.bindEvents();
  }

  get isTouchDevice(): boolean {
    return this._isTouchDevice;
  }

  get isPointerLocked(): boolean {
    return this._isPointerLocked;
  }

  /** Releases every DOM listener. The instance must not be reused afterwards. */
  dispose(): void {
    this.setEnabled(false);
    this.listeners.abort();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchHandbrake = false;
      this.jump = false;
      this.mouseDown = false;
      this.activeLookTouchId = null;
      this.exitPointerLock();
    }
  }

  requestPointerLock(): void {
    if (this._isTouchDevice) return;
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            // Silently keep drag-to-look active in embedded/sandboxed webviews
          });
        }
      } catch {
        // Fallback drag-to-look remains active if browser blocks pointer lock
      }
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  setTouchMove(right: number, forward: number, sprint = false): void {
    this.touchMoveX = Math.max(-1, Math.min(1, right));
    this.touchMoveY = Math.max(-1, Math.min(1, forward));
    this.touchSprint = sprint;
  }

  setTouchHandbrake(active: boolean): void {
    this.touchHandbrake = active;
  }

  isHandbrakeHeld(): boolean {
    return this.touchHandbrake || this.keys.has('Space');
  }

  held(code: string): boolean {
    return this.keys.has(code);
  }

  pressJump(): void {
    if (this.enabled) this.jump = true;
  }

  /** True once for every press */
  takeJump(): boolean {
    const was = this.jump;
    this.jump = false;
    return was;
  }

  getMoveVector(): MoveVector {
    if (!this.enabled) return { forward: 0, right: 0, sprint: false };

    let keyForward = 0;
    let keyRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) keyForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) keyForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) keyRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) keyRight -= 1;

    const forward = Math.max(-1, Math.min(1, keyForward + this.touchMoveY));
    const right = Math.max(-1, Math.min(1, keyRight + this.touchMoveX));
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;

    return { forward, right, sprint };
  }

  consumeLookDelta(): { dx: number; dy: number } {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  private bindEvents(): void {
    const { signal } = this.listeners;

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Escape') {
          this.callbacks.onEscape();
          return;
        }
        if (!this.enabled) return;

        if (e.code === 'KeyB' || e.code === 'Tab') {
          e.preventDefault();
          this.callbacks.onToggleCart();
          return;
        }
        if (e.code === 'KeyE') {
          if (!e.repeat) this.callbacks.onPickCenter();
          return;
        }
        if (e.code === 'KeyQ') {
          if (!e.repeat) this.callbacks.onSignal?.(-1);
          return;
        }
        if (e.code === 'KeyX') {
          if (!e.repeat) this.callbacks.onSignal?.(2);
          return;
        }
        if (e.code === 'KeyL') {
          if (!e.repeat) this.callbacks.onHeadlights?.();
          return;
        }
        if (e.code === 'Space') {
          // somebody who walks through the buttons with the Tab key presses them with the space bar
          if (e.target instanceof Element && e.target !== document.body && e.target.matches(':focus-visible')) return;
          e.preventDefault();
          if (!e.repeat) this.pressJump();
          this.keys.add(e.code);
          return;
        }
        if (e.code === 'KeyV') {
          if (!e.repeat) this.callbacks.onView();
          return;
        }
        if (e.code === 'KeyH') {
          if (!e.repeat) this.callbacks.onHorn();
          return;
        }
        if (e.code === 'KeyF') {
          if (e.repeat) return;
          this.callbacks.onInteractCheckout();
          return;
        }

        this.keys.add(e.code);
      },
      { signal }
    );

    window.addEventListener(
      'keyup',
      (e) => {
        this.keys.delete(e.code);
      },
      { signal }
    );

    window.addEventListener(
      'blur',
      () => {
        this.keys.clear();
        this.mouseDown = false;
      },
      { signal }
    );

    document.addEventListener(
      'pointerlockchange',
      () => {
        this._isPointerLocked = document.pointerLockElement === this.canvas;
        this.callbacks.onPointerLockChange(this._isPointerLocked);
      },
      { signal }
    );

    // Mouse look & click
    this.canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.enabled) return;
        if (this._isPointerLocked) {
          if (e.button === 0) {
            this.callbacks.onPickCenter();
          }
          return;
        }

        this.mouseDown = true;
        this.mouseStartX = e.clientX;
        this.mouseStartY = e.clientY;
        this.mouseLastX = e.clientX;
        this.mouseLastY = e.clientY;
        this.mouseDragged = false;
      },
      { signal }
    );

    window.addEventListener(
      'mousemove',
      (e) => {
        if (!this.enabled) return;

        if (this._isPointerLocked) {
          this.lookDeltaX += e.movementX;
          this.lookDeltaY += e.movementY;
          return;
        }

        if (this.mouseDown) {
          const dx = e.clientX - this.mouseLastX;
          const dy = e.clientY - this.mouseLastY;
          this.mouseLastX = e.clientX;
          this.mouseLastY = e.clientY;

          if (Math.hypot(e.clientX - this.mouseStartX, e.clientY - this.mouseStartY) > 6) {
            this.mouseDragged = true;
          }

          // Slightly higher sensitivity for comfortable drag-to-look
          this.lookDeltaX += dx * 1.45;
          this.lookDeltaY += dy * 1.45;
        }
      },
      { signal }
    );

    window.addEventListener(
      'mouseup',
      (e) => {
        if (!this.mouseDown) return;
        this.mouseDown = false;

        if (!this.enabled || this._isPointerLocked) return;
        if (!this.mouseDragged && e.button === 0) {
          // Direct click on a product picks it immediately; otherwise engage pointer lock
          this.callbacks.onTapPick(e.clientX, e.clientY);
        }
      },
      { signal }
    );

    // Touch look & direct tap-to-pick on canvas
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!this.enabled) return;
        if (this.activeLookTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.activeLookTouchId = t.identifier;
        this.touchStartX = t.clientX;
        this.touchStartY = t.clientY;
        this.touchLastX = t.clientX;
        this.touchLastY = t.clientY;
        this.touchStartTime = performance.now();
        this.touchMoved = false;
      },
      { passive: true, signal }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (!this.enabled || this.activeLookTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.activeLookTouchId) {
            const dx = t.clientX - this.touchLastX;
            const dy = t.clientY - this.touchLastY;
            this.touchLastX = t.clientX;
            this.touchLastY = t.clientY;

            if (Math.hypot(t.clientX - this.touchStartX, t.clientY - this.touchStartY) > 10) {
              this.touchMoved = true;
            }

            this.lookDeltaX += dx * 1.7;
            this.lookDeltaY += dy * 1.5;
            break;
          }
        }
      },
      { passive: true, signal }
    );

    const endTouch = (e: TouchEvent) => {
      if (this.activeLookTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.activeLookTouchId) {
          this.activeLookTouchId = null;
          const elapsed = performance.now() - this.touchStartTime;
          if (this.enabled && !this.touchMoved && elapsed < 360) {
            this.callbacks.onTapPick(t.clientX, t.clientY);
          }
          break;
        }
      }
    };

    this.canvas.addEventListener('touchend', endTouch, { passive: true, signal });
    this.canvas.addEventListener('touchcancel', endTouch, { passive: true, signal });
  }
}
