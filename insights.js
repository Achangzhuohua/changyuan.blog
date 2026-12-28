(() => {
  'use strict';

  const status = document.getElementById('insights-status');
  if (!status) return;

  const get = name => document.getElementById(`insights-${name}`);
  const dayLength = 86400000;
  const startDay = '2026-12-28';
  const shanghaiCalendar = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const todayParts = Object.fromEntries(shanghaiCalendar.formatToParts(new Date()).map(part => [part.type, part.value]));
  const today = `${todayParts.year}-${todayParts.month}-${todayParts.day}`;
  const numbers = new Intl.NumberFormat('zh-CN');
  const count = value => numbers.format(value);
  const dayTime = date => Date.parse(`${date}T00:00:00Z`);
  const dateKey = value => new Date(value).toISOString().slice(0, 10);
  const labelDate = key => `${key.slice(0, 4)} 年 ${Number(key.slice(5, 7))} 月 ${Number(key.slice(8))} 日`;
  const normalize = value => value.normalize('NFKC').toLocaleLowerCase('zh-CN').trim();

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function link(post) {
    const anchor = element('a', post.title);
    anchor.href = post.url;
    return anchor;
  }

  function dailyActivity(posts) {
    const days = new Map();
    for (const post of posts) {
      for (const { day, publishes, edits } of post.activity || []) {
        if (!publishes && !edits) continue;
        if (!days.has(day)) days.set(day, { publishes: 0, edits: 0, entries: [] });
        const events = days.get(day);
        events.publishes += publishes;
        events.edits += edits;
        events.entries.push({ post, publishes, edits });
      }
    }
    return days;
  }

  function activityLabel(events) {
    return events
      ? `发布 ${count(events.publishes)} 篇 · 修订 ${count(events.edits)} 次`
      : '无发布或修订';
  }

  function renderTotals(posts, tags) {
    get('posts').textContent = count(posts.length);
    get('words').textContent = count(posts.reduce((total, post) => total + post.words, 0));
    get('tags').textContent = count(tags.length);
    get('days').textContent = count(Math.max(0, (dayTime(today) - dayTime(startDay)) / dayLength + 1));
  }

  function renderCalendar(activity) {
    const yearSelect = get('year');
    const heatmap = get('heatmap');
    const viewport = get('calendar-scroll');
    const before = get('day-before');
    const after = get('day-after');
    const buttons = new Map();
    let selected;
    let tabbable;

    function reveal(button) {
      const item = button.getBoundingClientRect();
      const frame = viewport.getBoundingClientRect();
      if (item.left < frame.left + 5 || item.right > frame.right - 5) {
        viewport.scrollLeft += item.left - frame.left - (viewport.clientWidth - item.width) / 2;
      }
    }

    function setTabStop(button) {
      if (tabbable) tabbable.tabIndex = -1;
      button.tabIndex = 0;
      tabbable = button;
    }

    function select(button) {
      if (selected) selected.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      setTabStop(button);
      selected = button;

      const date = button.dataset.day;
      const events = activity.get(date);
      const time = element('time', labelDate(date));
      time.setAttribute('datetime', date);
      get('date').replaceChildren(time);
      get('day-count').textContent = activityLabel(events);
      before.disabled = !buttons.has(dateKey(dayTime(date) - dayLength));
      after.disabled = !buttons.has(dateKey(dayTime(date) + dayLength));

      const items = (events?.entries || []).map(({ post, publishes, edits }) => {
        const item = element('li');
        const label = [publishes && '发布', edits && `修订 ${count(edits)} 次`].filter(Boolean).join(' · ');
        item.append(link(post), element('span', label, 'insights-action'));
        return item;
      });
      get('activity').replaceChildren(...items);
      get('activity').hidden = items.length === 0;
      reveal(button);
    }

    function populate(year) {
      const first = dayTime(`${year}-01-01`);
      const last = dayTime(`${year + 1}-01-01`);
      const offset = (new Date(first).getUTCDay() + 6) % 7;
      const columns = Math.ceil(((last - first) / dayLength + offset) / 7);
      const months = element('div', '', 'insights-months');
      months.setAttribute('aria-hidden', 'true');
      const weeks = element('div', '', 'insights-weeks');
      heatmap.style.setProperty('--insights-weeks', columns);
      buttons.clear();
      selected = null;
      tabbable = null;
      let latestActive;
      let totalActions = 0;
      let activeDays = 0;

      for (let column = 0; column < columns; column++) {
        const week = element('div', '', 'insights-week');
        for (let row = 0; row < 7; row++) {
          const time = first + (column * 7 + row - offset) * dayLength;
          const day = dateKey(time);
          const inYear = time >= first && time < last;
          if (inYear && day.endsWith('-01')) {
            const month = element('span', `${Number(day.slice(5, 7))} 月`);
            month.style.gridColumn = column + 1;
            months.append(month);
          }
          if (!inYear || day > today) {
            week.append(element('span', '', 'insights-blank'));
            continue;
          }

          const events = activity.get(day);
          const amount = events ? events.publishes + events.edits : 0;
          const button = element('button', '', 'insights-cell');
          button.type = 'button';
          button.tabIndex = -1;
          button.dataset.day = day;
          button.dataset.level = Math.min(amount, 4);
          button.title = `${labelDate(day)} · ${activityLabel(events)}`;
          button.setAttribute('aria-label', button.title);
          button.setAttribute('aria-pressed', 'false');
          if (day === today) button.setAttribute('aria-current', 'date');
          buttons.set(day, button);
          week.append(button);
          if (amount) {
            latestActive = button;
            totalActions += amount;
            activeDays++;
          }
        }
        weeks.append(week);
      }

      heatmap.replaceChildren(months, weeks);
      viewport.scrollLeft = 0;
      get('year-summary').textContent = `${count(totalActions)} 次活动 · 分布于 ${count(activeDays)} 天`;
      select(latestActive || buttons.get(today) || buttons.values().next().value);
    }

    const currentYear = Number(today.slice(0, 4));
    const firstYear = Math.min(currentYear, Number(startDay.slice(0, 4)), ...[...activity.keys()].map(day => Number(day.slice(0, 4))));
    for (let year = currentYear; year >= firstYear; year--) {
      const option = element('option', `${year} 年`);
      option.value = String(year);
      option.selected = year === currentYear;
      yearSelect.append(option);
    }
    populate(currentYear);

    yearSelect.addEventListener('change', () => populate(Number(yearSelect.value)));
    heatmap.addEventListener('click', event => {
      const button = event.target.closest('button[data-day]');
      if (button) select(button);
    });
    heatmap.addEventListener('keydown', event => {
      const deltas = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
      const delta = deltas[event.key];
      const day = event.target.dataset.day;
      if (!day || !delta || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const next = buttons.get(dateKey(dayTime(day) + delta * dayLength));
      if (!next) return;
      setTabStop(next);
      next.focus({ preventScroll: true });
      reveal(next);
    });

    before.addEventListener('click', () => select(buttons.get(dateKey(dayTime(selected.dataset.day) - dayLength))));
    after.addEventListener('click', () => select(buttons.get(dateKey(dayTime(selected.dataset.day) + dayLength))));
  }

  function renderTimeline(posts, tags) {
    const timeline = get('timeline');
    const search = get('search');
    const tagSelect = get('tag-filter');
    for (const tag of tags) {
      const option = element('option', tag);
      option.value = tag;
      tagSelect.append(option);
    }

    function populate() {
      const tag = tagSelect.value || '';
      const query = normalize(search.value);
      const matches = posts.filter(post => (!tag || post.tags.includes(tag)) && normalize(post.title).includes(query));
      get('timeline-count').textContent = `${count(matches.length)} 篇文章 · 按首次发布日期排列`;
      if (!matches.length) {
        timeline.replaceChildren(element('p', posts.length ? '没有符合筛选条件的文章。' : '还没有公开文章。', 'insights-empty'));
        return;
      }

      const groups = document.createDocumentFragment();
      let lastYear;
      let lastMonth;
      let yearGroup;
      let items;
      for (const post of matches) {
        const year = post.day.slice(0, 4);
        const month = post.day.slice(0, 7);
        if (year !== lastYear) {
          yearGroup = element('div', '', 'insights-timeline-year');
          yearGroup.append(element('h3', `${year} 年`));
          groups.append(yearGroup);
          lastYear = year;
        }
        if (month !== lastMonth) {
          const monthGroup = element('div', '', 'insights-timeline-month');
          items = element('ul');
          monthGroup.append(element('h4', `${Number(month.slice(5))} 月`), items);
          yearGroup.append(monthGroup);
          lastMonth = month;
        }

        const entry = element('li');
        const date = element('time', post.day.slice(5).replace('-', '.'));
        date.setAttribute('datetime', post.day);
        date.setAttribute('aria-label', labelDate(post.day));
        entry.append(date, link(post));
        if (post.tags.length) entry.append(element('span', post.tags.join(' · '), 'insights-entry-tags'));
        items.append(entry);
      }
      timeline.replaceChildren(groups);
    }

    search.addEventListener('input', populate);
    tagSelect.addEventListener('change', populate);
    populate();
  }

  function start(index) {
    const posts = index.posts.map(post => ({ ...post, day: post.date.replaceAll('.', '-') }))
      .sort((left, right) => right.day.localeCompare(left.day));
    const tags = [...new Set(posts.flatMap(post => post.tags))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    get('content').hidden = false;
    renderTotals(posts, tags);
    renderCalendar(dailyActivity(posts));
    renderTimeline(posts, tags);
    status.hidden = true;
    if (window.location?.hash === '#insights-timeline-title') {
      get('timeline-title')?.scrollIntoView({block:'start'});
    }
  }

  Promise.resolve(window.BlogIndex).then(start).catch(error => {
    console.error(error);
    get('content').hidden = true;
    status.replaceChildren('创作记录暂时无法加载，请稍后刷新页面。');
  });
})();
