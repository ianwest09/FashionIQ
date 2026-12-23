import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../lib/context';
import { must, sb, type Row } from '../lib/supabase';
import { LESSONS } from '../content/academy';
import { Alert, Badge, Card, Empty, Page, useAction, useLoad } from '../ui/kit';

const useProgress = () => {
  const { session } = useApp();
  return useLoad<Row[]>(() => must(sb.from('lesson_progress').select('*').eq('user_id', session!.user.id)), [session?.user.id]);
};

export function Academy() {
  const { data } = useProgress();
  const done = data?.filter((p) => p.completed).length ?? 0;
  return (
    <Page title="Academy" kicker={`Knowledge & AI academy · ${done} of ${LESSONS.length} complete`}>
      <div className="lessons">
        {LESSONS.map((l, i) => (
          <Link key={l.slug} to={`/academy/${l.slug}`} className="lesson">
            <span className="num">{String(i + 1).padStart(2, '0')}</span><h2>{l.topic}</h2><p>{l.summary}</p>
            {data?.some((p) => p.lesson_slug === l.slug && p.completed) && <Badge value="done" />}
          </Link>
        ))}
      </div>
    </Page>
  );
}

export function Lesson() {
  const { slug } = useParams();
  const { session } = useApp();
  const l = LESSONS.find((x) => x.slug === slug);
  const { data, reload } = useProgress();
  const action = useAction(reload);
  const mine = data?.find((p) => p.lesson_slug === slug);
  const [notes, setNotes] = useState<string>();
  if (!l) return <Page title="Lesson" back="/academy"><Empty>Lesson not found.</Empty></Page>;
  const save = (completed: boolean) => action.run(() => must(sb.from('lesson_progress').upsert(
    { user_id: session!.user.id, lesson_slug: l.slug, completed, exercise_notes: notes ?? mine?.exercise_notes ?? null, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,lesson_slug' }).select().single()));
  return (
    <Page title={l.topic} kicker="Traditional and AI-assisted" back="/academy">
      <p className="lede">{l.summary}</p>
      <div className="grid2"><Card title="Traditional method"><p>{l.traditional}</p></Card><Card title="AI-assisted method"><p>{l.ai}</p></Card></div>
      <Card title="Workflow"><ol className="flow">{l.workflow.map((s) => <li key={s}>{s}</li>)}</ol><p><strong>Tools:</strong> {l.tools}</p></Card>
      <Card title="Practical example"><p>{l.example}</p></Card>
      <div className="grid2">
        <Card title="Benefits"><p>{l.benefits}</p></Card><Card title="Limitations"><p>{l.limitations}</p></Card>
        <Card title="Common mistakes"><p>{l.mistakes}</p></Card><Card title="How to verify"><p>{l.verify}</p></Card>
      </div>
      <Card title="Exercise">
        <p>{l.exercise}</p>
        <label><span>Your notes</span><textarea rows={4} value={notes ?? mine?.exercise_notes ?? ''} onChange={(e) => setNotes(e.target.value)} /></label>
        <div className="actions"><button onClick={() => save(mine?.completed ?? false)}>Save notes</button>
          <button className="primary" onClick={() => save(!mine?.completed)}>{mine?.completed ? 'Mark incomplete' : 'Mark complete'}</button>
          <Link className="button" to={l.app[1]}>Apply it: {l.app[0]}</Link></div>
        <Alert error={action.error} />
      </Card>
    </Page>
  );
}
