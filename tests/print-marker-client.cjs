const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function setup(failPrint=false,failSave=false){
 const first={id:'11111111-1111-4111-8111-111111111111',nombres:'Ficha ficticia'},second={id:'22222222-2222-4222-8222-222222222222',nombres:'Otra ficha'};
 const state=[];Object.assign(state,{2:'clave-ficticia',5:'print',6:{records:[first,second],hasMore:false,offset:0},9:[first.id],11:[first],12:'admin'});
 const effects=[],listeners=new Map(),calls=[];let frame,index=0;
 const react={useState:initial=>{const i=index++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],value=>{state[i]=typeof value==='function'?value(state[i]):value;}];},useRef:()=>({current:null}),useEffect:callback=>effects.push(callback)};
 const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 const module={exports:{}};
 const deps={'react':react,'react/jsx-runtime':jsx,'next/font/google':{Caveat:()=>({className:''})},'./EnrollmentEditor':{default:()=>null},'@/lib/matricula/fields':{enrollmentCourses:[]},'@/lib/matricula/view':{pageSize:25,enrollmentName:r=>r.nombres,enrollmentNumber:()=>1,enrollmentDate:v=>v}};
 const window={addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),requestAnimationFrame:callback=>{frame=callback;return 1;},cancelAnimationFrame:()=>{},print:()=>{if(failPrint)throw Error('impresión no disponible');listeners.get('beforeprint')?.();}};
 const code=ts.transpileModule(fs.readFileSync('app/personal/matriculas/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:name=>{assert.ok(name in deps,name);return deps[name];},window,Response,setTimeout,console,fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});if(failSave)throw Error('sin conexión');return Response.json({marked:1});}});
 module.exports.default();const cleanup=effects[1]();return{state,listeners,calls,frame:()=>frame(),cleanup};
}
async function main(){
 const normal=setup();assert.equal(normal.calls.length,0,'preparation does not mark');normal.frame();normal.listeners.get('beforeprint')();await new Promise(r=>setTimeout(r,0));
 assert.equal(normal.calls.length,1,'repeated beforeprint events do not duplicate the request');assert.equal(normal.calls[0].url,'/api/matriculas/imprimir/');assert.deepEqual(normal.calls[0].body.ids,['11111111-1111-4111-8111-111111111111']);
 assert.equal(normal.state[6].records[0].print_requested,true);assert.equal(normal.state[6].records[1].print_requested,undefined);normal.listeners.get('afterprint')();assert.equal(normal.state[5],null);normal.cleanup();assert.equal(normal.listeners.size,0);
 const failed=setup(true);failed.frame();assert.equal(failed.calls.length,0,'no mark when print throws before opening');assert.equal(failed.state[5],null);failed.cleanup();
 const offline=setup(false,true);offline.frame();await new Promise(r=>setTimeout(r,0));assert.equal(offline.state[6].records[0].print_requested,undefined);assert.match(offline.state[4],/no se pudo guardar la marca/);offline.listeners.get('afterprint')();assert.equal(offline.state[5],null);offline.cleanup();
 console.log('PASS cliente: marca solo al abrir impresión, una vez, actualiza la fila correcta y conserva errores visibles.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
