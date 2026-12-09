import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'data', 'posts.json');

const SITE = {
  name: '九州通报',
  english: 'JIUZHOU BRIEF',
  origin: 'https://jiuzhoutongbao.com',
  description: '九州通报是一份中文资讯简报，聚焦城市更新、产业、科技、社区、政策与国际观察。本站内容为演示文本，非真实新闻。',
};

const CATEGORIES = [
  { slug: 'headlines', name: '要闻', en: 'HEADLINES', description: '城市运行与公共生活中值得留意的变化。' },
  { slug: 'finance', name: '财经', en: 'FINANCE', description: '产业、企业与市场的日常观察。' },
  { slug: 'tech', name: '科技', en: 'TECH', description: '技术进入生产与生活现场的记录。' },
  { slug: 'society', name: '社会', en: 'SOCIETY', description: '社区治理与公共服务的细部。' },
  { slug: 'policy', name: '政策', en: 'POLICY', description: '规则如何一步步落到具体流程。' },
  { slug: 'world', name: '国际', en: 'WORLD', description: '跨境经营与外部市场的观察笔记。' },
];

const categoryBySlug = new Map(CATEGORIES.map((category) => [category.slug, category]));

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function urlFor(urlPath) {
  const clean = urlPath === '/' ? '' : urlPath.replace(/^\/+/, '');
  return clean ? `${SITE.origin}/${clean}` : `${SITE.origin}/`;
}

function chineseDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const weekday = weekdays[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];
  return `${year}年${month}月${day}日 ${weekday}`;
}

function shortDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${year}.${month}.${day}`;
}

function postUrl(post) {
  return `/posts/${post.id}.html`;
}

function categoryUrl(category) {
  return `/category/${category.slug}.html`;
}

function validate(posts) {
  const errors = [];
  const seenIds = new Set();

  posts.forEach((post, index) => {
    const label = `第 ${index + 1} 篇`;
    if (!/^[a-z0-9-]+$/.test(post.id ?? '')) errors.push(`${label}：id 只能包含小写字母、数字和连字符`);
    if (seenIds.has(post.id)) errors.push(`${label}：id「${post.id}」重复`);
    seenIds.add(post.id);
    if (!categoryBySlug.has(post.category)) errors.push(`${label}：未知栏目「${post.category}」`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date ?? '')) errors.push(`${label}：date 需为 YYYY-MM-DD`);
    if (!post.title || !post.summary) errors.push(`${label}：title 与 summary 不能为空`);
    if (!Array.isArray(post.body) || post.body.length < 4 || post.body.length > 6) {
      errors.push(`${label}：body 需为 4 至 6 段`);
    }
    if (!Array.isArray(post.keyPoints) || post.keyPoints.length !== 3) {
      errors.push(`${label}：keyPoints 需为 3 条`);
    }
    if (!Array.isArray(post.tags)) errors.push(`${label}：tags 需为数组`);
  });

  if (errors.length) throw new Error(`data/posts.json 校验失败：\n- ${errors.join('\n- ')}`);
}

function jsonLdScript(data) {
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

function layout({ title, description, urlPath, main, activeCategory = '', jsonLd = [] }) {
  const canonical = urlFor(urlPath);
  const homeCurrent = urlPath === '/' ? ' aria-current="page"' : '';
  const nav = [
    `<a href="/"${homeCurrent}>首页</a>`,
    ...CATEGORIES.map((category) => {
      const current = activeCategory === category.slug ? ' aria-current="page"' : '';
      return `<a href="${categoryUrl(category)}"${current}>${escapeHtml(category.name)}</a>`;
    }),
  ].join('\n        ');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${escapeHtml(SITE.name)}">
  <meta property="og:locale" content="zh_CN">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:image" content="${SITE.origin}/og-image.svg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="stylesheet" href="/assets/style.css">
  <script src="/assets/app.js" defer></script>
  ${jsonLd.map(jsonLdScript).join('\n  ')}
</head>
<body>
  <a class="skip-link" href="#main">跳到正文</a>
  <header class="site-header">
    <div class="wrap masthead">
      <div class="masthead-brand">
        <p class="masthead-name">${SITE.name}</p>
        <p class="masthead-en">${SITE.english}</p>
      </div>
      <div class="masthead-meta">
        <time datetime="${editionDate}">${chineseDate(editionDate)}</time>
        <span class="masthead-note">演示简报 · 非真实新闻</span>
      </div>
    </div>
    <nav class="wrap site-nav" aria-label="栏目导航">
        ${nav}
    </nav>
  </header>
  <main id="main" class="wrap">
${main}
  </main>
  <footer class="site-footer">
    <div class="wrap footer-grid">
      <div class="footer-brand">
        <p class="footer-name">${SITE.name} <span>${SITE.english}</span></p>
        <p>一份克制的中文简报。本站全部文字为演示内容，非真实新闻。</p>
      </div>
      <nav class="footer-nav" aria-label="栏目导航">
        <p class="footer-label">栏目</p>
        <ul>
          ${CATEGORIES.map((category) => `<li><a href="${categoryUrl(category)}">${escapeHtml(category.name)}</a></li>`).join('\n          ')}
        </ul>
      </nav>
      <nav class="footer-nav" aria-label="站点信息">
        <p class="footer-label">站点信息</p>
        <ul>
          <li><a href="/about.html">关于本站</a></li>
          <li><a href="/about.html#subscribe">订阅说明</a></li>
          <li><a href="/privacy.html">隐私说明</a></li>
          <li><a href="/sitemap.xml">站点地图</a></li>
        </ul>
      </nav>
    </div>
    <div class="wrap footer-bottom">
      <p>© ${editionDate.slice(0, 4)} ${SITE.name}</p>
      <p>本站演示内容，非真实新闻</p>
    </div>
  </footer>
</body>
</html>
`;
}

