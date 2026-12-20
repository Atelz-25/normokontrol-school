// Сообщения между страницей и Web Worker. Только простые данные: их копирует браузер.
import type { Report } from '../core/engine/index.ts';
import type { ParagraphRole } from '../core/model/types.ts';
import type { Profile } from '../core/profiles/types.ts';
import type { DocxErrorCode } from '../core/reader/errors.ts';

export type WorkerRequest =
  | { kind: 'check'; id: number; bytes: ArrayBuffer; profile: Profile; fileName: string }
  | {
      kind: 'fix';
      id: number;
      bytes: ArrayBuffer;
      profile: Profile;
      fileName: string;
      ruleIds: string[];
      scope?: Record<string, number[]>;
    };

// Карта документа: по абзацу роль, «пустой или нет» и длина. Текста здесь нет специально:
// карте он не нужен, а лишний раз гонять текст работы между потоками незачем.
export interface MapParagraph {
  index: number;
  role: ParagraphRole;
  empty: boolean;
  length: number;
}

export type CheckResponse =
  | { kind: 'check'; id: number; ok: true; report: Report; map: MapParagraph[] }
  | { kind: 'check'; id: number; ok: false; code: DocxErrorCode };

export type FixResponse =
  | {
      kind: 'fix';
      id: number;
      ok: true;
      bytes: ArrayBuffer; // исправленный файл
      applied: Record<string, number>;
      notes: string[];
      removed: number[];
      report: Report; // проверка исправленного файла
      map: MapParagraph[];
    }
  | { kind: 'fix'; id: number; ok: false; code: DocxErrorCode };

// Ход проверки: этап закончился. 'rules' — проверены все правила.
export type CheckStep = 'archive' | 'styles' | 'paragraphs' | 'rules';
export interface ProgressMessage {
  kind: 'progress';
  id: number;
  step: CheckStep;
}

export type WorkerResponse = CheckResponse | FixResponse;
export type WorkerMessage = WorkerResponse | ProgressMessage;
