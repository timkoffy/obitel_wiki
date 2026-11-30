import * as api from './api.js';
import { renderMarkdown, initCarousels } from './markdown.js';
import { createBlockEditor, clearBlockEditors, collectBlocks } from './editor.js';

let currentArticleId = null;
let currentArticleData = null;
let editingArticleId = null; // null - создание новой, число - редактирование
let isEditor = false;

const $ = (id) => document.getElementById(id);

// показываем список статей
function showList() {
    $('article-view').classList.add('hidden');
    $('create-article-form').classList.add('hidden');
    $('articles-list').classList.remove('hidden');
    loadArticles();
}

// загружаем список статей
async function loadArticles() {
    const list = $('list');

    try {
        const articles = (await api.getArticles()) || [];
        list.innerHTML = '';

        if (articles.length === 0) {
            const item = document.createElement('li');
            item.textContent = 'Статей пока нет.';
            list.appendChild(item);
            return;
        }

        articles.forEach((article) => {
            const item = document.createElement('li');
            const link = document.createElement('a');

            link.href = '#';
            link.dataset.articleId = article.id;
            link.textContent = article.title;

            item.appendChild(link);
            list.appendChild(item);
        });
    } catch (err) {
        list.innerHTML = '';
        const item = document.createElement('li');
        item.textContent = 'Не удалось загрузить статьи: ' + err.message;
        list.appendChild(item);
    }
}

// показываем кнопки редактирования и удаления, если пользователь авторизован
function updateArticleActions() {
    $('edit-btn').classList.toggle('hidden', !isEditor);
    $('delete-btn').classList.toggle('hidden', !isEditor);
}

// открываем статью
async function viewArticle(id) {
    try {
        const article = await api.getArticle(id);

        currentArticleId = article.id;
        currentArticleData = article;

        $('articles-list').classList.add('hidden');
        $('create-article-form').classList.add('hidden');
        $('article-view').classList.remove('hidden');

        $('art-title').textContent = article.title;
        $('art-author').textContent = article.author.username;

        const date = new Date(article.created_at);
        const formattedDate = `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${date.getFullYear()}`;
        $('art-date').textContent = formattedDate;

        const blocksDiv = $('art-blocks');
        blocksDiv.innerHTML = '';

        [...(article.blocks || [])]
            .sort((a, b) => a.order - b.order)
            .forEach((block) => {
                const blockDiv = document.createElement('div');
                blockDiv.className = 'block';

                if (block.heading) {
                    const heading = document.createElement('h2');
                    heading.textContent = block.heading;
                    blockDiv.appendChild(heading);
                }

                if (block.body) {
                    const body = document.createElement('div');
                    body.className = 'block-body';
                    body.innerHTML = renderMarkdown(block.body);
                    blockDiv.appendChild(body);
                }

                blocksDiv.appendChild(blockDiv);
            });

        // инициализируем карусели после вставки в DOM
        initCarousels(blocksDiv);
        updateArticleActions();
    } catch (err) {
        alert('Не удалось открыть статью: ' + err.message);
    }
}

// модалка авторизации
function openAdminModal(event) {
    if (event) event.preventDefault();
    $('admin-modal').classList.remove('hidden');
}

function closeAdminModal() {
    $('admin-modal').classList.add('hidden');
}

// вход редактора
async function handleLogin() {
    const username = $('username').value;
    const password = $('password').value;

    try {
        await api.login(username, password);

        isEditor = true;
        $('login-form').classList.add('hidden');
        $('admin-panel').classList.remove('hidden');
        $('password').value = '';

        updateArticleActions();
    } catch {
        alert('Ошибка входа.');
    }
}

// выход редактора
function logout() {
    document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';

    isEditor = false;
    $('login-form').classList.remove('hidden');
    $('admin-panel').classList.add('hidden');
    $('create-article-form').classList.add('hidden');
    $('edit-btn').classList.add('hidden');
    $('delete-btn').classList.add('hidden');

    closeAdminModal();
    showList();
}

// форма создания статьи
function showCreateForm() {
    editingArticleId = null;

    $('articles-list').classList.add('hidden');
    $('article-view').classList.add('hidden');
    $('create-article-form').classList.remove('hidden');

    $('new-art-title').value = '';
    clearBlockEditors();
    createBlockEditor();
}

// отменяем создание статьи
function cancelCreate() {
    showList();
}

// редактирование текущей статьи
function editCurrentArticle() {
    if (!currentArticleData) return;

    editingArticleId = currentArticleData.id;

    $('articles-list').classList.add('hidden');
    $('article-view').classList.add('hidden');
    $('create-article-form').classList.remove('hidden');

    $('new-art-title').value = currentArticleData.title;
    clearBlockEditors();

    [...(currentArticleData.blocks || [])]
        .sort((a, b) => a.order - b.order)
        .forEach((block) => createBlockEditor(block));
}

// сохранение статьи
async function submitArticle() {
    const title = $('new-art-title').value;
    if (!title) {
        alert('Введите заголовок статьи!');
        return;
    }

    const payload = { title: title, blocks: collectBlocks() };

    try {
        if (editingArticleId) {
            await api.updateArticle(editingArticleId, payload);
            alert('Статья обновлена!');
        } else {
            await api.createArticle(payload);
            alert('Статья создана!');
        }

        editingArticleId = null;
        showList();
    } catch (err) {
        alert('Ошибка: ' + err.message);
    }
}

// удаление текущей статьи
async function deleteCurrentArticle() {
    if (!currentArticleId) return;

    if (!confirm('Вы уверены, что хотите удалить эту статью? Все картинки также будут удалены. Это действие нельзя отменить.')) {
        return;
    }

    try {
        await api.deleteArticle(currentArticleId);
        alert('Статья успешно удалена.');
        showList();
    } catch (err) {
        alert('Ошибка при удалении: ' + (err.message || 'Неизвестная ошибка'));
    }
}

// подключаем обработчики событий
function init() {
    $('back-btn').addEventListener('click', showList);
    $('edit-btn').addEventListener('click', editCurrentArticle);
    $('delete-btn').addEventListener('click', deleteCurrentArticle);
    $('save-article-btn').addEventListener('click', submitArticle);
    $('cancel-create-btn').addEventListener('click', cancelCreate);

    $('admin-link').addEventListener('click', openAdminModal);
    $('modal-close-btn').addEventListener('click', closeAdminModal);
    $('login-btn').addEventListener('click', handleLogin);
    $('password').addEventListener('keydown', (event) => {
        if (event.key === 'Enter') handleLogin();
    });
    $('create-article-btn').addEventListener('click', () => {
        showCreateForm();
        closeAdminModal();
    });
    $('logout-btn').addEventListener('click', logout);

    // делегирование кликов по списку статей
    $('list').addEventListener('click', (event) => {
        const link = event.target.closest('a[data-article-id]');
        if (!link) return;

        event.preventDefault();
        viewArticle(Number(link.dataset.articleId));
    });

    // закрытие модалки кликом по фону (не по самой модалке) и по Esc
    $('admin-modal').addEventListener('click', (event) => {
        if (event.target === event.currentTarget) closeAdminModal();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeAdminModal();
    });

    // начальная загрузка списка
    loadArticles();
}

document.addEventListener('DOMContentLoaded', init);
