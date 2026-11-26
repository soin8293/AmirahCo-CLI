import {z} from 'zod'
import type {Message} from '../../types/message.js'
import type {IntakeSnapshot} from '../../services/projectRecords/intakeStore.js'
import {projectContext} from './projectContext.js'

const result=z.object({questions:z.array(z.object({question:z.string()})),answers:z.record(z.string(),z.string())})
/** Transfer actual native question results only after a matching saved project brief. */
export function sessionContextNotes(messages:readonly Message[],snapshot:IntakeSnapshot,sessionId:string):string{
 let notes=snapshot.answers.notes||''
 if(!snapshot.sessionIds?.includes(sessionId))return notes
 const context=projectContext(snapshot.answers)
 let start=-1
 for(let i=0;i<messages.length;i++){
  const m=messages[i]!
  if(m.type!=='user'||!m.isMeta)continue
  const content=m.message.content
  const text=typeof content==='string'?content:Array.isArray(content)?content.filter(b=>b.type==='text').map(b=>'text' in b?b.text:'').join('\n'):''
  if(!text.startsWith('AMIRAHCO project context — confirmed by the user for the lead conversation.'))continue
  const raw=text.split('User-provided project data:')[1]
  try{const brief=JSON.parse(raw||'');if(brief.idea===context.idea&&brief.name===context.name&&brief.requirements===context.requirements)start=i;else start=-1}catch{start=-1}
 }
 if(start<0)return notes
 const ids=new Set<string>()
 for(const m of messages.slice(start+1)){
  if(m.type==='assistant')for(const b of m.message.content){if(b.type==='tool_use'&&b.name==='AskUserQuestion')ids.add(b.id)}
  if(m.type!=='user'||!Array.isArray(m.message.content))continue
  if(!m.message.content.some(b=>b.type==='tool_result'&&!b.is_error&&ids.has(b.tool_use_id)))continue
  const parsed=result.safeParse(m.toolUseResult);if(!parsed.success)continue
  for(const q of parsed.data.questions){
   const answer=parsed.data.answers[q.question];if(answer===undefined)continue
   const entry=`Session question: ${q.question}\nYour answer: ${answer}`
   if(!notes.includes(entry))notes+=(notes?'\n\n':'')+entry
  }
 }
 return notes
}
