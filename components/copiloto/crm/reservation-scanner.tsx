"use client"
import { useRef, useState } from "react"
import type { CrmCtx } from "./ctx"
import { rowToMessage } from "@/lib/crm/crm-cloud"
import type { CRMMessage, CRMReservation } from "./types"
import { tx } from "./i18n"
import { withCategory } from "@/lib/crm/person-category"
import { isPlatformSource } from "@/lib/crm/scanner-guard"

type Extracted = Record<string, unknown>
type Img = { mimeType: string; data: string; name: string }
const keys = ["sourcePlatform","passengerName","passengerPhone","serviceDate","pickupTime","onlineBy","bookingCreatedAt","estimatedArrival","pickupKind","pickupAddress","stopAddress","dropoffAddress","airport","airline","flightNumber","flightDate","scheduledArrival","terminal","gate","passengers","luggageCount","fare","tolls","tipAmount","passengerPayment","platformDeductions","yourEarnings","waitMinutes","distance","duration","reference","notes"] as const
const labels:Record<string,string>={passengerName:"Passenger name",passengerPhone:"Passenger phone",serviceDate:"Service date",pickupTime:"Pickup time",onlineBy:"Online by",bookingCreatedAt:"Booking created",estimatedArrival:"Estimated arrival",pickupKind:"Pickup type",pickupAddress:"Pickup address",stopAddress:"Stop",dropoffAddress:"Drop-off address",airport:"Airport",airline:"Airline",flightNumber:"Flight number",flightDate:"Flight date",scheduledArrival:"Scheduled arrival",terminal:"Terminal",gate:"Gate",passengers:"Passengers",luggageCount:"Luggage count",fare:"Fare (net before tip)",tolls:"Tolls",tipAmount:"Tip",passengerPayment:"Passenger payment (record only)",platformDeductions:"Platform deductions (record only)",yourEarnings:"Your earnings (gross)",waitMinutes:"Wait minutes",distance:"Distance",duration:"Duration",reference:"Reference",notes:"Notes"}
function readFile(file: File): Promise<Img> {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error("file_read_failed"));reader.onload=()=>resolve({mimeType:file.type,data:String(reader.result),name:file.name});reader.readAsDataURL(file)})
}
export function ReservationScanner({ctx}:{ctx:CrmCtx}) {
  const cameraInput = useRef<HTMLInputElement>(null)
  const libraryInput = useRef<HTMLInputElement>(null)
  const [images,setImages]=useState<Img[]>([])
  const [items,setItems]=useState<Extracted[]>([])
  const [scanToken,setScanToken]=useState("")
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const [review,setReview]=useState(false)
  const [batchId,setBatchId]=useState("")
  const [savingIndex,setSavingIndex]=useState<number|null>(null)
  const [savedItems,setSavedItems]=useState<Record<number,string>>({})
  const [handedOff,setHandedOff]=useState<Record<number,boolean>>({})
  async function upload(files: FileList|null) {
    if(!files)return
    setError("")
    if(review){setItems([]);setScanToken("");setReview(false);setSavedItems({});setHandedOff({});setBatchId("")}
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
      setItems(Array.isArray(body.bookings)?body.bookings:[]);setScanToken(typeof body.scanToken==="string"?body.scanToken:"");setSavedItems({});setHandedOff({});setBatchId(typeof crypto!=="undefined"&&"randomUUID" in crypto?crypto.randomUUID():Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));setReview(true)
    } catch(e) {
      const code=e instanceof Error?e.message:"scan_failed"
      const messages:Record<string,string>={
        "AI extraction is not configured":"Gemini is not configured on the server. Add GEMINI_API_KEY to Vercel Production, then redeploy.",
        "crm_not_configured":"CRM database connection is not configured.",
        "unauthorized":"Your session expired. Sign in again, then retry the scan.",
        "AI_provider_error":"The AI provider rejected the screenshot. Check provider access, API quota and image format.",
        "vision_provider_rejected":"The vision provider rejected the screenshot. Check API access, quota and image format.",
        "vision_provider_unavailable":"The vision provider could not be reached. Check server connectivity and retry.",
        "extraction_unavailable":"Could not reach the vision provider. Check server network availability and retry.",
        "invalid_extraction_response":"The AI read the image but returned an invalid result. Retry with a clearer dispatch screenshot.",
        "invalid_provider_response":"The AI provider returned an unreadable response. Retry the scan.",
        "request_too_large":"The selected screenshot is too large. Use a smaller image.",
        "image_too_large":"The selected screenshot exceeds the 6 MB limit.",
        "image_type_or_size_invalid":"The selected file does not match its image type or size.",
      }
      setError(tx(messages[code]||`Scan failed (${code}). Check the server configuration and retry.`))
    }
    finally {setBusy(false)}
  }
  function change(i:number,k:string,v:string) {setItems(old=>old.map((item,n)=>n===i?{...item,[k]:v}:item))}
  function openBookingForm(i:number) {
    const item=items[i]
    const passengerName=typeof item.passengerName==="string"?item.passengerName.trim():""
    const passengerPhone=typeof item.passengerPhone==="string"?item.passengerPhone.trim():""
    // §299 LENTE: platform work never creates a client. A Lyft/Uber
    // rider name is not a CRM client (case Mark/Lyft 2026-12-26: a
    // "Mark" Lead with no phone was created for a Lyft job).
    const platformJob=isPlatformSource(item.sourcePlatform)
    const phoneDigits=passengerPhone.replace(/\D/g,"")
    const matchedClient=platformJob?null:passengerName
      ? ctx.findOrCreateClient(passengerName,passengerPhone)
      : phoneDigits.length>=10
        ? ctx.clients.find(client=>client.phone.replace(/\D/g,"").slice(-10)===phoneDigits.slice(-10))||null
        : null
    if (matchedClient?.personCategory === "unclassified") ctx.saveClient(withCategory(matchedClient, "client"))
    const airportText=typeof item.airport==="string"?item.airport.toUpperCase():""
    const airportCode=airportText.match(/\b(JFK|LGA|EWR|ISP|BDL|HVN|HPN)\b/)?.[1]||""
    const extraNotes=[
      item.airport && !airportCode ? "Airport: "+String(item.airport) : "",
      item.sourcePlatform ? "Dispatch platform: "+String(item.sourcePlatform) : "",
      item.onlineBy ? "Online by: "+String(item.onlineBy) : "",
      item.bookingCreatedAt ? "Booking created: "+String(item.bookingCreatedAt) : "",
      item.estimatedArrival ? "Estimated arrival: "+String(item.estimatedArrival) : "",
      item.distance ? "Distance: "+String(item.distance) : "",
      item.duration ? "Duration: "+String(item.duration) : "",
      item.reference ? "Reference: "+String(item.reference) : "",
      item.notes ? String(item.notes) : "",
      !(Number(item.fare)>0) ? "NEEDS REVIEW — fare not visible in screenshot; amount to confirm, never guessed." : "",
    ].filter(Boolean).join("\n")
    const numeric=(value:unknown)=>value===null||value===undefined||value===""?undefined:Number.isFinite(Number(value))?Number(value):undefined
    const prefill:Partial<CRMReservation>={
      clientId:matchedClient?.id||"",
      passengerName,
      passengerPhone,
      serviceDate:typeof item.serviceDate==="string"?item.serviceDate:"",
      pickupTime:typeof item.pickupTime==="string"?item.pickupTime:"",
      pickupKind:item.pickupKind==="airport"?"airport":"standard",
      pickupAddress:typeof item.pickupAddress==="string"?item.pickupAddress:"",
      stopAddress:typeof item.stopAddress==="string"?item.stopAddress:"",
      dropoffAddress:typeof item.dropoffAddress==="string"?item.dropoffAddress:"",
      airport:airportCode,
      airline:typeof item.airline==="string"?item.airline:"",
      flightNumber:typeof item.flightNumber==="string"?item.flightNumber:"",
      flightDate:typeof item.flightDate==="string"?item.flightDate:"",
      scheduledArrival:typeof item.scheduledArrival==="string"?item.scheduledArrival:"",
      terminal:typeof item.terminal==="string"?item.terminal:"",
      gate:typeof item.gate==="string"?item.gate:"",
      ...(numeric(item.passengers)!==undefined?{passengers:Math.max(1,numeric(item.passengers)!)}:{}),
      ...(numeric(item.luggageCount)!==undefined?{luggageCount:Math.max(0,Math.floor(numeric(item.luggageCount)!))}:{}),
      ...(numeric(item.fare)!==undefined&&numeric(item.fare)!>0?{fare:numeric(item.fare)!}:{}),
      ...(numeric(item.tolls)!==undefined?{tolls:numeric(item.tolls)!}:{}),
      ...(numeric(item.tipAmount)!==undefined?{tipAmount:numeric(item.tipAmount)!}:{}),
      ...(numeric(item.waitMinutes)!==undefined?{waitMinutes:String(Math.max(0,numeric(item.waitMinutes)!))}:{}),
      ...(extraNotes?{notes:extraNotes}:{}),
    }
    // §299: handed off to the booking form — this card must not stay
    // open offering to save the same booking again (Miguel 06:44:
    // "se queda abierto"). Buttons for this item close here; saving
    // happens once, in the booking form.
    setHandedOff(old=>({...old,[i]:true}))
    ctx.openReservationForm({prefill})
    ctx.toast(platformJob
      ? tx("Platform job — no client created. Review the details and save the booking.")
      : matchedClient
      ? tx("Passenger linked to a CRM client. Review the details and save the booking.")
      : tx("Choose a CRM client before saving. Complete any missing passenger details first."))
  }
  function changeImageGroup(i:number,imageIndex:number,checked:boolean) {
    setItems(old=>old.map((item,n)=>{
      if(n!==i)return item
      const current=Array.isArray(item.imageIndices)?item.imageIndices as number[]:[]
      const next=checked?[...new Set([...current,imageIndex])]:current.filter(x=>x!==imageIndex)
      return {...item,imageIndices:next.sort((a,b)=>a-b)}
    }))
  }
  async function saveToInbox(i:number) {
    const item=items[i]
    if(!ctx.signedIn||!ctx.ownerId){setError(tx("Sign in to save private scanner evidence."));return}
    if(!scanToken){setError(tx("The extraction signature is missing. Run the scan again."));return}
    const selected=Array.isArray(item.imageIndices)?item.imageIndices as number[]:[]
    if(!selected.length){setError(tx("Confirm at least one screenshot for this booking."));return}
    setSavingIndex(i);setError("")
    try {
      const selectedImages=selected.map(index=>images[index-1]).filter(Boolean)
      if(selectedImages.length!==selected.length)throw new Error("missing_selected_evidence")
      const response=await fetch("/api/crm/reservation-scan/persist",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          scanBatchId:batchId,
          booking:item,
          scanToken,
          bookingIndex:i,
          images:selectedImages.map((im,n)=>({imageIndex:selected[n],mimeType:im.mimeType,name:im.name,data:im.data}))
        })
      })
      const result=await response.json()
      if(!response.ok) {
        if(response.status===409)throw new Error("scanner_schema_not_ready")
        throw new Error(result.error||"scanner_save_failed")
      }
      const message=rowToMessage(result.message) as CRMMessage
      ctx.saveMessage(message)
      setSavedItems(old=>({...old,[i]:message.id}))
      if(result.duplicate)ctx.toast(tx("Possible duplicate found. Existing source opened for review."))
      else ctx.toast(tx("Saved to AI Scanner inbox with private evidence."))
      ctx.goTab("messages")
      ctx.patchUi({laneView:"scanner",msgSel:message.id})
    } catch(e) {
      const code=e instanceof Error?e.message:"scanner_save_failed"
      setError(code==="invalid_or_expired_scan_token" ? tx("The signed extraction expired. Run the scan again.") : code==="scanner_schema_not_ready"
        ? tx("Scanner database migration is not applied yet. Your extraction remains here; no source was saved.")
        : tx("Could not save the source or all private evidence. Nothing was marked as saved; retry is available."))
    } finally {setSavingIndex(null)}
  }
  return <div className="card" style={{padding:12,marginTop:10}}>
    <div className="lab">{tx("AI RESERVATION SCANNER")}</div>
    <p style={{fontSize:12,color:"var(--muted)"}}>{tx("Take a dispatch photo with the camera, or choose existing screenshots. Review and edit every extracted field before saving.")}</p>
    <input ref={cameraInput} type="file" accept="image/*" capture="environment" style={{display:"none"}} aria-label={tx("Take dispatch photo")} onChange={e=>{void upload(e.target.files);e.currentTarget.value=""}} />
    <input ref={libraryInput} type="file" accept="image/jpeg,image/png,image/webp" multiple style={{display:"none"}} aria-label={tx("Choose dispatch screenshots")} onChange={e=>{void upload(e.target.files);e.currentTarget.value=""}} />
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
      <button type="button" className="btn primary" onClick={()=>cameraInput.current?.click()}>{tx("Take photo")}</button>
      <button type="button" className="btn" onClick={()=>libraryInput.current?.click()}>{tx("Choose files")}</button>
    </div>
    {images.length>0&&<div style={{fontSize:12,marginTop:6}}>{images.length} {tx("images selected")} <button className="btn" onClick={()=>{setImages([]);setItems([]);setReview(false);setSavedItems({});setHandedOff({});setBatchId("")}}>{tx("Clear")}</button><ul>{images.map((im,i)=><li key={i}>{i+1}. {im.name}</li>)}</ul></div>}
    {error&&<p style={{color:"var(--red)",fontSize:12}}>{error}</p>}
    <button className="btn primary" style={{marginTop:8}} disabled={!images.length||busy} onClick={()=>void scan()}>{busy?tx("Scanning…"):tx("Extract bookings")}</button>
    {!ctx.signedIn&&<p style={{fontSize:12,color:"var(--muted)"}}>{tx("Sign in is required to save private source evidence.")}</p>}
    {review&&items.map((item,i)=><div key={i} style={{borderTop:"1px solid var(--line)",marginTop:12,paddingTop:10}}>
      <strong>{tx("Booking")} {i+1} · {String(item.sourcePlatform||tx("Platform unknown"))}</strong>
      {Array.isArray(item.missingFields)&&item.missingFields.length>0&&<p style={{fontSize:12,color:"var(--red)"}}>{tx("Missing")}: {item.missingFields.join(", ")}</p>}
      {Array.isArray(item.uncertainFields)&&item.uncertainFields.length>0&&<p style={{fontSize:12,color:"var(--red)"}}>{tx("Needs verification")}: {item.uncertainFields.join(", ")}</p>}
      {keys.filter(k=>k!=="sourcePlatform").map(k=><div key={k} className="fld"><label>{tx(labels[k]||"Platform")}</label><input value={item[k]==null?"":String(item[k])} onChange={e=>change(i,k,e.target.value)} /></div>)}
      <div className="fld">
        <label>{tx("Confirm screenshots belonging to this booking")}</label>
        {images.map((image,n)=><label key={n} style={{display:"flex",gap:8,alignItems:"center",fontSize:12}}>
          <input type="checkbox" checked={Array.isArray(item.imageIndices)&&(item.imageIndices as number[]).includes(n+1)} onChange={e=>changeImageGroup(i,n+1,e.target.checked)} />
          {tx("Image")} {n+1} · {image.name}
        </label>)}
      </div>
      {handedOff[i] ? <div className="notebox">{tx("Opened in the booking form — save it there once. This scanner card is closed for this booking so it cannot be saved twice.")}</div> : <>
      <button type="button" className="btn primary" style={{width:"100%",marginBottom:8}} disabled={!!savedItems[i]} onClick={()=>openBookingForm(i)}>
        {tx("Continue to booking form")}
      </button>
      {savedItems[i] ? <div className="notebox">{tx("Saved to AI Scanner inbox.")}</div> :
        <button className="btn primary" disabled={!ctx.signedIn||savingIndex!==null||!Array.isArray(item.imageIndices)||(item.imageIndices as number[]).length===0} onClick={()=>void saveToInbox(i)}>
          {savingIndex===i?tx("Saving private evidence…"):tx("Save to AI Scanner inbox")}
        </button>}
      </>}
    </div>)}
    {review&&items.length===0&&<p>{tx("No bookings detected.")}</p>}
  </div>
}
