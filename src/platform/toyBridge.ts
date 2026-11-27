export interface ToyUserProfile {
  nickname: string;
  avatar?: string;
  toyOpenId?: string;
}

export interface ToyRankEntry {
  rank: number;
  nickname: string;
  score: number;
  isMe?: boolean;
}

export interface ToyRankListResponse {
  items?: ToyRankEntry[];
}

export interface ToyApi {
  isSupport?: () => Promise<boolean>;
  getUserProfile?: () => Promise<ToyUserProfile>;
  getCloudStorage?: (keys: string[]) => Promise<Record<string, string | undefined>>;
  setCloudStorage?: (data: Record<string, string>) => Promise<void>;
  removeCloudStorage?: (keys: string[]) => Promise<void>;
  submitScore?: (params: { score: number; board?: number }) => Promise<unknown>;
  getRankList?: (params: { board?: number }) => Promise<ToyRankListResponse>;
  getMyRank?: (params: { board?: number }) => Promise<ToyRankEntry | null>;
  sharePicture?: (params: { base64Data: string }) => Promise<unknown>;
  onPageClose?: (cb: () => void) => void;
}

export interface CloudSavePayload {
  bestWave: number;
  totalSlain: number;
  muted: boolean;
  pixelMode: boolean;
  updatedAt: number;
}

export interface LeaderboardState {
  items: ToyRankEntry[];
  myRank: ToyRankEntry | null;
  rateLimited: boolean;
  isMock: boolean;
}

declare global {
  interface Window {
    toy?: ToyApi;
    __TOY_USE_MOCK__?: boolean;
  }
}

const MOCK_PFX = 'cinderwatch_toy_mock_';

export function isLocalEnv(): boolean {
  if (typeof window === 'undefined' || typeof location === 'undefined') return true;
  return (
    location.protocol === 'file:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    !!window.__TOY_USE_MOCK__ ||
    !window.toy
  );
}

function readMockStorage(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(MOCK_PFX + key) : null;
  } catch (_e) {
    return null;
  }
}

function writeMockStorage(key: string, val: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(MOCK_PFX + key, val);
  } catch (_e) {
    // Ignore storage quota or sandbox errors
  }
}

export function createMockToyApi(): ToyApi {
  return {
    isSupport: async () => true,
    getUserProfile: async () => ({
      nickname: '守火试炼者',
      avatar: '',
      toyOpenId: 'local_dev_user',
    }),
    getCloudStorage: async (keys: string[]) => {
      const out: Record<string, string> = {};
      for (const k of keys) {
        const v = readMockStorage(k);
        if (v !== null) out[k] = v;
      }
      return out;
    },
    setCloudStorage: async (obj: Record<string, string>) => {
      for (const [k, v] of Object.entries(obj)) {
        writeMockStorage(k, String(v));
      }
    },
    submitScore: async ({ score, board = 1 }) => ({ ok: true, score, board }),
    getRankList: async () => ({
      items: [
        { rank: 1, nickname: '长夜燃灯人', score: 25 },
        { rank: 2, nickname: '灰烬山口老兵', score: 18 },
        { rank: 3, nickname: '霜降守望者', score: 14 },
        { rank: 4, nickname: '风暴尖塔学徒', score: 9 },
      ],
    }),
    getMyRank: async () => {
      const best = Number(readMockStorage('bestWave') || 0) || 0;
      return best > 0 ? { rank: best >= 25 ? 1 : best >= 18 ? 2 : best >= 14 ? 3 : best >= 9 ? 4 : 5, nickname: '守火试炼者', score: best } : null;
    },
    sharePicture: async ({ base64Data }) => {
      if (typeof document !== 'undefined') {
        const a = document.createElement('a');
        a.href = base64Data;
        a.download = 'cinderwatch-battle.png';
        a.click();
      }
    },
    onPageClose: () => {},
  };
}

export function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { type?: unknown; code?: unknown };
  return e.type === 'http_error' && e.code === 307044;
}

export async function callWithBackoff<T>(fn: () => Promise<T>, retries = 3, delayMs = 800): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isRateLimitError(err) && retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return callWithBackoff(fn, retries - 1, delayMs * 2);
    }
    throw err;
  }
}

export class ToyBridge {
  user: ToyUserProfile | null = null;
  lastSubmittedScore = -1;
  private pendingState: CloudSavePayload | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private cachedBoard: LeaderboardState | null = null;
  private customApi: ToyApi | null;
  private mockApi: ToyApi = createMockToyApi();
  private lifecycleBound = false;

  constructor(customApi?: ToyApi) {
    this.customApi = customApi || null;
  }

  get isMock(): boolean {
    if (this.customApi) return false;
    return isLocalEnv();
  }

  private getApi(): ToyApi {
    if (this.customApi) return this.customApi;
    if (!isLocalEnv() && typeof window !== 'undefined' && window.toy) return window.toy;
    return this.mockApi;
  }

  async initProfiles(): Promise<ToyUserProfile | null> {
    const api = this.getApi();
    if (!api.getUserProfile) return null;
    try {
      this.user = await api.getUserProfile();
    } catch (_e) {
      this.user = null;
    }
    return this.user;
  }

