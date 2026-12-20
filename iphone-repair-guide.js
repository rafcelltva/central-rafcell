(() => {
  const get=id=>document.getElementById(id);
  const guide=get('rafcell-iphone-guide'), history=get('iphoneHistory');
  const batteryLabel=get('iphoneBatteryHistoryLabel'), batteryHistory=get('iphoneBatteryHistory');
  const healthPanel=get('iphoneBatteryHealthPanel'),health=get('iphoneBatteryHealth'),healthWarning=get('iphoneBatteryHealthWarning');
  if(!guide||!history||!batteryLabel||!batteryHistory||!healthPanel||!health||!healthWarning)return;
  function updateHealthWarning(){
    const low=health.value!==''&&health.validity.valid&&Number(health.value)<78;
    healthWarning.classList.toggle('is-low',low);
    healthWarning.textContent=(low?'Saúde informada abaixo de 78%. Avise a equipe para avaliar o aparelho. ':'')+
      'Mesmo com transferência do flex e uso de software, o aviso de bateria pode permanecer. A porcentagem sozinha não determina o resultado. A equipe explicará as opções antes do serviço.';
  }
  let lastKey=null;
  function sync(){
    const selected=typeof service==='string'?service:'',brand=get('brand').value,model=get('model').value.trim().toLowerCase();
    const applicable=brand==='Apple'&&(selected==='Troca de tela'||selected==='Troca de bateria');
    const isBattery=applicable&&selected==='Troca de bateria',key=[selected,brand,model].join('|');
    if(lastKey!==null&&key!==lastKey){
      history.value='';batteryHistory.value='';health.value='';updateHealthWarning();
      if(typeof saveDraft==='function')saveDraft();
    }
    lastKey=key;guide.hidden=!applicable;batteryLabel.hidden=!isBattery;
    healthPanel.hidden=!isBattery;health.disabled=!isBattery;updateHealthWarning();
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
  health.addEventListener('input',()=>{updateHealthWarning();if(typeof saveDraft==='function')saveDraft();});
  window.addEventListener('pageshow',sync);sync();
})();
