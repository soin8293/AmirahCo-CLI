import {PassThrough} from 'node:stream'
import React from 'react'
import {expect,test} from 'bun:test'
import {Box,Text,createRoot} from '../ink.js'
import instances from '../ink/instances.js'
import {cellAt,type Screen} from '../ink/screen.js'
import {AppStateProvider} from '../state/AppState.js'
import {FullscreenLayout} from './FullscreenLayout.js'
import type {ScrollBoxHandle} from '../ink/components/ScrollBox.js'

async function wait(check:()=>boolean){const start=Date.now();while(Date.now()-start<3000){if(check())return;await Bun.sleep(10)}throw Error('Expected scroll frame missing')}
test('streamed content stays separate from one jump control and jump still follows bottom',async()=>{
 const prior=process.env.CLAUDE_CODE_NO_FLICKER;process.env.CLAUDE_CODE_NO_FLICKER='1'
 const output=new PassThrough() as any;output.columns=80;output.rows=24;output.on('data',()=>{})
 const input=new PassThrough() as any;input.isTTY=true;input.setRawMode=()=>{};input.ref=()=>{};input.unref=()=>{}
 const root=await createRoot({stdout:output,stdin:input,exitOnCtrlC:false,patchConsole:false})
 instances.get(output)?.setAltScreenActive(true,true)
 const scroll=React.createRef<ScrollBoxHandle>()
 const draw=(count:number)=>root.render(<AppStateProvider><Box height={24} flexDirection="column"><FullscreenLayout scrollRef={scroll} scrollable={<Box flexDirection="column">{Array.from({length:count},(_,i)=><Text key={i}>Bakery content line {i}</Text>)}</Box>} bottom={<Text>Prompt</Text>}/></Box></AppStateProvider>)
 const frame=()=>{const s=(instances.get(output) as any)?.frontFrame.screen as Screen|undefined;return s?Array.from({length:s.height},(_,y)=>Array.from({length:s.width},(_,x)=>cellAt(s,x,y)?.char ?? ' ').join('')).join('\n'):''}
 try{
  draw(50);await wait(()=>!!scroll.current);scroll.current!.scrollTo(0);await wait(()=>frame().includes('Jump to bottom'))
  for(const n of [51,52,53]){draw(n);await Bun.sleep(35);const lines=frame().split('\n');expect(lines.filter(l=>l.includes('Jump to bottom'))).toHaveLength(1);expect(lines.find(l=>l.includes('Jump to bottom'))).not.toContain('Bakery content')}
  scroll.current!.scrollToBottom();await wait(()=>frame().includes('Bakery content line 52')&&!frame().includes('Jump to bottom'))
 }finally{root.unmount();if(prior===undefined)delete process.env.CLAUDE_CODE_NO_FLICKER;else process.env.CLAUDE_CODE_NO_FLICKER=prior}
})
