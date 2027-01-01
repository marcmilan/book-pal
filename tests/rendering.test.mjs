// Loads the real index.html in a browser with every network request intercepted. Library scripts
// are served from node_modules, so the browser checks the page's integrity hashes against the npm
// packages. No request reaches Supabase, Open Library or Google Books.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const { devDependencies } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));

const APP_URL = 'http://localhost/';
const CDN_URL = /^https:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net\/npm)\/((?:@[^/]+\/)?[^@/]+)@([^/]+)\/(.+)$/;
const PIXEL = Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', 'base64');
const ISBN = '9780306406157';

// Each payload sets window.pwned if it is ever treated as markup or script
const TAG = '<img src=x onerror="window.pwned=1">';
const ATTRIBUTE = `https://covers.example/a.jpg?'"><img src=x onerror="window.pwned=1">`;
const HANDLER = `https://covers.example/a.jpg?');window.pwned=1;('`;

const hostileBook = {
    id: `1');window.pwned=1;('`,
    title: `Title ${TAG}`,
    authors: `O'Brien &quot;&#39; ${TAG}`,
    publisher: `Publisher ${TAG}`,
    publish_date: TAG,
    isbn: ISBN,
    cover_url: ATTRIBUTE,
    created_at: '2026-01-02T12:00:00Z'
};

let browser, page, books, api, deleted, pageErrors;

before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

beforeEach(async () => {
    books = [];
    api = {};
    deleted = [];
    pageErrors = [];
    page = await browser.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.route('**/*', handleRequest);
    await page.addInitScript(() => {
        const user = { id: 'user-1', email: 'reader@example.com', user_metadata: {} };
        localStorage.setItem('sb-kcpxtfpcrwougpdnaufk-auth-token', JSON.stringify({
            access_token: 'test', refresh_token: 'test', token_type: 'bearer',
            expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user
        }));
    });
});

afterEach(async () => { await page.close(); });

async function handleRequest(route) {
    const request = route.request();
    const url = request.url();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (body, status = 200) => route.fulfill({ status, headers, json: body });

    if (url === APP_URL) return route.fulfill({ contentType: 'text/html', body: html });

    const cdn = url.match(CDN_URL);
    if (cdn) {
        const path = new URL(`node_modules/${cdn[1]}/${cdn[3]}`, root);
        return route.fulfill({ headers, contentType: 'text/javascript', body: await readFile(path) });
    }
    if (url.includes('.supabase.co/rest/v1/books')) {
        if (request.method() === 'DELETE') {
            deleted.push(new URL(url).searchParams.get('id'));
            return json([]);
        }
        return json(books);
    }
    if (url in api) return json(api[url]);
    if (request.resourceType() === 'image' && url.startsWith('https://')) {
        return route.fulfill({ contentType: 'image/gif', body: PIXEL });
    }
    return json({}, 404);
}

async function openApp() {
    await page.goto(APP_URL);
    await page.locator('#userInfo.show').waitFor();
}

async function openLibrary() {
    await openApp();
    await page.getByRole('button', { name: 'Library', exact: true }).click();
}

async function lookUp(isbn) {
    await page.fill('#manualIsbn', isbn);
    await page.getByRole('button', { name: 'Look Up Book' }).click();
    await page.locator('#bookResult.show').waitFor();
}

async function assertNothingInjected() {
    // Injected images fail asynchronously, so give their handlers time to run
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.pwned), undefined, 'a payload ran');
    assert.equal(await page.locator('img[src="x"]').count(), 0, 'a payload became an element');
    assert.deepEqual(pageErrors, []);
}

