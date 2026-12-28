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
    virada:['Um brinde!','Ai! Molhei o celular!','Calma, amor! Eu cuido.','Operação resgate…','À saúde… da bateria!'],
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
  function glass(x,y,angle,t,level,right){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    const rim='#edfcff';
    const grad=ctx.createLinearGradient(-22,0,22,0);
    ['#d3f6ffcc','#85cfff42','#fff5','#69ccff44','#fff9'].forEach((c,i)=>grad.addColorStop(i/4,c));
    path('M0 -34V19',null,rim,4);
    oval(0,20,19,4,grad);path('M-19 20Q0 27 19 20',null,rim);
    const cup='M-21 -105Q-22 -40 0 -32Q22 -40 21 -105Z';
    path(cup,grad,rim,2.4);
    ctx.save();ctx.clip(new Path2D(cup));
    // A superfície da bebida permanece horizontal.
    ctx.translate(0,-36-50*level);ctx.rotate(-angle);
    const gold=ctx.createLinearGradient(0,0,0,68);
    gold.addColorStop(0,'#ffe998');gold.addColorStop(.48,'#efa21a');gold.addColorStop(1,'#a95205');
    if(level>0.03){
      ctx.fillStyle=gold;ctx.fillRect(-65,0,130,85);
      ctx.fillStyle='#fff9d2';ctx.fillRect(-65,0,130,3);
      for(let i=0;i<18;i++)oval(i*17%37-18,52-(t*31+i*7)%52,1.4,1.6,'#fffbd0');
    }
    ctx.restore();
    oval(0,-105,21,4,'#dff9ff70');
    path('M-21 -105Q0 -113 21 -105Q0 -97 -21 -105M-15 -96L-13 -67',null,rim,2.7);
    ctx.restore();
    if(right){
      ctx.save();ctx.translate(x,y);
      const g=ctx.createLinearGradient(-16,-16,10,47);
      g.addColorStop(0,'#66616a');g.addColorStop(.38,'#292633');g.addColorStop(1,'#0c0c14');
      path('M105 87L40 48Q14 42 4 22L-7 4Q-9 -8 3 -8L18 -17Q38 -25 56 5L108 43Z',g,'#090c17');
      for(let i=0;i<3;i++){
        ctx.save();ctx.translate(i*5,i*12);
        path('M26 2Q-15 -20 -11 -3Q-9 4 12 10',g,'#171520');ctx.restore();
      }
      path('M42 -3Q23 -25 5 -16Q-4 -11 3 -5L20 0',g,'#aaa1a3',1.3);
      ctx.restore();
    }else{
      path('M95 309Q108 302 137 316Q149 325 139 334L118 325Q100 322 95 323','#312e34','#857a75',1.5);
    }
  }
  function toast(t){
    const clink=ease(t,.2,1.1)-ease(t,1.34,1.95);
    const tip=ease(t,1.94,2.62),back=ease(t,2.8,3.22);
    const left=.16+.43*clink-.49*tip;
    const right=-.13-.46*clink-1.85*tip+back;
    const x=288+42*tip+120*back,y=335-32*tip+78*back;
    glass(128,335,left,t,1,false);
    glass(x,y,right,t,1-ease(t,2.36,2.72),true);
    if(t>1 && t<1.6){
      const k=(t-1)/.6;
      for(let i=0;i<7;i++)spark(208+(24+45*k)*Math.cos(i*tau/7),236+(24+38*k)*Math.sin(i*tau/7),13*Math.sin(Math.PI*k));
    }
    // As gotas saem da borda da taça e caem sobre o celular.
    for(let i=0;i<40;i++){
      const a=2.38+i*.009,dt=t-a;
      if(dt<0||dt>.54)continue;
      const q=ease(a,1.94,2.62),r=-.13-1.85*q;
      const px=288+42*q+105*Math.sin(r)-20*Math.cos(r);
      const py=335-32*q-105*Math.cos(r)-20*Math.sin(r);
      const yy=py+680*dt*dt+60*dt;
      if(yy<397)oval(px+(i%5-2)*dt*24,yy,3+i%3,5+i%4,i%3?'#ffc042':'#fff1aa');
    }
  }
  function draw(t){
    const story=plots[season];
    const frame=t<3.22?0:t<5?3:t<6.9?4:t<7.9?5:t<8.8?6:t<10?7:8;
    ctx.clearRect(0,0,416,415);
    ctx.drawImage(sheet,0,frame*415,416,415,0,0,416,415);
    let line=story[t<2.43?0:t<5?1:t<6.9?2:t<10?3:4];
    if(season==='virada'){
      if(t<2.43)line='Um brinde a '+document.querySelector('#rf-season b').textContent.match(/\d{4}/)[0]+'!';
      if(t<3.22)toast(t);
      if(t>2.69&&t<3.75){
        const age=t-2.69;
        for(let i=0;i<28;i++){
          const d=age-i*.017;
          if(d>0&&d<.56)oval((t<3.22?238:174)+Math.sin(i*7)*d*163,391-d*(180+i%7*16)+486*d*d,3,5,'#ffd76c');
        }
      }
    }else if(t<4.6){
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
    const t=((now-epoch)/1000)%20.95;
    if(t>=12.2){
      show(false);
    }else if(now-prev>=32){
      draw(t);show(true);prev=now;
    }
    request=requestAnimationFrame(animate);
  }
  function sync(){
    const next=document.getElementById('rf-season')?.dataset.theme;
    cancelAnimationFrame(request);
    epoch=0;prev=-100;season=next;
    show(false);
    if(!plots[next]||quiet.matches||!visible||document.hidden)return;
    if(!ready){if(!sheet.src)sheet.src='/rafcell-cenas.webp?v=1';return}
    request=requestAnimationFrame(animate);
  }
  sheet.onload=()=>{ready=true;sync()};
  quiet.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  new MutationObserver(sync).observe(document.querySelector('header').parentNode,{childList:true});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(button);
})();
