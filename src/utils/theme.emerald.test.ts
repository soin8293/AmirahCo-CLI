import {expect,test} from 'bun:test'
import {getTheme,THEME_NAMES} from './theme.js'

test('native theme modes use emerald chrome, readable surfaces and stable palette objects',()=>{
  for(const name of THEME_NAMES){
    const theme=getTheme(name)
    expect(getTheme(name)).toBe(theme)
    expect(theme.text).not.toBe(theme.background)
    expect(theme.brand).not.toBe(theme.background)
    expect(new Set([theme.text,theme.error,theme.warning,theme.success,theme.suggestion]).size).toBe(5)
    for(const key of ['brand','brandShimmer','claude','claudeShimmer','fastMode','ultracode','promptBorder'] as const){
      const color=theme[key]
      if(name.endsWith('ansi'))expect(color).toMatch(/^ansi:green(Bright)?$/)
      else{
        const [r,g,b]=color.match(/\d+/g)!.map(Number)
        expect(g!,name+'.'+key).toBeGreaterThan(Math.max(r!,b!))
      }
    }
    expect(theme.diffAdded).not.toBe(theme.diffRemoved)
    expect(theme.diffAddedWord).not.toBe(theme.diffRemovedWord)
    expect(theme.diffAddedDimmed).not.toBe(theme.diffRemovedDimmed)
    expect(theme.permission).not.toBe(theme.autoAccept)
    expect(theme.red_FOR_SUBAGENTS_ONLY).not.toBe(theme.green_FOR_SUBAGENTS_ONLY)
  }
})

function luminance(value:string){
  const [r,g,b]=value.match(/\d+/g)!.map(n=>{
    const channel=Number(n)/255
    return channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4
  })
  return r!*0.2126+g!*0.7152+b!*0.0722
}

test('status colors stay readable on the native background in every RGB mode',()=>{
  for(const name of THEME_NAMES){
    if(name.endsWith('ansi'))continue
    const theme=getTheme(name)
    const bg=luminance(theme.background)
    for(const role of ['error','warning','success','suggestion','text'] as const){
      const fg=luminance(theme[role])
      expect((Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05),name+'.'+role).toBeGreaterThanOrEqual(4.5)
    }
  }
})
