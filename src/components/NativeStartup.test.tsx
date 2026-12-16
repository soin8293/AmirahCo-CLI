import type {Message} from '../types/message.js'
import chalk from 'chalk'
import {projectContext} from '../commands/start/projectContext.js'
import {clarificationInputHash} from '../commands/start/clarification.js'
import {PassThrough} from 'node:stream'
import {stripVTControlCharacters} from 'node:util'
import React,{useLayoutEffect} from 'react'
import {afterAll,beforeAll,expect,mock,test} from 'bun:test'
import {createRoot,Box,color} from '../ink.js'
import {AlternateScreen} from '../ink/components/AlternateScreen.js'
import instances from '../ink/instances.js'
import {cellAt,type Screen,type StylePool} from '../ink/screen.js'
import {AppStateProvider,useAppStateStore,useSetAppState} from '../state/AppState.js'
import {KeybindingSetup} from '../keybindings/KeybindingProviderSetup.js'
import {useRegisterKeybindingContext} from '../keybindings/KeybindingContext.js'
import {useKeybindings} from '../keybindings/useKeybinding.js'
import {FullscreenLayout} from './FullscreenLayout.js'
import {StartupBanner,GlobeActivityContext,type GlobeActivity} from './StartupBanner.js'
import {formatStartupScreen} from './StartupScreen.js'
import {renderElricMatrix,selectElricMask} from './LogoV2/elricMatrix.js'
import {ScrollKeybindingHandler} from './ScrollKeybindingHandler.js'
import type {ScrollBoxHandle} from '../ink/components/ScrollBox.js'
import {AgentSessionTabs} from './AgentSessionTabs.js'
import {call} from '../commands/start/start.js'
import {IntakeStorageError,IntakeStore,NativeIntakeSession,intakeWorkHoldReason,setIntakeWorkHold,type IntakeSnapshot,type IntakeMutation} from '../services/projectRecords/intakeStore.js'
import {acquireSharedMutationLock,releaseSharedMutationLock} from '../test/sharedMutationLock.js'
const configModule=await import('../utils/config.js')
const originalColorLevel=chalk.level
let config={...configModule.getGlobalConfig(),amirahcoWelcomeSeen:false}
beforeAll(async()=>{
  await acquireSharedMutationLock('NativeStartup.test.tsx')
  chalk.level=3
  mock.module('../utils/config.js',()=>({...configModule,getGlobalConfig:()=>config,saveGlobalConfig:(update:any)=>{config=update(config)}}))
})
afterAll(()=>{chalk.level=originalColorLevel;mock.restore();releaseSharedMutationLock()})
async function wait(check:()=>boolean){const start=Date.now();while(Date.now()-start<3000){if(check())return;await Bun.sleep(15)}throw new Error('Expected native UI state was not reached')}
async function chooseOption(ui:{frame:()=>string;input:PassThrough},label:string){
  for(let count=0;count<12;count++){
    if(ui.frame().split('\n').some(line=>/[›❯>]\s/.test(line)&&line.includes(label))){ui.input.write('\r');return}
    ui.input.write('\x1b[B');await Bun.sleep(30)
  }
  throw new Error(`Option was not reachable: ${label}\n${ui.frame()}`)
}
// UI-only fixture. Actual SQLite/worker interruption tests run separately under Node.
function uiStore(){
  const saved=new Map<string,IntakeSnapshot>()
  return {save:async(input:IntakeMutation)=>{const previous=saved.get(input.projectId);const value:IntakeSnapshot={projectId:input.projectId,sequence:(previous?.sequence||0)+1,answers:{...previous?.answers,...input.answers},clarification:input.clarification??previous?.clarification,step:input.step,phase:input.phase,stopped:input.type==='stop'||(Boolean(previous?.stopped)&&input.type!=='resume'),projectionPending:false,sessionIds:[...new Set([...(previous?.sessionIds||[]),input.sessionId])]};saved.set(input.projectId,value);return value},read:async(id:string)=>{const value=saved.get(id);if(!value)throw new Error('No saved fixture');return value},repair:async(id:string)=>saved.get(id)!,list:async()=>[...saved.values()],recover:async()=>{},close:async()=>{}} as unknown as IntakeStore
}
async function open(seen=false,agent=false,viewed=false,columns=100,rows=40,reducedMotion=false,storage=uiStore(),requester:any=async()=>{throw new Error('Unexpected model request in a manual UI fixture')},prdRequester:any=async()=>{throw new Error('Unexpected PRD request in a manual UI fixture')},messages:Message[]=[],commandArgs=''){
  config={...config,theme:'dark',amirahcoWelcomeSeen:seen}
  const globals=globalThis as Record<string,unknown>,previousMacro=globals.MACRO,previousFullscreen=process.env.CLAUDE_CODE_NO_FLICKER
  globals.MACRO={VERSION:'test'};process.env.CLAUDE_CODE_NO_FLICKER='1'
  const output=new PassThrough() as any;output.columns=columns;output.rows=rows;output.on('data',()=>{})
  const input=new PassThrough() as any;input.isTTY=true;input.setRawMode=()=>{};input.ref=()=>{};input.unref=()=>{}
  let done=false;let deliveries=0;let nextInput='';let store:any;let completion:any;let historySearches=0;let externalEditors=0
  // Production REPL keeps Chat handlers registered during dialogs. Include them
  // so its chord interceptor and global history bindings participate in this test.
  function NativeChatBindings(){useRegisterKeybindingContext('Chat',true);useKeybindings({'chat:externalEditor':()=>{externalEditors++},'history:search':()=>{historySearches++}},{context:'Chat'});return null}
  const scroll=React.createRef<ScrollBoxHandle>()
  function Seed(){store=useAppStateStore();const set=useSetAppState();useLayoutEffect(()=>{scroll.current?.scrollTo(0);set(previous=>({...previous,settings:{...previous.settings,prefersReducedMotion:reducedMotion},...(agent||viewed?{viewingAgentTaskId:viewed?'fixture':undefined,viewSelectionMode:viewed?'viewing-agent':'none',tasks:{...previous.tasks,fixture:{id:'fixture',type:'local_agent',agentId:'fixture',description:'Fixture agent',status:'completed',retain:viewed,diskLoaded:true,messages:[]}}}:{})} as any))},[]);return null}
  const session=new NativeIntakeSession(storage,'native-ui-fixture')
  const node=await call((result,options)=>{deliveries++;done=true;nextInput=options?.nextInput??'';completion={result,options}},{messages},commandArgs,session,requester,prdRequester)
  const root=await createRoot({stdout:output,stdin:input,exitOnCtrlC:false,patchConsole:false})
  // Native AlternateScreen addresses process.stdout; this fixture has its own stream.
  instances.get(output)?.setAltScreenActive(true,true)
  const render=(activity:GlobeActivity='idle')=>root.render(<AppStateProvider><KeybindingSetup><AlternateScreen mouseTracking={true}><NativeChatBindings/><Box height={rows} flexDirection="column"><Seed/>{agent?<AgentSessionTabs/>:<><ScrollKeybindingHandler scrollRef={scroll} isActive={true}/><FullscreenLayout bottomMaxHeight="75%" scrollRef={scroll} scrollable={<GlobeActivityContext value={activity}><StartupBanner/></GlobeActivityContext>} bottom={node} hideSticky={true}/></>}</Box></AlternateScreen></KeybindingSetup></AppStateProvider>)
  render()
  const frame=()=>{const screen=(instances.get(output) as unknown as {frontFrame:{screen:Screen}})?.frontFrame.screen;if(!screen)return '';return Array.from({length:screen.height},(_,y)=>Array.from({length:screen.width},(_,x)=>cellAt(screen,x,y)?.char??' ').join('')).join('\n')}
  const stylesFor=(text:string,optionOnly=false)=>{
    const instance=instances.get(output) as unknown as {frontFrame:{screen:Screen};stylePool:StylePool}
    const lines=frame().split('\n'),y=lines.findIndex(line=>line.includes(text)&&(!optionOnly||/[›❯>]\s/.test(line))),x=y<0?-1:lines[y]!.indexOf(text)
    const cell=x<0?undefined:cellAt(instance.frontFrame.screen,x,y)
    return cell?instance.stylePool.get(cell.styleId).map(style=>style.code).join(''):''
  }
  return{input,frame,stylesFor,session,storage,historySearches:()=>historySearches,externalEditors:()=>externalEditors,activity:render,scroll:()=>scroll.current,done:()=>done,deliveries:()=>deliveries,next:()=>nextInput,completion:()=>completion,state:()=>store.getState(),close:()=>{root.unmount();input.end();output.end();globals.MACRO=previousMacro;if(previousFullscreen===undefined)delete process.env.CLAUDE_CODE_NO_FLICKER;else process.env.CLAUDE_CODE_NO_FLICKER=previousFullscreen}}
}
test('a resumed unactivated project opens native context review without asking the model to continue',async()=>{
 const storage=uiStore(),id='11111111-1111-4111-8111-111111111111'
 await storage.save({projectId:id,operationId:'22222222-2222-4222-8222-222222222222',sessionId:'old-session',type:'save',expectedSequence:0,answers:{idea:'Bakery website',needs:'Mock ordering only',success:'Works on mobile',helpers:'3',notes:'Keep the supplied answers'},step:6,phase:'context_ready',create:true})
 let requests=0
 const unavailable=async()=>{requests++;throw Error('No model request is authorized by reopen')}
 const ui=await open(true,false,false,100,40,false,storage,unavailable,unavailable,[],`--project ${id}`)
 try{
  await wait(()=>ui.frame().includes('Confirm context and draft PRD'))
  const saved=await storage.read(id)
  expect(saved.answers.notes).toBe('Keep the supplied answers')
  expect(saved.answers.helpers).toBe('3')
  expect(saved.prd).toBeUndefined();expect(saved.activation).toBeUndefined()
  expect(requests).toBe(0);expect(ui.deliveries()).toBe(0)
  expect(Object.keys(ui.state().tasks)).toHaveLength(0)
 }finally{ui.close()}
})

