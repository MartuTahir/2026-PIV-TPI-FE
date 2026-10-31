const panels = [...document.querySelectorAll('.pirate-panel')];
const tabs = [...document.querySelectorAll('[data-case]')];
function select(n) {
  panels.forEach((p, i) => (p.hidden = i !== n));
  tabs.forEach((t, i) => t.setAttribute('aria-pressed', String(i === n)));
}
tabs.forEach(t => t.addEventListener('click', () => select(Number(t.dataset.case))));
document.querySelector('#width').addEventListener('click', e => {
  const narrow = document.querySelector('#examples').classList.toggle('narrow');
  e.currentTarget.setAttribute('aria-pressed', String(narrow));
});
document
  .querySelectorAll('.pirate-actions button')
  .forEach(b =>
    b.addEventListener(
      'click',
      () =>
        (document.querySelector('#status').textContent =
          'Acci�n de demostraci�n: ' + b.textContent + '. No se guardaron datos.'),
    ),
  );
select(0);
