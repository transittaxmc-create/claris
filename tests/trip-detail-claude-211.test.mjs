import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"
const read=(p)=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8")
test("§211 mapa 35% compacto CTA",()=>{const s=read("components/copiloto/crm/crm-styles.ts");assert.ok(s.includes("35dvh")&&s.includes("padding:16px")&&s.includes("min-height:52px"))})
