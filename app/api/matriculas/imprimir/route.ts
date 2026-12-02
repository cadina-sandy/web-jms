import { authorizeStaff, staffRole } from '@/lib/matricula/access';
import { getSql } from '@/lib/matricula/db';
import { databaseSchema, tableName } from '@/lib/matricula/target';
import { ensureHistoryStorage, historyTable } from '@/lib/matricula/history';
import { validEnrollmentSelection } from '@/lib/matricula/selection';
export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

// Records that the browser opened print preview; it does not certify physical printing.
export async function POST(request: Request) {
  const denied = authorizeStaff(request, 'admin');
  if (denied) return denied;
  let body: { ids?: unknown };
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error();
    const raw = await request.text();
    if (raw.length > 500000) return Response.json({ error: 'Selecciona menos fichas por impresión.' }, { status: 413, headers });
    body = JSON.parse(raw) as typeof body;
  } catch { return Response.json({ error: 'Solicitud inválida.' }, { status: 400, headers }); }
  if (!validEnrollmentSelection(body?.ids)) return Response.json({ error: 'Selecciona fichas válidas, sin repetir.' }, { status: 400, headers });
  const ids = body.ids as string[];
  try {
    await ensureHistoryStorage();
    const rows = await getSql().query(`WITH selected AS (
      SELECT id,numero_ficha FROM ${tableName(databaseSchema())} WHERE id=ANY($1::uuid[]) AND deleted_at IS NULL
    ), logged AS (
      INSERT INTO ${historyTable(databaseSchema())} (action,actor,record_ids,details)
      SELECT 'enviar_impresion',$2,array_agg(id),jsonb_build_object('count',count(*),'numbers',jsonb_agg(numero_ficha::text ORDER BY numero_ficha))
      FROM selected HAVING count(*)=$3 RETURNING event_id
    ) SELECT event_id FROM logged`, [ids,staffRole(request)!,ids.length]);
    if (!rows.length) return Response.json({ error: 'Una ficha ya no está disponible. Actualiza el listado.' }, { status: 409, headers });
    return Response.json({ marked: ids.length }, { headers });
  } catch { return Response.json({ error: 'No se pudo guardar la marca de impresión.' }, { status: 503, headers }); }
}
