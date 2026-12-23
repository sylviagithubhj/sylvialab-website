import { createClient } from '@supabase/supabase-js';
import { useEffect, useState, useCallback } from 'react';

const cfg = (window as any).__DEAR_CONFIG || {};
export const CONFIG = {
  url: cfg.SUPABASE_URL as string,
  key: cfg.SUPABASE_ANON_KEY as string,
  emailOtp: !!cfg.EMAIL_OTP,
};
export const configured = !!CONFIG.url && !CONFIG.url.includes('YOUR-PROJECT') && !!CONFIG.key && !CONFIG.key.includes('YOUR-ANON');
export const supabase = createClient(configured ? CONFIG.url : 'https://example.supabase.co', configured ? CONFIG.key : 'x', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const BUCKET = 'attachments';

// ---------- 콘텐츠 정의 ----------
export type Kind = 'wish' | 'praise' | 'moment' | 'leave' | 'together' | 'meme' | 'quote' | 'emoji3' | 'prophecy' | 'ability' | 'song';

export const KINDS: { id: Kind; title: string; q: string; ex: string; color: string; shape: string; core: boolean; photoHint: string }[] = [
  { id: 'wish', title: '2027년 나의 소원', q: '내년 크리스마스에는 어떤 모습의 나이고 싶나요?', ex: '첫 월급 받기, 좋은 동료 만나기, 원하는 회사에 취업하기, 행복하게 일하기.', color: 'red', shape: 'round', core: true, photoHint: '가고 싶은 회사, 드림 오피스, 미래의 모습' },
  { id: 'praise', title: '올해의 나에게 칭찬', q: '아무도 몰라도 나만큼은 알아주고 싶은 올해의 노력은 무엇인가요?', ex: '포기하지 않았다. 발표를 피하지 않게 됐다. 내 의견을 말할 수 있게 됐다.', color: 'gold', shape: 'star', core: true, photoHint: '첫 디자인 결과물, 성장한 작업물' },
  { id: 'moment', title: '함께해서 좋았던 순간', q: '12기에서 가장 기억에 남는 순간은 언제인가요?', ex: '첫 프로젝트 발표, 팀원들과 밤늦게 웃었던 순간, 처음으로 디자인이 완성됐던 날.', color: 'pink', shape: 'heart', core: true, photoHint: 'ZEP 단체사진, 팀 프로젝트, 웃긴 순간' },
  { id: 'leave', title: '올해에 두고 갈 것', q: '2027년에는 내려놓고 싶은 생각이나 습관은 무엇인가요?', ex: '남과 비교하기, 완벽주의, 시작하기도 전에 걱정하기.', color: 'blue', shape: 'snowflake', core: true, photoHint: '재미있는 짤, 밈, 직접 그린 그림' },
  { id: 'together', title: '우리 모두의 소원', q: '함께 공부한 12기 동료들에게 어떤 미래가 펼쳐졌으면 좋겠나요?', ex: '우리 모두 각자의 속도로 원하는 곳에 도착하기.', color: 'gold', shape: 'star', core: true, photoHint: '단체사진, 응원 이미지' },
  { id: 'meme', title: '올해의 밈', q: '우리 12기를 밈 하나로 표현한다면?', ex: '“일단 피그마 켜고 생각해 보자”', color: 'silver', shape: 'gift', core: false, photoHint: '밈 이미지' },
  { id: 'quote', title: '올해의 명대사', q: '수업 중 가장 기억에 남는 말은?', ex: '“디자인은 결국 사람을 이해하는 일이에요.”', color: 'ivory', shape: 'ribbon', core: false, photoHint: '그 순간의 사진' },
  { id: 'emoji3', title: '올해의 나를 이모지로', q: '올해의 나를 이모지 3개로 표현한다면?', ex: '🔥😵‍💫🌱', color: 'pink', shape: 'bell', core: false, photoHint: '' },
  { id: 'prophecy', title: '2027년 예언', q: '내년에 나에게 일어날 기분 좋은 일은?', ex: '봄에 첫 출근을 한다.', color: 'blue', shape: 'star', core: false, photoHint: '' },
  { id: 'ability', title: '산타에게 부탁하기', q: '딱 하나의 능력을 선물 받을 수 있다면?', ex: '아침에 바로 일어나는 능력.', color: 'red', shape: 'gingerbread', core: false, photoHint: '' },
  { id: 'song', title: '크리스마스 플레이리스트', q: '동료들과 함께 듣고 싶은 노래는?', ex: '노래 제목 – 가수', color: 'silver', shape: 'bell', core: false, photoHint: '앨범 커버 사진' },
];
export const kindOf = (k: string) => KINDS.find((x) => x.id === k) || KINDS[0];

export const SHAPES = [
  ['round', '원형'], ['star', '별'], ['heart', '하트'], ['snowflake', '눈송이'], ['ribbon', '리본'], ['bell', '종'], ['gingerbread', '진저브레드'], ['gift', '선물 상자'],
] as const;
export const COLORS: Record<string, { label: string; base: string; light: string; dark: string }> = {
  red: { label: '레드', base: '#a3202f', light: '#e0525d', dark: '#5c0f19' },
  gold: { label: '골드', base: '#c79a3e', light: '#f2d58c', dark: '#7a5a1c' },
  pink: { label: '핑크', base: '#cf6f86', light: '#f4b3c2', dark: '#7c3346' },
  blue: { label: '블루', base: '#2f5b8f', light: '#7ea7d6', dark: '#16304f' },
  silver: { label: '실버', base: '#9aa3ab', light: '#e3e8ec', dark: '#5a636b' },
  ivory: { label: '아이보리', base: '#e9ddc4', light: '#fffaf0', dark: '#a89a7c' },
};
export const FINISHES = [['matte', '무광'], ['glitter', '글리터'], ['glass', '유리'], ['velvet', '벨벳']] as const;
export const PATTERNS = [['simple', '심플'], ['dot', '도트'], ['stripe', '스트라이프'], ['snow', '눈꽃'], ['check', '체크']] as const;
export const EMOJIS = ['', '✨', '🎄', '🎁', '⭐', '❄️', '💌', '🔔', '🕯️', '🦌', '☃️', '🍪', '❤️', '🌱', '🎨', '💼', '🌈', '🍀'];

export const LETTER_TYPES = [
  ['thanks', '고마워', '그때 미처 하지 못했던 감사 인사'],
  ['cool', '멋있었어', '내가 발견한 너의 강점'],
  ['cheer', '응원할게', '앞으로의 커리어를 위한 응원'],
  ['friend', '친해지고 싶었어', '평소 많이 이야기하지 못했던 동료에게'],
  ['nextyear', '내년에도 보자', '수료 이후에도 이어가고 싶은 인연'],
  ['free', '그냥 전하고 싶은 말', '자유롭게 작성'],
] as const;
export const letterTypeLabel = (t: string) => (LETTER_TYPES.find((x) => x[0] === t)?.[1] as string) || (t === 'santa' ? '시크릿 산타' : t === 'instructor' ? '강사님의 편지' : '편지');

export const PAPERS: Record<string, { label: string; bg: string; ink: string; line: string }> = {
  ivory: { label: '아이보리', bg: '#f7efdf', ink: '#3b2a1c', line: '#e6d6b8' },
  snow: { label: '스노우', bg: '#f4f6f8', ink: '#243140', line: '#dce3ea' },
  kraft: { label: '크라프트', bg: '#dcc29b', ink: '#3a2614', line: '#c9ab80' },
  rose: { label: '로즈', bg: '#f6e1e1', ink: '#4a2228', line: '#ecc6c8' },
  mint: { label: '민트', bg: '#e3efe6', ink: '#1f3a2b', line: '#c8dccd' },
  night: { label: '밤하늘', bg: '#1b2a3d', ink: '#efe6d2', line: '#2c3f57' },
};
export const THEMES: Record<string, string> = { classic: '클래식', pine: '솔잎', starry: '별빛', candy: '캔디케인', vintage: '빈티지' };
export const ENVELOPES: Record<string, { label: string; bg: string; ink: string }> = {
  burgundy: { label: '버건디', bg: '#6e1a26', ink: '#f6ead3' },
  forest: { label: '포레스트', bg: '#1f4a33', ink: '#f6ead3' },
  ivory: { label: '아이보리', bg: '#efe3c8', ink: '#4a3420' },
  navy: { label: '네이비', bg: '#1d2b47', ink: '#f6ead3' },
  gold: { label: '골드', bg: '#b88d3a', ink: '#2b1d0b' },
};
export const STAMPS: Record<string, [string, string]> = { tree: ['🎄', '트리'], star: ['⭐', '별'], deer: ['🦌', '루돌프'], snowman: ['☃️', '눈사람'], bell: ['🔔', '종'], gift: ['🎁', '선물'] };
export const WAXES: Record<string, [string, string]> = { gold: ['#b8892f', '골드'], red: ['#8e1b24', '레드'], green: ['#25543a', '그린'], silver: ['#8f969c', '실버'] };
export const STICKERS = ['🎄', '⭐', '❄️', '🎁', '🔔', '🦌', '🍪', '☃️', '💌', '🕯️', '🧦', '🌟'];

export const GIFTS: Record<string, [string, string]> = {
  confidence: ['💪', '자신감'], courage: ['🦁', '용기'], luck: ['🍀', '행운'], rest: ['☕', '휴식'],
  pass: ['📮', '합격'], happiness: ['🌈', '행복'], colleague: ['🤝', '좋은 동료'], newstart: ['🌱', '새로운 시작'],
};

export const ALBUM_CATS: Record<string, string> = {
  first_meet: '우리의 첫 만남', project: '함께한 프로젝트', laugh: '가장 많이 웃었던 날', team: '우리 팀의 추억',
  remember: '기억하고 싶은 순간', meme: '올해의 밈', free: '자유로운 추억',
};

// ---------- 서버 시간 기준 공개 상태 ----------
type EventInfo = { revealAt: number; offset: number; loaded: boolean; at?: number };
let eventCache: EventInfo = { revealAt: Date.parse('2026-12-31T09:00:00+09:00'), offset: 0, loaded: false };
// 공개일을 "1월 31일"처럼 한국 시간으로 보여줘요 (관리자가 바꾸면 따라 바뀌어요)
export const openDay = () => { const d = new Date(eventCache.revealAt + 9 * 3600e3); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };
export const openDayEn = () => new Date(eventCache.revealAt + 9 * 3600e3).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
const listeners = new Set<() => void>();

let lastTry = 0;
export async function loadEvent() {
  lastTry = Date.now();
  const t0 = Date.now();
  const { data } = await supabase.rpc('event_info');
  const t1 = Date.now();
  const row = data?.[0];
  if (row) {
    const server = Date.parse(row.server_now);
    eventCache = { revealAt: Date.parse(row.reveal_at), offset: server - (t0 + t1) / 2, loaded: true, at: Date.now() };
    listeners.forEach((f) => f());
  }
}
export const serverNow = () => Date.now() + eventCache.offset;

export function useEvent() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    listeners.add(f);
    // 관리자가 공개 시각을 바꿔도 열려 있는 화면이 1분 안에 따라가요
    const tick = setInterval(() => { f(); if (Date.now() - Math.max(lastTry, eventCache.at || 0) > 60000) loadEvent(); }, 1000);
    const vis = () => { if (document.visibilityState === 'visible') loadEvent(); };
    document.addEventListener('visibilitychange', vis);
    if (!eventCache.loaded) loadEvent();
    return () => { listeners.delete(f); clearInterval(tick); document.removeEventListener('visibilitychange', vis); };
  }, []);
  const now = serverNow();
  const left = Math.max(0, eventCache.revealAt - now);
  return { revealed: left <= 0, left, revealAt: eventCache.revealAt, loaded: eventCache.loaded };
}