test('automatic project routing preserves Stop until an explicit native Resume',async()=>{
 const storage=uiStore(),id='11111111-1111-4111-8111-111111111111'
 await storage.save({projectId:id,operationId:'22222222-2222-4222-8222-222222222222',sessionId:'old-session',type:'stop',expectedSequence:0,answers:{idea:'Bakery website'},step:6,phase:'context_ready',create:true})
 const before=await storage.read(id)
 const ui=await open(true,false,false,100,40,false,storage,undefined,undefined,[],`--project ${id}`)
 try{
  await wait(()=>ui.frame().includes('Resume saved intake'))
  expect((await storage.read(id)).stopped).toBe(true)
  expect((await storage.read(id)).sequence).toBe(before.sequence)
  expect(ui.session.isStopped).toBe(true);expect(ui.deliveries()).toBe(0)
 }finally{ui.close()}
})

test('Stop arriving during automatic reopen never becomes an implicit Resume',async()=>{
 const storage=uiStore(),id='11111111-1111-4111-8111-111111111111'
 await storage.save({projectId:id,operationId:'22222222-2222-4222-8222-222222222222',sessionId:'old-session',type:'save',expectedSequence:0,answers:{idea:'Bakery website'},step:6,phase:'context_ready',create:true})
 let releaseRead:()=>void=()=>{}
 const pending=new Promise<void>(resolve=>{releaseRead=resolve})
 const read=storage.read.bind(storage),save=storage.save.bind(storage),operations:string[]=[]
 storage.read=async projectId=>{await pending;return read(projectId)}
 storage.save=async input=>{operations.push(input.type);return save(input)}
 const ui=await open(true,false,false,100,40,false,storage,undefined,undefined,[],`--project ${id}`)
 try{
  await wait(()=>ui.session.started)
  ui.input.write('\x11');await wait(()=>ui.frame().includes('Stop received'))
  releaseRead()
  await wait(()=>ui.frame().includes('Resume saved intake'))
  expect(ui.session.isStopped).toBe(true)
  expect(operations).not.toContain('confirm');expect(operations).not.toContain('resume')
  expect(ui.deliveries()).toBe(0)
 }finally{releaseRead();ui.close()}
})

test('startup opens the session-first home without click-through or template screens',async()=>{
  const ui=await open()
  const focused=(label:string)=>ui.frame().split('\n').some(line=>line.includes(label)&&/[>❯]/.test(line.slice(0,line.indexOf(label))))
  try{await wait(()=>ui.frame().includes('New project'));expect(ui.frame()).toContain('New chat');expect(ui.frame()).toContain('Session history');expect(ui.frame()).toContain('Open saved project');expect(ui.frame()).toContain('Guided setup, PRD, and project work');expect(ui.frame()).toContain('Start chatting immediately');expect(ui.frame()).toContain('█████');expect(ui.frame()).not.toContain('Sessions are the top level');expect(ui.frame()).not.toContain('Get started');expect(ui.frame()).not.toContain('Go to home');expect(ui.frame()).not.toContain('Open terminal for any LLM');await wait(()=>focused('New project'));ui.input.write('\x1b[B');await wait(()=>focused('Open saved project'));ui.input.write('\x1b[A');await wait(()=>focused('New project'));expect(Object.keys(ui.state().tasks)).toHaveLength(0);ui.input.write('\x11');await Bun.sleep(20);expect(await ui.storage.list()).toHaveLength(0)}finally{ui.close()}
})
test('fresh fields, editable details and confirmed context starts the next lead context step without starting workers',async()=>{
  const ui=await open(true,false,true)
  const enter=async(label:string)=>{ui.input.write('\r');try{await wait(()=>ui.frame().includes(label))}catch(error){console.error('Expected '+label+'; actual frame:\n'+ui.frame());throw error}}
  try{
    await wait(()=>ui.frame().includes('New project'));await enter('What would you like to make?')
    ui.input.write('Build a bakery website');await Bun.sleep(30);await enter('What should it do?')
    expect(ui.frame()).not.toContain('Build a bakery website')
    ui.input.write('Show a menu');await Bun.sleep(30);await enter('What would a successful result look like?')
    expect(ui.frame()).not.toContain('Show a menu')
    ui.input.write('A readable menu');await Bun.sleep(30);await enter('Any documents or notes?');expect(ui.frame()).not.toContain('A readable menu');await enter('Personalized questions');ui.input.write('\x1b[B');await Bun.sleep(25);await enter('How many agents would you like?')
    expect(ui.frame()).toContain('1 agent (Recommended)');await enter('Review your project context')
    expect(ui.stylesFor('Idea:')).toContain(color('suggestion','dark')('X').split('X')[0]!)
    expect(ui.stylesFor('Build a bakery website')).toContain(color('text','dark')('X').split('X')[0]!)
    expect(ui.stylesFor('Save context only')).toContain(color('text','dark')('X').split('X')[0]!)
    expect(ui.done()).toBe(false)
    ui.input.write('\x1b[B');await Bun.sleep(30);await enter('What would you like to change?')
    for(let index=0;index<6;index++){ui.input.write('\x1b[B');await Bun.sleep(20)}
    await enter('How many agents would you like?')
    ui.input.write('\x1b[B');await Bun.sleep(30);await enter('Review your project context')
    expect(ui.frame()).toContain('Confirm context and draft PRD');expect(Object.keys(ui.state().tasks)).toHaveLength(1)
    await discussContext(ui);await wait(ui.done)
    expect(ui.state().viewingAgentTaskId).toBeUndefined()
    expect(ui.completion().options.shouldQuery).toBe(true)
    const brief=ui.completion().options.metaMessages[0]
    expect(brief).toContain('Build a bakery website');expect(brief).toContain('Show a menu');expect(brief).toContain('A readable menu');expect(brief).toContain('"requestedAgents": 2')
    expect(Object.keys(ui.state().tasks)).toHaveLength(1)
  }finally{ui.close()}
})

