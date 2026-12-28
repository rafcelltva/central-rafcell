/* Os nove quadros vêm do GIF da bancada, sem alterações nos rostos.
   O botão e o GIF continuam no DOM, inclusive se a cena não carregar. */
(() => {
  const button=document.querySelector('#home .rafcell-bancada');
  const gif=button?.querySelector('img');
  if(!gif) return;
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  const canvas=document.createElement('canvas');
  canvas.width=416; canvas.height=415;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  const caption=document.createElement('div');
  caption.className='rf-fala';
  caption.setAttribute('aria-hidden','true');
  const sheet=new Image();
  let ready=false,visible=false,season='',request=0,epoch=0,prev=-100;
  const plots={
    carnaval:['Olha o bloquinho!','Confete na entrada?!','Calma, sem soprar!','Operação confete','Voltou pro bloco!','🎊'],
    pascoa:['Cadê meu ovo?','Dentro da capinha?!','Calma, eu abro!','Caça ao chocolate','Achei! Metade é minha.','🥚'],
    maes:['Foto pra mamãe!','Travou na selfie?!','Calma, mãe!','Só mais um clique…','Mãe, manda no grupo!','🌷'],
    namorados:['Mandei um coração!','Mil mensagens?!','Calma, amor!','Destravando o amor…','Te amo em modo avião!','♥'],
    halloween:['Que barulho é esse?','Celular fantasma?!','Calma, eu vi!','Caçando o fantasma','Era só o alarme!','👻'],
    black:['Olha a oferta!','O preço caiu… e ele!','Calma, eu pego!','Reparo em andamento','Agora só cai o preço!','📱'],
    natal:['Chegou o presente!','O trenó passou por cima?!','Calma, Noel!','Oficina dos duendes','Salvamos o Natal!','🎁']
  };
  const clamp=x=>Math.min(1,Math.max(0,x));
  function ease(t,a,b){const x=clamp((t-a)/(b-a)); return x*x*(3-2*x)}
  const tau=2*Math.PI;
  function oval(x,y,w,h,color){
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,tau);ctx.fillStyle=color;ctx.fill();
  }
  function path(d,fill,stroke,width=2){
    const p=new Path2D(d);
    if(fill){ctx.fillStyle=fill;ctx.fill(p)}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(p)}
  }
  function spark(x,y,r){
    ctx.save();ctx.translate(x,y);ctx.scale(r,r);
    path('M0 -1Q.08 -.08 .72 0Q.08 .08 0 1Q-.08 .08 -.72 0Q-.08 -.08 0 -1','#fff6a7');
    ctx.restore();
  }
  const hands=new Image(), size=.405, length=259*size, rim=36.8*size;
  // Calcular a posição da haste a partir do ponto de contato das bordas.
  function pose(t,right){
    const sign=right?-1:1;
    const lift=ease(t,right ? .18 : .04,1.28);
    const touch=ease(t,.52,1.55);
    const recoil=ease(t,1.55,1.78)-ease(t,1.78,2.08);
    const apart=ease(t,1.85,2.68);
    const slip=right?ease(t,2.64,3.4):0;
    const restore=right?ease(t,3.71,4.28):0;
    const lower=ease(t,3.77,4.48);
    const angle=sign*(.04+.205*touch-.135*apart+.044*recoil+1.31*slip-1.3*restore);
    const gap=61*(1-touch)+6*recoil+60*apart+2*slip+42*lower;
    const x=208-sign*(rim*Math.cos(angle)+length*Math.abs(Math.sin(angle))+gap);
    const y=226+length*Math.cos(.245)-rim*Math.sin(.245)+49*(1-lift)
      +9*apart-20*slip+135*lower+3*recoil;
    return {x,y,angle};
  }
  function hold({x,y,angle},right,t){
    const origin=right?514:257,side=right?1:-1,joint=right?654:105;
    const c=Math.cos(angle),s=Math.sin(angle);
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size,size);
    ctx.translate(-origin,-300);
    const from=right?390:joint,to=right?joint:380;
    ctx.drawImage(hands,2*from,0,2*(to-from),1024,from,0,to-from,512);
    ctx.restore();
    // Articulação do pulso com o antebraço.
    const dx=(joint-origin)*size,dy=95*size;
    const wx=x+c*dx-s*dy,wy=y+s*dx+c*dy;
    if(right?wx<440:wx>-24){
      const out=right?448:-32,span=right?768-joint:joint;
      const reach=Math.max(1.1*size,Math.abs(out-wx)/span);
      ctx.save();
      ctx.transform(reach,side*(Math.min(414,wy+32)-wy)/span-side*.30*size,-s*size,c*size,wx,wy);
      const a=right?joint-2:0,b=right?768:joint+2;
      ctx.drawImage(hands,a*2,0,(b-a)*2,1024,a-joint,-395,b-a,512);ctx.restore();
    }
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size,size);
    ctx.clip(new Path2D('M-34 -258 Q-48 -125 -29 -94 Q-19 -67 0 -69 Q20 -67 29 -94 Q48 -125 34 -258 Z'));
    ctx.rotate(-angle);
    const wave=6*Math.sin(16*(t-1.55))*Math.exp(-4*Math.abs(t-1.55));
    const surface=Math.max(-190*c+wave,-258*c+35*Math.abs(s));
    const level=surface+(right?ease(t,3.21,3.62)*Math.max(0,121*c):0);
    const amber=ctx.createLinearGradient(0,level,0,level+134);
    amber.addColorStop(0,'#ffe68d');amber.addColorStop(.6,'#eaa222');amber.addColorStop(1,'#af5709');
    ctx.globalAlpha=.88;ctx.fillStyle=amber;ctx.fillRect(-300,level,600,250);
    ctx.fillStyle='#fff1ba';ctx.fillRect(-300,level,600,5);
    ctx.rotate(angle);
    for(let i=0;i<26;i++){
      const bx=(i*31)%66-33,by=-77-((i*37+t*(34+i%6))%170);
      if(by*c+bx*s>level)oval(bx,by,1.5+i%2,2,'#fff6c2');
    }
    ctx.globalAlpha=.68;
    path('M-25 -248 Q-36 -138 -24 -111 M27 -220L29 -168',null,'#fffcec',4);
    ctx.restore();
  }
  function stream(t){
    for(let i=0;i<84;i++){
      const release=3.09+i*.0065,dt=t-release;
      if(dt<0||dt>.75)continue;
      const p=pose(release,true),c=Math.cos(p.angle),s=Math.sin(p.angle);
      const x=p.x+length*s-rim*c,y=p.y-length*c-rim*s;
      const speed=22+Math.sin(i*.13)*9;
      const impact=(Math.sqrt(90*90+4*750*(390-y))-90)/1500;
      if(dt<impact){
        const r=1.4+2.5*Math.sin(i/84*Math.PI);
        const u=x-speed*dt+Math.sin(i*.42)*dt*5,v=y+dt*(90+750*dt);
        oval(u,v,r,4.3,'#fcb737');oval(u-1,v,1.1,3,'#fff1a2');
      }else if(i%3===0){
        const d=dt-impact,v=390-d*(95+i%11*13)+710*d*d;
        if(v<=391)oval(x-speed*impact+d*167*Math.sin(i*1.8),v,2.4,3.5,'#ffdb77');
      }
    }
  }
  function toast(t){
    const cloth=ctx.createLinearGradient(0,270,148,373);
    cloth.addColorStop(0,'#211e22');cloth.addColorStop(.58,'#100e14');cloth.addColorStop(1,'#19171b');
    path('M0 328L51 303L78 272L91 248L108 255L122 277L141 294L155 351L145 402L0 411Z',cloth);
    path('M17 328Q49 346 103 292Q60 360 17 328M57 400L139 347L92 392Z','#100e14');
    path('M48 277L81 271L100 306L83 292Z','#252128');
    hold(pose(t,false),false,t);hold(pose(t,true),true,t);
    if(t>1.51&&t<2.07){
      const k=(t-1.51)/.56;
      for(let i=0;i<5;i++){
        const a=3.55+i*.59;
        spark(208+(7+32*k)*Math.cos(a),226+(7+32*k)*Math.sin(a),8*Math.sin(k*Math.PI));
      }
    }
    if(t>3)stream(t);
  }
  function newYear(t){
    const frame=t<3.18?0:t<4.26?3:t<5.38?4:t<6.16?5:t<6.98?6:t<7.78?7:8;
    const year=document.querySelector('#rf-season b')?.textContent.match(/\d{4}/)?.[0]||'';
    const line=t<2.34?'Feliz '+year+'!':t<4.26?'Ai! Molhei o celular!':t<5.38?'Calma, amor!':
      t<6.98?'Pro microscópio!':t<7.78?'Quase lá…':'Voltou! Saúde! 🥂';
    ctx.clearRect(0,0,416,415);
    ctx.save();
    let zoom=1,anchor=208;
    if(frame===3)zoom=1+.08*(1-ease(t,3.18,3.98));
    if(frame===5||frame===6){zoom=1+.26*ease(t,5.38,6.96);anchor=230}
    if(frame===7){zoom=1.38-.20*ease(t,6.98,7.78);anchor=190}
    if(frame===8)zoom=1+.12*(1-ease(t,7.78,8.25));
    ctx.translate(anchor*(1-zoom),415*(1-zoom));ctx.scale(zoom,zoom);
    if(frame===0){
      for(const [x,y,start] of [[40,59,0],[374,93,.28],[266,32,.67]]){
        const k=(t-start)/.89;
        if(k<=0||k>=1)continue;
        ctx.globalAlpha=1-k*k;
        for(let i=0;i<16;i++){
          const a=i*tau/16,r=(i%2?31:48)*(1-(1-k)**3);
          spark(x+r*Math.cos(a),y+r*Math.sin(a)+15*k*k,5*(1-k)+1);
        }
        ctx.globalAlpha=1;
      }
    }
    ctx.drawImage(sheet,0,frame*415,416,415,0,0,416,415);
    if(frame===0)toast(t*4.48/3.18);
    if(frame===3){
      const k=Math.sin(Math.PI*clamp((t-3.18)/.85));
      ctx.save();ctx.translate(347,58);ctx.rotate(.26);ctx.scale(k,k);
      ctx.font='900 52px system-ui';ctx.lineWidth=6;ctx.strokeStyle='#392413';ctx.fillStyle='#ffdb64';
      ctx.strokeText('?!',0,0);ctx.fillText('?!',0,0);ctx.restore();
    }
    if(frame===5||frame===6||frame===7){
      const x=frame===5?242:frame===6?208:172;
      const lamp=ctx.createRadialGradient(x,385,0,x,385,42);
      lamp.addColorStop(0,'#b9f6ffb8');lamp.addColorStop(1,'#26bfff00');
      ctx.fillStyle=lamp;ctx.fillRect(x-42,343,84,70);
      spark(x+6*Math.sin(10*t),382,6+5*Math.sin(t*17));
    }
    if(frame===8){
      for(let i=0;i<6;i++)spark(130+i*34,348+25*Math.cos(i*2),6+6*Math.sin(6*t+i));
      const k=clamp((t-7.8)/.65);
      ctx.globalAlpha=1-k;
      ctx.beginPath();ctx.ellipse(198,379,28+50*k,14+17*k,0,0,tau);
      ctx.strokeStyle='#85ffb1';ctx.lineWidth=3;ctx.stroke();
    }
    ctx.restore();
    if(caption.textContent!==line)caption.textContent=line;
  }
  function draw(t){
    if(season==="virada"){newYear(t);return}
    const story=plots[season];
    const frame=t<3.22?0:t<5?3:t<6.9?4:t<7.9?5:t<8.8?6:t<10?7:8;
    ctx.clearRect(0,0,416,415);
    ctx.drawImage(sheet,0,frame*415,416,415,0,0,416,415);
    let line=story[t<2.43?0:t<5?1:t<6.9?2:t<10?3:4];
    if(t<4.6){
      ctx.font='58px system-ui';ctx.textAlign='center';ctx.fillStyle='#ff437e';
      const k=ease(t,1.4,2.65);
      ctx.save();ctx.translate(173+95*k,300+82*k-52*Math.sin(k*Math.PI));
      ctx.rotate(.23*Math.sin(t*5)+k*2*Math.PI);ctx.fillText(story[5],0,0);ctx.restore();
      if(t>3.22) {ctx.fillStyle='#ffe39a';ctx.fillText('?!',199,80)}
    }
    if(t>10)for(let i=0;i<6;i++)spark(130+i*34,348+25*Math.cos(i*2),6+6*Math.sin(6*t+i));
    if(caption.textContent!==line)caption.textContent=line;
  }
  function show(on){
    if(button.classList.contains('rf-scene')===on)return;
    button.classList.toggle('rf-scene',on);
    if(on)button.append(canvas,caption);
    else {canvas.remove();caption.remove()}
  }
  function animate(now){
    if(!epoch)epoch=now;
    const end=season==="virada"?9.55:12.2;
    const t=((now-epoch)/1000)%(end+8.75);
    if(t>=end){
      show(false);
    }else if(now-prev>=15){
      draw(t);show(true);prev=now;
    }
    request=requestAnimationFrame(animate);
  }
  function sync(){
    const next=document.getElementById('rf-season')?.dataset.theme;
    cancelAnimationFrame(request);
    epoch=0;prev=-100;season=next;
    show(false);
    if((next!=="virada"&&!plots[next])||quiet.matches||!visible||document.hidden)return;
    if(next==="virada"&&!hands.naturalWidth){
      if(!hands.src)hands.src="/brinde-rafcell.webp?v=2";
      return;
    }
    if(!ready){if(!sheet.src)sheet.src='/rafcell-cenas.webp?v=1';return}
    request=requestAnimationFrame(animate);
  }
  hands.onload=sync;
  sheet.onload=()=>{ready=true;sync()};
  quiet.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  new MutationObserver(sync).observe(document.querySelector('header').parentNode,{childList:true});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(button);
})();
