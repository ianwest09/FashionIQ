import { useState, type FormEvent } from 'react';
import { useApp } from '../lib/context';
import { list, must, sb, type Row } from '../lib/supabase';
import { loadBusinessData } from '../lib/data';
import { buildContext, MODES, ruleAnalyst, SYSTEM, type Mode } from '../lib/assistant';
import { date } from '../lib/format';
import { Alert, Badge, Card, Empty, Loading, Page, useAction, useLoad } from '../ui/kit';
import { Resource } from '../ui/Resource';

const EXTRA = ['bom_lines', 'operations', 'measurement_points', 'samples', 'inspections', 'defects', 'production_events', 'sale_items', 'feedback', 'campaigns', 'materials', 'passports'];

export default function Assistant() {
  const { business, bid, can, session } = useApp();
  const [mode, setMode] = useState<Mode>('business');
  const [question, setQuestion] = useState('');
  const [withMoney, setWithMoney] = useState(false);
  const [conversation, setConversation] = useState('');
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState(0);
  const modeName = MODES.find((m) => m[0] === mode)![1];
  const data = useLoad(() => loadBusinessData(business!, EXTRA), [bid]);
  const provider = useLoad(async () => {
    const { data: r, error } = await sb.functions.invoke('assistant', { body: { action: 'status' } });
    return error || !r?.configured ? null : (r as { model: string; host: string });
  }, []);
  const history = useLoad(() => must<Row[]>(sb.from('ai_conversations').select('*').eq('business_id', bid).eq('created_by', session!.user.id).is('deleted_at', null).order('created_at', { ascending: false }).limit(15)), [bid]);
  const messages = useLoad(() => conversation ? list('ai_messages', bid, { conversation_id: conversation }, 'created_at') : Promise.resolve([] as Row[]), [conversation]);
  const action = useAction(() => { messages.reload(); history.reload(); });
  const writable = can('work');
  const [local, setLocal] = useState<Row[]>([]); // viewers: not stored

  const ask = (useAi: boolean) => action.run(async () => {
    const q = question.trim() || 'What should I focus on?';
    let answer: string, by: string;
    if (useAi) {
      const context = buildContext(data.data!, mode, withMoney);
      const { data: r, error } = await sb.functions.invoke('assistant', { body: { business_id: bid, system: SYSTEM(modeName), question: q, context } });
      if (error || !r?.answer) throw new Error(r?.error ?? 'The AI provider did not answer. The rule analyst still works.');
      answer = r.answer; by = `AI: ${r.model}`;
    } else { answer = ruleAnalyst(data.data!, mode); by = 'Rule analyst (no AI)'; }
    if (!writable) { setLocal((l) => [...l, { id: l.length + 'u', role: 'user', content: q }, { id: l.length + 'a', role: 'assistant', content: answer, provider: by }]); return; }
    let cid = conversation;
    if (!cid) { cid = (await must<Row>(sb.from('ai_conversations').insert({ business_id: bid, mode, title: q.slice(0, 70) }).select().single())).id; setConversation(cid); }
    await must(sb.from('ai_messages').insert({ business_id: bid, conversation_id: cid, role: 'user', content: q }).select().single());
    await must(sb.from('ai_messages').insert({ business_id: bid, conversation_id: cid, role: 'assistant', content: answer, provider: by }).select().single());
    setQuestion('');
  });
  const submit = (e: FormEvent) => { e.preventDefault(); ask(!!provider.data); };
  const copy = () => action.run(async () => {
    await navigator.clipboard.writeText(`${SYSTEM(modeName)}\n\nBUSINESS RECORDS\n${buildContext(data.data!, mode, withMoney)}\n\nQUESTION\n${question || 'What should I focus on?'}`);
    setCopied(true); setTimeout(() => setCopied(false), 2500);
  });
  const shown = writable ? messages.data ?? [] : local;

  return (
    <Page title="AI Assistant" kicker="One assistant, ten specialist modes">
      <ol className="flow"><li>Capture</li><li>Analyse</li><li>Validate</li><li>Recommend</li><li>Approve</li></ol>
      <Card>
        <p className="muted">{provider.data ? <>AI provider connected: <strong>{provider.data.model}</strong> via {provider.data.host}. Your question and the record summary are sent to it.</>
          : <>No AI provider is connected, so answers come from the <strong>rule analyst</strong>: fixed checks on your records. You can also copy a prepared prompt into any AI tool you trust.</>}</p>
        <div className="chips">{MODES.map(([k, n]) => <button key={k} className={k === mode ? 'chip on' : 'chip'} onClick={() => { setMode(k); setConversation(''); setLocal([]); }}>{n}</button>)}</div>
        <div className="chat">
          {!shown.length && <Empty>Ask the {modeName}, or leave the box empty for a standard analysis.</Empty>}
          {shown.map((m) => <div key={m.id} className={`msg ${m.role}`}>
            {m.role === 'assistant' && <p><Badge value={m.provider} tone={m.provider?.startsWith('AI') ? 'warn' : 'info'} />{m.provider?.startsWith('AI') && <small> Unverified AI output. Check facts before acting.</small>}</p>}
            <pre>{m.content}</pre>
            {m.role === 'assistant' && writable && <button className="ghost" onClick={() => action.run(async () => { await must(sb.from('approval_requests').insert({ business_id: bid, title: `${modeName} recommendation`, recommendation: m.content, source: m.provider }).select().single()); setSent((n) => n + 1); alert('Added to the Decision Centre for approval.'); })}>Send for approval</button>}
          </div>)}
        </div>
        {!data.data ? <Loading error={data.error} /> : (
          <form onSubmit={submit}>
            <label><span>Question</span><textarea rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. What is missing before I can produce this dress?" /></label>
            <label className="check"><input type="checkbox" checked={withMoney} onChange={(e) => setWithMoney(e.target.checked)} /><span>Include costs and finances in AI context</span></label>
            <div className="actions">
              {provider.data && <button className="primary" disabled={action.busy || !writable}>Ask AI</button>}
              <button type="button" className={provider.data ? '' : 'primary'} disabled={action.busy} onClick={() => ask(false)}>Run rule analyst</button>
              <button type="button" onClick={copy}>{copied ? 'Copied ✓' : 'Copy prompt with context'}</button>
            </div>
          </form>
        )}
        <Alert error={action.error} />
      </Card>
      {!!history.data?.length && <Card title="Your recent conversations"><ul className="feed">{history.data.map((c) => <li key={c.id}><button className="link" onClick={() => { setMode(c.mode); setConversation(c.id); }}>{c.title}</button><span className="muted">{date(c.created_at)}</span></li>)}</ul></Card>}
      <Resource key={sent} table="approval_requests" title="Recommendations awaiting a human decision" noun="Recommendation" area="work" appendOnly
        fields={[{ name: 'title', label: 'Title', required: true }, { name: 'recommendation', label: 'Recommendation', type: 'textarea', required: true }]}
        columns={[{ key: 'title', label: 'Title' }, { key: 'source', label: 'From' }, { key: 'status', label: 'Status', kind: 'badge' }, { key: 'created_at', label: 'Raised', kind: 'date' }]}
        rowActions={(r, reload) => r.status === 'pending' && can('admin') && <>
          {(['approved', 'rejected'] as const).map((s) => <button key={s} className="ghost" onClick={() => confirm(`Record this as ${s}? This does not change any other record.`) && action.run(async () => { await must(sb.from('approval_requests').update({ status: s }).eq('id', r.id).select().single()); reload(); })}>{s === 'approved' ? 'Approve' : 'Reject'}</button>)}
          <button className="ghost" onClick={() => alert(r.recommendation)}>Read</button></>} />
    </Page>
  );
}