for(const width of [80,115,124,161])test('Elric is centered across terminal columns at '+width,async()=>{
 const ui=await open(false,false,false,width,60,true)
 try{
  await wait(()=>ui.frame().includes('New project'))
  ui.input.write('\x1b[1;5H');await wait(()=>ui.scroll()?.getScrollTop()===0)
  const rows=ui.frame().split('\n').filter(line=>/[\uFF66-\uFF9D]/.test(line))
  expect(rows.length).toBe(selectElricMask(width-2)!.mask.filter(row=>row.trim()).length)
  const left=Math.min(...rows.map(row=>row.search(/\S/)))
  const right=width-Math.max(...rows.map(row=>row.trimEnd().length))
  expect(Math.abs(left-right)).toBeLessThanOrEqual(1)
 }finally{ui.close()}
})

test('80x24 shows the complete unscaled graphic across wheel scrolling and native jump-to-bottom',async()=>{
  const ui=await open(false,false,false,80,24,true)
  try{
    await wait(()=>ui.frame().includes('New project'))
    ui.input.write('\x1b[1;5H');await wait(()=>ui.scroll()?.getScrollTop()===0)
    const expected=renderElricMatrix(selectElricMask(78)!,0).split('\n').map(line=>'    '+line).join('\n')+'\n'+formatStartupScreen(undefined,80,true,0,false)
    const wanted=stripVTControlCharacters(expected).split('\n').map(line=>line.trimEnd()).filter(line=>line.trim())
    const seen=new Set<string>()
    const collect=()=>ui.frame().split('\n').forEach(line=>seen.add(line.trimEnd()))
    collect()
    for(let index=0;index<50;index++){ui.input.write('\x1b[<65;40;3M');await Bun.sleep(25);collect()}
    expect(wanted.filter(line=>!seen.has(line))).toEqual([])
    expect([...seen].join('\n')).toContain('Provider')
    expect([...seen].join('\n')).toContain('Model')
    expect([...seen].join('\n')).toContain('Endpoint')
    expect(ui.frame()).toContain('AMIRAHCO CLI vtest')
    expect(ui.frame()).toContain('Settings')
    ui.input.write('\x1b[1;5H');await wait(()=>ui.frame().includes('Jump to bottom'))
    const lines=ui.frame().split('\n'),row=lines.findIndex(line=>line.includes('Jump to bottom')),column=lines[row]!.indexOf('Jump to bottom')
    ui.input.write(`\x1b[<0;${column+2};${row+1}M\x1b[<0;${column+2};${row+1}m`)
    await Bun.sleep(100)
    expect(ui.scroll()?.getScrollTop()).toBe(Math.max(0,ui.scroll()!.getScrollHeight()-ui.scroll()!.getViewportHeight()))
    await wait(()=>ui.frame().includes('AMIRAHCO CLI vtest')&&!ui.frame().includes('Jump to bottom'))
    ui.input.write('\x1b[1;5H');await wait(()=>ui.frame().includes('Jump to bottom'))
    ui.input.write('\x1b[1;5F');await wait(()=>!ui.frame().includes('Jump to bottom'))
    expect(ui.frame()).toContain('AMIRAHCO CLI vtest')
  }finally{ui.close()}
})

test('native globe keeps moving at idle and activity, respecting reduced motion',async()=>{
  for(const reduced of [false,true]){
    const ui=await open(false,false,false,100,40,reduced)
    try{
      await wait(()=>ui.frame().includes('New project'))
      const original=ui.frame();ui.activity('working');await Bun.sleep(700)
      if(reduced)expect(ui.frame()).toBe(original);else expect(ui.frame()).not.toBe(original)
      ui.activity('idle');await Bun.sleep(80);const idle=ui.frame();await Bun.sleep(350);if(reduced)expect(ui.frame()).toBe(idle);else expect(ui.frame()).not.toBe(idle)
    }finally{ui.close()}
  }
})

test('80x24 asks agent count at the end, explains its suggestion and accepts a custom total',async()=>{
  const ui=await open(false,false,false,80,24,true)
  const enter=async(label:string)=>{ui.input.write('\r');try{await wait(()=>ui.frame().includes(label))}catch(error){console.error('Expected '+label+'; actual frame:\n'+ui.frame());throw error}}
  try{
    await wait(()=>ui.frame().includes('New project'));await enter('What would you like to make?')
    ui.input.write('A mobile app');await Bun.sleep(25);await enter('What should it do?')
    ui.input.write('API and SQL database');await Bun.sleep(25);await enter('What would a successful result look like?')
    ui.input.write('Sync data');await Bun.sleep(25);await enter('Any documents or notes?')
    await enter('Personalized questions');ui.input.write('\x1b[B');await Bun.sleep(25);await enter('How many agents would you like?')
    expect(ui.frame()).toContain('3 agents (Recommended)')
    expect(ui.frame()).toContain('workstreams')
    expect(ui.frame()).toContain('Choose another number')
    for(let index=0;index<3;index++){ui.input.write('\x1b[B');await Bun.sleep(20)}
    await enter('How many agents?');ui.input.write('7');await Bun.sleep(25);await enter('Review your project context')
    expect(ui.frame()).toContain('Back to home')
    await discussContext(ui);await wait(ui.done)
    expect(ui.completion().options.metaMessages[0]).toContain('"requestedAgents": 7')
    expect(Object.keys(ui.state().tasks)).toHaveLength(0)
  }finally{ui.close()}
})
test('clicking an in-program tab selects and retains the existing native agent task',async()=>{
  const ui=await open(true,true)
  try{await wait(()=>ui.frame().includes('Fixture agent'));ui.input.write('\x1b[<0;14;2M\x1b[<0;14;2m');await wait(()=>ui.state().viewingAgentTaskId==='fixture');expect(ui.state().tasks.fixture.retain).toBe(true);ui.input.write('\x1b[<0;3;2M\x1b[<0;3;2m');await wait(()=>ui.state().viewingAgentTaskId===undefined);expect(ui.state().tasks.fixture.retain).toBe(false)}finally{ui.close()}
})

