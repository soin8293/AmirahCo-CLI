import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {z} from 'zod'
import type {IntakeSnapshot,IntakeStore} from './intakeStore.js'
import {getBundledWorkflowPaths} from './workflowPaths.js'
import {resolveWorkflowPython} from './workflowRuntime.js'
import {observeArtifact} from './submission.js'

const runState=z.object({revision:z.number().int().nonnegative(),status:z.string(),current_node:z.string()}).passthrough()
const inspection=z.object({run:runState,replay:z.object({matches_projection:z.boolean()}).passthrough()}).passthrough()
export type FoundryBinding=z.infer<typeof inspection>

async function execute(args:string[],mayIssue:()=>boolean|Promise<boolean>=()=>true):Promise<unknown>{
  const python=await resolveWorkflowPython()
  if(!await mayIssue())throw new Error('Build handoff was stopped or changed before workflow dispatch; reopen the same activation.')
  return new Promise((resolve,reject)=>{
    const child=spawn(python,['-I','-X','utf8',...args],{stdio:['ignore','pipe','pipe'],windowsHide:true})
    let stdout='',stderr=''
    child.stdout.setEncoding('utf8').on('data',value=>{stdout+=value})
    child.stderr.setEncoding('utf8').on('data',value=>{stderr+=value})
    child.on('error',reject)
    child.on('close',code=>{
      if(code!==0){reject(new Error(`Foundry driver held the build: ${stderr.trim()||`exit ${code}`}`));return}
      try{resolve(JSON.parse(stdout))}catch{reject(new Error('Foundry driver returned unreadable state; reopen the same activation.'))}
    })
  })
}

function inputs(snapshot:IntakeSnapshot){
  const activation=snapshot.activation,prd=snapshot.prd
  if(!activation||!prd?.approved||snapshot.stopped||prd.stale||prd.projectionPending||snapshot.projectionPending||prd.revision!==activation.planRevision||prd.meaningHash!==activation.meaningHash)throw new Error('Exact current, published, unstopped activation and approved PRD are required before Foundry binding.')
  return {project_id:snapshot.projectId,native_session_id:activation.nativeSessionId,context_revision:`${activation.contextPacketId}@${activation.contextPacketRevision}`,context_digest:activation.contextDigest,control_ref:`activation:${activation.activationId}@${activation.revision}`,approved_prd_revision:`${prd.revision}:${prd.meaningHash}`,approval_ref:`app-record:approval:${snapshot.projectId}:${prd.revision}`,activation_ref:`app-record:activation:${activation.activationId}@${activation.revision}`,skill_profile:activation.capabilityProfileDigest,prd_path:prd.file}
}

function runner(){
  const paths=getBundledWorkflowPaths()
  if(!paths)throw new Error('Packaged Foundry runtime is missing; activation is preserved but work is held.')
  return paths.lifecycle
}

export async function bindFoundryActivation(store:Pick<IntakeStore,'root'|'read'>,snapshot:IntakeSnapshot,mayIssue:()=>boolean|Promise<boolean>=()=>true){
  const activation=snapshot.activation
  if(!activation)throw new Error('Build activation is missing.')
  const db=join(store.root,snapshot.projectId,'foundry.sqlite')
  const expected=inputs(snapshot)
  const value=await execute([runner(),'bind-activation','--db',db,'--run-id',activation.activationId,'--input-json',JSON.stringify(expected)],async()=>await mayIssue()&&JSON.stringify(inputs(await store.read(snapshot.projectId)))===JSON.stringify(expected))
  const parsed=inspection.parse(value)
  if(!parsed.replay.matches_projection)throw new Error('Foundry activation readback is not current; reopen the same activation.')
  return {db,runId:activation.activationId,inspection:parsed}
}

export async function admitFoundry(binding:{db:string;runId:string;inspection:FoundryBinding},controlRef:string,permissionState:string,nativeSessionId:string,model:string,mayIssue:()=>boolean|Promise<boolean>=()=>true){
  await checkCoordinationStop(binding,mayIssue)
  const provider=model.includes('/')?model.split('/')[0]!:'configured-route'
  const value=await execute([runner(),'admit','--db',binding.db,'--run-id',binding.runId,'--expected-revision',String(binding.inspection.run.revision),'--control-ref',controlRef,'--permission-state',permissionState,'--native-session-id',nativeSessionId,'--provider',provider,'--model',model],mayIssue)
  return runState.parse(value)
}

const controlState=z.object({stopped:z.union([z.literal(0),z.literal(1),z.boolean()])}).passthrough().nullable()

function inspectCoordination(db:string,runId:string,mayIssue?:()=>boolean|Promise<boolean>){
  return execute([runner(),'coordination','--db',db,'--operation','inspect','--payload-json',JSON.stringify({run_id:runId})],mayIssue)
}

export async function checkCoordinationStop(binding:{db:string;runId:string},mayIssue?:()=>boolean|Promise<boolean>){
  const {control}=z.object({control:controlState}).parse(await inspectCoordination(binding.db,binding.runId,mayIssue))
  if(control?.stopped)throw new Error('Team Stop is active. Resume the original run before starting work.')
}

