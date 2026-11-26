import {describe,expect,test} from 'bun:test'
import {savedIntakeReviewForSession,type IntakeSnapshot} from '../../services/projectRecords/intakeStore.js'

const project=(extra:Partial<IntakeSnapshot>={}):IntakeSnapshot=>({projectId:'bakery',sequence:31,answers:{idea:'Bakery website',helpers:'3'},step:6,phase:'context_ready',stopped:false,projectionPending:false,sessionIds:['bakery-session'],...extra})

describe('unactivated project session recovery',()=>{
 test('routes the saved context back to native review without inventing a PRD approval',async()=>{
  const saved=project()
  expect(await savedIntakeReviewForSession('bakery-session',{list:async()=>[saved]})).toEqual({kind:'project',projectId:'bakery'})
  expect(saved.prd).toBeUndefined();expect(saved.activation).toBeUndefined()
 })
 test('leaves unrelated ordinary chat alone',async()=>{
  expect(await savedIntakeReviewForSession('new-chat',{list:async()=>[project()]})).toBeUndefined()
 })
 test('keeps a current activated build in chat, but returns changed or unapproved revisions to review',async()=>{
  const meaning='a'.repeat(64)
  const saved=project({
   prd:{revision:1,commitSequence:30,sourceDigest:meaning,meaningHash:meaning,approved:true,stale:false,projectionPending:false,file:'PRD.md',activationCount:1,records:[],content:{title:'Bakery',summary:'Mock bakery',requirements:[{key:'R1',outcome:'Show menu',scope:'required',priority:'high',exclusions:[],openQuestions:[],sourceFields:['idea'],criteria:[{key:'C1',description:'Menu is readable',method:'owner_review',blocking:true}]}],assumptions:[],openQuestions:[]}},
   activation:{activationId:'activation',revision:1,commitSequence:31,planRevision:1,meaningHash:meaning,selectedTotal:3,workspaceRoot:'C:/fixture',nativeSessionId:'bakery-session',capabilityProfileDigest:meaning,contextPacketId:'packet',contextPacketRevision:1,contextDigest:meaning,status:'activated'},
  })
  expect(await savedIntakeReviewForSession('bakery-session',{list:async()=>[saved]})).toBeUndefined()
  const plan=saved.prd
  if(!plan)throw Error('Missing test plan')
  for(const prd of [{...plan,stale:true},{...plan,approved:false},{...plan,revision:2},{...plan,meaningHash:'b'.repeat(64)}]){
   expect(await savedIntakeReviewForSession('bakery-session',{list:async()=>[{...saved,prd}]})).toEqual({kind:'project',projectId:'bakery'})
  }
 })
 test('does not guess between multiple projects linked to a session',async()=>{
  expect(await savedIntakeReviewForSession('bakery-session',{list:async()=>[project(),project({projectId:'other'})]})).toEqual({kind:'choose'})
 })
 test('routes stopped intake to native recovery without changing Stop',async()=>{
  const saved=project({stopped:true})
  expect(await savedIntakeReviewForSession('bakery-session',{list:async()=>[saved]})).toEqual({kind:'project',projectId:'bakery'})
  expect(saved.stopped).toBe(true)
 })
 test('continues discovery beyond the first page',async()=>{
  const offsets:number[]=[]
  expect(await savedIntakeReviewForSession('bakery-session',{list:async(offset=0)=>{
   offsets.push(offset);return offset===0?Array.from({length:200},()=>project({sessionIds:['elsewhere']})):[project()]
  }})).toEqual({kind:'project',projectId:'bakery'})
  expect(offsets).toEqual([0,200])
 })
 test('unreadable storage returns native project selection instead of free-form work',async()=>{
  expect(await savedIntakeReviewForSession('bakery-session',{list:async()=>{throw Error('unavailable')}})).toEqual({kind:'choose'})
 })
})