test('Open saved project restores the saved question and Stop requires an explicit Resume',async()=>{
  const storage=uiStore();let ui=await open(false,false,false,100,40,false,storage)
  try{
    await wait(()=>ui.frame().includes('New project'));ui.input.write('\r');await wait(()=>ui.frame().includes('What would you like to make?'))
    ui.input.write('Saved native idea');await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes('What should it do?'))
    ui.input.write('not submitted');await Bun.sleep(30);ui.input.write('\x11');await wait(()=>ui.frame().includes('Saved intake is stopped'))
    expect(ui.session.snapshot?.answers.idea).toBe('Saved native idea');expect(ui.session.snapshot?.answers.needs).toBeUndefined()
    const id=ui.session.projectId;ui.close();ui=await open(true,false,false,100,40,false,storage)
    await wait(()=>ui.frame().includes('New project'));expect(intakeWorkHoldReason('native-ui-fixture')).toContain('stopped');ui.input.write('\x1b[B');await Bun.sleep(40);ui.input.write('\r');await wait(()=>ui.frame().includes('Saved native idea'));expect(intakeWorkHoldReason('native-ui-fixture')).toContain('stopped');ui.input.write('\r');await wait(()=>ui.frame().includes('Resume saved intake'))
    expect(ui.done()).toBe(false);ui.input.write('\r');await wait(()=>ui.frame().includes('What should it do?'))
    expect(ui.session.projectId).toBe(id);expect(ui.session.isStopped).toBe(false);expect(ui.frame()).not.toContain('not submitted')
    ui.input.write('Fresh next answer');await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes('What would a successful result look like?'))
    expect(ui.session.snapshot?.answers.needs).toBe('Fresh next answer');expect(Object.keys(ui.state().tasks)).toHaveLength(0)
  }finally{ui.close()}
})

test('unreadable projects offer a safe refresh and do not open another project',async()=>{
 const storage=uiStore()
 let scans=0,recoveries=0
 storage.recover=async()=>{recoveries++}
 storage.list=async()=>{
  scans++
  if(scans===1)throw Error('private path')
  return scans===2?[{projectId:'11111111-1111-4111-8111-111111111111',unavailable:true,error:'READ'} as IntakeSnapshot]:[]
 }
 const ui=await open(false,false,false,80,24,true,storage,undefined,undefined,[],'--projects')
 try{
  await wait(()=>ui.frame().includes('Retry loading projects'))
  expect(ui.stylesFor('Could not load local projects')).toContain(color('error','dark')('X').split('X')[0]!)
  expect(ui.frame()).not.toContain('private path')
  ui.input.write('\r')
  await wait(()=>ui.frame().includes('Unavailable intake'))
  expect(ui.frame()).toContain('Check folder access')
  expect(ui.stylesFor('Check folder access')).toContain(color('warning','dark')('X').split('X')[0]!)
  await chooseOption(ui,'Retry loading projects')
  await wait(()=>ui.frame().includes('No saved intakes'))
  expect(ui.stylesFor('No saved intakes')).toContain(color('suggestion','dark')('X').split('X')[0]!)
  expect(ui.frame()).not.toContain('Unavailable intake')
  expect(recoveries).toBe(2)
  expect(ui.session.started).toBe(false)
  expect(ui.deliveries()).toBe(0)
 }finally{ui.close()}
})

test('Add API key opens native provider setup without creating intake or querying AI',async()=>{
  const ui=await open(true,false,false,80,24)
  try{
    await wait(()=>ui.frame().includes('Add API key'))
    for(let index=0;index<5;index++){ui.input.write('\x1b[B');await Bun.sleep(30)}
    ui.input.write('\r');await wait(()=>ui.frame().includes('Paste API key'))
    ui.input.write('\x1b[B\x1b[B');await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.done())
    expect(ui.next()).toBe('/provider')
    expect(ui.completion().options).toMatchObject({submitNextInput:true,shouldQuery:false})
    expect(ui.deliveries()).toBe(1)
    expect(ui.session.started).toBe(false)
    expect(await ui.storage.list()).toHaveLength(0)
    expect(Object.keys(ui.state().tasks)).toHaveLength(0)
  }finally{ui.close()}
})

test('Session history opens the native all-project session picker without reopening the questionnaire',async()=>{
  const ui=await open(true)
  try{
    await wait(()=>ui.frame().includes('Session history'))
    ui.input.write('\x1b[B\x1b[B');await Bun.sleep(40);ui.input.write('\r')
    await wait(()=>ui.done())
    expect(ui.next()).toBe('/resume --all')
    expect(ui.completion().options.submitNextInput).toBe(true)
    expect(ui.session.started).toBe(false)
  }finally{ui.close()}
})

test('Stop is visible immediately during a blocked save and retains the saved next question',async()=>{
  const storage=uiStore(),save=storage.save.bind(storage)
  let release!:()=>void
  const blocked=new Promise<void>(resolve=>{release=resolve})
  let first=true
  storage.save=async input=>{if(first&&input.type==='save'){first=false;await blocked}return save(input)}
  const ui=await open(false,false,false,100,40,false,storage)
  try{
    await wait(()=>ui.frame().includes('New project'));ui.input.write('\r');await wait(()=>ui.frame().includes('What would you like to make?'))
    ui.input.write('Keep this submitted idea');await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes('Saving locally'))
    ui.input.write('\x11');await wait(()=>ui.frame().includes('Stop received'))
    expect(ui.session.isStopped).toBe(true);expect(ui.frame()).toContain('not yet saved')
    release();await wait(()=>ui.frame().includes('Saved intake is stopped'))
    expect(ui.session.snapshot?.answers.idea).toBe('Keep this submitted idea');expect(ui.session.snapshot?.step).toBe(2)
  }finally{release();ui.close()}
})

test('intake retry takes precedence over native history search without changing Chat chords',async()=>{
  const storage=uiStore(),save=storage.save.bind(storage)
  const operations:string[]=[]
  storage.save=async input=>{operations.push(input.operationId);if(operations.length===1)throw new Error('Fixture save unavailable');return save(input)}
  const ui=await open(false,false,false,100,40,false,storage)
  try{
    await wait(()=>ui.frame().includes('New project'));ui.input.write('\r');await wait(()=>ui.frame().includes('What would you like to make?'))
    ui.input.write('Retry the original answer');await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes('Fixture save unavailable'))
    ui.input.write('\x12');await wait(()=>ui.frame().includes('What should it do?'))
    expect(ui.historySearches()).toBe(0);expect(operations).toHaveLength(2);expect(operations[0]).toBe(operations[1])
    expect(ui.session.snapshot?.answers.idea).toBe('Retry the original answer')
  }finally{ui.close()}
  const chat=await open(true,true)
  try{
    await wait(()=>chat.frame().includes('Fixture agent'));chat.input.write('\x12');await wait(()=>chat.historySearches()===1)
    chat.input.write('\x18');await Bun.sleep(30);chat.input.write('\x05');await wait(()=>chat.externalEditors()===1)
  }finally{chat.close()}
})

