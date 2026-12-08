const items = Array.from(document.querySelectorAll('.item'));

function choose(item) {
  window.trayMenu?.select(item.dataset.action);
}

items.forEach((item) => {
  item.addEventListener('click', () => choose(item));
  
  item.addEventListener('mousemove', () => {
    if (document.activeElement !== item) item.focus({ preventScroll: true });
  });
});

document.addEventListener('keydown', (event) => {
  const index = items.indexOf(document.activeElement);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = index < 0 ? (step > 0 ? 0 : items.length - 1) : (index + step + items.length) % items.length;
    items[next].focus();
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (index >= 0) choose(items[index]);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    window.trayMenu?.close();
  }
});


window.trayMenu?.onShown(() => {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
});
