(() => {
  'use strict';

  const form = document.querySelector('[data-search-form]');
  const input = document.querySelector('[data-search]');
  const clearButton = document.querySelector('[data-search-clear]');
  const list = document.querySelector('[data-post-list]');
  const status = document.querySelector('[data-result-count]');
  const emptyState = document.querySelector('[data-empty-state]');

  if (!form || !input || !clearButton || !list || !status || !emptyState) return;

  const cards = Array.from(list.querySelectorAll('[data-post-card]'));
  const total = cards.length;

  const entries = cards.map((card) => ({
    card,
    text: (card.dataset.searchText || '').toLocaleLowerCase('zh-CN'),
  }));

  function filter() {
    const terms = input.value.trim().toLocaleLowerCase('zh-CN').split(/\s+/).filter(Boolean);
    let visible = 0;

    entries.forEach(({ card, text }) => {
      const matches = terms.every((term) => text.includes(term));
      card.hidden = !matches;
      if (matches) visible += 1;
    });

    emptyState.hidden = visible !== 0;
    status.textContent = terms.length === 0
      ? `共 ${total} 篇通报`
      : `找到 ${visible} 篇通报（共 ${total} 篇）`;
  }

  function clear() {
    input.value = '';
    filter();
    input.focus();
  }

  input.addEventListener('input', filter);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') clear();
  });
  clearButton.addEventListener('click', clear);
  form.addEventListener('submit', (event) => event.preventDefault());
})();