async function reachPersonalization(ui:Awaited<ReturnType<typeof open>>){
  await wait(()=>ui.frame().includes('New project'));ui.input.write('\r');await wait(()=>ui.frame().includes('What would you like to make?'))
  for(const [text,next] of [['A bakery website','What should it do?'],['Show menu and hours; no payments','What would a successful result look like?'],['Readable on a phone','Any documents or notes?']]){
    ui.input.write(text!);await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes(next!))
  }
  ui.input.write('\r');await wait(()=>ui.frame().includes('Personalized questions'))
}
async function reachReviewWithoutAI(ui:Awaited<ReturnType<typeof open>>){
  await reachPersonalization(ui)
  ui.input.write('\x1b[B');await Bun.sleep(25);ui.input.write('\r');await wait(()=>ui.frame().includes('How many agents would you like?'))
  ui.input.write('\r');await wait(()=>ui.frame().includes('Confirm context and draft PRD'))
}
test('save context only remains an explicit local choice at review',async()=>{
  const ui=await open(false,false,false,100,40,true)
  try{
    await reachReviewWithoutAI(ui)
    ui.input.write('\x1b[B');await Bun.sleep(25);ui.input.write('\x1b[B');await Bun.sleep(25);ui.input.write('\r');await wait(ui.done)
    expect(ui.completion().options.shouldQuery).toBe(false);expect(ui.deliveries()).toBe(1)
    expect(ui.session.snapshot?.phase).toBe('context_ready');expect(Object.keys(ui.state().tasks)).toHaveLength(0)
  }finally{ui.close()}
})
test('final save must succeed before the automatic context handoff and retry delivers it once',async()=>{
  const storage=uiStore(),save=storage.save.bind(storage),operations:string[]=[]
  storage.save=async input=>{if(input.phase==='context_ready'){operations.push(input.operationId);if(operations.length===1)throw new Error('Fixture final save unavailable')}return save(input)}
  const ui=await open(false,false,false,100,40,true,storage)
  try{
    await reachReviewWithoutAI(ui);await discussContext(ui);await wait(()=>ui.frame().includes('Fixture final save unavailable'))
    expect(ui.done()).toBe(false);expect(ui.deliveries()).toBe(0)
    ui.input.write('\x12');await wait(ui.done);ui.input.write('\r\r');await Bun.sleep(30)
    expect(ui.deliveries()).toBe(1);expect(ui.completion().options.shouldQuery).toBe(true)
    expect(operations).toHaveLength(2);expect(operations[0]).toBe(operations[1]);expect(ui.session.snapshot?.phase).toBe('context_ready')
  }finally{ui.close()}
})
test('Stop during the final save prevents the automatic context request',async()=>{
  const storage=uiStore(),save=storage.save.bind(storage)
  let release!:()=>void;const blocked=new Promise<void>(resolve=>{release=resolve})
  storage.save=async input=>{if(input.type==='save'&&input.phase==='context_ready')await blocked;return save(input)}
  const ui=await open(false,false,false,100,40,true,storage)
  try{
    await reachReviewWithoutAI(ui);await discussContext(ui);await wait(()=>ui.frame().includes('Saving locally'))
    ui.input.write('\x11');await wait(()=>ui.session.isStopped);release();await wait(()=>ui.frame().includes('Saved intake is stopped'))
    expect(ui.deliveries()).toBe(0);expect(ui.done()).toBe(false);expect(ui.session.snapshot?.stopped).toBe(true)
  }finally{release();ui.close()}
})
const bakeryQuestions=[{intent:'content-owner',question:'Who will update the menu and hours?',why:'This determines how editing needs to work.',basedOn:['idea','needs']},{intent:'visitor-journey',question:'What should visitors do after reading the menu?',why:'This clarifies the main visitor journey without adding payments.',basedOn:['idea','needs']}]
test('personalized questions advance in the native wizard without a start message, then persist in confirmed context',async()=>{
  let requests=0;const ui=await open(false,false,false,100,40,true,uiStore(),async(facts:any,_signal:any,mayIssue:any)=>{expect(mayIssue()).toBe(true);expect(facts.needs).toContain('no payments');requests++;return {questions:bakeryQuestions,responseId:'native-fixture-response'}})
  try{
    await reachPersonalization(ui);expect(requests).toBe(0);ui.input.write('\r');await wait(()=>ui.frame().includes(bakeryQuestions[0]!.question));expect(requests).toBe(1)
    for(const [answer,next] of [['The bakery manager',bakeryQuestions[1]!.question],['Call the shop','How many agents would you like?']]){
      ui.input.write(answer!);await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes(next!))
    }
    const saved=JSON.parse(ui.session.snapshot!.clarification!);expect(saved.responses['content-owner']).toBe('The bakery manager');expect(saved.responses['visitor-journey']).toBe('Call the shop');expect(saved.status).toBe('done')
    ui.input.write('\r');await wait(()=>ui.frame().includes('Confirm context and draft PRD'));await discussContext(ui);await wait(ui.done)
    expect(ui.completion().options.metaMessages[0]).toContain('The bakery manager');expect(ui.completion().options.metaMessages[0]).toContain('Call the shop');expect(ui.completion().options.shouldQuery).toBe(true);expect(Object.keys(ui.state().tasks)).toHaveLength(0);expect(requests).toBe(1)
  }finally{ui.close()}
})
test('Stop aborts personalization immediately and late output cannot advance or replay on reopen',async()=>{
  const storage=uiStore();let calls=0,resolve!: (x:any)=>void,signal:AbortSignal|undefined
  const result=new Promise<any>(r=>{resolve=r});const requester=async(_facts:any,s:AbortSignal)=>{calls++;signal=s;return result}
  let ui=await open(false,false,false,100,40,true,storage,requester)
  try{
    await reachPersonalization(ui);ui.input.write('\r');await wait(()=>calls===1);ui.input.write('\x11');await wait(()=>ui.frame().includes('Saved intake is stopped'));expect(signal?.aborted).toBe(true)
    resolve({questions:bakeryQuestions});await Bun.sleep(50);expect(ui.frame()).toContain('Saved intake is stopped');expect(JSON.parse(ui.session.snapshot!.clarification!).status).toBe('requested')
    ui.close();ui=await open(true,false,false,100,40,true,storage,requester);await wait(()=>ui.frame().includes('New project'));ui.input.write('\x1b[B');await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes('Open a saved intake'));ui.input.write('\r');await wait(()=>ui.frame().includes('Resume saved intake'));ui.input.write('\r');await wait(()=>ui.frame().includes('previous question request is unresolved'));expect(calls).toBe(1)
    await chooseOption(ui,'Continue without AI');await wait(()=>ui.frame().includes('How many agents would you like?'));expect(calls).toBe(1)
  }finally{resolve({questions:[]});ui.close()}
})
test('provider failure keeps native answers and offers a manual continuation instead of looping',async()=>{
  let calls=0;const ui=await open(false,false,false,100,40,true,uiStore(),async()=>{calls++;throw new Error('fixture unavailable')})
  try{
    await reachPersonalization(ui);ui.input.write('\r');await wait(()=>ui.frame().includes('could not finish'));expect(ui.session.snapshot?.answers.idea).toBe('A bakery website');expect(calls).toBe(1)
    ui.input.write('\x1b[B');await Bun.sleep(30);ui.input.write('\r');await wait(()=>ui.frame().includes('How many agents would you like?'));expect(calls).toBe(1)
  }finally{ui.close()}
})

