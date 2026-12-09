import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, BookOpen, FlaskConical, Lightbulb, PlayCircle, RotateCcw } from 'lucide-react';
import { KatexMath } from '../../common/KatexMath';
import { SectionHeading } from '../DocsPrimitives';
import { buildDocsHash } from '../docsRoute';
import type { DocsPageProps } from '../pages/StartPages';
import { chapters, type Chapter } from './lessons';
import { CourseLab, FilterExperiment, MeshAcDeepDive, RampExperiment } from './Labs';
import { CourseText } from './CourseText';
import { LessonFilm } from './films/LessonFilm';
import { Figure, ResistorNetworkFigure } from './Figures';
import { generateExam } from './examGenerator';
import { exam, practice, type Question } from './questions';
import '../../../styles/course.css';

type Answers = number[][];

export function gradeQuestion(question: Question, selected: number[]) {
  return question.choices.every((_, i) => selected.includes(i) === question.correct.includes(i));
}

const examKey = 'obwody:exam:v2';
const legacyKey = 'obwody:exam:v1';

function newSeed(previous?: number) {
  const seed = Math.floor(Math.random()*0xffffffff) + 1;
  return seed === previous ? seed % 0xffffffff + 1 : seed;
}

function readSeed() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(examKey) ?? 'null');
    if (Number.isInteger(saved?.seed) && saved.seed >= 0 && saved.seed <= 0xffffffff) return saved.seed as number;
    const legacy = readExamAttempt(exam, 0);
    if (legacy?.answers.some(row => row.length)) return 0;
  } catch { /* Przy braku pamięci egzamin nadal działa. */ }
  return newSeed();
}

// Zachowaj podejście przy powrocie z odsyłacza do powtórki.
function readExamAttempt(questions: Question[], seed: number) {
  try {
    let saved = JSON.parse(sessionStorage.getItem(examKey) ?? 'null');
    if (!saved && seed === 0) saved = JSON.parse(sessionStorage.getItem(legacyKey) ?? 'null');
    if ((saved?.seed ?? 0) !== seed) return null;
    if (Array.isArray(saved?.answers) && saved.answers.length === questions.length &&
        saved.answers.every((row: unknown, i: number) => Array.isArray(row) &&
          row.every(j => Number.isInteger(j) && j >= 0 && j < questions[i].choices.length))) {
      return { answers: saved.answers as Answers, submitted: saved.submitted === true };
    }
  } catch { /* Pamięć sesji może być wyłączona. */ }
  return null;
}