function cardHtml(post) {
  const category = categoryBySlug.get(post.category);
  const searchText = [post.title, post.summary, category.name, category.en, ...post.tags, ...post.keyPoints, ...post.body].join(' ');
  return `<article class="post-card" data-post-card data-search-text="${escapeHtml(searchText)}">
      <p class="card-kicker"><a href="${categoryUrl(category)}">${escapeHtml(category.name)}</a><span aria-hidden="true">·</span><time datetime="${post.date}">${shortDate(post.date)}</time></p>
      <h3><a href="${postUrl(post)}">${escapeHtml(post.title)}</a></h3>
      <p class="card-summary">${escapeHtml(post.summary)}</p>
      <a class="card-more" href="${postUrl(post)}">阅读全文 <span aria-hidden="true">→</span></a>
    </article>`;
}

function homeHtml(posts, briefPosts) {
  const briefs = briefPosts.map((post, index) => `<li class="brief-item">
          <span class="brief-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
          <div>
            <p class="brief-category">${escapeHtml(categoryBySlug.get(post.category).name)}</p>
            <p class="brief-title"><a href="${postUrl(post)}">${escapeHtml(post.keyPoints[0])}</a></p>
          </div>
        </li>`).join('\n        ');

  const categoryCards = CATEGORIES.map((category) => `<article class="category-card">
          <p class="category-en">${escapeHtml(category.en)}</p>
          <h3><a href="${categoryUrl(category)}">${escapeHtml(category.name)}</a></h3>
          <p>${escapeHtml(category.description)}</p>
        </article>`).join('\n        ');

  return `<section class="section edition" aria-labelledby="edition-heading">
    <div class="section-head">
      <p class="eyebrow">第 ${shortDate(editionDate)} 期</p>
      <h1 id="edition-heading">今日速览</h1>
      <p class="section-lead">把今天值得先知道的事，压到一页之内。</p>
    </div>
    <ol class="brief-list">
        ${briefs}
    </ol>
    <p class="section-note">以上均为演示文本，非真实新闻。</p>
  </section>

  <section class="section latest" aria-labelledby="latest-heading">
    <div class="section-head">
      <p class="eyebrow">LATEST REPORTS</p>
      <h2 id="latest-heading">最新通报</h2>
    </div>
    <form class="search-form" role="search" data-search-form>
      <label for="site-search">站内检索</label>
      <div class="search-row">
        <input id="site-search" type="search" name="q" placeholder="输入关键词，即时筛选下方通报" autocomplete="off" data-search>
        <button type="button" class="search-clear" data-search-clear>清除</button>
      </div>
      <p class="search-status" role="status" aria-live="polite" data-result-count>共 ${posts.length} 篇通报</p>
    </form>
    <div class="post-grid" data-post-list>
        ${posts.map(cardHtml).join('\n        ')}
    </div>
    <p class="empty-state" data-empty-state hidden>没有找到匹配的通报，试试更短的关键词。</p>
  </section>

  <section class="section categories" aria-labelledby="categories-heading">
    <div class="section-head">
      <p class="eyebrow">SECTIONS</p>
      <h2 id="categories-heading">栏目导航</h2>
    </div>
    <div class="category-grid">
        ${categoryCards}
    </div>
  </section>

  <section class="section about-cta" aria-labelledby="about-cta-heading">
    <div class="section-head">
      <p class="eyebrow">ABOUT &amp; SUBSCRIBE</p>
      <h2 id="about-cta-heading">关于与订阅</h2>
    </div>
    <div class="cta-grid">
      <div class="cta-block">
        <h3>关于九州通报</h3>
        <p>${escapeHtml(SITE.description)}</p>
        <a class="text-link" href="/about.html">阅读关于页 <span aria-hidden="true">→</span></a>
      </div>
      <div class="cta-block">
        <h3>订阅更新</h3>
        <p>演示阶段不收集邮箱地址。了解订阅方式与我们如何处理读者信息，请阅读订阅与隐私说明。</p>
        <a class="text-link" href="/about.html#subscribe">查看订阅说明 <span aria-hidden="true">→</span></a>
      </div>
    </div>
  </section>`;
}

