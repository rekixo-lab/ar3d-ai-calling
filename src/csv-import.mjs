// Small, dependency-free RFC4180 CSV parser for controlled CRM imports.
// It intentionally does NOT treat a client declaration or Excel file as proof of call consent.
import {normalizeIndianPhone} from './core.mjs';

export const MAX_CSV_BYTES=512000;
export const MAX_CSV_ROWS=1000;
const HEADERS=Object.freeze({
  name:['name','customer name','client name','full name','customer'],
  mobile:['mobile','mobile number','phone','phone number','contact','contact number','number','whatsapp number'],
  location:['location','preferred location','interested location','project location','area'],
  budgetMin:['budget min','min budget','minimum budget','budget from'],
  budgetMax:['budget max','max budget','maximum budget','budget','budget to'],
  requirement:['requirements','requirement','notes','customer requirement','plot requirement'],
  customerSegment:['customer segment','customer type','lead type','contact type','customer category'],
  plotSize:['plot size','preferred plot size','plot size preference','size requirement','area requirement'],
  visitDate:['visit date preference','preferred visit date','visit date'],
  leadSource:['lead source','data source','where data came from','source detail'],
  sourceReference:['source reference','lead source reference','source id','lead reference'],
  enquiryDate:['enquiry date','inquiry date','lead date','customer enquiry date'],
  consentDeclared:['consent declared','consent given','calling consent','permission given','consent status'],
  consentType:['consent type','permission type'],
  consentPurpose:['consent purpose','calling purpose','purpose code'],
  consentChannel:['consent channel','permission channel','consent captured via'],
  consentEvidenceReference:['consent evidence reference','consent reference','evidence reference','consent form id'],
  consentCapturedAt:['consent captured at','consent date','permission date','consent given at'],
  consentExpiresAt:['consent expires at','consent expiry','permission expiry'],
  doNotCall:['do not call','dnd','customer opt out','opt out','opted out','stop calls'],
});
function normalizeHeader(s){return String(s).trim().toLowerCase().replace(/[\s_-]+/g,' ')}
function csvCells(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_CSV_BYTES)
    throw Error('CSV file too large (maximum 512 KB)');
  const source=text.replace(/^\uFEFF/,'');
  if(!source.trim())throw Error('CSV file is empty');
  const rows=[];let row=[],cell='',quoted=false,closed=false;
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(quoted){
      if(ch==='"'){
        if(source[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}
      }else cell+=ch;
    }else if(ch==='"'){
      if(closed||cell.trim())throw Error('Malformed CSV: misplaced quote');
      quoted=true;
    }else if(ch===','){
      row.push(cell.trim());cell='';closed=false;
    }else if(ch==='\n'||ch==='\r'){
      row.push(cell.trim());cell='';closed=false;
      if(row.some(v=>v!==''))rows.push(row);
      row=[];
      if(ch==='\r'&&source[i+1]==='\n')i++;
    }else{
      if(closed&&!/\s/.test(ch))throw Error('Malformed CSV: content after quote');
      if(!closed)cell+=ch;
    }
    if(cell.length>3000)throw Error('CSV cell too long');
    if(rows.length>MAX_CSV_ROWS+1)throw Error('Too many CSV rows (maximum 1000)');
  }
  if(quoted)throw Error('Malformed CSV: unclosed quote');
  row.push(cell.trim());
  if(row.some(v=>v!==''))rows.push(row);
  if(rows.length<2)throw Error('CSV must have a header and at least one customer');
  if(rows.length>MAX_CSV_ROWS+1)throw Error('Too many CSV rows (maximum 1000)');
  if(rows[0].length>24)throw Error('Too many columns');
  return rows;
}
function money(raw){
  if(!raw)return null;
  const cleaned=String(raw).replace(/[₹,\s]/g,'');
  if(!/^\d{1,13}$/.test(cleaned))throw Error('Budget must be a whole INR amount (example: 1500000)');
  const value=Number(cleaned);
  if(!Number.isSafeInteger(value)||value>1000000000000)throw Error('Budget out of range');
  return value;
}
function parseSegment(raw,line){
  const s=String(raw||'').trim().toLowerCase().replace(/[\s_-]+/g,' ');
  if(!s||['unclassified','unspecified','not sure'].includes(s))return 'unclassified';
  if(['prior inquiry','previous inquiry','existing','known','old customer','existing customer'].includes(s))return 'prior_inquiry';
  if(['unknown contact','unknown','new','new customer','cold lead'].includes(s))return 'unknown_contact';
  throw Error('CSV row '+line+': invalid customer type');
}
function parseVisitDate(raw,line){
  if(!raw)return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))throw Error('CSV row '+line+': date must be YYYY-MM-DD');
  const d=new Date(raw+'T00:00:00.000Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==raw)
    throw Error('CSV row '+line+': invalid date');
  return raw;
}
function parseDateTime(raw,line,label,{endOfDay=false}={}){
  if(!raw)return null;
  if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){
    // Date-only customer evidence is India-local, not UTC. Expiry dates
    // remain valid through the end of that local calendar day.
    const value=raw+(endOfDay?'T23:59:59.999+05:30':'T00:00:00.000+05:30');
    const date=new Date(value);
    if(!Number.isFinite(date.getTime())||
       new Date(date.getTime()+330*60000).toISOString().slice(0,10)!==raw)
      throw Error('CSV row '+line+': invalid '+label);
    return date.toISOString();
  }
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(raw)||!Number.isFinite(Date.parse(raw)))
    throw Error('CSV row '+line+': '+label+' must be YYYY-MM-DD or ISO datetime with timezone');
  return new Date(raw).toISOString();
}
function yesNo(raw,line,label,{blank='unknown'}={}){
  const value=String(raw||'').trim().toLowerCase();
  if(!value)return blank;
  if(['yes','y','true','1','granted','allowed','given'].includes(value))return 'yes';
  if(['no','n','false','0','denied','not given','not allowed'].includes(value))return 'no';
  if(['unknown','not sure','na','n/a','pending'].includes(value))return 'unknown';
  throw Error('CSV row '+line+': '+label+' must be Yes, No or Unknown');
}
function consentType(raw,line){
  const value=String(raw||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
  if(!value)return null;
  if(['explicit','inferred','service'].includes(value))return value;
  throw Error('CSV row '+line+': consent type must be explicit, inferred or service');
}
function consentChannel(raw,line){
  const value=String(raw||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
  if(!value)return null;
  const aliases={website:'website_form',form:'website_form',signed:'signed_form',call:'phone',voice:'phone',existing:'existing_relationship'};
  const normalized=aliases[value]||value;
  if(['website_form','signed_form','in_person','phone','whatsapp','sms','email','referral','existing_relationship','other'].includes(normalized))return normalized;
  throw Error('CSV row '+line+': invalid consent channel');
}
function purposeCode(raw,line){
  const value=String(raw||'').trim().toLowerCase().replace(/[\s-]+/g,'_');
  if(!value)return null;
  if(!/^[a-z][a-z0-9_]{2,63}$/.test(value))throw Error('CSV row '+line+': invalid consent purpose code');
  return value;
}
export const IMPORT_FIELDS=Object.freeze(Object.keys(HEADERS));
export function parseLeadCsv(csv,{columnMap,headersOnly=false,requireFirstPartyFields=false}={}){
  const rows=csvCells(csv),rawHead=rows.shift(),head=rawHead.map(normalizeHeader);
  if(headersOnly){
    if(rows.some(row=>row.length!==head.length))throw Error('CSV column count mismatch');
    if(rawHead.some(x=>x.length>160||/[\u0000-\u001f\u007f]/u.test(x)))throw Error('Invalid import header');
    return {columns:rawHead.map((label,index)=>({index,label:label||'Column '+(index+1)})),fields:[...IMPORT_FIELDS]};
  }
  const positions={};
  if(columnMap!==undefined){
    if(!columnMap||typeof columnMap!=='object'||Array.isArray(columnMap)||
       Object.keys(columnMap).some(k=>!IMPORT_FIELDS.includes(k))||
       !Object.hasOwn(columnMap,'name')||!Object.hasOwn(columnMap,'mobile')||
       Object.values(columnMap).some(i=>!Number.isInteger(i)||i<0||i>=head.length)||
       new Set(Object.values(columnMap)).size!==Object.values(columnMap).length)
      throw Error('Invalid column mapping: select distinct Name and Mobile columns and optional supported fields');
    for(const field of IMPORT_FIELDS)positions[field]=Object.hasOwn(columnMap,field)?columnMap[field]:-1;
  }else for(const [field,aliases] of Object.entries(HEADERS)){
    const found=head.map((v,i)=>aliases.includes(v)?i:-1).filter(i=>i!==-1);
    if(found.length>1)throw Error('Duplicate CSV header for '+field);
    positions[field]=found[0]??-1;
  }
  if(positions.name<0)throw Error('Missing Name column');
  if(positions.mobile<0)throw Error('Missing Mobile Number column');
  if(requireFirstPartyFields&&positions.leadSource<0)throw Error('Missing Lead Source column');
  if(requireFirstPartyFields&&positions.consentDeclared<0)throw Error('Missing Consent Declared column');
  const seen=new Set();const parsed=[];
  for(let i=0;i<rows.length;i++){
    const cells=rows[i],line=i+2;
    if(cells.length!==head.length)throw Error('CSV row '+line+': column count mismatch');
    const get=f=>positions[f]<0?'':String(cells[positions[f]]||'').trim();
    let mobile;
    try{mobile=normalizeIndianPhone(get('mobile'))}catch{throw Error('CSV row '+line+': invalid mobile number')}
    if(seen.has(mobile))throw Error('CSV row '+line+': repeated mobile number within file');
    seen.add(mobile);
    const name=get('name'),location=get('location'),requirement=get('requirement');
    const plotSize=get('plotSize'),customerSegment=parseSegment(get('customerSegment'),line);
    const visitDatePreference=parseVisitDate(get('visitDate'),line);
    const leadSource=get('leadSource'),sourceReference=get('sourceReference');
    if(requireFirstPartyFields&&!leadSource)throw Error('CSV row '+line+': Lead Source is required');
    if(requireFirstPartyFields&&!get('consentDeclared'))throw Error('CSV row '+line+': Consent Declared is required; use Yes, No or Unknown');
    const enquiryDate=parseVisitDate(get('enquiryDate'),line);
    const consentDeclared=yesNo(get('consentDeclared'),line,'consent declaration');
    const consentTypeValue=consentType(get('consentType'),line);
    const consentPurposeValue=purposeCode(get('consentPurpose'),line);
    const consentChannelValue=consentChannel(get('consentChannel'),line);
    const consentEvidenceReference=get('consentEvidenceReference');
    const consentCapturedAt=parseDateTime(get('consentCapturedAt'),line,'consent captured date');
    const consentExpiresAt=parseDateTime(get('consentExpiresAt'),line,'consent expiry',{endOfDay:true});
    const doNotCall=yesNo(get('doNotCall'),line,'Do Not Call',{blank:'no'})==='yes';
    if(plotSize.length>120||/[\u0000-\u001f]/u.test(plotSize))
      throw Error('CSV row '+line+': invalid plot size');
    if(leadSource.length>80||/[\u0000-\u001f]/u.test(leadSource))
      throw Error('CSV row '+line+': invalid lead source');
    if(sourceReference.length>160||(sourceReference.length>0&&sourceReference.length<4)||/[\u0000-\u001f]/u.test(sourceReference))
      throw Error('CSV row '+line+': invalid source reference');
    if(consentEvidenceReference.length>160||(consentEvidenceReference.length>0&&consentEvidenceReference.length<4)||/[\u0000-\u001f]/u.test(consentEvidenceReference))
      throw Error('CSV row '+line+': invalid consent evidence reference');
    if(consentDeclared==='yes'&&(!consentTypeValue||!consentPurposeValue||!consentChannelValue||!consentEvidenceReference||!consentCapturedAt))
      throw Error('CSV row '+line+': Yes consent requires type, purpose, channel, evidence reference and captured date');
    if(consentDeclared!=='yes'&&(consentTypeValue||consentPurposeValue||consentChannelValue||consentEvidenceReference||consentCapturedAt||consentExpiresAt))
      throw Error('CSV row '+line+': consent details are only allowed when consent is Yes');
    if(['inferred','service'].includes(consentTypeValue)&&!consentExpiresAt)
      throw Error('CSV row '+line+': inferred/service consent requires an expiry date');
    if(consentCapturedAt&&Date.parse(consentCapturedAt)>Date.now()+60000)
      throw Error('CSV row '+line+': consent capture date cannot be in the future');
    if(consentExpiresAt&&consentCapturedAt&&Date.parse(consentExpiresAt)<=Date.parse(consentCapturedAt))
      throw Error('CSV row '+line+': consent expiry must be after capture date');
    if(!name||/[\u0000-\u001f\u007f]/u.test(name))
      throw Error('CSV row '+line+': customer name is required and must be printable');
    if(/[\u0000-\u001f\u007f]/u.test(location))
      throw Error('CSV row '+line+': invalid location');
    if(name.length>120||location.length>160||requirement.length>1000)
      throw Error('CSV row '+line+': text field too long');
    let min,max;
    try{min=money(get('budgetMin'));max=money(get('budgetMax'))}
    catch(e){throw Error('CSV row '+line+': '+e.message)}
    if(min!==null&&max!==null&&min>max)throw Error('CSV row '+line+': minimum budget exceeds maximum');
    parsed.push({name,mobile,location:location||null,budgetMinInr:min,budgetMaxInr:max,requirement:requirement||null,
      customerSegment,plotSizePreference:plotSize||null,visitDatePreference,leadSource:leadSource||null,
      sourceReference:sourceReference||null,enquiryDate,consentDeclared,consentType:consentTypeValue,
      consentPurpose:consentPurposeValue,consentChannel:consentChannelValue,
      consentEvidenceReference:consentEvidenceReference||null,consentCapturedAt,consentExpiresAt,doNotCall});
  }
  return parsed;
}
