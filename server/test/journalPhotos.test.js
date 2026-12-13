const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const photos = require('../src/services/journalPhotos');
const demo = require('../scripts/demo-data');

async function emptyFolder(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'greenplot-photos-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}

test('a clean clone restores every demo cover and entry once', async t => {
  const folder = await emptyFolder(t);
  for (const [index, journal] of demo.journals.entries()) {
    const image = demo.crops[journal[3]][2];
    const source = await fs.readFile(path.resolve(__dirname, '../scripts/demo-photos', image + '.jpg'));
    for (const slot of ['cover', 'entry']) {
      const name = `greenplot-demo-journal-${index + 1}-${slot}.jpg`;
      assert.equal(await photos.restore(name, folder), 'restored');
      assert.deepEqual(await fs.readFile(path.join(folder, name)), source);
      assert.equal(await photos.restore(name, folder), 'existing');
    }
  }
});

test('local photos round-trip through BSON and existing files are preserved', async t => {
  const folder = await emptyFolder(t);
  const name = '123-abc.jpeg';
  const file = path.join(folder, name);
  const { serialize, deserialize } = mongoose.mongo.BSON;
  let record;
  t.mock.method(mongoose.connection, 'collection', () => ({
    async updateOne(filter, update) {
      record = deserialize(serialize({ ...filter, ...update.$setOnInsert }));
      return { upsertedCount: 1 };
    },
    async findOne({ _id }) { return record?._id === _id ? record : null; },
    async deleteOne({ _id }) { if (record._id === _id) record = null; },
  }));
  assert.equal(await photos.restore(name, folder), 'missing');
  const original = Buffer.from([255, 216, 255, 0, 45]);
  await fs.writeFile(file, original);
  assert.equal(await photos.backup(name, folder), 1);
  await fs.unlink(file);
  assert.equal(await photos.restore(name, folder), 'restored');
  assert.deepEqual(await fs.readFile(file), original);
  await fs.writeFile(file, 'new content');
  assert.equal(await photos.restore(name, folder), 'existing');
  assert.equal(await fs.readFile(file, 'utf8'), 'new content');
  await photos.remove(name, folder);
  assert.equal(await photos.restore(name, folder), 'missing');
  await assert.rejects(photos.restore('../outside.jpg', folder), /Invalid/);
});