test('retrying an interrupted question-result save reuses the saved result without another model request',async()=>{
 const storage=uiStore(),save=storage.save.bind(storage);let failed=false,requests=0;const operations:string[]=[]
 storage.save=async input=>{if(input.origin==='application'){operations.push(input.operationId);if(!failed){failed=true;throw new Error('Fixture result save interrupted')}}return save(input)}
 const ui=await open(false,false,false,100,40,true,storage,async()=>{requests++;return {questions:bakeryQuestions}})
 try{
  await reachPersonalization(ui);ui.input.write('\r');await wait(()=>ui.frame().includes('Fixture result save interrupted'));expect(requests).toBe(1)
  ui.input.write('\x12');try{await wait(()=>ui.frame().includes(bakeryQuestions[0]!.question))}catch(error){console.error('RETRY STATE',JSON.stringify({frame:ui.frame(),snapshot:ui.session.snapshot,pending:ui.session.pending,operations,requests,history:ui.historySearches()}));throw error}expect(requests).toBe(1);expect(operations).toHaveLength(2);expect(operations[0]).toBe(operations[1])
 }finally{ui.close()}
})

test('a zero-gap model result automatically proceeds to agent count without filler questions',async()=>{
 let requests=0;const ui=await open(false,false,false,100,40,true,uiStore(),async()=>{requests++;return {questions:[]}})
 try{await reachPersonalization(ui);ui.input.write('\r');await wait(()=>ui.frame().includes('How many agents would you like?'));expect(requests).toBe(1);expect(JSON.parse(ui.session.snapshot!.clarification!).questions).toEqual([]);expect(ui.session.snapshot!.step).toBe(5)}finally{ui.close()}
})

test('New chat creates a native session without inheriting the current project hold',async()=>{
  setIntakeWorkHold('A saved project is stopped.','native-ui-fixture')
  config={...config,amirahcoActiveIntakeId:'11111111-1111-4111-8111-111111111111'}
  const ui=await open()
  try{
    await wait(()=>ui.frame().includes('New chat'))
    for(let i=0;i<4;i++){ui.input.write('\x1b[B');await Bun.sleep(35)}
    ui.input.write('\r');await wait(()=>ui.done())
    expect(ui.completion().options?.shouldQuery).toBe(false)
    expect(ui.completion().options?.submitNextInput).toBe(true)
    expect(ui.next()).toBe('/new')
    expect(intakeWorkHoldReason('fresh-chat-session')).toBeUndefined()
    expect(intakeWorkHoldReason('native-ui-fixture')).toContain('saved project')
    expect(await ui.storage.list()).toHaveLength(0)
    expect(Object.keys(ui.state().tasks)).toHaveLength(0)
  }finally{setIntakeWorkHold(undefined,'native-ui-fixture');ui.close()}
})

const uiPrd=()=>({title:'Bakery plan',summary:'A private menu for phone users',requirements:[{key:'R1',outcome:'Show a readable menu',scope:'required',priority:'high',exclusions:['No payments'],openQuestions:[],sourceFields:['needs'],criteria:[{key:'C1',description:'Owner reads the menu on a phone',method:'owner_review',blocking:true}]}],assumptions:[],openQuestions:[]})
async function savedPrdUI(requester:any,recoveredChange?:string,confirmDefault=false,configure?:(store:IntakeStore)=>void,messages:Message[]=[],columns=100,rows=40){
  const storage=uiStore(),id='11111111-1111-4111-8111-111111111111'
  await storage.save({projectId:id,operationId:'22222222-2222-4222-8222-222222222222',sessionId:'ui-only-source',type:'save',expectedSequence:0,answers:{idea:'Bakery plan',needs:'No payments',success:'Readable on a phone',helpers:'1'},step:6,phase:'context_ready',create:true})
  const originalSave=storage.save.bind(storage)
  storage.save=async input=>{
    const previous=await storage.read(input.projectId).catch(()=>undefined),result=await originalSave(input)
    Object.assign(result,{prd:previous?.prd,prdRequest:previous?.prdRequest});return result
  }
  // Presentation fixture only. Real constraints/links/SQLite recovery are tested under Node.
  storage.prd=async request=>{
    const value=await storage.read(request.projectId)
    if(request.type==='prd_request')value.prdRequest={requestId:request.requestId,status:'requested',changeRequest:request.changeRequest||'',sourceDigest:'fixture'}
    else if(request.type==='prd_failed')value.prdRequest!.failure=request.failure
    else if(request.type==='prd_candidate'){
      value.prd={revision:(value.prd?.revision||0)+1,commitSequence:1,content:request.draft!,sourceDigest:'fixture',meaningHash:'a'.repeat(64),approved:false,stale:false,projectionPending:false,file:'/ui-only/PRD.md',activationCount:0,records:[]}
      value.prdRequest!.status='done'
    }else if(request.type==='prd_approve')value.prd!.approved=true
    return value
  }
  if(recoveredChange!==undefined)(await storage.read(id)).prdRequest={requestId:'33333333-3333-4333-8333-333333333333',status:'requested',sourceDigest:'fixture',changeRequest:recoveredChange}
  configure?.(storage)
  const ui=await open(false,false,false,columns,rows,false,storage,undefined,requester,messages)
  await wait(()=>ui.frame().includes('New project'));ui.input.write('\x1b[B');await Bun.sleep(30);ui.input.write('\r')
  await wait(()=>ui.frame().includes('Open a saved intake'));ui.input.write('\r')
  await wait(()=>ui.frame().includes('Continue saved intake'));ui.input.write('\r')
  if(recoveredChange!==undefined)return {ui,storage,id}
  await wait(()=>ui.frame().includes('Review your project context'))
  if(!confirmDefault)for(let i=0;i<4;i++){ui.input.write('\x1b[B');await Bun.sleep(30)}
  ui.input.write('\r')
  return {ui,storage,id}
}

for(const [columns,rows] of [[80,24],[100,26],[110,32]])test(`the saved draft and all five available actions fit at ${columns}x${rows}`,async()=>{
  const {ui}=await savedPrdUI(async()=>uiPrd(),undefined,true,undefined,[],columns,rows)
  try{
    await wait(()=>ui.frame().includes('Review PRD · revision 1'))
    for(const label of ['PRD actions','Approve this PRD','Request changes','Generate a new draft','Back to home','Back to saved context','Saved locally','Enter select']){
      expect(ui.frame(),label).toContain(label)
    }
    expect(ui.stylesFor('Saved locally')).toContain(color('success','dark')('X').split('X')[0]!)
  }finally{ui.close()}
})

for(const [columns,rows] of [[100,30],[80,24],[140,40]])test(`PRD questions focus an available action and remain readable at ${columns}x${rows}`,async()=>{
  let calls=0
  const {ui,storage,id}=await savedPrdUI(async()=>{
    calls++;return {...uiPrd(),openQuestions:['What bakery name should the page show?','Should the mock form show a success message?']}
  },undefined,false,undefined,[],columns,rows)
  try{
    await wait(()=>ui.frame().includes('Review PRD · revision 1'))
    expect(ui.frame()).toContain('What bakery name should the page show?')
    expect(ui.frame()).toContain('Should the mock form show a success message?')
    expect(ui.frame()).toMatch(/[›❯>]\s+Request changes/)
    const successColor=color('success','dark')('X').split('X')[0]!
    expect(successColor.length).toBeGreaterThan(0)
    expect(ui.stylesFor('Review PRD')).toContain(successColor)
    expect(ui.stylesFor('Request changes',true)).toContain(successColor)
    ui.input.write('\x1b[6~');await Bun.sleep(35)
    expect(ui.frame()).not.toContain('Questions to answer before approval')
    ui.input.write('\x1b[5~');await Bun.sleep(35)
    expect(ui.frame()).toContain('Questions to answer before approval')
    ui.input.write('\r');await wait(()=>ui.frame().includes('What should change?'))
    expect(calls).toBe(1)
    expect((await storage.read(id)).prd?.approved).toBe(false)
    expect((await storage.read(id)).activation).toBeUndefined()
    expect(ui.deliveries()).toBe(0)
    ui.input.write('\x1b');await wait(()=>ui.frame().includes('PRD actions'))
    ui.input.write('\x1b[A');await Bun.sleep(35)
    expect(ui.frame()).toMatch(/[›❯>]\s+Back to saved context/)
  }finally{ui.close()}
})
function uiActivation(input:Parameters<IntakeStore['activate']>[0],session:()=>string):NonNullable<IntakeSnapshot['activation']>{
  return {
    activationId:input.operationId,revision:1,commitSequence:input.expectedSequence+1,
    planRevision:input.expectedPlanRevision,meaningHash:input.reviewedMeaningHash,
    selectedTotal:input.selectedTotal,workspaceRoot:input.workspaceRoot,get nativeSessionId(){return session()},
    capabilityProfileDigest:input.capabilityProfileDigest,contextPacketId:'fixture',
    contextPacketRevision:1,contextDigest:'a'.repeat(64),status:'activated',
  }
}