function Quiz({ questions, seed, onDraw }: { questions: Question[]; seed?: number; onDraw?: () => void }) {
  const isExam = seed !== undefined;
  const [initial] = useState(() => seed === undefined ? null : readExamAttempt(questions, seed));
  const [answers, setAnswers] = useState<Answers>(() => initial?.answers ?? questions.map(() => []));
  const [submitted, setSubmitted] = useState(initial?.submitted ?? false);
  useEffect(() => {
    if (isExam) {
      try { sessionStorage.setItem(examKey, JSON.stringify({ seed, answers, submitted })); }
      catch { /* Rozwiązywanie arkusza działa również bez pamięci sesji. */ }
    }
  }, [answers, submitted, isExam, seed]);
  const completed = answers.filter(x => x.length).length;
  const maxScore = questions.reduce((s,q) => s+(q.points ?? 1), 0);
  const score = questions.reduce((s,q,i) => s+(gradeQuestion(q, answers[i]) ? q.points ?? 1 : 0), 0);
  const result = submitted ? `Wynik: ${score} z ${maxScore} pkt.` : '';
  return <form className="course-quiz" onSubmit={e => { e.preventDefault(); setSubmitted(true); }}>
    {onDraw && <div className="course-quiz-actions"><strong>{seed ? 'Arkusz nr ' + seed : 'Arkusz A/B'}</strong>
      <button className="docs-demo-btn" type="button" onClick={onDraw}><RotateCcw size={14} /> Losuj nowy arkusz</button></div>}
    <p>{isExam ? 'W zadaniach liczbowych wybierz wynik po zaokrągleniu do trzech miejsc, jeśli jest potrzebne. ' : ''}Zaznacz wszystkie prawdziwe odpowiedzi. Punkty za pytanie otrzymasz za pełny poprawny zestaw.</p>
    {questions.map((q,i) => {
      const ok = gradeQuestion(q, answers[i]);
      return <fieldset className="course-question" key={q.title}>
        <legend>{i+1}. {q.title} <small>{q.points ?? 1} pkt</small></legend>
        <p><CourseText text={q.prompt} /></p>
        {q.figure && <Figure kind={q.figure} shuntFirst={q.shuntFirst} />}
        {q.circuit && <ResistorNetworkFigure circuit={q.circuit} />}
        {q.choices.map((choice,j) => <label key={choice} className={'course-choice'+(submitted && q.correct.includes(j) ? ' course-right' : '')}>
          <input type="checkbox" checked={answers[i].includes(j)} disabled={submitted} onChange={e => {
            const checked = e.target.checked;
            setAnswers(prev => prev.map((row,k) => k === i ? checked ? [...row,j] : row.filter(x => x !== j) : row));
          }} /><span><CourseText text={choice} /></span></label>)}
        {submitted && <div className="course-feedback"><strong>{ok ? 'Poprawnie.' : 'Wróć do tego pytania.'}</strong> Poprawne odpowiedzi: {q.correct.map((j,k) => <span key={j}>{k ? ' · ' : ''}<CourseText text={q.choices[j]} /></span>)}<p><CourseText text={q.why} /></p>
          {isExam && <a href={buildDocsHash(q.chapter,q.topic)}>Powtórz zagadnienie <ArrowRight size={13} /></a>}</div>}
      </fieldset>;
    })}
    <div className="course-quiz-actions"><div role="status">{submitted ? <strong>{result}</strong> : `Udzielone odpowiedzi: ${completed} z ${questions.length}`}</div>
      {submitted ? <button className="docs-demo-btn" type="button" onClick={() => {setAnswers(questions.map(() => []));setSubmitted(false);}}><RotateCcw size={14} /> {isExam ? 'Powtórz ten arkusz' : 'Nowa próba'}</button>
      : <button className="docs-cta-btn" type="submit" disabled={completed !== questions.length}>Sprawdź {isExam ? 'arkusz' : 'odpowiedzi'}</button>}</div>
  </form>;
}

