'use client';

import EnrollmentEditor from './EnrollmentEditor';
import { Caveat } from 'next/font/google';
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react';
import { withdrawalDocuments, withdrawalDate } from '@/lib/matricula/withdrawal';
import { enrollmentCourses } from '@/lib/matricula/fields';
import { enrollmentDate, enrollmentNumber, enrollmentName, enrollmentSections, pageSize, type EnrollmentRecord, type EnrollmentSummary } from '@/lib/matricula/view';

const pagesPerGroup = 15;
const creatorFont = Caveat({ subsets: ['latin'], weight: '400', display: 'swap' });

export default function ExportMatriculas() {
  const [course, setCourse] = useState('');
  const [studentType, setStudentType] = useState('');
  const [token, setToken] = useState('');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'list' | 'record' | 'csv' | 'delete' | 'print' | 'word' | 'edit' | 'consent' | 'withdraw' | null>(null);
  const [listing, setListing] = useState<{ records: EnrollmentSummary[]; hasMore: boolean; total: number; offset: number } | null>(null);
  const [editing, setEditing] = useState<{record:EnrollmentRecord;version:string}|null>(null);
  const [record, setRecord] = useState<EnrollmentRecord | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [printRecords, setPrintRecords] = useState<EnrollmentRecord[]>([]);
  const [role, setRole] = useState<'admin' | 'viewer' | 'super' | null>(null);
  const [status, setStatus] = useState<'active' | 'withdrawn'>('active');
  const [withdrawForm, setWithdrawForm] = useState<{name: string; documents: string[]; ids: string[]} | null>(null);
  const canManage = role === 'admin' || role === 'super';
  const currentPage = Math.floor((listing?.offset ?? 0) / pageSize) + 1;
  const totalPages = Math.ceil((listing?.total ?? 0) / pageSize);
  const firstPageInGroup = Math.floor((currentPage - 1) / pagesPerGroup) * pagesPerGroup + 1;
  const pagesInGroup = Math.max(0, Math.min(pagesPerGroup, totalPages - firstPageInGroup + 1));
  const recordHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    recordHeading.current?.focus();
  }, [record]);

  useEffect(() => {
    if (!printRecords.length) return;
    const finish = () => {
      setPrintRecords([]);
      setBusy(null);
    };
    let marked = false;
    const markSentToPrint = () => {
      if (marked) return;
      marked = true;
      const ids = printRecords.map(row => row.id);
      void request('imprimir', { ids }).then(() => {
        const sent = new Set(ids);
        setListing(current => current ? { ...current, records: current.records.map(row => sent.has(row.id) ? { ...row, print_requested: true } : row) } : null);
      }).catch(() => setMessage('Se abrió la impresión, pero no se pudo guardar la marca lila. Vuelve a consultar las fichas.'));
    };
    window.addEventListener('beforeprint', markSentToPrint, { once: true });
    window.addEventListener('afterprint', finish, { once: true });
    const frame = window.requestAnimationFrame(() => {
      try { window.print(); } catch {
        finish();
        setMessage('No se pudo abrir la impresión. Intenta nuevamente.');
      }
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('beforeprint', markSentToPrint);
      window.removeEventListener('afterprint', finish);
    };
  }, [printRecords]);

  function clearResults(resetSelection = true) {
    if (resetSelection) {
      setRole(null);
      setSelectedIds([]);
      setPrintRecords([]);
    }
    setWithdrawForm(null);
    setEditing(null);
    setListing(null);
    setRecord(null);
    setMessage('');
  }

  function changeCourse(nextCourse: string) {
    if (busy || nextCourse === course) return;
    const keepSelection = !selectedIds.length || window.confirm(
      `Tienes ${selectedIds.length} ficha(s) seleccionada(s). ¿Quieres conservarlas y seguir seleccionando en otro curso?\n\nAceptar: conservar la selección.\nCancelar: quitar la selección y cambiar de curso.`,
    );
    setCourse(nextCourse);
    clearResults(false);
    if (!keepSelection) setSelectedIds([]);
  }

  async function request(action: 'consultar' | 'exportar' | 'eliminar' | 'editar' | 'imprimir' | 'consentimiento' | 'retirados', body: object) {
    const response = await fetch(`/api/matriculas/${action}/`, {
      method: action === 'eliminar' ? 'DELETE' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) clearResults();
      const result = await response.json().catch(() => null) as { error?: string } | null;
      throw new Error(result?.error || 'No se pudo completar la solicitud.');
    }
    return response;
  }

  async function loadList(offset = 0, nextStatus = status) {
    if (busy || !token) return;
    setBusy('list');
    clearResults(false);
    try {
      const response = await request('consultar', { course: course || null, studentType, search, offset, status: nextStatus });
      const result = await response.json() as { records: EnrollmentSummary[]; hasMore: boolean; total: number };
      setRole(response.headers.get('X-Matricula-Role') === 'super' ? 'super' : response.headers.get('X-Matricula-Role') === 'admin' ? 'admin' : 'viewer');
      setListing({ ...result, offset });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudieron consultar las fichas.');
    } finally {
      setBusy(null);
    }
  }

  async function loadRecord(id: string) {
    if (busy || !token) return;
    setBusy('record');
    setMessage('');
    try {
      const response = await request('consultar', { id });
      const result = await response.json() as { record: EnrollmentRecord };
      setRecord(result.record);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo consultar la ficha.');
    } finally {
      setBusy(null);
    }
  }

  async function editRecord(id:string) {
    if(!canManage||busy||!token)return;setBusy('record');setMessage('');
    try {const response=await request('editar',{id});const result=await response.json() as {record:EnrollmentRecord;version:string};setRecord(null);setEditing(result);setBusy('edit');}
    catch(error){setMessage(error instanceof Error?error.message:'No se pudo abrir la edición.');setBusy(null);}
  }
  async function editedRecordSaved(id:string) {
    setEditing(null);setListing(null);setRecord(null);setMessage('Cambios guardados y registrados en el historial de Super sayayin.');
    try {const response=await request('consultar',{id});const result=await response.json() as {record:EnrollmentRecord};setRecord(result.record);}
    catch {setMessage('Los cambios se guardaron. Pulsa «Ver fichas» para consultar la versión actual.');}
    finally {setBusy(null);}
  }

  async function deleteRecord(row: EnrollmentSummary) {
    if (!canManage || busy || !token || !listing) return;
    const name = enrollmentName(row);
    const confirmed = window.confirm(
      `¿Enviar a la papelera la ficha de ${name}, curso ${row.curso}?\n\nComprobante: ${row.id}\n\nDejará de aparecer en las fichas y en el CSV. La ficha quedará guardada hasta que super administración confirme el borrado definitivo.`,
    );
    if (!confirmed) return;
    setBusy('delete');
    setMessage('');
    try {
      await request('eliminar', { id: row.id });
      setSelectedIds(current => current.filter(id => id !== row.id));
      // Update immediately even if refreshing the current page fails.
      setListing(current => current ? { ...current, records: current.records.filter(item => item.id !== row.id) } : null);
      setRecord(null);
      setMessage(`Ficha de ${name} enviada a la papelera.`);
      const offset = listing.records.length === 1 && listing.offset > 0 ? listing.offset - pageSize : listing.offset;
      try {
        const response = await request('consultar', { course: course || null, studentType, search, offset, status });
        const result = await response.json() as { records: EnrollmentSummary[]; hasMore: boolean; total: number };
        setListing({ ...result, offset });
      } catch {
        setMessage(`Ficha de ${name} enviada a la papelera. Pulsa «Ver fichas» para actualizar el listado.`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo eliminar la ficha. Intenta nuevamente.');
    } finally {
      setBusy(null);
    }
  }

  function selectAllOnPage(checked: boolean) {
    if (!canManage || busy || !listing) return;
    setWithdrawForm(null);
    const pageIds = new Set(listing.records.map(row => row.id));
    setSelectedIds(current => checked ? [...new Set([...current, ...pageIds])] : current.filter(id => !pageIds.has(id)));
  }

  function selectRecord(id: string, checked: boolean) {
    if (!canManage || busy) return;
    setWithdrawForm(null);
    setSelectedIds(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id));
  }

  async function markConsentSigned() {
    if (!canManage || busy || !token || !selectedIds.length) return;
    setBusy('consent');
    setMessage('');
    try {
      await request('consentimiento', { ids: selectedIds });
      const ids = new Set(selectedIds);
      setListing(current => current && {
        ...current,
        records: current.records.map(row => ids.has(row.id) ? { ...row, consent_signed: true } : row),
      });
      setMessage('Consentimiento registrado en ' + ids.size + (ids.size === 1 ? ' ficha.' : ' fichas.'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo registrar el consentimiento.');
    } finally {
      setBusy(null);
    }
  }

  function changeStatus(nextStatus: 'active' | 'withdrawn') {
    if (busy || status === nextStatus || !token) return;
    if (selectedIds.length && !window.confirm('Al cambiar de archivo se quitará la selección actual. ¿Continuar?')) return;
    setSelectedIds([]);
    setStatus(nextStatus);
    void loadList(0, nextStatus);
  }

  function startWithdrawal() {
    if (!canManage || busy || !selectedIds.length) return;
    if (status === 'withdrawn') { void changeSelectedStatus(); return; }
    setWithdrawForm({ name: '', documents: [], ids: [...selectedIds] });
  }

  async function changeSelectedStatus(form?: {name: string; documents: string[]; ids: string[]}) {
    if (!canManage || busy || !token || !selectedIds.length) return;
    const nextStatus = status === 'active' ? 'withdrawn' : 'active';
    const ids = form?.ids ?? selectedIds;
    if (nextStatus === 'withdrawn' && (!form || form.name.trim().length < 2)) return;
    const count = ids.length;
    const action = nextStatus === 'withdrawn' ? 'enviar al archivo de Retirados' : 'reincorporar a Matrículas activas';
    if (!window.confirm(`¿Deseas ${action} ${count} ficha(s)? No se borrará ningún dato.`)) return;
    setBusy('withdraw');
    setMessage('');
    try {
      await request('retirados', { ids, status: nextStatus, ...(form ? { name: form.name.trim(), documents: form.documents } : {}) });
      setWithdrawForm(null);
      setSelectedIds([]);
      setRecord(null);
      setListing(null);
      try {
        const response = await request('consultar', { course: course || null, studentType, search, offset: 0, status });
        const result = await response.json() as { records: EnrollmentSummary[]; hasMore: boolean; total: number };
        setListing({ ...result, offset: 0 });
        setMessage(nextStatus === 'withdrawn' ? `${count} ficha(s) enviada(s) a Retirados.` : `${count} ficha(s) reincorporada(s).`);
      } catch {
        setMessage('El cambio se guardó. Pulsa «Ver fichas» para actualizar el listado.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cambiar el estado.');
    } finally {
      setBusy(null);
    }
  }

  async function printSelected() {
    if (!canManage || busy || !token || !selectedIds.length) return;
    setBusy('print');
    setMessage('Preparando fichas para imprimir…');
    try {
      const records: EnrollmentRecord[] = [];
      for (let offset = 0; offset < selectedIds.length; offset += pageSize) {
        const response = await request('consultar', { ids: selectedIds.slice(offset, offset + pageSize), ...(status === 'withdrawn' ? { status } : {}) });
        const result = await response.json() as { records: EnrollmentRecord[] };
        records.push(...result.records);
      }
      setPrintRecords(records);
      setMessage('');
    } catch (error) {
      setPrintRecords([]);
      setBusy(null);
      setMessage(error instanceof Error ? error.message : 'No se pudieron preparar las fichas.');
    }
  }

  async function download(format: 'csv' | 'docx', wholeArchive = false) {
    if (!canManage || busy || !token || (!wholeArchive && !selectedIds.length)) return;
    setBusy(format === 'docx' ? 'word' : 'csv');
    setMessage('');
    try {
      const response = await request('exportar', { ...(wholeArchive ? {} : { ids: selectedIds }), format, ...(status === 'withdrawn' ? { status } : {}) });
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? `matriculas-2027.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(format === 'docx' ? 'Archivo Word descargado.' : 'CSV descargado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo descargar. Intenta nuevamente.');
    } finally {
      setBusy(null);
    }
  }

  function searchForEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadList();
  }

  return (
    <main className="shell enrollment-admin">
      <h1>Fichas de matrícula 2027</h1>
      <p className="enrollment-admin-intro">Consulta las fichas guardadas y selecciona las que quieras imprimir o descargar. Solo personal autorizado.</p>
      <form className="enrollment-admin-controls" onSubmit={searchForEnrollment}>
        <div className="enrollment-admin-filters">
          <label>
            Clave de acceso
            <input type="password" autoComplete="off" required disabled={!!busy} value={token} onChange={event => { setToken(event.target.value); setStatus('active'); clearResults(); }} />
          </label>
          <label>
            Curso
            <select value={course} disabled={!!busy} onChange={event => changeCourse(event.target.value)}>
              <option value="">Todos los cursos</option>
              {enrollmentCourses.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label>
            Estudiante
            <select value={studentType} disabled={!!busy} onChange={event => { setStudentType(event.target.value); clearResults(); }}>
              <option value="">Todos</option>
              <option value="si">Nuevo</option>
              <option value="no">Antiguo</option>
            </select>
          </label>
          <label>
            Buscar estudiante en las fichas
            <input type="search" placeholder="Nombre o apellido" maxLength={100} disabled={!!busy} value={search} onChange={event => { setSearch(event.target.value); clearResults(); }} />
          </label>
        </div>
        <div className="enrollment-admin-actions">
          <button className="enrollment-admin-primary" type="submit" disabled={!token || !!busy}>{busy === 'list' ? 'Buscando…' : 'Ver fichas'}</button>
          {token && <button type="button" disabled={!!busy} onClick={() => { setToken(''); setSearch(''); setStatus('active'); clearResults(); }}>Cerrar consulta</button>}
        </div>
        {message && <p role="status">{message}</p>}
      </form>

      {role === 'viewer' && <p role="status">Acceso de solo lectura. Puedes buscar y ver fichas; la selección, impresión, descarga y eliminación están desactivadas.</p>}

      {role && !record && !editing && (
        <nav className="enrollment-admin-actions" aria-label="Archivo de matrículas">
          <button type="button" className={status === 'active' ? 'enrollment-admin-primary' : undefined} aria-pressed={status === 'active'} disabled={!!busy} onClick={() => changeStatus('active')}>Matrículas activas</button>
          <button type="button" className={status === 'withdrawn' ? 'enrollment-admin-primary' : undefined} aria-pressed={status === 'withdrawn'} disabled={!!busy} onClick={() => changeStatus('withdrawn')}>Retirados</button>
        </nav>
      )}
      {listing && !record && !editing && (
        <section className="enrollment-admin-results" aria-labelledby="saved-enrollments-title">
          <h2 id="saved-enrollments-title">{status === 'withdrawn' ? `Retirados (${listing.total})` : 'Fichas guardadas'}</h2>
          {status === 'withdrawn' && canManage && <div className="enrollment-admin-actions"><button type="button" disabled={!!busy} onClick={() => download('csv', true)}>Descargar CSV de todos los retirados</button></div>}
          {(listing.records.length > 0 || selectedIds.length > 0) && (
            <div className="enrollment-selection">
              <label>
                <input type="checkbox" checked={listing.records.length > 0 && listing.records.every(row => selectedIds.includes(row.id))} disabled={!canManage || !!busy}
                  onChange={event => selectAllOnPage(event.target.checked)} />
                Seleccionar todos de esta página
              </label>
              <span>{selectedIds.length} {selectedIds.length === 1 ? 'ficha seleccionada' : 'fichas seleccionadas'}</span>
              <button type="button" disabled={!canManage || !selectedIds.length || !!busy} onClick={printSelected}>
                {busy === 'print' ? 'Preparando impresión…' : 'Imprimir seleccionadas'}
              </button>
              <button type="button" disabled={!canManage || !selectedIds.length || !!busy} onClick={() => download('csv')}>
                {busy === 'csv' ? 'Exportando…' : 'Descargar CSV'}
              </button>
              <button type="button" disabled={!canManage || !selectedIds.length || !!busy} onClick={() => download('docx')}>
                {busy === 'word' ? 'Preparando Word…' : 'Descargar editable formato ficha'}
              </button>
              <button type="button" disabled={!canManage || !selectedIds.length || !!busy} onClick={markConsentSigned}>
                {busy === 'consent' ? 'Guardando…' : 'Consentimiento firmado'}
              </button>
              <button type="button" disabled={!canManage || !selectedIds.length || !!busy} onClick={startWithdrawal}>
                {busy === 'withdraw' ? 'Guardando…' : status === 'withdrawn' ? 'Reincorporar seleccionados' : 'Marcar como retirados'}
              </button>
              <button type="button" disabled={!canManage || !selectedIds.length || !!busy} onClick={() => { setSelectedIds([]); setWithdrawForm(null); }}>Quitar selección</button>
              <small>Las acciones usan todas las fichas marcadas, aunque sean de distintos cursos o páginas.</small>
              <small>CSV con todos los campos con datos. El editable se descarga en Word (.docx), con formato de ficha.</small>
            </div>
          )}
          {withdrawForm && (
            <form className="enrollment-admin-controls" onSubmit={event => { event.preventDefault(); void changeSelectedStatus(withdrawForm); }}>
              <h3>Registrar retiro</h3>
              <p>{withdrawForm.ids.length} ficha(s). El nombre y los documentos se registrarán en todas las fichas seleccionadas.</p>
              <label>Nombre completo de quien realiza el retiro
                <input required minLength={2} maxLength={150} value={withdrawForm.name} disabled={!!busy} onChange={event => setWithdrawForm({ ...withdrawForm, name: event.target.value })} />
              </label>
              <p>La fecha y hora del retiro se guardarán automáticamente (horario de Chile).</p>
              <fieldset>
                <legend>Documentos que se lleva (marca los que correspondan)</legend>
                {withdrawalDocuments.map(document => <label key={document} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBlock: 8 }}>
                  <input style={{ width: 'auto' }} type="checkbox" checked={withdrawForm.documents.includes(document)} disabled={!!busy}
                    onChange={event => setWithdrawForm({ ...withdrawForm, documents: event.target.checked ? [...withdrawForm.documents, document] : withdrawForm.documents.filter(value => value !== document) })} />
                  {document}
                </label>)}
                <small>{withdrawForm.documents.length === 0 ? 'Sin documentos seleccionados: se registrará que no retira documentos.' : ''}</small>
              </fieldset>
              <div className="enrollment-admin-actions"><button className="enrollment-admin-primary" type="submit" disabled={!!busy || withdrawForm.name.trim().length < 2}>Confirmar retiro</button><button type="button" disabled={!!busy} onClick={() => setWithdrawForm(null)}>Cancelar</button></div>
            </form>
          )}
          {listing.records.length ? (
            <ul className="enrollment-admin-list">
              {listing.records.map(row => (
                <li key={row.id} className={row.print_requested ? 'enrollment-row-printed' : undefined}>
                  <label className="enrollment-select-record">
                    <input type="checkbox" checked={selectedIds.includes(row.id)} disabled={!canManage || !!busy}
                      aria-label={`Seleccionar ficha de ${enrollmentName(row)}`}
                      onChange={event => selectRecord(row.id, event.target.checked)} />
                    <span><strong>N° {enrollmentNumber(row)} · {enrollmentName(row)}</strong><span>{row.curso}{row.fechaMatricula && ` · ${enrollmentDate(row.fechaMatricula)}`}</span>{row.withdrawn_at && <small>Retirado · {withdrawalDate(row.withdrawn_at)}{row.withdrawn_by && ` · ${row.withdrawn_by}`}</small>}{row.print_requested && <small className="enrollment-print-label">Enviada a impresión</small>}</span>
                  </label>
                  <div className="enrollment-row-actions">
                    <button type="button" disabled={!!busy} aria-label={`Ver ficha de ${enrollmentName(row)}`} onClick={() => loadRecord(row.id)}>Ver ficha</button>
                    {row.consent_signed && (
                      <svg role="img" aria-label="Consentimiento firmado" width="22" height="22" viewBox="0 0 22 22"
                        fill="none" stroke="#166534" strokeWidth="1.8">
                        <title>Consentimiento firmado</title>
                        <rect x="1" y="1" width="20" height="20" rx="3" fill="#dcfce7" />
                        <path d="m5.5 11 3.5 3.5 7.5-7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                    <button className="enrollment-edit" type="button" disabled={!canManage || !!busy} aria-label={`Editar ficha de ${enrollmentName(row)}`} onClick={() => editRecord(row.id)}>Editar ficha</button>
                    <button className="enrollment-delete" type="button" disabled={!canManage || !!busy}
                      aria-label={`Enviar a papelera la ficha de ${enrollmentName(row)}`} title="Enviar ficha a la papelera"
                      onClick={() => deleteRecord(row)}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" />
                      </svg>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p role="status">No hay fichas para esta búsqueda.</p>}
          {totalPages > 0 && (
            <nav aria-label="Páginas de fichas">
              <div className="enrollment-admin-actions" style={{ display: 'grid', gridTemplateColumns: '5.75rem minmax(0, 1fr) 5.75rem', alignItems: 'start' }}>
                <button type="button" style={{ justifySelf: 'start' }} disabled={currentPage === 1 || !!busy} onClick={() => loadList(listing.offset - pageSize)}>Anterior</button>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                  {Array.from({ length: pagesInGroup }, (_, index) => {
                    const page = firstPageInGroup + index;
                    const current = page === currentPage;
                    return (
                      <button key={page} type="button" aria-label={`Página ${page}`} aria-current={current ? 'page' : undefined}
                        disabled={current || !!busy} onClick={() => loadList((page - 1) * pageSize)}>{page}</button>
                    );
                  })}
                </div>
                <button type="button" style={{ justifySelf: 'end' }} disabled={!listing.hasMore || !!busy} onClick={() => loadList(listing.offset + pageSize)}>Siguiente</button>
              </div>
              <p style={{ textAlign: 'center' }}>Página {currentPage} de {totalPages}</p>
            </nav>
          )}
        </section>
      )}

      {editing && <EnrollmentEditor key={editing.record.id} record={editing.record} version={editing.version} token={token} onSaved={editedRecordSaved} onCancel={() => {setEditing(null);setBusy(null);}} />}
      {record && !editing && <EnrollmentDetails record={record} headingRef={recordHeading} onBack={() => {setRecord(null);void loadList(listing?.offset||0);}} />}
      <section className="enrollment-print" aria-label="Fichas para imprimir">
        {printRecords.map(item => <EnrollmentDetails key={item.id} record={item} />)}
      </section>
      <footer className={creatorFont.className} style={{ textAlign: 'center', fontSize: '14px', fontStyle: 'italic', padding: '32px 0 16px', background: 'transparent', color: 'inherit', border: 'none', boxShadow: 'none' }}>
        Creado por Sandy Cadin Azócar
      </footer>
    </main>
  );
}

function EnrollmentDetails({ record, headingRef, onBack }: { record: EnrollmentRecord; headingRef?: Ref<HTMLHeadingElement>; onBack?: () => void }) {
  return (
        <article className="enrollment-record" aria-labelledby={`enrollment-record-${record.id}`}>
          <header className="enrollment-record-heading">
            <div>
              <h2 id={`enrollment-record-${record.id}`} ref={headingRef} tabIndex={-1}>Ficha de matrícula 2027</h2>
              <p className="enrollment-record-school">Escuela Julio Montt Salamanca</p>
              <p className="enrollment-record-student"><strong>Estudiante</strong> {enrollmentName(record)}</p>
              <dl className="enrollment-record-meta">
                <div><dt>Fecha de matrícula</dt><dd>{enrollmentDate(record.fechaMatricula ?? '')}</dd></div>
                <div><dt>Curso 2027</dt><dd>{record.curso}</dd></div>
                {record.withdrawn_at && <><div><dt>Estado</dt><dd>Retirado</dd></div><div><dt>Fecha y hora de retiro</dt><dd>{withdrawalDate(record.withdrawn_at)}</dd></div><div><dt>Persona que realiza el retiro</dt><dd>{record.withdrawn_by || 'Sin registro'}</dd></div><div><dt>Documentos retirados</dt><dd>{record.withdrawn_documents?.join(' · ') || 'Sin documentos'}</dd></div></>}
                <div><dt>N° de ficha</dt><dd>{enrollmentNumber(record)}</dd></div>
                <div><dt>Comprobante</dt><dd>{record.id}</dd></div>
              </dl>
            </div>
            {onBack && <button type="button" onClick={onBack}>Volver al listado</button>}
          </header>
          {enrollmentSections(record).map(section => (
            <section key={section.title} className="enrollment-record-section">
              <h3>{section.title}</h3>
              <dl>
                {section.entries.map(({ key, label, value }) => <div key={key}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            </section>
          ))}
        </article>
  );
}


