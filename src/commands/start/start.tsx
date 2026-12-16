import {TesterAccessSetup} from '../../components/TesterAccessSetup.js'
import React,{createContext,useContext,useEffect,useRef,useState} from 'react'
import {randomUUID} from 'node:crypto'
import {clarificationInputHash,clarificationPrompt,currentClarification,parseClarification,clarificationState,type ClarificationState,type PersonalizedRequester} from './clarification.js'
import {requestPersonalizedQuestions} from './personalizedQuestions.js'
import {sessionContextNotes} from './sessionContextNotes.js'
import type {Message} from '../../types/message.js'
import {QuestionLoading} from './QuestionLoading.js'
import {classifyFailure,failureMessage} from './clarification.js'
import {requestPrd} from './prd.js'
import {parseDraftReply,prdPrompt,type PrdRequester} from './prdContract.js'
import {Box,Text,useInput} from '../../ink.js'
import {Select} from '../../components/CustomSelect/index.js'
import TextInput from '../../components/TextInput.js'
import {WizardProvider,useWizard} from '../../components/wizard/index.js'
import {useTerminalSize} from '../../hooks/useTerminalSize.js'
import type {LocalJSXCommandOnDone} from '../../types/command.js'
import ScrollBox,{type ScrollBoxHandle} from '../../ink/components/ScrollBox.js'
import {ScrollKeybindingHandler} from '../../components/ScrollKeybindingHandler.js'
import {useSetAppState} from '../../state/AppState.js'
import {exitTeammateView} from '../../state/teammateViewHelpers.js'
import {approvedBuildAutonomy,buildHandoffHold,completeProjectContext,contextSummary,projectContext,projectContextError,recommendAgents} from './projectContext.js'
import {getGlobalConfig,saveGlobalConfig} from '../../utils/config.js'
import {getSessionId} from '../../bootstrap/state.js'
import reconciler from '../../ink/reconciler.js'
import {useRegisterKeybindingContext} from '../../keybindings/KeybindingContext.js'
import {useKeybindings} from '../../keybindings/useKeybinding.js'
import {useShortcutDisplay} from '../../keybindings/useShortcutDisplay.js'
import {IntakeStorageError,IntakeStore,NativeIntakeSession,intakeStateRoot,intakeAnswers,setIntakeWorkHold,type IntakeSnapshot} from '../../services/projectRecords/intakeStore.js'
import {starterCapabilityProfileDigest} from '../../services/projectRecords/integrationContract.js'
import {admitFoundry,bindFoundryActivation,checkCoordinationStop} from '../../services/projectRecords/foundryBridge.js'
import {getBundledWorkflowPaths} from '../../services/projectRecords/workflowPaths.js'
import {resolveWorkflowPython,runtimeCommand} from '../../services/projectRecords/workflowRuntime.js'