function categoryHtml(category, posts) {
  const listing = posts.length
    ? posts.map(cardHtml).join('\n    ')
    : '<p class="empty-state">本栏目暂无通报。</p>';

  return `<nav class="breadcrumb" aria-label="面包屑">
    <a href="/">首页</a><span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(category.name)}</span>
  </nav>
  <header class="page-head">
    <p class="eyebrow">${escapeHtml(category.en)} · 栏目</p>
    <h1>${escapeHtml(category.name)}</h1>
    <p class="lead">${escapeHtml(category.description)}</p>
  </header>
  <section class="section" aria-labelledby="section-list-heading">
    <div class="section-head compact">
      <h2 id="section-list-heading">本栏目通报</h2>
      <p class="section-meta">共 ${posts.length} 篇</p>
    </div>
    <div class="post-grid">
    ${listing}
    </div>
  </section>
  <p class="back-link"><a href="/">← 返回首页</a></p>`;
}

function postHtml(post, allPosts) {
  const category = categoryBySlug.get(post.category);
  const related = allPosts
    .filter((candidate) => candidate.id !== post.id)
    .sort((a, b) => {
      const aSame = a.category === post.category ? 0 : 1;
      const bSame = b.category === post.category ? 0 : 1;
      return aSame - bSame || b.date.localeCompare(a.date);
    })
    .slice(0, 3);

  return `<nav class="breadcrumb" aria-label="面包屑">
    <a href="/">首页</a><span aria-hidden="true">/</span><a href="${categoryUrl(category)}">${escapeHtml(category.name)}</a><span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(post.title)}</span>
  </nav>
  <article class="article">
    <header class="article-head">
      <p class="eyebrow"><a href="${categoryUrl(category)}">${escapeHtml(category.name)} · ${escapeHtml(category.en)}</a></p>
      <h1>${escapeHtml(post.title)}</h1>
      <p class="article-meta"><time datetime="${post.date}">${chineseDate(post.date)}</time><span aria-hidden="true">·</span><span>${SITE.name}</span></p>
      <p class="article-summary">${escapeHtml(post.summary)}</p>
    </header>
    <div class="article-body">
      <p class="demo-notice" role="note"><strong>本站演示内容，非真实新闻</strong><span>以下文字仅用于展示站点排版与功能。</span></p>
      ${post.body.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('\n      ')}
    </div>
    <section class="key-points" aria-labelledby="points-heading">
      <h2 id="points-heading">要点</h2>
      <ol>
        ${post.keyPoints.map((point) => `<li>${escapeHtml(point)}</li>`).join('\n        ')}
      </ol>
    </section>
    <p class="back-link"><a href="${categoryUrl(category)}">← 返回${escapeHtml(category.name)}列表</a></p>
  </article>
  <section class="section related" aria-labelledby="related-heading">
    <div class="section-head compact">
      <h2 id="related-heading">相关阅读</h2>
    </div>
    <ol class="related-list">
      ${related.map((item) => `<li><a href="${postUrl(item)}">${escapeHtml(item.title)}</a><span>${escapeHtml(categoryBySlug.get(item.category).name)} · ${shortDate(item.date)}</span></li>`).join('\n      ')}
    </ol>
  </section>`;
}

