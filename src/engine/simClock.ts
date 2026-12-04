/**
 * Lightweight external requestAnimationFrame simulation clock.
 * Subscribing components update SVG/DOM refs directly at 60 FPS with ZERO React re-render overhead!
 */

export interface SimClockSnapshot {
  /** Real physical simulation time t [s] (can be negative during Laplace pre-switch lead-in!) */
  t: number;
  /** Elapsed visual wall time in seconds (used for DC particle drift) */
  visualElapsed: number;
  playing: boolean;
  speed: number;
  /** Visual seconds per physical second (slows down 1000 rad/s AC so waves are watchable!) */
  timeScale: number;
}

type FrameListener = (snap: SimClockSnapshot, dtWall: number) => void;
type StateListener = () => void;

export class SimClock {
  private t = 0;
  private visualElapsed = 0;
  private playing = true;
  private speed = 1;
  private timeScale = 1;
  private laplaceMode = false;
  private laplacePreTime = -1.2;
  private laplaceEndTime = 8;

  private rafId: number | null = null;
  private lastTs: number | null = null;
  private frameListeners = new Set<FrameListener>();
  private stateListeners = new Set<StateListener>();

  getSnapshot(): SimClockSnapshot {
    return {
      t: this.t,
      visualElapsed: this.visualElapsed,
      playing: this.playing,
      speed: this.speed,
      timeScale: this.timeScale,
    };
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getSpeed(): number {
    return this.speed;
  }

  configure(opts: {
    omega: number;
    laplaceMode: boolean;
    laplaceEndTime?: number;
  }): void {
    const modeChanged = this.laplaceMode !== opts.laplaceMode;
    this.laplaceMode = opts.laplaceMode;
    this.laplaceEndTime = opts.laplaceEndTime ?? 8;

    if (opts.laplaceMode) {
      // Natural time scale for Laplace transients (real seconds)
      this.timeScale = 1;
      if (modeChanged) {
        this.t = this.laplacePreTime;
      }
    } else if (opts.omega > 0) {
      // Target a pleasant educational visual angular speed (~2.2 rad/s ≈ 0.35 Hz on screen!)
      // so whether omega = 1 rad/s or omega = 6000*pi rad/s, you can clearly SEE the oscillation & phase!
      const targetVisualOmega = 2.2;
      this.timeScale = targetVisualOmega / opts.omega;
    } else {
      this.timeScale = 1;
    }
    this.emitState();
  }

  setPlaying(next: boolean): void {
    if (this.playing === next) return;
    this.playing = next;
    if (this.playing) {
      this.lastTs = null;
      this.ensureLoop();
    } else {
      this.stopLoop();
    }
    this.emitState();
  }

  toggle(): void {
    this.setPlaying(!this.playing);
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.emitState();
  }

  reset(): void {
    this.t = this.laplaceMode ? this.laplacePreTime : 0;
    this.visualElapsed = 0;
    this.emitFrame(0);
    this.emitState();
  }

  setTime(t: number): void {
    this.t = t;
    this.emitFrame(0);
    this.emitState();
  }

  subscribeFrame(fn: FrameListener): () => void {
    this.frameListeners.add(fn);
    if (this.playing) this.ensureLoop();
    // Deliver initial frame immediately
    fn(this.getSnapshot(), 0);
    return () => {
      this.frameListeners.delete(fn);
      if (this.frameListeners.size === 0) this.stopLoop();
    };
  }

  subscribeState(fn: StateListener): () => void {
    this.stateListeners.add(fn);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  private emitState(): void {
    for (const fn of this.stateListeners) fn();
  }

  private emitFrame(dtWall: number): void {
    const snap = this.getSnapshot();
    for (const fn of this.frameListeners) fn(snap, dtWall);
  }

  private ensureLoop(): void {
    if (this.rafId !== null || typeof window === 'undefined') return;
    const tick = (ts: number) => {
      if (!this.playing || this.frameListeners.size === 0) {
        this.rafId = null;
        return;
      }
      const rawDt = this.lastTs === null ? 0.016 : (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      const dtWall = Math.min(0.05, Math.max(0, rawDt));

      this.visualElapsed += dtWall * this.speed;
      this.t += dtWall * this.speed * this.timeScale;

      if (this.laplaceMode && this.t > this.laplaceEndTime) {
        this.t = this.laplacePreTime;
      }

      this.emitFrame(dtWall * this.speed);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTs = null;
  }
}
