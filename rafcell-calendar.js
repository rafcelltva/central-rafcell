/* Datas civis de São Paulo. A aritmética em UTC evita saltos de fuso. */
(() => {
  const clock = new Intl.DateTimeFormat('en-CA', {
    timeZone:'America/Sao_Paulo', year:'numeric', month:'numeric', day:'numeric'
  });
  const day = 86400000;
  function easter(y) {
    // Algoritmo gregoriano de Meeus, Jones e Butcher
    const f=Math.floor, a=y%19, b=f(y/100), c=y%100;
    const g=f((b-f((b+8)/25)+1)/3);
    const h=(19*a+b-f(b/4)-g+15)%30;
    const l=(32+2*(b%4)+2*f(c/4)-h-c%4)%7;
    const n=h+l-7*f((a+11*h+22*l)/451)+114;
    return Date.UTC(y,f(n/31)-1,n%31+1);
  }
  function theme(y,m,d) {
    const today=Date.UTC(y,m-1,d);
    const near=(end,lead)=>today<=end && today>=end-lead*day;
    const weekday=(month,w,k)=>{
      const first=Date.UTC(y,month-1,1);
      return first+((w-new Date(first).getUTCDay()+7)%7+7*(k-1))*day;
    };
    if ((m===12 && d>=26)||(m===1 && d<=2))
      return ['virada','Feliz '+(m===12?y+1:y)+'!','#ffda80','#68dcff',''];
    const pascoa=easter(y);
    if(near(pascoa-47*day,4)) return ['carnaval','Bom Carnaval!','#ff88dc','#47facc','🎉'];
    if(near(pascoa,6)) return ['pascoa','Feliz Páscoa!','#d0aaff','#9de6ff','🐰'];
    if(near(weekday(5,0,2),6)) return ['maes','Feliz Dia das Mães!','#ffadc7','#ffd980','🌷'];
    if(near(Date.UTC(y,5,12),5)) return ['namorados','Dia dos Namorados','#ff8baf','#ffa7dc','♥'];
    if(near(Date.UTC(y,9,31),4)) return ['halloween','Halloween','#ffb563','#d0aaff','🎃'];
    if(near(weekday(11,4,4)+day,4)) return ['black','Black Friday','#8deaff','#ff6379','ϟ'];
    if(m===12 && d<=25) return ['natal','Feliz Natal!','#ffe092','#65f5d0','🎄'];
    return null;
  }
  function burst() {
    const rays=Array.from({length:12},(_,i)=>
      '<path transform="rotate('+i*30+')" d="M0 -5V-'+(i%2?10:14)+'"/>').join('');
    return '<svg viewBox="-16 -16 32 32" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">'+rays+'</svg>';
  }
  const header=document.querySelector('header');
  if (!header) return;
  let last;
  function refresh() {
    const parts=Object.fromEntries(clock.formatToParts(new Date()).map(p=>[p.type,Number(p.value)]));
    const key=[parts.year,parts.month,parts.day].join('-');
    if(key===last) return;
    last=key;
    document.getElementById('rf-season')?.remove();
    const active=theme(parts.year,parts.month,parts.day);
    if(!active) return;
    const [name,title,a,b,symbol]=active;
    const band=document.createElement('div');
    band.id='rf-season';
    band.dataset.theme=name;
    band.setAttribute('aria-hidden','true');
    band.style.setProperty('--rf-a',a);
    band.style.setProperty('--rf-b',b);
    const art=symbol||burst();
    band.innerHTML='<span>'+art+'</span><b>'+title+'</b><span>'+art+'</span>';
    header.after(band);
  }
  refresh();
  window.setInterval(refresh,60000);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',refresh);
})();