test('external scripts are pinned to the tested versions with matching hashes', async () => {
    const tags = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)];
    assert.equal(tags.length, 2);
    for (const [tag, src] of tags) {
        const [, name, version] = src.match(CDN_URL) ?? assert.fail(`unpinned script: ${src}`);
        assert.equal(version, devDependencies[name], `${name} differs from package.json`);
        assert.match(tag, /integrity="sha384-[^"]+"/);
        assert.match(tag, /crossorigin="anonymous"/);
    }

    // A wrong hash makes the browser refuse the script, leaving its global undefined
    await openApp();
    assert.deepEqual(
        await page.evaluate(() => [typeof window.ZXing?.BrowserMultiFormatReader, typeof window.supabase?.createClient]),
        ['function', 'function']
    );
});

test('library, search and detail page show hostile book data as plain text', async () => {
    books = [hostileBook];
    await openLibrary();
    const item = page.locator('#bookList .book-item');
    assert.equal(await item.locator('h4').textContent(), hostileBook.title);
    assert.equal(await item.locator('p').first().textContent(), hostileBook.authors);
    await assertNothingInjected();

    await page.fill('#searchBox', 'no such book');
    await page.getByText('No books match your search').waitFor();
    await page.fill('#searchBox', 'title');
    await item.waitFor();
    await assertNothingInjected();

    await item.locator('h4').click();
    assert.equal(await page.locator('#bookDetailTitle').textContent(), hostileBook.title);
    assert.equal(await page.locator('#bookDetailPublishDate').textContent(), hostileBook.publish_date);
    await assertNothingInjected();
});

test('library covers enlarge and the delete button deletes that book', async () => {
    books = [hostileBook, { ...hostileBook, id: 'second', title: 'Second', cover_url: '' }];
    await openLibrary();
    await page.locator('#bookList img.book-item-cover').click();
    await page.locator('#coverPreview.show').click();

    page.on('dialog', dialog => dialog.accept());
    await page.locator('.book-item', { hasText: 'Second' }).getByRole('button', { name: 'Delete' }).click();
    await page.getByText('Book deleted').waitFor({ state: 'attached' });
    assert.deepEqual(deleted, ['eq.second']);
    await assertNothingInjected();
});

test('empty library shows its icon and message', async () => {
    await openLibrary();
    await page.locator('#bookList .empty-state svg').waitFor();
    await page.getByText('No books yet. Start scanning!').waitFor();
});

test('hostile Open Library results and cover ids cannot run code', async () => {
    api[`https://openlibrary.org/isbn/${ISBN}.json`] = {
        title: TAG, by_statement: TAG, publishers: [TAG],
        covers: [42, `1);window.pwned=1;("><img src=x onerror="window.pwned=1">`]
    };
    await openApp();
    await lookUp(ISBN);
    assert.equal(await page.locator('#bookTitle').textContent(), TAG);

    await page.getByRole('button', { name: 'Change cover' }).click();
    const options = page.locator('#coverGrid .cover-option');
    assert.equal(await options.count(), 3);
    await options.nth(1).click();
    await options.nth(2).click();
    await page.getByRole('button', { name: 'Select', exact: true }).click();
    assert.equal(
        await page.locator('.cover-thumbnail').getAttribute('src'),
        `https://covers.openlibrary.org/b/isbn/${ISBN}-M.jpg`
    );
    await assertNothingInjected();
});

test('hostile Google Books cover URL cannot run code', async () => {
    api[`https://www.googleapis.com/books/v1/volumes?q=isbn:${ISBN}`] = {
        items: [{ volumeInfo: { title: TAG, imageLinks: { thumbnail: HANDLER } } }]
    };
    await openApp();
    await lookUp(ISBN);
    await page.locator('.cover-thumbnail').click();
    await page.locator('#coverPreview.show').click();

    await page.getByRole('button', { name: 'Change cover' }).click();
    const googleCover = page.locator('.cover-option', { has: page.getByAltText('Cover from Google Books') });
    await googleCover.click();
    assert.match(await googleCover.getAttribute('class'), /selected/);
    await page.getByRole('button', { name: 'Select', exact: true }).click();
    assert.equal(await page.locator('.cover-thumbnail').getAttribute('src'), HANDLER);
    await assertNothingInjected();
});
