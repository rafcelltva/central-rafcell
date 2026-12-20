/* Feedback visual delegado para controles existentes e criados depois. */
(() => {
  const controls = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="checkbox"], [role="radio"], label';
  const timers = new WeakMap();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('click', event => {
    if (motion.matches || !(event.target instanceof Element)) return;
    let control = event.target.closest(controls);
    if (!control || control.closest('[inert], [aria-disabled="true"]') || control.matches(':disabled')) return;
    if (control instanceof HTMLLabelElement) {
      if (!control.control || control.control.disabled) return;
      if (!['checkbox', 'radio'].includes(control.control.type)) return;
    }
    if (control instanceof HTMLInputElement && ['checkbox', 'radio'].includes(control.type) && control.labels?.length) {
      control = control.labels[0];
    }
    clearTimeout(timers.get(control));
    control.classList.remove('rf-pulse-hit');
    void control.offsetWidth;
    control.classList.add('rf-pulse-hit');
    timers.set(control, setTimeout(() => control.classList.remove('rf-pulse-hit'), 800));
  }, {capture:true, passive:true});
})();
