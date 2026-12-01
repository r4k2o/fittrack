function e(e){if(e==null)return``;let t=typeof e==`number`?Number.isFinite(e)?String(e):``:String(e);return/[",\n\r]/.test(t)?`"${t.replace(/"/g,`""`)}"`:t}function t(t,n){return`﻿`+[t,...n].map(t=>t.map(e).join(`,`)).join(`\r
`)+`\r
`}function n(e){let t=e.replace(/^﻿/,``),n=t.slice(0,t.search(/\r?\n/)===-1?t.length:t.search(/\r?\n/)),i=[`;`,`,`,`	`].map(e=>({d:e,n:r(n,e)})),a=i.sort((e,t)=>t.n-e.n)[0].n>0?i[0].d:`,`,o=[],s=[],c=[],l=``,u=!1,d=1,f=1,p=()=>{c.push(l),l=``,c.some(e=>e.trim()!==``)&&(o.push(c),s.push(f)),c=[]};for(let e=0;e<t.length;e++){let n=t[e];u?n===`"`?t[e+1]===`"`?(l+=`"`,e+=1):u=!1:(n===`
`&&(d+=1),l+=n):n===`"`&&l===``?u=!0:n===a?(c.push(l),l=``):n===`
`||n===`\r`?(n===`\r`&&t[e+1]===`
`&&(e+=1),p(),d+=1,f=d):l+=n}return p(),{rows:o,lines:s,delimiter:a}}function r(e,t){let n=0,r=!1;for(let i of e)i===`"`?r=!r:i===t&&!r&&(n+=1);return n}export{t as n,n as t};