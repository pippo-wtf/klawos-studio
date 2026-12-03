import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createDraft,changes,getControl,setControl,layerNames,layerName,customKeyName,setCustomKeyName,keyNameLimit,discardDraft} from '../../ui/state.mjs';
import {keyName,buttonLabel,buttonBinding,controlName} from '../../ui/copy.mjs';
import {layerActionOptions,selectedLayerAction,parseLayerAction} from '../../ui/layer-actions.mjs';

const snapshot=()=>({identity:{uid:'names'},capabilities:{layers:6},hardware:{layout:Array.from({length:6},()=>Array.from({length:4},()=>['KC_A','KC_A','KC_A','TO(0)'])),encoder_layout:Array.from({length:6},()=>[['KC_WH_U','KC_WH_D']]),settings:{}},lighting:{}});
const source=fs.readFileSync(new URL('../../ui/app.js',import.meta.url),'utf8');
const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end));
function element(tag){return {tag,children:[],dataset:{},textContent:'',value:'',title:'',disabled:false,classList:{toggle(){}},setAttribute(name,value){if(name.startsWith('data-'))this.dataset[name.slice(5)]=value;else this[name]=value},append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children;this.textContent=''}};}
const all=root=>[root,...root.children.flatMap(all)];
const text=root=>[root.textContent,...root.children.flatMap(text)].join(' ');

function app({draft=createDraft(snapshot()),layer=0,selected='key:1:1',tiles=[]}={}){
 const aside=element('aside'),saves=[];let updates=0;
 const document={activeElement:null,createElement:element,querySelector:()=>({classList:{toggle(){}}}),querySelectorAll:selector=>selector==='[data-control]'?tiles:[]};
 const c={draft,layer,selected,tab:'Keymap',catalog:{keys:[],apps:[]},layerNames,layerName,customKeyName,setCustomKeyName,keyNameLimit,changes,getControl,setControl,keyName,buttonLabel,buttonBinding,controlName,
  layerActionOptions,selectedLayerAction,parseLayerAction,document,$:()=>aside,stopChord:null,
  keyInput:value=>element('input'),recordShortcut(){},actionEditor(){},changed(){saves.push(structuredClone(c.draft))},message(){}};
 vm.createContext(c);
 vm.runInContext(section('function node(', 'function keyInput(')+section('function controlLabel(', 'function recordShortcut(')+section('function updateControlLabels(', 'function updateLayerLabels('),c);
 return {c,aside,saves,nameField:()=>all(aside).find(n=>n.tag==='input'&&n.dataset.keyName!==undefined),heading:()=>all(aside).find(n=>n.tag==='h2')};
}

test('key names are stored per layer and input, clamped to 24 characters, and cleared when empty',()=>{
 const d=createDraft(snapshot());
 assert.equal(setCustomKeyName(d,2,'key:1:1','  Claude\0 '),'Claude');
 assert.equal(customKeyName(d,2,'key:1:1'),'Claude');assert.equal(customKeyName(d,1,'key:1:1'),'');assert.equal(customKeyName(d,2,'key:1:2'),'');
 assert.equal(setCustomKeyName(d,2,'key:1:1','x'.repeat(40)).length,keyNameLimit);assert.equal(keyNameLimit,24);
 for(const id of ['encoder:0:ccw','encoder:0:cw','key:0:3'])setCustomKeyName(d,0,id,id);
 assert.deepEqual(Object.keys(d.projectDocument.metadata.keyNames['0']).sort(),['encoder:0:ccw','encoder:0:cw','key:0:3']);
 setCustomKeyName(d,2,'key:1:1','   ');assert.equal(customKeyName(d,2,'key:1:1'),'');assert.equal(d.projectDocument.metadata.keyNames['2'],undefined);
 for(const id of ['encoder:0:ccw','encoder:0:cw','key:0:3'])setCustomKeyName(d,0,id,'');
 assert.deepEqual(d.projectDocument.metadata.keyNames,{},'an empty object remains so clearing the last name still syncs');
});

test('naming a key is not a keyboard change and survives discarding keyboard edits',()=>{
 const d=createDraft(snapshot()),hardware=structuredClone(d.hardware);
 setCustomKeyName(d,3,'key:2:0','Brush');
 assert.deepEqual(changes(d),[]);assert.deepEqual(d.hardware,hardware);
 assert.equal(customKeyName(discardDraft(d),3,'key:2:0'),'Brush');
});