  async loadCloudState(): Promise<Partial<CloudSavePayload> | null> {
    const api = this.getApi();
    if (!api.getCloudStorage) return null;
    try {
      const getCloudStorage = api.getCloudStorage.bind(api);
      const res = await callWithBackoff(() => getCloudStorage(['bestWave', 'totalSlain', 'muted', 'pixelMode', 'updatedAt']));
      if (!res || Object.keys(res).length === 0) return null;
      return {
        bestWave: res.bestWave !== undefined ? Number(res.bestWave) || 0 : undefined,
        totalSlain: res.totalSlain !== undefined ? Number(res.totalSlain) || 0 : undefined,
        muted: res.muted !== undefined ? res.muted === '1' : undefined,
        pixelMode: res.pixelMode !== undefined ? res.pixelMode === '1' : undefined,
        updatedAt: res.updatedAt !== undefined ? Number(res.updatedAt) || 0 : 0,
      };
    } catch (_e) {
      return null;
    }
  }

  saveCloudState(state: CloudSavePayload, immediate = false): Promise<boolean> {
    const api = this.getApi();
    if (!api.setCloudStorage) return Promise.resolve(false);
    this.pendingState = state;
    if (this.syncTimer !== null) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (immediate) return this.flushPending();
    return new Promise((resolve) => {
      this.syncTimer = setTimeout(async () => {
        this.syncTimer = null;
        resolve(await this.flushPending());
      }, 1500);
    });
  }

  private async flushPending(): Promise<boolean> {
    const s = this.pendingState;
    const api = this.getApi();
    if (!s || !api.setCloudStorage) return false;
    this.pendingState = null;
    const setCloudStorage = api.setCloudStorage.bind(api);
    try {
      await callWithBackoff(() =>
        setCloudStorage({
          bestWave: String(Math.max(0, Math.floor(s.bestWave || 0))),
          totalSlain: String(Math.max(0, Math.floor(s.totalSlain || 0))),
          muted: s.muted ? '1' : '0',
          pixelMode: s.pixelMode ? '1' : '0',
          updatedAt: String(s.updatedAt || Date.now()),
        })
      );
      return true;
    } catch (_e) {
      return false;
    }
  }

  async submitBestWave(bestWave: number): Promise<'ok' | 'skipped' | 'rate_limited' | 'error'> {
    const api = this.getApi();
    if (!api.submitScore) return 'skipped';
    const score = Math.max(0, Math.floor(Number(bestWave) || 0));
    if (score <= 0 || score <= this.lastSubmittedScore) return 'skipped';
    const submitScore = api.submitScore.bind(api);
    try {
      await callWithBackoff(() => submitScore({ score, board: 1 }));
      this.lastSubmittedScore = score;
      return 'ok';
    } catch (err) {
      if (isRateLimitError(err)) return 'rate_limited';
      return 'error';
    }
  }

  async fetchLeaderboard(force = false): Promise<LeaderboardState> {
    if (this.cachedBoard && !force) return this.cachedBoard;
    const api = this.getApi();
    try {
      const getRankList = api.getRankList ? api.getRankList.bind(api) : null;
      const getMyRank = api.getMyRank ? api.getMyRank.bind(api) : null;
      const [listRes, myRes] = await Promise.all([
        getRankList ? callWithBackoff(() => getRankList({ board: 1 })) : Promise.resolve(null),
        getMyRank ? callWithBackoff(() => getMyRank({ board: 1 })) : Promise.resolve(null),
      ]);
      const items = listRes && Array.isArray(listRes.items) ? listRes.items : [];
      const state: LeaderboardState = {
        items,
        myRank: myRes || null,
        rateLimited: false,
        isMock: this.isMock,
      };
      this.cachedBoard = state;
      return state;
    } catch (err) {
      const rateLimited = isRateLimitError(err);
      return {
        items: this.cachedBoard?.items || [],
        myRank: this.cachedBoard?.myRank || null,
        rateLimited,
        isMock: this.isMock,
      };
    }
  }

  async shareScreenshot(glCanvas: HTMLCanvasElement, hudCanvas?: HTMLCanvasElement | null): Promise<boolean> {
    if (typeof document === 'undefined') return false;
    const out = document.createElement('canvas');
    out.width = glCanvas.width || 1280;
    out.height = glCanvas.height || 720;
    const ctx = out.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(glCanvas, 0, 0, out.width, out.height);
    if (hudCanvas) ctx.drawImage(hudCanvas, 0, 0, out.width, out.height);
    const base64Data = out.toDataURL('image/png');
    const api = this.getApi();
    if (typeof api.sharePicture === 'function') {
      try {
        await api.sharePicture({ base64Data });
        return true;
      } catch (_e) {
        return false;
      }
    }
    return false;
  }

  bindLifecycleSave(getStateFn: () => CloudSavePayload | null): void {
    if (this.lifecycleBound || typeof document === 'undefined') return;
    this.lifecycleBound = true;
    const flush = () => {
      const s = getStateFn();
      if (!s) return;
      void this.saveCloudState(s, true);
      void this.submitBestWave(s.bestWave);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
    const api = this.getApi();
    if (typeof api.onPageClose === 'function') {
      try {
        api.onPageClose(flush);
      } catch (_e) {
        // Ignore bridge close hook errors
      }
    }
  }
}

export const toyBridge = new ToyBridge();
