const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtemp, readdir, readFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { createApp } = require("../src/index");

async function fixture(t) {
    const dir = await mkdtemp(join(tmpdir(), "upload-test-"));
    const server = createApp({ uploadDir: dir, maxFileBytes: 64 }).listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        await rm(dir, { recursive: true, force: true });
    });
    const url = `http://127.0.0.1:${server.address().port}`;
    return { dir, url, upload: body => fetch(url + "/upload", { method: "POST", body }) };
}

function form(name, text) {
    const data = new FormData();
    data.append("file", new Blob([text]), name);
    return data;
}

test("valid upload is stored using a generated name outside the static directory", async t => {
    const { dir, url, upload } = await fixture(t);
    const response = await upload(form("teste.txt", "hello"));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/plain/);
    const names = await readdir(dir);
    assert.equal(names.length, 1);
    assert.match(names[0], /^[0-9a-f-]{36}$/);
    assert.equal(await readFile(join(dir, names[0]), "utf8"), "hello");
    assert.equal((await fetch(url + "/" + names[0])).status, 404);
});

test("literal markup in a filename is returned only as text", async t => {
    const { upload } = await fixture(t);
    const response = await upload(form("<b>teste.txt", "hello"));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/plain/);
    assert.match(await response.text(), /<b>teste.txt/);
});

test("oversized upload returns 413 and leaves no partial file", async t => {
    const { dir, upload } = await fixture(t);
    const response = await upload(form("big.txt", "a".repeat(65)));
    assert.equal(response.status, 413);
    assert.deepEqual(await readdir(dir), []);
});

test("missing file and multiple files return 400 without leftovers", async t => {
    const { dir, upload } = await fixture(t);
    assert.equal((await upload(new FormData())).status, 400);
    const data = form("one.txt", "a");
    data.append("file", new Blob(["b"]), "two.txt");
    assert.equal((await upload(data)).status, 400);
    assert.deepEqual(await readdir(dir), []);
});
