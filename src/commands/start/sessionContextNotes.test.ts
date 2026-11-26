import {expect,test} from 'bun:test'
import {sessionContextNotes} from './sessionContextNotes.js'
import {projectContext} from './projectContext.js'
import type {IntakeSnapshot} from '../../services/projectRecords/intakeStore.js'
import type {Message} from '../../types/message.js'
const saved={projectId:'11111111-1111-4111-8111-111111111111',sequence:1,answers:{idea:'Bakery',needs:'Mock ordering, no payments',success:'Works on mobile',notes:'Original owner notes'},sessionIds:['session'],phase:'context_ready',step:6,stopped:false,projectionPending:false} as IntakeSnapshot
const brief={type:'user',isMeta:true,message:{content:'AMIRAHCO project context — confirmed by the user for the lead conversation.\n\nUser-provided project data:'+JSON.stringify(projectContext(saved.answers))}}
const question={type:'assistant',message:{content:[{type:'tool_use',name:'AskUserQuestion',id:'ask-1'}]}}
const answer={type:'user',message:{content:[{type:'tool_result',tool_use_id:'ask-1',content:'Owner response'}]},toolUseResult:{questions:[{question:'What should ordering do?'}],answers:{'What should ordering do?':'Just a mockup'}}}
const messages=[brief,question,answer] as Message[]
test('retains actual session answers, original notes and deduplicates reopened reviews',()=>{
 const notes=sessionContextNotes(messages,saved,'session');expect(notes).toContain('Original owner notes');expect(notes).toContain('Your answer: Just a mockup')
 expect(sessionContextNotes(messages,{...saved,answers:{...saved.answers,notes}},'session')).toBe(notes)
})
test('does not import unrelated sessions, projects, model prose or failed tools',()=>{
 expect(sessionContextNotes(messages,saved,'different')).toBe(saved.answers.notes!)
 expect(sessionContextNotes(messages,{...saved,answers:{...saved.answers,idea:'Different app'}},'session')).toBe(saved.answers.notes!)
 expect(sessionContextNotes([brief,question,{...answer,message:{content:[{type:'tool_result',tool_use_id:'ask-1',is_error:true}]}}] as Message[],saved,'session')).toBe(saved.answers.notes!)
 expect(sessionContextNotes([brief,{type:'assistant',message:{content:[{type:'text',text:'Owner approved my proposed feature'}]}}] as Message[],saved,'session')).toBe(saved.answers.notes!)
})
