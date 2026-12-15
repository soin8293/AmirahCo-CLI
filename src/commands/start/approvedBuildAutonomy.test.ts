import {expect,test} from 'bun:test'
import {approvedBuildAutonomy,buildHandoffHold} from './projectContext.js'

test('reopen only dispatches ready obligations with an eligible actor',()=>{
  for(const status of ['waiting','claimed','effect_pending','unknown','terminal']){
    expect(buildHandoffHold({status,current_node:'work'},3)).toBeTruthy()
  }
  expect(buildHandoffHold({status:'ready',current_node:'review'},1)).toContain('owner review')
  expect(buildHandoffHold({status:'ready',current_node:'review'},2)).toBeUndefined()
  expect(buildHandoffHold({status:'ready',current_node:'admission'},1)).toBeTruthy()
  for(const current_node of ['work','repair'])expect(buildHandoffHold({status:'ready',current_node},1)).toBeUndefined()
})

test.each([1,2,9,81])('approved work guidance preserves a total of %i and genuine owner boundaries',total=>{
  const guidance=approvedBuildAutonomy(total)
  expect(guidance).toContain(`selected total is ${total}, including the lead`)
  expect(guidance).toContain(total===1?'Do not spawn a worker':`exactly ${total-1} native teammates`)
  expect(guidance).toContain('current reviewed PRD')
  expect(guidance).toContain('reversible details')
  expect(guidance).toContain('record its rationale')
  expect(guidance).toContain('Reconcile an uncertain effect')
  expect(guidance).toContain('Stop')
  expect(guidance).toContain('Do not bypass native permissions')
  expect(guidance).toContain('Final owner acceptance remains separate')
  expect(guidance).toContain('read-only review does not authorize repairs')
})
