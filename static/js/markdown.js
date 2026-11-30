// Настройка markdown-рендерера (библиотеки marked и DOMPurify подключены в index.html)
const renderer = new marked.Renderer();

// картинки по центру с подписью
renderer.image = (token) => {
    const href = token.href;
    const title = token.title || '';
    const text = token.text || '';
    return `<figure>
                <img src="${href}" alt="${text}" title="${title}">
                ${text ? `<figcaption>${text}</figcaption>` : ''}
            </figure>`;
};

// код выводим обычным текстом с сохранением пробелов
renderer.code = (token) => {
    const code = typeof token === 'string' ? token : token.text;
    return `<p class="preserve-whitespace">${code}</p>`;
};

marked.setOptions({
    renderer: renderer,
    breaks: true // переносы строк как <br>
});

// регулярка для «строки с одной картинкой»
const IMG_LINE = /^[ \t]*!\[([^\]]*)\]\(([^)\s]+)(?:\s+["']([^"']*)["'])?\)[ \t]*$/;

// вытаскиваем подряд идущие картинки (без пустой строки) и заменяем на плейсхолдеры
function extractCarousels(markdown) {
    const carousels = [];
    const lines = markdown.split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
        if (IMG_LINE.test(lines[i])) {
            const start = i;
            const imgs = [];

            while (i < lines.length) {
                const m = lines[i].match(IMG_LINE);
                if (!m) break;
                imgs.push({ alt: m[1] || '', url: m[2], title: m[3] || '' });
                i++;
            }

            if (imgs.length >= 2) {
                const idx = carousels.length;
                carousels.push(imgs);
                // добавляем пустые строки вокруг, чтобы плейсхолдер стал отдельным абзацем
                out.push('');
                out.push(`%%CAROUSEL_${idx}%%`);
                out.push('');
            } else {
                // одна картинка — оставляем как есть
                for (let k = start; k < i; k++) out.push(lines[k]);
            }
        } else {
            out.push(lines[i]);
            i++;
        }
    }

    return { text: out.join('\n'), carousels };
}

function escapeHtml(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// собираем HTML карусели
function buildCarouselHtml(images) {
    const dots = images.map((_, i) =>
        `<button type="button" class="carousel-dot${i === 0 ? ' active' : ''}" aria-label="Слайд ${i + 1}"></button>`
    ).join('');

    const slides = images.map((img) => {
        const t = img.title ? ` title="${escapeHtml(img.title)}"` : '';
        return `<div class="carousel-slide">` +
                   `<img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt)}"${t}>` +
               `</div>`;
    }).join('');

    const firstCaption = images[0].alt || '';

    const html =
        `<figure class="carousel">` +
            `<div class="carousel-dots">${dots}</div>` +
            `<div class="carousel-viewport">` +
                `<div class="carousel-track">${slides}</div>` +
                `<button type="button" class="carousel-arrow carousel-prev" aria-label="Предыдущая">‹</button>` +
                `<button type="button" class="carousel-arrow carousel-next" aria-label="Следующая">›</button>` +
            `</div>` +
            `<figcaption class="carousel-caption">${escapeHtml(firstCaption)}</figcaption>` +
        `</figure>`;

    return DOMPurify.sanitize(html);
}

// инициализация всех каруселей внутри контейнера
export function initCarousels(root) {
    root.querySelectorAll('.carousel').forEach(carousel => {
        if (carousel.dataset.initialized) return;
        carousel.dataset.initialized = '1';

        const viewport = carousel.querySelector('.carousel-viewport');
        const track = carousel.querySelector('.carousel-track');
        const slides = Array.from(carousel.querySelectorAll('.carousel-slide'));
        const dots = Array.from(carousel.querySelectorAll('.carousel-dot'));
        const prevBtn = carousel.querySelector('.carousel-prev');
        const nextBtn = carousel.querySelector('.carousel-next');
        const caption = carousel.querySelector('.carousel-caption');
        const total = slides.length;
        let active = 0;

        function updateTransform() {
            // W — ширина viewport (100% блока)
            // каждая карточка — 50% W, чтобы активная была по центру:
            // translateX = W * (0.25 - 0.5 * active)
            const W = viewport.clientWidth;
            const T = W * (0.25 - 0.5 * active);
            track.style.transform = `translateX(${T}px)`;
        }

        function updateMasks() {
            slides.forEach((slide, i) => {
                slide.classList.remove('fade-left', 'fade-right');
                if (i < active) slide.classList.add('fade-left');
                else if (i > active) slide.classList.add('fade-right');
            });
        }

        function updateCaption() {
            const img = slides[active].querySelector('img');
            const alt = img ? (img.alt || '') : '';
            caption.textContent = alt;
            caption.style.display = alt ? '' : 'none';
        }

        function updateButtons() {
            prevBtn.disabled = active === 0;
            nextBtn.disabled = active === total - 1;
        }

        function updateDots() {
            dots.forEach((d, i) => d.classList.toggle('active', i === active));
        }

        function update() {
            updateTransform();
            updateMasks();
            updateCaption();
            updateButtons();
            updateDots();
        }

        function go(newActive) {
            const clamped = Math.max(0, Math.min(total - 1, newActive));
            if (clamped === active) return;
            active = clamped;
            update();
        }

        prevBtn.addEventListener('click', () => go(active - 1));
        nextBtn.addEventListener('click', () => go(active + 1));
        dots.forEach((d, i) => d.addEventListener('click', () => go(i)));

        // клик по боковой картинке = навигация
        slides.forEach((slide, i) => {
            slide.addEventListener('click', () => {
                if (i === active - 1 || i === active + 1) go(i);
            });
        });

        // следим за шириной viewport (ресайз окна, изменение контейнера)
        if (window.ResizeObserver) {
            const ro = new ResizeObserver(() => updateTransform());
            ro.observe(viewport);
        } else {
            window.addEventListener('resize', updateTransform);
        }

        // первичная отрисовка — до paint
        update();
    });
}

// Рендерит markdown блока в безопасный HTML (с поддержкой каруселей).
export function renderMarkdown(markdown) {
    // 1. вытаскиваем карусели (подряд идущие картинки без пустых строк)
    const { text: processedBody, carousels } = extractCarousels(markdown);

    // 2. заменяем ведущие пробелы и табы в начале каждой строки на &nbsp;
    const safeBody = processedBody.replace(/^[ \t]+/gm, (match) => {
        return match.replace(/\t/g, '    ').replace(/ /g, '&nbsp;');
    });

    // 3. парсим markdown
    let html = marked.parse(safeBody);

    // 4. возвращаем неразрывные пробелы (marked превращает & в &amp;)
    html = html.replace(/&amp;nbsp;/g, '&nbsp;');

    // 5. очищаем от XSS
    html = DOMPurify.sanitize(html);

    // 6. подставляем HTML каруселей вместо плейсхолдеров
    carousels.forEach((imgs, idx) => {
        const carouselHtml = buildCarouselHtml(imgs);
        const placeholder = `%%CAROUSEL_${idx}%%`;

        // сначала вариант, обёрнутый в <p>
        html = html.replace(
            new RegExp(`<p>\\s*${placeholder}\\s*</p>`, 'g'),
            () => carouselHtml
        );
        // на всякий случай — «голый» плейсхолдер
        html = html.split(placeholder).join(carouselHtml);
    });

    return html;
}