const boardPage=z.array(z.object({
  sequence:z.number().int().positive(),kind:z.string(),producer:z.string().min(1),
  recipient:z.string().min(1),body:z.record(z.string(),z.unknown()),
}).passthrough())

async function hasPendingAsk(db:string,runId:string,firstPage:z.infer<typeof boardPage>){
  const pending=new Map<string,{producer:string;recipient:string}>()
  let page=firstPage,after=0,limit=100
  for(;;){
    for(const event of page){
      if(event.sequence!==after+1)throw new Error('Board history is incomplete. Reconcile this run before verification.')
      after=event.sequence
      const id=event.body.correlation_id
      if(event.kind==='ASK'){
        if(typeof id!=='string'||!id.trim()||pending.has(id))return true
        pending.set(id,event)
      }else if(event.kind==='ANSWER'&&typeof id==='string'){
        const ask=pending.get(id)
        if(ask&&ask.producer===event.recipient&&ask.recipient===event.producer)pending.delete(id)
      }
    }
    if(page.length<limit)return pending.size>0
    limit=200
    page=boardPage.parse(await execute([runner(),'coordination','--db',db,'--operation','read_events','--payload-json',JSON.stringify({run_id:runId,after,limit})]))
  }
}

const lifecycleEvent=z.object({event_type:z.string(),node_id:z.string().nullable(),payload:z.record(z.string(),z.unknown())})

export function hasPassingReview(events:z.infer<typeof lifecycleEvent>[]){
  const review=events.findLast(event=>event.node_id==='review'&&['NODE_COMPLETED','AGENT_SUBMITTED'].includes(event.event_type))
  return review?.payload.outcome==='pass'&&z.object({verdict:z.literal('pass')}).safeParse(review.payload.result).success
}

export async function evaluateIntegratedCompletion(store:IntakeStore,snapshot:IntakeSnapshot){
  if(!snapshot.activation)throw new Error('Build activation is missing.')
  const db=join(store.root,snapshot.projectId,'foundry.sqlite'),runId=snapshot.activation.activationId
  const [foundryRaw,coordinationRaw]=await Promise.all([
    execute([runner(),'inspect','--db',db,'--run-id',runId]),
    inspectCoordination(db,runId),
  ])
  const foundry=z.object({run:runState,events:z.array(lifecycleEvent),waits:z.array(z.object({state:z.string()}).passthrough()),outbox:z.array(z.object({state:z.string()}).passthrough()),replay:z.object({matches_projection:z.boolean()}).passthrough()}).passthrough().parse(foundryRaw)
  const coordination=z.object({control:controlState,events:boardPage,attempts:z.array(z.object({state:z.string()}).passthrough()),claims:z.array(z.object({state:z.string()}).passthrough()),schedules:z.array(z.object({state:z.string()}).passthrough()),route:z.object({drain_ready:z.boolean()}).passthrough().nullable()}).parse(coordinationRaw)
  const pending=await hasPendingAsk(db,runId,coordination.events)
  const app=await store.completion(snapshot.projectId)
  const blockers=[...app.blockers]
  if(!foundry.replay.matches_projection)blockers.push('Foundry projection does not match replay')
  if(foundry.run.status!=='terminal'||foundry.run.current_node!=='complete')blockers.push(`Foundry run is ${foundry.run.status} at ${foundry.run.current_node}`)
  else if(!hasPassingReview(foundry.events))blockers.push('Foundry review outcome and verdict must both pass')
  if(foundry.waits.some(wait=>wait.state==='active'))blockers.push('Foundry has an active wait')
  if(foundry.outbox.some(effect=>effect.state!=='delivered'))blockers.push('Foundry has an actionable or uncertain outbox effect')
  if(Boolean(coordination.control?.stopped))blockers.push('coordination Stop is active')
  if(coordination.attempts.some(attempt=>attempt.state!=='observed'))blockers.push('an original effect is reserved or uncertain')
  if(coordination.claims.some(claim=>claim.state==='active'))blockers.push('write-scope claims remain active')
  if(coordination.schedules.some(occurrence=>!['accepted','discarded'].includes(occurrence.state)))blockers.push('a protected schedule occurrence lacks accepted/discarded readback')
  if(coordination.route&&!coordination.route.drain_ready)blockers.push('not every agent adopted the committed route/context head')
  if(pending)blockers.push('pending ASKs remain')
  const reviewed=new Set(app.reviewArtifactIds)
  for(const artifact of app.artifacts){
    if(!reviewed.has(artifact.artifact_id))continue
    const current=await observeArtifact(snapshot.activation.workspaceRoot,artifact.relative_locator).catch(()=>null)
    if(current?.sha256!==artifact.sha256||current.byteLength!==artifact.byte_length)blockers.push(`Reviewed artifact changed or unavailable: ${artifact.artifact_id}`)
  }
  if(!blockers.length&&JSON.stringify(await store.completion(snapshot.projectId))!==JSON.stringify(app))blockers.push('Project records changed during verification')
  return {ready:blockers.length===0,blockers,app,foundry:foundry.run,coordination}
}
