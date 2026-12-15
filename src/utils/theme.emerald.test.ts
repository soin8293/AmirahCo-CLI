import {expect,test} from 'bun:test'
import {getTheme,THEME_NAMES} from './theme.js'

test('native theme modes use emerald chrome, readable surfaces and stable palette objects',()=>{
  for(const name of THEME_NAMES){
    const theme=getTheme(name)
    expect(getTheme(name)).toBe(theme)
    expect(theme.text).not.toBe(theme.background)
    expect(theme.brand).not.toBe(theme.background)
    expect(new Set([theme.text,theme.error,theme.warning,theme.success,theme.suggestion]).size).toBe(5)
    for(const [token,color] of Object.entries(theme)){
      if(['error','warning','warningShimmer','suggestion','success'].includes(token))continue
      if(name.endsWith('ansi'))expect(color).toMatch(/^ansi:(green|greenBright|black|white)$/)
      else{
        const [,r,g,b]=color.match(/^rgb\((\d+),(\d+),(\d+)\)$/)??[]
        expect(g,`${name}.${token}`).toBeDefined()
        expect(Number(g),`${name}.${token}`).toBeGreaterThanOrEqual(Math.max(Number(r),Number(b)))
      }
    }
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