test('the Name field sits above the button action and updates heading, tile, and autosave',()=>{
 const tile=element('button');tile.dataset.control='key:1:1';
 const e=app({layer:2,tiles:[tile]});e.c.renderInspector();
 const field=e.nameField(),inputs=all(e.aside).filter(n=>n.tag==='input'||n.tag==='select');
 assert.equal(inputs[0],field,'Name is the first field in the panel');assert.equal(field.maxLength,24);
 assert.equal(e.heading().textContent,'Key 6');
 field.value='Claude';field.onchange();
 assert.equal(e.heading().textContent,'Claude · Key 6');
 assert.equal(e.saves.at(-1).projectDocument.metadata.keyNames['2']['key:1:1'],'Claude');
 assert.deepEqual(changes(e.c.draft),[]);
 assert.equal(tile.children[0].textContent,'Claude');assert.equal(tile.children[0].className,'control-name');
 assert.match(tile.children[1].textContent,/A/);assert.equal(tile.children[1].className,'control-action');
 field.value='y'.repeat(30);field.onchange();assert.equal(field.value,'y'.repeat(24));
 field.value='';field.onchange();assert.equal(e.heading().textContent,'Key 6');assert.equal(tile.textContent,'A','unnamed tiles fall back to plain text exactly as before');
});

test('a name only shows on the layer it was given on',()=>{
 const d=createDraft(snapshot());setCustomKeyName(d,1,'key:1:1','Claude');
 for(const [layer,expected] of [[1,'Claude · Key 6'],[0,'Key 6'],[2,'Key 6']]){
  const tile=element('button');tile.dataset.control='key:1:1';
  const e=app({draft:d,layer,tiles:[tile]});e.c.renderInspector();e.c.updateControlLabels();
  assert.equal(e.heading().textContent,expected);assert.equal(e.nameField().value,layer===1?'Claude':'');
  assert.equal(tile.children.length?tile.children[0].textContent:null,layer===1?'Claude':null);
 }
});

test('knob turn left, turn right, and press each keep their own name',()=>{
 const d=createDraft(snapshot());
 setCustomKeyName(d,0,'encoder:0:ccw','Quieter');setCustomKeyName(d,0,'encoder:0:cw','Louder');setCustomKeyName(d,0,'key:0:3','Mute');
 const tiles=['encoder:0:ccw','encoder:0:cw','key:0:3'].map(id=>{const t=element('button');t.dataset.control=id;return t});
 const e=app({draft:d,layer:0,tiles});e.c.updateControlLabels();
 assert.deepEqual(tiles.map(t=>t.children[0].textContent),['Quieter','Louder','Mute']);
 assert.match(tiles[0].children[1].textContent,/^↻ /);assert.match(tiles[2].children[1].textContent,/^◉ /);
});

test('synced key names from another Mac reach the draft, and focus on a Name field defers them',async()=>{
 const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 const draft=createDraft(snapshot()),requests=[];draft.projectDocument={metadata:{keyNames:{'0':{'key:0:0':'Old'}}}};
 const c={draft,editGeneration:0,draftSavePending:false,document:{activeElement:null},writing:false,recordingMacro:false,stopChord:null,structuredClone,changes,message(){},render(){},
  request:async(op,value)=>{requests.push(op);return op==='syncStatus'?{status:'Settings are synced with iCloud.',layerNames:[],keyNames:{'1':{'key:1:1':'Remote'}}}:{}}};
 vm.createContext(c);vm.runInContext(section('async function refreshSyncedSettings(', 'async function connect('),c);
 const typing=element('input');typing.dataset.keyName='key:0:0';c.document.activeElement=typing;
 await c.refreshSyncedSettings();await tick();assert.deepEqual(requests,[]);
 c.document.activeElement=null;await c.refreshSyncedSettings();await tick();
 assert.deepEqual(c.draft.projectDocument.metadata.keyNames,{'1':{'key:1:1':'Remote'}});assert.ok(requests.includes('saveDraft'));
 requests.length=0;await c.refreshSyncedSettings();assert.ok(!requests.includes('saveDraft'),'identical names do not resave');
});

test('key names drop control characters and never split an emoji',async()=>{
 const {cleanKeyName}=await import('../../ui/state.mjs');
 assert.equal(cleanKeyName('\x1c'),'');assert.equal(cleanKeyName('\x85 Mail\x1f'),'Mail');
 const name=cleanKeyName('a'+'😀'.repeat(30));
 assert.equal(Array.from(name).length,keyNameLimit);assert.ok(name.isWellFormed());
});
