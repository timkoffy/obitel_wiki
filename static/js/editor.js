import { uploadImage } from './api.js';

// регулярка для поиска markdown-картинок
const IMG_RE = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

function getBlocksContainer() {
    return document.getElementById('blocks-container');
}

// подгоняем высоту textarea под контент
function autoResize(textarea) {
    // запоминаем текущую позицию скролла страницы
    const scrollY = window.scrollY;

    // сбрасываем высоту в 'auto' только если текст удаляют, чтобы поле могло сжаться;
    // если текст добавляют, сбрасывать не нужно - это вызывает прыжок страницы
    if (textarea.scrollHeight < textarea.offsetHeight || textarea.value === '') {
        textarea.style.height = 'auto';
    }

    // устанавливаем новую высоту
    textarea.style.height = (textarea.scrollHeight + 2) + 'px';

    // возвращаем скролл на место, чтобы страница не прыгала
    window.scrollTo(0, scrollY);
}

// превью картинок в редакторе
function renderPreviews(blockDiv) {
    const textarea = blockDiv.querySelector('.block-body');
    const box = blockDiv.querySelector('.img-previews');
    if (!blockDiv._hidden) blockDiv._hidden = new Set();
    box.innerHTML = '';

    for (const m of textarea.value.matchAll(IMG_RE)) {
        const alt = m[1];
        const url = m[2];

        const item = document.createElement('div');
        item.className = 'img-preview';
        if (blockDiv._hidden.has(url)) item.classList.add('collapsed');

        const head = document.createElement('div');
        head.className = 'img-preview-head';

        const label = document.createElement('code');
        label.textContent = alt ? `${alt} — ${url}` : url;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = item.classList.contains('collapsed') ? 'показать' : 'скрыть';
        btn.onclick = () => {
            const collapsed = item.classList.toggle('collapsed');
            btn.textContent = collapsed ? 'показать' : 'скрыть';
            if (collapsed) blockDiv._hidden.add(url);
            else blockDiv._hidden.delete(url);
        };

        head.append(label, btn);

        const img = document.createElement('img');
        img.src = url;
        img.alt = alt;
        img.onerror = () => {
            const error = document.createElement('div');
            error.className = 'img-error';
            error.textContent = '⚠ картинка не загрузилась';
            img.replaceWith(error);
        };

        item.append(head, img);
        box.appendChild(item);
    }
}

// меняем блок местами с соседним (direction: -1 - вверх, 1 - вниз)
function moveBlock(blockDiv, direction) {
    const sibling = direction < 0 ? blockDiv.previousElementSibling : blockDiv.nextElementSibling;
    if (!sibling || !sibling.classList.contains('block-edit')) return;

    const container = blockDiv.parentNode;
    if (direction < 0) {
        container.insertBefore(blockDiv, sibling);
    } else {
        container.insertBefore(sibling, blockDiv);
    }
    updateBlockControls();
}

// блокируем стрелки на краях списка
function updateBlockControls() {
    const blocks = getBlocksContainer().querySelectorAll('.block-edit');
    blocks.forEach((blockDiv, index) => {
        blockDiv.querySelector('.block-up').disabled = index === 0;
        blockDiv.querySelector('.block-down').disabled = index === blocks.length - 1;
    });
}

// загрузка картинки в текст блока
async function uploadInlineImage(inputElement) {
    const file = inputElement.files[0];
    if (!file) return;

    const blockDiv = inputElement.closest('.block-edit');
    const textarea = blockDiv.querySelector('.block-body');
    const uploadRow = inputElement.closest('.upload-row');

    // создаем индикатор загрузки, если его нет
    let statusSpan = uploadRow.querySelector('.upload-status');
    if (!statusSpan) {
        statusSpan = document.createElement('span');
        statusSpan.className = 'upload-status';
        uploadRow.appendChild(statusSpan);
    }

    statusSpan.textContent = 'Загрузка...';
    inputElement.disabled = true;

    try {
        const data = await uploadImage(file);

        const caption = prompt('Введите подпись к картинке (оставьте пустым, если не нужна):', '');
        const markdownTag = `\n\n![${caption || ''}](${data.url})\n\n`;

        const startPos = textarea.selectionStart;
        const endPos = textarea.selectionEnd;
        textarea.value = textarea.value.substring(0, startPos)
                       + markdownTag
                       + textarea.value.substring(endPos, textarea.value.length);

        textarea.focus();
        textarea.selectionEnd = startPos + markdownTag.length;

        autoResize(textarea);
        renderPreviews(blockDiv);
    } catch (err) {
        alert('Не удалось загрузить картинку: ' + err.message);
    } finally {
        // сбрасываем значение input, чтобы можно было выбрать этот же файл снова,
        // и включаем его обратно
        inputElement.value = '';
        inputElement.disabled = false;
        statusSpan.textContent = '';
    }
}

