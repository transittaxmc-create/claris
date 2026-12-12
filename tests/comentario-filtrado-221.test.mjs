import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"
function tsx(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?tsx(path.join(dir,e.name)):e.name.endsWith(".tsx")?[path.join(dir,e.name)]:[])}
test("ningún comentario /* */ se pinta como texto JSX (foto Miguel 2026-12-12 07:46)",()=>{
  const bad=[]
  for(const f of [...tsx("components"),...tsx("app")]){
    fs.readFileSync(f,"utf8").split("\n").forEach((l,i)=>{
      // expresión JSX cerrada seguida de /* = texto pintado en pantalla
      if(/\}\s+\/\*/.test(l) && !/;\s*\/\*/.test(l) && !l.includes("form.append")) bad.push(`${f}:${i+1} ${l.trim()}`)
    })
  }
  assert.deepEqual(bad,[])
  const crm=fs.readFileSync("components/copiloto/crm-screen.tsx","utf8")
  assert.ok(crm.includes("{/* §221:"),"comentario §221 dentro de llaves JSX")
})
