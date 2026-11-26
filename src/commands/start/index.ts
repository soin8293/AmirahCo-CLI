import type {Command} from '../../commands.js'
export default {
  type:'local-jsx',name:'start',aliases:['home','menu'],description:'Main menu, chats, API access and saved projects',
  immediate:true,dialogLayout:'docked',load:()=>import('./start.js'),
} satisfies Command
