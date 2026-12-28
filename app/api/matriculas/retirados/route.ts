import { authorizeStaff, staffRole } from '@/lib/matricula/access';
import { getSql } from '@/lib/matricula/db';
import { databaseSchema, tableName } from '@/lib/matricula/target';
import { ensureHistoryStorage, historyTable } from '@/lib/matricula/history';
import { validEnrollmentSelection } from '@/lib/matricula/selection';

import { validWithdrawalName, validWithdrawalDocuments } from '@/lib/matricula/withdrawal';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

export async function POST(request: Request) {
  const denied = authorizeStaff(request, 'admin');
  if (denied) return denied;
  let body: { ids?: unknown; status?: unknown; name?: unknown; documents?: unknown };
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error();
    const raw = await request.text();
    if (raw.length > 500000) return Response.json({ error: 'Selecciona menos fichas.' }, { status: 413, headers });
    body = JSON.parse(raw);
  } catch { return Response.json({ error: 'Solicitud inválida.' }, { status: 400, headers }); }
  if (!validEnrollmentSelection(body?.ids) || (body.status !== 'withdrawn' && body.status !== 'active')) {
    return Response.json({ error: 'Selecciona fichas válidas y un estado válido.' }, { status: 400, headers });
  }
  const ids = body.ids as string[];
  const withdraw = body.status === 'withdrawn';
  if (withdraw && (!validWithdrawalName(body.name) || !validWithdrawalDocuments(body.documents))) {
    return Response.json({ error: 'Indica el nombre de quien realiza el retiro y los documentos entregados.' }, { status: 400, headers });
  }
  const name = withdraw ? (body.name as string).trim() : null;
  const documents = withdraw ? body.documents as string[] : [];
  try {
    await ensureHistoryStorage();
    const target = databaseSchema();
    const table = tableName(target);
    const rows = await getSql().query(`WITH selected AS MATERIALIZED (
      SELECT id FROM ${table}
      WHERE id=ANY($1::uuid[]) AND deleted_at IS NULL AND (withdrawn_at IS NULL) = $4::boolean
      ORDER BY id FOR UPDATE
    ), changed AS (
      UPDATE ${table} AS enrollment SET withdrawn_at=CASE WHEN $4::boolean THEN now() ELSE NULL END,
        withdrawn_by=$6::text, withdrawn_documents=$7::text[]
      FROM selected WHERE enrollment.id=selected.id AND (SELECT count(*) FROM selected)=$3
      RETURNING enrollment.id,enrollment.numero_ficha
    ), logged AS (
      INSERT INTO ${historyTable(target)} (action,actor,record_ids,details)
      SELECT $5,$2,array_agg(id),jsonb_build_object('count',count(*),'numbers',jsonb_agg(numero_ficha::text ORDER BY numero_ficha), 'withdrawalName',$6::text,'withdrawalDocuments',to_jsonb($7::text[]),'withdrawalDate',CASE WHEN $4::boolean THEN now() ELSE NULL END)
      FROM changed HAVING count(*)=$3 RETURNING event_id
    ) SELECT event_id FROM logged`, [ids, staffRole(request)!, ids.length, withdraw, withdraw ? 'retirar_matricula' : 'reincorporar_matricula', name, documents]);
    if (!rows.length) return Response.json({ error: 'Una ficha cambió de estado o ya no está disponible. Actualiza el listado.' }, { status: 409, headers });
    return Response.json({ changed: ids.length }, { headers });
  } catch { return Response.json({ error: 'No se pudo cambiar el estado de las fichas.' }, { status: 503, headers }); }
}