test('Escape while Build is saving leaves the activation intact without a late handoff',async()=>{
  const {ui,storage,id}=await savedPrdUI(async()=>uiPrd(),undefined,true)
  try{
    await wait(()=>ui.frame().includes('Review PRD · revision 1'))
    await chooseOption(ui,'Approve this PRD')
    await wait(()=>ui.frame().includes('PRD approved — ready to Build'))
    let finish:(()=>void)|undefined, readbacks=0
    storage.activate=async input=>{
      const saved=await storage.read(input.projectId)
      await new Promise<void>(resolve=>{finish=resolve})
      saved.activation=uiActivation(input,()=>{readbacks++;return input.nativeSessionId})
      return saved
    }
    await chooseOption(ui,'Build this project')
    await wait(()=>Boolean(finish))
    ui.input.write('\x1b')
    await wait(()=>ui.frame().includes('Review your project context'))
    finish!()
    await wait(()=>ui.frame().includes('Saved locally')&&!ui.frame().includes('Saving locally'))
    expect((await storage.read(id)).activation?.status).toBe('activated')
    expect(readbacks).toBe(0)
    expect(ui.deliveries()).toBe(0)
  }finally{ui.close()}
})

test('Build holds another native session without issuing a continuation',async()=>{
  const {ui,storage}=await savedPrdUI(async()=>uiPrd(),undefined,true)
  try{
    await wait(()=>ui.frame().includes('Review PRD · revision 1'))
    await chooseOption(ui,'Approve this PRD')
    await wait(()=>ui.frame().includes('PRD approved — ready to Build'))
    storage.activate=async input=>({...await storage.read(input.projectId),activation:uiActivation(input,()=>'other-session')})
    await chooseOption(ui,'Build this project')
    await wait(()=>ui.frame().includes('another session'))
    expect(ui.deliveries()).toBe(0)
    expect(ui.done()).toBe(false)
  }finally{ui.close()}
})

test('saved intake creates a PRD in native review; approval and revision never start work',async()=>{
  let calls=0
  const {ui,storage,id}=await savedPrdUI(async(_snapshot:any,change:string)=>{calls++;const draft=uiPrd();if(change)draft.summary='Menu and hours after owner change';return draft})
  try{
    await wait(()=>ui.frame().includes('Review PRD · revision 1'))
    expect(ui.frame()).toContain('Approve this PRD');expect(ui.done()).toBe(false);expect(calls).toBe(1)
    // Build precedes approval and is disabled until this revision is approved.
    await chooseOption(ui,'Approve this PRD');await wait(()=>ui.frame().includes('PRD approved — ready to Build'))
    expect((await storage.read(id)).prd?.approved).toBe(true)
    expect(ui.done()).toBe(false);expect(ui.next()).toBe('');expect(Object.keys(ui.state().tasks)).toHaveLength(0)
    await chooseOption(ui,'Request changes')
    await wait(()=>ui.frame().includes('What should change?'));ui.input.write('Also show hours');ui.input.write('\r')
    await wait(()=>ui.frame().includes('Review PRD · revision 2'))
    expect(calls).toBe(2);expect((await storage.read(id)).prd?.approved).toBe(false)
  }finally{ui.close()}
})
test('Stop aborts pending PRD generation and discards late output',async()=>{
  let calls=0,finish!:(value:any)=>void,signal:AbortSignal|undefined
  const {ui,storage,id}=await savedPrdUI(async(_snapshot:any,_change:string,active:AbortSignal)=>{calls++;signal=active;return new Promise(resolve=>{finish=resolve})})
  try{
    await wait(()=>Boolean(signal))
    expect(ui.frame()).not.toMatch(/[›❯>]\s+(?:Build this project|Approve this PRD|Request changes|Create PRD for review|Generate a new draft)/)
    ui.input.write('\r\x1b[B\r');await Bun.sleep(35);expect(calls).toBe(1)
    ui.input.write('\x11')
    await wait(()=>ui.frame().includes('Saved intake is stopped'))
    expect(signal!.aborted).toBe(true);finish(uiPrd());await Bun.sleep(70)
    expect((await storage.read(id)).prd).toBeUndefined();expect((await storage.read(id)).stopped).toBe(true)
    expect(ui.done()).toBe(false)
  }finally{ui.close()}
})

test('a draft citing absent input offers a new request instead of a local save loop',async()=>{
  const {ui}=await savedPrdUI(async()=>{
    const draft=uiPrd()
    draft.requirements[0]!.sourceFields=['notes']
    return draft
  },undefined,true)
  try{
    await wait(()=>ui.frame().includes('invalid format'))
    expect(ui.session.pending).toBeUndefined()
    expect(ui.frame()).toContain('Generate a new draft')
    expect(ui.frame()).not.toContain('retry original save')
    await chooseOption(ui,'Back to home')
    await wait(()=>ui.frame().includes('Open saved project'))
  }finally{ui.close()}
})

test('stale review writes offer a way home without replaying the rejected operation',async()=>{
  let attempts=0
  const {ui}=await savedPrdUI(async()=>uiPrd(),undefined,true,store=>{
    const prd=store.prd.bind(store)
    store.prd=async input=>{
      if(input.type==='prd_candidate'){attempts++;throw new IntakeStorageError('STALE_PRD','stale')}
      return prd(input)
    }
  })
  try{
    await wait(()=>ui.frame().includes('The saved project changed'))
    expect(ui.frame()).not.toContain('retry original save')
    ui.input.write('\x12');await Bun.sleep(40)
    expect(attempts).toBe(1)
    await chooseOption(ui,'Back to home')
    await wait(()=>ui.frame().includes('Open saved project'))
  }finally{ui.close()}
})

