export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** An obstacle that can be switched off, such as an automatic door. */
export interface Gate extends AABB2D {
  open: boolean;
}

export interface Point2D {
  x: number;
  z: number;
}

const CELL = 0.15;

/**
 * Resolves circle-vs-AABB collisions on the XZ plane with smooth wall sliding.
 */
export class CollisionWorld {
  private obstacles: Array<AABB2D & { open?: boolean }> = [];
  /** Things that move: cars and passers-by. Filled again for every picture. */
  movers: AABB2D[] = [];
  private bounds: AABB2D = { minX: -7.1, maxX: 7.1, minZ: -6.1, maxZ: 6.1 };

  setRoomBounds(minX: number, maxX: number, minZ: number, maxZ: number): void {
    this.bounds = { minX, maxX, minZ, maxZ };
  }

  addBox(centerX: number, centerZ: number, widthX: number, depthZ: number, padding = 0.08): AABB2D & { open?: boolean } {
    const box = {
      minX: centerX - widthX / 2 - padding,
      maxX: centerX + widthX / 2 + padding,
      minZ: centerZ - depthZ / 2 - padding,
      maxZ: centerZ + depthZ / 2 + padding
    };
    this.obstacles.push(box);
    return box;
  }

  addGate(minX: number, maxX: number, minZ: number, maxZ: number): Gate {
    const gate: Gate = { minX, maxX, minZ, maxZ, open: false };
    this.obstacles.push(gate);
    return gate;
  }

  resolve(x: number, z: number, radius = 0.36): Point2D {
    let rx = Math.max(this.bounds.minX + radius, Math.min(this.bounds.maxX - radius, x));
    let rz = Math.max(this.bounds.minZ + radius, Math.min(this.bounds.maxZ - radius, z));

    // Two iterations handle corners cleanly
    for (let iter = 0; iter < 2; iter++) {
      for (const box of [...this.obstacles, ...this.movers] as Array<AABB2D & { open?: boolean }>) {
        if (box.open) continue;
        const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
        const dx = rx - closestX;
        const dz = rz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            // Inside box fallback: push out along shallowest axis
            const toLeft = Math.abs(rx - box.minX);
            const toRight = Math.abs(box.maxX - rx);
            const toTop = Math.abs(rz - box.minZ);
            const toBottom = Math.abs(box.maxZ - rz);
            const m = Math.min(toLeft, toRight, toTop, toBottom);
            if (m === toLeft) rx = box.minX - radius;
            else if (m === toRight) rx = box.maxX + radius;
            else if (m === toTop) rz = box.minZ - radius;
            else rz = box.maxZ + radius;
          }
        }
      }
    }

    return { x: rx, z: rz };
  }

  /** True when a circle at x, z touches the end of the map. */
  atEdge(x: number, z: number, radius = 0.36): boolean {
    const b = this.bounds;
    const r = radius + 0.02;
    return x < b.minX + r || x > b.maxX - r || z < b.minZ + r || z > b.maxZ - r;
  }

  /** True when a circle fits here. Gates count as open: the door lets the shopper through. */
  free(x: number, z: number, radius: number): boolean {
    const b = this.bounds;
    if (x < b.minX + radius || x > b.maxX - radius || z < b.minZ + radius || z > b.maxZ - radius) return false;
    return this.obstacles.every((o) => {
      if (o.open !== undefined) return true; // also the car somebody sits in
      const dx = x - Math.max(o.minX, Math.min(x, o.maxX));
      const dz = z - Math.max(o.minZ, Math.min(z, o.maxZ));
      return dx * dx + dz * dz >= radius * radius;
    });
  }

  /** False inside a wall or a house; trees, posts and benches do not hide the view */
  openView(x: number, z: number): boolean {
    return this.obstacles.every(
      (o) => o.open !== undefined || o.maxX - o.minX < 1.5 || o.maxZ - o.minZ < 1.5 || x < o.minX - 0.3 || x > o.maxX + 0.3 || z < o.minZ - 0.3 || z > o.maxZ + 0.3
    );
  }

  clearLine(a: Point2D, b: Point2D, radius: number): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let i = 1; i < n; i++) {
      if (!this.free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, radius)) return false;
    }
    return true;
  }

  /** Shortest way round the fixtures as a list of corners to walk to. Empty when there is no way. */
  findPath(from: Point2D, to: Point2D, radius = 0.39, area: AABB2D = this.bounds): Point2D[] {
    const b = {
      minX: Math.max(area.minX, this.bounds.minX),
      maxX: Math.min(area.maxX, this.bounds.maxX),
      minZ: Math.max(area.minZ, this.bounds.minZ),
      maxZ: Math.min(area.maxZ, this.bounds.maxZ)
    };
    const w = Math.ceil((b.maxX - b.minX) / CELL) + 1;
    const h = Math.ceil((b.maxZ - b.minZ) / CELL) + 1;
    const at = (i: number): Point2D => ({ x: b.minX + (i % w) * CELL, z: b.minZ + Math.floor(i / w) * CELL });
    const cell = (p: Point2D) =>
      Math.max(0, Math.min(h - 1, Math.round((p.z - b.minZ) / CELL))) * w +
      Math.max(0, Math.min(w - 1, Math.round((p.x - b.minX) / CELL)));

    const start = cell(from);
    const goal = cell(to);
    const cost = new Float64Array(w * h).fill(Infinity);
    const prev = new Int32Array(w * h).fill(-1);
    const done = new Uint8Array(w * h);
    const open = new Set([start]);
    const left = (i: number) => Math.hypot((i % w) - (goal % w), Math.floor(i / w) - Math.floor(goal / w));
    cost[start] = 0;
    while (open.size > 0) {
      let best = -1;
      for (const i of open) if (best < 0 || cost[i] + left(i) < cost[best] + left(best)) best = i;
      if (best === goal) break;
      open.delete(best);
      done[best] = 1;
      const cx = best % w;
      const cz = Math.floor(best / w);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const nz = cz + dz;
          if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
          const n = nz * w + nx;
          const c = cost[best] + Math.hypot(dx, dz);
          if (done[n] || c >= cost[n]) continue;
          const p = at(n);
          if (n !== goal && !this.free(p.x, p.z, radius)) continue;
          cost[n] = c;
          prev[n] = best;
          open.add(n);
        }
      }
    }
    if (cost[goal] === Infinity) return [];

    const cells: Point2D[] = [{ ...to }];
    for (let i = prev[goal]; i >= 0 && i !== start; i = prev[i]) cells.push(at(i));
    cells.reverse();
    // straighten: skip every corner that can be passed in a straight line
    const path: Point2D[] = [];
    let here: Point2D = from;
    for (let i = 0; i < cells.length; i++) {
      let far = i;
      for (let j = cells.length - 1; j > i; j--) {
        if (this.clearLine(here, cells[j], radius - 0.02)) {
          far = j;
          break;
        }
      }
      path.push(cells[far]);
      here = cells[far];
      i = far;
    }
    return path;
  }
}