function aboutHtml() {
  return `<nav class="breadcrumb" aria-label="面包屑">
    <a href="/">首页</a><span aria-hidden="true">/</span><span aria-current="page">关于本站</span>
  </nav>
  <header class="page-head">
    <p class="eyebrow">ABOUT</p>
    <h1>关于九州通报</h1>
    <p class="lead">${escapeHtml(SITE.description)}</p>
  </header>
  <div class="prose">
    <section aria-labelledby="about-purpose">
      <h2 id="about-purpose">我们做什么</h2>
      <p>九州通报按栏目整理城市运行、产业、科技、社区、政策与外部市场的话题，用简短的段落说明一件事发生了什么、为什么值得留意，以及下一步该看什么。页面不追逐热点语气，也不堆砌结论。</p>
    </section>
    <section aria-labelledby="about-boundary">
      <h2 id="about-boundary">内容边界</h2>
      <p>本站为排版与功能演示项目。所有通报文字均为虚构的演示内容，非真实新闻；文中不指向具体公司、人物或统计来源，也不构成投资、政策或生活建议。转载或引用前请留意这一说明。</p>
    </section>
    <section aria-labelledby="about-how">
      <h2 id="about-how">内容如何生成</h2>
      <p>站点是纯静态文件：文章集中存放在 <code>data/posts.json</code>，运行 <code>node scripts/build.mjs</code> 后生成全部页面、站点地图与索引文件。托管平台只需提供静态文件服务，不需要数据库或运行时服务。</p>
    </section>
    <section id="subscribe" aria-labelledby="about-subscribe">
      <h2 id="about-subscribe">订阅说明</h2>
      <p>演示阶段不收集邮箱地址，也不发送邮件。若将来正式运营，可在此接入 RSS 输出或邮件列表，并在上线前补充对应的隐私告知。目前可通过站点地图了解全部页面，或将本站地址加入浏览器书签以便回访。</p>
      <p><a class="text-link" href="/sitemap.xml">查看站点地图 <span aria-hidden="true">→</span></a></p>
    </section>
    <p class="back-link"><a href="/">← 返回首页</a></p>
  </div>`;
}

function privacyHtml() {
  return `<nav class="breadcrumb" aria-label="面包屑">
    <a href="/">首页</a><span aria-hidden="true">/</span><span aria-current="page">隐私说明</span>
  </nav>
  <header class="page-head">
    <p class="eyebrow">PRIVACY</p>
    <h1>隐私说明</h1>
    <p class="lead">这份说明只描述本站当前的实际做法。</p>
  </header>
  <div class="prose">
    <section aria-labelledby="privacy-collect">
      <h2 id="privacy-collect">信息收集</h2>
      <p>本站没有账号系统、表单后端或统计脚本，不会主动收集读者的姓名、邮箱或浏览偏好。首页搜索框输入的内容仅在浏览器中用于筛选本页文章，不会上传或保存。</p>
    </section>
    <section aria-labelledby="privacy-cookie">
      <h2 id="privacy-cookie">Cookie 与第三方资源</h2>
      <p>本站不使用 Cookie，也不加载外部字体、脚本或分析服务。页面样式与交互文件均随站点一同提供。</p>
    </section>
    <section aria-labelledby="privacy-log">
      <h2 id="privacy-log">托管日志</h2>
      <p>静态托管服务通常会记录标准的访问日志，用于安全防护与故障排查。这类日志由托管平台按其自身政策处理，本站不读取或留存其中的个人信息。</p>
    </section>
    <section aria-labelledby="privacy-update">
      <h2 id="privacy-update">说明更新</h2>
      <p>若未来增加订阅、统计或其他需要收集信息的功能，本站会先更新本页，再启用相应功能。本站内容为演示文本，非真实新闻。</p>
    </section>
    <p class="back-link"><a href="/">← 返回首页</a></p>
  </div>`;
}

