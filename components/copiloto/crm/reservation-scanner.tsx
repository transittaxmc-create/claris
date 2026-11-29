"use client"
import { useState } from "react"
import type { CrmCtx } from "./ctx"
import { tx } from "./i18n"

type Extracted = Record<string, unknown>
type Img = { mimeType: string; data: string; name: string }
const keys = ["sourcePlatform","passengerName","passengerPhone","serviceDate","pickupTime","onlineBy","pickupAddress","stopAddress","dropoffAddress","passengers","fare","tolls","distance","duration","reference","notes"] as const
const labels:Record<string,string>={passengerName:"Passenger name",passengerPhone:"Passenger phone",serviceDate:"Service date",pickupTime:"Pickup time",onlineBy:"Online by",pickupAddress:"Pickup address",stopAddress:"Stop",dropoffAddress:"Drop-off address",passengers:"Passengers",fare:"Fare",tolls:"Tolls",distance:"Distance",duration:"Duration",reference:"Reference",notes:"Notes"}
function readFile(file: File): Promise<Img> {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error("file_read_failed"));reader.onload=()=>resolve({mimeType:file.type,data:String(reader.result),name:file.name});reader.readAsDataURL(file)})
}
export function ReservationScanner({ctx}:{ctx:CrmCtx}) {
  const [images,setImages]=useState<Img[]>([])
  const [items,setItems]=useState<Extracted[]>([])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const [review,setReview]=useState(false)
  async function upload(files: FileList|null) {
    if(!files)return
    setError("")
    try { const selected=Array.from(files); const room=Math.max(0,8-images.length); if(selected.length>room){setError(tx("You can add up to 8 images per scan."));return} if(selected.some(file=>!["image/jpeg","image/png","image/webp"].includes(file.type))){setError(tx("Use JPEG, PNG or WebP images."));return} const next=await Promise.all(selected.map(readFile)); setImages(old=>[...old,...next]) }
    catch { setError(tx("One or more images could not be read.")) }
  }
  async function scan() {
    if(!images.length)return
    setBusy(true);setError("")
    try {
      const res=await fetch("/api/crm/reservation-scan",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({images:images.map(({mimeType,data})=>({mimeType,data}))})})
      const body=await res.json()
      if(!res.ok)throw new Error(body.error||"scan_failed")
      setItems(Array.isArray(body.bookings)?body.bookings:[]);setReview(true)
    } catch(e) {setError(tx("Scan failed. Check connection and configuration, then try again.")) }
    finally {setBusy(false)}
  }
  function change(i:number,k:string,v:string) {setItems(old=>old.map((item,n)=>n===i?{...item,[k]:v}:item))}
  function openForm(item:Extracted) {
    const prefill:any={}
    for(const k of keys) if(item[k]!=null && k!=="sourcePlatform" && k!=="onlineBy" && k!=="distance" && k!=="duration" && k!=="reference") prefill[k]=["passengers","fare","tolls"].includes(k)?Number(item[k]):item[k]
    const phoneDigits=String(item.passengerPhone||"").replace(/\\D/g,"")\n    const matched=ctx.clients.find(client=>phoneDigits.length>=7&&client.phone.replace(/\\D/g,"")===phoneDigits)||ctx.clients.find(client=>String(item.passengerName||"").trim().length>2&&client.name.trim().toLowerCase()===String(item.passengerName).trim().toLowerCase())\n    if(matched)prefill.clientId=matched.id\n    prefill.notes=[String(item.notes||""),item.onlineBy?("Online by: "+item.onlineBy):"",item.distance?("Distance: "+item.distance):"",item.duration?("Duration: "+item.duration):"",item.reference?("Reference: "+item.reference):"",item.sourcePlatform?("Platform: "+item.sourcePlatform):""].filter(Boolean).join("\\n")
    ctx.openReservationForm({prefill})
  }
  return <div className="card" style={{padding:12,marginTop:10}}>
    <div className="lab">{tx("AI RESERVATION SCANNER")}</div>
    <p style={{fontSize:12,color:"var(--muted)"}}>{tx("Upload dispatch screenshots in batches. Review and edit every extracted field before saving.")}</p>
    <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{void upload(e.target.files);e.currentTarget.value=""}} />
    {images.length>0&&<div style={{fontSize:12,marginTop:6}}>{images.length} {tx("images selected")} <button className="btn" onClick={()=>{setImages([]);setItems([]);setReview(false)}}>{tx("Clear")}</button><ul>{images.map((im,i)=><li key={i}>{i+1}. {im.name}</li>)}</ul></div>}
    {error&&<p style={{color:"var(--red)",fontSize:12}}>{error}</p>}
    <button className="btn primary" style={{marginTop:8}} disabled={!images.length||busy} onClick={()=>void scan()}>{busy?tx("Scanning…"):tx("Extract bookings")}</button>
    {review&&items.map((item,i)=><div key={i} style={{borderTop:"1px solid var(--line)",marginTop:12,paddingTop:10}}>
      <strong>{tx("Booking")} {i+1} · {String(item.sourcePlatform||tx("Platform unknown"))}</strong>
      {Array.isArray(item.missingFields)&&item.missingFields.length>0&&<p style={{fontSize:12,color:"var(--red)"}}>{tx("Missing")}: {item.missingFields.join(", ")}</p>}
      {Array.isArray(item.uncertainFields)&&item.uncertainFields.length>0&&<p style={{fontSize:12,color:"var(--red)"}}>{tx("Needs verification")}: {item.uncertainFields.join(", ")}</p>}
      {keys.filter(k=>k!=="sourcePlatform").map(k=><div key={k} className="fld"><label>{tx(labels[k]||"Platform")}</label><input value={item[k]==null?"":String(item[k])} onChange={e=>change(i,k,e.target.value)} /></div>)}
      <button className="btn primary" onClick={()=>openForm(item)}>{tx("Review in reservation form")}</button>
    </div>)}
    {review&&items.length===0&&<p>{tx("No bookings detected.")}</p>}
  </div>
}
