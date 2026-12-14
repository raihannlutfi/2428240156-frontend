require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');

const COLLECTION = 'kendaraans';
const OLD_INDEX = 'jenisKendaraan_1';
const NEW_INDEX = 'jenisKendaraan_1_warna_1';

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI belum diatur di .env');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const database = mongoose.connection.db;
  const collections = await database
    .listCollections({ name: COLLECTION }, { nameOnly: true })
    .toArray();

  if (collections.length === 0) {
    console.log(`Koleksi ${COLLECTION} belum ada; tidak ada indeks yang perlu diubah.`);
    return;
  }

  const collection = database.collection(COLLECTION);
  const indexes = await collection.indexes();
  const oldIndex = indexes.find((index) => index.name === OLD_INDEX && index.unique);

  if (oldIndex) {
    await collection.dropIndex(OLD_INDEX);
    console.log(`Indeks unik lama ${OLD_INDEX} dihapus.`);
  }

  const currentIndexes = await collection.indexes();
  const newIndex = currentIndexes.find((index) => index.name === NEW_INDEX);

  if (newIndex && !newIndex.unique) {
    throw new Error(`Indeks ${NEW_INDEX} sudah ada tetapi tidak unik; periksa database secara manual.`);
  }
  if (!newIndex) {
    await collection.createIndex(
      { jenisKendaraan: 1, warna: 1 },
      { unique: true, name: NEW_INDEX }
    );
    console.log(`Indeks unik gabungan ${NEW_INDEX} dibuat.`);
  } else {
    console.log(`Indeks ${NEW_INDEX} sudah aktif.`);
  }
}

main()
  .catch((err) => {
    console.error(`Migrasi indeks kendaraan gagal: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