// ---------- 공통 도우미 ----------
export function useDebounced(fn: () => void, deps: any[], ms = 900, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function errMsg(e: any): string {
  const m = String(e?.message || e || '');
  if (m.includes('too_many_attempts')) return '코드를 여러 번 틀렸어요. 10분 뒤에 다시 시도해 주세요.';
  if (m.includes('bad_code')) return '입장 코드가 맞지 않아요. 선생님께 받은 코드를 다시 확인해 주세요.';
  if (m.includes('not_registered')) return '명단에 없는 이름이에요. 선생님께 받은 명단의 이름 그대로 적어 주세요.';
  if (m.includes('bad_class_code')) return '반 코드가 맞지 않아요.';
  if (m.includes('already_claimed')) return '이 이름은 이미 다른 계정과 연결되어 있어요. 본인이 맞다면 선생님께 말씀해 주세요.';
  if (m.includes('row-level security') || m.includes('permission')) return '지금은 이 작업을 할 수 없어요. (공개일 이후에는 수정할 수 없어요)';
  if (m.includes('sealed')) return `${openDay()} 아침까지 봉인되어 있어요.`;
  if (m.includes('santa_letters_exist')) return '이미 산타 편지가 있어서 다시 배정할 수 없어요. 지금 짝 그대로 지켜 둘게요.';
  if (m.includes('roster_has_content')) return '이미 편지나 오너먼트, 산타 짝이 있는 사람이라 명단에서 지울 수 없어요. 로그인 문제라면 “연결 풀기”를 써 주세요.';
  if (m.includes('reveal_in_past')) return '이미 지난 시각으로는 바꿀 수 없어요. 앞으로의 시각을 넣어 주세요.';
  if (m.includes('Failed to fetch')) return '인터넷 연결을 확인해 주세요.';
  return m || '알 수 없는 오류가 생겼어요.';
}

export function useAsync<T>(fn: () => Promise<T>, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const run = useCallback(async () => {
    setLoading(true);
    try { setData(await fn()); setError(''); } catch (e) { setError(errMsg(e)); }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { data, error, loading, reload: run, setData };
}

export async function rpc<T = any>(name: string, args?: any): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function saveNodeAsImage(node: HTMLElement | null, filename: string) {
  if (!node) return;
  const { toPng } = await import('html-to-image');
  const url = await toPng(node, { pixelRatio: 2, cacheBust: true });
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
}

export const pad = (n: number) => String(n).padStart(2, '0');
export function splitLeft(ms: number) {
  const s = Math.floor(ms / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
