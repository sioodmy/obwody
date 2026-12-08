import { basicsChapters } from './chapters/basics';
import { acAndMethodsChapters } from './chapters/acAndMethods';
import { transientsAndSpectrumChapters } from './chapters/transientsAndSpectrum';
import { twoPortsAndLinesChapters } from './chapters/twoPortsAndLines';

export interface Topic {
  id: string;
  title: string;
  metaphor: string;
  text: string[];
  formula: string;
  formulaNotes: string[];
  tip?: string;
  problem: string;
  steps: string[];
}

export interface Chapter {
  id: CourseId;
  title: string;
  intro: string;
  topics: Topic[];
}

export const courseIds = [
  'kurs-podstawy',
  'kurs-sieci',
  'kurs-ac',
  'kurs-metody',
  'kurs-komutacja',
  'kurs-widmo',
  'kurs-czworniki',
  'kurs-linie',
  'kurs-rozproszenie',
] as const;
export type CourseId = (typeof courseIds)[number];

export const chapters: Chapter[] = [
  ...basicsChapters,
  ...acAndMethodsChapters,
  ...transientsAndSpectrumChapters,
  ...twoPortsAndLinesChapters,
];
