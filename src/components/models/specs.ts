import type { Kind } from '@/sim/engine';

export interface QuadSpec {
  kind: Kind;
  bodyL: number; bodyH: number; bodyW: number;
  legLen: number; legR: number; legX: number; legZ: number;
  neckL: number; neckR: number; neckBase: number; headL: number; headW: number; headH: number;
  earL: number; tailL: number; tail: 'hang' | 'bushy' | 'short';
  color: string; muzzle: string; tailTip: string; hoof: string;
  antlers: boolean; udder: boolean; swing: number; grazeReach: number;
}

export const COW: QuadSpec = {
  kind: 'cow', bodyL: 1.9, bodyH: 0.85, bodyW: 0.75, legLen: 0.6, legR: 0.06, legX: 0.26, legZ: 0.62,
  neckL: 0.55, neckR: 0.15, neckBase: 0.25, headL: 0.45, headW: 0.28, headH: 0.3,
  earL: 0.16, tailL: 0.75, tail: 'hang', color: '#eceae3', muzzle: '#d7a79d', tailTip: '#1c1a1a', hoof: '#2a2522',
  antlers: false, udder: true, swing: 0.42, grazeReach: 1.35,
};
export const DEER: QuadSpec = {
  kind: 'deer', bodyL: 1.25, bodyH: 0.5, bodyW: 0.38, legLen: 0.85, legR: 0.04, legX: 0.13, legZ: 0.42,
  neckL: 0.55, neckR: 0.09, neckBase: -0.55, headL: 0.3, headW: 0.15, headH: 0.17,
  earL: 0.13, tailL: 0.14, tail: 'short', color: '#98693f', muzzle: '#3a2a20', tailTip: '#f1e6d2', hoof: '#201a16',
  antlers: false, udder: false, swing: 0.5, grazeReach: 1.4,
};
export const FOX: QuadSpec = {
  kind: 'fox', bodyL: 0.7, bodyH: 0.27, bodyW: 0.22, legLen: 0.26, legR: 0.025, legX: 0.08, legZ: 0.24,
  neckL: 0.15, neckR: 0.06, neckBase: -0.05, headL: 0.2, headW: 0.12, headH: 0.12,
  earL: 0.08, tailL: 0.45, tail: 'bushy', color: '#c4622a', muzzle: '#efe3d0', tailTip: '#f4ead8', hoof: '#1c1612',
  antlers: false, udder: false, swing: 0.55, grazeReach: 1.2,
};
export const WILD_BOAR: QuadSpec = {
  kind: 'wild_boar', bodyL: 1.05, bodyH: 0.55, bodyW: 0.52, legLen: 0.48, legR: 0.075, legX: 0.19, legZ: 0.34,
  neckL: 0.28, neckR: 0.16, neckBase: -0.18, headL: 0.34, headW: 0.27, headH: 0.25,
  earL: 0.16, tailL: 0.2, tail: 'short', color: '#554033', muzzle: '#92745d', tailTip: '#33251d', hoof: '#211b17',
  antlers: false, udder: false, swing: 0.48, grazeReach: 0.8,
};
export const ELEPHANT: QuadSpec = {
  kind: 'elephant', bodyL: 2.35, bodyH: 1.45, bodyW: 1.35, legLen: 0.95, legR: 0.18, legX: 0.48, legZ: 0.78,
  neckL: 0.38, neckR: 0.34, neckBase: -0.05, headL: 0.68, headW: 0.62, headH: 0.62,
  earL: 0.78, tailL: 0.62, tail: 'hang', color: '#85847d', muzzle: '#77766f', tailTip: '#686760', hoof: '#55554f',
  antlers: false, udder: false, swing: 0.18, grazeReach: 0.45,
};
export const LION: QuadSpec = {
  kind: 'lion', bodyL: 1.55, bodyH: 0.78, bodyW: 0.68, legLen: 0.68, legR: 0.09, legX: 0.27, legZ: 0.52,
  neckL: 0.4, neckR: 0.19, neckBase: -0.22, headL: 0.38, headW: 0.31, headH: 0.3,
  earL: 0.13, tailL: 0.95, tail: 'hang', color: '#b9853f', muzzle: '#d7b77f', tailTip: '#2d2117', hoof: '#3a2b20',
  antlers: false, udder: false, swing: 0.42, grazeReach: 0.75,
};
export const SPECS: Record<Kind, QuadSpec> = { cow: COW, deer: DEER, fox: FOX, wild_boar: WILD_BOAR, elephant: ELEPHANT, lion: LION };