// создаем редактор блока (afterElement - вставить сразу после этого блока)
export function createBlockEditor(block = {}, afterElement = null) {
    const blockDiv = document.createElement('div');
    blockDiv.className = 'block-edit';
    blockDiv.innerHTML = `
        <input type="text" class="block-heading" placeholder="Подзаголовок блока (опционально)">
        <textarea class="block-body" rows="1" placeholder="Текст блока... Сюда можно вставлять картинки"></textarea>
        <div class="img-previews"></div>
        <div class="upload-row">
            <span>Вставить картинку:</span>
            <input type="file" class="block-image-input" accept="image/*">
        </div>
        <div class="block-controls">
            <button type="button" class="block-delete btn-danger" title="Удалить блок" aria-label="Удалить блок">
                <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
            </button>
            <button type="button" class="block-add" title="Добавить блок ниже">+</button>
            <button type="button" class="block-down" title="Переместить блок вниз">↓</button>
            <button type="button" class="block-up" title="Переместить блок вверх">↑</button>
        </div>
    `;

    // значения через .value - без проблем с кавычками и HTML в тексте
    blockDiv.querySelector('.block-heading').value = block.heading || '';
    const textarea = blockDiv.querySelector('.block-body');
    textarea.value = block.body || '';

    textarea.addEventListener('keydown', function (e) {
        if (e.key === 'Tab') {
            e.preventDefault();
            const s = this.selectionStart, en = this.selectionEnd;
            this.value = this.value.substring(0, s) + '    ' + this.value.substring(en);
            this.selectionStart = this.selectionEnd = s + 4;
            autoResize(this);
        }
    });
    textarea.addEventListener('input', function () {
        autoResize(this);
        renderPreviews(blockDiv);
    });

    blockDiv.querySelector('.block-image-input').addEventListener('change', function () {
        uploadInlineImage(this);
    });
    blockDiv.querySelector('.block-delete').addEventListener('click', function () {
        blockDiv.remove();
        // если удалили последний блок, оставляем пустой редактор,
        // чтобы было куда добавлять новый (кнопка "+" есть только у блоков)
        if (!getBlocksContainer().querySelector('.block-edit')) {
            createBlockEditor();
        } else {
            updateBlockControls();
        }
    });
    blockDiv.querySelector('.block-add').addEventListener('click', function () {
        const newBlock = createBlockEditor({}, blockDiv);
        newBlock.querySelector('.block-heading').focus();
    });
    blockDiv.querySelector('.block-down').addEventListener('click', function () {
        moveBlock(blockDiv, 1);
    });
    blockDiv.querySelector('.block-up').addEventListener('click', function () {
        moveBlock(blockDiv, -1);
    });

    const container = getBlocksContainer();
    if (afterElement && afterElement.parentNode === container) {
        container.insertBefore(blockDiv, afterElement.nextSibling);
    } else {
        container.appendChild(blockDiv);
    }
    updateBlockControls();

    requestAnimationFrame(() => {
        autoResize(textarea);
        renderPreviews(blockDiv);
    });
    return blockDiv;
}

export function clearBlockEditors() {
    getBlocksContainer().innerHTML = '';
}

// Собирает блоки из формы в порядке DOM. Пустые блоки пропускаются.
export function collectBlocks() {
    const blocks = [];

    getBlocksContainer().querySelectorAll('.block-edit').forEach((el) => {
        const heading = el.querySelector('.block-heading').value;
        const body = el.querySelector('.block-body').value;
        if (!heading && !body) return;
        blocks.push({ order: blocks.length, heading: heading, body: body });
    });

    return blocks;
}