const labTitles: Record<Chapter['id'], string> = {
  'kurs-podstawy': 'Pomiar na dzielniku',
  'kurs-sieci': 'Dwie drabinki',
  'kurs-ac': 'Trójkąt wskazów',
  'kurs-metody': 'Prąd wspólnej gałęzi',
  'kurs-komutacja': 'Ładowanie po przełączeniu',
  'kurs-widmo': 'Składanie prostokąta',
  'kurs-czworniki': 'Kolejność stopni w kaskadzie',
  'kurs-linie': 'Sonda na linii transmisyjnej',
  'kurs-rozproszenie': 'Dokąd płynie moc?',
};
export function CoursePage({ chapter, onSelectSection, onOpenPreset }: {
  chapter: Chapter;
  onOpenPreset?: (presetId: string, openAnalysis?: boolean) => void;
} & Pick<DocsPageProps, 'onSelectSection'>) {
  const [film, setFilm] = useState<Chapter['topics'][number] | null>(null);
  const index = chapters.indexOf(chapter);
  return <>
    <nav className="course-path" aria-label="Przebieg kursu">{chapters.map((c,i) =>
      <a key={c.id} href={buildDocsHash(c.id)} aria-current={c === chapter ? 'step' : undefined} aria-label={`Lekcja ${i+1}: ${c.title}`} title={c.title}>{i+1}</a>
    )}<span>Lekcja {index+1} z {chapters.length}</span></nav>
    <a className="course-map-link" href={buildDocsHash('mapa-pojec')}>Mapa pojęć <ArrowRight size={14} /></a>
    {chapter.topics.map(topic => <section key={topic.id}>
      <SectionHeading id={topic.id} pageId={chapter.id} onSelectSection={onSelectSection}>{topic.title}</SectionHeading>
      <button className="course-film-launch" type="button" aria-haspopup="dialog" aria-label={'Obejrzyj animację: '+topic.title} onClick={() => setFilm(topic)}><PlayCircle size={16}/> Obejrzyj animację</button>
      {topic.id === 'wstep-obwod' && <Figure kind="hydraulic" />}
      {(topic.id === 'wrota' || topic.id === 'macierze') && <Figure kind="ports" />}
      {topic.id === 'rlgc' && <Figure kind="line-cell" />}
      {topic.id === 'mostek' && <Figure kind="bridge" />}
      {topic.id === 'struktury' && <Figure kind="networks" />}
      {topic.id === 'fale-mocy' && <Figure kind="scattering" />}
      {topic.id === 'zrodla' && <Figure kind="sources" />}
      {topic.id === 'ladunek' && <Figure kind="arrows" />}
      {topic.id === 'gwiazda' && <Figure kind="star" />}
      <div className="course-metaphor"><h3><Lightbulb size={16}/> Wyobraź to sobie</h3><p><CourseText text={topic.metaphor} /></p></div>
      {topic.text.map(p => <p key={p}><CourseText text={p} /></p>)}
      <div className="course-formula"><KatexMath tex={topic.formula} displayMode /></div>
      <div className="course-formula-notes">
        <strong>Jak czytać ten wzór?</strong>
        <ul>{topic.formulaNotes.map(note => <li key={note}><CourseText text={note} /></li>)}</ul>
      </div>
      {topic.tip && <div className="course-tip"><strong><AlertTriangle size={15}/> Na co uważać</strong><p><CourseText text={topic.tip} /></p></div>}
      {topic.id === 'impedancja' && <Figure kind="ac" />}
      {topic.id === 'mnw' && <Figure kind="node" />}
      {topic.id === 'mpo' && <Figure kind="meshes" />}
      {topic.id === 'dzielniki' && <Figure kind="divider" />}
      {topic.id === 'pamiec' && <Figure kind="switch" />}
      <div className="course-worked"><h3><BookOpen size={16}/> Zadanie do rozwiązania</h3><p><CourseText text={topic.problem} /></p>
        <details><summary>Prześledź rozwiązanie</summary><ol>{topic.steps.map(s => <li key={s}><CourseText text={s} /></li>)}</ol></details>
      </div>
      {topic.id === 'filtr' && <FilterExperiment />}
      {topic.id === 'heaviside' && <RampExperiment />}
      {topic.id === 'oczka-ze-zrodlem' && <MeshAcDeepDive onOpenPreset={onOpenPreset} />}
    </section>)}
    <SectionHeading id="laboratorium" pageId={chapter.id} onSelectSection={onSelectSection}><FlaskConical size={18}/> {labTitles[chapter.id]}</SectionHeading>
    <CourseLab id={chapter.id} />
    {film && <LessonFilm topic={film} onClose={() => setFilm(null)} />}
    <SectionHeading id="quiz" pageId={chapter.id} onSelectSection={onSelectSection}>Sprawdź się</SectionHeading>
    <Quiz questions={practice.filter(q => q.chapter === chapter.id)} />
  </>;
}

export function ExamPage({ onSelectSection }: Pick<DocsPageProps, 'onSelectSection'>) {
  const [seed, setSeed] = useState(readSeed);
  const questions = useMemo(() => seed === 0 ? exam : generateExam(seed), [seed]);
  return <>
    <SectionHeading id="arkusz-probny" pageId="kurs-egzamin" onSelectSection={onSelectSection}>Arkusz próbny</SectionHeading>
    <Quiz key={seed} questions={questions} seed={seed} onDraw={() => {setSeed(newSeed(seed)); onSelectSection('arkusz-probny');}} />
  </>;
}
