// Subject: local screenshots and video edits in Chromium.
// Motif: the lens in CapKit’s mark becomes a sun inside a captured frame.
// Shapes: open corners, layered ridges and rounded timeline clips.
// Type: Adwaita Sans for the wordmark and instructions, Liberation Mono for time.
// Palette: mint controls, ink shadows and warm light across both themes.
// Story: follow one recording through a ten-second cut, with the original intact.

const mint = '#55e4ac', ink = '#102b25'
const rect = (x,y,w,h,r,c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const label = (x,y,s,size,c,weight=700,mono=false) =>
  `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-weight="${weight}" font-family="${mono?'Liberation Mono':'Adwaita Sans'},sans-serif">${s}</text>`
const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('')

function landscape() {
  return `<defs>
    <linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="#4874af"/><stop offset=".55" stop-color="#ffb68a"/><stop offset="1" stop-color="#ffdf9e"/>
    </linearGradient>
    <clipPath id="view"><rect width="416" height="218" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#view)">
    ${rect(0,0,416,218,0,'url(#sky)')}
    <circle cx="254" cy="94" r="46" fill="#ffebaf"/>
    <path fill="#537d92" d="M0 98 75 57 164 119 195 104 252 135 350 72 416 105V218H0Z"/>
    <path fill="#256570" d="M0 75 94 137 125 125 217 158 310 118 329 123 416 73V218H0Z"/>
    <path fill="#103e49" d="M0 115Q70 127 168 178Q325 161 416 97V218H0Z"/>
    <path fill="#102b35" d="M0 136Q80 146 202 196Q350 166 416 144V218H0Z"/>
    <path fill="#7aeac4" d="M222 157 Q151 165 219 172 T198 185 Q90 196 147 218H268 Q123 199 224 188 Q298 179 229 170 T222 157"/>
  </g>
  <path stroke="${mint}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"
    d="M31 -10H-10V31 M385 -10H426V31 M-10 187V228H31 M385 228H426V187"/>
  <path d="M335 144l12 49 10-15 17 17 9-9-17-17 16-7Z" fill="white" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>`
}

function hero(theme, logo, social) {
  const {fg,muted,panel,line} = theme
  return `<g transform="${social?'translate(64 110) scale(.96)':'translate(0 0)'}">
    <g transform="translate(78 120) scale(.78)">${logo}</g>
    ${label(200,209,'CapKit',112,fg)}
    ${label(79,292,'Capture. Record. Edit.',44,muted,500)}
    <g transform="translate(665 71)">
      ${repeat(19,i=>repeat(12,j=>`<circle cx="${i*28-44}" cy="${j*28-27}" r="2" fill="${line}"/>`))}
      ${landscape()}
      <g transform="translate(-30 251)">
        ${rect(0,0,476,60,15,panel)}
        <path d="M22 18V42L41 30Z" fill="${fg}"/>
        ${rect(58,12,205,36,7,mint)}${rect(269,12,130,36,7,'#8dbae9')}
        ${repeat(54,i=>{const h=6+Math.round(18*Math.abs(Math.sin(i*7)*Math.cos(i*.21)));return rect(66+i*6,30-h/2,3,h,1.5,ink)})}
        ${label(410,36,'0:30',18,fg,700,true)}
        <path d="M257 0H275V9L268 16V60H264V16L257 9Z" fill="${fg}"/>
      </g>
    </g>
  </g>`
}

function walkthrough({fg,muted,line,panel}) {
  return [0,1,2].map(i=>`<g transform="translate(${44+i*383} 0)">
    ${label(0,65,['Record','Exclude 10s','Export'][i],36,fg)}
    ${rect(0,100,340,80,14,panel)}
    ${rect(12,114,154,52,7,mint)}
    ${label(67,148,'20s',23,ink,700,true)}
    ${i===2?'':rect(170,114,77,52,7,i===1?line:'#ffca92')+label(187,148,'10s',23,i===1?fg:ink,700,true)}
    ${i===1?'<path d="M175 160L242 120" stroke="'+fg+'" stroke-width="3"/>':''}
    ${rect(i===2?170:251,114,77,52,7,'#8dbae9')}
    ${label(i===2?187:268,148,'10s',23,ink,700,true)}
    ${label(0,231,['40s original','Skip 0:20 to 0:30','30s video'][i],28,muted,500)}
  </g>`).join('')
}

export function pictures(dark,logo) {
  const theme = dark
    ? {bg:'#101216',fg:'#f6f7fa',muted:'#bfcad5',line:'#394451',panel:'#242c35'}
    : {bg:'#f3f7f6',fg:'#102b25',muted:'#415663',line:'#b9cdd0',panel:'#ffffff'}
  return [['banner',1200,440],['banner-social',640,320],['workflow',1200,280]].map(([id,w,h])=>{
    const social=id==='banner-social'
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${social?1200:w} ${social?600:h}" width="${w}" height="${h}">
      ${rect(0,0,social?1200:w,social?600:h,social?0:14,theme.bg)}
      ${social?'':`<rect x="1" y="1" width="${w-2}" height="${h-2}" rx="13" fill="none" stroke="${theme.line}" stroke-width="2"/>`}
      ${id==='workflow'?walkthrough(theme):hero(theme,logo,social)}
    </svg>`
    return {id,w,h,svg,social}
  })
}
