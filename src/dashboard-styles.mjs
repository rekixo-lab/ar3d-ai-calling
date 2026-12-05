export const css = `
:root {
  font: 15px/1.55 Inter, ui-sans-serif, system-ui, sans-serif;
  color: #ededed;
  background: #171717;
  font-synthesis: none;
  color-scheme: dark;
  --accent: #2563eb;
  --line: #414141;
  --muted: #b5b5b5;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; min-height: 100vh; }
button, input, select, textarea { font: inherit; }
button, summary { cursor: pointer; }
a { color: #a5c8ff; }
p { margin: 0; }
h1, h2, h3 { color: #f5f5f5; line-height: 1.2; margin: 0 0 12px; }
h1 { font-size: clamp(30px, 4vw, 43px); font-weight: 750; letter-spacing: -.045em; }
h2 { font-size: 21px; font-weight: 720; letter-spacing: -.025em; }
h3 { font-size: 17px; font-weight: 700; }
h2, h3 { display: flex; align-items: center; gap: 9px; }
h1 > .icon { display: none; }
h2 > .icon, h3 > .icon { color: #93b9ff; }
.layout { display: grid; grid-template-columns: 236px minmax(0, 1fr); min-height: 100vh; }
.sidebar {
  position: sticky; top: 0; align-self: start; height: 100dvh; min-width: 0;
  display: flex; flex-direction: column; gap: 32px; overflow: auto;
  background: #1b1b1b; color: #e1e1e1; padding: 25px 18px 18px;
}
.brand { display: flex; align-items: center; gap: 11px; padding: 0 5px; line-height: 1.2; }
.brand strong { color: white; font-size: 20px; letter-spacing: -.035em; }
.brand small { display: block; margin-top: 5px; color: #b5b5b5; font-size: 12px; }
.brand-mark {
  display: grid; place-items: center; width: 42px; height: 42px;
  border-radius: 12px; background: #2563eb; color: white;
}
.brand-mark .icon { width: 21px; height: 21px; }
.nav-group-label { grid-column:1/-1; margin:8px 0 0; padding:8px 10px 0; border-top:1px solid #444; font-size:12px; color:#bbb; }
.workspace-nav { display: grid; gap: 5px; }
.navitem {
  display: flex; align-items: center; gap: 11px; padding: 10px 12px; min-height: 44px;
  text-decoration: none; color: #c9c9c9; border: 1px solid transparent;
  border-radius: 9px; font-size: 14px; font-weight: 620;
}
.navitem:hover { background: #303030; color: #fff; }
.navitem[aria-current=page] { background: #26354b; color: #fff; border-color: #43638c; }
.sidebar-footer {
  margin-top: auto; border-top: 1px solid #383838; padding: 15px 3px 0;
  display: grid; gap: 8px;
}
.account { display: flex; gap: 9px; align-items: center; min-width: 0; }
.avatar {
  display: grid; place-items: center; width: 34px; height: 34px;
  flex: 0 0 auto; border-radius: 50%; background: #303030; color: #e9e9e9;
  font-size: 12px; font-weight: 700;
}
.account-copy { min-width: 0; overflow-wrap: anywhere; font-size: 12px; color: #d1d1d1; }
.sidebar-footer .btn.secondary {
  justify-self: start; background: transparent; color: #e1e1e1; border-color: transparent; padding-inline: 4px;
}
.sidebar-footer .btn.secondary:hover { color: white; background: #303030; }
.main { width: 100%; min-width: 0; max-width: 1450px; margin: 0 auto; padding: 34px clamp(20px, 4.2vw, 64px) 48px; }
.topbar { margin-bottom: 23px; }
.topbar h1 { margin-bottom: 7px; }
.topbar h1:focus { outline: none; }
.workspace-role {
  font-size: 13px; font-weight: 720; color: #93b9ff; margin-bottom: 8px;
}
.page-description, .muted { color: var(--muted); font-size: 14px; }
.workspace-section, .client-content { min-width: 0; }
.company-context { margin: -6px 0 16px; color: #c5c5c5; font-weight: 650; }
.company-switch { width: min(100%, 360px); margin-bottom: 16px; }
.client-summary { border-top: 3px solid #629cff; }
.wallet-metrics { grid-template-columns: repeat(auto-fit,minmax(156px,1fr)); }
.wallet-metrics .metric strong { font-variant-numeric: tabular-nums; font-size: 23px; overflow-wrap:anywhere; }
.wallet-metrics .metric p { font-size: 12px; margin-top: 5px; }
.wallet-metrics .metric-symbol { background: #28374c; color: #2563eb; }
.minute-wallet td { overflow-wrap: anywhere; }
.minute-wallet .tablewrap { margin-bottom: 8px; }
.minute-wallet { margin-top: 18px; }
.minute-wallet h3 { margin-top: 12px; }
.client-summary .row { min-width: 0; }
.client-company-name { display: block; color: #ededed; font-size: 16px; overflow-wrap: anywhere; }
.client-metrics { margin-top: 17px; margin-bottom: 11px; }
.client-metrics .metric { min-width: 0; }
.client-summary > .muted { font-size: 12px; }
.card {
  background: #212121; border: 1px solid var(--line); border-radius: 13px;
  padding: clamp(16px, 2.6vw, 27px); margin: 0 0 16px;
  min-width: 0; box-shadow: 0 2px 5px #00000016;
}
.card > .card { margin-top: 15px; box-shadow: none; }
.cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 11px; margin: 0 0 16px; }
.metric { position: relative; margin: 0; padding: 14px 16px; background: #262626; box-shadow: none; }
.metric strong { display: block; margin-top: 3px; font-size: 25px; letter-spacing: -.04em; }
.metric-symbol { position: absolute; right: 14px; top: 14px; color: #a0bfff; }
.icon {
  width: 18px; height: 18px; flex-shrink: 0; fill: none; stroke: currentColor;
  stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round;
}
.label { display: block; color: #d4d4d4; font-size: 13px; font-weight: 680; margin: 0 0 6px; }
.field {
  width: 100%; min-width: 0; min-height: 44px; padding: 9px 11px;
  border: 1px solid #535353; border-radius: 8px; background: #1b1b1b; color: #f5f5f5;
}
.field::placeholder { color: #a3a3a3; }
.field:focus { border-color: #72a7ff; }
.password-label { min-width: 0; }
.password-control { position: relative; min-width: 0; }
.password-control > .field { padding-inline-end: 50px; }
.password-control > .field::-ms-reveal { display: none; }
.password-visibility {
  position: absolute; inset-inline-end: 1px; top: 1px; bottom: 1px;
  width: 44px; padding: 0; border: 0; border-radius: 7px;
  background: transparent; color: #b5b5b5;
  display: flex; align-items: center; justify-content: center;
}
.password-visibility:hover { color: #f5f5f5; background: #ffffff0d; }
.password-visibility:focus-visible { outline-offset: -3px; }
.password-visibility .icon { width: 20px; height: 20px; }
textarea.field { min-height: 84px; resize: vertical; }
input[type=file] { padding: 6px 8px; }
input[type=file]::file-selector-button { border: 0; border-radius: 5px; background: #303030; padding: 4px 9px; color: #dbe9ff; margin-right: 8px; }
input[type=checkbox] { accent-color: var(--accent); width: 17px; height: 17px; flex-shrink: 0; vertical-align: middle; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 42px;
  padding: 9px 14px; border: 1px solid transparent; border-radius: 8px;
  background: var(--accent); color: white; font-size: 14px; font-weight: 670; line-height: 1.35;
}
.btn:hover { background: #1d4ed8; }
.btn .icon { width: 16px; height: 16px; }
.btn.secondary { background: #292929; color: #e4e4e4; border-color: #4a4a4a; }
.btn.secondary:hover { background: #242d39; }
.btn:disabled { opacity: .52; cursor: not-allowed; }
:focus-visible { outline: 3px solid #a5c8ff; outline-offset: 2px; }
.stack { display: grid; gap: 12px; min-width: 0; }
.stack > .btn { justify-self: start; }
.formrow, .row { display: flex; flex-wrap: wrap; gap: 11px; align-items: center; }
.formrow { align-items: flex-end; margin: 10px 0; }
.formrow > label { flex: 1 1 150px; min-width: 0; }
.between { justify-content: space-between; }
.tablewrap { overflow: auto; max-width: 100%; border: 1px solid var(--line); border-radius: 9px; margin: 11px 0; }
.table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; }
.table th, .table td { padding: 10px 12px; border-bottom: 1px solid #363636; overflow-wrap: normal; }
.table th { color: #c6c6c6; background: #292929; font-weight: 680; }
.table td:first-child { color: #ececec; font-weight: 650; }
.table tbody tr:last-child td { border-bottom: 0; }
.table tbody tr:hover { background: #2b2b2b; }
#client-reports .table { min-width: 610px; }
#customer-workflow .table { min-width: 720px; }
#customer-workflow .table td:nth-child(2), .table .btn { white-space: nowrap; }
.answer-sheet { background: #242d39; border: 1px solid #454b56; border-radius: 9px; padding: 14px; margin: 12px 0 18px; }
.answer-sheet h3 { margin: 0; }
.answer-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 128px), 1fr)); gap: 10px; margin-bottom: 0; }
.answer-fields dt { color: var(--muted); font-size: 12px; font-weight: 670; }
.answer-fields dd { margin: 2px 0 0; font-weight: 650; overflow-wrap: anywhere; }
.empty-state { color: var(--muted); text-align: center; padding: 24px !important; }
.badge, .pill {
  display: inline-flex; border-radius: 6px; padding: 3px 8px; font-size: 12px; font-weight: 670;
  background: #303030; color: #d4d4d4; white-space: nowrap;
}
.badge.positive, .pill { color: #a7e7c4; background: #203a2e; }
.badge.pending { color: #f2d197; background: #403422; }
.badge.negative { color: #ffaaaa; background: #40272a; }
.note, .banner {
  padding: 10px 13px; border: 1px solid #454b56; border-radius: 8px;
  font-size: 14px; overflow-wrap: anywhere; margin: 0 0 11px;
}
.note { color: #d1e1f9; background: #242d39; }
.ready-note, .banner { background: #20382a; color: #a8e6bf; border-color: #385746; }
.err { color: #ffaaaa; }
.banner.err { background: #40272a; color: #ffb5b5; border-color: #724347; }
.success { color: #a8e6bf; }
details > summary { font-weight: 690; color: #e4e4e4; }
details[open] > summary { margin-bottom: 14px; }
.approval-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); align-items: start; gap: 18px; margin-top: 18px; }
.approval-grid > form { border: 1px solid var(--line); padding: 15px; border-radius: 10px; }
.approval-grid > div { grid-column: 1/-1; }
.approval-list { max-height: 200px; overflow: auto; padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px; }
.approval-list:empty { display: none; }
.approval-list label { display: flex; flex-direction: row-reverse; justify-content: flex-end; gap: 7px; align-items: center; }
.approval-list .label { margin: 0; }
.campaign-info { border: 1px solid var(--line); border-radius: 9px; background: #262626; padding: 11px 13px; margin-bottom: 14px; }
.import-card { border-top: 3px solid #629cff; }
.import-card > .btn { margin: 11px 0 3px; }
.auth {
  min-height: 100vh; display: grid; place-items: center; padding: 20px;
  background: radial-gradient(ellipse at top, #242424, transparent 65%), #171717;
}
.auth .card { width: min(420px, 100%); padding: 27px; box-shadow: 0 12px 40px #00000035; }
.auth h1 { font-size: 28px; }
.auth .stack { margin-top: 15px; }
.auth .stack > .btn { justify-self: stretch; }
.foot { margin-top: 15px; color: var(--muted); font-size: 12px; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; }

@media(max-width: 900px) {
  .layout { grid-template-columns: 188px minmax(0, 1fr); }
  .sidebar { padding-inline: 12px; }
  .approval-grid { grid-template-columns: minmax(0, 1fr); }
}
@media(max-width: 650px) {
  .client-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
  .client-metrics .metric { padding: 12px 9px; }
  .client-metrics .metric .metric-symbol { display: none; }
  .client-metrics .metric strong { font-size: 23px; }
  .client-metrics .metric .muted { font-size: 11px; }
  .layout { display: block; }
  .sidebar { position: relative; height: auto; overflow: visible; gap: 12px; padding: 13px 14px; }
  .workspace-nav { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
  .navitem { padding: 8px; gap: 7px; font-size: 13px; }
  .sidebar-footer { display: flex; align-items: center; justify-content: space-between; padding-top: 6px; }
  .sidebar-footer .btn { min-height: 38px; white-space: nowrap; }
  .main { padding: 22px 13px 34px; }
  .topbar { margin-bottom: 16px; }
  .cards { gap: 7px; }
  .metric { padding: 9px; }
  .metric .muted { font-size: 12px; }
  .metric-symbol { display: none; }
  .formrow > label { flex-basis: 128px; }
  .import-card .formrow:first-of-type > label { flex-basis: 100%; }
}
.metrics, .overview-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:12px;margin:12px 0 18px; }
.overview-grid .metric strong {font-size:24px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.overview-actions {display:flex;flex-wrap:wrap;gap:10px;margin:16px 0;}
.btn,.navitem,.field {transition:background-color 150ms ease,border-color 150ms ease,color 150ms ease;}
@media(max-width:650px){.cards,.client-metrics{grid-template-columns:repeat(2,minmax(0,1fr));}.overview-grid,.metrics{grid-template-columns:repeat(2,minmax(0,1fr));}.overview-grid .metric strong{font-size:20px;}}
.chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px;margin:6px 0;}
.chart-panel{border:1px solid var(--line);border-radius:12px;padding:14px;min-width:0;}
.chart-panel h3{font-size:15px;margin-bottom:12px;}
.chart-row{display:grid;gap:5px;margin-bottom:12px;}
.chart-row:last-child{margin-bottom:0;}
.chart-label{display:flex;justify-content:space-between;gap:10px;align-items:baseline;font-size:13px;}
.chart-label strong{font-variant-numeric:tabular-nums;text-align:right;overflow-wrap:anywhere;}
.chart-row meter{width:100%;height:12px;display:block;accent-color:#70a5ff;}
.chart-row meter::-webkit-meter-bar{background:#333;border:0;border-radius:8px;}
.chart-row meter::-webkit-meter-optimum-value{background:#70a5ff;border-radius:8px;}
.chart-row meter::-moz-meter-bar{background:#70a5ff;border-radius:8px;}
.chart-panel p+p{margin-top:8px;}
/* Shared final workspace refinements: compact rhythm, readable metrics and
   touch-friendly controls. Keep icons in flow rather than over text. */
.layout{grid-template-columns:224px minmax(0,1fr);}
.sidebar{gap:24px;padding:22px 15px 16px;border-right:1px solid #303030;}
.brand-mark{width:38px;height:38px;border-radius:10px;flex:0 0 auto;}
.brand strong{font-size:18px;}
.brand small{margin-top:3px;}
.navitem{min-height:44px;padding:9px 10px;gap:9px;line-height:1.3;}
.navitem span,.btn span{min-width:0;overflow-wrap:anywhere;}
.main{padding:28px clamp(18px,3vw,44px) 40px;}
.topbar{margin-bottom:20px;}
.topbar h1{font-size:clamp(26px,3vw,36px);letter-spacing:-.035em;}
.workspace-role{font-size:12px;margin-bottom:5px;}
.page-description{line-height:1.45;}
.card{padding:clamp(14px,2vw,22px);border-radius:12px;box-shadow:none;}
h2{font-size:19px;}
h3{font-size:16px;}
h2,h3{gap:8px;line-height:1.35;overflow-wrap:anywhere;}
.card>h2,.card>h3{margin-bottom:12px;}
.metric{display:flex;flex-direction:column;align-items:flex-start;gap:7px;padding:13px;min-width:0;}
.metric-heading{display:flex;align-items:center;gap:8px;min-width:0;width:100%;}
.metric-heading .muted{min-width:0;overflow-wrap:anywhere;line-height:1.35;}
.metric-symbol,.client-metrics .metric .metric-symbol{position:static;display:grid;place-items:center;flex:0 0 auto;width:29px;height:29px;border-radius:7px;background:#2b3748;color:#9fc1ff;}
.metric-symbol .icon{width:16px;height:16px;}
.metric strong,.overview-grid .metric strong,.wallet-metrics .metric strong{font-size:clamp(19px,2vw,24px);margin:0;max-width:100%;line-height:1.25;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;}
.client-summary,.import-card{border-top:1px solid var(--line);}
.btn{min-height:42px;padding:9px 12px;gap:7px;max-width:100%;white-space:normal;}
.field{min-height:44px;}
.formrow,.row{gap:10px;}
.formrow>label{max-width:100%;}
.tablewrap{overscroll-behavior-inline:contain;}
.table th,.table td{padding:10px;}
.table th{white-space:normal;}
.table .btn{min-height:38px;}
.badge,.pill{max-width:100%;white-space:normal;line-height:1.35;overflow-wrap:anywhere;}
.chart-panel{padding:12px;border-radius:10px;}
.chart-label{min-width:0;}
.chart-label span{min-width:0;overflow-wrap:anywhere;}
.chart-row meter{height:10px;}
.note,.banner{padding:10px 12px;line-height:1.45;}
@media(max-width:900px){
 .layout{grid-template-columns:188px minmax(0,1fr);}
 .sidebar{padding-inline:10px;}
 .main{padding:24px 18px 36px;}
 .navitem{font-size:13px;gap:7px;padding-inline:8px;}
}
@media(max-width:650px){
 .layout{display:block;}
 .sidebar{gap:10px;padding:12px;border-right:0;border-bottom:1px solid #303030;}
 .brand-mark{width:34px;height:34px;}
 .brand strong{font-size:17px;}
 .workspace-nav{gap:5px;}
 .navitem{min-height:44px;padding:8px;font-size:12px;}
 .navitem .icon{width:16px;height:16px;}
 .sidebar-footer{gap:8px;min-width:0;}
 .sidebar-footer .account{flex:1;}
 .sidebar-footer .btn{min-height:44px;flex:0 0 auto;}
 .main{padding:18px 12px 30px;}
 .topbar{margin-bottom:14px;}
 .card{padding:13px;margin-bottom:12px;}
 .metric,.client-metrics .metric{padding:10px;gap:5px;margin:0;}
 .metric-heading{gap:5px;}
 .metric-symbol,.client-metrics .metric .metric-symbol{width:24px;height:24px;}
 .metric-symbol .icon{width:14px;height:14px;}
 .metric .muted,.client-metrics .metric .muted{font-size:11px;}
 .metric strong,.client-metrics .metric strong,.overview-grid .metric strong{font-size:19px;}
 .overview-grid,.metrics{gap:8px;margin:9px 0 13px;}
 .chart-grid{grid-template-columns:minmax(0,1fr);gap:9px;}
 .chart-panel{padding:11px;}
 .btn{min-height:44px;font-size:13px;}
 .table .btn{min-height:40px;}
 .auth .card{padding:20px;}
 .wallet-metrics{grid-template-columns:repeat(2,minmax(0,1fr));}
}
@media(max-width:350px){
 .main{padding-inline:9px;}
 .metric-heading{align-items:flex-start;}
 .metric-symbol,.client-metrics .metric .metric-symbol{width:21px;height:21px;}
 .navitem{padding-inline:6px;}
}
/* Compact, separate provider account balances and selected-client wallet. */
.provider-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px;margin-bottom:12px;}
.provider-grid .metric{gap:8px;}
.provider-grid .metric strong{font-size:clamp(17px,2vw,22px);}
.provider-grid .muted{font-size:12px;line-height:1.4;}
.provider-grid .btn{margin-top:auto;}
.provider-link{font-size:13px;display:inline-flex;min-height:42px;align-items:center;margin-top:auto;text-underline-offset:3px;}
.provider-balances>.btn{margin-top:10px;}
.sidebar-wallet{min-width:0;border:1px solid var(--line);background:#212121;padding:10px;border-radius:10px;display:grid;gap:5px;}
.sidebar-credit-label{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--muted);line-height:1.3;}
.sidebar-credit-label .icon{width:15px;height:15px;color:#9fc1ff;}
.sidebar-credit-value{font-size:19px;line-height:1.25;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.sidebar-wallet .muted{font-size:11px;}
.sidebar-credit-actions{display:flex;flex-wrap:wrap;gap:4px;}
.sidebar-footer .sidebar-credit-actions .btn{border:1px solid var(--line);padding:5px 7px;min-height:34px;font-size:11px;white-space:normal;}
.sidebar-credit-actions .btn .icon{width:13px;height:13px;}
@media(max-width:650px){
 .sidebar-wallet{flex:1 0 100%;grid-template-columns:minmax(0,1fr) auto;gap:5px 8px;}
 .sidebar-footer{flex-wrap:wrap;}
 .sidebar-credit-value{grid-column:2;grid-row:1;text-align:right;font-size:17px;}
 .sidebar-credit-actions{grid-column:1/-1;}
 .sidebar-footer .sidebar-credit-actions .btn{min-height:44px;}
 .sidebar-wallet .muted{grid-column:1/-1;}
}
.check-line{display:flex;gap:10px;align-items:flex-start;line-height:1.45}
.check-line input{margin-top:4px;flex:none}
.consent-declaration{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px}
/* Client-owned property information and WhatsApp follow-ups. */
.property-catalog-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:14px;margin-top:14px;}
.property-catalog-item{min-width:0;border:1px solid var(--line);border-radius:11px;overflow:hidden;background:#262626;}
.property-catalog-item>.stack{padding:15px;gap:9px;}
.property-catalog-item h3{margin:0;font-size:16px;overflow-wrap:anywhere;}
.property-catalog-item .formrow{margin:0;gap:13px;}
.property-photo{display:block;width:100%;height:164px;object-fit:cover;background:#1b1b1b;}
.property-description{font-size:13px;color:#ccc;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;}
.property-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;}
.property-form-grid>label{min-width:0;}
.property-choice-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:9px;margin:12px 0;}
.property-choice{display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid var(--line);border-radius:9px;min-width:0;}
.property-choice>div{min-width:0;overflow-wrap:anywhere;}
.property-choice input{margin-top:4px;}
.property-assets{margin-top:20px;padding-top:18px;border-top:1px solid var(--line);}
.property-assets a{overflow-wrap:anywhere;}
.whatsapp-summary .formrow{margin-bottom:0;}
.whatsapp-technical{margin-top:14px;}
.whatsapp-technical>form,.template-help>p{margin-top:12px;}
.template-preview{white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;font:13px/1.6 inherit;background:#1b1b1b;border-radius:8px;padding:11px;margin:0;}
.template-preview:empty{display:none;}
.template-help{border-top:1px solid var(--line);padding-top:13px;margin-top:18px;}
.template-help pre{margin-top:10px;}
.message-thread-item{display:grid;gap:12px;padding:15px 0;border-bottom:1px solid var(--line);}
.message-thread-item:last-child{border-bottom:0;}
.message-thread-item>.btn{justify-self:start;}
.message-thread-item form{margin-top:12px;}
.message-text{white-space:pre-wrap;overflow-wrap:anywhere;}
@media(max-width:650px){.property-form-grid{grid-template-columns:minmax(0,1fr);}.property-catalog-item>.stack{padding:12px;}.property-catalog-grid{grid-template-columns:minmax(0,1fr);}.property-photo{height:190px;}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important;}}
`;

/* Shared charcoal dashboard visual language for both admin roles. */
