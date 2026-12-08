// Paging for long tables: 15 rows a page, with "Showing 1–15 of 29" and page buttons under the table.
//   const pager = createPager();
//   const rowsOnThisPage = pager.slice(allRows);   // keeps the page number within range
//   container.append(table, pager.controls());      // controls() is null when everything fits on one page
//   pager.reset();                                   // back to page 1 (call it when the sort or a filter changes)
import { el, button } from './helpers.js';
import { render } from '../shell.js';

export const PAGE_SIZE = 15;

export function createPager(size = PAGE_SIZE) {
  let page = 1;
  let total = 0;
  const pageCount = () => Math.max(1, Math.ceil(total / size));

  // The page numbers to show: first, last and the ones around the current page, with … between.
  function pageNumbers() {
    const last = pageCount();
    const shown = [...new Set([1, page - 1, page, page + 1, last])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
    const out = [];
    shown.forEach((n, i) => {
      if (i && n - shown[i - 1] > 1) out.push('…');
      out.push(n);
    });
    return out;
  }

  return {
    reset() { page = 1; },
    // Turns to the page holding rows[index] (call before slice).
    show(index) { if (index >= 0) page = Math.floor(index / size) + 1; },
    slice(rows) {
      total = rows.length;
      page = Math.min(Math.max(1, page), pageCount());
      return rows.slice((page - 1) * size, page * size);
    },
    controls() {
      if (total <= size) return null;
      const go = (n) => { page = n; render(); };
      const bar = el('nav', 'pager');
      bar.setAttribute('aria-label', 'Pages');
      const from = (page - 1) * size + 1;
      bar.append(el('span', 'pager-info', `Showing ${from}–${Math.min(total, page * size)} of ${total}`));
      const pages = el('div', 'pager-pages');
      const prev = button('‹ Prev', 'page-btn', () => go(page - 1));
      prev.disabled = page === 1;
      pages.append(prev);
      for (const n of pageNumbers()) {
        if (n === '…') { pages.append(el('span', 'pager-gap', '…')); continue; }
        const b = button(String(n), n === page ? 'page-btn current' : 'page-btn', () => go(n));
        if (n === page) b.setAttribute('aria-current', 'page');
        pages.append(b);
      }
      const next = button('Next ›', 'page-btn', () => go(page + 1));
      next.disabled = page === pageCount();
      pages.append(next);
      bar.append(pages);
      return bar;
    },
  };
}
