(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const tabs = [...document.querySelectorAll('#github-hub [data-board]')];
    const platform = byId('gh-platform');
    const views = [...document.querySelectorAll('#github-hub [data-view]')];
    const boards = {
        trending: {title:'趋势榜', icon:'↗', theme:'#4f46e5', method:'按 Komi 趋势分排序，综合星标增速估算与平台相关性'},
        'most-popular': {title:'人气榜', icon:'★', theme:'#c64e10', method:'按 Komi 收录项目的累计 GitHub 星标排序'},
        'new-releases': {title:'新发布', icon:'◷', theme:'#087865', method:'按稳定版本发布时间排序，并非新建仓库'},
    };
    function devicePlatform() {
        const ua = navigator.userAgent;
        const os = navigator.userAgentData?.platform || navigator.platform;
        if (/android/i.test(ua + ' ' + os)) return 'android';
        if (/iPad|iPhone|iPod|iOS/i.test(ua + ' ' + os) ||
            (/Mac/i.test(os) && navigator.maxTouchPoints > 1)) return '';
        if (/CrOS/i.test(ua)) return '';
        if (/Windows/i.test(ua)) return 'windows';
        if (/Macintosh/i.test(ua)) return 'macos';
        if (/Linux/i.test(ua)) return 'linux';
        if (/^Win/i.test(os)) return 'windows';
        if (/^Mac/i.test(os)) return 'macos';
        if (/^Linux/i.test(os)) return 'linux';
        return '';
    }
    let data, skillFeed, view = 'apps', current = 'trending', candidates = [], group = 0;
    const detected = devicePlatform();
    platform.value = detected || 'macos';
    const notice = byId('gh-device-note');
    if (!detected) notice.textContent = '未匹配到当前设备的榜单，暂显示 macOS，可手动切换。';
    const repo = id => 'https://github.com/' + id.split('/').map(encodeURIComponent).join('/');
    const external = 'target="_blank" rel="noopener noreferrer"';
    const date = value => new Date(value).toLocaleDateString('zh-CN',
        {timeZone:'Asia/Shanghai', month:'numeric', day:'numeric'});
    const stars = n => '<span class="gh-stars" title="累计星标 ' + Number(n).toLocaleString('zh-CN') +
        '"><span aria-hidden="true">★</span> ' + (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : Number(n)) + '</span>';

    function cost(id) {
        const [kind, note, url] = data.costs[id] || [];
        const label = {free:'无额外服务费', quota:'有免费方案', paid:'需付费', subscription:'需订阅'}[kind];
        return costDetails({kind, label, note, url, checkedAt:label && data.checkedAt}, repo(id));
    }

    function creativeSkills() {
        const uses = [
            [/字幕|配音|音效|音频/, '音画素材'], [/静态图|渲染|时间线/, '渲染导出'],
            [/视频|动画/, '视频制作'], [/图像|配图|图片/, '图像创作'],
            [/翻译|识别|转写/, '资料处理'], [/文稿|采访|写作/, '文案策划'],
        ];
        const results = [];
        for (const [key, title] of [['official','官方'], ['community','社区']]) {
            const list = skillFeed?.[key];
            if (!Array.isArray(list)) continue;
            list.forEach((item,i) => {
                const url = sanitizeExternalUrl(item.url);
                const text = skillBriefs[item.source + '/' + item.name] || item.description;
                const match = uses.find(([pattern]) => pattern.test(text));
                if (!url || !match) return;
                results.push({title:item.name, url, text, category:match[1], rank:i + 1, origin:title,
                    installs:item.weeklyInstalls, cost:item.cost});
            });
        }
        return results.sort((a,b) => a.rank - b.rank);
    }

    function picks() {
        byId('gh-picks').hidden = !candidates.length;
        byId('gh-swap').hidden = candidates.length <= 3;
        const skills = view === 'skills';
        // Wrap the last group without duplicating a card within it.
        const visible = candidates.slice(0, 3).map((_,i) => candidates[(group+i) % candidates.length]);
        byId('gh-featured').innerHTML = visible.map(p => {
            const metric = skills ? '<span class="gh-stars">周安装 ' + formatInstallCount(p.installs) + '</span>' : stars(p.stars);
            const rank = (skills ? p.origin + '榜' : boards[current].title) + ' #' + p.rank;
            return `<article>
                <div class="gh-line"><span class="gh-type">${escapeHtml(p.category)}</span>${metric}</div>
                <h4><a href="${escapeHtml(skills ? p.url : repo(p.id))}" ${external}>${escapeHtml(p.title)} <span>↗</span></a></h4>
                <p>${escapeHtml(p.text)}</p>
                <div class="gh-line gh-pick-foot">${skills ? costDetails(p.cost, p.url) : cost(p.id)}<span>${escapeHtml(rank)}</span></div>
            </article>`;
        }).join('');
    }
    function change(r) {
        const d = r.previousRank - r.rank;
        const [type, text, title] = r.previousRank == null ? ['unknown', '·', '暂无基准']
            : !r.previousRank ? ['new', 'NEW', '上次未进入该榜单']
            : d > 0 ? ['up', '↑' + d, '上升 ' + d + ' 名']
            : d < 0 ? ['down', '↓' + -d, '下降 ' + -d + ' 名'] : ['flat', '—', '排名不变'];
        return `<span class="skill-change skill-change-${type}" title="${title}" aria-label="${title}">${text}</span>`;
    }
    function entry(r) {
        const [category, text, translation] = data.zh[r.id];
        const original = data.originals?.[r.id];
        const [owner, name] = r.id.split('/');
        const url = repo(r.id);
        const version = r.version ? `<a href="${url}/releases" ${external} title="${escapeHtml(r.version)} · ${date(r.released)}">${escapeHtml(r.version)} ↗</a>` : '';
        return `<li>
            <div class="gh-rank"><b>${Number(r.rank)}</b>${change(r)}</div>
            <div class="gh-brief">
                <div class="gh-name"><a href="${url}" ${external} title="${escapeHtml(r.id)}">${escapeHtml(name)}</a><span>${escapeHtml(category)}</span></div>
                <p>${escapeHtml(text)}</p>
                <div class="gh-details">${cost(r.id)}<span>${escapeHtml(owner)}</span>${version}
                    ${original ? `<details class="gh-original"><summary>${translation ? '译文与原文' : '项目原文'}</summary>
                        ${translation ? `<p>${escapeHtml(translation)}</p>` : ''}
                        <p>${escapeHtml(original)}</p>
                    </details>` : ''}
                </div>
            </div>
            <div class="gh-stats">${stars(r.stars)}<small>${current === 'new-releases' && r.released ? date(r.released) + ' 发布' : escapeHtml(r.language)}</small></div>
        </li>`;
    }
    function render() {
        const skills = view === 'skills';
        for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view));
        for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.board === current));
        byId('gh-controls').hidden = byId('gh-repos').hidden = skills;
        byId('gh-skills').hidden = byId('gh-skill-scope').hidden = !skills;
        notice.hidden = skills || !notice.textContent;
        const origin = byId('gh-origin');
        origin.href = skills ? 'https://skills.sh/' : 'https://github.com/komi-store/komi-store';
        origin.textContent = skills ? '数据来源：Skills.sh ↗' : '数据来源：Komi Store ↗';

        const pack = data?.packs?.[current + '-' + platform.value];
        const board = boards[current];
        const title = platform.selectedOptions[0].text + ' ' + board.title;
        const old = pack && Date.now() - Date.parse(pack.at) > 48 * 3600000;
        byId('gh-context').textContent = skills ? 'AI 技能周榜' : title + (old ? ' · 历史快照' : ' · 全榜筛选');
        candidates = skills ? creativeSkills() : pack?.picks || [];
        group = 0;
        picks();
        if (skills) return;
        byId('gh-panel').hidden = !pack?.rows?.length;
        const source = byId('gh-version');
        source.hidden = !pack;
        if (!pack?.rows?.length) {
            byId('gh-method').textContent = data === undefined ? '正在读取 Komi 榜单…' : '该榜单暂不可用，可切换其他榜单或 AI 技能。';
            return;
        }
        byId('gh-board-title').innerHTML = rankingHeader({...board, title}, pack.rows.length);
        source.href = 'https://github.com/komi-store/komi-store-backend-data/blob/main/cached-data/' + current + '/' + platform.value + '.json';
        source.classList.toggle('gh-stale', old);
        source.textContent = (old ? '历史快照 · ' : 'Komi · ') + new Date(pack.at).toLocaleString('zh-CN',
            {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false}) + ' ↗';
        byId('gh-method').textContent = board.method + ' · 前 ' + pack.rows.length +
            ' 名 · ' + (pack.comparedAt ? '对比 ' + date(pack.comparedAt) + ' 同榜，NEW 表示上期未收录' : '暂无对比基准');
        byId('gh-rows').innerHTML = pack.rows.map(entry).join('');
    }
    for (const button of views) button.addEventListener('click', () => { view = button.dataset.view; render(); });
    for (const tab of tabs) tab.addEventListener('click', () => { current = tab.dataset.board; render(); });
    platform.addEventListener('change', () => { notice.textContent = ''; render(); });
    byId('gh-swap').addEventListener('click', () => {
        group = group + 3 < candidates.length ? group + 3 : 0;
        picks();
    });
    byId('gh-toolbar').hidden = false;
    render();
    skillsRequest.then(payload => {
        skillFeed = payload;
        if (view === 'skills') render();
    });
    fetchJson('./data/komi-projects.json').catch(() => null).then(payload => {
        data = payload;
        if (view === 'apps') render();
    });
})();
