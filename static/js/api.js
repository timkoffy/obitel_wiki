// Обёртка над fetch: единая обработка HTTP-ошибок API.
async function request(url, options = {}) {
    const response = await fetch(url, options);

    if (!response.ok) {
        let message = `Ошибка запроса (${response.status})`;
        try {
            const data = await response.json();
            if (data && data.error) message = data.error;
        } catch {
            // тело ответа не JSON - оставляем сообщение по умолчанию
        }
        throw new Error(message);
    }

    return response;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export async function getArticles() {
    const response = await request('/api/articles');
    return response.json();
}

export async function getArticle(id) {
    const response = await request(`/api/articles/${id}`);
    return response.json();
}

export async function login(username, password) {
    const response = await request('/api/login', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ username, password }),
    });
    return response.json();
}

export async function createArticle(payload) {
    const response = await request('/api/articles', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(payload),
    });
    return response.json();
}

export async function updateArticle(id, payload) {
    const response = await request(`/api/articles/${id}`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify(payload),
    });
    return response.json();
}

export async function deleteArticle(id) {
    await request(`/api/articles/${id}`, { method: 'DELETE' });
}

export async function uploadImage(file) {
    const formData = new FormData();
    formData.append('image', file);

    const response = await request('/api/upload', {
        method: 'POST',
        body: formData,
    });
    return response.json();
}
