const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');

const demo = require('../../scripts/demo-data');

const directory = path.resolve(__dirname, '../../uploads');
const backups = () => mongoose.connection.collection('journalphotos');
const localName = /^[\w-]+\.(?:jpe?g|png|gif|webp)$/i;

function location(name, folder) {
  if (!localName.test(name)) throw new Error('Invalid journal photo filename');
  return path.join(folder, name);
}

async function backup(name, folder = directory) {
  const data = await fs.readFile(location(name, folder));
  if (!data.length || data.length > 5 * 1024 * 1024) throw new Error('Invalid journal photo size');
  const result = await backups().updateOne({ _id: name }, { $setOnInsert: { data } }, { upsert: true });
  return result.upsertedCount;
}

async function restore(name, folder = directory) {
  const file = location(name, folder);
  try {
    await fs.access(file);
    return 'existing';
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const match = /^greenplot-demo-journal-(\d+)-(cover|entry)\.jpg$/.exec(name);
  const journal = match && demo.journals[Number(match[1]) - 1];
  let data;
  if (journal) {
    const image = demo.crops[journal[3]][2];
    data = await fs.readFile(path.resolve(__dirname, '../../scripts/demo-photos', image + '.jpg'));
  } else {
    const record = await backups().findOne({ _id: name });
    if (!record) return 'missing';
    data = record.data.buffer;
  }
  await fs.mkdir(folder, { recursive: true });
  try {
    await fs.writeFile(file, data, { flag: 'wx' });
    return 'restored';
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return 'existing';
  }
}

async function remove(name, folder = directory) {
  const file = location(name, folder);
  await Promise.all([backups().deleteOne({ _id: name }), fs.rm(file, { force: true })]);
}

module.exports = { backup, restore, remove, directory };
