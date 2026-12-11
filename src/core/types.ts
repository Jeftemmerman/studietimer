export type Phase = 'idle' | 'study' | 'break';
export type BreakType = 'short' | 'long' | 'meal';

export interface StudySession {
  id: string;
  kind: 'study';
  subject: string;
  /** wandklok-tijdstempels (ms sinds epoch) */
  start: number;
  end: number;
  plannedMin: number;
  actualMs: number;
  stoppedEarly: boolean;
  /** 1–5, ontbreekt zolang niet beoordeeld */
  focus?: number;
  task?: string;
  taskDone?: boolean;
}

export interface BreakSession {
  id: string;
  kind: 'break';
  breakType: BreakType;
  start: number;
  end: number;
  plannedMin: number;
  actualMs: number;
}

export type Session = StudySession | BreakSession;

export const isStudy = (s: Session): s is StudySession => s.kind === 'study';
export const isBreak = (s: Session): s is BreakSession => s.kind === 'break';

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