test('a failed change and unresolved questions stay distinct after reopening at 80 columns',async()=>{
  const changes:string[]=[]
  const requester=async(_:unknown,change:string)=>{
    changes.push(change)
    if(changes.length===2)throw new Error('429 tester_allowance_exhausted private-provider-body')
    return changes.length===1?{...uiPrd(),openQuestions:['Which name?','Which hours?']}:uiPrd()
  }
  const {ui,storage,id}=await savedPrdUI(requester,undefined,true,undefined,[],80,24)
  try{
    await wait(()=>ui.frame().includes('Which hours?'))
    await chooseOption(ui,'Request changes')
    await wait(()=>ui.frame().includes('What should change?'))
    ui.input.write('Oak Bakery, 9 to 5');await Bun.sleep(40);ui.input.write('\r')
    await wait(()=>ui.session.snapshot?.prdRequest?.failure==='allowance'&&ui.frame().includes('cannot cover'))
    expect(ui.frame()).not.toContain('private-provider-body')
  }finally{ui.close()}
  const reopened=await open(false,false,false,80,24,true,storage,undefined,requester,[],'--project '+id)
  try{
    await wait(()=>reopened.frame().includes('cannot cover'))
    const frame=reopened.frame()
    expect(frame).toContain('Approval needs 2 more answers')
    expect(frame).toContain('Which hours?')
    for(const [label,role] of [
      ['cannot cover','error'],['A draft request is unfinished','warning'],
      ['Approval needs','warning'],['Questions to answer','warning'],
      ['No automatic retry','suggestion'],['Saved locally','success'],
      ['Which hours?','text'],['Request changes','success'],
    ] as const){
      const code=color(role,'dark')('X').split('X')[0]!
      expect(code.length).toBeGreaterThan(0)
      expect(reopened.stylesFor(label,label==='Request changes'),label).toContain(code)
    }
    expect(frame).toMatch(/[›❯>]\s+Request changes/)
    expect(frame).not.toContain('Approve this PRD')
    expect(frame).not.toContain('Build this project')
    expect(frame).not.toContain('private-provider-body')
    expect(changes).toEqual(['','Oak Bakery, 9 to 5'])
    await chooseOption(reopened,'Generate a new draft')
    await wait(()=>reopened.frame().includes('Review PRD · revision 2'))
    expect(reopened.stylesFor('Review PRD')).toContain(color('success','dark')('X').split('X')[0]!)
    expect(reopened.stylesFor('Bakery plan')).toContain(color('suggestion','dark')('X').split('X')[0]!)
    expect(reopened.stylesFor('Review and approve')).toContain(color('suggestion','dark')('X').split('X')[0]!)
    expect(changes).toEqual(['','Oak Bakery, 9 to 5','Oak Bakery, 9 to 5'])
    expect(reopened.frame()).not.toContain('cannot cover')
    expect(reopened.deliveries()).toBe(0)
  }finally{reopened.close()}
})

test('reopened unfinished PRD request requires explicit generation and preserves saved owner change',async()=>{
  const changes:string[]=[]
  const {ui,storage,id}=await savedPrdUI(async(_snapshot:any,change:string)=>{changes.push(change);return uiPrd()},'Also show hours')
  try{
    await wait(()=>ui.frame().includes('A draft request is unfinished'));expect(changes).toEqual([])
    expect(ui.frame()).toContain('cause is unknown')
    expect(ui.stylesFor('cause is unknown')).toContain(color('warning','dark')('X').split('X')[0]!)
    expect(ui.frame()).toContain('No automatic retry')
    await chooseOption(ui,'Generate a new draft')
    await wait(()=>ui.frame().includes('Review PRD · revision 1'))
    expect(changes).toEqual(['Also show hours']);expect((await storage.read(id)).prdRequest?.changeRequest).toBe('Also show hours');expect(ui.done()).toBe(false)
  }finally{ui.close()}
})

async function discussContext(ui:Awaited<ReturnType<typeof open>>){for(let i=0;i<5;i++){ui.input.write('\x1b[B');await Bun.sleep(20)}ui.input.write('\r')}

test('confirming saved context automatically drafts once and opens review without a chat go',async()=>{
 let calls=0,seen:any
 const {ui,storage,id}=await savedPrdUI(async(snapshot:any)=>{calls++;seen=snapshot;return uiPrd()},undefined,true)
 try{
  await wait(()=>ui.frame().includes('Review PRD · revision 1'))
  expect(calls).toBe(1);expect(seen.answers.needs).toBe('No payments')
  expect((await storage.read(id)).phase).toBe('context_ready')
  expect((await storage.read(id)).prd?.approved).toBe(false)
  expect(ui.done()).toBe(false);expect(ui.deliveries()).toBe(0);expect(Object.keys(ui.state().tasks)).toHaveLength(0)
 }finally{ui.close()}
})

test('failed context confirmation save drafts only after exact save retry',async()=>{
 let calls=0;const operations:string[]=[]
 const {ui,id,storage}=await savedPrdUI(async()=>{calls++;return uiPrd()},undefined,true,store=>{
  const save=store.save.bind(store)
  store.save=async input=>{if(input.type==='save'&&input.phase==='context_ready'){operations.push(input.operationId);if(operations.length===1)throw Error('Confirmation save unavailable')}return save(input)}
 })
 try{
  await wait(()=>ui.frame().includes('Confirmation save unavailable'));expect(calls).toBe(0)
  ui.input.write('\x12');await wait(()=>ui.frame().includes('Review PRD · revision 1'))
  expect(calls).toBe(1);expect(operations).toHaveLength(2);expect(operations[0]).toBe(operations[1]);expect((await storage.read(id)).prd?.approved).toBe(false)
 }finally{ui.close()}
})

test('Stop while confirmation saves prevents automatic drafting',async()=>{
 let calls=0,release!:()=>void;const blocked=new Promise<void>(resolve=>{release=resolve})
 const {ui}=await savedPrdUI(async()=>{calls++;return uiPrd()},undefined,true,store=>{
  const save=store.save.bind(store);store.save=async input=>{if(input.type==='save'&&input.phase==='context_ready')await blocked;return save(input)}
 })
 try{await wait(()=>ui.frame().includes('Saving locally'));ui.input.write('\x11');await wait(()=>ui.session.isStopped);release();await wait(()=>ui.frame().includes('Saved intake is stopped'));expect(calls).toBe(0)}finally{release();ui.close()}
})

test('confirmed matching-session answers are saved and included in the automatic PRD request',async()=>{
 const initial={idea:'Bakery plan',needs:'No payments',success:'Readable on a phone',helpers:'1'}
 const messages=[{type:'user',isMeta:true,message:{content:'AMIRAHCO project context — confirmed by the user for the lead conversation.\n\nUser-provided project data:'+JSON.stringify(projectContext(initial))}},{type:'assistant',message:{content:[{type:'tool_use',name:'AskUserQuestion',id:'context-question'}]}},{type:'user',message:{content:[{type:'tool_result',tool_use_id:'context-question',content:'Owner answered'}]},toolUseResult:{questions:[{question:'What should ordering do?'}],answers:{'What should ordering do?':'Just a mockup, no payments'}}}] as Message[]
 let seen:any
 let sent:string|undefined='unverified'
 const {ui,id,storage}=await savedPrdUI(async snapshot=>{seen=snapshot;return uiPrd()},undefined,true,store=>{
  const read=store.read.bind(store),save=store.save.bind(store)
  const earlier=JSON.stringify({version:1,inputHash:clarificationInputHash(initial),status:'skipped',attempts:0,questions:[],responses:{}})
  store.read=async id=>{const value=await read(id);value.clarification??=earlier;return value}
  store.save=async input=>{if(input.type==='save')sent=input.clarification;return save(input)}
 },messages)
 try{await wait(()=>ui.frame().includes('Review PRD · revision 1'));expect(sent).toBeUndefined();expect(seen.answers.notes).toContain('Just a mockup, no payments');expect((await storage.read(id)).answers.notes).toContain('What should ordering do?');expect(ui.deliveries()).toBe(0)}finally{ui.close()}
})
