// Canonical G.711 mu-law, mono, 8 kHz. Exact bytes are independently reviewed
// via a deterministic PCM WAV preview, and pinned by the existing asset digest.
// No transcoder dependency, provider call, file header sent to carrier or resampling.
export const TELEPHONY_SAMPLE_RATE=8000;
export const TELEPHONY_CODEC='mulaw8k';
export const TELEPHONY_AUDIO_TYPE='audio/mulaw';
export const TELEPHONY_MAX_BYTES=524288;
const minimum=160;
const fail=()=>{throw Error('invalid_behavior_telephony_audio')};
const ascii=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n));
export function validTelephonyAudio(b){
 if(!(b instanceof Uint8Array)||b.length<minimum||b.length>TELEPHONY_MAX_BYTES)return false;
 // Reject accidental container/HTML/JSON bodies. G.711 has no header; the
 // listening review is required to establish intelligibility and content.
 return !['RIFF','RIFX','OggS','fLaC','ID3','<htm','<!DO','{"er','{"au'].some(h=>ascii(b,0,h.length)===h);
}
export function encodeMuLaw(sample){
 if(!Number.isInteger(sample)||sample<-32768||sample>32767)fail();
 let magnitude=Math.min(Math.abs(sample),32635)+132,segment=7;
 for(let mask=0x4000;segment>0&&(magnitude&mask)===0;mask>>=1)segment--;
 return (~((sample<0?128:0)|(segment<<4)|((magnitude>>(segment+3))&15)))&255;
}
export function decodeMuLaw(byte){
 if(!Number.isInteger(byte)||byte<0||byte>255)fail();
 const u=(~byte)&255,mag=(((u&15)<<3)+132)<<((u>>4)&7);
 return (u&128)?132-mag:mag-132;
}
// Only standard RIFF/WAVE, signed little-endian PCM, mono, 8 kHz, 16-bit.
// Parse chunks, not assumed fixed offsets. Reject duplicate data, malformed
// padding, arbitrary compression, stereo, RF64, sample-rate conversion.
export function telephonyAudioFromWav(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<44||bytes.length>TELEPHONY_MAX_BYTES*2+65536||
  ascii(bytes,0,4)!=='RIFF'||ascii(bytes,8,4)!=='WAVE')fail();
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(d.getUint32(4,true)!==bytes.length-8)fail();
 let fmt=false,offset=-1,size=0,count=0;
 for(let i=12;i<bytes.length;){
  if(++count>64||i+8>bytes.length)fail();
  const id=ascii(bytes,i,4),n=d.getUint32(i+4,true),p=i+8,end=p+n,next=end+(n&1);
  if(end>bytes.length||next>bytes.length)fail();
  if(id==='fmt '){
   if(fmt||n!==16&&n!==18||d.getUint16(p,true)!==1||d.getUint16(p+2,true)!==1||
    d.getUint32(p+4,true)!==8000||d.getUint32(p+8,true)!==16000||d.getUint16(p+12,true)!==2||d.getUint16(p+14,true)!==16||
    n===18&&d.getUint16(p+16,true)!==0)fail();
   fmt=true;
  }else if(id==='data'){
   if(offset!==-1||!fmt||n%2||n/2<minimum||n/2>TELEPHONY_MAX_BYTES)fail();
   offset=p;size=n;
  }
  i=next;
 }
 if(!fmt||offset===-1)fail();
 const out=new Uint8Array(size/2);
 for(let i=0;i<out.length;i++)out[i]=encodeMuLaw(d.getInt16(offset+i*2,true));
 if(!validTelephonyAudio(out))fail();
 return out;
}
export function telephonyAudioPreview(bytes){
 if(!validTelephonyAudio(bytes))fail();
 const b=new Uint8Array(44+2*bytes.length),d=new DataView(b.buffer);
 const put=(i,s)=>{for(let j=0;j<s.length;j++)b[i+j]=s.charCodeAt(j)};
 put(0,'RIFF');d.setUint32(4,b.length-8,true);put(8,'WAVE');put(12,'fmt ');
 d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
 d.setUint32(24,8000,true);d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);
 put(36,'data');d.setUint32(40,2*bytes.length,true);
 for(let i=0;i<bytes.length;i++)d.setInt16(44+i*2,decodeMuLaw(bytes[i]),true);
 return b;
}
// Silence is G.711 positive zero; base64 frames are raw samples, not WAV.
export function telephonySilence(ms){
 if(!Number.isInteger(ms)||ms<0||ms>1000)fail();
 return new Uint8Array(ms*8).fill(255);
}
export function telephonyFrameBase64(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<1||bytes.length>1600)fail();
 let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);
}