function sitemapXml(entries) {
  const items = entries.map(({ urlPath, lastmod }) => `  <url>
    <loc>${escapeHtml(urlFor(urlPath))}</loc>
    <lastmod>${lastmod}</lastmod>
  </url>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items}
</urlset>
`;
}

async function cleanHtml(directory, expectedPaths) {
  let files;
  try {
    files = await readdir(directory);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  await Promise.all(files
    .filter((file) => file.endsWith('.html'))
    .map((file) => path.join(directory, file))
    .filter((filePath) => !expectedPaths.has(filePath))
    .map((filePath) => unlink(filePath)));
}

const posts = JSON.parse(await readFile(DATA_FILE, 'utf8'));
validate(posts);

const sortedPosts = [...posts].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
const editionDate = sortedPosts[0].date;
const briefPosts = sortedPosts.filter((post) => post.date === editionDate).slice(0, 4);
if (briefPosts.length === 0) briefPosts.push(...sortedPosts.slice(0, 4));

await mkdir(path.join(ROOT, 'category'), { recursive: true });
await mkdir(path.join(ROOT, 'posts'), { recursive: true });

const outputs = new Map();
const sitemapEntries = [
  { urlPath: '/', lastmod: editionDate },
  { urlPath: '/about.html', lastmod: editionDate },
  { urlPath: '/privacy.html', lastmod: editionDate },
  ...CATEGORIES.map((category) => ({ urlPath: categoryUrl(category), lastmod: editionDate })),
  ...sortedPosts.map((post) => ({ urlPath: postUrl(post), lastmod: post.date })),
];

outputs.set(path.join(ROOT, 'index.html'), layout({
  title: `${SITE.name} · 今日简报`,
  description: SITE.description,
  urlPath: '/',
  main: homeHtml(sortedPosts, briefPosts),
}));

outputs.set(path.join(ROOT, 'about.html'), layout({
  title: `关于${SITE.name}`,
  description: `了解${SITE.name}的定位、内容边界、生成方式与订阅说明。本站为演示站点，内容非真实新闻。`,
  urlPath: '/about.html',
  main: aboutHtml(),
}));

outputs.set(path.join(ROOT, 'privacy.html'), layout({
  title: `隐私说明 · ${SITE.name}`,
  description: `${SITE.name}的隐私说明：不收集表单信息，不使用 Cookie，搜索仅在浏览器内完成。`,
  urlPath: '/privacy.html',
  main: privacyHtml(),
}));

for (const category of CATEGORIES) {
  const categoryPosts = sortedPosts.filter((post) => post.category === category.slug);
  outputs.set(path.join(ROOT, 'category', `${category.slug}.html`), layout({
    title: `${category.name} · ${SITE.name}`,
    description: `${SITE.name}${category.name}栏目：${category.description}本站为演示站点，内容非真实新闻。`,
    urlPath: categoryUrl(category),
    activeCategory: category.slug,
    main: categoryHtml(category, categoryPosts),
  }));
}

for (const post of sortedPosts) {
  outputs.set(path.join(ROOT, 'posts', `${post.id}.html`), layout({
    title: `${post.title} · ${SITE.name}`,
    description: post.summary,
    urlPath: postUrl(post),
    activeCategory: post.category,
    main: postHtml(post, sortedPosts),
    jsonLd: [articleSchemaFor(post)],
  }));
}

function articleSchemaFor(post) {
  const category = categoryBySlug.get(post.category);
  const canonical = urlFor(postUrl(post));
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.summary,
    datePublished: post.date,
    dateModified: post.date,
    inLanguage: 'zh-CN',
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    author: { '@type': 'Organization', name: SITE.name },
    publisher: { '@type': 'Organization', name: SITE.name },
    articleSection: category.name,
    keywords: post.tags.join('、'),
  };
}

await cleanHtml(path.join(ROOT, 'category'), new Set([...outputs.keys()].filter((filePath) => filePath.includes(`${path.sep}category${path.sep}`))));
await cleanHtml(path.join(ROOT, 'posts'), new Set([...outputs.keys()].filter((filePath) => filePath.includes(`${path.sep}posts${path.sep}`))));
await cleanHtml(ROOT, new Set([...outputs.keys()].filter((filePath) => path.dirname(filePath) === ROOT)));

for (const [filePath, content] of outputs) {
  await writeFile(filePath, content, 'utf8');
}

const robots = `User-agent: *
Allow: /

Sitemap: ${SITE.origin}/sitemap.xml
`;

await writeFile(path.join(ROOT, 'sitemap.xml'), sitemapXml(sitemapEntries), 'utf8');
await writeFile(path.join(ROOT, 'robots.txt'), robots, 'utf8');

console.log(`构建完成：${outputs.size} 个 HTML 页面（首页 1 / 栏目 ${CATEGORIES.length} / 文章 ${posts.length} / 关于与隐私 2）`);
console.log(`站点地图：${sitemapEntries.length} 条 URL；期号日期：${editionDate}`);
