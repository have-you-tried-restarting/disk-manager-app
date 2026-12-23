// Search and sort, shared by every list.
// Every typed word must appear somewhere, in any order.
const matches = (query, ...fields) => {
  const text = fields.join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every((w) => text.includes(w));
};

// Unknown values always go last, and ties go by name.
const order = (rows, { key, dir }) => rows.sort((a, b) => {
  const x = a[key] ?? '', y = b[key] ?? '';
  if (x === '' || y === '') return (x === '') - (y === '') || a.name.localeCompare(b.name);
  return dir * (typeof x === 'string' ? x.localeCompare(y, undefined, { numeric: true }) : x - y) || a.name.localeCompare(b.name);
});

// Makes the [data-sort] buttons in `head` work. Text starts A to Z, numbers start biggest first; a second click flips it.
function sortable(head, key, draw) {
  const buttons = [...document.querySelectorAll(`${head} [data-sort]`)];
  const sort = { key, dir: -1 };
  const mark = () => buttons.forEach((b) => b.setAttribute('aria-sort', b.dataset.sort !== sort.key ? 'none' : sort.dir > 0 ? 'ascending' : 'descending'));
  buttons.forEach((b) => (b.onclick = () => {
    sort.dir = sort.key === b.dataset.sort ? -sort.dir : 'text' in b.dataset ? 1 : -1;
    sort.key = b.dataset.sort;
    mark(); draw();
  }));
  mark();
  return sort;
}

if (typeof module !== 'undefined') module.exports = { matches, order };
