export const homepageCss=`
@font-face{font-family:Geist;src:url('/fonts/geist-1.9.2.woff2') format('woff2');font-weight:100 900;font-display:swap}
:root{--ink:#101016;--muted:#6d6c7c;--purple:#7950df;--line:#e3e1eb;--paper:#fcfcfe;color:var(--ink);background:var(--paper);font:16px/1.5 Geist,system-ui,sans-serif}

*{box-sizing:border-box}
body{margin:0}
html{scroll-padding-top:88px}
a{color:inherit;text-decoration:none}
button,input,select,textarea{font:inherit}
button,summary,select{cursor:pointer}
button{color:inherit}
button,a,input,textarea,select,summary{outline-offset:4px}
button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid #a785ff}
h1,h2,h3,p{margin:0}
p,small{color:var(--muted)}
em{color:var(--purple);font-style:normal}
svg{width:18px;height:18px;flex:none}
header{position:sticky;top:0;z-index:5;padding:12px 20px 0;pointer-events:none}
.topbar{pointer-events:auto;max-width:1160px;margin:auto;display:flex;align-items:center;gap:24px;height:60px;padding:0 8px 0 20px;background:#fffffff5;border:1px solid var(--line);border-radius:40px;box-shadow:0 3px 12px #15121e0c;font-size:14px}
.wordmark{font-size:20px;letter-spacing:-1.4px}
.wordmark span{color:var(--purple)}
nav{display:flex;align-items:center;gap:28px}
.signin{margin-left:auto}
.primary{background:var(--purple);color:white;padding:10px 18px;border-radius:30px;font-weight:600;box-shadow:0 5px 13px #7950df40}
.mobilemenu{display:none}

.hero{text-align:center;background:radial-gradient(ellipse at 50% 65%,#a381ed27,transparent 65%);position:relative;isolation:isolate}
.hero:before{content:'';position:absolute;inset:0;z-index:-1;background-image:linear-gradient(90deg,#19152415 1px,transparent 1px),linear-gradient(#19152415 1px,transparent 1px);background-size:56px 56px;mask-image:radial-gradient(ellipse 82% 65% at 50% 1%,black 20%,transparent 90%)}
.hero-inner{max-width:1200px;margin:auto;padding:56px 32px;display:flex;flex-direction:column;align-items:center}
.language-badge,.hero-note,.pill{display:inline-flex;align-items:center;gap:14px;border:1px solid var(--line);border-radius:30px;background:white;padding:5px 14px;font-size:14px;box-shadow:0 3px 8px #15121e0a}
.language-badge{height:36px}
.language-badge span,.hero-inner>small{color:var(--muted)}
.language-badge a{color:var(--purple);border-left:1px solid var(--line);padding-left:12px}
.language-badge .sound{border-radius:50%;background:var(--purple);color:white;padding:1px 6px}
.hero h1{font-size:clamp(48px,6.1vw,76px);font-weight:600;line-height:1.02;letter-spacing:-.045em;margin-top:24px}
.subtitle{font-size:clamp(24px,3vw,40px);line-height:1.2;font-weight:600;letter-spacing:-.05em;margin:12px 0 28px}

.channel-strip,.channel-tabs{display:flex}
.channel-strip{width:min(100%,1000px);border:1px solid var(--line);border-radius:16px;background:white;overflow:hidden;box-shadow:0 3px 8px #2112300a}
.channel-strip a,.channel-tabs button{flex:1;display:flex;align-items:center;gap:12px;border:0;padding:13px 20px;background:transparent;text-align:left}
.channel-strip a+a{border-left:1px solid var(--line)}
.channel-strip svg,.channel-tabs svg{box-sizing:content-box;padding:8px;border-radius:8px;background:#f1ebff;color:var(--purple)}
.channel-strip b,.channel-tabs b{font-size:15px}
.channel-strip small,.channel-tabs small{display:block;font-size:13px}

#builder{width:100%;margin:40px 0 24px;padding:28px;color:white;text-align:left;border:6px solid #fcfcfe;border-radius:28px;background:radial-gradient(ellipse at 60% 14%,#44306480,transparent 31%),linear-gradient(135deg,#2d1b54,#100a20 90%);box-shadow:0 32px 65px -23px #53379185}
.prompt-head{display:flex;align-items:center;gap:14px;font-weight:600;font-size:20px;letter-spacing:-.03em}
.language,.language select{color:#c3a9ef}
.language select,.pill select{border:0;background:transparent;font-weight:600}
.language select option{color:var(--ink)}
textarea{resize:vertical}
#brief{width:100%;height:162px;padding:14px 16px;margin:16px 0 0;display:block;background:#ffffff12;border:1px solid #ffffff22;color:white;border-radius:16px}
#brief::placeholder{color:#b8adc3}
.suggest,.builder-actions,.suggest button,#dictate{display:flex;align-items:center}
.suggest{gap:8px;margin-top:12px;flex-wrap:wrap}
.suggest button,#dictate{gap:6px;color:#e4ddeb;font-size:13px;background:#ffffff10;border:1px solid #ffffff30;border-radius:28px;padding:6px 12px}
.suggest svg{width:13px;height:13px}
.builder-actions{margin-top:24px;justify-content:space-between}
.build{border:0;border-radius:12px;background:white;padding:14px 22px;color:#211337;font-size:15px}
.builder-actions #dictate{padding:6px 16px 6px 8px;text-align:left;background:#8654df24}
.builder-actions svg{box-sizing:content-box;padding:8px;background:var(--purple);border-radius:50%}
#dictate small{display:block;color:#c0b3cf}
.hero-note{padding:9px 16px}
.hero-inner>small{margin-top:9px}
#voice-status:not(:empty){margin-top:12px;color:white}

.wrap{width:min(calc(100% - 64px),1136px);margin:auto}
section.wrap,.tint{padding-block:64px}
.tint{background:#f6f6f9;border-block:1px solid var(--line)}
.center{text-align:center}
h2{font-size:clamp(30px,3.5vw,48px);letter-spacing:-.052em;line-height:1.08;margin:0 0 22px}
h3{font-size:22px;line-height:1.2;letter-spacing:-.035em;margin:10px 0}
.pill{margin-bottom:28px}
.journey,.split{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:45px}
.journey{max-width:910px;margin:auto;text-align:left}
.phone,.card,.tiles article,.split{background:white;border:1px solid var(--line);border-radius:22px;padding:26px;box-shadow:0 6px 24px #1d103408}
.phone{max-width:330px;margin:auto;border:6px solid #26222f;border-radius:36px;background:#f7f4fc}
.avatar{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;margin:8px auto;background:#e9dffe;color:#5b34b4;font-weight:bold}
.phone h3,.phone>small:nth-of-type(2){text-align:center;display:block}
#messages p{background:white;border-radius:14px;padding:10px;margin:12px 24px 0 0;font-size:14px;color:#32293e}
#messages p:nth-child(even){background:#ede2ff;margin:12px 0 0 24px}
.tag,.eyebrow{color:#6441bb;font-size:14px;font-weight:bold}
.tag{background:#ede6fa;border-radius:20px;padding:5px 10px}
dl{display:grid;grid-template-columns:1fr 1fr;margin:25px 0}
dt,dd{padding:10px 0;border-bottom:1px solid var(--line);margin:0}
dt{color:var(--muted)}
.voice-grid,.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:24px}
.voice{display:flex;flex-direction:column;align-items:flex-start}
.voice p{margin:4px 0 14px}
.voice button,.button{border:0;border-radius:24px;padding:9px 14px;font-weight:600}
.voice button{background:#f1ebff;color:#6135bc;margin-top:auto}
.voice details{margin-top:10px;font-size:14px}
.eyebrow{display:block;margin-bottom:14px}
.channel-tabs{gap:12px;margin-bottom:18px}
.channel-tabs button{border:1px solid var(--line);border-radius:16px}
.channel-tabs [aria-pressed=true]{background:#f0eafb;border-color:#ac8fea}
.split{background:#f6f3fc;padding:40px}
.split li{margin:10px 0}
.tiles{text-align:left}
.tiles article a,.brief-details summary,#application>a{color:#6640bb}
.tiles article a{display:inline-block;margin-top:16px}
#application{max-width:720px;margin:32px auto 0;padding:28px;border:1px solid var(--line);border-radius:20px;text-align:left;background:white;display:grid;gap:16px}
.fields{display:grid;grid-template-columns:1fr 1fr;gap:14px}
#application label{display:block;font-size:14px;font-weight:600}
#application input:not([type=checkbox]),#application select,#application textarea{display:block;width:100%;border:1px solid #ccc7d6;border-radius:8px;padding:10px;background:white;margin-top:5px}
.brief-details label{margin:12px 0}
.button{background:var(--purple);color:white;justify-self:start}
.policy-footer{border-top:1px solid var(--line);padding:36px 0}
.policy-footer .wrap,.foot-links{display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap}
.foot-brand small{display:block}
.foot-links{font-size:14px;align-items:center}
button:hover{filter:brightness(.96)}
nav a:hover,.foot-links a:hover{text-decoration:underline}

.code-example{padding:24px;border-radius:18px;background:#211537;color:white}
.code-example small,.code-example p{color:#d1c2df}
.code-example pre{white-space:pre-wrap}
.directory{padding:50px 0 24px;border-top:1px solid var(--line);background:white}
.foot-grid{display:grid;grid-template-columns:2fr repeat(4,1fr);gap:24px}
.foot-grid b,.foot-grid a{display:block;margin-bottom:7px}
.foot-grid p{max-width:240px}
.foot-grid a,.legal{font-size:14px}
.foot-grid .wordmark{font-size:22px}
.legal{display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:26px;padding-top:18px;border-top:1px solid var(--line)}
.legal small{margin-right:auto}
.detail h1{max-width:850px}
.detail p{font-size:20px;max-width:670px;margin:18px auto 24px}
.detail .hero-inner{min-height:0;padding-block:72px}
.card a,#channel-explore{display:inline-block;margin-top:14px;color:var(--purple);font-weight:600}
@media(max-width:700px){.foot-grid{grid-template-columns:1fr 1fr}
.foot-grid>div:first-child{grid-column:1/-1}
}

@media(max-width:960px){header{padding:0}
.topbar{border-radius:0;border-width:0 0 1px;height:56px;gap:12px;padding:0 16px}
.topbar>nav,.signin{display:none}
.primary{margin-left:auto;border-radius:9px}
.mobilemenu{display:block}
.mobilemenu summary{list-style:none;font-size:20px;padding:6px}
.mobilemenu nav{position:absolute;top:56px;right:12px;display:grid;gap:0;min-width:180px;padding:10px;background:white;border:1px solid var(--line);border-radius:16px}
.mobilemenu nav a{padding:9px}
.mobilemenu:not([open]) nav{display:none}
.voice-grid{grid-template-columns:repeat(2,1fr)}
}

@media(max-width:640px){html{scroll-padding-top:62px}
.wordmark{font-size:16px}
.primary{font-size:13px;padding:8px 12px}
.hero-inner{padding:32px 20px 78px;min-height:calc(100svh - 72px);justify-content:center}
.language-badge{padding:0;background:none;border:0;box-shadow:none;gap:8px;font-size:13px}
.language-badge .sound,.language-badge a,.channel-strip,.suggest,.build b,#dictate span{display:none}
.hero h1{font-size:11.5vw;max-width:9em;margin-top:20px;line-height:1.02}
.subtitle{font-size:4.35vw;margin:12px 0 0;letter-spacing:-.015em}
.hero-note{border:0;background:none;box-shadow:none;padding:0;font-size:14px}
.hero-inner>small{font-size:13px}
#builder{position:relative;padding:18px 20px 16px;border:0;border-radius:24px;margin:34px 0 18px}
.prompt-head{font-size:18px}
.language{position:absolute;bottom:28px;left:20px;font-size:14px}
.builder-actions{justify-content:flex-end;gap:10px;margin:6px 0 0}
.build,.builder-actions #dictate{width:46px;height:46px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;font-size:22px}
.builder-actions #dictate{background:#ffffff16}
.builder-actions svg{padding:0;background:none}
.language{top:170px;bottom:auto}
#brief{height:90px;resize:none;margin:8px 0 0;padding:0;border:0;background:none;font-size:15px}
.wrap{width:calc(100% - 40px)}
section.wrap,.tint{padding-block:44px}
.journey,.split,.tiles,.fields,.voice-grid{grid-template-columns:1fr}
.journey,.split{gap:18px}
.channel-tabs button{justify-content:center;padding:10px 4px}
.channel-tabs small,.channel-tabs svg{display:none}
.channel-tabs b{font-size:12px}
.split,#application{padding:20px}
.tiles{gap:10px}
.card{padding:20px}
.voice-grid{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}
}


.language-badge b{min-width:76px;text-align:center}.wave{display:inline-flex;gap:2px;align-items:center;height:18px}.wave i{height:60%;width:3px;background:#a786ee;border-radius:4px}.wave i:nth-child(even){height:96%}.wave i:nth-child(3){height:76%}
.language-badge .sound{height:24px;width:24px;display:grid;place-items:center;padding:0}.sound svg{width:14px;height:14px}
.journey{max-width:1040px;grid-template-columns:268px minmax(0,1fr);gap:40px}.phone{width:268px;min-height:540px;position:relative;padding:18px 13px;color:white;border:10px solid #101015;border-radius:46px;background:radial-gradient(ellipse at top,#3a2470,#1b1031 50%,#0e0820);box-shadow:0 26px 65px -22px #2c155c80}.phone:before{content:'';display:block;width:68px;height:16px;background:#0b0a10;border-radius:20px;position:absolute;top:9px;left:50%;transform:translateX(-50%)}.phone small{color:#e1d9ed}.phone .avatar{margin-top:22px;background:#7856ae;color:white}
#messages p{background:#ffffff15;color:white;border:1px solid #ffffff15}#messages p:nth-child(even){background:#7549c1}.crm{overflow:hidden;position:relative}.crm .tag:before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:#17a06e;margin-right:6px}
@media(max-width:700px){.journey{grid-template-columns:1fr}.language-badge .wave,.language-badge .sound{display:none}.language-badge b{min-width:54px}}
@media(prefers-reduced-motion:no-preference){
@keyframes enterHero{from{opacity:0;filter:blur(4px);transform:translateY(18px)}to{opacity:1;filter:none;transform:none}}
.hero-inner>:nth-child(-n+5){animation:enterHero .8s cubic-bezier(.2,.7,.2,1) both}
.hero-inner>:nth-child(1){animation-delay:50ms}.hero-inner>:nth-child(2){animation-delay:150ms}.hero-inner>:nth-child(3){animation-delay:250ms}.hero-inner>:nth-child(4){animation-delay:380ms}.hero-inner>:nth-child(5){animation-delay:500ms}
@keyframes voiceBar{to{transform:scaleY(.35)}}.wave i{animation:voiceBar .6s ease-in-out infinite alternate}.wave i:nth-child(2n){animation-delay:-.3s}.wave i:nth-child(3n){animation-delay:-.5s}
@keyframes wordEntry{from{opacity:.25;transform:translateY(6px)}}.word-entry{animation:wordEntry .32s ease-out}
@keyframes conversationEntry{from{opacity:0;transform:translateY(8px) scale(.96)}}.in-view #messages p{animation:conversationEntry .32s both}.in-view #messages p:nth-child(2){animation-delay:.65s}.in-view #messages p:nth-child(3){animation-delay:1.3s}.in-view #messages p:nth-child(4){animation-delay:1.95s}
@keyframes signalRing{from{box-shadow:0 0 0 0 #149e6a73}to{box-shadow:0 0 0 12px transparent}}.in-view .tag:before{animation:signalRing 1.4s ease-out 2s 2}
@keyframes sheen{from{transform:translateX(-110%)}to{transform:translateX(110%)}}.in-view .crm:after{content:'';pointer-events:none;position:absolute;inset:0;background:linear-gradient(110deg,transparent 34%,#9370db16,transparent 66%);animation:sheen 1s ease-out 2s both}
.primary,.build,.suggest button,.channel-tabs button,.topbar nav a{transition:transform .2s,box-shadow .2s,background-color .2s}.primary:active,.build:active,.suggest button:active{transform:scale(.98)}.topbar nav a:hover{background:#f3edfc;border-radius:18px;box-shadow:0 0 0 7px #f3edfc;text-decoration:none}
}
.resource-main{padding-block:48px 90px;min-height:70vh}.resource-main h1{font-size:clamp(2.3rem,5vw,4.2rem);line-height:1.05;letter-spacing:-.05em;margin:18px 0 30px;text-wrap:balance}
.crumbs,.sources{color:var(--muted);font-size:.9rem}.crumbs a,.read-next a,.sources a,.library-results a:hover,.browse-link{color:var(--purple)}.reading{max-width:780px}.reading p{font-size:1.1rem;line-height:1.75}.reading p.opening{font-size:1.35rem;color:var(--ink)}.reading h2{font-size:1.65rem;margin:36px 0 12px}.read-next,.library-categories{display:grid;gap:10px;align-content:start}.library-layout{display:grid;grid-template-columns:210px 1fr;gap:40px}.library-search{margin-bottom:18px}.library-search label{font-weight:600}.library-search div{display:flex;gap:8px;margin-top:6px}.library-search input{width:min(100%,520px);min-width:0;border:1px solid var(--line);border-radius:10px;padding:9px 12px}.library-results{padding:0;list-style:none}.library-results li{padding:12px 0;border-bottom:1px solid var(--line)}.resource-pager{display:flex;gap:18px}.resource-pager a{color:var(--purple)}.library-categories a:hover{text-decoration:underline}
.product-menu{position:relative}.product-menu summary{font-weight:500;list-style:none;cursor:pointer}.product-menu summary:after{content:'⌄';margin-left:6px}.product-menu div{position:absolute;top:calc(100% + 12px);left:-12px;background:white;padding:12px;border:1px solid var(--line);border-radius:14px;min-width:180px;box-shadow:0 12px 32px #20103418}.product-menu a{display:block;padding:7px}.mobilemenu .product-menu div{position:static;border:0;box-shadow:none;padding:0}.mobilemenu .product-menu summary{font-size:14px;padding:9px}
.demo-language .pill{display:none}.language-pills{display:inline-flex;flex-wrap:wrap;gap:4px;margin-bottom:24px;border-radius:30px;border:1px solid var(--line);padding:4px;background:#fff}.language-pills button{border:0;border-radius:24px;background:none;padding:8px 13px}.language-pills button[aria-pressed=true]{color:white;background:var(--purple)}.browse-link{display:inline-block;margin-top:18px}.foot-grid{grid-template-columns:1.6fr repeat(5,1fr)}
@media(max-width:700px){.library-layout{grid-template-columns:1fr;gap:20px}.library-categories{display:flex;flex-wrap:wrap;gap:6px 14px}.foot-grid{grid-template-columns:1fr 1fr}.demo-language .pill{display:inline-flex}.language-pills{display:none}}

.channel-strip a:hover{background:#faf7ff}.channel-strip a{font-family:inherit;color:var(--ink)}
.outcome-strip,.data-flow{display:flex;gap:12px;flex-wrap:wrap;margin-top:20px}.outcome-strip span{padding:6px 10px;border:1px solid #cfe8da;background:#f3fcf7;color:#226c49;border-radius:10px;font-size:14px}.data-flow{justify-content:center;align-items:center;gap:24px;text-align:left}.data-flow small,.action-map small{display:block}.data-flow small{text-transform:uppercase;letter-spacing:.08em}
.action-map{position:relative;isolation:isolate;display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px 36px;align-items:center;max-width:920px;margin:32px auto 0;padding:32px;background:radial-gradient(ellipse,#e8dffd,transparent 66%);border:1px solid var(--line);border-radius:24px}
.action-core{grid-row:1/4;grid-column:2;display:grid;justify-items:center;text-align:center;gap:8px}.call-orb{display:grid;place-items:center;width:88px;height:88px;color:white;background:radial-gradient(circle at 30% 20%,#aa83ff,#6039b7 70%);border-radius:50%;box-shadow:0 0 0 12px #8f68db18,0 0 0 25px #8f68db0b}.call-orb svg{width:32px;height:32px}
.action-node{display:flex;align-items:center;gap:12px;border:1px solid var(--line);background:white;border-radius:16px;padding:13px 16px;position:relative}.action-node svg{color:var(--purple)}.action-node:nth-child(even){grid-column:1}.action-node:nth-child(odd){grid-column:3}.action-node:after{content:'';position:absolute;top:50%;width:22%;border-top:1px dashed #ab92d0;z-index:-1}.action-node:nth-child(even):after{left:100%}.action-node:nth-child(odd):after{right:100%}
@media(min-width:1000px){.voice-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.voice{padding:20px}}
@media(prefers-reduced-motion:no-preference){.action-node,.voice{transition:transform .22s,box-shadow .22s}.action-node:hover,.voice:hover{transform:translateY(-3px);box-shadow:0 8px 24px #21143512}.call-orb{animation:orbPulse 2.8s ease-in-out infinite alternate}@keyframes orbPulse{to{box-shadow:0 0 0 17px #8f68db10,0 0 0 32px #8f68db08}}}
@media(max-width:640px){.action-map{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:16px}.action-core{grid-area:auto;grid-column:1/-1;padding:16px}.action-node:nth-child(n){grid-column:auto;font-size:14px;gap:6px;padding:10px}.action-node:after{display:none}.call-orb{width:56px;height:56px}.data-flow{gap:8px;justify-content:flex-start}.voice-grid{display:grid;grid-auto-flow:column;grid-template-columns:none;grid-auto-columns:86%;overflow-x:auto;scroll-snap-type:x mandatory;padding:3px 0 12px}.voice{scroll-snap-align:center}}

@media(max-width:640px){
 #builder{padding-top:20px}
 .prompt-head>label[for=brief]{position:absolute;top:20px;left:20px;right:20px;pointer-events:none}
 #builder:has(#brief:focus) .prompt-head>label[for=brief],#builder:has(#brief:not(:placeholder-shown)) .prompt-head>label[for=brief]{clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 #brief{height:128px;margin:0 0 0 -4px;padding:28px 4px 0;font-size:19px;line-height:1.4}
 #brief:focus,#brief:not(:placeholder-shown){padding-top:0}
 #brief::placeholder{font-size:14px;line-height:1.4}
 .builder-actions{margin-top:8px;min-height:48px}
}
`;
