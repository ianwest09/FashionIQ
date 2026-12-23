// TEST ONLY: the small subset of the Supabase HTTP API the app uses, over PGlite with the real
// migrations, so RLS and triggers are exercised from the browser. It is not Supabase.
import http from 'node:http';
import { as, freshDb } from './db';

export async function startEmulator(port = 54321) {
  const db = await freshDb();
  const files = new Map<string, Buffer>();
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const session = (u: any) => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const user = { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', user_metadata: u.raw_user_meta_data ?? {}, app_metadata: {}, created_at: new Date().toISOString() };
    return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, exp, role: 'authenticated' })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: u.id, user };
  };
  const ident = (s: string) => { if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error(`bad identifier ${s}`); return `"${s}"`; };

  const server = http.createServer(async (req, res) => {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,PUT,OPTIONS' };
    const send = (status: number, body?: unknown) => { res.writeHead(status, { ...headers, 'Content-Type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
    if (req.method === 'OPTIONS') return send(204);
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url!, 'http://x');
    const path = url.pathname;
    let uid: string | null = null;
    try { uid = JSON.parse(Buffer.from((req.headers.authorization ?? '').split('.')[1] ?? '', 'base64url').toString()).sub; } catch { /* anonymous */ }
    try {
      const body = raw.length && req.headers['content-type']?.includes('json') ? JSON.parse(raw.toString()) : {};
      if (path === '/auth/v1/settings') return send(200, { external: { email: true, google: false } });
      if (path === '/auth/v1/signup') {
        const u = (await db.query(`insert into auth.users(email,password,raw_user_meta_data) values ($1,$2,$3) returning *`, [body.email, body.password, body.data ?? {}])).rows[0];
        return send(200, session(u));
      }
      if (path === '/auth/v1/token') {
        const u = (await db.query(body.refresh_token ? `select * from auth.users where id=$1` : `select * from auth.users where email=$1 and password=$2`, body.refresh_token ? [body.refresh_token] : [body.email, body.password])).rows[0];
        return u ? send(200, session(u)) : send(400, { error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
      }
      if (path === '/auth/v1/logout') return send(204);
      if (path === '/auth/v1/user') return send(200, session((await db.query(`select * from auth.users where id=$1`, [uid])).rows[0]).user);

      if (path.startsWith('/rest/v1/rpc/')) {
        const fn = path.split('/').pop()!;
        const keys = Object.keys(body);
        const call = `public.${ident(fn)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(', ')})`;
        const set = ['my_invitations', 'version_summaries', 'material_summaries'].includes(fn);
        const rows = await as<any>(db, uid, set ? `select coalesce(json_agg(t),'[]') as r from ${call} t` : `select to_json(${call}) as r`, keys.map((k) => body[k]));
        return send(200, rows[0].r);
      }
      if (path.startsWith('/rest/v1/')) {
        const table = ident(path.split('/').pop()!);
        const params: unknown[] = [], where: string[] = [];
        let order = '', limit = '';
        for (const [k, v] of url.searchParams) {
          if (['select', 'on_conflict', 'columns'].includes(k)) continue;
          if (k === 'order') { order = ' order by ' + v.split(',').map((p) => { const [c, d] = p.split('.'); return `${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }).join(', '); continue; }
          if (k === 'limit') { limit = ` limit ${Number(v)}`; continue; }
          const [op, ...rest] = v.split('.'), value = rest.join('.');
          if (op === 'is' && value === 'null') where.push(`t.${ident(k)} is null`);
          else if (op === 'eq') { params.push(value); where.push(`t.${ident(k)}::text = $${params.length}`); }
          else throw new Error(`unsupported filter ${v}`);
        }
        const cond = where.length ? ' where ' + where.join(' and ') : '';
        const single = String(req.headers.accept).includes('vnd.pgrst.object');
        let rows: any[];
        if (req.method === 'GET') {
          const sel = url.searchParams.get('select') ?? '*';
          let embed = '';
          if (sel.includes('businesses(')) embed = `, (select row_to_json(b) from public.businesses b where b.id=t.business_id) as businesses`;
          if (sel.includes('profiles(')) embed = `, (select json_build_object('full_name',p.full_name,'email',p.email) from public.profiles p where p.id=t.user_id) as profiles`;
          rows = (await as<any>(db, uid, `select coalesce(json_agg(row_to_json(q)),'[]') as r from (select t.*${embed} from public.${table} t${cond}${order}${limit}) q`, params))[0].r;
        } else if (req.method === 'POST') {
          const items = Array.isArray(body) ? body : [body];
          rows = [];
          for (const item of items) {
            const cols = Object.keys(item).map(ident).join(', ');
            const conflict = url.searchParams.get('on_conflict');
            const upsert = conflict ? ` on conflict (${conflict.split(',').map(ident).join(',')}) do update set ${Object.keys(item).map((k) => `${ident(k)}=excluded.${ident(k)}`).join(', ')}` : '';
            const out = await as<any>(db, uid, `with w as (insert into public.${table} (${cols}) select ${cols} from json_populate_record(null::public.${table}, $1) ${upsert} returning *) select row_to_json(w) as r from w`, [JSON.stringify(item)]);
            rows.push(...out.map((o) => o.r));
          }
        } else if (req.method === 'PATCH') {
          params.push(JSON.stringify(body));
          const set = Object.keys(body).map((k) => `${ident(k)} = x.${ident(k)}`).join(', ');
          rows = (await as<any>(db, uid, `with w as (update public.${table} t set ${set} from json_populate_record(null::public.${table}, $${params.length}) x${cond} returning t.*) select row_to_json(w) as r from w`, params)).map((o) => o.r);
        } else {
          rows = (await as<any>(db, uid, `with w as (delete from public.${table} t${cond} returning t.*) select row_to_json(w) as r from w`, params)).map((o) => o.r);
        }
        if (single) return rows.length === 1 ? send(200, rows[0]) : send(406, { message: `Expected one row, got ${rows.length} (refused by row-level security?)` });
        return send(200, rows);
      }
      if (path.startsWith('/storage/v1/object/sign/')) {
        const key = path.replace('/storage/v1/object/sign/business-files/', '');
        // Creating a link needs read access; opening it needs only the link, as with real signed URLs.
        if (req.method === 'POST') return (await as(db, uid, `select 1 from storage.objects where name=$1`, [key])).length ? send(200, { signedURL: `/object/sign/business-files/${key}?token=t` }) : send(400, { message: 'not found' });
        if (url.searchParams.get('token') !== 't') return send(400, { message: 'bad token' });
        res.writeHead(200, { ...headers, 'Content-Type': key.endsWith('.png') ? 'image/png' : 'image/jpeg' }); return res.end(files.get(key));
      }
      if (path.startsWith('/storage/v1/object/business-files/')) {
        const key = path.replace('/storage/v1/object/business-files/', '');
        await as(db, uid, `insert into storage.objects(bucket_id,name) values ('business-files',$1)`, [key]);
        // supabase-js sends uploads as multipart form data; keep only the file.
        const type = req.headers['content-type'] ?? '';
        const part = type.startsWith('multipart/') ? [...(await new Response(raw, { headers: { 'content-type': type } }).formData()).values()].find((v) => typeof v !== 'string') as Blob : null;
        files.set(key, part ? Buffer.from(await part.arrayBuffer()) : raw); return send(200, { Key: key });
      }
      send(404, { message: 'not emulated' });
    } catch (e) {
      send(400, { message: (e as Error).message, msg: (e as Error).message });
    }
  });
  await new Promise<void>((ok) => server.listen(port, ok));
  return { db, server };
}
