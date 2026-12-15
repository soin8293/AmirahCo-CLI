import {statSync} from 'node:fs'
import {basename,dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export type BundledWorkflowPaths={root:string;runner:string;lifecycle:string;graph:string;notices:string}

/** Path discovery is provider/UI independent for local recovery and evidence. */
export function getBundledWorkflowPaths():BundledWorkflowPaths|null{
  return workflowPathsForModule(fileURLToPath(import.meta.url))
}

export function workflowPathsForModule(modulePath:string):BundledWorkflowPaths|null{
  const here=dirname(modulePath)
  const parent=basename(here)==='dist'?'..':'../../..'
  const root=resolve(here,parent,'vendor/amirahco-core-foundry')
  const runner=resolve(root,'scripts/foundry.py')
  const lifecycle=resolve(root,'scripts/amirahco_workflow.py')
  const graph=resolve(root,'workflows/amirahco-project-lifecycle.json')
  const notices=resolve(root,'../amirahco-core-sources/THIRD_PARTY_NOTICES.md')
  if(![runner,lifecycle,graph].every(file=>statSync(file,{throwIfNoEntry:false})?.isFile()))return null
  return {root,runner,lifecycle,graph,notices}
}
