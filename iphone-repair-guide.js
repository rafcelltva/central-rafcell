(() => {
  const get=id=>document.getElementById(id);
  const guide=get('rafcell-iphone-guide'), history=get('iphoneHistory');
  const batteryLabel=get('iphoneBatteryHistoryLabel'), batteryHistory=get('iphoneBatteryHistory');
  if(!guide||!history||!batteryLabel||!batteryHistory)return;
  let lastKey=null;
  function sync(){
    const selected=typeof service==='string'?service:'',brand=get('brand').value,model=get('model').value.trim().toLowerCase();
    const applicable=brand==='Apple'&&(selected==='Troca de tela'||selected==='Troca de bateria');
    const isBattery=applicable&&selected==='Troca de bateria',key=[selected,brand,model].join('|');
    if(lastKey!==null&&key!==lastKey){
      history.value='';batteryHistory.value='';
      if(typeof saveDraft==='function')saveDraft();
    }
    lastKey=key;guide.hidden=!applicable;batteryLabel.hidden=!isBattery;
    batteryHistory.disabled=!isBattery;batteryHistory.required=isBattery;
    get('iphoneGuidePrompt').textContent=isBattery
      ?'Confira se a bateria já foi trocada e o que aparece no histórico. A ausência de aviso não confirma que a peça nunca foi trocada.'
      :'Confira se há algum aviso sobre a tela. Esta informação ajuda a equipe na avaliação.';
  }
  get('services').addEventListener('click',sync);
  get('brand').addEventListener('change',sync);
  get('model').addEventListener('input',sync);
  get('model').addEventListener('change',sync);
  for(const field of [history,batteryHistory])field.addEventListener('change',()=>{if(typeof saveDraft==='function')saveDraft();});
  window.addEventListener('pageshow',sync);sync();
})();
