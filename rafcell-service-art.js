/* Associa a foto ilustrativa ao serviço escolhido no orçamento. */
(() => {
  const art = {
    "Troca de tela": "troca-de-tela",
    "Troca de bateria": "troca-de-bateria",
    "Troca de conector": "conector-de-carga",
    "Reparo de placa": "reparo-de-placa",
    "Microsoldagem": "reparo-de-placa",
    "Reparo de software": "reparo-de-software",
    "Recuperação de oxidados": "celular-molhado",
    "Diagnóstico técnico": "celular-que-nao-liga"
  };
  const chosen = document.getElementById("chosen");
  if (!chosen) return;
  const update = () => {
    const key = art[chosen.textContent.trim()];
    if (key) document.body.dataset.rafcellServiceArt = key;
    else delete document.body.dataset.rafcellServiceArt;
  };
  new MutationObserver(update).observe(chosen, {childList:true, subtree:true, characterData:true});
  update();
})();
