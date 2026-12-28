const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const a = { id: '11111111-1111-4111-8111-111111111111', nombres: 'Estudiante A', curso: '1º' };
const b = { id: '22222222-2222-4222-8222-222222222222', nombres: 'Estudiante B', curso: '2º' };
function setup(confirm = true) {
  const state = [], calls = [], prompts = [];
  Object.assign(state, { 0: '1º', 2: 'clave-ficticia', 6: { records: [a], total: 1, offset: 0 }, 9: [a.id], 11: 'admin' });
  let index = 0;
  const react = {
    useState(initial) { const i = index++; if (!(i in state)) state[i] = initial; return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }]; },
    useRef: () => ({ current: null }), useEffect: () => {},
  };
  const jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  const deps = { react, 'react/jsx-runtime': jsx, 'next/font/google': { Caveat: () => ({ className: '' }) },
    '@/lib/matricula/withdrawal': { withdrawalDocuments: ['Copia de notas'], withdrawalDate: v=>v }, './EnrollmentEditor': { default: () => null }, '@/lib/matricula/fields': { enrollmentCourses: ['1º', '2º'] },
    '@/lib/matricula/view': { pageSize: 25, enrollmentName: r => r.nombres, enrollmentNumber: () => 1, enrollmentDate: v => v } };
  const module = { exports: {} };
  const output = ts.transpileModule(fs.readFileSync('app/personal/matriculas/page.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
  assert.equal(output.diagnostics?.length ?? 0, 0);
  vm.runInNewContext(output.outputText, { module, exports: module.exports, require: name => deps[name],
    window: { confirm: text => { prompts.push(text); return confirm; } }, Response, setTimeout,
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} }, document: { createElement: () => ({ click() {} }) },
    fetch: async (url, options) => { const body = JSON.parse(options.body); calls.push({ url, body }); return Response.json({ records: (body.ids ?? []).map(id => id === a.id ? a : b) }); } });
  function render() { index = 0; return module.exports.default(); }
  function nodes(node, predicate, result = []) {
    if (Array.isArray(node)) { node.forEach(n => nodes(n, predicate, result)); return result; }
    if (!node || typeof node !== 'object') return result;
    if (predicate(node)) result.push(node);
    nodes(node.props?.children, predicate, result); return result;
  }
  return { state, calls, prompts, render, nodes,
    course: tree => nodes(tree, n => n.type === 'select')[0],
    button: (tree, label) => nodes(tree, n => n.type === 'button' && n.props.children === label)[0] };
}
async function main() {
  const h = setup();
  h.course(h.render()).props.onChange({ target: { value: '2º' } });
  assert.equal(h.prompts.length, 1); assert.deepEqual(Array.from(h.state[9]), [a.id]); assert.equal(h.state[0], '2º');
  h.state[6] = { records: [b], total: 1, offset: 0 };
  let tree = h.render();
  h.nodes(tree, n => n.type === 'input' && n.props.type === 'checkbox')[0].props.onChange({ target: { checked: true } });
  assert.deepEqual(Array.from(h.state[9]), [a.id, b.id], 'select page preserves other courses');
  tree = h.render();
  h.nodes(tree, n => n.type === 'input' && n.props.type === 'checkbox')[0].props.onChange({ target: { checked: false } });
  assert.deepEqual(Array.from(h.state[9]), [a.id], 'unselect page preserves other courses');
  h.state[9] = [a.id, b.id];
  await h.button(h.render(), 'Imprimir seleccionadas').props.onClick();
  assert.deepEqual(h.calls[0].body, { ids: [a.id, b.id] }, 'printing uses explicit IDs without current course filters');
  assert.deepEqual(Array.from(h.state[10], row => row.id), [a.id, b.id]);
  h.state[5] = null;
  await h.button(h.render(), 'Descargar CSV').props.onClick();
  assert.deepEqual(h.calls[1].body, { ids: [a.id, b.id], format: 'csv' });
  const archive = setup();
  archive.state[9] = [a.id, b.id];
  archive.button(archive.render(), 'Marcar como retirados').props.onClick();
  assert.equal(archive.calls.length, 0, 'requires withdrawal form first');
  archive.state[13] = { ids: [a.id,b.id], name: 'Persona de prueba', documents: ['Copia de notas'] };
  const form = archive.nodes(archive.render(), n => n.type === 'form')[1];
  form.props.onSubmit({preventDefault() {}});
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(archive.calls[0].body, { ids: [a.id, b.id], status: 'withdrawn', name: 'Persona de prueba', documents: ['Copia de notas'] });
  assert.equal(archive.state[9].length, 0);
  archive.state[6] = { records: [b], total: 1, offset: 0 };
  archive.state[12] = 'withdrawn';
  archive.state[9] = [b.id];
  archive.button(archive.render(), 'Reincorporar seleccionados').props.onClick();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(archive.calls[2].body, { ids: [b.id], status: 'active' });
  await archive.button(archive.render(), 'Descargar CSV de todos los retirados').props.onClick();
  assert.deepEqual(archive.calls[4].body, { format: 'csv', status: 'withdrawn' });
  const discard = setup(false);
  discard.course(discard.render()).props.onChange({ target: { value: '2º' } });
  assert.equal(discard.state[9].length, 0); assert.equal(discard.state[0], '2º');
  const closed = setup();
  closed.button(closed.render(), 'Cerrar consulta').props.onClick();
  assert.equal(closed.state[9].length, 0); assert.equal(closed.state[2], ''); assert.equal(closed.state[11], null);
  console.log('PASS mixed-course selection, page union/removal, print/export IDs, discard and logout.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
