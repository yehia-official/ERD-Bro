const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const ARTIFACTS = path.join(ROOT, 'artifacts');
const VIDEO_DIR = path.join(ARTIFACTS, 'video');
const FIXTURE = path.join(ROOT, 'examples', 'ecommerce-schema.sql');

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.sql': 'text/plain; charset=utf-8',
  })[ext] || 'application/octet-stream';
}

function createStaticServer() {
  return http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch {
      res.writeHead(400).end('Bad request');
      return;
    }

    if (pathname === '/') pathname = '/index.html';

    const filePath = path.resolve(ROOT, '.' + pathname);
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    fs.readFile(filePath, (error, data) => {
      if (error) {
        res.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType(filePath),
        'Cache-Control': 'no-store',
      });
      res.end(data);
    });
  });
}

async function waitForStat(page, selector, expected) {
  await page.waitForFunction(
    ({ target, value }) => document.querySelector(target)?.textContent.trim() === value,
    { target: selector, value: String(expected) },
    { timeout: 10_000 }
  );
}

test('editor completes the SQL-to-shareable-diagram workflow', async () => {
  fs.mkdirSync(VIDEO_DIR, { recursive: true });
  const sql = fs.readFileSync(FIXTURE, 'utf8');
  const server = createStaticServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = 'http://127.0.0.1:' + address.port;

  let browser;
  let context;
  let workspaceContext;
  let video;
  const pageErrors = [];

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordVideo: {
        dir: VIDEO_DIR,
        size: { width: 1440, height: 900 },
      },
    });

    const page = await context.newPage();
    video = page.video();
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto(baseUrl + '/editor.html', { waitUntil: 'domcontentloaded' });
    await waitForStat(page, '#st-t', 0);

    // Import the checked-in example and verify inferred relationships.
    await page.locator('#tb-imp button[title="Import SQL"]').click();
    await page.locator('#sql-in').fill(sql);
    await page.locator('#m-sql .mbtn.pri').click();
    await waitForStat(page, '#st-t', 4);
    await waitForStat(page, '#st-e', 3);
    assert.equal(
      await page.locator('#empty-hint').evaluate(el => el.classList.contains('hidden')),
      true,
      'the empty-canvas hint should disappear after SQL import'
    );

    // The first inferred edge maps customer.id to purchase.customer_id.
    await page.locator('#eg path').first().evaluate(element =>
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    );
    await page.waitForSelector('#epop.open');
    assert.equal(await page.locator('#ep-map-rows select').nth(0).evaluate(element => element.value), 'id');
    assert.equal(await page.locator('#ep-map-rows select').nth(1).evaluate(element => element.value), 'customer_id');

    // Recreate the mapping through the editor controls and confirm it is persisted.
    await page.locator('#ep-map-rows .ep-map-remove').click();
    await page.locator('#ep-add-map').click();
    await page.locator('#ep-map-rows select').nth(0).selectOption('id');
    await page.locator('#ep-map-rows select').nth(1).selectOption('customer_id');
    assert.match(await page.locator('#ep-map-status').textContent(), /1 valid column pair/i);

    // A 1:1 relationship must add a UNIQUE constraint to the child FK.
    await page.locator('#epop .epb[data-t="11"]').click();
    await page.locator('#tb-exp button[title="SQL"]').click();
    const oneToOneSql = await page.locator('#sql-out').inputValue();
    assert.ok(oneToOneSql.includes('UNIQUE ("customer_id")'));
    await page.locator('#m-exsql .mbtn').first().click();
    await page.locator('#epop .epb[data-t="1m"]').click();
    await page.locator('#epop').evaluate(element => element.classList.remove('open'));

    await page.waitForTimeout(650);

    await page.screenshot({
      path: path.join(ARTIFACTS, 'erdcraft-ecommerce-schema.png'),
      fullPage: false,
    });

    // SQL export should include the imported table definitions and keys.
    await page.locator('#tb-exp button[title="SQL"]').click();
    const generatedSql = await page.locator('#sql-out').inputValue();
    assert.ok(generatedSql.includes('CREATE TABLE "customer"'));
    assert.ok(generatedSql.includes('CREATE TABLE "purchase_item"'));
    assert.match(generatedSql, /PRIMARY KEY/i);
    assert.match(generatedSql, /FOREIGN KEY/i, 'SQL export should preserve imported relationships as constraints');
    await page.locator('#m-exsql .mbtn').first().click();

    // JSON export should preserve all imported tables and inferred relations.
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#tb-exp button[title="JSON"]').click(),
    ]);
    const jsonPath = await jsonDownload.path();
    assert.ok(jsonPath, 'JSON export should produce a downloadable file');
    const exported = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    assert.equal(exported.tables.length, 4);
    assert.equal(exported.relations.length, 3);
    assert.deepEqual(exported.relations[0].fromFields, ['id']);
    assert.deepEqual(exported.relations[0].toFields, ['customer_id']);

    // PNG export should generate a real PNG file.
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#tb-exp button[title="PNG"]').click(),
    ]);
    const pngPath = await pngDownload.path();
    assert.ok(pngPath, 'PNG export should produce a downloadable file');
    const pngHeader = fs.readFileSync(pngPath).subarray(0, 8);
    assert.deepEqual(
      [...pngHeader],
      [137, 80, 78, 71, 13, 10, 26, 10],
      'PNG export should have a valid file signature'
    );

    // A share URL must restore the same schema in a fresh page.
    await page.locator('#tb-tools button[title="Share URL"]').click();
    const shareUrl = await page.locator('#share-url').inputValue();
    assert.match(shareUrl, /[?&]schema=/);

    const sharedPage = await context.newPage();
    sharedPage.on('pageerror', error => pageErrors.push(error.message));
    await sharedPage.goto(shareUrl, { waitUntil: 'domcontentloaded' });
    await waitForStat(sharedPage, '#st-t', 4);
    await waitForStat(sharedPage, '#st-e', 3);
    await sharedPage.waitForTimeout(350);

    const panelBox = await sharedPage.locator('#panel').boundingBox();
    const viewportBox = await sharedPage.locator('#viewport').boundingBox();
    const restoredNodes = await sharedPage.locator('.node').evaluateAll(elements =>
      elements.map(element => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      })
    );
    assert.ok(panelBox && viewportBox, 'the editor layout should be measurable');
    assert.equal(restoredNodes.length, 4);
    assert.ok(
      restoredNodes.every(node => node.left >= panelBox.x + panelBox.width + 8),
      'restored diagram nodes should not be hidden underneath the left panel'
    );
    assert.ok(
      restoredNodes.every(node => node.right <= viewportBox.x + viewportBox.width),
      'restored diagram nodes should fit within the editor viewport'
    );
    assert.equal(
      await sharedPage.locator('#empty-hint').evaluate(el => el.classList.contains('hidden')),
      true,
      'the empty-canvas hint should stay hidden after share-link restore'
    );

    await sharedPage.screenshot({
      path: path.join(ARTIFACTS, 'erdcraft-share-link-restored.png'),
      fullPage: false,
    });

    // Local auto-save should restore the working diagram after a reload.
    await page.waitForTimeout(1_800);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForStat(page, '#st-t', 4);
    await waitForStat(page, '#st-e', 3);

    // Adding, undoing, and redoing a table should update the diagram state.
    await page.locator('#tb-add button[title="Add table (T)"]').click();
    await page.locator('#a-name').fill('audit_log');
    await page.locator('#m-add-ok').click();
    await waitForStat(page, '#st-t', 5);

    await page.locator('#tb-hist button[title="Undo (Ctrl+Z)"]').click();
    await waitForStat(page, '#st-t', 4);

    await page.locator('#tb-hist button[title="Redo (Ctrl+Y)"]').click();
    await waitForStat(page, '#st-t', 5);

    // Table renaming should update the visible label without breaking the stable internal id.
    await page.locator('#nd_audit_log button[title="Edit table"]').click();
    await page.locator('#a-name').fill('audit_events');
    await page.locator('#m-add-ok').click();
    assert.equal(await page.locator('#nd_audit_log .node-name').textContent(), 'audit_events');

    // Untrusted JSON names and field descriptions must be rendered as text, never HTML.
    const xssPage = await context.newPage();
    xssPage.on('pageerror', error => pageErrors.push(error.message));
    await xssPage.goto(baseUrl + '/editor.html', { waitUntil: 'domcontentloaded' });
    const hostileName = '<img src=x onerror="window.__erdcraftXss=1">';
    const hostileField = '<svg onload="window.__erdcraftXss=2">';
    const hostileSchema = {
      tables: [{
        id: 'constructor',
        name: hostileName,
        badge: 'custom',
        fields: [{ k: 'PK', n: hostileField, t: 'INTEGER', d: '<b>plain text</b>' }]
      }],
      relations: []
    };
    await xssPage.locator('#tb-imp button[title="Load JSON"]').click();
    await xssPage.locator('#json-in').fill(JSON.stringify(hostileSchema));
    await xssPage.locator('#m-load .mbtn.pri').click();
    await waitForStat(xssPage, '#st-t', 1);
    assert.equal(await xssPage.locator('.node img, .node svg').count(), 0, 'imported labels must not create HTML elements');
    assert.equal(await xssPage.locator('.node-name').textContent(), hostileName);
    assert.equal(await xssPage.locator('.fn').textContent(), hostileField);
    assert.equal(await xssPage.evaluate(() => window.__erdcraftXss || 0), 0, 'imported handlers must not execute');

    await xssPage.locator('#tb-tools button[title="Search (Ctrl+F)"]').click();
    await xssPage.locator('#search-input').fill('<img');
    assert.equal(await xssPage.locator('#search-res img, #search-res svg').count(), 0, 'search results must render untrusted text safely');

    // The product workspace exposes real local tools and does not claim live collaboration.
    workspaceContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const workspacePage = await workspaceContext.newPage();
    workspacePage.on('pageerror', error => pageErrors.push(error.message));
    await workspacePage.goto(baseUrl + '/editor.html', { waitUntil: 'domcontentloaded' });
    await waitForStat(workspacePage, '#st-t', 0);
    assert.equal(await workspacePage.locator('#workspace-actions').isVisible(), true);
    assert.match(await workspacePage.locator('.ws-account-state').textContent(), /No account required/);
    assert.match(await workspacePage.locator('.ws-brief-card').first().textContent(), /No external AI service is connected/);

    // Apply a small school schema through the visible SQL workspace.
    const schoolSql = [
      'CREATE TABLE students (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, email TEXT UNIQUE);',
      'CREATE TABLE teachers (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, email TEXT UNIQUE);',
      'CREATE TABLE courses (id INTEGER PRIMARY KEY, instructor_id INTEGER REFERENCES teachers(id), title TEXT NOT NULL);',
      'CREATE TABLE lessons (id INTEGER PRIMARY KEY, course_id INTEGER REFERENCES courses(id), title TEXT NOT NULL);',
      'CREATE TABLE enrollments (student_id INTEGER REFERENCES students(id), course_id INTEGER REFERENCES courses(id), enrolled_at TIMESTAMP, PRIMARY KEY (student_id, course_id));',
      'CREATE TABLE lesson_progress (student_id INTEGER REFERENCES students(id), lesson_id INTEGER REFERENCES lessons(id), completed_at TIMESTAMP, PRIMARY KEY (student_id, lesson_id));'
    ].join('\n');
    await workspacePage.locator('#ws-code-editor').fill(schoolSql);
    assert.equal(
      await workspacePage.locator('#ws-code-gutter').textContent().then(value => value.split('\n').length),
      schoolSql.split('\n').length,
      'the SQL editor line gutter should track real source lines'
    );
    await workspacePage.locator('#ws-view-code .ws-primary-btn').click();
    await waitForStat(workspacePage, '#st-t', 6);
    await waitForStat(workspacePage, '#st-e', 6);
    assert.equal(await workspacePage.locator('#ws-health-score').textContent(), '100');
    assert.equal(await workspacePage.locator('#ws-code-editor').evaluate(element => element.scrollTop), 0);
    const firstTableWidth = await workspacePage.locator('.node').first().evaluate(element => element.getBoundingClientRect().width);
    assert.ok(firstTableWidth >= 125, 'fit-to-screen should use the full workspace canvas width');
    await workspacePage.waitForTimeout(450);
    await workspacePage.screenshot({
      path: path.join(ARTIFACTS, 'erdcraft-workspace-shell.png'),
      fullPage: false,
    });

    // Data Explorer generates synthetic rows locally, without altering schema counts.
    await workspacePage.locator('#ws-tab-explorer').click();
    await workspacePage.locator('#ws-table-list .ws-table-item').first().click();
    await workspacePage.locator('#ws-mock-count').selectOption('5');
    await workspacePage.locator('#ws-view-explorer .ws-mock-toolbar button').click();
    assert.equal(await workspacePage.locator('#ws-mock-preview tbody tr').count(), 5);
    assert.match(await workspacePage.locator('#ws-mock-preview').textContent(), /learner001@example.test/);
    await waitForStat(workspacePage, '#st-t', 6);

    // SQL Output reflects the selected dialect and mapped foreign-key columns.
    await workspacePage.locator('#ws-tab-migration').click();
    assert.match(await workspacePage.locator('#ws-ddl-preview').inputValue(), /FOREIGN KEY/);
    await workspacePage.locator('#ws-dialect').selectOption('mysql');
    assert.match(await workspacePage.locator('#ws-ddl-preview').inputValue(), /FOREIGN KEY/);
    assert.ok((await workspacePage.locator('#ws-ddl-preview').inputValue()).includes('students'));

    // Rule-based brief analysis explains its limits and suggests domain entities.
    await workspacePage.locator('#ws-brief').fill('A school platform for students, courses and teachers');
    await workspacePage.locator('#workspace-actions .ws-action-primary').click();
    assert.match(await workspacePage.locator('#ws-assistant-results').textContent(), /students, instructors, courses, enrollments/);
    assert.match(await workspacePage.locator('#ws-assistant-results').textContent(), /Core structure looks consistent/);

    // Switching workspace tabs must not discard an unfinished SQL draft.
    const unsavedDraft = 'CREATE TABLE draft_table (id INTEGER PRIMARY KEY);';
    await workspacePage.locator('#ws-tab-code').click();
    await workspacePage.locator('#ws-code-editor').fill(unsavedDraft);
    await workspacePage.locator('#ws-tab-explorer').click();
    await workspacePage.locator('#ws-tab-code').click();
    assert.equal(await workspacePage.locator('#ws-code-editor').inputValue(), unsavedDraft);
    assert.equal(await workspacePage.locator('#ws-code-gutter').textContent(), '1');

    assert.deepEqual(pageErrors, [], 'the editor should not throw browser runtime errors');
    console.log('ERD Craft browser regression passed: schema engine, workspace tabs, local analysis, mock data, dialect DDL, sharing, exports, and hostile-input rendering.');
  } finally {
    if (workspaceContext) await workspaceContext.close();
    if (context) await context.close();
    if (video) {
      await video.saveAs(path.join(ARTIFACTS, 'erdcraft-browser-demo.webm'));
    }
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