const Done=createContext<LocalJSXCommandOnDone>(()=>{})
const ContextMessages=createContext<readonly Message[]>([])
const STEP={access:14,home:0,idea:1,needs:2,success:3,notes:4,helpers:5,review:6,edit:7,name:8,folder:9,projects:10,recovery:11,clarification:12,prd:13}
type SessionUI={session:NativeIntakeSession;busy:boolean;error:string;status:string;permissionMode:string;model:string;requester:PersonalizedRequester;prdRequester:PrdRequester;abortAI:{current:AbortController|null};receivedStop:()=>void;run:(work:()=>Promise<IntakeSnapshot>,after:()=>void)=>Promise<void>;retry?:()=>void;reset:()=>void}
const Session=createContext<SessionUI>(null!)
function answers(data:Record<string,unknown>){return intakeAnswers.parse(Object.fromEntries(['idea','needs','success','notes','helpers','name','folder'].filter(key=>data[key]!==undefined).map(key=>[key,data[key]])))}
function DraftStatus(){
  const state=useContext(Session),wizard=useWizard()
  useRegisterKeybindingContext('Intake',true)
  const stopKey=useShortcutDisplay('intake:stop','Intake','Ctrl+Q')
  const retryKey=useShortcutDisplay('intake:retry','Intake','Ctrl+R')
  useKeybindings({
    'intake:stop':()=>{
      if(!state.session.started)return
      state.abortAI.current?.abort()
      state.receivedStop()
      // Stop does not pretend that the current unsubmitted field was saved.
      void state.run(()=>state.session.stop(state.session.snapshot?.answers||{},state.session.snapshot?.step||1),()=>wizard.goToStep(STEP.recovery))
    },
    'intake:retry':()=>{if(state.error&&!state.busy)state.retry?.()},
  },{context:'Intake'})
  return <Box flexDirection="column">
    {state.status&&<Text color={state.session.isStopped||state.error?'warning':'success'}>{state.status}</Text>}
    {state.error&&<Text bold color="error">{state.error}{state.retry&&` · ${retryKey} retry original save`}</Text>}
    <Text color={state.busy?'suggestion':'inactive'}>{state.busy?'Saving locally… Stop remains available.':`${stopKey} stop · Enter ${wizard.currentStepIndex===STEP.prd?'select':'saves answers'}`}</Text>
  </Box>
}
function Guide({onDone,provided,requester,prdRequester,permissionMode,model,resumeTarget,chooseProject}:{onDone:LocalJSXCommandOnDone;provided?:NativeIntakeSession;requester:PersonalizedRequester;prdRequester:PrdRequester;permissionMode:string;model:string;resumeTarget?:string;chooseProject?:boolean}){
  const abortAI=useRef<AbortController|null>(null)
  const [session]=useState(()=>{
    return provided||new NativeIntakeSession(new IntakeStore(intakeStateRoot()),getSessionId())
  })
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('')
  const retryWork=useRef<(()=>Promise<void>)|null>(null)
  const run=async(work:()=>Promise<IntakeSnapshot>,after:()=>void)=>{
    setBusy(true);setError('');retryWork.current=null
    try{
      const saved=await work()
      let shortcut=true
      try{saveGlobalConfig(previous=>({...previous,amirahcoActiveIntakeId:saved.projectId}));shortcut=getGlobalConfig().amirahcoActiveIntakeId===saved.projectId}catch{shortcut=false}
      const control=saved.stopped?' · STOPPED (saved)':session.hasExplicitStop?' · Stop received; capture pending':''
      setStatus(`Saved locally · revision ${saved.sequence}${control}${shortcut?'':' · Reopen with Open saved project; home shortcut unavailable'}`)
      if(saved.projectionPending||saved.prd?.projectionPending){retryWork.current=()=>run(()=>session.repair(),after);setError('Records saved; the readable document is awaiting repair. Original files are preserved.');return}
      // Native keyboard handlers must commit with the step after an async save.
      reconciler.flushSyncFromReconciler(()=>{setBusy(false);after()})
    }catch(failure){
      const stale=failure instanceof IntakeStorageError&&['STALE','STALE_PRD','STALE_CONTEXT','CONFLICT','PRD_REQUEST'].includes(failure.code)
      if(!stale)retryWork.current=()=>run(()=>session.pending?session.retry():work(),after)
      const message=stale?'The saved project changed. Copy any unsaved text, then reopen it from Open saved project.'
        :failure instanceof Error?failure.message:'Save unavailable. Current input remains unsaved.'
      reconciler.flushSyncFromReconciler(()=>{setStatus('');setError(message);setBusy(false)})
    }finally{setBusy(false)}
  }
  useEffect(()=>()=>{abortAI.current?.abort();void session.store.close()},[session])
  return <Session.Provider value={{session,busy,error,status,permissionMode,model,requester,prdRequester,abortAI,receivedStop:()=>setStatus('Stop received · capture pending; not yet saved'),run,retry:retryWork.current??undefined,reset:()=>{abortAI.current?.abort();session.newDraft();setStatus('');setError('')}}}><Done.Provider value={onDone}><WizardProvider steps={STEPS} initialData={{...(resumeTarget?{resumeProjectId:resumeTarget}:{}),...(chooseProject?{chooseSavedProject:true}:{})}} onComplete={()=>onDone()} onCancel={()=>onDone()} title="AMIRAHCO CLI" showStepCounter={false}/></Done.Provider></Session.Provider>
}
function Options({title,help,helpColor="suggestion",options,select,back,visibleOptionCount=5}:{title:string;help?:string;helpColor?:'success'|'suggestion'|'warning'|'error';options:{value:string;label:string;description?:string;disabled?:boolean}[];select:(value:string)=>void;back?:()=>void;visibleOptionCount?:number}){
  const wizard=useWizard()
  const available=options.filter(option=>!option.disabled)
  const [selection,setFocused]=useState(()=>available[0]?.value)
  const focused=available.some(option=>option.value===selection)?selection:available[0]?.value
  useInput((input,key,event)=>{
    const move=key.downArrow||(key.ctrl&&input==='n')||input==='j'?1:key.upArrow||(key.ctrl&&input==='p')||input==='k'?-1:0
    if(move){
      if(available.length){
        setFocused(currentValue=>{
          const current=Math.max(0,available.findIndex(option=>option.value===currentValue))
          return available[(current+move+available.length)%available.length]?.value
        })
      }
      event.stopImmediatePropagation();return
    }
    if(key.return){if(focused)select(focused);event.stopImmediatePropagation();return}
    if(key.escape){(back||wizard.goBack)();event.stopImmediatePropagation()}
  })
  return <Box flexDirection="column"><Text bold color="brand">{title}</Text>{help&&<Text color={helpColor}>{help}</Text>}<Select key={focused} options={options.map(option=>({...option,color:option.value===focused?'success':'text'}))} defaultFocusValue={focused} visibleOptionCount={visibleOptionCount} hideIndexes={true} inlineDescriptions={true} isDisabled={available.length===0} isNavigationDisabled={true}/><Text dimColor>↑/↓ choose · Enter select · Esc back</Text></Box>
}
function Home(){
  const wizard=useWizard();const done=useContext(Done);const [notice]=useState('');const state=useContext(Session)
  useEffect(()=>{
    const id=wizard.wizardData.resumeProjectId
    if(wizard.wizardData.chooseSavedProject){wizard.updateWizardData({chooseSavedProject:false});wizard.goToStep(STEP.projects);return}
    if(typeof id!=='string')return
    wizard.updateWizardData({resumeProjectId:undefined})
    void state.run(async()=>{
      const saved=await state.session.open(id)
      return saved.stopped||state.session.hasExplicitStop||saved.projectionPending||saved.recoveryError?saved:state.session.resume()
    },()=>{
      const saved=state.session.snapshot!
      wizard.setWizardData({...saved.answers,clarification:saved.clarification,editing:false})
      wizard.goToStep(saved.stopped||state.session.isStopped?STEP.recovery:resumeStep(saved))
    })
  },[])

  return <Options title="What would you like to do?" visibleOptionCount={6} helpColor={wizard.wizardData.testerConnected?'success':'suggestion'} help={wizard.wizardData.testerConnected?'Tester key saved. Choose a chat or project.':notice||'Start something new or reopen saved work.'} options={[{value:'new',label:'New project',description:'Guided setup, PRD, and project work'},{value:'open',label:'Open saved project',description:'Continue setup or PRD review'},{value:'history',label:'Session history',description:'Reopen a previous chat or project'},{value:'settings',label:'Settings',description:'Models, permissions, and preferences'},{value:'chat',label:'New chat',description:'Start chatting immediately'},{value:'api',label:'Add API key',description:'Set up or change your AI access'}]} select={value=>{
    if(state.busy)return
    if(value==='new'){state.reset();wizard.setWizardData({editing:false});wizard.goToStep(STEP.idea)}
    else if(value==='open')wizard.goToStep(STEP.projects)
    else if(value==='chat')done(undefined,{nextInput:'/new',submitNextInput:true,shouldQuery:false})
    else if(value==='settings')done(undefined,{nextInput:'/config',submitNextInput:true})
    else if(value==='api')wizard.goToStep(STEP.access)
    else done(undefined,{nextInput:'/resume --all',submitNextInput:true})
  }}/>
}
function Answer({name,title,help,optional=false}:{name:string;title:string;help:string;optional?:boolean}){
  const wizard=useWizard();const {columns}=useTerminalSize();const state=useContext(Session)
  const value=String(wizard.wizardData[name]??'');const [cursor,setCursor]=useState(value.length);const [error,setError]=useState('')
  useInput((_,key,event)=>{if(key.escape){wizard.goBack();event.stopImmediatePropagation()}})
  return <Box flexDirection="column"><Text bold color="brand">{title}</Text><Text color="suggestion">{help}</Text><Box borderStyle="round" paddingX={1} borderColor="success"><TextInput key={name} value={value} onChange={text=>wizard.updateWizardData({[name]:text})} cursorOffset={cursor} onChangeCursorOffset={setCursor} columns={Math.max(10,columns-8)} maxVisibleLines={2} multiline={true} focus={true} showCursor={true} disableEscapeDoublePress={true} onSubmit={text=>{
    if(state.busy)return
    const answer=text.trim();if(!answer&&!optional){setError('Please add an answer, or press Esc to go back.');return}
    if(name==='helpers'&&(!/^[1-9]\d*$/.test(answer)||!Number.isSafeInteger(Number(answer)))){setError('Enter a whole number starting at one.');return}
    const updates:Record<string,unknown>={[name]:name==='helpers'?answer:text}
    wizard.updateWizardData(updates)
    const next=wizard.wizardData.editing?STEP.review:name==='notes'?STEP.clarification:wizard.currentStepIndex+1
    void state.run(()=>state.session.save(answers({...wizard.wizardData,...updates}),next,next===STEP.review?'review':'intake'),()=>{if(state.session.isStopped||state.session.snapshot?.stopped)wizard.goToStep(STEP.recovery);else wizard.goToStep(next)})
  }}/></Box>{error&&<Text color="error">{error}</Text>}<Text dimColor>Enter continue · Shift+Enter new line · Esc back</Text></Box>
}
function Idea(){return <Answer name="idea" title="What would you like to make?" help="For example: a bakery website or budget tracker. These answers become context for your lead agent."/>}
function Name(){const wizard=useWizard();return <Answer name="name" title="Project name" help={`Suggested: ${projectContext(wizard.wizardData).name}. Leave blank to keep the suggestion.`} optional={true}/>}
function Folder(){const wizard=useWizard();return <Answer name="folder" title="Planned project folder" help={`Suggested: ${projectContext(wizard.wizardData).plannedFolder}. No folder is created. Leave blank to keep it.`} optional={true}/>}
function Helpers(){
  const wizard=useWizard();const [custom,setCustom]=useState(false);const state=useContext(Session)
  const suggestion=recommendAgents(wizard.wizardData)
  if(custom)return <Answer name="helpers" title="How many agents?" help="Enter a whole number starting at one, including the lead. The team starts later."/>
  const counts=[suggestion.count,...[1,2,3].filter(count=>count!==suggestion.count)]
  return <Options title="How many agents would you like?" help={`${suggestion.reason} Total includes the lead. You choose; the team starts later.`} options={counts.map((count,index)=>({value:String(count),label:`${count} ${count===1?'agent':'agents'}${index===0?' (Recommended)':''}`})).concat([{value:'custom',label:'Choose another number'}])} select={value=>{if(state.busy)return;if(value==='custom')setCustom(true);else{wizard.updateWizardData({helpers:value});void state.run(()=>state.session.save(answers({...wizard.wizardData,helpers:value}),STEP.review,'review'),()=>wizard.goToStep((state.session.isStopped||state.session.snapshot?.stopped)?STEP.recovery:STEP.review))}}}/>
}
function Needs(){return <Answer name="needs" title="What should it do?" help="Describe the important features, constraints, and anything it should avoid."/>}
function Success(){return <Answer name="success" title="What would a successful result look like?" help="What should you be able to do when it is finished?"/>}
function Notes(){return <Answer name="notes" title="Any documents or notes?" help="Optional. Mentioned files stay unopened. Next: a few personalized questions or review without AI." optional={true}/>}
function Review(){
  const wizard=useWizard();const done=useContext(Done);const data=wizard.wizardData
  const setAppState=useSetAppState()
  const scroll=useRef<ScrollBoxHandle>(null)
  const submitted=useRef(false)
  const state=useContext(Session)
  const messages=useContext(ContextMessages)
  const reviewed={...data,notes:state.session.snapshot?sessionContextNotes(messages,{...state.session.snapshot,answers:{...state.session.snapshot.answers,notes:String(data.notes??state.session.snapshot.answers.notes??'')}},state.session.sessionId):data.notes}
  const error=projectContextError(reviewed)
  const clarification=currentClarification(reviewed)&&typeof data.clarification==='string'?data.clarification:undefined
  const saveContext=()=>state.session.save(answers(reviewed),STEP.review,'context_ready',clarification)
  return <Box flexDirection="column"><Text bold color="brand">Review your project context</Text><ScrollKeybindingHandler scrollRef={scroll} isActive={true}/><ScrollBox ref={scroll} height={3} flexDirection="column">
    {contextSummary(reviewed).map(([label,value],index)=>
      <Text key={index} color="text"><Text bold color="suggestion">{label}</Text> {value}</Text>
    )}
  </ScrollBox><Text color={error?'error':'suggestion'}>{error||'Confirm these answers to save them and automatically draft a PRD for review. Building comes later.'}</Text><Options title="Next" options={[{value:'use',label:'Confirm context and draft PRD',disabled:Boolean(error)},{value:'edit',label:'Edit answers or project details'},{value:'save',label:'Save context only',disabled:Boolean(error)},{value:'home',label:'Back to home'},{value:'prd',label:'Create or review PRD',disabled:Boolean(error)},{value:'discuss',label:'Continue context with AI',description:'Discuss more before confirming'}]} select={value=>{
      if(state.busy)return
    if(value==='edit')wizard.goToStep(STEP.edit)
    else if(value==='home')wizard.goToStep(STEP.home)
    else if((value==='prd'||value==='use')&&!error){void state.run(saveContext,()=>{if(state.session.isStopped){wizard.goToStep(STEP.recovery);return}wizard.updateWizardData({notes:reviewed.notes,generatePrd:state.session.snapshot?.prdRequest?.status!=='requested'&&(!state.session.snapshot?.prd||Boolean(state.session.snapshot.prd.stale))});wizard.goToStep(STEP.prd)})}
    else if(!error&&!submitted.current){void state.run(saveContext,()=>{if(state.session.isStopped||state.session.snapshot?.stopped){wizard.goToStep(STEP.recovery);return}submitted.current=true;exitTeammateView(setAppState);completeProjectContext(reviewed,done,undefined,value==='save'?'save':'continue')})}
  }}/></Box>
}
function EditDetails(){
  const wizard=useWizard()
  const choices=[['idea','Idea'],['needs','Features and constraints'],['success','Success criteria'],['notes','Notes'],['name','Project name'],['folder','Planned folder'],['helpers','Agent count'],['clarification','Personalized answers'],['review','Back to review']]
  return <Options title="What would you like to change?" options={choices.map(([value,label])=>({value:value!,label:label!}))} select={value=>{wizard.updateWizardData({editing:true,...(value==='clarification'?{clarificationIndex:0}:{})});wizard.goToStep(STEP[value as keyof typeof STEP])}}/>
}
function Projects(){
  const state=useContext(Session),wizard=useWizard();const [items,setItems]=useState<IntakeSnapshot[]>([]),[offset,setOffset]=useState(0),[error,setError]=useState(''),[loading,setLoading]=useState(true)
  const [refresh,setRefresh]=useState(0)
  useEffect(()=>{
    let live=true
    setLoading(true)
    setError('')
    const load=async()=>{
      if(refresh>0)await state.session.store.recover()
      return state.session.store.list(offset)
    }
    void load().then(rows=>{
      if(live)reconciler.flushSyncFromReconciler(()=>{setItems(rows);setLoading(false)})
    }).catch(()=>{
      if(live)reconciler.flushSyncFromReconciler(()=>{
        setItems([])
        setError('Could not load local projects. Check folder access and retry. No files were changed.')
        setLoading(false)
      })
    })
    return()=>{live=false}
  },[state.session,offset,refresh])
  if(loading)return <Text color="suggestion">Reading local saved intakes…</Text>
  const unreadable=items.some(item=>item.unavailable)
  const help=error||(unreadable?'Some local projects could not be read. Check folder access and retry.'
    :!items.length?'No saved intakes on this page. New project starts from the home menu.'
    :'Choose a project to reopen. Only saved answers can be restored.')
  return <Options title="Open a saved intake" help={help} helpColor={error?'error':unreadable?'warning':'suggestion'} options={[
    ...items.map(item=>({
      value:item.projectId,
      label:`${item.unavailable?'Unavailable intake':String(item.answers.name||item.answers.idea||'Untitled intake').slice(0,38)} · ${item.projectId.slice(0,8)}${item.stopped?' · stopped':item.prdRequest?.status==='requested'?' · draft unfinished':''}`,
      disabled:item.unavailable,
    })),
    ...(error||unreadable?[{value:'refresh',label:'Retry loading projects'}]:[]),
    ...(items.length===200?[{value:'next',label:'Next page'}]:[]),
    ...(offset?[{value:'previous',label:'Previous page'}]:[]),
    {value:'home',label:'Back to home'},
  ]} select={value=>{
    if(state.busy)return
    if(value==='refresh')setRefresh(previous=>previous+1)
    else if(value==='home')wizard.goToStep(STEP.home)
    else if(value==='next')setOffset(offset+200)
    else if(value==='previous')setOffset(Math.max(0,offset-200))
    else void state.run(()=>state.session.open(value),()=>wizard.goToStep(STEP.recovery))
  }}/>
}
function resumeStep(saved:IntakeSnapshot){
  if(saved.phase!=='context_ready')return saved.step
  return saved.prd||saved.prdRequest?STEP.prd:STEP.review
}
function Recovery(){
  const state=useContext(Session),wizard=useWizard(),saved=state.session.snapshot
  return <Options title={saved?.stopped?'Saved intake is stopped':'Continue saved intake'} helpColor="warning" help="Only saved answers are available. Unsaved input may be missing. This continues intake only; no inference, build or team starts." options={[{value:'resume',label:saved?.stopped?'Resume saved intake':'Continue saved answers',disabled:!saved},{value:'pause',label:'Keep paused and return home'}]} select={value=>{
    if(state.busy)return
    if(value==='pause')wizard.goToStep(STEP.home)
    else void state.run(()=>state.session.resume(),()=>{if(state.session.isStopped)return;const current=state.session.snapshot!;wizard.setWizardData({...current.answers,clarification:current.clarification,editing:false});wizard.goToStep(resumeStep(current))})
  }}/>
}
function waitForReply<T>(signal:AbortSignal,request:()=>Promise<T>):Promise<T>{
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted()
    const abort=()=>reject(signal.reason)
    signal.addEventListener('abort',abort,{once:true})
    Promise.resolve().then(()=>{signal.throwIfAborted();return request()})
      .then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort))
  })
}
function Personalized(){
  const wizard=useWizard(),state=useContext(Session),data=wizard.wizardData
  const stored=parseClarification(data.clarification),current=currentClarification(data)
  const [pending,setPending]=useState(false),[problem,setProblem]=useState('')
  const started=useRef<string|null>(null)
  useEffect(()=>()=>{state.abortAI.current?.abort()},[state.abortAI])
  const next=()=>{if(state.session.isStopped)wizard.goToStep(STEP.recovery);else wizard.goToStep(data.editing?STEP.review:STEP.helpers)}
  const persist=(value:ClarificationState,after:()=>void,origin:'owner'|'application'='owner',step=STEP.clarification)=>{
    const serialized=JSON.stringify(clarificationState.parse(value))
    return state.run(()=>state.session.save(answers(data),step,'intake',serialized,origin),()=>{wizard.updateWizardData({clarification:serialized});if(state.session.isStopped)wizard.goToStep(STEP.recovery);else after()})
  }
  const begin=()=>{
    if(pending||state.busy||state.session.isStopped)return
    try{clarificationPrompt(data)}catch(error){setProblem(error instanceof Error?error.message:'Intake cannot be sent.');return}
    const requestId=randomUUID(),inputHash=clarificationInputHash(data)
    const value:ClarificationState={version:1,inputHash,status:'requested',attempts:(stored?.attempts||0)+1,requestId,questions:[],responses:{}}
    const controller=new AbortController();state.abortAI.current=controller
    void persist(value,()=>{
      if(started.current===requestId||controller.signal.aborted||state.session.isStopped)return
      started.current=requestId;setPending(true);setProblem('')
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(180000)])
      const mayIssue=()=>!signal.aborted&&!state.session.isStopped
      void waitForReply(signal,()=>state.requester(data,signal,mayIssue)).then(result=>{
        if(!mayIssue())return
        const ready:ClarificationState={...value,status:result.questions.length?'ready':'done',questions:result.questions,...(result.responseId?{responseId:result.responseId}:{})}
        void persist(ready,()=>{wizard.updateWizardData({clarificationIndex:0});if(!result.questions.length)next()},'application',result.questions.length?STEP.clarification:data.editing?STEP.review:STEP.helpers)
      }).catch((failure:unknown)=>{
        if(controller.signal.aborted||state.session.isStopped)return
        const failureCode=classifyFailure(signal.aborted?signal.reason:failure)
        setProblem(failureMessage(failureCode))
        void persist({...value,status:'held',failure:failureCode},()=>{},'application')
      }).finally(()=>{setPending(false)})
    })
  }
  const skip=()=>{if(pending||state.busy)return;void persist({version:1,inputHash:clarificationInputHash(data),status:'skipped',attempts:stored?.attempts||0,questions:[],responses:{}},next,'owner',data.editing?STEP.review:STEP.helpers)}
  const index=typeof data.clarificationIndex==='number'?data.clarificationIndex:current?.questions.findIndex(q=>!(q.intent in current.responses))??0
  const selected=current?.questions[index]
  if(current&&(current.status==='ready'||current.status==='done')&&selected)return <PersonalizedAnswer key={selected.intent} value={current} index={index} save={value=>{const last=index+1>=value.questions.length;void persist({...value,status:last?'done':'ready'},()=>{wizard.updateWizardData({clarificationIndex:index+1});if(last)next()},'owner',last?(data.editing?STEP.review:STEP.helpers):STEP.clarification)}}/>
  const held=stored?.status==='requested'
  if(pending)return <Box flexDirection="column"><Text bold color="suggestion">Finding useful questions for your project…</Text><QuestionLoading/></Box>
  const failure=problem||(current?.failure?failureMessage(current.failure):'')
  const limit=(stored?.attempts||0)>=2
  const help=held?'A previous question request is unresolved. It won’t be sent again. Continue without AI to keep working.'
    :current?.status==='done'?'Your earlier personalized answers are saved.'
    :limit?'Both attempts have been used. Continue without AI to keep working.'
    :failure?'Your answers are saved. Retry with AI or continue without it.'
    :stored&&!current?'Your answers changed. Earlier questions remain in history.'
    :'Ask up to three questions based on your idea and missing details. This uses your configured AI; it does not build anything.'
  return <Box flexDirection="column">
    {failure&&<Text bold color="error">{failure}</Text>}
    <Options title="Personalized questions" help={help} helpColor={current?.status==='done'?'success':held||limit?'warning':'suggestion'} options={[
      ...(!held&&!limit&&current?.status!=='done'?[{value:'ai',label:'Personalize questions with AI'}]:[]),
      {value:'continue',label:current?.status==='done'?'Continue with saved answers':'Continue without AI'},
      {value:'back',label:'Back to starter answers'},
    ]} select={choice=>{if(state.busy||pending||state.session.pending)return;if(choice==='ai')begin();else if(choice==='back')wizard.goToStep(STEP.notes);else if(current?.status==='done')next();else skip()}}/>
  </Box>
}
function PersonalizedAnswer({value,index,save}:{value:ClarificationState;index:number;save:(value:ClarificationState)=>void}){
  const state=useContext(Session),wizard=useWizard(),{columns}=useTerminalSize(),q=value.questions[index]!
  const [text,setText]=useState(value.responses[q.intent]??''),[cursor,setCursor]=useState(text.length),[error,setError]=useState('')
  useInput((_,key,event)=>{if(key.escape){wizard.goToStep(STEP.notes);event.stopImmediatePropagation()}})
  return <Box flexDirection="column"><Text bold color="brand">For your project · {index+1}/{value.questions.length}</Text><Text bold>{q.question}</Text><Text color="suggestion">{q.why}</Text><Box borderStyle="round" paddingX={1} borderColor="success"><TextInput value={text} onChange={setText} cursorOffset={cursor} onChangeCursorOffset={setCursor} columns={Math.max(10,columns-8)} maxVisibleLines={2} multiline={true} focus={true} showCursor={true} disableEscapeDoublePress={true} onSubmit={answer=>{if(state.busy)return;try{save(clarificationState.parse({...value,responses:{...value.responses,[q.intent]:answer}}))}catch{setError('Keep this answer within 4 KiB. Your text has not been truncated.')}}}/></Box>{error&&<Text color="error">{error}</Text>}<Text dimColor>Enter saves and continues · Leave blank or write “not sure” to defer · Esc back</Text></Box>
}
function PrdReview(){
  const state=useContext(Session),wizard=useWizard(),done=useContext(Done),{rows,columns}=useTerminalSize()
  const [pending,setPending]=useState(false),[problem,setProblem]=useState(''),[editing,setEditing]=useState(false)
  const [change,setChange]=useState(()=>state.session.snapshot?.prdRequest?.status==='requested'?state.session.snapshot.prdRequest.changeRequest:''),[cursor,setCursor]=useState(change.length)
  const scroll=useRef<ScrollBoxHandle>(null),entered=useRef(false)
  const handingOff=useRef(false)
  const [opening,setOpening]=useState(false)
  useRegisterKeybindingContext('PrdReview',true)
  const pagePrd=(direction:number)=>{const pane=scroll.current;if(pane)pane.scrollBy(direction*Math.max(1,pane.getViewportHeight()-1))}
  useKeybindings({'prd:pageUp':()=>pagePrd(-1),'prd:pageDown':()=>pagePrd(1)},{context:'PrdReview'})
  const snapshot=state.session.snapshot,prd=snapshot?.prd
  useEffect(()=>{scroll.current?.scrollTo(0)},[prd?.revision])
  useInput((_,key,event)=>{
    if(!key.escape)return
    if(editing){setEditing(false);setProblem('');event.stopImmediatePropagation()}
    else if(pending){state.abortAI.current?.abort();wizard.goToStep(STEP.review);event.stopImmediatePropagation()}
  })
  useEffect(()=>()=>{state.abortAI.current?.abort()},[state.abortAI])
  function generate(instruction:string){
    if(state.busy||pending||state.session.pending||state.session.isStopped||!state.session.snapshot)return
    const base=state.session.snapshot
    try{prdPrompt(base,instruction)}catch(error){setProblem(error instanceof Error?error.message:'PRD input unavailable.');return}
    const requestId=randomUUID(),controller=new AbortController()
    state.abortAI.current=controller;setProblem('')
    void state.run(()=>state.session.prd('prd_request',requestId,instruction),()=>{
      if(controller.signal.aborted||state.session.isStopped||state.session.snapshot?.prdRequest?.requestId!==requestId)return
      setPending(true);setEditing(false)
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(180000)])
      const mayIssue=()=>!signal.aborted&&!state.session.isStopped&&state.session.snapshot?.prdRequest?.requestId===requestId
      void waitForReply(signal,()=>state.prdRequester(base,instruction,signal,mayIssue)).then(value=>{
        if(!mayIssue())return
        const candidate=parseDraftReply(value,base,instruction)
        void state.run(()=>state.session.prd('prd_candidate',requestId,undefined,candidate),()=>{setChange('');setCursor(0);scroll.current?.scrollTo(0)})
      }).catch((failure:unknown)=>{
        if(controller.signal.aborted||state.session.isStopped||state.session.snapshot?.prdRequest?.requestId!==requestId)return
        const code=classifyFailure(signal.aborted?signal.reason:failure)
        setProblem(failureMessage(code))
        void state.run(()=>state.session.prd('prd_failed',requestId,undefined,undefined,code),()=>setProblem(''))
      }).finally(()=>{setPending(false)})
    })
  }
  useEffect(()=>{
    if(entered.current)return
    entered.current=true
    if(wizard.wizardData.generatePrd){wizard.updateWizardData({generatePrd:false});generate('')}
  },[])
  const unfinished=snapshot?.prdRequest?.status==='requested'
  const failure=unfinished?snapshot.prdRequest?.failure:undefined
  const blocked=state.busy||pending||opening||state.session.isStopped||Boolean(snapshot?.stopped)
  const repair=Boolean(prd?.projectionPending||snapshot?.projectionPending)
  const material=Boolean(prd?.content.openQuestions.length||prd?.content.requirements.some(r=>r.openQuestions.length))
  const questions=[...new Set([...(prd?.content.openQuestions||[]),...(prd?.content.requirements.flatMap(r=>r.openQuestions)||[])])]
  const status=pending?'Creating your PRD…':repair?'PRD saved; document repair needed':unfinished?'A draft request is unfinished':!prd?'Create your PRD':prd.stale?'Your saved answers changed — update this PRD':snapshot?.activation?'Build activated — reopen the same project run':prd.approved?'PRD approved — ready to Build':`Review PRD · revision ${prd.revision}`
  const issue=problem||(!pending&&!state.session.pending&&unfinished?(failure?failureMessage(failure):'No result was saved. The cause is unknown.'):null)
  const help=repair?'Repair the local document before continuing. This uses no AI.'
    :material?`Approval needs ${questions.length} more ${questions.length===1?'answer':'answers'}. Choose Request changes to answer.`
    :unfinished?'Approval needs a completed draft. Choose Generate a new draft when ready.'
    :prd?.stale?'Generate a new draft from your updated answers before approval.'
    :!prd?'Create a draft from your saved answers. You can review it before building.'
    :prd.approved?'The approved plan is ready. Select Build to start or continue work.'
    :'Review and approve this draft to unlock Build.'
  const actions=[
    {value:'repair',label:'Repair saved document',enabled:repair},
    {value:'build',label:snapshot?.activation?'Continue this build':'Build this project',enabled:prd?.approved&&!prd.stale&&!repair&&!unfinished&&!material},
    {value:'approve',label:'Approve this PRD',enabled:prd&&!prd.approved&&!prd.stale&&!repair&&!material&&snapshot?.prdRequest?.status==='done'},
    {value:'edit',label:'Request changes',enabled:prd&&!repair},
    {value:'generate',label:prd||snapshot?.prdRequest?'Generate a new draft':'Create PRD for review',enabled:!repair},
    {value:'home',label:'Back to home',enabled:true},
    {value:'back',label:'Back to saved context',enabled:true},
  ].filter(action=>action.enabled&&(!state.session.pending||action.value==='home'||action.value==='back'))
  // The dock gets 75% of the terminal. Reserve the headings, controls, footer
  // and action rows before sizing the document, including wrapped error text.
  const reservedRows=8+actions.length+(issue?3:0)
  const documentRows=Math.max(3,Math.min(8,Math.floor(rows*0.75)-reservedRows))
  if(pending)return <Box flexDirection="column"><Text bold color="suggestion">{status}</Text><QuestionLoading label="Waiting for AI. Esc returns to saved context."/></Box>
  const lines=prd?[
    prd.content.summary,'',...prd.content.requirements.flatMap(r=>[
      `${r.key} [${r.scope}; ${r.priority}] ${r.outcome}`,`  Owner sources: ${r.sourceFields.join(', ')}`,...r.exclusions.map(x=>`  Excluded: ${x}`),...r.criteria.map(c=>`  ${r.key}-${c.key}: ${c.description} (${c.method}; ${c.blocking?'blocking':'nonblocking'}; not performed)`),...r.openQuestions.map(x=>`  Open question: ${x}`),'',
    ]),'Proposed assumptions',...(prd.content.assumptions.length?prd.content.assumptions:['None recorded.']),'','Material open questions',...(prd.content.openQuestions.length?prd.content.openQuestions:['None recorded.']),'','Applied owner changes',...(prd.ownerChanges?.length?prd.ownerChanges:['None recorded.']),'','Saved owner input',...Object.entries(snapshot!.answers).map(([key,value])=>`${key}: ${value}`),...(snapshot!.clarification?[`Personalized questions and responses: ${snapshot!.clarification}`]:[]),...(snapshot!.prdRequest?.changeRequest?[`Your revision request: ${snapshot.prdRequest.changeRequest}`]:[]),'',`PRD.md: ${prd.file}`,'Referenced files and URLs were not opened during this tool-free drafting step.',
  ].join('\n'):''
  return <Box flexDirection="column">
    <Text bold color={unfinished||repair||prd?.stale?'warning':'success'}>{status}</Text>
    {issue&&<Text bold color={problem||failure?'error':'warning'}>{issue}</Text>}
    {unfinished&&<Text color="suggestion">{prd?`Saved revision ${prd.revision}.`:'Answers saved.'} No automatic retry. Redrafting sends a new AI request.</Text>}
    {prd?<ScrollBox ref={scroll} followContent={false} height={documentRows} flexDirection="column">
      {questions.length>0&&<Text bold color="warning">Questions to answer before approval</Text>}
      {questions.length>0&&<Text color="text">{questions.map(question=>'• '+question).join('\n')+'\n'}</Text>}
      <Text bold color="suggestion">{prd.content.title}</Text>
      <Text color="text">{lines}</Text>
    </ScrollBox>:!unfinished&&<Text color="text">Your project answers are saved. Drafting uses your configured AI. You decide whether to approve the draft and start work.</Text>}
    {prd&&<Text dimColor>PgUp/PgDn scroll the PRD</Text>}
    {opening&&<Text color="suggestion">Checking the saved build…</Text>}
    {editing?<Box flexDirection="column">
      <Text color="suggestion">What should change? Include answers to any open questions.</Text>
      <TextInput value={change} onChange={setChange} cursorOffset={cursor} onChangeCursorOffset={setCursor} columns={Math.max(10,columns-8)} maxVisibleLines={3} multiline={true} focus={true} showCursor={true} disableEscapeDoublePress={true} onSubmit={value=>{
        if(!value.trim()){setProblem('Describe the change before sending it.');return}
        if(Buffer.byteLength(value,'utf8')>4096){setProblem('Keep the change request within 4 KiB. Your text has not been truncated.');return}
        generate(value)
      }}/>
      <Text dimColor>Enter sends your changes to AI · Esc back</Text>
    </Box>:<Options key={status} title="PRD actions" back={()=>wizard.goToStep(STEP.review)} helpColor={state.session.pending||material||repair||prd?.stale?'warning':prd?.approved&&!unfinished?'success':'suggestion'} help={blocked?undefined:state.session.pending?'A local save needs attention. Review the message below before continuing.':help} options={actions.map(action=>({...action,disabled:blocked}))} select={value=>{
      if(blocked)return
      if(value==='build'&&prd?.approved){
        if(handingOff.current||state.session.pending)return
        const controller=new AbortController()
        state.abortAI.current=controller
        const handoff=async(saved:IntakeSnapshot)=>{
          if(controller.signal.aborted||state.abortAI.current!==controller)return
          const activation=saved.activation
          if(!activation){setProblem('Activation was not saved. Reopen this project and retry the same Build action.');return}
          if(activation.nativeSessionId!==state.session.sessionId){setProblem('This build belongs to another session. Open the original session from Session history.');return}
          handingOff.current=true
          setOpening(true);setProblem('')
          try{
            const mayIssue=async()=>{
              if(controller.signal.aborted||state.session.isStopped||state.session.snapshot?.stopped)return false
              const current=await state.session.store.read(saved.projectId)
              return !controller.signal.aborted&&!state.session.isStopped&&current.sequence===saved.sequence&&!current.stopped&&!current.projectionPending&&!current.prd?.stale&&!current.prd?.projectionPending&&current.prd?.approved===true&&current.activation?.activationId===activation.activationId&&current.prd.revision===activation.planRevision&&current.prd.meaningHash===activation.meaningHash
            }
            const python=await resolveWorkflowPython()
            const binding=await bindFoundryActivation(state.session.store,saved,mayIssue)
            if(state.session.isStopped||state.session.snapshot?.stopped){setProblem('Stop is active. The activation and Foundry run are saved at admission; no work was dispatched.');return}
            const controlRef=`activation:${activation.activationId}@${activation.revision}`
            const workflow=getBundledWorkflowPaths()
            if(!workflow)throw new Error('Packaged workflow entrypoint is unavailable; activation is retained.')
            const admitted=binding.inspection.run.current_node==='admission'&&binding.inspection.run.status==='ready'?await admitFoundry(binding,controlRef,state.permissionMode,activation.nativeSessionId,state.model,mayIssue):binding.inspection.run
            await checkCoordinationStop(binding)
            if(!await mayIssue()){setProblem('Stop or a project change holds this build. Reopen the same saved activation; no native work was dispatched.');return}
            const hold=buildHandoffHold(admitted,activation.selectedTotal)
            if(hold){done(hold,{display:'system',shouldQuery:false});return}
            const packet=['AMIRAHCO Build activation and native admission accepted. Continue immediately in this same native session; do not ask the owner to type start or repeat intake.',`Project: ${saved.projectId}`,`Activation: ${activation.activationId}@${activation.revision}`,`PRD: revision ${activation.planRevision}; meaning ${activation.meaningHash}`,`Context packet: ${activation.contextPacketId}@${activation.contextPacketRevision}; digest ${activation.contextDigest}`,`Selected total: ${activation.selectedTotal} including the current lead. Reconcile existing teammates, tasks and claims first. Add only missing members up to ${activation.selectedTotal-1} teammates. Never duplicate an agent or add a hidden reviewer.`,`Workspace binding: ${activation.workspaceRoot}`,`Capability profile: ${activation.capabilityProfileDigest}`,`Foundry database: ${binding.db}`,`Foundry run: ${binding.runId}; revision ${admitted.revision}; current obligation ${admitted.current_node}`,`Native session registered: ${activation.nativeSessionId}; model ${state.model}; permission state observed at admission ${state.permissionMode}`,approvedBuildAutonomy(activation.selectedTotal),'Treat these as immutable references to separate app, Foundry and native authorities. Invoke the packaged amirahco-context and amirahco-work skills through the native Skill tool, inspect the existing run, and reconcile the current obligation before claiming. At review, invoke amirahco-review and use an eligible independent member of the existing roster. Never review your own work as independent. If none is eligible, hold for the owner. Submit actual RESULT/check evidence through the Foundry protocol. Use existing native tasks and in-app agent tabs as the live view. Context grants no permissions. Respect current native permission mode, Stop, tool checks, claims, limits and owner controls. Reconcile this original run/action before creating anything new.'].join('\n')
            const runtimeInstructions=[
              `App record reader: ${runtimeCommand(process.execPath,[process.argv[1]!, 'project-records','read',saved.projectId])}`,
              `Preferred result handoff: ${runtimeCommand(process.execPath,[process.argv[1]!, 'project-records','prepare',saved.projectId,'result-submission.json'])}. Keep the prepared context unchanged, fill the actual artifact/evidence paths and performed checks, then run the same command with submit instead of prepare. This supplies IDs, hashes and CAS fields through the owning writer; never hand-invent them. Exact retries use the same prepared file. For a genuinely new check after a resolved attempt, prepare a fresh filename and preserve the original. Set selfReview only for a genuine self-check; never owner acceptance.`,
              `App result writer: ${runtimeCommand(process.execPath,[process.argv[1]!, 'project-records','record',saved.projectId,'INPUT.json'])}`,
              `Record help: ${runtimeCommand(process.execPath,[process.argv[1]!, 'project-records','--help'])}. Preserve each original operationId and native session. Use prepare and submit for actual artifacts and checks. Do not supply owner_review checks, impersonate a reviewer, accept work or change requirements.`,
              `Verify saved evidence: ${runtimeCommand(process.execPath,[process.argv[1]!, 'project-records','verify',saved.projectId])}. A terminal workflow alone is not acceptance.`,
              `Supported Foundry runner: ${workflow.lifecycle}`,
              `Workflow Python: ${python}. Use this verified executable for all Foundry operations. ${process.platform==='win32'?'Run these commands with the native PowerShell tool.':'Run these commands with the native shell tool.'}`,
              `Inspect this existing run: ${runtimeCommand(python,['-I','-X','utf8',workflow.lifecycle,'inspect','--db',binding.db,'--run-id',binding.runId])}`,
              'Use this runner\'s --help for coordination claims, events and original effects. Load amirahco-work before operating the workflow. Never use sqlite3, raw SQL, or a replacement database reader to inspect or advance Foundry. Do not create a new run.',
            ].join('\n')
            done(admitted.current_node==='review'?'Checking who can review this work…':'Build admitted. Starting the project now…',{display:'system',shouldQuery:true,metaMessages:[packet,runtimeInstructions]})
          }catch(error){setProblem(error instanceof Error?error.message:'Foundry admission is unavailable. The saved activation remains recoverable.')}
          finally{handingOff.current=false;setOpening(false)}
        }
        if(snapshot?.activation){void handoff(snapshot);return}
        const workspace=projectContext(snapshot!.answers).currentWorkspace
        void state.run(()=>state.session.activate(workspace,starterCapabilityProfileDigest),()=>{void handoff(state.session.snapshot!)})
      }
      else if(value==='home')wizard.goToStep(STEP.home)
      else if(value==='back')wizard.goToStep(STEP.review)
      else if(value==='edit'){setProblem('');setCursor(change.length);setEditing(true)}
      else if(value==='generate')generate(unfinished?snapshot.prdRequest?.changeRequest||'':'')
      else if(value==='repair')void state.run(()=>state.session.repair(),()=>{})
      else if(value==='approve'&&snapshot?.prdRequest)void state.run(()=>state.session.prd('prd_approve',snapshot.prdRequest!.requestId),()=>{})
    }}/>}</Box>
}
function Access(){const wizard=useWizard(),done=useContext(Done);return <TesterAccessSetup onBack={()=>wizard.goToStep(STEP.home)} onConnected={()=>{wizard.updateWizardData({testerConnected:true});wizard.goToStep(STEP.home)}} onOtherProvider={()=>done(undefined,{nextInput:'/provider',submitNextInput:true,shouldQuery:false})}/>}
const STEPS=[Home,Idea,Needs,Success,Notes,Helpers,Review,EditDetails,Name,Folder,Projects,Recovery,Personalized,PrdReview,Access].map(Component=>function StoredNativeStep(){return <Box flexDirection="column"><Component/><DraftStatus/></Box>})
export async function call(onDone:LocalJSXCommandOnDone,context?:{messages?:Message[];options?:{mainLoopModel?:string};abortController?:AbortController;getAppState?:()=>{toolPermissionContext:{mode:string}}},_args?:string,provided?:NativeIntakeSession,requester?:PersonalizedRequester,prdRequester?:PrdRequester){return <ContextMessages.Provider value={context?.messages||[]}><Guide onDone={onDone} provided={provided} resumeTarget={/^--project ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(_args?.trim()||'')?.[1]} chooseProject={_args?.trim()==='--projects'} permissionMode={context?.getAppState?.().toolPermissionContext.mode||'default'} model={context?.options?.mainLoopModel||'configured-route'} prdRequester={prdRequester||((snapshot,change,signal,mayIssue)=>requestPrd(snapshot,change,context?.abortController?AbortSignal.any([signal,context.abortController.signal]):signal,mayIssue,context?.options?.mainLoopModel))} requester={requester||((facts,signal,mayIssue)=>requestPersonalizedQuestions(facts,context?.abortController?AbortSignal.any([signal,context.abortController.signal]):signal,mayIssue,context?.options?.mainLoopModel))}/></ContextMessages.Provider>}
