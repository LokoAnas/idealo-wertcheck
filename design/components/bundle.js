/* @ds-bundle: {"format":4,"namespace":"Wertcheck","components":[{"name":"ReportScreen"},{"name":"VerdictHero"},{"name":"ScenarioToggle"},{"name":"ItemPriceTable"},{"name":"NextStepsPanel"},{"name":"CaveatsPanel"},{"name":"RentBrakePanel"},{"name":"AddDetailsScreen"},{"name":"DropZone"},{"name":"FileChip"},{"name":"PasteBox"},{"name":"LoadExampleButton"},{"name":"ReviewScreen"},{"name":"ItemReviewList"},{"name":"ItemRow"},{"name":"AddItemRow"},{"name":"NotCountedGroup"},{"name":"LeaseFactsForm"},{"name":"EligibilityQuestions"},{"name":"PricingScreen"},{"name":"PricingProgress"},{"name":"LetterScreen"},{"name":"LetterView"},{"name":"AppHeader"},{"name":"StatusBadge"},{"name":"LocaleToggle"},{"name":"StepIndicator"},{"name":"AppFooter"},{"name":"ErrorBanner"},{"name":"Toast"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  var useState = React.useState, useEffect = React.useEffect;
  var cx = function () { return Array.prototype.filter.call(arguments, Boolean).join(' '); };

  /* ------------------------------------------------------------------ data + maths */
  var RATE = 0.02;          // 2% of current value per month (Berlin guideline)
  var USEFUL_LIFE = 10;     // years

  var DEMO_ITEMS = [
    { id: 'sofa', label: '3-seater fabric sofa, grey', short: 'Sofa, 3-seater', category: 'sofa', qty: 1, condition: 'Good condition', age: 3, ageSource: 'assumed', newPrice: 399, matches: 3, status: 'matched' },
    { id: 'bed', label: 'Double bed 140×200 + mattress', short: 'Bed + mattress', category: 'bed', qty: 1, condition: 'Good condition', age: 3, ageSource: 'assumed', newPrice: 349, matches: 4, status: 'matched' },
    { id: 'wardrobe', label: '2-door wardrobe, white', short: 'Wardrobe', category: 'wardrobe', qty: 1, condition: 'Good condition', age: 3, ageSource: 'assumed', newPrice: 179, matches: 5, status: 'matched' },
    { id: 'table', label: 'Dining table + 2 chairs', short: 'Table + 2 chairs', category: 'table', qty: 1, condition: 'Good condition', age: 3, ageSource: 'assumed', newPrice: 149, matches: 3, status: 'matched' },
    { id: 'fridge', label: 'Fridge-freezer', short: 'Fridge-freezer', category: 'fridge', qty: 1, condition: 'Label says 2023', age: 3, ageSource: 'label', ageLabel: 'label 2023', newPrice: 329, matches: 6, status: 'matched' },
    { id: 'washer', label: 'Washing machine', short: 'Washing machine', category: 'washer', qty: 1, condition: 'Good condition', age: 3, ageSource: 'assumed', newPrice: 379, matches: 4, status: 'matched', flag: 'Please check' }
  ];
  var DEMO_NOT_COUNTED = [{ id: 'kitchen', label: 'Fitted kitchen', reason: 'already counted in the Berlin rent index' }];
  var DEMO_LEASE = { surcharge: 380, period: 'month', totalRent: 1250, rentKind: 'cold', size: 40, start: '01.12.2026' };
  var DEMO_SAMPLE_TEXT = 'Furnished 1-room flat, Berlin-Neukölln, 40 m². Rent €1,250/month cold, of which €380/month furniture surcharge. Lease start 1 Dec 2026, open-ended.\nFurniture: grey 3-seater fabric sofa; double bed 140x200 with mattress; white 2-door wardrobe; dining table with 2 chairs; fridge-freezer; washing machine. Fitted kitchen with stove and sink.';

  function itemNew(i) { return (i.newPrice || 0) * i.qty; }
  function itemValue(i, scenario) {
    if (scenario === 'new') return itemNew(i);
    return itemNew(i) * Math.max(0, 1 - i.age / USEFUL_LIFE);
  }
  function calc(items, charged) {
    var inc = items.filter(function (i) { return i.included !== false && i.newPrice != null; });
    var sum = function (f) { return inc.reduce(function (a, i) { return a + f(i); }, 0); };
    var newTotal = sum(function (i) { return itemValue(i, 'new'); });
    var bestTotal = sum(function (i) { return itemValue(i, 'best'); });
    var fairNew = newTotal * RATE, fairBest = bestTotal * RATE;
    function over(fair) { return charged == null ? null : Math.max(0, charged - fair); }
    return {
      newTotal: newTotal, bestTotal: bestTotal, fairNew: fairNew, fairBest: fairBest,
      ratioNew: charged == null ? null : charged / fairNew, ratioBest: charged == null ? null : charged / fairBest,
      overNew: over(fairNew), overBest: over(fairBest),
      yearNew: charged == null ? null : over(fairNew) * 12, yearBest: charged == null ? null : over(fairBest) * 12
    };
  }
  function eur(n, d) {
    var v = Number(n);
    return '€' + v.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  // ratio shown with one decimal, rounded down so it never overstates (380 / 35.68 = 10.65 shows 10.6)
  function ratioText(r) { return (Math.floor(r * 10) / 10).toFixed(1) + '×'; }

  /* ------------------------------------------------------------------ icons */
  var ICONS = {
    check: 'M5 12.5l4.5 4.5L19 7.5',
    x: 'M6 6l12 12M18 6L6 18',
    alert: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8v5M12 16v.01',
    info: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 11v5M12 8v.01',
    help: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM9.7 9.6a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.7M12 17v.01',
    okcircle: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.3l2.8 2.8L16 9.5',
    arrow: 'M7 17L17 7M9 7h8v8',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    chev: 'M6 9l6 6 6-6',
    file: 'M7 3h7l4 4v14H7zM14 3v4h4',
    camera: 'M4 8h3l1.5-2h7L17 8h3v11H4zM12 16.5a3.3 3.3 0 1 0 0-6.6a3.3 3.3 0 0 0 0 6.6z',
    upload: 'M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14',
    copy: 'M9 9h10v11H9zM5 15V4h10',
    print: 'M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z',
    sofa: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v4H3zM6 17v2M18 17v2',
    bed: 'M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5v.01',
    wardrobe: 'M5 3h14v17H5zM12 3v17M10 12v2M14 12v2M7 20v1M17 20v1',
    table: 'M3 8h18M5 8v11M19 8v11M9 8V5h6v3',
    fridge: 'M7 3h10v18H7zM7 10h10M9.5 6v2M9.5 13v3',
    washer: 'M5 3h14v18H5zM5 7h14M8 5v.01M12 17a4 4 0 1 0 0-8a4 4 0 0 0 0 8z',
    kitchen: 'M3 10h18v10H3zM3 14h18M7 6h3M14 6h3'
  };
  function Icon(p) {
    var d = ICONS[p.name] || '';
    return h('svg', { className: cx('wc-icon', p.className), width: p.size || 20, height: p.size || 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
      d.split('M').filter(Boolean).map(function (s, i) { return h('path', { key: i, d: 'M' + s }); }));
  }
  function prefersReduced() {
    try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  /* ------------------------------------------------------------------ shell */
  function StatusBadge(p) {
    var state = p.state || 'live';
    var text = { live: 'idealo live', replay: 'Saved prices', offline: 'idealo offline' }[state];
    return h('span', { className: 'wc-status', 'data-state': state, role: 'status' }, h('span', { className: 'wc-dot', 'aria-hidden': true }), text);
  }

  function LocaleToggle(p) {
    var value = p.value || 'en';
    var name = p.name || 'wc-locale';
    return h('div', { className: 'wc-seg', role: 'radiogroup', 'aria-label': 'Language' },
      ['en', 'de'].map(function (l) {
        return h('label', { key: l },
          h('input', { type: 'radio', name: name, value: l, checked: value === l, onChange: function () { p.onChange && p.onChange(l); }, 'aria-label': l === 'en' ? 'English' : 'Deutsch' }),
          h('span', null, l.toUpperCase()));
      }));
  }

  function AppHeader(p) {
    var tick = h('svg', { className: 'wc-tick', width: 14, height: 22, viewBox: '0 0 14 22', 'aria-hidden': true },
      h('rect', { className: 'wc-tick-a', x: 0.6, y: 0.6, width: 6.8, height: 20.8, rx: 1 }),
      h('rect', { className: 'wc-tick-b', x: 10, y: 11, width: 3, height: 10.4 }));
    return h('header', { className: 'wc-header' },
      h('div', { className: 'wc-header-brand' },
        h('span', { className: 'wc-wordmark' }, tick, h('span', { className: 'wc-display' }, 'idealo Wertcheck')),
        h('span', { className: 'wc-feature' }, 'Möbliert-Check')),
      h(StatusBadge, { state: p.status || 'live' }),
      h(LocaleToggle, { value: p.locale || 'en', onChange: p.onLocale }));
  }

  var STEPS = ['Add details', 'Review', 'Prices', 'Result', 'Letter'];
  function StepIndicator(p) {
    var cur = p.current || 1;
    return h('nav', { 'aria-label': 'Progress' },
      h('ol', { className: 'wc-steps' }, STEPS.map(function (s, i) {
        var n = i + 1, st = n < cur ? 'done' : n === cur ? 'current' : 'todo';
        return h('li', { key: s, className: 'wc-step', 'data-state': st, 'aria-current': st === 'current' ? 'step' : undefined },
          h('span', { className: 'wc-step-n' }, st === 'done' ? h(Icon, { name: 'check', size: 16 }) : n), s);
      })),
      h('p', { className: 'wc-steps-compact' }, 'Step ', cur, ' of 5 · ', h('b', null, STEPS[cur - 1])));
  }

  function AppFooter() {
    return h('footer', { className: 'wc-footer' },
      h('span', { className: 'wc-footer-main' }, 'Not legal advice. The Berlin guideline isn’t binding; only a court decides.'),
      h('span', null, 'Prices via idealo'),
      h('span', null, 'A concept for idealo'),
      h('a', { href: '#delete' }, 'Delete my data'));
  }

  function ErrorBanner(p) {
    var tone = p.tone || 'info';
    return h('div', { className: 'wc-banner', 'data-tone': tone, role: tone === 'error' ? 'alert' : 'status' },
      h(Icon, { name: tone === 'error' ? 'alert' : 'info', size: 22 }),
      h('div', { className: 'wc-banner-body' },
        p.title && h('div', { className: 'wc-banner-title' }, p.title),
        h('div', null, p.message)),
      p.actionLabel && h('button', { type: 'button', className: 'wc-btn wc-btn--secondary wc-btn--small', onClick: p.onAction }, p.actionLabel));
  }

  function Toast(p) {
    return h('div', { className: 'wc-toast', role: 'status' }, h(Icon, { name: 'check', size: 18 }), p.message || 'Done');
  }

  /* ------------------------------------------------------------------ step 1 */
  function FileChip(p) {
    var st = p.status || 'ok';
    return h('span', { className: 'wc-chip', 'data-status': st },
      st === 'reading' ? h('span', { className: 'wc-pulse', 'aria-hidden': true }) : h(Icon, { name: st === 'error' ? 'alert' : 'check', size: 16 }),
      h('span', { className: 'wc-chip-name' }, p.name),
      p.message && h('span', { className: cx('wc-chip-msg', st === 'error' && 'wc-chip-msg--err') }, p.message),
      p.onRemove && h('button', { type: 'button', className: 'wc-chip-x', onClick: p.onRemove, 'aria-label': 'Remove ' + p.name }, h(Icon, { name: 'x', size: 14 })));
  }

  function DropZone(p) {
    var st = useState(false), over = st[0], setOver = st[1];
    return h('div', {
      className: 'wc-drop', 'data-over': over,
      onDragOver: function (e) { e.preventDefault(); setOver(true); },
      onDragLeave: function () { setOver(false); },
      onDrop: function (e) { e.preventDefault(); setOver(false); p.onFiles && p.onFiles(e.dataTransfer.files); }
    },
      h(Icon, { name: 'upload', size: 28 }),
      h('div', { className: 'wc-drop-title' }, 'Drop photos, a lease PDF or a listing screenshot'),
      h('div', { className: 'wc-hint' }, 'JPG, PNG, HEIC, PDF, DOCX, up to 25 files'),
      h('div', { className: 'wc-drop-actions' },
        h('button', { type: 'button', className: 'wc-btn wc-btn--secondary', onClick: p.onChoose }, 'Choose files'),
        h('button', { type: 'button', className: 'wc-btn wc-btn--secondary wc-mobile-only', onClick: p.onCamera }, h(Icon, { name: 'camera', size: 18 }), 'Take a photo')));
  }

  function PasteBox(p) {
    var id = p.id || 'wc-paste';
    return h('div', { className: 'wc-field' },
      h('label', { className: 'wc-label', htmlFor: id }, 'Or type what’s in the flat, or paste a listing'),
      h('textarea', { id: id, className: 'wc-textarea', value: p.value || '', onChange: function (e) { p.onChange && p.onChange(e.target.value); }, placeholder: 'e.g. Furnished 1-room flat in Neukölln, 40 m², €380 furniture surcharge. Grey sofa, double bed, wardrobe, washing machine…' }));
  }

  function LoadExampleButton(p) {
    return h('button', { type: 'button', className: 'wc-link-btn', onClick: p.onClick }, 'Try an example');
  }

  function AddDetailsScreen(p) {
    var files = p.files || [];
    var text = p.text || '';
    var canGo = files.some(function (f) { return f.status !== 'error'; }) || text.trim().length > 0;
    var lede = h('div', null,
      h('h1', { className: 'wc-h1 wc-display' }, 'Is your furniture surcharge fair?'),
      h('p', { className: 'wc-lede-p' }, 'Add photos of the flat, your lease, or just list what’s in it. We price every item with idealo and check it against the Berlin guideline.'));
    if (p.loading) {
      return h('main', { className: 'wc-screen' }, lede,
        h('div', { style: { marginTop: 32 } }, h('div', { className: 'wc-stage', role: 'status' }, h('span', { className: 'wc-pulse', 'aria-hidden': true }), p.stage || 'Reading 6 photos…')),
        h('div', { className: 'wc-skel-rows', 'aria-hidden': true }, [0, 1, 2, 3].map(function (i) {
          return h('div', { className: 'wc-skel-row', key: i }, h('span', { className: 'wc-skel wc-skel-thumb' }), h('div', { style: { display: 'grid', gap: 8 } }, h('span', { className: 'wc-skel', style: { width: (62 - i * 7) + '%' } }), h('span', { className: 'wc-skel', style: { width: '34%', height: 12 } })), h('span', { className: 'wc-skel', style: { height: 36 } }));
        })));
    }
    return h('main', { className: 'wc-screen' }, lede,
      h('div', { className: 'wc-add-grid' },
        p.error && h(ErrorBanner, { tone: 'error', title: p.error.title, message: p.error.message }),
        h(DropZone, { onChoose: p.onChoose, onCamera: p.onCamera, onFiles: p.onFiles }),
        files.length > 0 && h('div', { className: 'wc-chips' }, files.map(function (f, i) { return h(FileChip, { key: i, name: f.name, status: f.status, message: f.message, onRemove: p.onRemoveFile && function () { p.onRemoveFile(i); } }); })),
        h(PasteBox, { value: text, onChange: p.onText }),
        h('div', { className: 'wc-actions-row' },
          h('button', { type: 'button', className: 'wc-btn wc-btn--primary', disabled: !canGo, onClick: p.onSubmit }, 'Find my furniture'),
          h(LoadExampleButton, { onClick: p.onExample }),
          !canGo && h('span', { className: 'wc-hint' }, 'Add photos, your lease, or type what’s in the flat'))));
  }

  /* ------------------------------------------------------------------ step 2 */
  function ItemRow(p) {
    var it = p.item;
    var on = it.included !== false;
    return h('li', { className: 'wc-row', 'data-off': !on },
      h('label', { className: 'wc-check' },
        h('input', { type: 'checkbox', checked: on, onChange: function (e) { p.onToggle && p.onToggle(e.target.checked); }, 'aria-label': 'Count ' + it.label }),
        h('span', null, h(Icon, { name: 'check', size: 16 }))),
      h('div', { className: 'wc-thumb', 'aria-hidden': true }, h(Icon, { name: it.category, size: 26 })),
      h('div', null,
        h('div', null, h('span', { className: 'wc-row-name' }, it.label), it.flag && h('span', { className: 'wc-row-flag' }, h(Icon, { name: 'alert', size: 14 }), it.flag)),
        h('div', { className: 'wc-row-meta' }, it.condition + ', ' + it.age + ' yrs' + (it.ageSource === 'assumed' ? ' (assumed)' : ''))),
      h('div', { className: 'wc-qty', role: 'group', 'aria-label': 'Quantity of ' + it.label },
        h('button', { type: 'button', 'aria-label': 'One fewer', onClick: function () { p.onQty && p.onQty(Math.max(1, it.qty - 1)); } }, h(Icon, { name: 'minus', size: 16 })),
        h('output', null, it.qty),
        h('button', { type: 'button', 'aria-label': 'One more', onClick: function () { p.onQty && p.onQty(it.qty + 1); } }, h(Icon, { name: 'plus', size: 16 }))));
  }

  function AddItemRow(p) {
    var st = useState(''), v = st[0], setV = st[1];
    return h('div', { className: 'wc-add-row' },
      h('input', { className: 'wc-input', value: v, onChange: function (e) { setV(e.target.value); }, 'aria-label': 'Item to add', placeholder: 'e.g. Bedside table' }),
      h('button', { type: 'button', className: 'wc-btn wc-btn--secondary', onClick: function () { if (v.trim()) { p.onAdd && p.onAdd(v.trim()); setV(''); } } }, h(Icon, { name: 'plus', size: 16 }), 'Add an item'));
  }

  function ItemReviewList(p) {
    var items = p.items || [];
    return h('div', null,
      h('ul', { className: 'wc-rows' }, items.map(function (it, i) {
        return h(ItemRow, { key: it.id || i, item: it, onQty: p.onQty && function (q) { p.onQty(i, q); }, onToggle: p.onToggle && function (b) { p.onToggle(i, b); } });
      })),
      h(AddItemRow, { onAdd: p.onAdd }));
  }

  function NotCountedGroup(p) {
    var items = p.items || [];
    return h('details', { className: 'wc-notcounted', open: p.open },
      h('summary', null, h(Icon, { name: 'chev', size: 16 }), 'Not counted (' + items.length + ')'),
      h('ul', null, items.map(function (i) { return h('li', { key: i.id }, i.label + ': ' + i.reason); })));
  }

  function LeaseFactsForm(p) {
    var l = Object.assign({}, DEMO_LEASE, p.lease || {});
    return h('div', { className: 'wc-facts' },
      h('div', { className: 'wc-field' }, h('label', { className: 'wc-label', htmlFor: 'wc-f-sur' }, 'Furniture surcharge'),
        h('div', { className: 'wc-inline' }, h('input', { id: 'wc-f-sur', className: 'wc-input wc-input--num', defaultValue: l.surcharge, inputMode: 'decimal' }), h('span', null, '€ per'),
          h('select', { className: 'wc-select', style: { maxWidth: 130 }, defaultValue: l.period, 'aria-label': 'Period' }, h('option', { value: 'month' }, 'month'), h('option', { value: 'week' }, 'week'), h('option', { value: 'day' }, 'day')))),
      h('div', { className: 'wc-field' }, h('label', { className: 'wc-label', htmlFor: 'wc-f-rent' }, 'Total rent'),
        h('div', { className: 'wc-inline' }, h('input', { id: 'wc-f-rent', className: 'wc-input wc-input--num', defaultValue: l.totalRent, inputMode: 'decimal' }), h('span', null, '€'),
          h('div', { className: 'wc-radios', role: 'radiogroup', 'aria-label': 'Cold or warm' },
            h('label', null, h('input', { type: 'radio', name: 'wc-kind', defaultChecked: l.rentKind === 'cold' }), 'cold'),
            h('label', null, h('input', { type: 'radio', name: 'wc-kind', defaultChecked: l.rentKind === 'warm' }), 'warm')))),
      h('div', { className: 'wc-field' }, h('label', { className: 'wc-label', htmlFor: 'wc-f-size' }, 'Size'),
        h('div', { className: 'wc-inline' }, h('input', { id: 'wc-f-size', className: 'wc-input wc-input--num', defaultValue: l.size, inputMode: 'decimal' }), h('span', null, 'm²'))),
      h('div', { className: 'wc-field' }, h('label', { className: 'wc-label', htmlFor: 'wc-f-start' }, 'Lease start'),
        h('input', { id: 'wc-f-start', className: 'wc-input', style: { maxWidth: 180 }, defaultValue: l.start, placeholder: 'DD.MM.YYYY' })));
  }

  var QUESTIONS = [
    { id: 'berlin', q: 'Is the flat in Berlin?' },
    { id: 'temp', q: 'Is it for temporary use only?' },
    { id: 'new', q: 'Is it a new build (after 2014)?' }
  ];
  function EligibilityQuestions(p) {
    var st = useState(p.answers || { berlin: 'yes', temp: 'unknown', new: 'no' }), a = st[0], setA = st[1];
    return h('div', null, QUESTIONS.map(function (q) {
      return h('div', { className: 'wc-q', key: q.id, role: 'group', 'aria-labelledby': 'wc-q-' + q.id },
        h('span', { id: 'wc-q-' + q.id }, q.q),
        h('div', { className: 'wc-seg', role: 'radiogroup', 'aria-label': q.q, style: { alignSelf: 'flex-start' } },
          [['yes', 'Yes'], ['no', 'No'], ['unknown', 'Not sure']].map(function (o) {
            return h('label', { key: o[0] },
              h('input', { type: 'radio', name: 'wc-elig-' + q.id, checked: a[q.id] === o[0], onChange: function () { var n = Object.assign({}, a); n[q.id] = o[0]; setA(n); p.onChange && p.onChange(n); } }),
              h('span', null, o[1]));
          })));
    }));
  }

  function ReviewScreen(p) {
    var st = useState(p.items || DEMO_ITEMS), items = st[0], setItems = st[1];
    var upd = function (i, patch) { setItems(items.map(function (it, k) { return k === i ? Object.assign({}, it, patch) : it; })); };
    return h('main', { className: 'wc-screen' },
      h('h1', { className: 'wc-h1 wc-display' }, 'Here’s what we found. Check it before we look up prices.'),
      h('div', { className: 'wc-two' },
        h('div', null,
          h(ItemReviewList, {
            items: items,
            onQty: function (i, q) { upd(i, { qty: q }); },
            onToggle: function (i, b) { upd(i, { included: b }); },
            onAdd: function (label) { setItems(items.concat([{ id: 'x' + items.length, label: label, category: 'table', qty: 1, condition: 'Good condition', age: 3, ageSource: 'assumed' }])); }
          }),
          h(NotCountedGroup, { items: p.notCounted || DEMO_NOT_COUNTED, open: true }),
          h('div', { style: { marginTop: 32 } }, h('button', { type: 'button', className: 'wc-btn wc-btn--primary', onClick: p.onPrice }, 'Price items with idealo'))),
        h('aside', null,
          h('h2', { className: 'wc-aside-title wc-display' }, 'Lease facts'),
          h(LeaseFactsForm, { lease: p.lease }),
          h('h2', { className: 'wc-aside-title wc-display', style: { marginTop: 40, marginBottom: 8 } }, 'A few questions'),
          h(EligibilityQuestions, { answers: p.answers }))));
  }

  /* ------------------------------------------------------------------ step 3 */
  function PricingProgress(p) {
    var rows = p.rows || [];
    return h('ul', { className: 'wc-rows', style: { borderTop: 0 }, 'aria-live': 'polite' }, rows.map(function (r, i) {
      var st = r.status;
      var lead = st === 'done' ? h(Icon, { name: 'check', size: 20, className: 'wc-ico-done' })
        : st === 'estimate' ? h(Icon, { name: 'alert', size: 20, className: 'wc-ico-est' })
        : st === 'searching' ? h('span', { className: 'wc-pulse', 'aria-hidden': true }) : h('span', { style: { width: 20 } });
      var note = st === 'done' ? r.matches + ' comparable' : st === 'estimate' ? 'Estimate, no idealo match' : st === 'searching' ? 'searching' : '';
      return h('li', { className: 'wc-prow', key: r.label, 'data-status': st },
        lead,
        h('div', { className: 'wc-prow-name' }, r.label),
        st === 'estimate' ? h('button', { type: 'button', className: 'wc-link-btn wc-small', onClick: p.onRetry }, 'Retry') : h('span', { className: 'wc-prow-note' }, note),
        st === 'done' || st === 'estimate' ? h('span', { className: 'wc-prow-price' }, eur(r.price))
          : st === 'searching' ? h('span', { className: 'wc-skel', style: { width: 64, height: 22 }, 'aria-hidden': true }) : h('span', { className: 'wc-prow-price' }));
    }));
  }

  function PricingScreen(p) {
    var rows = p.rows || [];
    var total = rows.reduce(function (a, r) { return a + ((r.status === 'done' || r.status === 'estimate') ? r.price : 0); }, 0);
    var priced = rows.filter(function (r) { return r.status === 'done' || r.status === 'estimate'; }).length;
    var allDone = priced === rows.length;
    return h('main', { className: 'wc-screen' },
      h('h1', { className: 'wc-h1 wc-display' }, allDone ? 'All items priced.' : 'Looking up prices on idealo…'),
      p.banner && h('div', { style: { marginTop: 24 } }, h(ErrorBanner, p.banner)),
      h('div', { className: 'wc-two', style: { gridTemplateColumns: 'minmax(0, 1.7fr) minmax(240px, 1fr)' } },
        h('div', null, h(PricingProgress, { rows: rows, onRetry: p.onRetry }), h('p', { className: 'wc-tfoot' }, 'Prices via idealo')),
        h('aside', { className: 'wc-total', 'aria-label': 'Running total' },
          h('div', null, 'Running total'),
          h('div', { className: 'wc-total-fig wc-display' }, eur(total)),
          h('div', { className: 'wc-total-sub' }, priced + ' of ' + rows.length + ' items priced, new prices'))));
  }

  /* ------------------------------------------------------------------ step 4 */
  function niceMax(v) {
    var pow = Math.pow(10, Math.floor(Math.log10(v)));
    var c = [1, 2, 4, 5, 10];
    for (var i = 0; i < c.length; i++) if (c[i] * pow >= v) return c[i] * pow;
    return 10 * pow;
  }
  function majorStep(max) {
    var s = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
    for (var i = 0; i < s.length; i++) if (max / s[i] <= 8) return s[i];
    return 1000;
  }
  function anchorStyle(pct, onTop) {
    // Hug the mark: left-aligned from it, or right-aligned to it when it sits in the right half.
    return pct > 55
      ? { right: (100 - pct) + '%', maxWidth: pct + '%' }
      : { left: pct + '%', maxWidth: 'calc(100% - ' + pct + '%)' };
  }

  function VerdictHero(p) {
    var verdict = p.verdict || 'far_above';
    var cannot = verdict === 'cannot_compare' || p.charged == null;
    var charged = cannot ? null : p.charged;
    var fair = p.fair;
    var scenario = p.scenario === 'best' ? 'best' : 'new';
    var tone = verdict === 'within' ? 'ok' : 'over';
    var max = niceMax(Math.max(charged || 0, fair) * 1.05);
    var step = majorStep(max), minor = step / 5;
    var pctOf = function (v) { return Math.min(100, v / max * 100); };

    var st = useState(prefersReduced()), on = st[0], setOn = st[1];
    var st2 = useState(true), intro = st2[0], setIntro = st2[1];
    useEffect(function () {
      if (prefersReduced()) { setIntro(false); return; }
      var a = requestAnimationFrame(function () { requestAnimationFrame(function () { setOn(true); }); });
      var t = setTimeout(function () { setIntro(false); }, 1100);
      return function () { cancelAnimationFrame(a); clearTimeout(t); };
    }, []);

    var ticks = [], labels = [];
    for (var v = 0, i = 0; v <= max + 1e-9; v += minor, i++) {
      var isMajor = Math.abs(v / step - Math.round(v / step)) < 1e-9;
      ticks.push(h('span', { key: 't' + i, className: cx('wc-tick', isMajor && 'wc-tick--major'), style: { left: pctOf(v) + '%' }, 'aria-hidden': true }));
    }
    var mi = 0;
    for (var m = 0; m <= max + 1e-9; m += step, mi++) {
      labels.push(h('span', { key: 'l' + mi, className: cx('wc-tick-label', mi % 2 === 1 && 'wc-alt'), 'data-first': m === 0, 'data-last': Math.abs(m - max) < 1e-9, style: { left: pctOf(m) + '%' }, 'aria-hidden': true }, m === 0 ? eur(0) : String(m)));
    }
    var fairPct = pctOf(fair), chPct = charged == null ? 0 : pctOf(charged);
    var over = scenario === 'best' ? p.overBest : p.overNew;
    var ratio = charged == null ? null : charged / fair;
    var under = charged != null && charged <= fair;

    var tape = h('div', { className: 'wc-tape', role: 'img', 'aria-label': cannot ? 'Ruler showing the guideline maximum of ' + eur(fair) + ' a month' : 'Ruler in euros per month: guideline maximum ' + eur(fair) + ', you pay ' + eur(charged) },
      h('div', { className: 'wc-scale' }, ticks, labels),
      h('div', { className: 'wc-lane' },
        !cannot && h('div', { className: 'wc-bar', 'data-tone': tone, 'data-intro': intro, style: { width: on ? chPct + '%' : '0%' } })),
      h('div', { className: 'wc-marker', style: { left: fairPct + '%' } }));

    var fairLabel = h('div', { className: 'wc-anchor wc-anchor--top wc-hero-fig-wrap', 'data-align': fairPct > 55 ? 'right' : 'left', style: anchorStyle(fairPct) },
      h('span', { className: 'wc-hero-fig wc-hero-fig--fair wc-display' }, eur(fair)),
      h('span', { className: 'wc-anchor-cap' }, h('b', { style: { fontWeight: 500 } }, 'guideline maximum'), scenario === 'new' ? ', even if everything were new' : ', best estimate'));
    var chargedLabel = !cannot && h('div', { className: 'wc-anchor wc-anchor--bottom wc-hero-fig-wrap', 'data-align': chPct > 55 ? 'right' : 'left', style: anchorStyle(chPct) },
      h('span', { className: cx('wc-hero-fig wc-display', 'wc-hero-fig--' + tone) }, eur(charged)),
      h('span', { className: 'wc-anchor-cap' }, h('b', { style: { fontWeight: 500 } }, 'you pay'), ' each month'));

    var below;
    if (cannot) {
      below = h('div', { className: 'wc-hero-cc' },
        h('p', null, 'Your lease doesn’t state the surcharge. Ask your landlord how it was calculated.'),
        h('button', { type: 'button', className: 'wc-btn wc-btn--primary', onClick: p.onLetter }, 'Write the letter'));
    } else {
      below = h('div', { className: 'wc-ratio', 'data-on': on, 'data-tone': tone },
        h('div', { className: 'wc-ratio-line' },
          h('span', { className: 'wc-ratio-fig wc-display' }, ratioText(ratio)),
          h('span', { className: 'wc-ratio-cap wc-display' }, 'the guideline maximum')),
        under
          ? h('p', { className: 'wc-ratio-sub' }, h('b', null, eur(fair - charged)), ' a month below it. That looks fair.')
          : h('p', { className: 'wc-ratio-sub' }, 'Up to ', h('b', null, eur(over)), ' a month above it, about ', h('b', null, eur(over * 12)), ' a year.'));
    }

    return h('section', { className: 'wc-hero', 'aria-label': 'Charged amount against the guideline maximum' },
      h('div', { className: 'wc-tape-fig' }, fairLabel),
      tape,
      !cannot && h('div', { className: 'wc-tape-fig', style: { height: 'auto', minHeight: 'calc(64px + 36px)' } }, chargedLabel),
      below);
  }

  function ScenarioToggle(p) {
    var value = p.value || 'new';
    return h('div', { className: 'wc-scenario' },
      h('div', { className: 'wc-seg wc-seg--lg', role: 'radiogroup', 'aria-label': 'Scenario' },
        h('label', null, h('input', { type: 'radio', name: 'wc-scen', checked: value === 'new', onChange: function () { p.onChange && p.onChange('new'); } }), h('span', null, 'Even if new')),
        h('label', null, h('input', { type: 'radio', name: 'wc-scen', checked: value === 'best', onChange: function () { p.onChange && p.onChange('best'); } }), h('span', null, 'Best estimate: ' + eur(p.bestValue == null ? 25 : p.bestValue)))),
      h('span', { className: 'wc-hint' }, value === 'new' ? 'The most landlord-friendly assumption: every item valued as brand new.' : 'Uses the age of each item: from labels where we found them, 3 years where we assumed.'));
  }

  function ItemPriceTable(p) {
    var items = p.items || [];
    var scenario = p.scenario === 'best' ? 'best' : 'new';
    var inc = items.filter(function (i) { return i.included !== false; });
    var tot = inc.reduce(function (a, i) { return a + itemValue(i, scenario); }, 0);
    var totNew = inc.reduce(function (a, i) { return a + itemNew(i); }, 0);
    var ageText = function (i) { return i.ageSource === 'label' ? i.ageLabel : i.age + ' yrs*'; };
    var priceNode = function (i) {
      return i.status === 'estimate'
        ? h('span', { className: 'wc-price-est' }, eur(i.newPrice))
        : h('a', { className: 'wc-price-link', href: i.url || '#idealo', 'aria-label': 'View ' + i.short + ' on idealo, ' + eur(i.newPrice) }, eur(i.newPrice), h(Icon, { name: 'arrow', size: 16 }));
    };
    return h('div', null,
      h('div', { className: 'wc-table', role: 'table', 'aria-label': 'Item prices' },
        h('div', { className: 'wc-trow wc-trow--head', role: 'row' },
          h('span', { role: 'columnheader' }, 'Item'), h('span', { className: 'wc-tnum', role: 'columnheader' }, 'Qty'), h('span', { role: 'columnheader' }, 'Age'),
          h('span', { className: 'wc-tnum', role: 'columnheader' }, 'New price'), h('span', { className: 'wc-tnum', role: 'columnheader' }, scenario === 'new' ? 'Value if new' : 'Current value')),
        items.map(function (i) {
          if (i.included === false) {
            return h('div', { className: 'wc-trow wc-trow--na', role: 'row', key: i.id },
              h('span', { className: 'wc-tname', style: { gridColumn: '1 / -1', fontWeight: 400 }, role: 'cell' }, i.label + ': not counted (already in the Berlin rent index)'));
          }
          return h('div', { className: 'wc-trow', role: 'row', key: i.id },
            h('span', { role: 'cell' }, h('span', { className: 'wc-tname' }, i.short), i.status === 'estimate' && h('div', { className: 'wc-tsub' }, 'Estimate, no idealo match')),
            h('span', { className: 'wc-tnum wc-c-qty', role: 'cell' }, i.qty),
            h('span', { className: 'wc-c-age', role: 'cell' }, ageText(i)),
            h('span', { className: 'wc-tnum wc-c-new', role: 'cell' }, priceNode(i)),
            h('span', { className: 'wc-tnum wc-c-val', role: 'cell' }, eur(itemValue(i, scenario))),
            h('span', { className: 'wc-c-meta' }, h('span', null, 'Qty ' + i.qty), h('span', null, ageText(i)), h('span', null, 'New ', priceNode(i))));
        }),
        h('div', { className: 'wc-trow wc-trow--total', role: 'row' },
          h('span', { className: 'wc-tname', role: 'cell' }, 'Total'), h('span', { className: 'wc-c-qty' }), h('span', { className: 'wc-c-age' }),
          h('span', { className: 'wc-tnum wc-c-new', role: 'cell' }, eur(totNew)), h('span', { className: 'wc-tnum wc-c-val', role: 'cell' }, eur(tot))),
        h('div', { className: 'wc-trow wc-trow--guide', role: 'row' },
          h('span', { role: 'cell' }, 'Guideline maximum: 2% of the value, a month'), h('span', { className: 'wc-c-qty' }), h('span', { className: 'wc-c-age' }), h('span', { className: 'wc-c-new' }),
          h('span', { className: 'wc-tnum wc-c-val', style: { fontWeight: 700 }, role: 'cell' }, eur(tot * RATE)))),
      h('p', { className: 'wc-tfoot' }, 'Prices via idealo. * assumed age'));
  }

  var CAVEATS = [
    'The Berlin guideline is not legally binding. In a dispute, only a court decides.',
    'This is an estimate based on current replacement prices, not legal advice. A tenants’ association (Mieterverein) or lawyer can check your case.',
    'A federal rent-law reform on furnished flats has been proposed. Check the current rules.'
  ];
  function CaveatsPanel(p) {
    var warns = p.warnings || [];
    return h('section', { className: 'wc-caveats', 'aria-label': 'Caveats' },
      h('ul', null,
        warns.map(function (w, i) { return h('li', { key: 'w' + i, className: 'wc-warn' }, w); }),
        CAVEATS.map(function (c, i) { return h('li', { key: i }, c); })));
  }

  function RentBrakePanel(p) {
    var st = useState(p.rentPerSqm == null ? '' : String(p.rentPerSqm)), per = st[0], setPer = st[1];
    var st2 = useState(String(p.size || 40)), size = st2[0], setSize = st2[1];
    var fair = p.fair == null ? 35.68 : p.fair;
    var ok = parseFloat(per) > 0 && parseFloat(size) > 0;
    var allowed = ok ? parseFloat(per) * parseFloat(size) * 1.1 + fair : null;
    return h('details', { className: 'wc-rb', open: p.open },
      h('summary', null, h(Icon, { name: 'chev', size: 16 }), 'Rough rent-brake check (optional)'),
      h('div', { className: 'wc-rb-body' },
        h('p', { className: 'wc-muted wc-small', style: { maxWidth: '60ch' } }, 'Look up the local comparative rent per m² in the official Berlin Mietspiegel, then enter it here.'),
        h('div', { className: 'wc-rb-grid' },
          h('div', { className: 'wc-field' }, h('label', { className: 'wc-label', htmlFor: 'wc-rb-p' }, 'Comparative rent, € per m²'), h('input', { id: 'wc-rb-p', className: 'wc-input wc-input--num', inputMode: 'decimal', value: per, onChange: function (e) { setPer(e.target.value); }, placeholder: '11.50' })),
          h('div', { className: 'wc-field' }, h('label', { className: 'wc-label', htmlFor: 'wc-rb-s' }, 'Size, m²'), h('input', { id: 'wc-rb-s', className: 'wc-input wc-input--num', inputMode: 'decimal', value: size, onChange: function (e) { setSize(e.target.value); } }))),
        ok && h('div', { className: 'wc-rb-out' },
          h('div', null, 'Rough upper limit for the cold rent, including furniture'),
          h('b', null, eur(allowed)), h('span', null, ' a month'),
          h('p', { className: 'wc-muted wc-small', style: { marginTop: 8 } }, 'Rough check only: comparative rent × size × 1.10, plus the guideline maximum for furniture.'))));
  }

  function NextStepsPanel(p) {
    return h('aside', { className: 'wc-next', 'aria-label': 'Next steps' },
      h('h2', { className: 'wc-h3 wc-display' }, 'What you can do next'),
      h('ol', null,
        h('li', null, h('div', null, h('b', null, 'Ask how it was calculated'), h('button', { type: 'button', className: 'wc-btn wc-btn--primary', onClick: p.onLetter }, 'Write the letter'))),
        h('li', null, h('div', null, h('b', null, 'Get advice from a tenants’ association'), h('span', { className: 'wc-muted wc-small' }, 'The Berliner Mieterverein and others can check your lease.'))),
        h('li', null, h('div', null, h('b', null, 'Keep this report'), h('button', { type: 'button', className: 'wc-btn wc-btn--secondary', onClick: p.onPrint }, h(Icon, { name: 'print', size: 18 }), 'Print report')))));
  }

  var HEADLINES = {
    far_above: 'Your surcharge is far above the Berlin guideline.',
    well_above: 'Your surcharge is well above the Berlin guideline.',
    slightly_above: 'Your surcharge is slightly above the Berlin guideline.',
    within: 'This surcharge looks fair under the Berlin guideline.'
  };
  function ReportScreen(p) {
    var items = p.items || DEMO_ITEMS;
    var verdict = p.verdict || 'far_above';
    var charged = verdict === 'cannot_compare' ? null : (p.charged == null ? 380 : p.charged);
    var c = calc(items, charged);
    var st = useState(p.scenario || 'new'), sc = st[0], setSc = st[1];
    var scenario = p.scenario ? p.scenario : sc;
    var fair = scenario === 'best' ? c.fairBest : c.fairNew;
    var tone = verdict === 'within' ? 'ok' : verdict === 'cannot_compare' ? 'none' : 'over';
    var headline = verdict === 'cannot_compare' ? 'Under the guideline, the furniture share is up to ' + eur(fair) + ' a month.' : HEADLINES[verdict];
    var icon = verdict === 'within' ? 'okcircle' : verdict === 'cannot_compare' ? 'help' : 'alert';
    return h('main', { className: 'wc-screen' },
      h('div', { className: 'wc-report-head' },
        h(Icon, { name: icon, size: 32, className: 'wc-verdict-icon' }),
        h('h1', { className: 'wc-h1 wc-display' }, headline)),
      h(VerdictHero, { key: verdict + (p.replayKey || ''), verdict: verdict, charged: charged, fair: fair, scenario: scenario, overNew: c.overNew, overBest: c.overBest, onLetter: p.onLetter }),
      h(ScenarioToggle, { value: scenario, bestValue: c.fairBest, onChange: function (v) { setSc(v); p.onScenario && p.onScenario(v); } }),
      h('div', { className: 'wc-report-cols' },
        h(ItemPriceTable, { items: items.concat([{ id: 'kitchen', label: 'Fitted kitchen', included: false }]), scenario: scenario }),
        h(NextStepsPanel, { onLetter: p.onLetter, onPrint: p.onPrint })),
      h(CaveatsPanel, { warnings: p.warnings }),
      h(RentBrakePanel, { fair: c.fairNew }));
  }

  /* ------------------------------------------------------------------ step 5 */
  function Ph(p) {
    var ro = p.lang === 'en';
    var len = Math.max(p.value ? p.value.length : 0, p.placeholder.length) + 1;
    return h('input', { className: cx('wc-ph', ro && 'wc-ph--ro'), value: p.value || '', readOnly: ro, placeholder: p.placeholder, onChange: function (e) { p.onChange && p.onChange(e.target.value); }, 'aria-label': p.label, style: { width: len + 'ch' }, tabIndex: ro ? -1 : 0 });
  }
  function LetterView(p) {
    var lang = p.lang || 'de';
    var f = Object.assign({ landlordName: '', flatAddress: '', leaseStart: '01.12.2026', deadline: '25.12.2026', tenantName: '' }, p.fields || {});
    var set = function (k) { return function (v) { p.onField && p.onField(k, v); }; };
    var ph = function (k, placeholder, label) { return h(Ph, { value: f[k], placeholder: placeholder, label: label, lang: lang, onChange: set(k) }); };
    if (lang === 'de') {
      return h('article', { className: 'wc-sheet', lang: 'de' },
        h('p', { className: 'wc-sheet-subject' }, 'Betreff: Auskunftsverlangen gemäß § 556g Abs. 3 BGB – Möblierungszuschlag'),
        h('p', null, 'Sehr geehrte/r ', ph('landlordName', 'Name Vermieter/in', 'Landlord name'), ','),
        h('p', null, 'für das Mietverhältnis über die Wohnung ', ph('flatAddress', 'Straße, PLZ Ort', 'Flat address'), ' (Mietbeginn: ', ph('leaseStart', 'TT.MM.JJJJ', 'Lease start'), ') bitte ich Sie gemäß § 556g Abs. 3 BGB um Auskunft über die Tatsachen, die für die Zulässigkeit der vereinbarten Miete maßgeblich sind, insbesondere über:'),
        h('ol', null,
          h('li', null, 'die Höhe des in der Miete enthaltenen Möblierungszuschlags und dessen Berechnung,'),
          h('li', null, 'die Anschaffungskosten und den Anschaffungszeitpunkt der mitvermieteten Einrichtungsgegenstände,'),
          h('li', null, 'die Höhe der Nettokaltmiete ohne Möblierung.')),
        h('p', null, 'Bitte übermitteln Sie mir die Angaben bis zum ', ph('deadline', 'TT.MM.JJJJ', 'Deadline'), ' in Textform.'),
        h('p', { style: { marginBottom: 4 } }, 'Mit freundlichen Grüßen'),
        h('p', { style: { marginBottom: 0 } }, ph('tenantName', 'Ihr Name', 'Your name')));
    }
    return h('article', { className: 'wc-sheet', lang: 'en' },
      h('p', { className: 'wc-sheet-subject' }, 'Subject: Request for information under § 556g (3) German Civil Code (BGB) – furniture surcharge'),
      h('p', null, 'Dear ', ph('landlordName', 'landlord’s name', 'Landlord name'), ','),
      h('p', null, 'Regarding the tenancy for the flat at ', ph('flatAddress', 'street, postcode, city', 'Flat address'), ' (start of tenancy: ', ph('leaseStart', 'DD.MM.YYYY', 'Lease start'), '), I ask you under § 556g (3) BGB to provide information on the facts that determine whether the agreed rent is permissible, in particular:'),
      h('ol', null,
        h('li', null, 'the amount of the furniture surcharge included in the rent and how it was calculated,'),
        h('li', null, 'the purchase cost and purchase date of the furnishings let with the flat,'),
        h('li', null, 'the amount of the net cold rent without furnishing.')),
      h('p', null, 'Please send me this information in text form by ', ph('deadline', 'DD.MM.YYYY', 'Deadline'), '.'),
      h('p', { style: { marginBottom: 4 } }, 'Kind regards'),
      h('p', { style: { marginBottom: 0 } }, ph('tenantName', 'your name', 'Your name')));
  }

  function LetterScreen(p) {
    var st = useState(p.tab || 'de'), tab = st[0], setTab = st[1];
    var st2 = useState(p.fields || { landlordName: '', flatAddress: '', leaseStart: '01.12.2026', deadline: '25.12.2026', tenantName: '' }), fields = st2[0], setFields = st2[1];
    var st3 = useState(!!p.toast), toast = st3[0], setToast = st3[1];
    useEffect(function () { if (!toast || p.toast) return; var t = setTimeout(function () { setToast(false); }, 2200); return function () { clearTimeout(t); }; }, [toast]);
    var tabs = [['de', 'German (to send)'], ['en', 'English (to understand)']];
    return h('main', { className: 'wc-screen' },
      h('h1', { className: 'wc-h1 wc-display' }, 'Ask how the surcharge was calculated.'),
      h('p', { className: 'wc-lede-p' }, 'Fill in the highlighted fields. What you type stays in your browser and is never sent to idealo or any other service.'),
      h('div', { className: 'wc-letter-top' },
        h('div', { className: 'wc-tabs', role: 'tablist' }, tabs.map(function (t) {
          return h('button', { key: t[0], type: 'button', role: 'tab', className: 'wc-tab', 'aria-selected': tab === t[0], onClick: function () { setTab(t[0]); } }, t[1]);
        }))),
      h(LetterView, { lang: tab, fields: fields, onField: function (k, v) { var n = Object.assign({}, fields); n[k] = v; setFields(n); } }),
      h('div', { className: 'wc-letter-actions' },
        h('button', { type: 'button', className: 'wc-btn wc-btn--primary', onClick: function () { setToast(true); p.onCopy && p.onCopy(); } }, h(Icon, { name: 'copy', size: 18 }), 'Copy letter'),
        h('button', { type: 'button', className: 'wc-btn wc-btn--secondary', onClick: p.onPrint || function () { window.print && window.print(); } }, h(Icon, { name: 'print', size: 18 }), 'Print'),
        toast && h(Toast, { message: 'Letter copied' })),
      h('section', { className: 'wc-letter-next' },
        h('h2', { className: 'wc-h3 wc-display' }, 'Next steps'),
        h('ul', null,
          h('li', null, 'Keep a copy of the letter and note the date you sent it.'),
          h('li', null, 'Contact a tenants’ association (the Berliner Mieterverein and others) for advice before you take any further steps.'))));
  }

  window.Wertcheck = {
    ReportScreen: ReportScreen, VerdictHero: VerdictHero, ScenarioToggle: ScenarioToggle, ItemPriceTable: ItemPriceTable, NextStepsPanel: NextStepsPanel, CaveatsPanel: CaveatsPanel, RentBrakePanel: RentBrakePanel,
    AddDetailsScreen: AddDetailsScreen, DropZone: DropZone, FileChip: FileChip, PasteBox: PasteBox, LoadExampleButton: LoadExampleButton,
    ReviewScreen: ReviewScreen, ItemReviewList: ItemReviewList, ItemRow: ItemRow, AddItemRow: AddItemRow, NotCountedGroup: NotCountedGroup, LeaseFactsForm: LeaseFactsForm, EligibilityQuestions: EligibilityQuestions,
    PricingScreen: PricingScreen, PricingProgress: PricingProgress, LetterScreen: LetterScreen, LetterView: LetterView,
    AppHeader: AppHeader, StatusBadge: StatusBadge, LocaleToggle: LocaleToggle, StepIndicator: StepIndicator, AppFooter: AppFooter, ErrorBanner: ErrorBanner, Toast: Toast,
    demo: { items: DEMO_ITEMS, notCounted: DEMO_NOT_COUNTED, lease: DEMO_LEASE, sampleText: DEMO_SAMPLE_TEXT, calc: calc }
  };
})();
